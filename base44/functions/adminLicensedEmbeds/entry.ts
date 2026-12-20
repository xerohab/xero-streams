import {hasHostedSource} from '../../shared/hostedPlayback.ts';
import {createClientFromRequest} from 'npm:@base44/sdk@0.8.52';
import {validateMapping} from '../../shared/licensedEmbed.ts';
const json=(body:any,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export default async function(req:Request){
 try{
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 const base=createClientFromRequest(req),u=await base.auth.me().catch(()=>null),db=base.asServiceRole.entities,b=await req.json();
 if(!u?.id||u.is_banned||u.role!=='admin')return json({error:'Forbidden'},403);
 if(!['list','save','saveMatched','disable'].includes(b.action)||!Array.isArray(b.ids)||!b.ids.length||b.ids.length>20||b.ids.some((id:any)=>typeof id!=='string'||!id||id.length>256))return json({error:'Select 1–20 titles'},400);
 const ids=[...new Set(b.ids)];
 if(b.action==='list'){
  const rows=await db.LicensedEmbedSource.filter({video_id:{$in:ids}},'id',40);
  return json({rows:rows.map(r=>({video_id:r.video_id,tmdb_id:r.tmdb_id,season:r.season,episode:r.episode,enabled:r.enabled}))});
 }
 if(['save','saveMatched'].includes(b.action)&&(b.authorized!==true||typeof b.publish!=='boolean'))return json({error:'Confirm playback distribution rights for the selected titles'},400);
 const videos=await db.Video.filter({id:{$in:ids}},'id',20);
 if(videos.length!==ids.length)return json({error:'One or more titles no longer exist'},409);
 if(b.action==='save'&&videos.length>1&&(!videos[0].series_id||videos.some(v=>v.series_id!==videos[0].series_id)))return json({error:'Bulk mapping is only supported for episodes of the same series'},400);
 const results=[];
 for(const v of videos){
  const old=await db.LicensedEmbedSource.filter({video_id:v.id},'id',2);
  if(old.length>1){results.push({id:v.id,status:'conflict'});continue;}
  if(b.action==='disable'){
   if(old[0])await db.LicensedEmbedSource.update(old[0].id,{enabled:false,updated_by:u.id,updated_at:new Date().toISOString()});
   await db.Video.update(v.id,{has_external_playback:false});results.push({id:v.id,status:'disabled'});continue;
  }
  if(await hasHostedSource(db,v)){results.push({id:v.id,status:'hosted source exists; unchanged'});continue;}
  const parents=v.series_id?await db.Series.filter({id:v.series_id},'id',2):[];
  // Automatic matching only uses a stored, exact TMDB identity. No title guesses.
  const tmdbId=b.action==='saveMatched'?(v.series_id?parents[0]?.tmdb_id:v.tmdb_id):b.tmdb_id;
  if(b.action==='saveMatched'&&old[0]){results.push({id:v.id,status:'already mapped; unchanged'});continue;}
  if(b.action==='saveMatched'&&v.series_id&&v.tmdb_id&&v.tmdb_id!==tmdbId){results.push({id:v.id,status:'identity conflict'});continue;}
  const mapping=validateMapping(v,tmdbId);
  if(!mapping||(v.series_id&&(parents.length!==1||parents[0].is_adult))){results.push({id:v.id,status:'invalid'});continue;}
  const data={video_id:v.id,provider:'framextv',...mapping,enabled:true,authorized:true,updated_by:u.id,updated_at:new Date().toISOString()};
  if(old[0])await db.LicensedEmbedSource.update(old[0].id,data);else await db.LicensedEmbedSource.create(data);
  const saved=await db.LicensedEmbedSource.filter({video_id:v.id},'id',2);
  if(saved.length!==1||saved[0].enabled!==true||saved[0].tmdb_id!==tmdbId||saved[0].season!==mapping.season||saved[0].episode!==mapping.episode){results.push({id:v.id,status:'conflict'});continue;}
  await db.Video.update(v.id,{has_external_playback:true,...(b.publish&&v.coming_soon?{coming_soon:false}:{}),content_updated_at:new Date().toISOString()});
  results.push({id:v.id,status:'saved'});
 }
 return json({results});
 }catch{return json({error:'External source management unavailable'},500);}
}
