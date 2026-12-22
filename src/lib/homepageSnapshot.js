import { base44 } from "@/api/base44Client";

const CACHE_KEY = "xero-home-feed-v2";
const CACHE_TTL_MS = 10 * 60 * 1000;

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

export const homeFeedQuery = { queryKey: ["home-feed"], queryFn: fetchHomeFeed, staleTime: 5 * 60 * 1000, refetchInterval: 10 * 60 * 1000, retry: 1 };