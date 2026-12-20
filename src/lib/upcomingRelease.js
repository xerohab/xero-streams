export const RELEASE_DISCLAIMER = "Expected publish dates are estimates and may be delayed due to provider availability.";
export function expectedPublishAt(video) {
  if (!video?.coming_soon) return null;
  const raw=video.release_datetime||video.release_date;
  if (!raw) return null;
  const stamp=Date.parse(raw);
  if (!Number.isFinite(stamp)) return null;
  return stamp+(video.discovery_import_id&&!video.release_datetime?86400000:0);
}
export function expectedPublishLabel(video,now=Date.now()) {
  const stamp=expectedPublishAt(video);
  if(stamp===null)return "Expected release date to be confirmed";
  const date=new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"Europe/London"}).format(stamp);
  return "Expected: "+date+(stamp<now?" · Awaiting availability":"");
}
export function compareUpcoming(a,b) {
  return (expectedPublishAt(a)??Infinity)-(expectedPublishAt(b)??Infinity)||String(a.title||"").localeCompare(String(b.title||""));
}
export function splitCatalogue(videos,series){
  const upcoming=videos.filter(v=>v.coming_soon===true);
  const published=videos.filter(v=>v.coming_soon!==true);
  const pendingSeries=new Set(upcoming.map(v=>v.series_id).filter(Boolean));
  const publishedSeries=new Set(published.map(v=>v.series_id).filter(Boolean));
  return {upcoming,published,publishedSeries:series.filter(s=>!pendingSeries.has(s.id)||publishedSeries.has(s.id))};
}
