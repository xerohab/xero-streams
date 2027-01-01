import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";

const makeToken = async (url, ttl = 600000) => {
  const secret = secrets.get("IPTV_M3U_URL");
  if (!secret) throw new Error("Missing IPTV source");
  const keyBytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret + "|xerostreams-stream-proxy-v1"));
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = JSON.stringify({ url, exp: Date.now() + ttl });
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(payload));
  return btoa(String.fromCharCode(...new Uint8Array([...iv, ...new Uint8Array(cipher)]))).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
};

export default async function(req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return Response.json({ error: "Method not allowed." }, { status: 405 });
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(e => e.status === 401 ? null : Promise.reject(e));
    if (!user || user.is_banned) return Response.json({ error: "Unauthorized." }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    if (typeof body.source_id !== "string" || !/^[a-f0-9]{64}$/.test(body.source_id)) return Response.json({ error: "Invalid channel source." }, { status: 400 });
    const raw = secrets.get("IPTV_M3U_URL");
    if (!raw) return Response.json({ error: "IPTV playlist is not configured." }, { status: 503 });
    const playlistUrl = new URL(raw);
    const response = await fetch(playlistUrl.href, { headers: { Accept: "audio/x-mpegurl, application/vnd.apple.mpegurl, */*" }, signal: AbortSignal.timeout(25000) });
    if (!response.ok) return Response.json({ error: "Playlist provider returned HTTP " + response.status }, { status: 502 });
    const manifest = await response.text();
    if (manifest.length > 12000000 || !manifest.trimStart().startsWith("#EXTM3U")) return Response.json({ error: "Invalid playlist response." }, { status: 502 });
    let pending = false, found = null;
    const rows = manifest.split(/\r?\n/);
    for (const rawLine of rows) {
      const line = rawLine.trim();
      if (line.startsWith("#EXTINF:")) pending = true;
      else if (pending && line && !line.startsWith("#")) {
        pending = false;
        try {
          const target = new URL(line, playlistUrl.href);
          if (!["http:", "https:"].includes(target.protocol) || target.username || target.password) continue;
          const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(target.href));
          const id = [...new Uint8Array(digest)].map(v => v.toString(16).padStart(2, "0")).join("");
          if (id === body.source_id) { found = target.href; break; }
        } catch { /* ignore invalid playlist item */ }
      }
    }
    if (!found) return Response.json({ error: "Channel source has changed or is no longer available." }, { status: 404 });
    const token = await makeToken(found);
    const origin = req.headers.get("X-Base44-App-Url") || new URL(req.url).origin;
    return Response.json({ url: new URL("/api/apps/" + (Deno.env.get("BASE44_APP_ID") || "") + "/functions/iptvPlayback?t=" + encodeURIComponent(token), origin).href }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("IPTV playback ticket failed", String(error?.message || error).slice(0, 250));
    return Response.json({ error: "Unable to prepare this channel for playback." }, { status: 502 });
  }
}
