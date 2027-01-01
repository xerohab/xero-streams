import React, {useEffect,useRef,useState} from "react";
import { Tv, X, Loader2 } from "lucide-react";
import Hls from "hls.js";
import {base44} from "@/api/base44Client";
import { liveCountry, validLiveChannel } from "@/lib/liveChannels";

export default function LiveChannelPlayer({channel, feeds=[], onSelectFeed, onClose}) {
  const links = validLiveChannel(channel);
  const videoRef=useRef(null),hlsRef=useRef(null),shakaRef=useRef(null),objectUrlRef=useRef(null);
  const [iptvStatus,setIptvStatus]=useState("Preparing stream…");
  const [iptvError,setIptvError]=useState("");
  useEffect(()=>{
    if(channel?.provider!=="iptv")return;
    let cancelled=false;
    const video=videoRef.current;
    const load=async()=>{
      setIptvError("");setIptvStatus("Connecting to channel…");
      try{
        if(!window.shaka){await new Promise((resolve,reject)=>{const script=document.createElement("script");script.src="https://cdnjs.cloudflare.com/ajax/libs/shaka-player/4.11.2/shaka-player.compiled.js";script.onload=resolve;script.onerror=()=>reject(new Error("DASH playback library failed to load."));document.head.appendChild(script);});}
        if(!window.shaka){await new Promise((resolve,reject)=>{const script=document.createElement("script");script.src="https://cdnjs.cloudflare.com/ajax/libs/shaka-player/4.11.2/shaka-player.compiled.js";script.onload=resolve;script.onerror=()=>reject(new Error("DASH playback library failed to load."));document.head.appendChild(script);});}
        const ticket=await base44.functions.invoke("iptvPlaybackTicket",{source_id:channel.iptv_source_id});
        const source=ticket?.data?.url;
        if(!source)throw new Error(ticket?.data?.error||"Could not prepare this channel.");
        const url=source.startsWith("/")?new URL(source,window.location.origin).href:source;
        const isDash=url.toLowerCase().includes(".mpd");
        if(isDash){
          const shaka=window.shaka;
          if(!shaka)throw new Error("DASH playback library is unavailable.");
          shaka.polyfill.installAll();
          const player=new shaka.Player(video);shakaRef.current=player;
          player.addEventListener("error",event=>{if(!cancelled)setIptvError(event.detail?.message||"Stream playback failed.");});
          await player.load(url);
        }else if(Hls.isSupported()){
          const hls=new Hls({enableWorker:true,lowLatencyMode:true});hlsRef.current=hls;
          hls.on(Hls.Events.ERROR,(_,data)=>{if(data.fatal&&!cancelled)setIptvError(data.details||"Stream playback failed.");});
          hls.loadSource(url);hls.attachMedia(video);
        }else if(video.canPlayType("application/vnd.apple.mpegurl")){video.src=url;}
        else throw new Error("This browser cannot play this stream format.");
        if(!cancelled)setIptvStatus("Stream ready · Press play if it did not start automatically.");
        video.play().catch(()=>{});
      }catch(error){if(!cancelled){setIptvStatus("");setIptvError(error?.message||"Unable to play this channel.");}}
    };
    load();
    return ()=>{cancelled=true;try{hlsRef.current?.destroy();}catch{}hlsRef.current=null;try{shakaRef.current?.destroy();}catch{}shakaRef.current=null;if(video){video.pause();video.removeAttribute("src");video.load();}};
  },[channel?.id,channel?.iptv_source_id,channel?.provider]);
  if (!links) return <div className="rounded-xl border border-border p-8 text-center text-muted-foreground"><Tv className="mx-auto mb-3 h-10 w-10 text-primary"/><p className="font-semibold text-foreground">Select a channel to watch</p><p className="mt-1 text-sm">The player will open here.</p></div>;
  return <section aria-label="Live channel player" className="overflow-hidden rounded-xl border border-border bg-card">
    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0"><h2 className="truncate text-lg font-bold">{channel.title}</h2><p className="text-sm text-muted-foreground">{channel.provider==="iptv"?"IPTV · ":""}{liveCountry(channel.country)} · {channel.category}</p></div>
      <button type="button" aria-label="Close player" onClick={onClose} className="rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"><X className="h-5 w-5"/></button>
    </div>
    {feeds.length>1&&onSelectFeed&&<div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5"><label htmlFor="live-feed" className="text-sm font-semibold">Available feeds</label><select id="live-feed" aria-label="Select channel feed" value={channel.id} onChange={e=>{const next=feeds.find(c=>c.id===e.target.value);if(next)onSelectFeed(next);}} className="max-w-[65%] rounded-lg border border-border bg-background px-3 py-2 text-sm">{feeds.map((feed,i)=><option value={feed.id} key={feed.id}>Feed {i+1}</option>)}</select></div>}
    <div className="relative aspect-video bg-black">
      {links.provider==="iptv"?<><video ref={videoRef} className="h-full w-full" controls playsInline autoPlay muted poster={channel.logo_url||undefined}/>{(iptvStatus||iptvError)&&<div className="absolute inset-x-0 bottom-0 bg-black/80 px-4 py-2 text-sm text-white">{iptvError?<span className="text-red-300">{iptvError}</span>:<span className="flex items-center gap-2"><Loader2 size={15} className="animate-spin"/>{iptvStatus}</span>}</div>}</>:<iframe key={links.embed_url} src={links.embed_url} title={channel.title+" live channel"} className="h-full w-full border-0" allow={links.provider==="watchnonstop"?"autoplay; encrypted-media; fullscreen; picture-in-picture":"autoplay; fullscreen; picture-in-picture"} allowFullScreen sandbox="allow-scripts allow-same-origin allow-presentation" referrerPolicy="strict-origin-when-cross-origin"/>}
    </div>
  </section>;
}
