import React,{useEffect,useMemo,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {ChevronLeft,ChevronRight,ExternalLink,Bookmark,Loader2,X} from "lucide-react";
import {BOOKS_BASE,localRead,localWrite,sourceBook,splitText} from "@/lib/xeroBooks";
export default function BookReader({book,onClose,onSave,saved,progress,onProgress,onMinutes}){
  const key="reading:"+book.id;
  const [page,setPage]=useState(()=>Math.max(0,Number(localRead(key,0))||0)),[size,setSize]=useState(()=>Number(localRead("font",20))||20),[theme,setTheme]=useState(()=>localRead("theme","dark"));
  const {data,error,isLoading,refetch}=useQuery({queryKey:["xero-book-text",book.id],queryFn:async()=>{const r=await fetch(BOOKS_BASE+"/read.php?id="+book.id,{credentials:"omit",signal:AbortSignal.timeout(40000)});if(!r.ok)throw Error(await r.text());return r.text();},retry:false,staleTime:86400000,gcTime:300000});
  const pages=useMemo(()=>data?splitText(data):[],[data]);
  const current=Math.min(page,Math.max(0,pages.length-1));
  const restored=React.useRef(false);
  useEffect(()=>{if(!restored.current&&Number.isInteger(progress?.page)){restored.current=true;setPage(progress.page)}},[progress?.page]);
  useEffect(()=>{const t=setInterval(()=>{if(document.visibilityState==="visible"&&pages.length)onMinutes?.(60)},60000);return()=>clearInterval(t)},[pages.length,onMinutes]);
  useEffect(()=>{if(pages.length)localWrite(key,current)},[key,current,pages.length]);
  function go(p){const next=Math.min(Math.max(0,p),pages.length-1);setPage(next);restored.current=true;onProgress?.({page:next,completed:next===pages.length-1});document.getElementById("xero-reader-text")?.scrollIntoView({block:"start"});}
  return <section className="rounded-xl border border-border bg-card overflow-hidden my-6">
    <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-border"><div><h2 className="font-bold text-lg">{book.title}</h2><p className="text-sm text-muted-foreground">{book.author}</p></div><div className="flex gap-2"><button onClick={onSave} aria-pressed={saved} className="rounded-md border border-border p-2"><Bookmark className={"h-5 w-5 "+(saved?"fill-primary text-primary":"")}/></button><button onClick={onClose} aria-label="Close reader" className="rounded-md border border-border p-2"><X className="h-5 w-5"/></button></div></div>
    <div className="p-4 flex flex-wrap items-center gap-3 text-sm"><label>Font <select value={size} onChange={e=>{setSize(+e.target.value);localWrite("font",+e.target.value)}} className="bg-background border border-border rounded p-1">{[16,18,20,22,24,28].map(n=><option key={n}>{n}</option>)}</select></label><label>Theme <select value={theme} onChange={e=>{setTheme(e.target.value);localWrite("theme",e.target.value)}} className="bg-background border border-border rounded p-1"><option value="dark">Dark</option><option value="light">Light</option><option value="sepia">Sepia</option></select></label><a href={sourceBook(book.id)} target="_blank" rel="noopener noreferrer" className="ml-auto flex gap-1 items-center text-primary">Source & EPUB formats <ExternalLink className="h-4 w-4"/></a></div>
    {isLoading?<div className="p-16 text-center"><Loader2 className="mx-auto animate-spin text-primary mb-2"/>Checking edition rights and loading text…</div>:error?<div className="p-8 text-center"><p className="mb-3">This edition cannot currently be opened in the built-in reader. You can still check available formats at the source.</p><button onClick={()=>refetch()} className="mr-4 text-primary">Retry</button><a target="_blank" rel="noopener noreferrer" href={sourceBook(book.id)} className="text-primary underline">Open source</a></div>:<>
    <div id="xero-reader-text" className={"scroll-mt-24 px-5 py-8 md:px-12 "+(theme==="light"?"bg-white text-slate-950":theme==="sepia"?"bg-amber-100 text-stone-800":"bg-background text-foreground")}><div className="mx-auto max-w-3xl whitespace-pre-wrap break-words font-serif leading-relaxed" style={{fontSize:size}}>{pages[current]}</div></div>
    <div className="flex flex-wrap items-center justify-between gap-2 p-4"><button disabled={current===0} onClick={()=>go(current-1)} className="flex gap-1 items-center disabled:opacity-40"><ChevronLeft/>Previous</button><span className="text-sm text-muted-foreground">Page {current+1} of {pages.length}</span><button disabled={current+1>=pages.length} onClick={()=>go(current+1)} className="flex gap-1 items-center disabled:opacity-40">Next<ChevronRight/></button></div>
    <input aria-label="Reading position" type="range" min="0" max={Math.max(0,pages.length-1)} value={current} onChange={e=>go(+e.target.value)} className="block w-11/12 mx-auto mb-4 accent-primary"/>
    </>}
    <p className="px-4 pb-4 text-xs text-muted-foreground">Free source edition from Project Gutenberg. Check the copyright rules in your country. <a href="https://www.gutenberg.org/policy/license.html" target="_blank" rel="noopener noreferrer" className="underline">Source licence</a>. Reading position is saved on this device.</p>
  </section>;
}
