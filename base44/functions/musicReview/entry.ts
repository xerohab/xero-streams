import {createClientFromRequest} from 'npm:@base44/sdk@0.8.52';
export default async function(req:Request):Promise<Response>{
 const json=(data:any,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
 try{
  if(req.method!=='POST')return json({error:'Method not allowed'},405);
  const base=createClientFromRequest(req),b=await req.json().catch(()=>null);
  if(!b||!['list','save','workerSelection','exclusiveList','exclusiveSave'].includes(b.action))return json({error:'Invalid action'},400);
  if(b.action==='workerSelection'){
   const presented=req.headers.get('x-scanner-token');
   if(!['XERO_SCANNER_TOKEN','XERO_LINUX_SCANNER_TOKEN'].some(n=>!!Deno.env.get(n)&&presented===Deno.env.get(n)))return json({error:'Forbidden'},403);
  }else{
   const user=await base.auth.me().catch(()=>null);
   if(!user?.id||user.is_banned||user.role!=='admin')return json({error:'Forbidden'},403);
  }
  const db=base.asServiceRole.entities.MusicCustomSelection;
  const rows=await db.filter({key:'manysongs4you'},'id',2);
  if(rows.length>1)return json({error:'Duplicate selection records'},503);
  const row=rows[0]; const customId='UCE_-_lqqTBDk-X7RCUEGgnQ';
  const exclusive=new Set<string>([customId,...(row?.exclusive_ids||[])]);
  if(b.action==='exclusiveSave'){
   if(!Array.isArray(b.ids)||b.ids.length>200||b.ids.some((id:unknown)=>typeof id!=='string'||!/^UC[A-Za-z0-9_-]{22}$/.test(id)))return json({error:'Invalid artist IDs'},400);
   const ids=[...new Set<string>([customId,...b.ids])];
   if(row)await db.update(row.id,{exclusive_ids:ids});else await db.create({key:'manysongs4you',selected_ids:[],exclusive_ids:ids});
   return json({exclusive_ids:ids});
  }
  if(b.action==='exclusiveList')return json({exclusive_ids:[...exclusive]});
  const selected=new Set<string>(row?.selected_ids||[]);
  if(b.action==='workerSelection'&&b.digest&&b.digest!==row?.candidate_digest){
   if(typeof b.digest!=='string'||!Array.isArray(b.tracks)||b.tracks.length>5000||!b.channel||b.channel.id!=='UCE_-_lqqTBDk-X7RCUEGgnQ'||b.tracks.some((t:any)=>t.channel!==b.channel.id||typeof t.title!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(t.id)))return json({error:'Invalid candidates'},400);
   const patch={candidate_digest:b.digest,candidate_tracks:b.tracks,channel:b.channel};
   if(row)await db.update(row.id,patch);else await db.create({key:'manysongs4you',selected_ids:[],...patch});
  }
  if(b.action==='save'){
   for(const name of ['add','remove'])if(!Array.isArray(b[name])||b[name].length>500||b[name].some((x:unknown)=>typeof x!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(x)))return json({error:'Invalid selection'},400);
   const known=new Set((row?.candidate_tracks||[]).map((t:any)=>t.id));
   for(const id of b.add)if(known.has(id))selected.add(id);else return json({error:'Unknown candidate'},400);
   for(const id of b.remove)selected.delete(id);
   if(selected.size>5000)return json({error:'Too many tracks'},400);
   if(row)await db.update(row.id,{selected_ids:[...selected]});
   else await db.create({key:'manysongs4you',selected_ids:[...selected]});
  }
  return json({selected:[...selected],exclusive_ids:[...exclusive],...(b.action==='workerSelection'?{}:{tracks:row?.candidate_tracks||[],channel:row?.channel||null})});
 }catch(e:any){return json({error:'Music review temporarily unavailable'},Number(e?.response?.status)===429?429:503);}
}
