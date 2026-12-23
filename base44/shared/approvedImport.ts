import {budgetDb,emptyUsage,rateLimited,retryAfter} from './importBudget.ts';
import {hasHostedSource,localEpisodeUrl,attachLocalEpisode} from './hostedPlayback.ts';
import {legacyEpisodeIndex,legacySeasonParent} from './legacyEpisodeBackfill.ts';
import {searchTerms} from './discoverySearch.ts';
import {isWweTitle,wweGroup,WRESTLING_SEARCH_GROUPS,WRESTLING_SECTIONS} from './wrestling.ts';
import {ensureSeriesFranchise,movieCollection} from './importFranchise.ts';
import {getDiscoveryControl,getCatalogRows,isExisting,workerScanRequested,workerScanDue} from './catalogDiscoveryScan.ts';
import {validId,mediaMetadata,normalizeEpisode,releaseDelayElapsed,readAll} from './discoveryImport.ts';
import {validateMapping} from './licensedEmbed.ts';
import {generalDuplicateReview,generalTvRank} from './generalImportPriority.ts';
const now=()=>new Date().toISOString();
const rowsOf=(r:any)=>Array.isArray(r)?r:r?.items;
// Do not let an announced future season displace the most recent aired season.
export function airedSeasonNumbers(detail:any,stamp=now()){
 const parts=Array.isArray(detail?.seasons)?detail.seasons.filter((x:any)=>validId(x.season_number,999)):[];
 const dated=parts.filter((x:any)=>typeof x.air_date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.air_date));
 const usable=dated.length?dated.filter((x:any)=>x.air_date<=stamp.slice(0,10)):parts;
 return [...new Set(usable.map((x:any)=>Number(x.season_number)))].sort((a,b)=>a-b);
}
const isWrestling=(r:any)=>Boolean(r.wrestling_promotion||r.wwe===true);
const refreshable=(r:any)=>r.library_backfill!==true||(isWrestling(r)&&!(r.legacy_seasons||[]).length);
// Explicitly requested AEW/ROH main-series backfills, independent of discovery pagination.
const priorityAewWeekly=[91555,226687,221681,17543];
// Reserve one candidate from the current release year within each existing queue read.
export const prioritiseRecent=(rows:any[],year=new Date().getUTCFullYear())=>{const recent=rows.find(r=>Number(r.year)>=year&&Number(r.year)<=year+1);return recent?[recent,...rows.filter(r=>r.id!==recent.id)]:rows;};
// Keep long non-wrestling backfills separate without resetting their cursors.
export const deferredLongSeries=(r:any)=>r?.kind==='tv'&&!isWrestling(r)&&!priorityAewWeekly.includes(r.external_id)&&(Number(r.metadata_season_count||0)>3||Number(r.import_season||0)>3||Number(r.metadata_episode_count||0)>200);
export const deferredLongQuery=()=>({kind:'tv',wrestling_promotion:{$nin:[...WRESTLING_SECTIONS]},wwe:{$ne:true},external_id:{$nin:priorityAewWeekly},$or:[{metadata_season_count:{$gt:3}},{import_season:{$gt:3}},{metadata_episode_count:{$gt:200}}]});
const eligible=(r:any)=>!generalDuplicateReview(r)&&r?.status==='approved'&&r.auto_import_authorized===true&&r.source==='tmdb'&&validId(r.external_id)&&['movie','tv'].includes(r.kind);
export async function approvalQueue(db:any,lane:"priority"|"general"="priority",requestedLimit=15){
 const cfg=await getDiscoveryControl(db);if(!cfg?.authorized)return {jobs:[]};
 let wrestlingDrained=false;
 // The secondary worker only handles authorized, non-wrestling jobs.
 // Query the two kinds independently so a large event backlog cannot hide TV jobs.
 if(lane==='general'){
  if(cfg.auto_all!==true)return {priority:'general',jobs:[]};
  const get=async(kind:string)=>{
   const q={status:'approved',auto_import_authorized:true,source:'tmdb',kind,wrestling_promotion:{$nin:[...WRESTLING_SECTIONS]},wwe:{$ne:true}};
   const rows=await readAll(db.DiscoveryCandidate,q);
   if(!Array.isArray(rows))throw Error('General queue unavailable');
   const distinct=new Map<string,any>();
   for(const r of rows.filter(eligible).filter(r=>!isWrestling(r)&&!(r.kind==='tv'&&priorityAewWeekly.includes(r.external_id))))if(!distinct.has(r.kind+':'+r.external_id))distinct.set(r.kind+':'+r.external_id,r);
   return [...distinct.values()].sort((a,b)=>String(a.import_updated||'').localeCompare(String(b.import_updated||'')));
  };
  const [tv,movies]=await Promise.all([get('tv'),get('movie')]);
  const ready=tv.filter(r=>!generalDuplicateReview(r));
  const rank=ready.length?Math.min(...ready.map(generalTvRank)):0;
  const band=ready.filter(r=>generalTvRank(r)===rank);
  const ordinary=band.filter(r=>!deferredLongSeries(r)),long=band.filter(deferredLongSeries);
  // Fill unused slots from lower-priority non-daily TV categories, keeping
  // higher ranks and shorter jobs first. Daily/news/talk archives remain a
  // separate last phase and cannot consume slots while other TV is waiting.
  const available=rank<5?ready.filter(r=>generalTvRank(r)<5):ready;
  const tvReady=[...new Set(available.map(generalTvRank))].sort((a,b)=>a-b).flatMap(category=>{
   const group=available.filter(r=>generalTvRank(r)===category);
   return [...prioritiseRecent(group.filter(r=>!deferredLongSeries(r))),...prioritiseRecent(group.filter(deferredLongSeries))];
  }), movieReady=prioritiseRecent(movies);
  const picked=[...tvReady.slice(0,8),...movieReady.slice(0,7),...tvReady.slice(8),...movieReady.slice(7)].slice(0,Math.max(1,Math.min(30,requestedLimit)));
  return {priority:ordinary.length||movies.length||!long.length?'general':'general-long',jobs:picked.map(r=>({id:r.id,kind:r.kind,tmdb_id:r.external_id,season:r.wwe_refresh===true?(r.wwe_refresh_season||999):(r.import_season||1),episode:r.wwe_refresh===true?(r.wwe_refresh_episode||0):(r.import_episode||0)}))};
 }
 if(cfg.search_status==='queued'&&cfg.search_id&&cfg.search_query)return {jobs:[],search:{id:cfg.search_id,query:cfg.search_query,terms:searchTerms(cfg.search_query)}};
 // A targeted priority phase requires only two queue reads, rather than
 // the many independent general/refresh/category lookups. Keep discovery
 // moving at a reduced cadence while the known wrestling backlog drains.
 if(cfg.wrestling_first===true&&cfg.auto_all===true){
  const wrestling=async(kind:string)=>{
   const filter={status:'approved',auto_import_authorized:true,source:'tmdb',kind};
   const classified=rowsOf(await db.DiscoveryCandidate.filter({...filter,wrestling_promotion:{$in:[...WRESTLING_SECTIONS]}},'import_updated',200));
   if(!Array.isArray(classified))throw Error('Wrestling queue unavailable');
   const legacy=classified.length<12?rowsOf(await db.DiscoveryCandidate.filter({...filter,wwe:true},'import_updated',100)):[];
   if(!Array.isArray(legacy))throw Error('Legacy wrestling queue unavailable');
   const distinct=new Map<string,any>();
   for(const r of [...classified,...legacy].filter(eligible).filter(isWrestling))if(!distinct.has(r.kind+':'+r.external_id))distinct.set(r.kind+':'+r.external_id,r);
   return [...distinct.values()].sort((a,b)=>String(a.import_updated||'').localeCompare(String(b.import_updated||'')));
  };
  const [tv,movies]=await Promise.all([wrestling('tv'),wrestling('movie')]);
  const remaining=tv.length||movies.length?[]:await readAll(db.DiscoveryCandidate,{status:'approved',auto_import_authorized:true,source:'tmdb',$or:[{wrestling_promotion:{$in:[...WRESTLING_SECTIONS]}},{wwe:true},{kind:'tv',external_id:{$in:priorityAewWeekly}}]});
  if(!Array.isArray(remaining))throw Error('Wrestling backlog confirmation unavailable');
  if(!tv.length&&!movies.length){
   // Include unclassified priority series and any eligible records hidden by the bounded priority reads.
   const seen=new Set<string>();
   for(const r of remaining.filter(eligible).filter(r=>isWrestling(r)||r.kind==='tv'&&priorityAewWeekly.includes(r.external_id))){
    const k=r.kind+':'+r.external_id;if(seen.has(k))continue;seen.add(k);
    (r.kind==='tv'?tv:movies).push(r);
   }
   if(!tv.length&&!movies.length)wrestlingDrained=true;
  }

  if(tv.length||movies.length){
   // A periodic wrestling discovery pass continues finding more events, without
   // consuming every other importer cycle. An explicit scan still gets serviced.
   const last=Date.parse(cfg.wwe_scan_last||'');
   const scanDue=cfg.wwe_auto===true&&(!cfg.wwe_scan_after||Date.parse(cfg.wwe_scan_after)<=Date.now())&&(!Number.isFinite(last)||Date.now()-last>=15*60000);
   if(scanDue)return {jobs:[],wweScan:{page:Math.max(1,Math.min(500,Number(cfg.wwe_scan_page)||1)),terms:WRESTLING_SEARCH_GROUPS[Math.max(0,Math.min(WRESTLING_SEARCH_GROUPS.length-1,Number(cfg.wrestling_scan_group)||0))]}};
   const weekly=[4656,1549,31991,4638,95275,126997,107566,...priorityAewWeekly];
   // Give a main programme one slot, then rotate oldest-worked TV and movie jobs.
   const main=tv.find(r=>weekly.includes(r.external_id));
   const tvOrdered=main?[main,...tv.filter(r=>r.id!==main.id)]:tv;
   const movieOrdered=prioritiseRecent(movies);
   const picked=[...tvOrdered.slice(0,8),...movieOrdered.slice(0,7),...tvOrdered.slice(8),...movieOrdered.slice(7)].slice(0,Math.max(1,Math.min(30,requestedLimit)));
   return {priority:'wrestling',jobs:picked.map(r=>({id:r.id,kind:r.kind,tmdb_id:r.external_id,season:r.wwe_refresh===true?(r.wwe_refresh_season||999):(r.import_season||1),episode:r.wwe_refresh===true?(r.wwe_refresh_episode||0):(r.import_episode||0)}))};
  }
 }
 if(cfg.enabled&&(workerScanRequested(cfg)||cfg.auto_all===true&&workerScanDue(cfg)))return {...(wrestlingDrained?{wrestlingDrained:true}:{}),jobs:[],scan:{page:Math.max(1,Math.min(10,Number(cfg.next_page)||1))}};
 if(cfg.wwe_auto===true&&(!cfg.wwe_scan_after||Date.parse(cfg.wwe_scan_after)<=Date.now()))return {...(wrestlingDrained?{wrestlingDrained:true}:{}),jobs:[],wweScan:{page:Math.max(1,Math.min(500,Number(cfg.wwe_scan_page)||1)),terms:WRESTLING_SEARCH_GROUPS[Math.max(0,Math.min(WRESTLING_SEARCH_GROUPS.length-1,Number(cfg.wrestling_scan_group)||0))]}};
 const rows=rowsOf(await db.DiscoveryCandidate.filter({status:'approved'},'import_updated',500));
 if(!Array.isArray(rows))throw Error('Queue unavailable');
 const jobs=rows.filter(eligible).filter(r=>r.wwe_refresh!==true&&!(cfg.auto_all===true&&deferredLongSeries(r))).sort((a,b)=>String(a.import_updated||'').localeCompare(String(b.import_updated||''))||(a.kind===b.kind?0:a.kind==='tv'?-1:1));
 if(cfg.import_speed==='fast'){
  const picked:any[]=[],seen=new Set<string>();
  const add=(r:any,refresh=false)=>{
   const key=r.kind+':'+r.external_id;
   if(seen.has(key))return false;
   seen.add(key);
   picked.push({id:r.id,kind:r.kind,tmdb_id:r.external_id,season:refresh?(r.wwe_refresh_season||999):(r.import_season||1),episode:refresh?(r.wwe_refresh_episode||0):(r.import_episode||0)});
   return true;
  };
  // Reserve slots for existing-library repair, wrestling and new releases.
  // Read targeted queues so the first 500 general candidates cannot hide priority titles.
  const minute=Math.floor(Date.now()/60000);
  const target=async(q:any,sort='import_updated',limit=100)=>(rowsOf(await db.DiscoveryCandidate.filter({status:'approved',...q},sort,limit))||[]).filter(eligible).filter((r:any)=>r.wwe_refresh!==true&&!(cfg.auto_all===true&&deferredLongSeries(r)));
  const active=rowsOf(await db.DiscoveryCandidate.filter({kind:'tv',auto_import_authorized:true,wwe_refresh:true},'wwe_latest_checked',100))||[];
  const pending=rowsOf(await db.DiscoveryCandidate.filter({kind:'tv',auto_import_authorized:true},'wwe_latest_checked',250))||[];
  const refreshRows=[...new Map([...active,...pending].map(r=>[r.id,r])).values()];
  const valid=refreshRows.filter(r=>refreshable(r)&&!(cfg.auto_all===true&&deferredLongSeries(r))&&['approved','added'].includes(r.status)&&r.source==='tmdb'&&validId(r.external_id));
  const order=(r:any)=>[4656,1549,31991].includes(r.external_id)&&!r.wwe_latest_checked?-1:0;
  valid.sort((a,b)=>order(a)-order(b)||String(a.wwe_latest_checked||'').localeCompare(String(b.wwe_latest_checked||'')));
  const refresh=valid.find(r=>r.wwe_refresh===true&&r.status==='approved')||valid.find(r=>!r.wwe_latest_checked||Date.now()-Date.parse(r.wwe_latest_checked)>=86400000);
  if(refresh){
   if(!refresh.wwe_refresh){
    await db.DiscoveryCandidate.update(refresh.id,{status:'approved',wwe_refresh:true,wwe_refresh_return:refresh.status==='added',wwe_refresh_season:0,wwe_refresh_episode:0,wwe_refresh_plan:[],refresh_found_new:false});
    add({...refresh,wwe_refresh_season:0,wwe_refresh_episode:0},true);
   }else add(refresh,true);
  }
  const tvCount=()=>picked.filter(x=>x.kind==='tv').length;
  const movieCount=()=>picked.filter(x=>x.kind==='movie').length;
  const take=(list:any[],kind:string,max:number,count:number)=>{
   let n=0;for(const r of list){if(n>=count||(kind==='tv'?tvCount():movieCount())>=max)break;if(r.kind===kind&&add(r))n++;}
  };
  const aewWeekly=await target({kind:'tv',external_id:{$in:priorityAewWeekly}},'import_updated',20);
  aewWeekly.sort((a,b)=>String(a.import_updated||'').localeCompare(String(b.import_updated||''))||priorityAewWeekly.indexOf(a.external_id)-priorityAewWeekly.indexOf(b.external_id));
  // Keep two slots available for requested full-series imports, leaving other queues capacity.
  take(aewWeekly,'tv',5,2);
  const library=await target({kind:'tv',library_backfill:true},'import_updated',150);
  const localFirst=library.filter(r=>(r.legacy_seasons||[]).length||Number(r.library_missing_estimate||0)>0);
  take(localFirst,'tv',5,2);
  if(tvCount()<3)take(library,'tv',5,3-tvCount());
  const promotion=WRESTLING_SECTIONS[minute%WRESTLING_SECTIONS.length];
  const wrestlingTV=cfg.auto_all===true?await target({kind:'tv',wrestling_promotion:promotion}):[];
  const wweTV=cfg.auto_all===true?await target({kind:'tv',wrestling_promotion:'WWE'}):[];
  const weekly=[4656,1549,31991,4638,95275,126997,107566,...priorityAewWeekly];
  const main=[...wweTV,...wrestlingTV].filter(r=>weekly.includes(r.external_id));
  // One rotated promotion and one main-programme slot, when available.
  const wrestlingCap=minute%3===0?4:5;
  take(wrestlingTV,'tv',wrestlingCap,1);
  take(main,'tv',wrestlingCap,1);
  take([...wweTV,...wrestlingTV],'tv',wrestlingCap,Math.max(0,wrestlingCap-tvCount()));
  const animeTV=cfg.auto_all===true?await target({kind:'tv',anime:true}):[];
  // A reserved rotating slot keeps lower-priority categories moving rather than starving.
  if(tvCount()<5&&minute%6===3)take(animeTV,'tv',5,1);
  if(tvCount()<5&&minute%6===0)take(jobs.filter(r=>!isWrestling(r)&&!r.anime&&!r.library_backfill),'tv',5,1);
  take([...library,...wweTV,...wrestlingTV,...animeTV,...jobs],'tv',5,5-tvCount());
  const ppv=cfg.auto_all===true?await target({kind:'movie',wrestling_promotion:promotion}):[];
  const wweMovies=cfg.auto_all===true?await target({kind:'movie',wrestling_promotion:'WWE'}):[];
  const recent=cfg.auto_all===true?await target({kind:'movie'},'-year',100):[];
  take(ppv,'movie',3,1);
  take(wweMovies,'movie',3,1);
  take(recent,'movie',3,1);
  if(movieCount()<3&&cfg.auto_all===true)take(await target({kind:'movie',anime:true}),'movie',3,1);
  take(jobs,'movie',3,3-movieCount());
  return {...(wrestlingDrained?{wrestlingDrained:true}:{}),jobs:picked};
 }
 const refreshSlot=!jobs.length||Math.floor(Date.now()/60000)%3===0;
 if((cfg.wwe_auto===true||cfg.auto_all===true)&&(cfg.auto_all!==true||refreshSlot)){
  const filter={kind:'tv',...(cfg.auto_all===true?{}:{wwe:true}),auto_import_authorized:true};
  const active=rowsOf(await db.DiscoveryCandidate.filter({...filter,wwe_refresh:true},'wwe_latest_checked',100))||[];
  const pending=rowsOf(await db.DiscoveryCandidate.filter(filter,'wwe_latest_checked',250))||[];
  const all=[...new Map([...active,...pending].map(r=>[r.id,r])).values()];
  const valid=all.filter(r=>refreshable(r)&&!(cfg.auto_all===true&&deferredLongSeries(r))&&['approved','added'].includes(r.status)&&r.source==='tmdb'&&validId(r.external_id));
  const order=(r:any)=>[4656,1549,31991].includes(r.external_id)&&!r.wwe_latest_checked?-1:0;
  valid.sort((a,b)=>order(a)-order(b)||String(a.wwe_latest_checked||'').localeCompare(String(b.wwe_latest_checked||'')));
  const refresh=valid.find(r=>r.wwe_refresh===true&&r.status==='approved')||valid.find(r=>!r.wwe_latest_checked||Date.now()-Date.parse(r.wwe_latest_checked)>=86400000);
  if(refresh){
   if(!refresh.wwe_refresh)await db.DiscoveryCandidate.update(refresh.id,{status:'approved',wwe_refresh:true,wwe_refresh_return:refresh.status==='added',wwe_refresh_season:0,wwe_refresh_episode:0,wwe_refresh_plan:[],refresh_found_new:false});
   return {...(wrestlingDrained?{wrestlingDrained:true}:{}),jobs:[{id:refresh.id,kind:'tv',tmdb_id:refresh.external_id,season:refresh.wwe_refresh_season||999,episode:refresh.wwe_refresh_episode||0}]};
  }
 }
 if(cfg.auto_all!==true){
  const done=rowsOf(await db.DiscoveryCandidate.filter({status:'added',kind:'tv',auto_import_authorized:true},'import_updated',100))||[];
  const row=done.find(r=>r.catalog_id&&r.source==='tmdb'&&validId(r.external_id)&&Number.isFinite(Date.parse(r.import_updated||''))&&Date.now()-Date.parse(r.import_updated)>=86400000);
  if(row){
   const season=Math.max(1,(row.import_season||1)-1);
   await db.DiscoveryCandidate.update(row.id,{status:'approved',import_season:season,import_episode:0,import_updated:now(),import_error:''});
   jobs.unshift({...row,status:'approved',import_season:season,import_episode:0});
  }
 }
 // Alternate steady historical imports with recent-season checks and recent movie releases.
 if(cfg.auto_all===true&&Math.floor(Date.now()/60000)%3===1){
  const recentMovie=jobs.filter(r=>r.kind==='movie'&&!r.import_updated).sort((a,b)=>Number(b.year||0)-Number(a.year||0)||String(b.first_seen||'').localeCompare(String(a.first_seen||'')))[0];
  if(recentMovie)return {...(wrestlingDrained?{wrestlingDrained:true}:{}),jobs:[{id:recentMovie.id,kind:'movie',tmdb_id:recentMovie.external_id,season:1,episode:0}]};
 }
 return {...(wrestlingDrained?{wrestlingDrained:true}:{}),jobs:jobs.slice(0,1).map(r=>({id:r.id,kind:r.kind,tmdb_id:r.external_id,season:r.import_season||1,episode:r.import_episode||0}))};
}
async function mappings(db:any,videos:any[],tmdbId:number,actor:string){
 if(!videos.length)return;
 const pending=videos.filter(v=>!v.has_playback&&!(typeof v.video_url==='string'&&v.video_url.trim()));
 if(db.ProtectedMediaSource&&pending.length){
  const hosted=rowsOf(await db.ProtectedMediaSource.filter({video_id:{$in:pending.map(v=>v.id)}},'id',200));
  if(!Array.isArray(hosted)||hosted.length>=200)throw Error('Hosted source lookup failed');
  const seen=new Set<string>(),blocked=new Set<string>();
  for(const row of hosted){if(seen.has(row.video_id))throw Error('Conflicting hosted media sources');seen.add(row.video_id);if(typeof row.video_url==='string'&&row.video_url.trim())blocked.add(row.video_id);}
  videos=pending.filter(v=>!blocked.has(v.id));
 }else videos=pending;
 if(!videos.length)return;
 const ids=videos.map(v=>v.id),query={video_id:{$in:ids}};
 const list=async()=>{const r=rowsOf(await db.LicensedEmbedSource.filter(query,'id',200));if(!Array.isArray(r)||r.length>=200)throw Error('Mapping lookup failed');return r;};
 let rows=await list();const creates:any[]=[];
 for(const v of videos){
  const mapping=validateMapping(v,tmdbId);if(!mapping)throw Error('Invalid mapping');
  const matches=rows.filter(r=>r.video_id===v.id);
  if(matches.length>1)throw Error('Conflicting mapping');
  if(matches.length===1&&matches[0].enabled===false)continue;
  if(matches.length===0)creates.push({video_id:v.id,provider:'framextv',...mapping,enabled:true,authorized:true,updated_by:actor,updated_at:now()});
 }
 if(creates.length){await db.LicensedEmbedSource.bulkCreate(creates);rows=await list();}
 for(const v of videos){const mapping=validateMapping(v,tmdbId),matches=rows.filter(r=>r.video_id===v.id),r=matches[0];
  if(matches.length===1&&r.enabled===false)continue;
  if(matches.length!==1||!mapping||r.provider!=='framextv'||r.authorized!==true||r.enabled!==true||r.tmdb_id!==tmdbId||r.season!==mapping.season||r.episode!==mapping.episode)throw Error('Mapping not verified');
 }
 const ready=videos.filter(v=>!v.has_external_playback&&rows.some(r=>r.video_id===v.id&&r.enabled===true&&r.authorized===true));
 // Both released and upcoming groups receive identical fields, so updateMany
 // replaces up to 40 individual API writes with at most two bounded writes.
 // The existing source and identity checks above still apply to every record.
 if(typeof db.Video.updateMany==='function'){
  for(const coming_soon of [false,true]){
   const ids=ready.filter(v=>!releaseDelayElapsed(v.release_date)===coming_soon).map(v=>v.id);
   if(!ids.length)continue;
   await db.Video.updateMany({id:{$in:ids},has_playback:{$ne:true},has_external_playback:{$ne:true}},{$set:{has_external_playback:true,coming_soon,content_updated_at:now()}});
  }
 }else{
  for(let i=0;i<ready.length;i+=5)await Promise.all(ready.slice(i,i+5).map(v=>db.Video.update(v.id,{has_external_playback:true,coming_soon:!releaseDelayElapsed(v.release_date),content_updated_at:now()})));
 }
}
export async function markImportFailure(db:any,id:any){
 if(typeof id!=='string'||id.length>256)return {status:'invalid'};
 const list=rowsOf(await db.DiscoveryCandidate.filter({id},'id',2)),row=list?.length===1?list[0]:null;
 if(!eligible(row))return {status:'ignored'};
 await db.DiscoveryCandidate.update(id,{...(row.wwe_refresh?{wwe_refresh:false,wwe_refresh_return:false,wwe_refresh_season:0,wwe_refresh_episode:0,wwe_latest_checked:now(),...(row.wwe_refresh_return?{status:'added'}:{})}:{}),import_error:'Import will be retried. Metadata or catalogue operation did not complete.',import_updated:now()});
 return {status:'retry'};
}
export async function ingestApproved(db:any,b:any,context?:any){
 const cfg=context?context.config:await getDiscoveryControl(db);if(!cfg?.authorized)return {status:'disabled'};
 if(typeof b.id!=='string'||!b.id||b.id.length>256)return {status:'invalid'};
 const list=context?context.candidates.filter((r:any)=>r.id===b.id):rowsOf(await db.DiscoveryCandidate.filter({id:b.id},'id',2)),row=list?.length===1?list[0]:null;
 if(generalDuplicateReview(row))return {status:'review',created:0};
 if(!eligible(row))return {status:'ignored'};
 const meta=mediaMetadata(row.kind,b.detail||{});if(!meta||meta.tmdb_id!==row.external_id)return markImportFailure(db,row.id);
 if(row.anime===true)meta.genres=[...new Set(['Anime',...(meta.genres||[])])];
 const stamp=now(),actor=row.auto_import_by||'approved-catalogue-import';
 const seasonParts=row.kind==='tv'&&Array.isArray(b.detail?.seasons)?b.detail.seasons.filter((x:any)=>validId(x.season_number,999)):[];
 const seasonCount=row.kind==='tv'?Math.max(new Set(seasonParts.map((x:any)=>x.season_number)).size,validId(b.detail?.number_of_seasons,999)?b.detail.number_of_seasons:0):0;
 const countParts=seasonParts.filter((x:any)=>Number.isSafeInteger(x.episode_count)&&x.episode_count>=0);
 const episodeCount=row.kind==='tv'?Math.max(countParts.reduce((total:number,x:any)=>total+x.episode_count,0),validId(b.detail?.number_of_episodes)?b.detail.number_of_episodes:0):0;
 const genres=row.kind==='tv'&&Array.isArray(b.detail?.genres)?b.detail.genres.map((g:any)=>g.id).filter((n:any)=>validId(n,99999)):null;
 const countFields={...(seasonCount?{metadata_season_count:seasonCount,metadata_count_checked_at:stamp,...(episodeCount?{metadata_episode_count:episodeCount}:{})}:{}),...(genres?{metadata_genre_ids:genres}:{})};
 const save=(data:any)=>db.DiscoveryCandidate.update(row.id,{...countFields,...data,import_updated:stamp,import_error:''});
 try{
 // Newly identified lower-priority categories return to the queue before any writes.
 if(cfg.auto_all===true&&row.kind==='tv'&&!isWrestling(row)&&genres&&generalTvRank({...row,metadata_genre_ids:genres})>generalTvRank(row)){await save({});return {status:'progress',created:0,deferred:'category'};}
 // The first metadata lookup can reveal a long show that was not classified
 // previously. Record its season count only; retain its exact import cursor.
 if(cfg.auto_all===true&&row.kind==='tv'&&!isWrestling(row)&&!priorityAewWeekly.includes(row.external_id)&&(seasonCount>3||episodeCount>200)&&!deferredLongSeries(row)){
  await save({});return {status:'progress',created:0,deferred:'long-series',seasons:seasonCount};
 }
 if(row.kind==='movie'){
  const catalog=context?(context.movieCatalog??=await getCatalogRows(db,{movieOnly:true,pageSize:1000})):await getCatalogRows(db,{movieOnly:true,pageSize:1000});
  const own=catalog.movie.filter(v=>v.discovery_import_id===row.id);
  if(own.length>1)throw Error('Duplicate import records');
  if(!own.length&&isExisting(row,catalog.movie)){await save({status:'existing'});return {status:'existing'};}
  const collection=await wweGroup(db,row,meta);
  const video=own[0]||await db.Video.create({...meta,...(collection?{franchise_id:collection.id}:await movieCollection(db,b.detail)),discovery_import_id:row.id,content_type:'movie',coming_soon:true,has_playback:false,has_external_playback:false,quality:'Unknown'});
  if(!video?.id)throw Error('Missing movie ID');
  if(context&&!own.length)catalog.movie.push(video);
  await save({catalog_id:video.id});
  await mappings(db,[video],row.external_id,actor);
  await save({status:'added'});return {status:'added',created:own.length?0:1};
 }
 const seasons=Array.isArray(b.detail.seasons)?[...new Set(b.detail.seasons.map((s:any)=>s.season_number).filter((n:any)=>validId(n,999)))].sort((a:any,b:any)=>a-b) as number[]:[];
 if(row.wwe_refresh===true&&!row.wwe_refresh_season){
  const aired=airedSeasonNumbers(b.detail,stamp),latest=aired.at(-1),previous=isWrestling(row)&&b.detail.seasons.some((x:any)=>x.air_date)?aired.at(-2):undefined;
  const upcoming=(b.detail.seasons||[]).filter((x:any)=>validId(x.season_number,999)&&Date.parse(x.air_date)>Date.parse(stamp)&&Date.parse(x.air_date)<=Date.parse(stamp)+120*86400000).sort((a:any,b:any)=>a.season_number-b.season_number)[0]?.season_number;
  const plan=[...new Set([latest,previous,upcoming].filter(Boolean))];
  await save(plan.length?{wwe_refresh_season:plan[0],wwe_refresh_episode:0,wwe_refresh_plan:plan,refresh_found_new:false}:{wwe_refresh:false,wwe_refresh_return:false,wwe_latest_checked:stamp,...(row.wwe_refresh_return?{status:'added'}:{})});
  return {status:'progress',created:0};
 }
 const cursor=row.wwe_refresh===true?row.wwe_refresh_season:row.import_season||1,season=seasons.find(n=>n>=cursor);
 if(season!==undefined&&(b.season?.season_number!==season||!Array.isArray(b.season.episodes)||b.season.episodes.length>10000))return markImportFailure(db,row.id);
 const legacy=Array.isArray(row.legacy_seasons)&&row.legacy_seasons.length>0;
 if(season===undefined){await save({status:'added',library_backfill:false,wwe_refresh:false,wwe_refresh_return:false,wwe_latest_checked:stamp});return {status:'added',created:0};}
 let parent:any;
 if(legacy){
  const resolved=await legacySeasonParent(db,row,meta,season,b);parent=resolved.parent;if(context)context.series=undefined;
 }else{
 const allSeries=context?(context.series??=await readAll(db.Series)):await readAll(db.Series);
 const hits=allSeries.filter(s=>!s.duplicate_of&&(s.discovery_import_id===row.id||s.id===row.catalog_id||isExisting(row,[s])));
 if(hits.length>1)throw Error('Conflicting series');
 parent=hits[0];if(parent&&(parent.is_adult||parent.tmdb_id&&parent.tmdb_id!==row.external_id))throw Error('Conflicting series ID');
 if(!parent){parent=await db.Series.create({...meta,discovery_import_id:row.id});if(!parent?.id)throw Error('Missing series ID');if(context)allSeries.push(parent);}
 const collection=await wweGroup(db,row,meta);
 if(collection&&parent.franchise_id!==collection.id){await db.Series.update(parent.id,{franchise_id:collection.id});parent={...parent,franchise_id:collection.id};}
 if(row.anime===true&&!(parent.genres||[]).includes('Anime')){await db.Series.update(parent.id,{genres:[...new Set(['Anime',...(parent.genres||[])])]});parent={...parent,genres:[...new Set(['Anime',...(parent.genres||[])])]};}
 parent=await ensureSeriesFranchise(db,parent);
 if(!parent.cover_image&&parent.franchise_id){
  const collection=rowsOf(await db.Franchise.filter({id:parent.franchise_id},'id',2));
  const cover=meta.cover_image||(collection?.length===1?collection[0].cover_image:'');
  if(cover){await db.Series.update(parent.id,{cover_image:cover});parent={...parent,cover_image:cover};}
 }
 if(context){const i=allSeries.findIndex((r:any)=>r.id===parent.id);if(i>=0)allSeries[i]=parent;}
 await save({catalog_id:parent.id});
 }
 const episodes=b.season.episodes.map((e:any)=>normalizeEpisode(e,season)).filter(Boolean).sort((a:any,b:any)=>a.episode_number-b.episode_number);
 if(new Set(episodes.map((e:any)=>e.episode_number)).size!==episodes.length)throw Error('Duplicate provider episodes');
 const after=season===cursor?(row.wwe_refresh===true?row.wwe_refresh_episode||0:row.import_episode||0):0;
 // Double only the bulk-worker historical non-wrestling episode windows.
 // Manual, legacy and wrestling refreshes retain their conservative limits.
 const fastBackfill=Boolean(context&&cfg.auto_all===true&&!isWrestling(row)&&!legacy&&row.wwe_refresh!==true);
 const remaining=episodes.filter((e:any)=>e.episode_number>after),batch=remaining.slice(0,cfg.import_speed==='fast'?(fastBackfill?80:40):15);
 const query=legacy?{series_id:parent.id}:{series_id:parent.id,season_number:season},current=(await readAll(db.Video,query)).filter(v=>!v.duplicate_of);
 const known=legacy?legacyEpisodeIndex(current,episodes):null;
 if(known&&known.uncertain.length&&episodes.some(e=>!known.numbers.has(e.episode_number))){
  const review=[...new Set([...(row.legacy_review_seasons||[]),season])];
  const next=season+1,done=!seasons.some(n=>n>=next);
  await save({legacy_review_seasons:review,...(row.wwe_refresh===true?{wwe_refresh:false,wwe_refresh_return:false,wwe_refresh_season:0,wwe_refresh_episode:0,wwe_latest_checked:stamp,...(row.wwe_refresh_return?{status:'added'}:{})}:{import_season:next,import_episode:0,...(done?{status:'added',library_backfill:false}:{})})});
  return {status:'review',season,created:0};
 }

 const creates=batch.filter((e:any)=>!(known?known.numbers.has(e.episode_number):current.some(v=>Number(v.episode_number)===e.episode_number))).map((e:any)=>({title:e.title,description:e.description,thumbnail_url:e.image||meta.cover_image||'',tmdb_id:row.external_id,series_id:parent.id,season_number:season,episode_number:e.episode_number,content_type:'episode',discovery_import_id:row.id,is_adult:false,coming_soon:true,has_playback:false,has_external_playback:false,quality:'Unknown',...(e.air_date?{release_date:e.air_date,release_year:Number(e.air_date.slice(0,4))}:{}),...(e.duration?{duration:e.duration+' min'}:{})}));
 if(creates.length)await db.Video.bulkCreate(creates);
 const verified=creates.length?(await readAll(db.Video,query)).filter(v=>!v.duplicate_of):current;
 const own=[];
 const localHints=Array.isArray(b.local_sources)?b.local_sources.slice(0,10000):[];
 for(const ep of batch){
  // A unique on-disk match is attached before external mapping is considered.
  const urls=localHints.filter((x:any)=>x.episode===ep.episode_number&&x.season===season).map((x:any)=>localEpisodeUrl(x.url,season,ep.episode_number)).filter(Boolean);
  const localMatches=known?.numbers.get(ep.episode_number)||verified.filter(v=>Number(v.episode_number)===ep.episode_number);
  if(urls.length===1&&localMatches.length===1&&await attachLocalEpisode(db,localMatches[0],urls[0]))continue;if(known?.numbers.has(ep.episode_number)&&!known.numbers.get(ep.episode_number)?.some(v=>v.discovery_import_id===row.id&&!v.has_external_playback))continue;
  const matches=verified.filter(v=>Number(v.episode_number)===ep.episode_number&&(!legacy||v.discovery_import_id===row.id));
  if(matches.length!==1)throw Error('Missing or conflicting episode');
  const match=matches[0];
  if(match.discovery_import_id===row.id&&match.coming_soon&&ep.air_date&&match.release_date!==ep.air_date&&!(await hasHostedSource(db,match))&&(!db.ScheduledRelease||!(await db.ScheduledRelease.filter({video_id:match.id},'id',1)).length))await db.Video.update(match.id,{release_date:ep.air_date,release_year:Number(ep.air_date.slice(0,4))});
  if(match.discovery_import_id===row.id&&!match.has_external_playback)own.push(match);
 }
 await mappings(db,own,row.external_id,actor);
 const more=remaining.length>batch.length,next=more?season:season+1,done=!more&&!seasons.some(n=>n>=next);
 if(row.wwe_refresh===true){
  const aired=airedSeasonNumbers(b.detail,stamp);
  // Current season first. For wrestling, also check the previous aired season.
  const plan=Array.isArray(row.wwe_refresh_plan)&&row.wwe_refresh_plan.includes(season)?row.wwe_refresh_plan.slice(row.wwe_refresh_plan.indexOf(season)+1):[];
  const previous=Array.isArray(row.wwe_refresh_plan)&&row.wwe_refresh_plan.includes(season)?plan[0]:(isWrestling(row)&&season===aired.at(-1)&&b.detail.seasons.some((x:any)=>x.air_date)?aired.at(-2):undefined);
  const found=row.refresh_found_new===true||creates.length>0;
  const backfill=found?{status:'approved',library_backfill:true,...(row.wwe_refresh_return?{import_season:1,import_episode:0}:{})}:row.wwe_refresh_return?{status:'added'}:{};
  await save({imported_episodes:(row.imported_episodes||0)+creates.length,...(more?{wwe_refresh_episode:batch[batch.length-1].episode_number,refresh_found_new:found}:previous?{wwe_refresh_season:previous,wwe_refresh_episode:0,refresh_found_new:found}:{wwe_refresh:false,wwe_refresh_return:false,wwe_refresh_season:0,wwe_refresh_episode:0,wwe_refresh_plan:[],refresh_found_new:false,wwe_latest_checked:stamp,...backfill})});
  return {status:'progress',created:creates.length,season};
 }
 await save({import_season:next,import_episode:more?batch[batch.length-1].episode_number:0,imported_episodes:(row.imported_episodes||0)+creates.length,...(done?{status:'added',library_backfill:false}:{})});
 return {status:done?'added':'progress',created:creates.length,season};
 }catch(e:any){if(e?.name==='ImportBudgetStop'||Number(e?.response?.status||e?.status)===429)throw e;return markImportFailure(db,row.id);}
}

