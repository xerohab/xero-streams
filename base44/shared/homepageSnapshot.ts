// Strict allowlist: this export is intended for a public catalogue-only cache.
const fields = ['id','title','description','thumbnail_url','cover_image','backdrop_url','series_id','franchise_id','parent_id','category','genres','episode_number','season_number','duration','quality','is_featured','content_type','sort_order','coming_soon','release_date','release_datetime','release_year','age_rating','views','content_updated_at','created_date','editorial_badges','is_requested','is_for_sale','price'];
export function publicCatalogueRecord(v:any,kind:string) {
 if(!v?.id || v.is_adult===true || v.duplicate_of || v.content_type==='book') return {id:v?.id,removed:true};
 const out:any={};
 for(const k of fields) if(v[k]!==undefined) out[k]=v[k];
 if(kind==='videos'){
  out.has_playback=Boolean(v.has_playback||v.video_url);
  out.has_external_playback=Boolean(v.has_external_playback);
  // Only a boolean marker for the date-delay rule; no importer ID leaves the server.
  if(v.discovery_import_id)out.discovery_import_id=true;
 }
 return out;
}
export async function catalogueRankings(db:any) {
 const cutoff=new Date(Date.now()-7*86400000).toISOString();
 const sessions=await db.ViewingSession.filter({started_at:{$gte:cutoff}},'-started_at',5000);
 const scores=new Map<string,number>();
 for(const s of sessions)if(s.video_id&&s.accumulated_watch_seconds>0)scores.set(s.video_id,(scores.get(s.video_id)||0)+s.accumulated_watch_seconds);
 const ids=[...scores.keys()];
 const videos=ids.length?await db.Video.filter({id:{$in:ids}},'-created_date',5000):[];
 const totals=new Map<string,number>();
 for(const v of videos)if(!v.is_adult&&!v.duplicate_of&&!v.coming_soon&&(v.has_playback||v.video_url||v.has_external_playback)&&v.content_type!=='book'){
  const key=v.series_id?'series:'+v.series_id:'video:'+v.id;
  totals.set(key,(totals.get(key)||0)+(scores.get(v.id)||0));
 }
 return [...totals].sort((a,b)=>b[1]-a[1]).slice(0,100).map(([key])=>({key}));
}
