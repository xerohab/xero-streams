import React,{useState} from "react";
import {nontongoUrl} from "@/lib/nontongo";

export default function NontongoPlayer({mapping,video}){
 const url=nontongoUrl(mapping),[failed,setFailed]=useState(false);
 if(!url||failed)return <div role="alert" className="flex h-full flex-col items-center justify-center gap-2 bg-black p-6 text-center text-white"><h2 className="text-xl font-bold">Server 4 unavailable</h2><p className="text-sm text-white/70">Select another playback server.</p></div>;
 return <iframe src={url} title={video.title+" · Server 4"} className="w-full h-full border-0" sandbox="allow-scripts allow-same-origin" allow="encrypted-media; autoplay *; fullscreen *" referrerPolicy="no-referrer" allowFullScreen onError={()=>setFailed(true)}/>;
}
