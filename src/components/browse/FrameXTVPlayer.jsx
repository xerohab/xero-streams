import React,{useEffect,useRef,useState} from "react";
import {getProgress,saveProgress,addWatched} from "@/hooks/useContinueWatching";
import {base44} from "@/api/base44Client";
import {frameXUrl,frameXEvent,frameXIdentityMismatch,frameXObservation,frameXPlaybackFailure} from "@/lib/frameXTV";

export default function FrameXTVPlayer({mapping,video,profileId,canReport=false,onFailure}){
 const frame=useRef(null),lastSave=useRef(0),[failure,setFailure]=useState(false);
 const failureCallback=useRef(onFailure),failRef=useRef(null);
 failureCallback.current=onFailure;
 const [initial]=useState(()=>getProgress(video.id)?.currentTime||0);
 const url=frameXUrl(mapping,initial);
 useEffect(()=>{
  setFailure(false);lastSave.current=0;
  let failed=false,identitySent=false,durationSent=false;
  const fail=()=>{if(failed)return;failed=true;setFailure(true);window.clearTimeout(timer);failureCallback.current?.();};
  const timer=window.setTimeout(fail,25000);
  failRef.current=fail;
  if(!url)fail();
  const report=reported=>{if(canReport&&reported)base44.functions.invoke("playbackReport",{action:"iframe_observation",video_id:video.id,reported}).catch(()=>{});};
  const listener=event=>{
   if(failed)return;
   const player=frame.current?.contentWindow;
   if(frameXPlaybackFailure(event,player)){fail();return;}
   const observation=frameXObservation(event,player);
   if(frameXIdentityMismatch(event,player,mapping)){
    if(!identitySent){identitySent=true;report(observation);}
    fail();return;
   }
   if(!durationSent&&observation?.duration_seconds){
    durationSent=true;
    const match=String(video.duration||"").trim().match(/^(\d{1,4})\s*(?:min|mins|minutes)$/i);
    const expected=match?Number(match[1])*60:0,observed=observation.duration_seconds;
    if(expected&&Math.abs(expected-observed)>=1200&&(observed<expected*.5||observed>expected*1.75))report(observation);
   }
   const data=frameXEvent(event,player,mapping);
   if(!data)return;
   window.clearTimeout(timer);
   if(data.event==="frameXTV:ready")return;
   if(data.event==="frameXTV:ended"&&data.currentTime>=data.duration*.9){addWatched(video.id,profileId);return;}
   if(data.event==="frameXTV:pause"||Date.now()-lastSave.current>=10000){lastSave.current=Date.now();saveProgress(video,data.currentTime,data.duration,profileId);}
  };
  window.addEventListener("message",listener);
  return ()=>{failed=true;failRef.current=null;window.clearTimeout(timer);window.removeEventListener("message",listener);};
 },[url,video.id,video.duration,mapping.tmdb_id,mapping.season,mapping.episode,profileId,canReport]);
 if(failure||!url)return <div role="alert" className="flex h-full flex-col items-center justify-center gap-2 bg-black p-6 text-center text-white"><h2 className="text-xl font-bold">Unable to play</h2><p className="text-sm text-white/70">This title is currently unavailable from the default player. Please try again later.</p></div>;
 return <div className="relative w-full h-full bg-black"><iframe ref={frame} src={url} title={video.title+" · frameXTV"} className="w-full h-full border-0" sandbox="allow-scripts allow-same-origin allow-presentation" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" referrerPolicy="no-referrer" allowFullScreen onError={()=>failRef.current?.()}/></div>;
}
