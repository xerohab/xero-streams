import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";

const clean = value => String(value || "").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/\s+/g, " ").trim().slice(0, 200);
const categoryFor = value => {
  const s = String(value || "").toLowerCase();
  if (/sport|football|soccer|racing|tennis|golf|boxing|wrestling/.test(s)) return "Sports";
  if (/news|weather|bbc.?news|sky.?news/.test(s)) return "News";
  if (/movie|cinema|film/.test(s)) return "Movies";
  if (/documentary|history|discovery|nature/.test(s)) return "Documentary";
  if (/kids|children|cartoon|junior/.test(s)) return "Kids";
  if (/entertainment|drama|comedy|series/.test(s)) return "Entertainment";
  return "Other";
};
const identity = value => clean(value).normalize("NFKC").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const hash = async value => {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map(v => v.toString(16).padStart(2, "0")).join("");
};
const loadPlaylist = async () => {
  const rawUrl = secrets.get("IPTV_M3U_URL");
  if (!rawUrl) throw new Error("IPTV playlist secret is missing.");
  const url = new URL(rawUrl);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Unsupported playlist URL.");
  const response = await fetch(url.href, { headers: { Accept: "audio/x-mpegurl, application/vnd.apple.mpegurl, */*" }, signal: AbortSignal.timeout(25000) });
  if (!response.ok) throw new Error("Playlist provider returned HTTP " + response.status + ".");
  const body = await response.text();
  if (body.length > 12000000 || !body.trimStart().startsWith("#EXTM3U")) throw new Error("Invalid or oversized M3U playlist.");
  const lines = body.split(/\r?\n/), records = [];
  let pending = null, streamIndex = 0;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith("#EXTINF:")) {
      const comma = line.lastIndexOf(",");
      const title = clean(comma >= 0 ? line.slice(comma + 1) : "");
      const attr = name => line.match(new RegExp("(?:^|\\s)" + name + "=\"([^\"]*)\"", "i"))?.[1] || "";
      const group = attr("group-title"), tvgName = attr("tvg-name"), logo = attr("tvg-logo"), tvgId = attr("tvg-id");
      pending = { title: clean(tvgName || title), group: clean(group), category: categoryFor(group + " " + title), logo: /^https:\/\//i.test(logo) ? logo.slice(0, 600) : "", tvgId: clean(tvgId), source: "", index: streamIndex++ };
    } else if (line && !line.startsWith("#") && pending) {
      try {
        const source = new URL(line, url.href);
        if (!["http:", "https:"].includes(source.protocol)) throw new Error("bad scheme");
        pending.source = source.href;
        pending.stream_type = source.pathname.toLowerCase().endsWith(".m3u8") ? "hls" : source.pathname.toLowerCase().endsWith(".mpd") ? "dash" : "mpegts";
        if (pending.title) records.push(pending);
      } catch { /* discard invalid source */ }
      pending = null;
    }
  }
  const unique = new Map();
  for (const row of records) {
    const key = await hash(row.source);
    if (key && !unique.has(key)) unique.set(key, row);
  }
  return { rows: [...unique.values()], count: records.length };
};

export default async function(req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return Response.json({ error: "Method not allowed." }, { status: 405 });
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(e => e.status === 401 ? null : Promise.reject(e));
    if (!user || user.role !== "admin") return Response.json({ error: "Admin access required." }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    if (body.action !== "list" && body.action !== "resolve") return Response.json({ error: "Invalid action." }, { status: 400 });
    const playlist = await loadPlaylist();
    if (body.action === "list") {
      const rows = [];
      for (const row of playlist.rows) rows.push({ title: row.title, category: row.category, group: row.group, logo: row.logo, country: "INTL", provider_key: "iptv:" + (await hash(row.source)).slice(0, 12), iptv_source_id: await hash(row.source), stream_type: row.stream_type });
      return Response.json({ ok: true, totalEntries: playlist.count, uniqueChannels: rows.length, channels: rows, truncated: false }, { headers: { "Cache-Control": "no-store" } });
    }
    const sourceId = String(body.source_id || "");
    if (!/^[a-f0-9]{64}$/.test(sourceId)) return Response.json({ error: "Invalid channel source." }, { status: 400 });
    let match = null;
    for (const item of playlist.rows) if (await hash(item.source) === sourceId) { match = item; break; }
    if (!match) return Response.json({ error: "Channel source no longer exists in the provider playlist." }, { status: 404 });
    return Response.json({ ok: true, title: match.title, source: match.source, logo: match.logo, category: match.category }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("IPTV catalogue operation failed", String(error?.message || error).slice(0, 250));
    return Response.json({ error: "Unable to load the IPTV catalogue." }, { status: 502 });
  }
}
