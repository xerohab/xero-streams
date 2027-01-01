import React, {useEffect, useMemo, useRef, useState} from "react";
import {useInfiniteQuery, useQuery} from "@tanstack/react-query";
import {ExternalLink, Globe2, Loader2, Play, Radio, Search, Tv} from "lucide-react";
import {base44} from "@/api/base44Client";
import Navbar from "@/components/browse/Navbar";
import Footer from "@/components/browse/Footer";
import LiveChannelPlayer from "@/components/browse/LiveChannelPlayer";
import {FRAME_LIVE_DIRECTORY, LIVE_CATEGORIES, escapeLiveSearch, liveCountry, validLiveChannel} from "@/lib/liveChannels";

export default function LiveTV() {
  const [search, setSearch] = useState(""), [term, setTerm] = useState("");
  const [category, setCategory] = useState(""), [country, setCountry] = useState("");
  const [selected, setSelected] = useState(null);
  const playerRef=useRef(null);
  useEffect(()=>{const t=setTimeout(()=>setTerm(search.trim().slice(0,100)),300);return()=>clearTimeout(t);},[search]);
  useEffect(()=>{const previous=document.title;document.title="Live TV | Xero Streams";return()=>{document.title=previous;};},[]);
  const filter=useMemo(()=>({is_active:true,...(category?{category}:{}),...(country?{country}:{}),...(term?{title:{$regex:escapeLiveSearch(term),$options:"i"}}:{})}),[category,country,term]);
  const channels=useInfiniteQuery({queryKey:["live-channels",filter],initialPageParam:undefined,queryFn:({pageParam})=>base44.entities.LiveChannel.filter(filter,{sort:"title",limit:48,cursor:pageParam}),getNextPageParam:p=>p.has_more?p.next_cursor:undefined,staleTime:60000});
  const countries=useQuery({queryKey:["live-channel-countries"],queryFn:()=>base44.entities.LiveChannel.list({distinct:"country"}),staleTime:300000});
  const codes=[...new Set(["INTL","GB",...(countries.data?.items||[]).filter(v=>typeof v==="string")])].sort((a,b)=>liveCountry(a).localeCompare(liveCountry(b)));
  const items=channels.data?.pages.flatMap(p=>p.items||[]).filter(c=>validLiveChannel(c))||[];
  const choose=(channel)=>{setSelected(channel);requestAnimationFrame(()=>playerRef.current?.scrollIntoView({behavior:"smooth",block:"start"}));};
  return <div className="flex min-h-screen flex-col bg-background pb-16 md:pb-0"><Navbar/>
    <main className="xero-container flex-1 pt-24 md:pt-28">
      <header className="xero-page-header flex flex-wrap items-end justify-between gap-4"><div><div className="mb-3 flex items-center gap-2 text-sm font-bold text-primary"><Radio size={18}/> Xero Live</div><h1 className="text-4xl font-black tracking-tight md:text-5xl">Live TV</h1><p className="mt-2 text-muted-foreground">Watch live news, sport, entertainment and round-the-clock channels.</p></div><a className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:border-primary" href={FRAME_LIVE_DIRECTORY} target="_blank" rel="noopener noreferrer"><Globe2 size={16}/> Full channel &amp; events directory <ExternalLink size={14}/></a></header>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div ref={playerRef} className="scroll-mt-24"><LiveChannelPlayer channel={selected} onClose={()=>setSelected(null)}/></div>
        <section aria-label="Channel guide" className="min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-2"><h2 className="text-xl font-bold">Channel guide</h2><span className="text-sm text-muted-foreground">{items.length}{channels.hasNextPage?"+":""} channels</span></div>
          <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"/><input className="h-10 w-full rounded-lg border border-border bg-card pl-10 pr-3 text-sm focus:border-primary focus:outline-none" type="search" aria-label="Search live channels" placeholder="Search channels" value={search} onChange={e=>setSearch(e.target.value)}/></div>
          <div className="grid grid-cols-2 gap-2"><select aria-label="Country" value={country} onChange={e=>setCountry(e.target.value)} className="xero-filter-select w-full"><option value="">All countries</option>{codes.map(c=><option key={c} value={c}>{liveCountry(c)}</option>)}</select><select aria-label="Category" value={category} onChange={e=>setCategory(e.target.value)} className="xero-filter-select w-full"><option value="">All categories</option>{LIVE_CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></div>
          {channels.isPending?<div role="status" className="flex justify-center p-8"><Loader2 className="animate-spin text-primary"/></div>:channels.isError?<div role="alert" className="rounded-lg border border-border p-5 text-sm text-muted-foreground">Could not load channels. <button onClick={()=>channels.refetch()} className="font-bold text-primary">Retry</button></div>:items.length===0?<div className="rounded-lg border border-border p-8 text-center text-muted-foreground">No matching channels. <button onClick={()=>{setSearch("");setCategory("");setCountry("");}} className="block mx-auto mt-2 text-sm font-bold text-primary">Clear filters</button></div>:<div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">{items.map(channel=><button type="button" aria-pressed={selected?.id===channel.id} onClick={()=>choose(channel)} key={channel.id} className={"flex items-center gap-3 rounded-lg border p-3 text-left transition hover:border-primary "+(selected?.id===channel.id?"border-primary bg-primary/10":"border-border bg-card")}><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"><Tv size={21}/></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{channel.title}</span><span className="mt-1 block truncate text-xs text-muted-foreground">{liveCountry(channel.country)} · {channel.category}</span></span><Play size={16} className="shrink-0 text-primary"/></button>)}</div>}
          {channels.hasNextPage&&<button type="button" disabled={channels.isFetchingNextPage} onClick={()=>channels.fetchNextPage()} className="w-full rounded-lg border border-border px-4 py-3 text-sm font-bold hover:border-primary">{channels.isFetchingNextPage?"Loading…":"Load more channels"}</button>}
        </section>
      </div>
    </main><Footer/></div>;
}
