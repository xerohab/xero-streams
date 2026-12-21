import {licensedEmbed} from './licensedEmbed.ts';
import {releaseDelayElapsed} from './discoveryImport.ts';
export async function publishDue(db:any,now=new Date(),limit=20){
 const jobs=await db.ScheduledRelease.filter({status:'scheduled',publish_at:{$lte:now.toISOString()}},'publish_at',limit);
 let published=0,blocked=0;
 for(const j of jobs){
  if(!Number.isFinite(Date.parse(j.publish_at))||Date.parse(j.publish_at)>now.getTime())continue;
  const rows=await db.Video.filter({id:j.video_id},'id',2),v=rows.length===1?rows[0]:null;
  const sources=await db.ProtectedMediaSource.filter({video_id:j.video_id},'id',2);
  const hosted=sources.length===1&&/^https:\/\//.test(sources[0].video_url||'');
  const external=await licensedEmbed(db,v,true);
  if(!v||v.is_adult||sources.length>1||(!hosted&&!external)){
   await db.ScheduledRelease.update(j.id,{status:'blocked',note:'No unique HTTPS playable source or unsupported title'});blocked++;continue;
  }
  if(v.coming_soon===true)await db.Video.update(v.id,{coming_soon:false,has_playback:hosted,content_updated_at:now.toISOString()});
  else if(!v.has_playback&&!external){await db.ScheduledRelease.update(j.id,{status:'blocked',note:'Title changed since scheduling'});blocked++;continue;}
  await db.ScheduledRelease.update(j.id,{status:'published',note:'Published'});published++;
 }
 return {published,blocked};
}

// Date-based activation is distinct from playback availability: the provider exposes
// an embed mapping, not a stream-availability API. Manual release schedules take priority.
export async function publishImportedDue(db:any,now=new Date(),limit=25){
 const day=new Date(now.getTime()-86400000).toISOString().slice(0,10);
 const query={coming_soon:true,has_external_playback:true,discovery_import_id:{$exists:true},release_date:{$gt:'',$lte:day},is_adult:{$ne:true},is_for_sale:{$ne:true}};
 let published=0,review=0;
 // Scan a bounded snapshot before writing, so pagination cannot skip updated rows.
 const rows:any[]=[];
 for(let offset=0;offset<500;offset+=50){
  const batch=await db.Video.filter(query,'release_date',50,offset);
  if(!Array.isArray(batch))throw Error('Upcoming catalogue unavailable');
  rows.push(...batch);
  if(batch.length<50)break;
 }
 for(const v of rows.slice(0,500)){
  if(published>=limit)break;
  if(!v.discovery_import_id||!v.coming_soon||!releaseDelayElapsed(v.release_date,now)||v.is_adult||v.is_for_sale)continue;
  try{
   const candidates=await db.DiscoveryCandidate.filter({id:v.discovery_import_id},'id',2);
   const c=candidates.length===1?candidates[0]:null;
   if(!c||!['approved','added'].includes(c.status)||c.auto_import_authorized!==true||c.source!=='tmdb'||c.external_id!==v.tmdb_id||c.kind!==(v.series_id?'tv':'movie')){review++;continue;}
   const manual=await db.ScheduledRelease.filter({video_id:v.id},'id',1);
   if(manual.length){review++;continue;}
   const mapping=await licensedEmbed(db,v,true);
   if(!mapping||mapping.tmdb_id!==v.tmdb_id){review++;continue;}
   await db.Video.update(v.id,{coming_soon:false,content_updated_at:now.toISOString()});
   published++;
  }catch{review++;}
 }
 return {published,review};
}
