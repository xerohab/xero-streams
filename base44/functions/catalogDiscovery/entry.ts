import {deferredLongQuery} from "../../shared/approvedImport.ts";
import {createClientFromRequest} from 'npm:@base44/sdk@0.8.52';
import {animeDiscoveryScan,discoveryScan,getDiscoveryControl,getCatalogRows,isExisting,workerScanRequested} from '../../shared/catalogDiscoveryScan.ts';
import {normalizeTitle} from '../../shared/catalogDiscoveryScan.ts';
import {searchFilters,searchState,queueTitleBatch} from '../../shared/discoverySearch.ts';
const json=(body:any,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export default async function(req:Request){
 try{
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 const base=createClientFromRequest(req),u=await base.auth.me().catch(()=>null),db=base.asServiceRole.entities,b=await req.json();
 if(!u?.id||u.is_banned||u.role!=='admin')return json({error:'Forbidden'},403);
 const key=Deno.env.get('TMDB_API_KEY');
 if(b.action==='list'){
  const status=['all','pending','approved','skipped','added','existing'].includes(b.status)?b.status:'pending';
  const page=Number.isSafeInteger(b.page)&&b.page>=0&&b.page<10000?b.page:0;
  const filter:any=status==='all'?{}:{status};
  if(b.type==='long')Object.assign(filter,deferredLongQuery());
  else if(b.type==='anime'||b.anime===true)filter.anime=true;
  else if(['movie','tv'].includes(b.type)){filter.kind=b.type;filter.anime={$ne:true};}
  const term=typeof b.query==='string'?b.query.trim().slice(0,120):'';
  const config=await getDiscoveryControl(db);
  if(term){const search=searchFilters(config,term);if(filter.$or){const long=filter.$or;delete filter.$or;filter.$and=[{$or:long},{$or:search}];}else filter.$or=search;}
  const rows=await db.DiscoveryCandidate.filter(filter,'-first_seen',100,page*100);
  return json({config,search:term?searchState(config,term):null,configured:!!key,rows,next:rows.length===100?page+1:null});
 }
 if(b.action==='queueSearchBatch'){
  const cfg=await getDiscoveryControl(db);
  const batch=queueTitleBatch(cfg,b.queries);
  if(batch.error)return json({error:batch.error},batch.full?429:400);
  if(batch.patch)await db.DiscoveryControl.update(cfg.id,batch.patch);
  return json({status:'queued',queued:batch.queued});
 }
 if(b.action==='queueSearch'){
  const cfg=await getDiscoveryControl(db),query=typeof b.query==='string'?b.query.trim().slice(0,120):'';
  if(!cfg?.authorized||query.length<2)return json({error:'Enable metadata permission and enter a title'},400);
  const normalized=normalizeTitle(query);if(!normalized)return json({error:'Enter a title'},400);
  const active=cfg.search_status==='queued',pending=Array.isArray(cfg.search_queue)?cfg.search_queue:[];
  if(active&&normalizeTitle(cfg.search_query)===normalized||pending.some((j:any)=>normalizeTitle(j.query)===normalized))return json({status:'queued',query});
  const request={id:crypto.randomUUID(),query,requested_at:new Date().toISOString()};
  if(active){if(pending.length>=10)return json({error:'Search queue is full; try again shortly'},429);await db.DiscoveryControl.update(cfg.id,{search_queue:[...pending,request]});}
  else await db.DiscoveryControl.update(cfg.id,{search_id:request.id,search_query:query,search_status:'queued',search_requested_at:request.requested_at,search_count:0});
  return json({status:'queued',query});
 }
 if(b.action==='configureImportSpeed'){
  const cfg=await getDiscoveryControl(db);
  if(!cfg?.authorized||!['standard','fast'].includes(b.speed))return json({error:'Invalid import speed'},400);
  await db.DiscoveryControl.update(cfg.id,{import_speed:b.speed});
  return json({ok:true});
 }
 if(b.action==='configureAutoAll'){
  const cfg=await getDiscoveryControl(db);
  if(!cfg?.authorized||typeof b.enabled!=='boolean'||b.enabled&&b.authorized!==true)return json({error:'Confirm catalogue distribution rights before enabling automation.'},400);
  await db.DiscoveryControl.update(cfg.id,{auto_all:b.enabled,...(b.enabled?{auto_all_since:new Date().toISOString(),enabled:true}:{} )});
  return json({ok:true});
 }
 if(b.action==='configureWwe'){
  const cfg=await getDiscoveryControl(db);
  if(!cfg?.authorized||typeof b.enabled!=='boolean'||b.enabled&&b.authorized!==true)return json({error:'Confirm WWE distribution rights before enabling automation.'},400);
  await db.DiscoveryControl.update(cfg.id,{wwe_auto:b.enabled,...(b.enabled?{wwe_scan_page:cfg.wwe_scan_page||1,wwe_scan_after:new Date().toISOString()}:{} )});
  return json({ok:true});
 }
 if(b.action==='configure'){
  if(typeof b.enabled!=='boolean'||(b.enabled&&b.authorized!==true))return json({error:'Confirm metadata usage permission first'},400);
  if(b.enabled&&!key)return json({error:'TMDB_API_KEY is not configured in Base44'},400);
  const config=await getDiscoveryControl(db),data={key:'tmdb',enabled:b.enabled,authorized:b.enabled&&b.authorized===true};
  if(config)await db.DiscoveryControl.update(config.id,data);else await db.DiscoveryControl.create({...data,next_page:1});
  return json({ok:true});
 }
 if(b.action==='scan'){
  const cfg=await getDiscoveryControl(db);
  if(!cfg?.enabled||!cfg.authorized)return json({status:'disabled'});
  if(workerScanRequested(cfg))return json({status:'queued'});
  const recent=Date.now()-Date.parse(cfg.last_attempt||'');
  if(Number.isFinite(recent)&&recent<300000&&!cfg.last_error)return json({status:'recently_scanned'});
  await db.DiscoveryControl.update(cfg.id,{scan_requested_at:new Date().toISOString()});
  return json({status:'queued'});
 }
 if(b.action==='scanAnime')return json(await animeDiscoveryScan(db,key));
 if(b.action==='review'||b.action==='add'){
  if(!Array.isArray(b.ids)||!b.ids.length||b.ids.length>20||b.ids.some((id:any)=>typeof id!=='string'||!id||id.length>256))return json({error:'Select 1–20 candidates'},400);
  if(b.action==='review'&&b.status==='approved'&&(b.authorized!==true||!(await getDiscoveryControl(db))?.authorized))return json({error:'Confirm distribution rights for the selected titles before approval.'},400);
  if(b.action==='review'&&!['approved','skipped','pending'].includes(b.status))return json({error:'Invalid review status'},400);
  if(b.action==='add'&&b.confirm!==true)return json({error:'Confirm metadata-only catalogue creation; no stream will be added'},400);
  const rows=await db.DiscoveryCandidate.filter({id:{$in:[...new Set(b.ids)]}},'id',20),catalog=b.action==='add'?await getCatalogRows(db):null;
  const results=[];
  for(const row of rows){
   if(b.action==='review'){
    if(['added','existing'].includes(row.status))continue;
    await db.DiscoveryCandidate.update(row.id,{status:b.status,auto_import_authorized:b.status==='approved',...(b.status==='approved'?{auto_import_by:u.id,import_error:''}:{})});results.push({id:row.id,status:b.status});continue;
   }
   if(row.status!=='approved'||row.auto_import_authorized===true)continue;
   if(isExisting(row,catalog[row.kind])){await db.DiscoveryCandidate.update(row.id,{status:'existing'});results.push({id:row.id,status:'existing'});continue;}
   const image=typeof row.poster_path==='string'&&/^\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/.test(row.poster_path)?'https://image.tmdb.org/t/p/w500'+row.poster_path:'';
   const data={title:row.title,description:row.overview||'',tmdb_id:row.external_id,...(image?(row.kind==='movie'?{thumbnail_url:image}:{cover_image:image}):{}),...(row.year?{release_year:row.year}:{}),is_adult:false};
   // Metadata only. Deliberately do not create or populate a protected media source.
   const created=row.kind==='movie'?await db.Video.create({...data,content_type:'movie',coming_soon:true,has_playback:false}):await db.Series.create(data);
   if(!created?.id)throw Error('Created catalogue record ID missing');
   catalog[row.kind].push(created);
   await db.DiscoveryCandidate.update(row.id,{status:'added',catalog_id:created.id});results.push({id:row.id,status:'added'});
  }
  return json({results});
 }
 return json({error:'Unknown action'},400);
 }catch{return json({error:'Catalogue discovery unavailable'},500);}
}