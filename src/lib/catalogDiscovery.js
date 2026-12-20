export function buildDiscoveryRows(catalog, now = Date.now()) {
  const playable = v => !v.coming_soon && Boolean(v.has_playback || v.video_url || v.has_external_playback);
  const day = new Date(now).toISOString().slice(0,10);
  const week = new Date(now + 7*86400000).toISOString().slice(0,10);
  const item = data => ({type:"video",data,latestActivityAt:Date.parse(data.created_date)||0});
  const byRecent = (a,b) => b.latestActivityAt-a.latestActivityAt;
  const movies = catalog.movies.filter(i=>playable(i.data));
  const requested = [...new Map([...catalog.movieFranchises,...catalog.tvFranchises,...catalog.tv,...movies].filter(i=>i.data.is_requested===true).map(i=>[i.type+":"+i.data.id,i])).values()].sort(byRecent);
  const releases = catalog.videos.filter(v=>v.coming_soon && v.content_type!=="book").map(item).sort((a,b)=>(a.data.release_date||"9999").localeCompare(b.data.release_date||"9999"));
  const newEpisodes = catalog.videos.filter(v=>v.series_id&&playable(v)&&Date.parse(v.created_date)>=now-7*86400000).map(item).sort(byRecent);
  const hiddenGems = movies.filter(i=>Array.isArray(i.data.editorial_badges)&&i.data.editorial_badges.includes("Staff Pick") || Number(i.data.views)>0 && Number(i.data.views)<50 && i.latestActivityAt<now-30*86400000).sort((a,b)=>Number(a.data.views||0)-Number(b.data.views||0));
  const upcoming = releases.filter(i=>i.data.release_date>=day&&i.data.release_date<=week);
  const boxSets = catalog.tv.filter(i=>{const episodes=catalog.videos.filter(v=>v.series_id===i.data.id);return episodes.length>=5&&episodes.every(playable);}).sort(byRecent);
  return {requested,releases,newEpisodes,hiddenGems,upcoming,boxSets};
}
