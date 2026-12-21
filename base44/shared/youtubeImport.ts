import {group} from './wrestling.ts';
import {hasHostedSource} from './hostedPlayback.ts';
import {getDiscoveryControl} from './catalogDiscoveryScan.ts';
export const youtubeChannels:Record<string,string> = {
 'UCJ5v_MCY6GNUBTO8-D3XoAg':'WWE',
 UCNSnSemXKDc9UEZ7m31wY9Q:'WWE Vault',
 'UC9YHZGzVhgZJRhqYOoBQ_zA':'WWE NXT',
 'UCFN4JkGP_bVhAdBsoV9xftA':'All Elite Wrestling',
 'UCOp8wkVqdrWbFYHjDv946QQ':'TNA Wrestling',
 'UCP-4lLGDIhD9fetRqtnUyuA':'NJPW WORLD Official',
 'UC4_uDa6w1kOyzsikIzReCKQ':'Ring of Honor Wrestling',
 'UCSHCTJS2P4Hvu_reLKtiT6g':'NWA',
 'UCMA4MOXJ3L5K9jKEDyFX6LQ':'Lucha Libre AAA',
 'UC3lOpKjW4_j4PGXWLNTt4iQ':'VideosOficialesCMLL',
};
export const youtubePromotion:Record<string,string[]> = {
 'UCJ5v_MCY6GNUBTO8-D3XoAg':['WWE'],
 'UCNSnSemXKDc9UEZ7m31wY9Q':['WWE'],
 'UC9YHZGzVhgZJRhqYOoBQ_zA':['WWE'],
 'UCFN4JkGP_bVhAdBsoV9xftA':['AEW'],
 'UCOp8wkVqdrWbFYHjDv946QQ':['TNA'],
 'UCP-4lLGDIhD9fetRqtnUyuA':['NJPW'],
 'UC4_uDa6w1kOyzsikIzReCKQ':['Others','Ring of Honor'],
 'UCSHCTJS2P4Hvu_reLKtiT6g':['NWA'],
 'UCMA4MOXJ3L5K9jKEDyFX6LQ':['Others','Lucha Libre AAA'],
 'UC3lOpKjW4_j4PGXWLNTt4iQ':['Others','CMLL'],
};
export const validYoutubeId=(id:unknown):id is string=>typeof id==='string'&&/^[A-Za-z0-9_-]{11}$/.test(id);
export function youtubeCategory(title:string){
 if(/\b(?:kickoff|kick-off|pre[- ]show|countdown to|buy[- ]in|zero hour)\b/i.test(title))return 'Kickoffs & Pre-shows';
 if(/\b(?:documentary|biography)\b/i.test(title))return 'Documentaries';
 if(/\b(?:highlights?|clips?|top 10|shorts|sneak peek)\b/i.test(title))return 'Highlights & Clips';
 if(/\b(?:full (?:match|event|episode|show)|entire (?:match|event|episode))\b/i.test(title))return 'Full Events & Matches';
 return 'Shows & Other Uploads';
}
export async function youtubeEmbed(db:any,v:any){
 if(!v||!validYoutubeId(v.youtube_video_id)||!Object.hasOwn(youtubeChannels,v.youtube_channel_id)||v.youtube_embeddable!==true||!v.has_external_playback||v.coming_soon||v.is_adult||v.is_for_sale||v.series_id||!['published','live'].includes(v.youtube_status)||await hasHostedSource(db,v))return null;
 return {provider:'youtube',youtube_id:v.youtube_video_id};
}
export async function ingestYoutube(db:any,b:any){
 let stage="settings";
 try{
 const cfg=await getDiscoveryControl(db);
 if(!cfg?.authorized||cfg.auto_all!==true)return {status:'disabled'};
 if(!Object.hasOwn(youtubeChannels,b.channel_id)||!Array.isArray(b.items)||b.items.length>50)return {status:'invalid'};
 let created=0,updated=0,skipped=0;
 const stamp=new Date().toISOString();
 const groups=new Map<string,any>();
 for(const i of b.items){
  if(!validYoutubeId(i.id)||i.channel_id!==b.channel_id||!['published','live','upcoming','unavailable'].includes(i.status)){skipped++;continue;}
  stage="video_lookup";
  const rows=await db.Video.filter({youtube_video_id:i.id},'id',2);
  if(rows.length>1)throw Error('Duplicate YouTube ID');
  stage="hosted_source_check";
  const old=rows[0];if(old&&(old.youtube_channel_id!==b.channel_id||await hasHostedSource(db,old))){skipped++;continue;}
  if(i.status==='unavailable'||i.embeddable!==true){
   if(old&&old.youtube_status!=='unavailable'){await db.Video.update(old.id,{youtube_status:'unavailable',youtube_embeddable:false,has_external_playback:false,coming_soon:true,youtube_checked_at:stamp});updated++;}
   else skipped++;
   continue;
  }
  if(typeof i.title!=='string'||!i.title.trim()||!Number.isFinite(Date.parse(i.date))){skipped++;continue;}
  const date=new Date(i.date).toISOString(),title=i.title.trim().slice(0,200),thumbnail='https://i.ytimg.com/vi/'+i.id+'/hqdefault.jpg';
  stage='franchise_lookup';
  let section=groups.get(youtubeCategory(title));
  if(!section){let promotion=await group(db,'Wrestling',null,thumbnail);for(const name of youtubePromotion[b.channel_id])promotion=await group(db,name,promotion.id,thumbnail);const youtube=await group(db,'Official YouTube',promotion.id,thumbnail),channel=await group(db,youtubeChannels[b.channel_id],youtube.id,thumbnail);section=await group(db,youtubeCategory(title),channel.id,thumbnail);groups.set(youtubeCategory(title),section);}
  const data={title,description:String(i.description||'').slice(0,5000),thumbnail_url:thumbnail,release_date:date.slice(0,10),release_datetime:date,release_year:Number(date.slice(0,4)),youtube_video_id:i.id,youtube_channel_id:b.channel_id,youtube_status:i.status,youtube_embeddable:true,youtube_checked_at:stamp,has_external_playback:true,coming_soon:i.status==='upcoming'};
  stage='video_write';
  if(old){const changed=Object.entries(data).some(([k,v])=>k!=='youtube_checked_at'&&old[k]!==v);if(changed){await db.Video.update(old.id,data);updated++;}else skipped++;}
  else{await db.Video.create({...data,franchise_id:section.id,genres:['Wrestling','Sports'],content_type:'movie',quality:'Unknown',is_adult:false,has_playback:false});created++;}
 }
 return {status:'ok',created,updated,skipped};
 }catch(e:any){if(e&&typeof e==='object')e.stage=stage;throw e;}
}
