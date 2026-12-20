import {hasHostedSource} from './hostedPlayback.ts';
import {normalizeTitle,isExisting} from './catalogDiscoveryScan.ts';
import {validateMapping} from './licensedEmbed.ts';
export const validId=(n:unknown,max=999999999)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0&&n<=max;
export function imageUrl(path:unknown,size='w500'){
 return typeof path==='string'&&/^\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/.test(path)&&['w500','w780','w300'].includes(size)?'https://image.tmdb.org/t/p/'+size+path:'';
}
export const clean=(v:unknown,n=1000)=>typeof v==='string'?v.trim().slice(0,n):'';
export const dateOf=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))?v:'';
export const aired=(v:unknown,now=new Date())=>Boolean(dateOf(v)&&dateOf(v)<=now.toISOString().slice(0,10));
export const releaseDelayElapsed=(v:unknown,now=new Date())=>Boolean(dateOf(v)&&Date.parse(dateOf(v))+86400000<=now.getTime());
export function mediaMetadata(kind:string,d:any){
 const title=clean(kind==='movie'?d.title:d.name,200),date=dateOf(kind==='movie'?d.release_date:d.first_air_date);
 if(!title||d.adult!==false||!validId(d.id))return null;
 const image=imageUrl(d.poster_path),year=date?Number(date.slice(0,4)):0;
 const genres=Array.isArray(d.genres)?[...new Set(d.genres.map((g:any)=>clean(g?.name,80)).filter(Boolean))].slice(0,20):[];
 if(d.original_language==="ja"&&Array.isArray(d.genres)&&d.genres.some((g:any)=>g?.id===16||g?.name==="Animation")&&!genres.includes("Anime"))genres.unshift("Anime");
 return {title,description:clean(d.overview,4000),tmdb_id:d.id,is_adult:false,...(genres.length?{genres}:{}),...(year?{release_year:year}:{}),...(image?(kind==='movie'?{thumbnail_url:image}:{cover_image:image}):{}),...(kind==='movie'&&date?{release_date:date}:{}),...(kind==='movie'&&validId(d.runtime,1000)?{duration:String(d.runtime)+' min'}:{})};
}
export function normalizeEpisode(d:any,season:number){
 if(!d||d.season_number!==season||!validId(d.episode_number,9999)||!validId(d.id))return null;
 return {episode_number:d.episode_number,title:clean(d.name,200)||('Episode '+d.episode_number),description:clean(d.overview,4000),air_date:dateOf(d.air_date),image:imageUrl(d.still_path,'w780'),duration:validId(d.runtime,1000)?d.runtime:0};
}
export async function readAll(entity:any,query?:any){
 const out=[],seen=new Set();for(let i=0;i<40;i++){const raw=query?await entity.filter(query,'id',500,i*500):await entity.list('id',500,i*500);const rows=Array.isArray(raw)?raw:raw?.items;if(!Array.isArray(rows)||rows.length>500||rows.some(r=>!r.id||seen.has(r.id)))throw Error('Incomplete library scan');for(const r of rows){seen.add(r.id);out.push(r);}if(rows.length<500)return out;}
 throw Error('Library scan limit reached');
}
export async function matchingSeries(db:any,candidate:any,meta:any){
 const rows=await readAll(db.Series);
 const hits=rows.filter(s=>s.id===candidate.catalog_id||isExisting({title:meta.title,year:meta.release_year,external_id:meta.tmdb_id},[s])||isExisting(candidate,[s]));
 if(hits.length>1)throw Error('Multiple matching TV series. Review duplicates first.');
 const existing=hits[0];if(existing&&(existing.is_adult||existing.tmdb_id&&existing.tmdb_id!==meta.tmdb_id))throw Error('Existing series cannot be mapped automatically.');
 return existing||null;
}
export async function attachNewEmbed(db:any,video:any,tmdbId:number,userId:string,publish:boolean){
 if(await hasHostedSource(db,video))return 'hosted';
 const mapping=validateMapping(video,tmdbId);if(!mapping||!video.id)throw Error('Invalid new external mapping');
 const old=await db.LicensedEmbedSource.filter({video_id:video.id},'id',2);if(old.length)throw Error('External source already exists');
 await db.LicensedEmbedSource.create({video_id:video.id,provider:'framextv',...mapping,enabled:true,authorized:true,updated_by:userId,updated_at:new Date().toISOString()});
 const saved=await db.LicensedEmbedSource.filter({video_id:video.id},'id',2);
 if(saved.length!==1||saved[0].provider!=='framextv'||saved[0].enabled!==true||saved[0].authorized!==true||saved[0].tmdb_id!==tmdbId||saved[0].season!==mapping.season||saved[0].episode!==mapping.episode)throw Error('External mapping verification failed');
 await db.Video.update(video.id,{has_external_playback:true,...(publish?{coming_soon:false}:{}),content_updated_at:new Date().toISOString()});
 return publish?'published':'staged';
}
