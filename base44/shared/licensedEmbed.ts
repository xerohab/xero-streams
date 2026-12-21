import {youtubeEmbed} from './youtubeImport.ts';
import {hasHostedSource} from './hostedPlayback.ts';
const validId=(n:unknown,max=999999999)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0&&n<=max;
export function validateMapping(v:any,tmdbId:unknown){
 if(!v||v.is_adult||v.is_for_sale||v.content_type==='book'||!validId(tmdbId))return null;
 if(String(v.series_id||"").trim()){if(!validId(v.season_number,999)||!validId(v.episode_number,9999))return null;return {tmdb_id:tmdbId,season:v.season_number,episode:v.episode_number};}
 if(v.content_type==='episode')return null;
 return {tmdb_id:tmdbId,season:0,episode:0};
}
// A failure resolving optional external alternatives must not block a verified local source.
export async function playbackEmbed(db:any,v:any,source:string|null,kids=false){
 if(kids||(source&&v.alternate_external_playback!==true))return null;
 try{return await licensedEmbed(db,v);}catch(e){if(!source)throw e;console.warn("Optional external mapping lookup failed; preserving local playback");return null;}
}
export const nontongoKey=(m:any)=>[m.tmdb_id,m.season,m.episode].join(':');
export async function licensedEmbed(db:any,v:any,includeUpcoming=false){
 if(v?.youtube_video_id)return youtubeEmbed(db,v);
 if(!v||!v.has_external_playback||v.is_adult||v.is_for_sale||(!includeUpcoming&&v.coming_soon)||!db.LicensedEmbedSource)return null;
 if(await hasHostedSource(db,v)&&!(v.alternate_external_playback===true&&!String(v.series_id||"").trim()&&v.content_type!=="episode"))return null;
 if(String(v.series_id||"").trim()){const parents=await db.Series.filter({id:v.series_id},'id',2);if(parents.length!==1||parents[0].is_adult)return null;}
 const rows=await db.LicensedEmbedSource.filter({video_id:v.id},'id',2);
 if(rows.length!==1||rows[0].enabled!==true||rows[0].authorized!==true||rows[0].provider!=='framextv')return null;
 const mapping=validateMapping(v,rows[0].tmdb_id);
 if(!mapping||mapping.season!==rows[0].season||mapping.episode!==rows[0].episode)return null;
 const approved=rows[0].nontongo_enabled===true&&rows[0].nontongo_verified_key===nontongoKey(mapping)&&Number.isFinite(Date.parse(rows[0].nontongo_verified_at||''))&&Date.parse(rows[0].nontongo_verified_at)<=Date.now()&&Boolean(rows[0].nontongo_verified_by);
 return {provider:'framextv',...mapping,...(rows[0].nontongo_disabled!==true?{nontongo_available:true}:{}),...(approved&&rows[0].nontongo_disabled!==true?{nontongo_verified:true}:{})};
}
