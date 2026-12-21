import {budgetDb,rateLimited,retryAfter} from '../../shared/importBudget.ts';
import {youtubeApi} from '../../shared/youtubeApi.ts';
import {ingestYoutube} from '../../shared/youtubeImport.ts';
import {approvalQueue,ingestApproved,ingestApprovedBatch,markImportFailure} from '../../shared/approvedImport.ts';
import {ingestWorkerWwe,workerScanFailure,workerSearchResult,animeDiscoveryScan,ingestWorkerAnime,discoveryScan,discoveryWorkerSettings,ingestWorkerDiscovery} from '../../shared/catalogDiscoveryScan.ts';
import {publishDue} from '../../shared/scheduledPublishing.ts';
import {createClientFromRequest} from 'npm:@base44/sdk@0.8.52';
export default async function(req:Request){
try{
 const base=createClientFromRequest(req);
 const presented=req.headers.get('x-scanner-token');
 const worker=['XERO_SCANNER_TOKEN','XERO_LINUX_SCANNER_TOKEN'].some(name=>{
  const token=Deno.env.get(name);
  return !!token&&presented===token;
 });
 const u=await base.auth.me().catch(()=>null);
 if(u?.is_banned||(!worker&&u?.role!=='admin'))return Response.json({error:'Forbidden'},{status:403});
 const b=await req.json(),db=base.asServiceRole.entities;
 const offset=b.offset??0;
 if(!Number.isSafeInteger(offset)||offset<0||offset>500000)return Response.json({error:'Invalid offset'},{status:400});
 if(b.action==='catalogYoutubeApi'){
  if(!worker)return Response.json({error:'Forbidden'},{status:403});
  return Response.json(await youtubeApi(b,Deno.env.get('YOUTUBE_API_KEY')));
 }
 if(b.action==='catalogYoutubeIngest'){
  if(!worker)return Response.json({error:'Forbidden'},{status:403});
  try{return Response.json(await ingestYoutube(db,b));}
  catch(e:any){
   // Trusted worker only, bounded diagnostic fields; never return payload or credentials.
   return Response.json({status:'ingest_error',error_type:String(e?.name||'Error').slice(0,40),http:Number(e?.response?.status||e?.status||0),stage:String(e?.stage||'unknown').slice(0,60)});
  }
 }
 if(['catalogImportQueue','catalogImportIngest','catalogImportFailure','catalogImportBatch'].includes(b.action)){
  if(!worker)return Response.json({error:'Forbidden'},{status:403});
  if(b.action==='catalogImportBatch')return Response.json(await ingestApprovedBatch(db,b.jobs,b.limits));
  if(b.action==='catalogImportQueue'){
   if(b.lane!==undefined&&!['priority','general'].includes(b.lane))return Response.json({error:'Invalid import lane'},{status:400});
   // The independent homepage/release maintenance timer handles release activation.
   // Historical imports no longer repeat the due-release queries every cycle.
   const measured=budgetDb(db,{reads:30});return Response.json({...await approvalQueue(measured.db,b.lane||'priority',Number.isSafeInteger(b.limit)?b.limit:15),automaticPublishing:null,usage:measured.usage});
  }
  return Response.json(await (b.action==='catalogImportIngest'?ingestApproved(db,b):markImportFailure(db,b.id)));
 }
 if(b.action==='catalogWweIngest'){
  if(!worker)return Response.json({error:'Forbidden'},{status:403});
  return Response.json(await ingestWorkerWwe(db,b));
 }
 if(b.action==='catalogSearchResult'){
  if(!worker)return Response.json({error:'Forbidden'},{status:403});
  return Response.json(await workerSearchResult(db,b));
 }
 if(b.action==='catalogAnimeIngest'){
  if(!worker)return Response.json({error:'Forbidden'},{status:403});
  return Response.json(await ingestWorkerAnime(db,b.lists));
 }
 if(b.action==='catalogAnimeScan'){
  if(!worker)return Response.json({error:'Forbidden'},{status:403});
  return Response.json(await animeDiscoveryScan(db,Deno.env.get('TMDB_API_KEY')));
 }
 if(b.action==='catalogDiscoverySettings'){
  if(!worker)return Response.json({error:'Forbidden'},{status:403});
  return Response.json(await discoveryWorkerSettings(db));
 }
 if(b.action==='catalogDiscoveryFailure'){
  if(!worker)return Response.json({error:'Forbidden'},{status:403});
  return Response.json(await workerScanFailure(db));
 }
 if(b.action==='catalogDiscoveryIngest'){
  if(!worker)return Response.json({error:'Forbidden'},{status:403});
  return Response.json(await ingestWorkerDiscovery(db,b.lists,b.page));
 }
 if(b.action==='catalogDiscoveryScan'){
  if(!worker)return Response.json({error:'Forbidden'},{status:403});
  return Response.json(await discoveryScan(db,Deno.env.get('TMDB_API_KEY')));
 }
 if(b.action==='conversionReport'){
  if(!worker)return Response.json({error:'Forbidden'},{status:403});
  const counts=['mkv_count','mp4_count','queued','free_bytes','total_bytes'];
  if(counts.some(k=>!Number.isSafeInteger(b[k])||b[k]<0)||b.free_bytes>b.total_bytes||!Array.isArray(b.active)||b.active.length>10||!Array.isArray(b.pending)||b.pending.length>100)return Response.json({error:'Invalid conversion report'},{status:400});
  if(b.active.some(a=>typeof a.name!=='string'||a.name.length>512||!Number.isFinite(a.progress)||a.progress<0||a.progress>100)||b.pending.some(n=>typeof n!=='string'||n.length>512))return Response.json({error:'Invalid conversion item'},{status:400});
  const data={key:'media-server',reported_at:new Date().toISOString(),...Object.fromEntries(counts.map(k=>[k,b[k]])),active:b.active.map(a=>({name:a.name,progress:a.progress})),pending:b.pending};
  const old=(await db.ConversionSnapshot.filter({key:'media-server'},'id',1))[0];
  if(old)await db.ConversionSnapshot.update(old.id,data);else await db.ConversionSnapshot.create(data);
  let publishing=null;try{publishing=await publishDue(db);}catch{/* Independent of health reporting; next report retries. */}
  return Response.json({ok:true,publishing});
 }
 if(b.action==='conversionStatus'){
  if(u?.role!=='admin')return Response.json({error:'Forbidden'},{status:403});
  const row=(await db.ConversionSnapshot.filter({key:'media-server'},'id',1))[0]||null;
  return Response.json({snapshot:row},{headers:{'Cache-Control':'no-store'}});
 }
 if(b.action==='catalog'){
 const rows=await db.Video.list('id',500,offset);
 const eligible=rows.filter(v=>!v.is_adult&&!v.coming_soon),out=[];
 for(let i=0;i<eligible.length;i+=50){const batch=eligible.slice(i,i+50);const missing=batch;const sources=missing.length&&db.ProtectedMediaSource?await db.ProtectedMediaSource.filter({video_id:{$in:missing.map(v=>v.id)}},'id',100):[];for(const v of batch){const matches=sources.filter(s=>s.video_id===v.id);const url=matches.length===1?matches[0].video_url:matches.length===0?v.video_url:null;if(typeof url==='string'&&url.startsWith('https://'))out.push({id:v.id,url,revision:v.updated_date||''});}}
 return Response.json({rows:out,next:rows.length===500?offset+500:null},{headers:{'Cache-Control':'no-store'}});
 }
 if(b.action==='results'&&Array.isArray(b.rows)&&b.rows.length<=100){
 let saved=0,skipped=0;
 const seen=new Set<string>();
 const candidates=[];
 const latestCheckTime=Date.now()+300000;
 for(const row of b.rows){
  const checkedAt=Date.parse(row?.checked_at);
  if(typeof row?.id!=='string'||!row.id||row.id.length>256||seen.has(row.id)||
     !['reachable','review','missing','skipped','error'].includes(row.status)||
     !Number.isFinite(checkedAt)||checkedAt>latestCheckTime){
   skipped++;
   continue;
  }
  seen.add(row.id);
  candidates.push(row);
 }
 const videos=new Map();
 if(seen.size){
  const batch=await db.Video.filter({id:{$in:[...seen]}},'id',seen.size);
  for(const video of batch)videos.set(video.id,video);
 }
 const priorResults=seen.size?await db.StreamHealthResult.filter({video_id:{$in:[...seen]}},'id',seen.size*2+1):[];
 if(!Array.isArray(priorResults)||priorResults.length>=seen.size*2+1&&seen.size>0)throw Error('Health result lookup incomplete');
 const priorById=new Map<string,any[]>();for(const result of priorResults)priorById.set(result.video_id,[...(priorById.get(result.video_id)||[]),result]);
 for(const row of candidates){
  const video=videos.get(row.id);
  if(!video||video.is_adult||video.coming_soon||(video.updated_date||'')!==row.revision){
   skipped++;
   continue;
  }
  const previous=priorById.get(row.id)||[];if(previous.length>1){skipped++;continue;}const old=previous[0];
  const data={
   video_id:row.id,revision:row.revision,status:row.status,checked_at:row.checked_at,
   http_status:Number.isInteger(row.http_status)&&row.http_status>=100&&row.http_status<=599?row.http_status:0
  };
  if(old&&(Date.parse(old.checked_at)>Date.parse(row.checked_at)||
     (old.checked_at===data.checked_at&&old.revision===data.revision&&old.status===data.status&&old.http_status===data.http_status))){
   skipped++;
   continue;
  }
  if(old)await db.StreamHealthResult.update(old.id,data);
  else await db.StreamHealthResult.create(data);
  saved++;
 }
 return Response.json({saved,skipped});
 }
 if(b.action==='list'&&u?.role==='admin'){
 const rows=await db.StreamHealthResult.list('-checked_at',500,offset);
 return Response.json({rows,next:rows.length===500?offset+500:null});
 }
 return Response.json({error:'Invalid action'},{status:400});
}catch(e:any){if(rateLimited(e))return Response.json({error:'Rate limited'},{status:429,headers:{'Retry-After':String(retryAfter(e))}});return Response.json({error:'Health exchange failed'},{status:500});}
}