import {licensedEmbed} from '../../shared/licensedEmbed.ts';
import {createClientFromRequest} from 'npm:@base44/sdk@0.8.52';
import {publishDue,publishImportedDue} from '../../shared/scheduledPublishing.ts';
const json=(b:any,status=200)=>Response.json(b,{status,headers:{'Cache-Control':'no-store'}});
function fileInfo(value:unknown){
 if(typeof value!=='string'||value.length>2048)return null;
 try{
  const u=new URL(value.trim());if(u.protocol!=='https:'||u.hostname!=='vids2.hab-lounge.com'||u.port||u.username||u.password||u.search||u.hash)return null;
  if(!/^\/(movies|tvshows)\//.test(u.pathname)||/%2f|%5c/i.test(u.pathname))return null;
  const parts=u.pathname.split('/').slice(1).map(decodeURIComponent);
  if(parts.some(x=>!x||x==='.'||x==='..'||x.startsWith('.')||/[\x00-\x1f\\/]/.test(x)))return null;
  const filename=parts.at(-1)!;if(!/\.mp4$/i.test(filename))return null;
  u.pathname='/'+parts.map(encodeURIComponent).join('/');
  const match=filename.match(/(?:^|[^a-z0-9])s(\d{1,2})e(\d{1,3})(?:[^0-9]|$)/i);
  return {url:u.href,root:parts[0],title:filename.replace(/\.mp4$/i,'').replace(/[._]+/g,' ').replace(/\b(?:720p|1080p|2160p)\b.*$/i,'').trim().slice(0,200),episode:match?Number(match[2]):null,season:match?Number(match[1]):null};
 }catch{return null;}
}
export default async function(req:Request){
 try{
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 const base=createClientFromRequest(req),u=await base.auth.me().catch(()=>null),db=base.asServiceRole.entities,b=await req.json();
 if(!u?.id||u.is_banned||u.role!=='admin')return json({error:'Forbidden'},403);
 if(b.action==='list')return json({jobs:await db.ScheduledRelease.list('-publish_at',100),upcoming:(await db.Video.filter({coming_soon:true},'title',500)).filter(v=>!v.is_adult).map(v=>({id:v.id,title:v.title,series_id:v.series_id,season_number:v.season_number,episode_number:v.episode_number}))});
 if(b.action==='schedule'){
  const at=Date.parse(b.publish_at);if(typeof b.video_id!=='string'||!Number.isFinite(at)||at<=Date.now())return json({error:'Select a future publication time'},400);
  const rows=await db.Video.filter({id:b.video_id},'id',2),v=rows.length===1?rows[0]:null;
  const src=await db.ProtectedMediaSource.filter({video_id:b.video_id},'id',2);
  if(!v||!v.coming_soon||v.is_adult||src.length>1||(!(src.length===1&&/^https:\/\//.test(src[0].video_url||''))&&!(await licensedEmbed(db,v,true))))return json({error:'Title must be Coming Soon with a saved playable source'},400);
  const old=await db.ScheduledRelease.filter({video_id:v.id,status:'scheduled'},'id',2);
  if(old.length)return json({error:'Cancel the existing schedule first'},409);
  await db.ScheduledRelease.create({video_id:v.id,title:v.title,publish_at:new Date(at).toISOString(),status:'scheduled'});return json({ok:true});
 }
 if(b.action==='cancel'){
  const jobs=await db.ScheduledRelease.filter({id:b.id,status:'scheduled'},'id',2);
  if(jobs.length!==1)return json({error:'No pending schedule'},404);
  await db.ScheduledRelease.update(jobs[0].id,{status:'cancelled'});return json({ok:true});
 }
 if(b.action==='runDue'){const manual=await publishDue(db);return json({...manual,automatic:await publishImportedDue(db)});}
 if(b.action==='import'){
  if(b.authorized!==true||!Array.isArray(b.urls)||!b.urls.length||b.urls.length>5)return json({error:'Confirm rights and supply up to 5 server MP4 links'},400);
  const series=b.series_id?await db.Series.filter({id:b.series_id},'id',2):[];
  if(b.series_id&&(series.length!==1||series[0].is_adult))return json({error:'Invalid series'},400);
  const results=[];
  for(const raw of [...new Set(b.urls)]){
   const f=fileInfo(raw);
   if(!f||!f.title||(f.root==='tvshows'&&(!series.length||!f.season||!f.episode))||(f.root==='movies'&&series.length)){results.push({status:'skipped',title:typeof raw==='string'?raw.slice(0,200):'Invalid input',reason:'Use finalized MP4s on your media server; TV filenames need SxxExx and a selected series'});continue;}
   const prior=await db.ProtectedMediaSource.filter({video_url:f.url},'id',1);
   const legacy=await db.Video.filter({video_url:f.url},'id',1);
   const dup=series.length?await db.Video.filter({series_id:series[0].id,season_number:f.season,episode_number:f.episode},'id',1):await db.Video.filter({title:f.title,content_type:'movie'},'id',1);
   if(prior.length||legacy.length||dup.length){results.push({title:f.title,status:'skipped',reason:'Possible duplicate'});continue;}
   try{
    const response=await fetch(f.url,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(4000)});
    const type=response.headers.get('content-type')||'',bytes=Number(response.headers.get('content-length'));
    if(!response.ok||!/^video\/mp4(?:;|$)/i.test(type)||!Number.isFinite(bytes)||bytes<1024){results.push({title:f.title,status:'skipped',reason:'File not verified as a nonempty MP4'});continue;}
    const v=await db.Video.create({title:series.length?('Episode '+f.episode):f.title,content_type:series.length?'episode':'movie',...(series.length?{series_id:series[0].id,season_number:f.season,episode_number:f.episode}:{}),coming_soon:true,has_playback:false,quality:'Unknown',is_adult:false});
    await db.ProtectedMediaSource.create({video_id:v.id,video_url:f.url,download_url:'',subtitles:[],source_updated_at:new Date().toISOString()});
    results.push({title:f.title,status:'staged',video_id:v.id});
   }catch{results.push({title:f.title,status:'review',reason:'Verification or save failed; check Manage before retrying'});}
  }
  return json({results});
 }
 return json({error:'Unknown action'},400);
 }catch{return json({error:'Release tools unavailable'},500);}
}
