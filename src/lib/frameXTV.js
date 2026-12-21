export const FRAME_X_ORIGIN="https://framextv.app";
const pos=(n,max)=>Number.isSafeInteger(n)&&n>0&&n<=max;
export const FRAME_X_PROVIDERS=Object.freeze(["auto","vega","nebula","sirius","solis"]);
export const frameXProvider=(value)=>FRAME_X_PROVIDERS.includes(value)?value:"auto";
export function frameXUrl(mapping,start=0,provider="auto"){
 if(mapping?.provider!=="framextv"||!pos(mapping.tmdb_id,999999999))return null;
 const tv=mapping.season!==0||mapping.episode!==0;
 if(tv&&(!pos(mapping.season,999)||!pos(mapping.episode,9999)))return null;
 const url=new URL("/embed/"+mapping.tmdb_id+(tv?"/"+mapping.season+"/"+mapping.episode:""),FRAME_X_ORIGIN);
 // Auto uses the provider default. A viewer can explicitly preselect a documented extractor.
 const preferred=frameXProvider(provider);
 if(preferred!=="auto")url.searchParams.set("server",preferred);
 const config={autoplay:"0",muted:"0",controls:"1",color:"eab308",progress:"0",resume:"0",skipIntro:"1",episodeSelector:"0",nextEpisode:"0",defaultSub:"en",t:String(Math.max(0,Math.min(604800,Math.floor(Number(start)||0))))};
 for(const [key,value] of Object.entries(config))url.searchParams.set(key,value);
 return url.href;
}
// A failed message is actionable only from the player iframe itself.
export function frameXPlaybackFailure(event,frameWindow){
 return Boolean(frameWindow&&event.origin===FRAME_X_ORIGIN&&event.source===frameWindow&&["frameXTV:error","frameXTV:playbackError","frameXTV:unavailable"].includes(event.data?.event));
}
// A message from the real iframe declaring a different ID/episode is a
// positive mismatch signal. Missing identity fields are not proof of mismatch.
export function frameXIdentityMismatch(event,frameWindow,mapping){
 if(!frameWindow||event.origin!==FRAME_X_ORIGIN||event.source!==frameWindow||!mapping)return false;
 const d=event.data;
 if(!d||typeof d!=="object"||!["frameXTV:ready","frameXTV:progress","frameXTV:pause","frameXTV:play","frameXTV:ended"].includes(d.event))return false;
 const known=(v,max)=>v!==null&&v!==undefined&&v!==""&&pos(Number(v),max);
 return (known(d.id,999999999)&&Number(d.id)!==mapping.tmdb_id)||(mapping.season>0&&((known(d.season,999)&&Number(d.season)!==mapping.season)||(known(d.episode,9999)&&Number(d.episode)!==mapping.episode)));
}
export function frameXEvent(event,frameWindow,mapping){
 if(!frameWindow||event.origin!==FRAME_X_ORIGIN||event.source!==frameWindow||!mapping)return null;
 const data=event.data;
 if(!data||typeof data!=="object"||!["frameXTV:ready","frameXTV:progress","frameXTV:pause","frameXTV:play","frameXTV:ended"].includes(data.event)||String(data.id)!==String(mapping.tmdb_id))return null;
 if(mapping.season>0&&(Number(data.season)!==mapping.season||Number(data.episode)!==mapping.episode))return null;
 if(data.event==="frameXTV:ready")return {event:data.event};
 const t=data.currentTime,d=data.duration;
 if(!Number.isFinite(t)||!Number.isFinite(d)||t<0||d<60||d>604800||t>d)return null;
 return {event:data.event,currentTime:t,duration:d};
}

// Extract only documented numerical identity/duration data from this exact iframe.
export function frameXObservation(event,frameWindow){
 if(!frameWindow||event.origin!==FRAME_X_ORIGIN||event.source!==frameWindow)return null;
 const d=event.data;
 if(!d||typeof d!=="object"||!["frameXTV:ready","frameXTV:progress","frameXTV:pause","frameXTV:play","frameXTV:ended"].includes(d.event))return null;
 const field=(v,max)=>v!==null&&v!==undefined&&v!==""&&pos(Number(v),max)?Number(v):null;
 return {tmdb_id:field(d.id,999999999),season:field(d.season,999),episode:field(d.episode,9999),duration_seconds:field(Math.round(Number(d.duration)),604800)};
}
