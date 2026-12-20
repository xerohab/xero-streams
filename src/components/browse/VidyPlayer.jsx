import React,{useEffect,useRef,useState} from "react";
import {getProgress,saveProgress,addWatched} from "@/hooks/useContinueWatching";
import {vidyUrl,vidyEvent} from "@/lib/vidy";

export default function VidyPlayer({mapping,video,profileId}){
 const frame=useRef(null),lastSave=useRef(0),[failure,setFailure]=useState(false),[waiting,setWaiting]=useState(false);
 const [initial]=useState(()=>getProgress(video.id)?.currentTime||0);
 const url=vidyUrl(mapping,initial);
 useEffect(()=>{
  setFailure(false);setWaiting(false);lastSave.current=0;
  let completed=false;
  // A silent cross-origin iframe may simply be waiting for user interaction.
  // Never unmount it based on silence alone.
  const timer=window.setTimeout(()=>setWaiting(true),25000);
  const listener=event=>{
   const data=vidyEvent(event,frame.current?.contentWindow);
   if(!data)return;
   window.clearTimeout(timer);setWaiting(false);
   if(completed)return;
   if(data.event==="ended"&&data.currentTime>=data.duration*.9){completed=true;addWatched(video.id,profileId);return;}
   if(data.event==="pause"||Date.now()-lastSave.current>=10000){lastSave.current=Date.now();saveProgress(video,data.currentTime,data.duration,profileId);}
  };
  window.addEventListener("message",listener);
  return ()=>{window.clearTimeout(timer);window.removeEventListener("message",listener);};
 },[url,video.id,profileId]);
 if(failure||!url)return <div role="alert" className="flex h-full flex-col items-center justify-center gap-2 bg-black p-6 text-center text-white"><h2 className="text-xl font-bold">Unable to play</h2><p className="text-sm text-white/70">Location 3 is currently unavailable. Please try again later.</p></div>;
 return <div className="relative w-full h-full bg-black"><iframe ref={frame} src={url} title={video.title+" · Vidy"} className="w-full h-full border-0" sandbox="allow-scripts allow-same-origin allow-presentation" allow="encrypted-media; autoplay *; fullscreen *" referrerPolicy="no-referrer" allowFullScreen onError={()=>setFailure(true)}/>{waiting&&<p role="status" className="pointer-events-none absolute inset-x-0 top-0 bg-black/75 p-2 text-center text-xs text-white">Playback has not started yet. Press play in the player, or try another location if it is unavailable.</p>}</div>;
}
