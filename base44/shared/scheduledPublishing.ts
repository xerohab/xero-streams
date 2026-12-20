import {licensedEmbed} from './licensedEmbed.ts';
export async function publishDue(db:any,now=new Date()){
 const jobs=await db.ScheduledRelease.filter({status:'scheduled',publish_at:{$lte:now.toISOString()}},'publish_at',20);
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
