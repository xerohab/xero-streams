import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";
const config = () => {
  const raw = secrets.get("IPTV_M3U_URL");
  if (!raw) throw new Error("IPTV connection is not configured.");
  const saved = new URL(raw), username = saved.searchParams.get("username"), password = saved.searchParams.get("password");
  if (!username || !password) throw new Error("Saved IPTV login is incomplete.");
  return { origin: saved.origin, username, password };
};
const makeToken = async (url, ttl = 600000) => {
  const secret = secrets.get("IPTV_M3U_URL");
  const keyBytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret + "|xerostreams-stream-proxy-v1"));
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify({ url, exp: Date.now() + ttl })));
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
    const cfg = config();
    const apiUrl = new URL("/player_api.php", cfg.origin);
    apiUrl.searchParams.set("username", cfg.username); apiUrl.searchParams.set("password", cfg.password);
    const headers = { Accept: "application/json, */*", "User-Agent": "IPTV Smarters Pro/3.1.5", Referer: cfg.origin + "/", Origin: cfg.origin };
    const authResponse = await fetch(apiUrl.href, { headers, signal: AbortSignal.timeout(25000) });
    if (!authResponse.ok) throw new Error("Xtream API returned HTTP " + authResponse.status + ".");
    const account = await authResponse.json();
    if (Number(account?.user_info?.auth) !== 1) throw new Error("IPTV login was rejected or the subscription is inactive.");
    apiUrl.searchParams.set("action", "get_live_streams");
    const response = await fetch(apiUrl.href, { headers, signal: AbortSignal.timeout(25000) });
    if (!response.ok) throw new Error("Xtream API returned HTTP " + response.status + ".");
    const streams = await response.json();
    if (!Array.isArray(streams)) throw new Error("Provider returned an invalid live channel list.");
    let found = null;
    for (const item of streams) {
      if (item?.stream_id == null) continue;
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("xtream-live:" + String(item.stream_id)));
      const id = [...new Uint8Array(digest)].map(v => v.toString(16).padStart(2, "0")).join("");
      if (id === body.source_id) { found = item; break; }
    }
    if (!found) return Response.json({ error: "This channel is no longer available from the provider." }, { status: 404 });
    const server = account.server_info || {};
    const protocol = /^https?$/i.test(String(server.server_protocol || "")) ? String(server.server_protocol).toLowerCase() : new URL(cfg.origin).protocol.slice(0, -1);
    const streamBase = new URL(String(server.url || cfg.origin));
    const port = protocol === "https" ? server.https_port : server.port;
    if (port && !streamBase.port) streamBase.port = String(port);
    streamBase.protocol = protocol + ":";
    const formats = account.user_info?.allowed_output_formats;
    const extension = Array.isArray(formats) && formats.includes("m3u8") ? "m3u8" : "ts";
    const streamUrl = new URL(`/live/${encodeURIComponent(cfg.username)}/${encodeURIComponent(cfg.password)}/${encodeURIComponent(String(found.stream_id))}.${extension}`, streamBase);
    const token = await makeToken(streamUrl.href);
    const playbackUrl = new URL("/functions/iptvPlayback?t=" + encodeURIComponent(token), req.headers.get("X-Base44-App-Url") || new URL(req.url).origin);
    return Response.json({ url: playbackUrl.href }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("IPTV playback ticket failed", String(error?.message || error).slice(0, 250));
    return Response.json({ error: "Unable to prepare this channel for playback." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
