import {createClientFromRequest} from 'npm:@base44/sdk@0.8.52';
import {licensedEmbed} from '../../shared/licensedEmbed.ts';
import {iframeObservation} from '../../shared/playbackEvidence.ts';
const json=(data:any,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export default async function(req:Request){
 try{
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 const base=createClientFromRequest(req),u=await base.auth.me().catch(()=>null);
 if(!u||u.is_banned)return json({error:'Sign in required'},401);
 const b=await req.json(),db=base.asServiceRole.entities;
 if(b.action==='list'&&u.role==='admin'){
  const rows=await db.PlaybackReport.filter({status:'open'},'-created_date',100);
  const ids=[...new Set(rows.map(r=>r.video_id))];
  const titles=ids.length?await db.Video.filter({id:{$in:ids}},'id',100):[];
  const enriched=[];
  for(let i=0;i<rows.length;i+=5){
   enriched.push(...await Promise.all(rows.slice(i,i+5).map(async r=>{
    const v=titles.find(v=>v.id===r.video_id);
    let suggested=null;
    // A provider-reported ID/coordinate can identify a metadata candidate,
    // but does not establish that the video inside the iframe is that asset.
    if(r.evidence_type==='iframe_identity'){
     const tmdb=r.reported_tmdb_id||r.expected_tmdb_id,season=r.reported_season||r.expected_season,episode=r.reported_episode||r.expected_episode;
     if(Number.isSafeInteger(tmdb)&&tmdb>0&&(season>0&&episode>0||r.expected_season===0&&r.expected_episode===0&&!r.reported_season&&!r.reported_episode)){
      const matching=await db.Video.filter({tmdb_id:tmdb,...(season>0&&episode>0?{season_number:season,episode_number:episode}:{content_type:'movie'})},'id',2);
      if(matching.length===1){const match=matching[0];suggested={id:match.id,title:match.title,release_date:match.release_date||'',season:match.season_number,episode:match.episode_number};}
     }
    }
    return {...r,title:v?.title||'Unknown title',expected_release_date:v?.release_date||'',suggested};
   })));
  }
  return json({rows:enriched});
 }
 if(b.action==='resolve'&&u.role==='admin'&&typeof b.id==='string'&&b.id.length<=256){await db.PlaybackReport.update(b.id,{status:'resolved'});return json({ok:true});}
 if(typeof b.video_id!=='string'||!b.video_id||b.video_id.length>256||!['report','iframe_observation'].includes(b.action))return json({error:'Invalid report'},400);
 const rows=await base.entities.Video.filter({id:b.video_id},'id',2),v=rows.length===1?rows[0]:null;
 if(!v)return json({error:'Unavailable'},404);
 if(b.action==='iframe_observation'){
  const mapping=await licensedEmbed(db,v);
  const evidence=iframeObservation(mapping,b.reported,v.duration);
  if(!evidence)return json({ok:true,recorded:false});
  const old=await db.PlaybackReport.filter({video_id:v.id,status:'open',evidence_type:evidence.evidence_type},'id',2);
  if(!old.length)await db.PlaybackReport.create({user_id:u.id,video_id:v.id,status:'open',...evidence});
  return json({ok:true,recorded:!old.length});
 }
 if(!['Not playing','Wrong video','Audio problem','Subtitle problem'].includes(b.reason))return json({error:'Invalid report'},400);
 const title=typeof b.observed_title==='string'?b.observed_title.trim().slice(0,200):'';
 const date=typeof b.observed_date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(b.observed_date)&&Number.isFinite(Date.parse(b.observed_date))?b.observed_date:'';
 const old=await db.PlaybackReport.filter({user_id:u.id,video_id:v.id,status:'open',reason:b.reason},'id',2);
 if(!old.length)await db.PlaybackReport.create({user_id:u.id,video_id:v.id,reason:b.reason,status:'open',evidence_type:'viewer',...(b.reason==='Wrong video'&&title?{observed_title:title}:{}),...(b.reason==='Wrong video'&&date?{observed_date:date}:{})});
 else if(b.reason==='Wrong video'&&(title||date))await db.PlaybackReport.update(old[0].id,{...(title?{observed_title:title}:{}),...(date?{observed_date:date}:{})});
 return json({ok:true});
 }catch{return json({error:'Playback report unavailable'},500);}
}
