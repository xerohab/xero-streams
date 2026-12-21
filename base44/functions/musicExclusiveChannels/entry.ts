import {createClientFromRequest} from 'npm:@base44/sdk@0.8.52';
const channelId=(x:unknown)=>typeof x==='string'&&/^UC[A-Za-z0-9_-]{22}$/.test(x);
const videoId=(x:unknown)=>typeof x==='string'&&/^[A-Za-z0-9_-]{11}$/.test(x);
const CUSTOM='UCE_-_lqqTBDk-X7RCUEGgnQ';
function sourceKey(raw:unknown){
 if(typeof raw!=='string'||raw.length>300)return '';
 try{
  const u=new URL(raw.trim());
  if(u.protocol!=='https:'||!['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname)||u.username||u.password||u.port)return '';
  const p=u.pathname.split('/').filter(Boolean);
  if(p[0]?.startsWith('@')&&/^@[A-Za-z0-9._-]{3,100}$/.test(p[0]))return 'handle:'+p[0].slice(1).toLowerCase();
  if(p[0]==='channel'&&channelId(p[1]))return 'id:'+p[1];
  if(p[0]==='user'&&/^[A-Za-z0-9._-]{1,100}$/.test(p[1]||''))return 'user:'+p[1].toLowerCase();
 }catch{}return '';
}
export default async function(req:Request):Promise<Response>{
 const json=(data:any,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
 try{
  if(req.method!=='POST')return json({error:'Method not allowed'},405);
  const base=createClientFromRequest(req),b=await req.json().catch(()=>null);
  if(!b||!['list','add','save','disable','workerList','workerUpdate'].includes(b.action))return json({error:'Invalid action'},400);
  const worker=b.action.startsWith('worker');
  if(worker){const presented=req.headers.get('x-scanner-token');if(!['XERO_SCANNER_TOKEN','XERO_LINUX_SCANNER_TOKEN'].some(n=>!!Deno.env.get(n)&&presented===Deno.env.get(n)))return json({error:'Forbidden'},403);}
  else{const u=await base.auth.me().catch(()=>null);if(!u?.id||u.is_banned||u.role!=='admin')return json({error:'Forbidden'},403);}
  const db=base.asServiceRole.entities.MusicExclusiveChannel;
  if(b.action==='list'||b.action==='workerList'){const rows=await db.list('created_date',50);return json({rows});}
  if(b.action==='add'){
   const key=sourceKey(b.url);if(!key||key==='id:'+CUSTOM||key==='handle:manysongs4you')return json({error:'Enter an artist YouTube channel link, not a video link. ManySongs4You already has a review page.'},400);
   const rows=await db.list('created_date',50);const old=rows.find((r:any)=>r.source_key===key);
   if(old){if(old.status==='disabled')await db.update(old.id,{status:'queued'});return json({id:old.id,existing:true});}
   if(rows.length>=30)return json({error:'Maximum 30 custom channels'},400);
   const row=await db.create({source_key:key,status:'queued',selected_ids:[],candidates:[]});return json({id:row.id});
  }
  if(typeof b.id!=='string'||b.id.length>200)return json({error:'Invalid record'},400);
  const row=await db.get(b.id).catch((e:any)=>Number(e?.response?.status||e?.status)===404?null:Promise.reject(e));
  if(!row)return json({error:'Not found'},404);
  if(b.action==='disable'){await db.update(row.id,{status:'disabled',selected_ids:[]});return json({ok:true});}
  if(row.status==='disabled')return json({error:'Channel disabled'},409);
  if(b.action==='save'){
   if(!Array.isArray(b.ids)||b.ids.length>1000||b.ids.some((x:unknown)=>!videoId(x)))return json({error:'Invalid selection'},400);
   const known=new Set((row.candidates||[]).map((t:any)=>t.id));
   if(b.ids.some((id:string)=>!known.has(id)))return json({error:'Unknown video'},400);
   const selected_ids=[...new Set(b.ids)];await db.update(row.id,{selected_ids});return json({selected_ids});
  }
  if(b.action==='workerUpdate'){
   if(b.status==='unavailable'){await db.update(row.id,{status:'unavailable',last_scan:new Date().toISOString()});return json({row:{...row,status:'unavailable'}});}
   if(!channelId(b.channel_id)||b.channel_id===CUSTOM||row.channel_id&&row.channel_id!==b.channel_id||row.source_key.startsWith('id:')&&row.source_key!=='id:'+b.channel_id||!Array.isArray(b.candidates)||b.candidates.length>1000||b.candidates.some((t:any)=>!videoId(t.id)||t.channel!==b.channel_id||typeof t.title!=='string'||typeof t.artist!=='string'||!Number.isFinite(t.checked_at)))return json({error:'Invalid catalogue'},400);
   const patch={channel_id:b.channel_id,title:String(b.title||'').slice(0,200),image:typeof b.image==='string'&&/^https:\/\/(?:[a-z0-9-]+\.)*(?:ggpht\.com|googleusercontent\.com)\//i.test(b.image)?b.image.slice(0,1000):'',uploads:String(b.uploads||'').slice(0,100),archive:String(b.archive||'').slice(0,500),archive_complete:b.archive_complete===true,candidates:b.candidates,status:'ready',last_scan:new Date().toISOString()};
   await db.update(row.id,patch);return json({row:{...row,...patch}});
  }
  return json({error:'Invalid action'},400);
 }catch(e:any){return json({error:'Exclusive channel request failed'},Number(e?.response?.status||e?.status)===429?429:503);}
}
