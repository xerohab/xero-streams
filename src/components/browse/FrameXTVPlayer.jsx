import React,{useEffect,useRef,useState} from "react";
import {getProgress,saveProgress,addWatched} from "@/hooks/useContinueWatching";
import {base44} from "@/api/base44Client";
import {frameXUrl,frameXEvent,frameXIdentityMismatch,frameXObservation,frameXPlaybackFailure} from "@/lib/frameXTV";
import {frameXSandbox} from "@/lib/playbackServers";

export default function FrameXTVPlayer({mapping,video,profileId,canReport=false,unsandboxedTest=false,compatibilityTest=false,provider="auto"}){
 const frame=useRef(null),lastSave=useRef(0),[failure,setFailure]=useState(false),[notice,setNotice]=useState("");
 const failRef=useRef(null);
 const [initial]=useState(()=>getProgress(video.id)?.currentTime||0);
 const url=frameXUrl(mapping,initial,provider);
 useEffect(()=>{
  setFailure(false);setNotice("");lastSave.current=0;
  let failed=false,identitySent=false,durationSent=false;
  const fail=()=>{if(failed)return;failed=true;setFailure(true);window.clearTimeout(timer);};
  // Silence is not a confirmed playback failure; the visitor may not have pressed play.
  const timer=window.setTimeout(()=>setNotice("Waiting for playback. Press play or choose another server manually."),25000);
  const warn=()=>{window.clearTimeout(timer);setNotice("Server 2 reported a playback issue. You can retry it or select another server.");};
  failRef.current=warn;
  if(!url)fail();
  const report=reported=>{if(canReport&&reported)base44.functions.invoke("playbackReport",{action:"iframe_observation",video_id:video.id,reported}).catch(()=>{});};
  const listener=event=>{
   if(failed)return;
   const player=frame.current?.contentWindow;
   // Provider errors can describe a failed internal source, rather than a terminal failure.
   // Keep the frame mounted to let its player handle the error or recover.
   if(frameXPlaybackFailure(event,player)){warn();return;}
   const observation=frameXObservation(event,player);
   if(frameXIdentityMismatch(event,player,mapping)){
    // A ready signal can precede source selection; do not treat it as confirmed playback or report it as a wrong title.
    if(event.data?.event==="frameXTV:ready"){return;}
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
   window.clearTimeout(timer);setNotice("");
   if(data.event==="frameXTV:ready")return;
   if(data.event==="frameXTV:ended"&&data.currentTime>=data.duration*.9){addWatched(video.id,profileId);return;}
   if(data.event==="frameXTV:pause"||Date.now()-lastSave.current>=10000){lastSave.current=Date.now();saveProgress(video,data.currentTime,data.duration,profileId);}
  };
  window.addEventListener("message",listener);
  return ()=>{failed=true;failRef.current=null;window.clearTimeout(timer);window.removeEventListener("message",listener);};
 },[url,video.id,video.duration,mapping.tmdb_id,mapping.season,mapping.episode,profileId,canReport]);
 if(failure||!url)return <div role="alert" className="flex h-full flex-col items-center justify-center gap-2 bg-black p-6 text-center text-white"><h2 className="text-xl font-bold">Unable to play</h2><p className="text-sm text-white/70">Server 2 returned a mismatched or invalid title. Please retry it or choose another server.</p></div>;
 return <div className="relative w-full h-full bg-black"><iframe ref={frame} src={url} title={video.title+" · Server 2"} className="w-full h-full border-0" sandbox={frameXSandbox(unsandboxedTest,compatibilityTest)} allow="autoplay *; fullscreen *; picture-in-picture; encrypted-media" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen onError={()=>failRef.current?.()}/>{notice&&<p role="status" className="pointer-events-none absolute inset-x-0 top-0 bg-black/75 p-2 text-center text-xs text-white">{notice}</p>}</div>;
}