export async function ingestApprovedBatch(db:any,jobs:any[],limits:any){
 if(!Array.isArray(jobs)||!jobs.length||jobs.length>15||jobs.some(j=>!j||typeof j.id!=='string'||!j.id||j.id.length>256)||new Set(jobs.map(j=>j.id)).size!==jobs.length)return {status:'invalid',results:[],usage:emptyUsage()};
 const measured=budgetDb(db,limits),safe=measured.db,results:any[]=[];
 try{
  const config=await getDiscoveryControl(safe);
  const candidates=rowsOf(await safe.DiscoveryCandidate.filter({id:{$in:jobs.map(j=>j.id)}},'id',jobs.length+1));
  if(!Array.isArray(candidates)||new Set(candidates.map((r:any)=>r.id)).size!==candidates.length)throw Error('Invalid candidate batch');
  const context={config,candidates};
  for(const job of jobs){
   const result=await ingestApproved(safe,job,context);
   results.push({id:job.id,...result});
  }
  return {status:'ok',results,usage:measured.usage};
 }catch(e:any){
  if(e?.name==='ImportBudgetStop')return {status:'budget_stop',results,usage:measured.usage};
  if(rateLimited(e))return {status:'rate_limited',retry_after:retryAfter(e),results,usage:measured.usage};
  return {status:'retry',results,usage:measured.usage};
 }
}
