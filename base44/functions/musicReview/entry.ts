import {createClientFromRequest} from 'npm:@base44/sdk@0.8.52';
import {secrets} from 'base44:runtime';
export default async function(req:Request):Promise<Response>{
 const json=(data:any,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
 try{
  if(req.method!=='POST')return json({error:'Method not allowed'},405);
  const base=createClientFromRequest(req),user=await base.auth.me().catch(()=>null);
  if(!user?.id||user.is_banned||user.role!=='admin')return json({error:'Forbidden'},403);
  const b=await req.json().catch(()=>null);
  if(!b||!['list','save'].includes(b.action))return json({error:'Invalid action'},400);
  const data:any={action:b.action};
  if(b.action==='save')for(const name of ['add','remove']){
    const ids=b[name];
    if(!Array.isArray(ids)||ids.length>500||ids.some(x=>typeof x!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(x)))return json({error:'Invalid selection'},400);
    data[name]=[...new Set(ids)];
  }
  const keys=[...new Set([secrets.get('XERO_SCANNER_TOKEN'),secrets.get('XERO_LINUX_SCANNER_TOKEN')].filter(Boolean))];
  if(!keys.length)return json({error:'Music review not configured'},503);
  let res:Response|undefined;
  for(const raw of keys){
   const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(raw),{name:'HMAC',hash:'SHA-256'},false,['sign']);
   const sig=await crypto.subtle.sign('HMAC',key,enc.encode('xero-music-approval-v1'));
   const token=Array.from(new Uint8Array(sig)).map(x=>x.toString(16).padStart(2,'0')).join('');
   res=await fetch('https://vids2.hab-lounge.com/xero-music-custom/approval.php',{method:'POST',headers:{'Content-Type':'application/json','X-Xero-Music-Token':token},body:JSON.stringify(data),signal:AbortSignal.timeout(15000),redirect:'error'});
   if(res.status!==403)break;
  }
  if(!res)return json({error:'Music review temporarily unavailable'},503);
  if(!res.ok)return json({error:res.status===400?'Invalid selection or video no longer available':'Music review temporarily unavailable'},res.status===400?400:503);
  const result=await res.json();
  if(!Array.isArray(result.tracks)||!Array.isArray(result.selected))return json({error:'Invalid review response'},503);
  return json({channel:result.channel,tracks:result.tracks,selected:result.selected,updated:result.updated});
 }catch{return json({error:'Music review temporarily unavailable'},503);}
}
