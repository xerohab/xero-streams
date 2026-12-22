import { base44 } from "@/api/base44Client";

const CACHE_KEY = "xero-home-feed-v2";
const CACHE_TTL_MS = 30 * 1000;
const STATIC_FEED_URL = "https://vids2.hab-lounge.com/xero-home-cache/home-feed-v2.json";

export function readHomeFeedCache() {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (data?.version !== 2 || !Array.isArray(data.videos)) return null;
    return data;
  } catch {
    return null;
  }
}

function writeHomeFeedCache(data) {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch {
    // Storage full or unavailable: the feed still renders, it just is not remembered.
  }
}

export async function fetchHomeFeed() {
  const cached = readHomeFeedCache();
  if (cached && Date.now() - Date.parse(cached.generated_at) < CACHE_TTL_MS) return cached;
  try {
    // Revalidate the compact public snapshot without spending entity API reads.
    try {
      const r = await fetch(STATIC_FEED_URL, { credentials: "omit", cache: "no-cache", signal: AbortSignal.timeout(8000) });
      if (r.ok) {
        const feed = await r.json();
        if (feed?.version === 2 && Array.isArray(feed.videos) && Number.isFinite(Date.parse(feed.generated_at))) {
          writeHomeFeedCache(feed);
          return feed;
        }
      }
    } catch { /* use the existing server feed if the media host is unavailable */ }
    if (cached) return cached;
    const response = await base44.functions.invoke("homeFeed", {});
    const data = response?.data;
    if (!data || data.version !== 2 || !Array.isArray(data.videos)) throw Error("Invalid homepage feed");
    writeHomeFeedCache(data);
    return data;
  } catch (error) {
    if (cached) return cached;
    throw error;
  }
}

export const homeFeedQuery = { queryKey: ["home-feed"], queryFn: fetchHomeFeed, staleTime: 30 * 1000, refetchInterval: 30 * 1000, retry: 1 };