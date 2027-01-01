export const FRAME_LIVE_DIRECTORY = "https://framextv.app/live";
export const LIVE_CATEGORIES = ["Entertainment", "News", "Sports", "Movies", "Documentary", "Kids", "Other"];

export function liveCountry(code) {
  if (code === "INTL") return "Global";
  try { return new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code; }
  catch { return code; }
}

// The channel ID is an opaque string, including IDs larger than MAX_SAFE_INTEGER.
export function parseLiveUrl(value) {
  try {
    const url = new URL(String(value).trim().replace(/&amp;/gi, "&"));
    if (url.origin !== "https://framextv.app" || url.username || url.password || url.hash) return null;
    const match = url.pathname.match(/^\/(?:embed\/)?live\/([a-z0-9][a-z0-9-]{0,180})\/?$/i);
    const country = url.searchParams.get("country"), cid = url.searchParams.get("cid");
    if (!match || !/^(?:[A-Z]{2}|INTL)$/.test(country || "") || !/^[a-zA-Z0-9_-]{1,120}$/.test(cid || "")) return null;
    if (url.searchParams.getAll("country").length !== 1 || url.searchParams.getAll("cid").length !== 1) return null;
    const query = new URLSearchParams({country, cid}).toString();
    const watch_url = FRAME_LIVE_DIRECTORY + "/" + match[1] + "?" + query;
    const embed_url = "https://framextv.app/embed/live/" + match[1] + "?" + query;
    return {country, provider_key: country + ":" + cid, provider:"framextv", watch_url, embed_url, slug:match[1]};
  } catch { return null; }
}

// WatchNonstop provides public channel-detail and official player URLs, not media URLs.
export function parseWatchNonStopUrl(value, country) {
  try {
    const url = new URL(String(value).trim());
    if (url.origin !== "https://watchnonstop.com" || url.username || url.password || url.search || url.hash) return null;
    const match = url.pathname.match(/^\/(?:embed|channel)\/([a-z0-9][a-z0-9-]{0,144})\/?$/);
    if (!match || !/^(?:[A-Z]{2}|INTL)$/.test(country || "")) return null;
    const slug = match[1];
    return {country, provider_key:"watchnonstop:"+slug, provider:"watchnonstop", slug,
      watch_url:"https://watchnonstop.com/channel/"+slug+"/", embed_url:"https://watchnonstop.com/embed/"+slug+"/"};
  } catch { return null; }
}

export function validLiveChannel(channel) {
  if (channel?.provider === "iptv") {
    return typeof channel.iptv_source_id === "string" && /^[a-f0-9]{64}$/.test(channel.iptv_source_id) &&
      typeof channel.provider_key === "string" && /^iptv:[a-f0-9]{1,12}$/.test(channel.provider_key) &&
      channel.embed_url === "https://iptv.xerostreams.invalid/player" && channel.watch_url === "https://iptv.xerostreams.invalid/player" ? { provider: "iptv", embed_url: channel.embed_url, provider_key: channel.provider_key } : null;
  }
  if (channel?.provider === "watchnonstop") {
    const p = parseWatchNonStopUrl(channel.embed_url, channel.country), w = parseWatchNonStopUrl(channel.watch_url, channel.country);
    return p && w && p.embed_url === w.embed_url && p.provider_key === channel.provider_key &&
      p.embed_url === channel.embed_url && w.watch_url === channel.watch_url ? p : null;
  }
  const p = parseLiveUrl(channel?.embed_url), w = parseLiveUrl(channel?.watch_url);
  return p && w && p.embed_url === w.embed_url && p.provider_key === channel.provider_key &&
    p.country === channel.country && channel.provider === "framextv" ? p : null;
}

export const liveTitleIdentity = (channel) => String(channel.country)+"|"+String(channel.title).normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");

export const liveDisplayKey=channel=>liveTitleIdentity(channel)+"|"+String(channel.category);
// Preserve every stored feed; only group matching titles in the guide.
export function groupLiveChannels(rows){
  const groups=new Map(),seen=new Set();
  for(const channel of rows){
    if(!channel?.id||seen.has(channel.id)||!validLiveChannel(channel))continue;
    seen.add(channel.id);
    const key=liveDisplayKey(channel);
    if(!groups.has(key))groups.set(key,{key,channel,feeds:[]});
    groups.get(key).feeds.push(channel);
  }
  return [...groups.values()];
}

const attr = (source, name) => {
  const match = source.match(new RegExp("(?:^|\\s)" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", "i"));
  return match?.[1] ?? match?.[2] ?? "";
};
const cleanTitle = (value) => String(value).replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").trim().slice(0,200);

export function parseLiveImport(raw, category) {
  const rows = [], errors = [], seen = new Set();
  const input = String(raw).trim();
  if (!input) return {rows, errors:["Paste at least one official FrameXTV iframe or title | URL line."]};
  if (!LIVE_CATEGORIES.includes(category)) return {rows, errors:["Choose a valid category."]};
  if (input.length > 200000) return {rows, errors:["Please import smaller batches."]};
  const items = [];
  const rest = input.replace(/<iframe\b[^>]*>\s*<\/iframe\s*>/gi, (iframe) => {
    items.push({url:attr(iframe, "src"),title:attr(iframe,"title")}); return "\n";
  });
  for (const line of rest.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)) {
    const i = line.indexOf("|");
    items.push(i < 0 ? {url:line, title:""} : {title:line.slice(0,i),url:line.slice(i+1)});
  }
  if (items.length > 100) return {rows,errors:["Import up to 100 channels per batch."]};
  items.forEach((item, index) => {
    const p = parseLiveUrl(item.url);
    if (!p) { errors.push("Entry " + (index + 1) + ": not a valid FrameXTV live channel URL."); return; }
    const title = cleanTitle(item.title || p.slug.split("-").map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(" "));
    if (!title) {errors.push("Entry " + (index + 1) + ": missing title."); return;}
    if (seen.has(p.provider_key)) return;
    seen.add(p.provider_key);
    const {slug, ...channel} = p;
    rows.push({...channel,title,category,is_active:true});
  });
  return {rows,errors};
}

export const escapeLiveSearch = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
