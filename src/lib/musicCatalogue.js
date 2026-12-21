export const MUSIC_URL = "https://vids2.hab-lounge.com/xero-home-cache/music-v1.json";
export const validMusicId = id => typeof id === "string" && /^[A-Za-z0-9_-]{11}$/.test(id);
export function usableMusicRows(data, now = Date.now()) {
  if (data?.version !== 1 || !Array.isArray(data.tracks) || !Number.isFinite(Date.parse(data.generated_at))) throw Error("Music catalogue unavailable");
  const unique = new Map();
  for (const track of data.tracks) {
    if (!validMusicId(track.id) || typeof track.title !== "string" || typeof track.artist !== "string" || !Number.isFinite(track.checked_at) || now - track.checked_at * 1000 > 25 * 86400000) continue;
    if (!unique.has(track.id)) unique.set(track.id, track);
  }
  return [...unique.values()].sort((a,b) => String(b.published_at).localeCompare(String(a.published_at)));
}
export async function fetchMusicCatalogue() {
  const response = await fetch(MUSIC_URL, {credentials: "omit", signal: AbortSignal.timeout(12000), cache: "no-cache"});
  if (!response.ok) throw Error("Music catalogue unavailable");
  const data = await response.json();
  let custom=[],customArtists=[],exclusiveIds=["UCE_-_lqqTBDk-X7RCUEGgnQ"];
  try {const extra=await fetch("https://vids2.hab-lounge.com/xero-music-custom/selected-v1.json",{credentials:"omit",signal:AbortSignal.timeout(10000),cache:"no-cache"});if(extra.ok){const d=await extra.json();custom=usableMusicRows(d);customArtists=Array.isArray(d.artists)?d.artists:[];if(Array.isArray(d.exclusive_ids))exclusiveIds=[...new Set([...exclusiveIds,...d.exclusive_ids])];}}catch{/* Public artist catalogue remains usable if custom feed is temporarily unavailable. */}
  return { tracks: usableMusicRows({...data,tracks:[...data.tracks,...custom]}), artists: [...(Array.isArray(data.artists)?data.artists:[]),...customArtists], exclusiveIds, updated: data.generated_at };
}
export function filterMusic(rows, query, artist) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return rows.filter(t => (!artist || t.artist === artist) && words.every(w => (t.title + " " + t.artist).toLowerCase().includes(w)));
}

export async function fetchUK40(){
 const r=await fetch("https://vids2.hab-lounge.com/xero-home-cache/music-uk40-v1.json",{credentials:"omit",cache:"no-cache",signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error("Chart unavailable");
 const d=await r.json();if(d.version!==1||!Array.isArray(d.tracks)||d.tracks.length!==40)throw Error("Chart unavailable");
 return d;
}
