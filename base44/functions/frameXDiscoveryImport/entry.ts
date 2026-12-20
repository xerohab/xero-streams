import {wweGroup} from '../../shared/wrestling.ts';
import {ensureSeriesFranchise,movieCollection} from '../../shared/importFranchise.ts';
import {createClientFromRequest} from 'npm:@base44/sdk@0.8.52';
import {getDiscoveryControl,getCatalogRows,isExisting,normalizeCandidate} from '../../shared/catalogDiscoveryScan.ts';
import {validId,clean,mediaMetadata,normalizeEpisode,aired,releaseDelayElapsed,readAll,matchingSeries,attachNewEmbed} from '../../shared/discoveryImport.ts';
const json=(b:any,status=200)=>Response.json(b,{status,headers:{'Cache-Control':'no-store'}});
async function tmdb(path:string,key:string,params:Record<string,string>={}){
 const u=new URL('https://api.themoviedb.org/3/'+path);u.searchParams.set('api_key',key);u.searchParams.set('language','en-GB');
 for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
 const res=await fetch(u,{headers:{accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(6000)});
 if(!res.ok)throw Error('Metadata request failed');return res.json();
}
const validCandidate=(r:any)=>r?.source==='tmdb'&&validId(r.external_id)&&['movie','tv'].includes(r.kind);
export default async function(req:Request){
 try{
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 const base=createClientFromRequest(req),u=await base.auth.me().catch(()=>null),db=base.asServiceRole.entities,b=await req.json();
 if(!u?.id||u.is_banned||u.role!=='admin')return json({error:'Forbidden'},403);
 const config=await getDiscoveryControl(db),key=Deno.env.get('TMDB_API_KEY');
 if(!config?.authorized||!key)return json({error:'Enable permitted TMDB discovery first'},403);
 if(b.action==='search'){
  const query=clean(b.query,120);if(query.length<2)return json({error:'Enter at least two characters'},400);
  const groups=await Promise.all([tmdb('search/movie',key,{query,include_adult:'false'}),tmdb('search/tv',key,{query,include_adult:'false'})]);
  const catalog=await getCatalogRows(db),results=[];
  for(const [i,group] of groups.entries()){
   for(const item of (Array.isArray(group.results)?group.results:[]).slice(0,10)){
    const c=normalizeCandidate(i?'tv':'movie',item);if(!c)continue;
    const matches=await db.DiscoveryCandidate.filter({source:'tmdb',kind:c.kind,external_id:c.external_id},'id',2);
    if(matches.length>1)continue;
    const existing=isExisting(c,catalog[c.kind]);
    if(matches[0]){results.push(matches[0]);continue;}
    const created=await db.DiscoveryCandidate.create({...c,status:existing?'existing':'pending',first_seen:new Date().toISOString(),last_seen:new Date().toISOString()});
    results.push(created);
   }
  }return json({results:results.map(r=>({id:r.id,title:r.title,kind:r.kind,status:r.status}))});
 }
 if(b.action==='movies'){
  if(b.authorized!==true||typeof b.publish!=='boolean'||!Array.isArray(b.ids)||!b.ids.length||b.ids.length>5||b.ids.some((x:any)=>typeof x!=='string'||!x||x.length>256))return json({error:'Select 1–5 movies and confirm distribution rights'},400);
  const rows=await db.DiscoveryCandidate.filter({id:{$in:[...new Set(b.ids)]}},'id',5);
  const catalog=await getCatalogRows(db),results=[];
  for(const row of rows){
   if(!validCandidate(row)||row.kind!=='movie'||!['pending','approved'].includes(row.status)){results.push({title:row.title,status:'skipped'});continue;}
   if(isExisting(row,catalog.movie)){await db.DiscoveryCandidate.update(row.id,{status:'existing'});results.push({title:row.title,status:'existing'});continue;}
   try{
    const detail=await tmdb('movie/'+row.external_id,key),meta=mediaMetadata('movie',detail);
    if(!meta||meta.tmdb_id!==row.external_id||isExisting({title:meta.title,year:meta.release_year,external_id:meta.tmdb_id},catalog.movie)){results.push({title:row.title,status:'review'});continue;}
    if(row.anime===true)meta.genres=[...new Set(['Anime',...(meta.genres||[])])];
    const group=await wweGroup(db,row,meta);
    const video=await db.Video.create({...meta,...(group?{franchise_id:group.id}:await movieCollection(db,detail)),content_type:'movie',coming_soon:true,has_playback:false,has_external_playback:false,quality:'Unknown'});
    if(!video.id)throw Error('No new title ID');
    catalog.movie.push(video);
    await db.DiscoveryCandidate.update(row.id,{status:'added',catalog_id:video.id});
    const status=await attachNewEmbed(db,video,row.external_id,u.id,b.publish&&releaseDelayElapsed(meta.release_date));results.push({title:meta.title,status,video_id:video.id});
   }catch{results.push({title:row.title,status:'review',reason:'Import or metadata verification failed; check Added and Manage before retrying'});}
  }return json({results});
 }
 if(!['series','season','episodes'].includes(b.action)||typeof b.id!=='string'||!b.id||b.id.length>256)return json({error:'Invalid action'},400);
 const rows=await db.DiscoveryCandidate.filter({id:b.id},'id',2),row=rows.length===1?rows[0]:null;
 if(!validCandidate(row)||row.kind!=='tv'||!['pending','approved','added','existing'].includes(row.status))return json({error:'Select a TV series candidate'},400);
 const detail=await tmdb('tv/'+row.external_id,key),meta=mediaMetadata('tv',detail);
 if(!meta||meta.tmdb_id!==row.external_id)return json({error:'TV metadata could not be verified'},400);
 const series=await matchingSeries(db,row,meta);
 const seasons=Array.isArray(detail.seasons)?detail.seasons.filter((x:any)=>validId(x.season_number,999)).map((x:any)=>({number:x.season_number,name:clean(x.name,100),count:Number.isSafeInteger(x.episode_count)?x.episode_count:0})):[];
 if(b.action==='series')return json({title:meta.title,description:meta.description,image:meta.cover_image||'',series_id:series?.id||null,seasons});
 if(!validId(b.season,999)||!seasons.some((s:any)=>s.number===b.season))return json({error:'Invalid season'},400);
 const season=await tmdb('tv/'+row.external_id+'/season/'+b.season,key);
 const episodes=(Array.isArray(season.episodes)?season.episodes:[]).map((x:any)=>normalizeEpisode(x,b.season)).filter(Boolean);
 const current=series?await readAll(db.Video,{series_id:series.id,season_number:b.season}):[];
 const existing=new Set(current.map(x=>Number(x.episode_number)));
 if(b.action==='season')return json({episodes:episodes.map((x:any)=>({...x,existing:existing.has(x.episode_number),released:aired(x.air_date)})),series_id:series?.id||null});
 if(b.authorized!==true||typeof b.publish!=='boolean'||!Array.isArray(b.episodes)||!b.episodes.length||b.episodes.length>20||b.episodes.some((x:any)=>!validId(x,9999)))return json({error:'Select 1–20 episodes and confirm distribution rights'},400);
 const selected=[...new Set(b.episodes)];
 if(selected.some(n=>!episodes.some((x:any)=>x.episode_number===n)))return json({error:'Episode metadata changed; reload season'},409);
 const pending=episodes.filter((x:any)=>selected.includes(x.episode_number)&&!existing.has(x.episode_number));
 if(!pending.length)return json({results:[],skipped:selected.length});
 if(row.anime===true)meta.genres=[...new Set(['Anime',...(meta.genres||[])])];
 const group=await wweGroup(db,row,meta);
 let parent=series||await db.Series.create({...meta,...(group?{franchise_id:group.id}:{})});
 if(group&&parent.franchise_id!==group.id){await db.Series.update(parent.id,{franchise_id:group.id});parent={...parent,franchise_id:group.id};}
 parent=await ensureSeriesFranchise(db,parent);if(!parent?.id)throw Error('Series could not be created');
 await db.DiscoveryCandidate.update(row.id,{status:'added',catalog_id:parent.id});
 const results=[];
 for(const x of pending){
  try{
   // Repeat the exact episode check immediately before creation. Never replace hosted files.
   const old=await db.Video.filter({series_id:parent.id,season_number:b.season,episode_number:x.episode_number},'id',2);
   if(old.length){results.push({title:x.title,status:'existing'});continue;}
   const video=await db.Video.create({title:x.title,description:x.description,thumbnail_url:x.image||meta.cover_image||'',tmdb_id:row.external_id,series_id:parent.id,season_number:b.season,episode_number:x.episode_number,content_type:'episode',is_adult:false,coming_soon:true,has_playback:false,has_external_playback:false,quality:'Unknown',...(x.air_date?{release_date:x.air_date,release_year:Number(x.air_date.slice(0,4))}:{}),...(x.duration?{duration:String(x.duration)+' min'}:{})});
   const status=await attachNewEmbed(db,video,row.external_id,u.id,b.publish&&releaseDelayElapsed(x.air_date));results.push({title:x.title,status,video_id:video.id});
  }catch{results.push({title:x.title,status:'review',reason:'Check Manage before retrying'});}
 }return json({results,series_id:parent.id,skipped:selected.length-pending.length});
 }catch{return json({error:'Discovery import unavailable. Verify metadata access and retry.'},500);}
}
