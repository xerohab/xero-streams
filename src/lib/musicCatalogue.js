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
  const manualIds=new Set(["UCE_-_lqqTBDk-X7RCUEGgnQ"]);
  try{const r=await fetch("https://vids2.hab-lounge.com/xero-music-custom/exclusive-v1.json",{credentials:"omit",signal:AbortSignal.timeout(10000),cache:"no-cache"});if(r.ok){const d=await r.json();custom.push(...usableMusicRows(d));customArtists.push(...(d.artists||[]));for(const id of d.manual_ids||[])manualIds.add(id);exclusiveIds=[...new Set([...exclusiveIds,...(d.exclusive_ids||[])])];}}catch{}
  return { tracks: usableMusicRows({...data,tracks:[...data.tracks.filter(t=>!manualIds.has(t.channel)&&!manualIds.has(t.artist_channel)),...custom]}), artists: [...(Array.isArray(data.artists)?data.artists:[]),...customArtists], exclusiveIds, updated: data.generated_at };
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

export function musicType(t){
 if(t.video_type==="lyric"||/\b(?:lyrics?|lyric video)\b/i.test(t.title))return "lyric";
 if(t.video_type==="other"||/\b(?:vlog|interview|behind the scenes|making of|reaction|q&a|tour diary|announcement)\b/i.test(t.title))return "other";
 return "music";
}
