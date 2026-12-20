import React,{useEffect,useRef,useState} from "react";
import {getProgress,saveProgress,addWatched} from "@/hooks/useContinueWatching";
import {base44} from "@/api/base44Client";
import {frameXUrl,frameXEvent,frameXIdentityMismatch,frameXObservation} from "@/lib/frameXTV";
export default function FrameXTVPlayer({mapping,video,profileId,canReport=false}){
 const frame=useRef(null),lastSave=useRef(0),[attempt,A]=useState(0),[ready,R]=useState(false),[slow,S]=useState(false),[mismatch,M]=useState(false);
 const [initial]=useState(()=>getProgress(video.id)?.currentTime||0);
 const url=frameXUrl(mapping,initial);
 useEffect(()=>{
  R(false);S(false);M(false);lastSave.current=0;
  const timer=window.setTimeout(()=>S(true),15000);
  let identitySent=false,durationSent=false;
  const report=reported=>{if(canReport&&reported)base44.functions.invoke("playbackReport",{action:"iframe_observation",video_id:video.id,reported}).catch(()=>{});};
  const listener=event=>{
   const observation=frameXObservation(event,frame.current?.contentWindow);
   if(frameXIdentityMismatch(event,frame.current?.contentWindow,mapping)){
    if(!identitySent){identitySent=true;report(observation);}
    M(true);window.clearTimeout(timer);return;
   }
   if(!durationSent&&observation?.duration_seconds){
    durationSent=true;
    const match=String(video.duration||"").trim().match(/^(\d{1,4})\s*(?:min|mins|minutes)$/i);
    const expected=match?Number(match[1])*60:0,observed=observation.duration_seconds;
    if(expected&&Math.abs(expected-observed)>=1200&&(observed<expected*.5||observed>expected*1.75))report(observation);
   }
   const data=frameXEvent(event,frame.current?.contentWindow,mapping);
   if(!data)return;
   R(true);S(false);window.clearTimeout(timer);
   if(data.event==="frameXTV:ready")return;
   if(data.event==="frameXTV:ended"&&data.currentTime>=data.duration*.9){addWatched(video.id,profileId);return;}
   if(data.event==="frameXTV:pause"||Date.now()-lastSave.current>=10000){lastSave.current=Date.now();saveProgress(video,data.currentTime,data.duration,profileId);}
  };
  window.addEventListener("message",listener);
  return ()=>{window.clearTimeout(timer);window.removeEventListener("message",listener);};
 },[mapping,video,profileId,attempt,canReport]);
 if(mismatch)return <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center"><p>The player reported a different title or episode. Playback is unavailable.</p><button className="rounded border px-3 py-2" onClick={()=>{M(false);A(x=>x+1);}}>Retry player</button></div>;
 if(!url)return <div className="flex h-full items-center justify-center">External player unavailable.</div>;
 return <div className="relative w-full h-full bg-black"><iframe key={attempt} ref={frame} src={url} title={video.title+" · frameXTV"} className="w-full h-full border-0" sandbox="allow-scripts allow-same-origin allow-presentation" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" referrerPolicy="no-referrer" allowFullScreen/>
 {slow&&!ready&&<button type="button" className="absolute top-2 right-2 rounded bg-black/80 text-white text-xs px-3 py-2" onClick={()=>A(x=>x+1)}>Reload external player</button>}</div>;
}
