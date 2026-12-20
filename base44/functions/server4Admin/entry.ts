import {createClientFromRequest} from 'npm:@base44/sdk@0.8.52';
import {licensedEmbed,nontongoKey} from '../../shared/licensedEmbed.ts';
export default async function(req:Request){
 const headers={'Cache-Control':'no-store'};
 const json=(data:any,status=200)=>Response.json(data,{headers,status});
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 try{
 const base=createClientFromRequest(req),u=await base.auth.me().catch(()=>null);
 if(!u||u.role!=='admin'||u.is_banned)return json({error:'Forbidden'},403);
 const b=await req.json();
 if(!['inspect','enable','disable'].includes(b.action)||typeof b.video_id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(b.video_id))return json({error:'Invalid request'},400);
 const db=base.asServiceRole.entities,rows=await db.Video.filter({id:b.video_id},'id',2),v=rows.length===1?rows[0]:null;
 if(!v)return json({error:'Title not found'},404);
 const sources=await db.LicensedEmbedSource.filter({video_id:v.id},'id',2);
 if(sources.length!==1)return json({error:'No unique external mapping'},409);
 const source=sources[0];
 if(b.action==='disable'){
  await db.LicensedEmbedSource.update(source.id,{nontongo_enabled:false,nontongo_disabled:true});
  return json({status:'disabled'});
 }
 const mapping=await licensedEmbed(db,v);
 if(!mapping||mapping.provider!=='framextv')return json({error:'Server 4 requires an approved external mapping and no locally hosted file'},409);
 const key=nontongoKey(mapping);
 if(b.action==='enable'){
  if(b.confirmed!==true||b.mapping_key!==key)return json({error:'Confirm playback and provider authorization for this exact mapping'},400);
  await db.LicensedEmbedSource.update(source.id,{nontongo_enabled:true,nontongo_disabled:false,nontongo_verified_key:key,nontongo_verified_at:new Date().toISOString(),nontongo_verified_by:String(u.id)});
  return json({status:'enabled'});
 }
 return json({title:v.title,video_id:v.id,mapping,key,enabled:mapping.nontongo_available===true,verified:mapping.nontongo_verified===true});
 }catch{return json({error:'Server 4 update unavailable'},500);}
}
