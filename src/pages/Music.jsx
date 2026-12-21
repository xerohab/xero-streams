import React, {useMemo,useState,useRef} from "react";
import {Link} from "react-router-dom";
import {useAuth} from "@/lib/AuthContext";
import {useQuery} from "@tanstack/react-query";
import {Music2, Search, Loader2, Headphones} from "lucide-react";
import Navbar from "@/components/browse/Navbar";
import Footer from "@/components/browse/Footer";
import MusicCard from "@/components/browse/MusicCard";
import MusicPlayer from "@/components/browse/MusicPlayer";
import {fetchMusicCatalogue,filterMusic} from "@/lib/musicCatalogue";
export default function Music(){
  const {data,isLoading,isError,refetch}=useQuery({queryKey:["xero-music-static"],queryFn:fetchMusicCatalogue,staleTime:900000,retry:false});
  const rows=data?.tracks||[];
  const {user}=useAuth();
  const [query,setQuery]=useState(""),[artist,setArtist]=useState(""),[page,setPage]=useState(0),[playing,setPlaying]=useState(null);
  const player=useRef(null);
  const artists=useMemo(()=>[...new Set(rows.map(t=>t.artist))].sort(),[rows]);
  const filtered=useMemo(()=>filterMusic(rows,query,artist),[rows,query,artist]);
  const idx=playing?filtered.findIndex(t=>t.id===playing.id):-1;
  function play(t){setPlaying(t);requestAnimationFrame(()=>player.current?.scrollIntoView({behavior:"smooth",block:"start"}));}
  return <div className="min-h-screen bg-background text-foreground pb-16 md:pb-0"><Navbar/><main className="mx-auto max-w-screen-2xl px-5 pt-28 pb-16 md:px-12">
      <header className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-card via-card to-primary/10 p-7 md:p-12 mb-8"><div className="relative z-10"><div className="flex items-center gap-2 text-primary font-bold uppercase tracking-widest text-xs"><Music2 size={18}/> XeroMusic</div><h1 className="mt-4 text-4xl md:text-5xl font-black tracking-tight">Music videos</h1><p className="mt-3 max-w-xl text-muted-foreground">Explore music from official artist channels on YouTube.</p>{data&&<p className="mt-4 text-sm font-semibold">{rows.length.toLocaleString()} videos · {artists.length} channels</p>}</div><Headphones className="absolute -bottom-12 right-5 w-56 h-56 opacity-10 text-primary rotate-12"/></header>
      {user?.role==="admin"&&!user.is_banned&&<div className="mb-5 flex justify-end"><Link to="/music/review" className="rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary">Review custom channel tracks</Link></div>}
      <div ref={player} className="scroll-mt-24"><MusicPlayer track={playing} onClose={()=>setPlaying(null)} hasNext={idx>=0&&idx<filtered.length-1} onNext={()=>play(filtered[idx+1])}/></div>
      <div className="flex flex-col sm:flex-row gap-3 mb-6"><label className="relative flex-1"><span className="sr-only">Search music</span><Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground"/><input value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}} placeholder="Search songs or artists" className="w-full rounded-xl border border-border bg-card py-3 pl-11 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary"/></label><select aria-label="Filter by artist channel" value={artist} onChange={e=>{setArtist(e.target.value);setPage(0)}} className="rounded-xl border border-border bg-card px-4 py-3 text-sm"><option value="">All artist channels</option>{artists.map(a=><option key={a}>{a}</option>)}</select></div>
      {isLoading?<div role="status" className="py-20 text-center"><Loader2 className="mx-auto mb-3 animate-spin text-primary"/>Loading music catalogue…</div>:isError?<div className="py-12 text-center"><p>Music catalogue is temporarily unavailable.</p><button className="mt-3 rounded-lg border px-4 py-2" onClick={()=>refetch()}>Try again</button></div>:<><div className="flex items-center justify-between mb-4"><h2 className="text-xl font-bold">{query||artist?"Search results":"Latest music videos"}</h2><span className="text-sm text-muted-foreground">{filtered.length.toLocaleString()} videos</span></div>{filtered.length?<div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 md:gap-6">{filtered.slice(page*40,(page+1)*40).map(t=><MusicCard key={t.id} track={t} onPlay={play}/>)}</div>:<p className="py-16 text-center text-muted-foreground">{rows.length?"No matching videos.":"Music discovery is underway. Check back soon."}</p>}{filtered.length>40&&<nav aria-label="Music pages" className="mt-8 flex justify-center items-center gap-4"><button disabled={page===0} onClick={()=>setPage(p=>p-1)} className="border rounded-lg px-4 py-2 disabled:opacity-40">Previous</button><span className="text-sm">{page+1} / {Math.ceil(filtered.length/40)}</span><button disabled={(page+1)*40>=filtered.length} onClick={()=>setPage(p=>p+1)} className="border rounded-lg px-4 py-2 disabled:opacity-40">Next</button></nav>}</>}
    </main><Footer/></div>;
}
