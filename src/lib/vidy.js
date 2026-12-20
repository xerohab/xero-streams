export const VIDY_ORIGIN="https://www.vidy.st";
const pos=(n,max)=>Number.isSafeInteger(n)&&n>0&&n<=max;
// Use only the server-approved catalogue mapping. Do not infer IDs from titles.
export function vidyUrl(mapping,start=0){
 if(mapping?.provider!=="framextv"||!pos(mapping.tmdb_id,999999999))return null;
 const movie=mapping.season===0&&mapping.episode===0;
 if(!movie&&(!pos(mapping.season,999)||!pos(mapping.episode,9999)))return null;
 const route=movie?"/movie/"+mapping.tmdb_id:"/tv/"+mapping.tmdb_id+"/"+mapping.season+"/"+mapping.episode;
 const url=new URL(route,VIDY_ORIGIN);
 url.searchParams.set("color","EAB308");
 url.searchParams.set("autoplay","true");
 const progress=Math.max(0,Math.min(604800,Math.floor(Number(start)||0)));
 if(progress>0)url.searchParams.set("progress",String(progress));
 return url.href;
}
export function vidyEvent(event,frameWindow){
 if(!frameWindow||event.source!==frameWindow||![VIDY_ORIGIN,"https://vidy.st"].includes(event.origin)||typeof event.data!=="string"||event.data.length>8192)return null;
 try{
  const data=JSON.parse(event.data);
  if(!data||!["timeupdate","play","pause","ended"].includes(data.event))return null;
  const t=data.currentTime,d=data.duration;
  if(!Number.isFinite(t)||!Number.isFinite(d)||t<0||d<60||d>604800||t>d)return null;
  return {event:data.event,currentTime:t,duration:d};
 }catch{return null;}
}
