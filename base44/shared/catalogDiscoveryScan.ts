import {nextSearchState} from './discoverySearch.ts';
import {isWweTitle,wrestlingPromotion,WRESTLING_SEARCH_GROUPS} from './wrestling.ts';
const source='tmdb';
export const DISCOVERY_PAGE_LIMIT=50;
export const normalizeTitle=(x:unknown)=>String(x||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const yearOf=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)?Number(v.slice(0,4)):0;
export function isExisting(candidate:any,rows:any[]){
 const title=normalizeTitle(candidate.title);
 return rows.some(r=>(Number.isSafeInteger(candidate.external_id)&&r.tmdb_id===candidate.external_id)||Boolean(title&&normalizeTitle(r.title)===title&&(!candidate.year||!r.release_year||Number(r.release_year)===candidate.year)));
}
export function normalizeCandidate(kind:string,item:any){
 if(!item||item.adult!==false||!Number.isSafeInteger(item.id)||item.id<=0||!['movie','tv'].includes(kind))return null;
 const title=String(kind==='movie'?item.title||'':item.name||'').trim().slice(0,200);
 if(!title)return null;
 return {source,external_id:item.id,kind,title,anime:item.original_language==="ja"&&Array.isArray(item.genre_ids)&&item.genre_ids.includes(16),year:yearOf(kind==='movie'?item.release_date:item.first_air_date),overview:String(item.overview||'').slice(0,1000),poster_path:typeof item.poster_path==='string'&&/^\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/.test(item.poster_path)?item.poster_path:''};
}
export async function getDiscoveryControl(db:any){
 const rows=await db.DiscoveryControl.filter({key:'tmdb'},'id',2);
 if(rows.length>1)throw Error('Conflicting discovery settings');
 return rows[0]||null;
}
export async function getCatalogRows(db:any,options:{movieOnly?:boolean,pageSize?:number,since?:string}={}){
 const size=options.pageSize||500;
 const read=async(entity:any,query?:any)=>{
  const rows=[],seen=new Set();for(let i=0;i<40;i++){const raw=query&&typeof entity.filter==='function'?await entity.filter(query,'id',size,i*size):await entity.list('id',size,i*size);const page=Array.isArray(raw)?raw:raw?.items;if(!Array.isArray(page)||page.length>size||page.some(r=>!r.id||seen.has(r.id)))throw Error('Incomplete library scan');for(const r of page){seen.add(r.id);rows.push(r);}if(page.length<size)return rows;}
  throw Error('Library scan limit reached');
 };
 const changed=options.since?{updated_date:{$gte:options.since}}:{};
 const [video,series]=await Promise.all([read(db.Video,{content_type:{$nin:["episode","book"]},...changed}),options.movieOnly?Promise.resolve([]):read(db.Series,options.since?changed:undefined)]);
 return {movie:video.filter(v=>!v.duplicate_of&&!v.youtube_video_id&&!String(v.series_id||"").trim()&&v.content_type!=='episode'&&v.content_type!=='book'),tv:series.filter(s=>!s.duplicate_of)};
}
async function tmdbList(path:string,key:string,page:number,params:Record<string,string>={}){
 const url=new URL('https://api.themoviedb.org/3/'+path);url.searchParams.set('api_key',key);url.searchParams.set('language','en-GB');url.searchParams.set('page',String(page));
 for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
 let r;try{r=await fetch(url,{headers:{accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(12000)});}catch(e){throw Error('Metadata provider connection failed');}
 if(!r.ok)throw Error('Metadata provider returned HTTP '+r.status);
 const data=await r.json();if(!Array.isArray(data.results))throw Error('Invalid metadata response');return data.results.slice(0,20);
}
export async function discoveryScan(db:any,key:string|undefined,manual=false,now=new Date()){
 const config=await getDiscoveryControl(db);
 if(!config?.enabled||!config.authorized)return {status:'disabled'};
 if(!key)return {status:'missing_key'};
 const elapsed=now.getTime()-Date.parse(config.last_attempt||'');
 if(Number.isFinite(elapsed)&&elapsed<(manual||config.last_error?300000:20*3600000))return {status:'recently_scanned'};
 const page=Math.max(1,Math.min(DISCOVERY_PAGE_LIMIT,Number(config.next_page)||1));const stamp=now.toISOString();
 await db.DiscoveryControl.update(config.id,{last_attempt:stamp,last_error:''});
 let phase='metadata';
 try{
  const lists=await Promise.all([tmdbList('movie/now_playing',key,1),tmdbList('tv/on_the_air',key,1),tmdbList('movie/popular',key,page),tmdbList('tv/popular',key,page),tmdbList('movie/upcoming',key,page),tmdbList('tv/airing_today',key,page)]);
  phase='library';
  const catalog=await getCatalogRows(db,{pageSize:1000});
  phase='candidate records';
  const {added,existing}=await ingestLists(db,catalog,lists,stamp,false,config.auto_all===true);
  await db.DiscoveryControl.update(config.id,{last_success:stamp,last_error:'',next_page:page===DISCOVERY_PAGE_LIMIT?1:page+1,added_count:added,existing_count:existing});
  return {status:'ok',added,existing};
 }catch(e){const safe=['Metadata provider connection failed','Invalid metadata response','Incomplete library scan','Library scan limit reached'];const msg=e instanceof Error&&(/^Metadata provider returned HTTP \d{3}$/.test(e.message)||safe.includes(e.message))?e.message:'Scan failed during '+phase+'. Retry later.';await db.DiscoveryControl.update(config.id,{last_error:msg});return {status:'error',error:msg};}
}

async function candidateIndex(db:any,candidates?:any[]){
 if(candidates&&typeof db.DiscoveryCandidate.filter==='function'){
  const ids=[...new Set(candidates.map(c=>c.external_id))],map=new Map<string,any[]>(),seen=new Set();
  for(let i=0;i<ids.length;i+=100){
   const part=ids.slice(i,i+100);
   for(let page=0;page<20;page++){
    const raw=await db.DiscoveryCandidate.filter({source,external_id:{$in:part}},'id',500,page*500);
    const rows=Array.isArray(raw)?raw:raw?.items;
    if(!Array.isArray(rows)||rows.length>500||rows.some(r=>!r.id||seen.has(r.id)||!part.includes(r.external_id)))throw Error('Incomplete candidate scan');
    for(const r of rows){seen.add(r.id);const k=r.source+':'+r.kind+':'+r.external_id;map.set(k,[...(map.get(k)||[]),r]);}
    if(rows.length<500)break;if(page===19)throw Error('Candidate scan limit reached');
   }
  }
  return map;
 }
 const map=new Map<string,any[]>(),seen=new Set();
 for(let i=0;i<40;i++){const raw=await db.DiscoveryCandidate.list('id',500,i*500);const page=Array.isArray(raw)?raw:raw?.items;
 if(!Array.isArray(page)||page.length>500||page.some(r=>!r.id||seen.has(r.id)))throw Error('Incomplete candidate scan');
 for(const r of page){seen.add(r.id);const key=r.source+':'+r.kind+':'+r.external_id;map.set(key,[...(map.get(key)||[]),r]);}
 if(page.length<500)return map;}
 throw Error('Candidate scan limit reached');
}
async function ingestLists(db:any,catalog:any,lists:any[],stamp:string,includeExistingMovies=false,autoAll=false){
  const collected=new Map<string,any>();
  lists.forEach((list,i)=>{const kind=i%2?'tv':'movie';for(const item of list){const data=normalizeCandidate(kind,item);if(data)collected.set(kind+':'+data.external_id,data);}});
  const index=await candidateIndex(db,[...collected.values()]);
  let added=0,existing=0;const creates:any[]=[];
  for(const candidate of collected.values()){
   const old=index.get(source+':'+candidate.kind+':'+candidate.external_id)||[];
   if(old.length>1)continue;
   const inLibrary=isExisting(candidate,catalog[candidate.kind]);
   const exact=catalog[candidate.kind].filter((r:any)=>r.tmdb_id===candidate.external_id&&!r.is_adult);
   const canAuto=autoAll&&(!inLibrary||candidate.kind==='tv'&&exact.length===1);
   const approval=canAuto?{status:'approved',auto_import_authorized:true,auto_import_by:'owner-authorized-catalogue',...(exact.length===1?{catalog_id:exact[0].id}:{})}:{};
   if(inLibrary)existing++;
   const prior=old[0];
   if(prior){
    if(prior.status==='pending'||prior.status==='existing'&&canAuto){
      await db.DiscoveryCandidate.update(prior.id,{...candidate,last_seen:stamp,...(canAuto?approval:inLibrary?{status:'existing'}:{})});
    }else if(inLibrary&&prior.status==='approved'&&prior.auto_import_authorized!==true){
      await db.DiscoveryCandidate.update(prior.id,{status:'existing',last_seen:stamp});
    }
    continue;
   }
   if(inLibrary&&candidate.kind==='movie'&&!includeExistingMovies)continue;
   creates.push({...candidate,status:inLibrary?'existing':'pending',...approval,first_seen:stamp,last_seen:stamp});
   if(!inLibrary)added++;
  }

 for(let i=0;i<creates.length;i+=50)await db.DiscoveryCandidate.bulkCreate(creates.slice(i,i+50));
 return {added,existing};
}
export const workerScanRequested=(cfg:any)=>Number.isFinite(Date.parse(cfg?.scan_requested_at||""))&&Date.parse(cfg.scan_requested_at)>(Date.parse(cfg.last_attempt||"")||0);
export function workerScanDue(cfg:any,now=new Date()){
 if(!cfg?.enabled||!cfg.authorized)return false;
 if(workerScanRequested(cfg))return true;
 const since=now.getTime()-Date.parse(cfg.last_success||'');
 const attempt=now.getTime()-Date.parse(cfg.last_attempt||'');
 return (!Number.isFinite(since)||since>=(cfg.auto_all===true?4:20)*3600000)&&(!cfg.last_error||!Number.isFinite(attempt)||attempt>=900000);
}
export async function discoveryWorkerSettings(db:any,now=new Date()){
 const config=await getDiscoveryControl(db);
 const elapsed=now.getTime()-Date.parse(config?.last_success||'');
 return {enabled:!!(config?.enabled&&config.authorized),due:workerScanDue(config,now),page:Math.max(1,Math.min(DISCOVERY_PAGE_LIMIT,Number(config?.next_page)||1))};
}
export async function ingestWorkerDiscovery(db:any,lists:any,page:any,now=new Date()){
 const config=await getDiscoveryControl(db);if(!config?.enabled||!config.authorized)return {status:'disabled'};
 const elapsed=now.getTime()-Date.parse(config.last_success||'');if(!workerScanDue(config,now))return {status:'recently_scanned'};
 const expected=Math.max(1,Math.min(DISCOVERY_PAGE_LIMIT,Number(config.next_page)||1));
 if(page!==expected||!Array.isArray(lists)||![4,6].includes(lists.length)||lists.some(list=>!Array.isArray(list)||list.length>20))return {status:'error',error:'Invalid worker metadata batch'};
 const stamp=now.toISOString();await db.DiscoveryControl.update(config.id,{last_attempt:stamp,last_error:''});let phase='library';
 try{const catalog=await getCatalogRows(db,{pageSize:1000});phase='candidate records';const {added,existing}=await ingestLists(db,catalog,lists,stamp,false,config.auto_all===true);
 await db.DiscoveryControl.update(config.id,{last_success:stamp,last_error:'',next_page:page===DISCOVERY_PAGE_LIMIT?1:page+1,added_count:added,existing_count:existing});return {status:'ok',added,existing};}
 catch(e){const safe=['Incomplete library scan','Library scan limit reached','Incomplete candidate scan','Candidate scan limit reached'];const msg=e instanceof Error&&safe.includes(e.message)?e.message:'Worker scan failed during '+phase+'.';await db.DiscoveryControl.update(config.id,{last_error:msg});return {status:'error',error:msg};}
}


// Metadata-only discovery. Playback rights/availability are not asserted by this scan.
export async function animeDiscoveryScan(db:any,key:string|undefined){
 const cfg=await getDiscoveryControl(db);
 if(!cfg?.authorized||!key)return {status:'disabled'};
 const params={with_genres:'16',with_original_language:'ja',include_adult:'false',sort_by:'popularity.desc'};
 const lists:any[]=[];
 for(let page=1;page<=4;page++){
  const pair=await Promise.all([tmdbList('discover/movie',key,page,params),tmdbList('discover/tv',key,page,params)]);
  lists.push(...pair.map(list=>list.filter(item=>item.original_language==='ja'&&Array.isArray(item.genre_ids)&&item.genre_ids.includes(16))));
 }
 const catalog=await getCatalogRows(db,{pageSize:1000});
 return {status:'ok',scanned:lists.reduce((n,list)=>n+list.length,0),...await ingestLists(db,catalog,lists,new Date().toISOString(),false,cfg.auto_all===true)};
}

export async function ingestWorkerAnime(db:any,lists:any){
 const cfg=await getDiscoveryControl(db);
 if(!cfg?.authorized)return {status:'disabled'};
 if(!Array.isArray(lists)||lists.length<2||lists.length>8||lists.length%2!==0||lists.some(list=>!Array.isArray(list)||list.length>20))return {status:'error',error:'Invalid anime metadata batch'};
 const validated=lists.map(list=>list.filter(item=>item?.original_language==='ja'&&Array.isArray(item.genre_ids)&&item.genre_ids.includes(16)));
 const catalog=await getCatalogRows(db,{pageSize:1000});
 return {status:'ok',scanned:validated.reduce((n,list)=>n+list.length,0),...await ingestLists(db,catalog,validated,new Date().toISOString(),false,cfg.auto_all===true)};
}


export async function workerSearchResult(db:any,b:any){
 const cfg=await getDiscoveryControl(db);
 if(!cfg?.authorized||cfg.search_status!=='queued'||b.id!==cfg.search_id)return {status:'ignored'};
 if(b.failed===true){await db.DiscoveryControl.update(cfg.id,nextSearchState(cfg,b.id,'failed',[]));return {status:'failed'};}
 if(!Array.isArray(b.lists)||b.lists.length<2||b.lists.length>24||b.lists.length%2!==0||b.lists.some((list:any)=>!Array.isArray(list)||list.length>20))return {status:'invalid'};
 const catalog=await getCatalogRows(db,{pageSize:1000});
 const result=await ingestLists(db,catalog,b.lists,new Date().toISOString(),true,cfg.auto_all===true);
 const matches=b.lists.flatMap((list:any[],i:number)=>list.map(item=>normalizeCandidate(i%2?'tv':'movie',item)).filter(Boolean));
 const fresh=await getDiscoveryControl(db),change=nextSearchState(fresh,b.id,b.partial===true?'queued':'complete',matches);
 if(!change)return {status:'ignored'};
 await db.DiscoveryControl.update(cfg.id,change);
 return {status:b.partial===true?'queued':'complete',...result,count:change.search_history[0].count};
}

export async function workerScanFailure(db:any){
 const config=await getDiscoveryControl(db);
 if(!config?.enabled||!config.authorized||!workerScanDue(config))return {status:'ignored'};
 await db.DiscoveryControl.update(config.id,{last_attempt:new Date().toISOString(),last_error:'Media-server metadata scan failed. Please retry.'});
 return {status:'error'};
}

export async function ingestWorkerWwe(db:any,b:any){
 const cfg=await getDiscoveryControl(db);
 if(!cfg?.authorized||cfg.wwe_auto!==true)return {status:'disabled'};
 const page=Math.max(1,Math.min(500,Number(cfg.wwe_scan_page)||1));
 if(b.page!==page)return {status:'ignored'};
 const stamp=new Date().toISOString();
 if(b.failed===true){await db.DiscoveryControl.update(cfg.id,{wwe_scan_after:new Date(Date.now()+300000).toISOString(),wwe_scan_error:'Wrestling metadata scan will retry.'});return {status:'retry'};}
 if(!Array.isArray(b.lists)||b.lists.length!==6||b.lists.some((list:any)=>!Array.isArray(list)||list.length>20)||!Number.isSafeInteger(b.total_pages)||b.total_pages<0||b.total_pages>500)return {status:'invalid'};
 const groupIndex=Math.max(0,Math.min(WRESTLING_SEARCH_GROUPS.length-1,Number(cfg.wrestling_scan_group)||0));
 const candidates=new Map<string,any>();
 b.lists.forEach((list:any[],i:number)=>list.forEach(item=>{const c=normalizeCandidate(i%2?'tv':'movie',item);const promotion=c&&wrestlingPromotion({...c,genre_ids:item.genre_ids});if(c&&promotion)candidates.set(c.kind+':'+c.external_id,{...c,wrestling_promotion:promotion,wwe:isWweTitle(c)});}));
 const catalog=await getCatalogRows(db,{pageSize:1000}),index=await candidateIndex(db,[...candidates.values()]),creates=[];
 let approved=0;
 for(const c of candidates.values()){
  const old=index.get('tmdb:'+c.kind+':'+c.external_id)||[];
  if(old.length>1)continue;
  const existing=isExisting(c,catalog[c.kind]);
  if(old.length){
   const r=old[0];
   if(r.status==='pending'||r.status==='existing'&&c.kind==='tv'){
    await db.DiscoveryCandidate.update(r.id,{...c,status:existing&&c.kind==='movie'?'existing':'approved',auto_import_authorized:!existing||c.kind==='tv',auto_import_by:'owner-authorized-wrestling',last_seen:stamp});approved++;
   }else if(r.wrestling_promotion!==c.wrestling_promotion||r.wwe!==c.wwe)await db.DiscoveryCandidate.update(r.id,{wrestling_promotion:c.wrestling_promotion,wwe:c.wwe});
   continue;
  }
  creates.push({...c,status:existing&&c.kind==='movie'?'existing':'approved',auto_import_authorized:!existing||c.kind==='tv',auto_import_by:'owner-authorized-wrestling',first_seen:stamp,last_seen:stamp});
  approved++;
 }
 for(let i=0;i<creates.length;i+=50)await db.DiscoveryCandidate.bulkCreate(creates.slice(i,i+50));
 const limits=Array.from({length:WRESTLING_SEARCH_GROUPS.length},(_,i)=>Number(cfg.wrestling_scan_limits?.[i])||500);
 limits[groupIndex]=Math.max(1,b.total_pages);
 let nextGroup=groupIndex+1,nextPage=page,done=false;
 while(true){
  if(nextGroup>=WRESTLING_SEARCH_GROUPS.length){nextGroup=0;nextPage++;}
  if(nextPage>Math.max(...limits)){done=true;nextPage=1;nextGroup=0;break;}
  if(nextPage<=limits[nextGroup])break;
  nextGroup++;
 }
 await db.DiscoveryControl.update(cfg.id,{wwe_scan_page:nextPage,wrestling_scan_group:nextGroup,wrestling_scan_limits:done?[]:limits,wwe_scan_after:new Date(Date.now()+(done?86400000:120000)).toISOString(),wwe_scan_last:stamp,wwe_scan_error:'',wwe_scan_count:(cfg.wwe_scan_count||0)+approved});
 return {status:'ok',approved,matched:candidates.size,page,group:groupIndex,done};
}
