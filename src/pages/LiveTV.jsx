import React, {useEffect, useMemo, useRef, useState} from "react";
import {useInfiniteQuery, useQuery} from "@tanstack/react-query";
import {ArrowDownAZ, Clapperboard, Film, Globe2, Grid2X2, List, Loader2, Newspaper, Play, Radio, Search, Trophy, Tv, X, Baby, CalendarDays, Bell, Compass} from "lucide-react";
import {base44} from "@/api/base44Client";
import Navbar from "@/components/browse/Navbar";
import Footer from "@/components/browse/Footer";
import LiveChannelPlayer from "@/components/browse/LiveChannelPlayer";
import LiveSportsHub from "@/components/browse/LiveSportsHub";
import {visitorCountry} from "@/lib/liveSports";
import {LIVE_CATEGORIES, escapeLiveSearch, liveCountry, validLiveChannel, liveDisplayKey, groupLiveChannels} from "@/lib/liveChannels";

const CATEGORY_ICONS={Entertainment:Tv,News:Newspaper,Sports:Trophy,Movies:Film,Documentary:Clapperboard,Kids:Baby,Other:Radio};
const categoryStyle={Entertainment:"bg-primary/10 text-primary",News:"bg-sky-500/10 text-sky-400",Sports:"bg-emerald-500/10 text-emerald-400",Movies:"bg-violet-500/10 text-violet-400",Documentary:"bg-amber-500/10 text-amber-400",Kids:"bg-pink-500/10 text-pink-400",Other:"bg-secondary text-muted-foreground"};

function ChannelButton({group,selected,onChoose,list}){
  const {channel,feeds}=group;
  const Icon=CATEGORY_ICONS[channel.category]||Tv;
  return <button type="button" aria-pressed={selected} onClick={()=>onChoose(group)}
    className={"group relative flex min-w-0 items-center gap-3 rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary "+(selected?"border-primary bg-primary/10":"border-border/70 bg-card hover:border-primary/60 hover:bg-secondary/60")+(list?" min-h-16":" min-h-[78px]")}>
    <span className={"flex h-11 w-11 shrink-0 items-center justify-center rounded-lg "+(categoryStyle[channel.category]||categoryStyle.Other)}><Icon className="h-5 w-5"/></span>
    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-foreground" title={channel.title}>{channel.title}</span><span className="mt-1 block truncate text-xs text-muted-foreground">{liveCountry(channel.country)} <span className="px-0.5">·</span> {channel.category}{feeds.length>1&&<span className="text-primary/90"> · {feeds.length} feeds</span>}</span></span>
    <span className={"flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition "+(selected?"bg-primary text-primary-foreground":"bg-secondary text-muted-foreground group-hover:bg-primary group-hover:text-primary-foreground")}><Play size={14} fill="currentColor"/></span>
  </button>
}

