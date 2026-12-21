import React,{useState,useRef,useEffect} from "react";
import {ChevronLeft,ChevronRight,X,ExternalLink} from "lucide-react";
import {archiveUrl,localRead,localWrite} from "@/lib/xeroBooks";
export default function AudioBookPlayer({book,onClose,progress,onProgress,onMinutes}){
  const chapters=book.chapters.filter(c=>archiveUrl(c.url)),key="audio:"+book.id;
  const saved=progress?.chapter!=null?progress:localRead(key,{chapter:0,time:0});
  const [index,setIndex]=useState(Math.max(0,Math.min(chapters.length-1,Number(saved.chapter)||0)));
  const player=useRef(null),resume=useRef(Number(saved.time)||0),last=useRef(0);
  const [speed,setSpeed]=useState(1),[sleep,setSleep]=useState(0);
  useEffect(()=>{if(player.current)player.current.playbackRate=speed},[speed,index]);
  useEffect(()=>{if(!sleep)return;const t=setTimeout(()=>{player.current?.pause();setSleep(0)},sleep*60000);return()=>clearTimeout(t)},[sleep]);
  useEffect(()=>{const t=setInterval(()=>{if(player.current&&!player.current.paused)onMinutes?.(60)},60000);return()=>clearInterval(t)},[onMinutes]);
  const select=i=>{resume.current=0;setIndex(i);localWrite(key,{chapter:i,time:0});onProgress?.({chapter:i,time:0,completed:false});};
  return <section className="my-6 rounded-xl border border-border bg-card p-5 space-y-4">
    <div className="flex justify-between gap-2"><div><h2 className="text-lg font-bold">{book.title}</h2><p className="text-sm text-muted-foreground">{book.author}</p></div><button onClick={onClose} aria-label="Close audiobook player"><X/></button></div>
    <label className="block text-sm">Chapter<select className="mt-1 w-full bg-background border border-border rounded p-2" value={index} onChange={e=>select(+e.target.value)}>{chapters.map((c,i)=><option key={i} value={i}>{c.title}</option>)}</select></label>
    <audio key={index} ref={player} src={archiveUrl(chapters[index]?.url)} controls preload="metadata" className="w-full" onLoadedMetadata={()=>{if(player.current&&resume.current<player.current.duration)player.current.currentTime=resume.current;resume.current=0}} onTimeUpdate={()=>{const time=player.current?.currentTime||0;if(Date.now()-last.current>4000){last.current=Date.now();localWrite(key,{chapter:index,time});onProgress?.({chapter:index,time})}}} onPause={()=>{if(player.current)localWrite(key,{chapter:index,time:player.current.currentTime});if(player.current)onProgress?.({chapter:index,time:player.current.currentTime})}} onEnded={()=>{if(index+1<chapters.length)select(index+1);else onProgress?.({chapter:index,time:0,completed:true})}}/>
    <div className="flex flex-wrap gap-4 text-sm"><label>Speed <select className="bg-background border border-border rounded p-1" value={speed} onChange={e=>setSpeed(+e.target.value)}>{[0.75,1,1.25,1.5,1.75,2].map(n=><option key={n}>{n}</option>)}</select></label><label>Sleep timer <select className="bg-background border border-border rounded p-1" value={sleep} onChange={e=>setSleep(+e.target.value)}>{[0,15,30,45,60,90].map(n=><option key={n} value={n}>{n?n+" minutes":"Off"}</option>)}</select></label></div><div className="flex justify-between"><button disabled={!index} onClick={()=>select(index-1)} className="flex items-center disabled:opacity-40"><ChevronLeft/>Previous</button><button disabled={index+1>=chapters.length} onClick={()=>select(index+1)} className="flex items-center disabled:opacity-40">Next<ChevronRight/></button></div>
    <a href={book.source?.startsWith("https://librivox.org/")?book.source:"https://librivox.org/"} target="_blank" rel="noopener noreferrer" className="text-xs text-primary flex items-center gap-1">LibriVox source <ExternalLink className="h-3 w-3"/></a>
  </section>;
}
