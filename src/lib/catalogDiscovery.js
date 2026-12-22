import {expectedPublishAt} from "./upcomingRelease.js";
export function buildDiscoveryRows(catalog, now = Date.now()) {
  const playable = v => !v.coming_soon && Boolean(v.has_playback || v.video_url || v.has_external_playback);
  const day = new Date(now).toISOString().slice(0,10);
  const week = new Date(now + 7*86400000).toISOString().slice(0,10);
  const item = data => ({type:"video",data,latestActivityAt:Date.parse(data.created_date)||0});
  const episodeActivity=v=>Math.max(Date.parse(v.created_date)||0,Date.parse(v.content_updated_at)||0);
  const byRecent = (a,b) => b.latestActivityAt-a.latestActivityAt;
  const movies = catalog.movies.filter(i=>playable(i.data));
  const requested = [...new Map([...catalog.movieFranchises,...catalog.tvFranchises,...catalog.tv,...movies].filter(i=>i.data.is_requested===true).map(i=>[i.type+":"+i.data.id,i])).values()].sort(byRecent);
  const releases = catalog.videos.filter(v=>v.coming_soon && v.content_type!=="book").map(item).sort((a,b)=>(a.data.release_date||"9999").localeCompare(b.data.release_date||"9999"));
  const seriesById=new Map((catalog.series||[]).map(s=>[s.id,s]));
  const franchiseById=new Map((catalog.franchises||[]).map(f=>[f.id,f]));
  const showKey=v=>{const s=seriesById.get(v.series_id);if(!s)return v.series_id;
    // Legacy separate-season records share the immediate show collection, not an umbrella franchise.
    return s.franchise_id&&franchiseById.has(s.franchise_id)&&/\b(?:season|series)\s*\d+\s*$/i.test(s.title)?s.franchise_id:s.id;};
  const seen=new Set();
  const newEpisodes = catalog.videos.filter(v=>v.series_id&&playable(v)&&episodeActivity(v)>=now-7*86400000).map(v=>({...item(v),latestActivityAt:episodeActivity(v)})).sort((a,b)=>byRecent(a,b)||(Number(b.data.season_number)||0)-(Number(a.data.season_number)||0)||(Number(b.data.episode_number)||0)-(Number(a.data.episode_number)||0)).filter(i=>{const k=showKey(i.data);if(seen.has(k))return false;seen.add(k);return true;}).map(i=>({...i,showTitle:franchiseById.get(showKey(i.data))?.title||seriesById.get(i.data.series_id)?.title}));
  const hiddenGems = movies.filter(i=>Array.isArray(i.data.editorial_badges)&&i.data.editorial_badges.includes("Staff Pick") || Number(i.data.views)>0 && Number(i.data.views)<50 && i.latestActivityAt<now-30*86400000).sort((a,b)=>Number(a.data.views||0)-Number(b.data.views||0));
  const upcoming = releases.filter(i=>{const date=expectedPublishAt(i.data);return date!==null&&date>=Date.parse(day)&&date<Date.parse(week)+86400000;}).sort((a,b)=>expectedPublishAt(a.data)-expectedPublishAt(b.data));
  const boxSets = catalog.tv.filter(i=>{const episodes=catalog.videos.filter(v=>v.series_id===i.data.id);const counted=Number(catalog.episodeCounts?.[i.data.id]);const total=Number.isFinite(counted)&&counted>0?counted:episodes.length;return total>=5&&episodes.every(playable);}).sort(byRecent);
  return {requested,releases,newEpisodes,hiddenGems,upcoming,boxSets};
}