export default function LiveTV() {
  const [search, setSearch] = useState(""), [term, setTerm] = useState("");
  const [category, setCategory] = useState(""), [countryChoice, setCountryChoice] = useState("__local");
  const [selectedEvent,setSelectedEvent]=useState(null);
  const [liveTab,setLiveTab]=useState("discover");
  const [notificationsEnabled,setNotificationsEnabled]=useState(()=>typeof window!=="undefined"&&localStorage.getItem("xero_live_event_alerts")==="1");
  const geo=useQuery({queryKey:["live-visitor-country"],queryFn:()=>visitorCountry(),staleTime:3600000,retry:false});
  const country=countryChoice==="__local"?(geo.data||""):countryChoice;
  const geoPending=countryChoice==="__local"&&geo.isPending;
  const [selected, setSelected] = useState(null), [view,setView]=useState("grid"), [descending,setDescending]=useState(false);
  const playerRef=useRef(null);
  useEffect(()=>{const t=setTimeout(()=>setTerm(search.trim().slice(0,100)),250);return()=>clearTimeout(t);},[search]);
  useEffect(()=>{const previous=document.title;document.title="Live TV | Xero Streams";return()=>{document.title=previous;};},[]);
  const filter=useMemo(()=>({is_active:true,...(category?{category}:{}),...(country?{country:{$in:[country,"INTL"]}}:{}),...(term?{title:{$regex:escapeLiveSearch(term),$options:"i"}}:{})}),[category,country,term]);
  const channels=useInfiniteQuery({queryKey:["live-channels",filter,descending],enabled:!geoPending,initialPageParam:undefined,queryFn:({pageParam})=>base44.entities.LiveChannel.filter(filter,{sort:descending?"-title":"title",limit:48,cursor:pageParam}),getNextPageParam:p=>p.has_more?p.next_cursor:undefined,staleTime:60000});
  const count=useQuery({queryKey:["live-channels","count",filter],enabled:!geoPending,queryFn:()=>base44.entities.LiveChannel.count(filter),staleTime:60000});
  const countries=useQuery({queryKey:["live-channel-countries"],queryFn:()=>base44.entities.LiveChannel.list({distinct:"country",limit:500}),staleTime:300000});
  const codes=[...new Set(["INTL","GB",...(geo.data?[geo.data]:[]),...(countries.data?.items||[]).filter(v=>typeof v==="string")])].sort((a,b)=>liveCountry(a).localeCompare(liveCountry(b)));
  const items=useMemo(()=>{const seen=new Set();return (channels.data?.pages||[]).flatMap(p=>p.items||[]).filter(c=>{if(seen.has(c.id)||!validLiveChannel(c))return false;seen.add(c.id);return true;});},[channels.data]);
  const groups=useMemo(()=>groupLiveChannels(items),[items]);
  const selectedKey=selected?liveDisplayKey(selected):null;
  const related=useQuery({queryKey:["live-channel-feeds",selectedKey],enabled:!!selected,queryFn:()=>base44.entities.LiveChannel.filter({is_active:true,country:selected.country,category:selected.category,title:{$regex:"^"+escapeLiveSearch(selected.title.trim())+"$",$options:"i"}},{sort:"id",limit:100}),staleTime:60000});
  const feeds=useMemo(()=>{if(!selected)return [];const byId=new Map();const group=groups.find(g=>g.key===selectedKey);[...(group?.feeds||[]),selected,...(related.data?.items||[])].forEach(c=>{if(validLiveChannel(c)&&liveDisplayKey(c)===selectedKey)byId.set(c.id,c);});return [...byId.values()];},[selected,selectedKey,groups,related.data]);
  const choose=(group)=>{setSelectedEvent(null);setSelected(prev=>prev&&liveDisplayKey(prev)===group.key?prev:group.channel);requestAnimationFrame(()=>playerRef.current?.scrollIntoView({behavior:"smooth",block:"start"}));};
  const reset=()=>{setSearch("");setTerm("");setCategory("");setCountryChoice("__local");setSelectedEvent(null);};
  const findSky=()=>{setSelectedEvent(null);setCategory("Sports");setCountryChoice("");setSearch("Sky Sports");setTerm("Sky Sports");};
  const filtered=!!(search||category||countryChoice!=="__local");
  const total=typeof count.data==="number"?count.data:null;
  return <div className="flex min-h-screen flex-col bg-background pb-16 md:pb-0"><Navbar/>
    <main className="xero-container flex-1 pt-24 pb-10 md:pt-28">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary md:h-14 md:w-14"><Tv className="h-7 w-7"/></div><div><h1 className="text-3xl font-black tracking-tight md:text-4xl">Live TV</h1><p className="mt-1 text-sm text-muted-foreground">Explore local channels, international sports and upcoming events.</p></div></div>
        {total!==null&&<div className="flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm text-muted-foreground"><Radio size={15} className="text-primary"/><span className="font-bold text-foreground tabular-nums">{total.toLocaleString()}</span> {total===1?"channel feed":"channel feeds"}{filtered?" found":""}</div>}
      </header>
      <section aria-label="Channel filters" className="mb-5 rounded-xl border border-border/70 bg-card p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row">
          <div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"/><input className="h-10 w-full rounded-lg border border-border bg-background pl-10 pr-10 text-sm focus:border-primary focus:outline-none" type="search" aria-label="Search live channels" placeholder="Search any channel..." value={search} onChange={e=>setSearch(e.target.value)}/>{search&&<button aria-label="Clear search" onClick={()=>{setSearch("");setTerm("");}} className="absolute right-2 top-1.5 rounded p-1.5 text-muted-foreground hover:text-foreground"><X size={16}/></button>}</div>
          <div className="flex min-w-0 gap-2"><div className="relative min-w-0 flex-1 lg:w-56"><Globe2 size={16} className="pointer-events-none absolute left-3 top-3 text-muted-foreground"/><select aria-label="Country" value={countryChoice} onChange={e=>setCountryChoice(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm focus:border-primary focus:outline-none"><option value="__local">{geo.isPending?"Detecting local country…":geo.data?"Local · "+liveCountry(geo.data):"Local · All countries"}</option><option value="">All countries</option>{codes.map(c=><option key={c} value={c}>{liveCountry(c)}</option>)}</select></div>
          <button type="button" aria-label={descending?"Sort A to Z":"Sort Z to A"} aria-pressed={descending} onClick={()=>setDescending(v=>!v)} className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold hover:border-primary"><ArrowDownAZ size={16}/>{descending?"Z–A":"A–Z"}</button></div>
        </div>
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Categories">{["",...LIVE_CATEGORIES].map(c=>{const Icon=CATEGORY_ICONS[c]||Grid2X2;return <button type="button" key={c||"all"} aria-pressed={category===c} onClick={()=>{setCategory(c);if(c&&c!=="Sports")setSelectedEvent(null);}} className={"flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition "+(category===c?"bg-primary text-primary-foreground":"bg-secondary/70 text-muted-foreground hover:text-foreground")}><Icon size={15}/>{c||"All channels"}</button>})}</div>
      </section>
      <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-border pb-3" aria-label="Live TV sections">
        <button type="button" onClick={()=>setLiveTab("discover")} aria-pressed={liveTab==="discover"} className={"inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold "+(liveTab==="discover"?"bg-primary text-primary-foreground":"bg-card text-muted-foreground hover:text-foreground")}><Compass size={16}/> Discover channels</button>
        <button type="button" onClick={()=>setLiveTab("guide")} aria-pressed={liveTab==="guide"} className={"inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold "+(liveTab==="guide"?"bg-primary text-primary-foreground":"bg-card text-muted-foreground hover:text-foreground")}><CalendarDays size={16}/> TV Guide</button>
        <button type="button" onClick={async()=>{if(!("Notification" in window)){return;}const permission=await Notification.requestPermission();if(permission==="granted"){localStorage.setItem("xero_live_event_alerts","1");setNotificationsEnabled(true);new Notification("XeroStreams alerts enabled",{body:"You'll receive supported live event reminders while this page is open."});}}} className={"ml-auto inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold "+(notificationsEnabled?"border-emerald-500/40 text-emerald-400":"border-border text-muted-foreground hover:text-foreground")}><Bell size={14}/>{notificationsEnabled?"Event alerts enabled":"Enable event alerts"}</button>
      </div>
      {liveTab==="discover"&&<>
      {(!category||category==="Sports")&&!term&&<LiveSportsHub country={country} geoPending={geoPending} onChooseChannel={choose} selectedEvent={selectedEvent} onSelectEvent={event=>{setSelected(null);setSelectedEvent(event);}} onCloseEvent={()=>setSelectedEvent(null)} onSkySports={findSky}/>}
      <div className={selected?"grid items-start gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]":"block"}>
        {selected&&<div ref={playerRef} className="scroll-mt-24 lg:sticky lg:top-24"><LiveChannelPlayer channel={selected} feeds={feeds} onSelectFeed={setSelected} onClose={()=>setSelected(null)}/></div>}
        <section aria-label="Channel guide" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div className="flex items-baseline gap-2"><h2 className="text-lg font-bold">Channel guide</h2><span className="text-xs text-muted-foreground">{groups.length.toLocaleString()} {groups.length===1?"channel":"channels"} shown{total!==null&&total>items.length?" · "+items.length.toLocaleString()+" feeds loaded":""}</span></div><div className="flex items-center gap-2">{filtered&&<button onClick={reset} className="text-xs font-semibold text-primary">Clear filters</button>}<div className="flex rounded-lg border border-border bg-card p-0.5" aria-label="Channel layout"><button aria-label="Grid view" aria-pressed={view==="grid"} onClick={()=>setView("grid")} className={"rounded-md p-1.5 "+(view==="grid"?"bg-secondary text-primary":"text-muted-foreground")}><Grid2X2 size={16}/></button><button aria-label="List view" aria-pressed={view==="list"} onClick={()=>setView("list")} className={"rounded-md p-1.5 "+(view==="list"?"bg-secondary text-primary":"text-muted-foreground")}><List size={16}/></button></div></div></div>
          <div className={selected?"lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto lg:pr-1":""}>
          {geoPending||channels.isPending?<div role="status" className="flex min-h-48 items-center justify-center gap-2 rounded-xl border border-border bg-card text-sm text-muted-foreground"><Loader2 className="animate-spin text-primary" size={20}/>Loading channels…</div>:channels.isError?<div role="alert" className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">Could not load channels. <button onClick={()=>channels.refetch()} className="font-bold text-primary">Retry</button></div>:items.length===0?<div className="rounded-xl border border-border bg-card p-10 text-center text-muted-foreground"><Search className="mx-auto mb-3 h-7 w-7"/>No matching channels. <div className="mt-3 flex justify-center gap-4"><button onClick={reset} className="text-sm font-bold text-primary">Reset filters</button>{country&&<button onClick={()=>setCountryChoice("")} className="text-sm font-bold text-primary">Show all countries</button>}</div></div>:<div className={"grid gap-2 "+(view==="list"?"grid-cols-1":selected?"grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2":"grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4")}>{groups.map(group=><ChannelButton key={group.key} group={group} selected={selectedKey===group.key} onChoose={choose} list={view==="list"}/>)}</div>}
          {channels.hasNextPage&&<button type="button" disabled={channels.isFetchingNextPage} onClick={()=>channels.fetchNextPage()} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm font-semibold hover:border-primary">{channels.isFetchingNextPage&&<Loader2 size={16} className="animate-spin"/>}{channels.isFetchingNextPage?"Loading…":"Load more channels"}</button>}
          </div>
        </section>
      </div>
      </>}
      {liveTab==="guide"&&<section className="space-y-4" aria-label="Electronic programme guide">
        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2 text-primary"><CalendarDays size={20}/><span className="text-xs font-bold uppercase tracking-widest">XeroStreams EPG</span></div><h2 className="mt-2 text-2xl font-black">Electronic TV Guide</h2><p className="mt-1 max-w-2xl text-sm text-muted-foreground">Browse your channel lineup and programme schedule in one place. Channel listings are available now; programme times will appear once a licensed XMLTV or EPG feed is connected.</p></div><span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-400">Programme feed not connected</span></div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-border bg-background p-4"><Tv className="mb-2 text-primary" size={19}/><div className="text-xl font-black tabular-nums">{groups.length}</div><div className="text-xs text-muted-foreground">Channels loaded</div></div><div className="rounded-xl border border-border bg-background p-4"><Clock className="mb-2 text-primary" size={19}/><div className="text-xl font-black">Now &amp; Next</div><div className="text-xs text-muted-foreground">Ready for EPG data</div></div><div className="rounded-xl border border-border bg-background p-4"><Bell className="mb-2 text-primary" size={19}/><div className="text-xl font-black">{notificationsEnabled?"Enabled":"Optional"}</div><div className="text-xs text-muted-foreground">Live event alerts</div></div></div></div>
        <div className="overflow-hidden rounded-xl border border-border bg-card"><div className="flex items-center justify-between border-b border-border px-4 py-3"><h3 className="font-bold">Channel schedule</h3><span className="text-xs text-muted-foreground">{liveCountry(country||"INTL")} · Local time</span></div>{groups.length?groups.slice(0,60).map(g=><div key={g.key} className="flex flex-wrap items-center gap-3 border-b border-border/70 px-4 py-3 last:border-0"><div className="flex min-w-0 flex-1 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Tv size={17}/></span><div className="min-w-0"><div className="truncate text-sm font-semibold">{g.channel.title}</div><div className="text-xs text-muted-foreground">{g.channel.category} · {liveCountry(g.channel.country)}</div></div></div><div className="min-w-[180px] flex-1 rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">Programme information will appear when an EPG feed is connected.</div><button type="button" onClick={()=>{setLiveTab("discover");choose(g);}} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:border-primary">Open channel</button></div>):<div className="p-8 text-center text-sm text-muted-foreground">Loading channel lineup or no channels are available for this region.</div>}</div>
        <p className="text-xs text-muted-foreground">No programme names or times are fabricated. To complete the guide, connect a provider-supplied XMLTV URL or documented EPG API through the admin settings.</p>
      </section>}
    </main><Footer/></div>;
}
