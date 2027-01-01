import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";

const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const unb64 = value => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4)), c => c.charCodeAt(0));
const keyFor = async () => {
  const secret = secrets.get("IPTV_M3U_URL");
  if (!secret) throw new Error("Missing IPTV source");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret + "|xerostreams-stream-proxy-v1"));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
};
const sign = async (value, key) => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(value));
  return b64(new Uint8Array([...iv, ...new Uint8Array(encrypted)]));
};
const open = async (token, key) => {
  const bytes = unb64(token);
  if (bytes.length < 29 || bytes.length > 8192) throw new Error("Invalid token");
  const decoded = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12));
  const data = JSON.parse(new TextDecoder().decode(decoded));
  if (!data || !Number.isInteger(data.exp) || data.exp < Date.now() || data.exp > Date.now() + 3600000 || typeof data.url !== "string") throw new Error("Expired token");
  return data.url;
};
const playlistUrl = () => {
  const value = secrets.get("IPTV_M3U_URL");
  if (!value) throw new Error("Missing playlist");
  return new URL(value);
};
const safeTarget = (value, base) => {
  const target = new URL(value, base);
  if (!["http:", "https:"].includes(target.protocol)) throw new Error("Unsupported stream protocol");
  if (target.username || target.password) throw new Error("Credential-bearing stream URLs are not accepted");
  return target;
};

export default async function(req: Request): Promise<Response> {
  try {
    if (req.method !== "GET") return Response.json({ error: "Method not allowed." }, { status: 405 });
    const incoming = new URL(req.url);
    const token = incoming.searchParams.get("t");
    if (!token || token.length > 12000) return Response.json({ error: "Missing playback token." }, { status: 400 });
    const key = await keyFor();
    const source = await open(token, key);
    const target = safeTarget(source, playlistUrl().href);
    const headers = new Headers({ Accept: req.headers.get("Accept") || "*/*", "User-Agent": "IPTV Smarters Pro/3.1.5", Referer: playlistUrl().origin + "/" });
    const range = req.headers.get("Range");
    if (range && /^bytes=\d*-\d*$/.test(range)) headers.set("Range", range);
    const upstream = await fetch(target.href, { headers, redirect: "follow", signal: AbortSignal.timeout(20000) });
    if (!upstream.ok && upstream.status !== 206) return new Response("Stream provider returned HTTP " + upstream.status, { status: upstream.status });
    const type = (upstream.headers.get("Content-Type") || "").toLowerCase();
    const isManifest = type.includes("mpegurl") || type.includes("dash+xml") || /\.m3u8(?:$|\?)/i.test(target.href) || /\.mpd(?:$|\?)/i.test(target.href);
    const responseHeaders = new Headers({
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Range, Content-Type",
      "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
      "Content-Type": upstream.headers.get("Content-Type") || "application/octet-stream"
    });
    for (const name of ["Content-Length", "Content-Range", "Accept-Ranges"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    if (isManifest) {
      let body = await upstream.text();
      if (body.length > 4000000) return new Response("Manifest too large", { status: 413 });
      const manifestBase = upstream.url || target.href;
      const proxy = async value => {
        if (!value || value.startsWith("#")) return value;
        const resolved = safeTarget(value, manifestBase);
        const expires = Date.now() + 10 * 60 * 1000;
        const signed = await sign(JSON.stringify({ url: resolved.href, exp: expires }), key);
        return new URL("/functions/iptvPlayback?t=" + encodeURIComponent(signed), incoming.origin).href;
      };
      if (target.pathname.endsWith(".mpd") || type.includes("dash")) {
        const expression = /(?:https?:[^"'<> ]+|[^"'<> ]+\.(?:m4s|mp4|m4a|mpd|m4v|webm|vtt)(?:\?[^"'<> ]*)?)/gi;
        const matches = [...body.matchAll(expression)].map(match => match[0]);
        for (const value of [...new Set(matches)].sort((a,b)=>b.length-a.length)) body = body.split(value).join(await proxy(value));
      } else {
        const lines = body.split(/\r?\n/), rewritten = [];
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) { rewritten.push(line); continue; }
          if (trimmed.startsWith("#")) {
            let next = trimmed;
            const attrs = [...trimmed.matchAll(/URI="([^"]+)"/g)];
            for (const attr of attrs) next = next.replace(attr[0], 'URI="' + await proxy(attr[1]) + '"');
            rewritten.push(next);
          } else rewritten.push(await proxy(trimmed));
        }
        body = rewritten.join("\n");
      }
      responseHeaders.set("Content-Length", String(new TextEncoder().encode(body).length));
      responseHeaders.set("Content-Type", target.pathname.endsWith(".mpd") || type.includes("dash") ? "application/dash+xml" : "application/vnd.apple.mpegurl");
      return new Response(body, { status: 200, headers: responseHeaders });
    }
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch (error) {
    console.error("IPTV playback proxy failed", String(error?.message || error).slice(0, 250));
    return Response.json({ error: "Unable to play this IPTV stream. The provider may restrict browser playback." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
