import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";

const clean = value => String(value || "").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/\s+/g, " ").trim().slice(0, 200);
const hash = async value => {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map(v => v.toString(16).padStart(2, "0")).join("");
};
const categoryFor = value => {
  const s = String(value || "").toLowerCase();
  if (/sport|football|soccer|racing|tennis|golf|boxing|wrestling/.test(s)) return "Sports";
  if (/news|weather/.test(s)) return "News";
  if (/movie|cinema|film/.test(s)) return "Movies";
  if (/documentary|history|discovery|nature/.test(s)) return "Documentary";
  if (/kids|children|cartoon|junior/.test(s)) return "Kids";
  if (/entertainment|drama|comedy|series/.test(s)) return "Entertainment";
  return "Other";
};
const config = () => {
  const raw = secrets.get("IPTV_M3U_URL");
  if (!raw) throw new Error("IPTV connection is not configured.");
  const saved = new URL(raw);
  const username = saved.searchParams.get("username");
  const password = saved.searchParams.get("password");
  if (!username || !password) throw new Error("The saved IPTV URL must contain username and password parameters.");
  return { origin: saved.origin, username, password };
};
const api = async (cfg, action = "") => {
  const url = new URL("/player_api.php", cfg.origin);
  url.searchParams.set("username", cfg.username);
  url.searchParams.set("password", cfg.password);
  if (action) url.searchParams.set("action", action);
  const response = await fetch(url.href, { headers: { Accept: "application/json, text/plain, */*", "User-Agent": "IPTV Smarters Pro/3.1.5", Referer: cfg.origin + "/", Origin: cfg.origin }, signal: AbortSignal.timeout(25000) });
  if (!response.ok) throw new Error("Xtream API returned HTTP " + response.status + ". The provider may be blocking server requests or require an approved IP.");
  const data = await response.json();
  if (!action) {
    const info = data?.user_info;
    if (!info || Number(info.auth) !== 1 || /expired|disabled|banned/i.test(String(info.status || ""))) throw new Error("IPTV login was rejected or the subscription is inactive.");
  }
  return data;
};
const loadChannels = async () => {
  const cfg = config();
  const account = await api(cfg);
  const [categories, streams] = await Promise.all([api(cfg, "get_live_categories"), api(cfg, "get_live_streams")]);
  if (!Array.isArray(streams)) throw new Error("Xtream API did not return a live channel list.");
  const categoryMap = new Map((Array.isArray(categories) ? categories : []).map(c => [String(c.category_id), clean(c.category_name)]));
  const server = account.server_info || {};
  const host = String(server.url || cfg.origin).replace(/\/$/, "");
  const protocol = /^https?$/i.test(String(server.server_protocol || "")) ? String(server.server_protocol).toLowerCase() : new URL(cfg.origin).protocol.slice(0, -1);
  const port = protocol === "https" ? server.https_port : server.port;
  const base = new URL(host);
  if (port && !base.port) base.port = String(port);
  base.protocol = protocol + ":";
  const rows = [];
  for (const item of streams) {
    if (item?.stream_id == null || !item.name) continue;
    const id = String(item.stream_id);
    const ext = Array.isArray(account.user_info?.allowed_output_formats) && account.user_info.allowed_output_formats.includes("m3u8") ? "m3u8" : "ts";
    const stream = new URL(`/live/${encodeURIComponent(cfg.username)}/${encodeURIComponent(cfg.password)}/${encodeURIComponent(id)}.${ext}`, base);
    const group = categoryMap.get(String(item.category_id)) || "";
    rows.push({ title: clean(item.name), group, category: categoryFor(group + " " + item.name), logo: /^https:\/\//i.test(String(item.stream_icon || "")) ? String(item.stream_icon).slice(0, 600) : "", stream_type: ext === "m3u8" ? "hls" : "mpegts", stream_url: stream.href, source_id: await hash("xtream-live:" + id) });
  }
  return { rows, accountStatus: clean(account.user_info?.status || "Active") };
};
export default async function(req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return Response.json({ error: "Method not allowed." }, { status: 405 });
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(e => e.status === 401 ? null : Promise.reject(e));
    if (!user || user.role !== "admin") return Response.json({ error: "Admin access required." }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    if (body.action !== "list") return Response.json({ error: "Invalid action." }, { status: 400 });
    const catalogue = await loadChannels();
    const channels = catalogue.rows.map(row => ({ title: row.title, category: row.category, group: row.group, logo: row.logo, country: "INTL", provider_key: "iptv:" + row.source_id, iptv_source_id: row.source_id, stream_type: row.stream_type }));
    return Response.json({ ok: true, totalEntries: channels.length, uniqueChannels: channels.length, channels, truncated: false, accountStatus: catalogue.accountStatus }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = String(error?.message || error).slice(0, 250);
    console.error("IPTV catalogue operation failed", message);
    return Response.json({ error: message }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
