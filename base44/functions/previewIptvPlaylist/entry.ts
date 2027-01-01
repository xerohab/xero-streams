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

export default async function(req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return Response.json({ error: "Method not allowed." }, { status: 405 });
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(e => e.status === 401 ? null : Promise.reject(e));
    if (!user || user.role !== "admin") return Response.json({ error: "Admin access required." }, { status: 403 });
    const playlistUrl = secrets.get("IPTV_M3U_URL");
    if (!playlistUrl) return Response.json({ error: "IPTV_M3U_URL is not configured in app secrets." }, { status: 503 });
    const parsedUrl = new URL(playlistUrl);
    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") return Response.json({ error: "Unsupported playlist URL." }, { status: 400 });
    const response = await fetch(parsedUrl.href, { headers: { Accept: "audio/x-mpegurl, application/vnd.apple.mpegurl, */*" }, signal: AbortSignal.timeout(25000) });
    if (!response.ok) return Response.json({ error: "Playlist provider returned HTTP " + response.status + "." }, { status: 502 });
    const length = Number(response.headers.get("content-length") || 0);
    if (length > 12000000) return Response.json({ error: "Playlist is larger than the 12 MB safe import limit." }, { status: 413 });
    const body = await response.text();
    if (body.length > 12000000) return Response.json({ error: "Playlist is larger than the 12 MB safe import limit." }, { status: 413 });
    if (!body.trimStart().startsWith("#EXTM3U")) return Response.json({ error: "The provider response is not a valid M3U playlist." }, { status: 422 });
    const lines = body.split(/\r?\n/);
    const rows = [];
    let pending = null;
    for (const line of lines) {
      const value = line.trim();
      if (value.startsWith("#EXTINF:")) {
        const title = clean(value.slice(value.lastIndexOf(",") + 1));
        const group = value.match(/(?:^|\s)group-title="([^"]*)"/i)?.[1] || "";
        const tvgName = value.match(/(?:^|\s)tvg-name="([^"]*)"/i)?.[1] || "";
        pending = { title: clean(tvgName || title), category: categoryFor(group + " " + title), group: clean(group) };
      } else if (value && !value.startsWith("#") && pending) {
        if (pending.title) rows.push(pending);
        pending = null;
      }
    }
    const unique = new Map();
    for (const row of rows) {
      const key = identity(row.title);
      if (key && !unique.has(key)) unique.set(key, row);
    }
    const existing = new Map();
    let cursor;
    do {
      const page = await base44.entities.LiveChannel.list({ sort: "id", limit: 500, ...(cursor ? { cursor } : {}) });
      for (const channel of page.items || []) {
        const key = identity(channel.title);
        if (key && !existing.has(key)) existing.set(key, channel);
      }
      cursor = page.has_more ? page.next_cursor : undefined;
      if (page.has_more && !cursor) throw new Error("Existing channel catalogue pagination was incomplete.");
    } while (cursor);
    const items = [...unique.values()];
    const matched = items.filter(row => existing.has(identity(row.title)));
    return Response.json({
      ok: true,
      totalEntries: rows.length,
      uniqueChannels: items.length,
      matchedExisting: matched.length,
      newChannelNames: items.length - matched.length,
      matches: matched.slice(0, 100).map(row => ({ playlistTitle: row.title, existingTitle: existing.get(identity(row.title)).title, category: row.category })),
      sample: items.slice(0, 30).map(row => ({ title: row.title, category: row.category, group: row.group })),
      truncated: items.length > 30 || matched.length > 100
    });
  } catch (error) {
    console.error("IPTV playlist preview failed", String(error?.message || error).slice(0, 300));
    return Response.json({ error: "Could not read the IPTV playlist from the server. Check provider access and try again." }, { status: 502 });
  }
}
