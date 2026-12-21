import React,{useMemo,useState,useRef,useEffect} from "react";
import {Link,useSearchParams} from "react-router-dom";
import {useAuth} from "@/lib/AuthContext";
import {useQuery} from "@tanstack/react-query";
import {Music2,Search,Loader2,ArrowLeft,TrendingUp,Play,ExternalLink} from "lucide-react";
import Navbar from "@/components/browse/Navbar";
import Footer from "@/components/browse/Footer";
import MusicCard from "@/components/browse/MusicCard";
import ExclusiveArtistManager from "@/components/browse/ExclusiveArtistManager";
import MusicPlayer from "@/components/browse/MusicPlayer";
import {fetchMusicCatalogue,fetchUK40,validMusicId,musicType} from "@/lib/musicCatalogue";
function Avatar({artist,size="h-28 w-28 sm:h-36 sm:w-36"}){
 const [failed,setFailed]=useState(false);
 const safe=typeof artist?.image==="string"&&/^https:\/\/(?:[a-z0-9-]+\.)*(?:ggpht\.com|googleusercontent\.com)\//i.test(artist.image);
 return <div className={size+" rounded-full overflow-hidden bg-muted border border-border flex items-center justify-center shrink-0"}>{safe&&!failed?<img src={artist.image} alt={artist.title} loading="lazy" onError={()=>setFailed(true)} className="w-full h-full object-cover"/>:<span className="text-3xl font-bold text-muted-foreground">{artist?.title?.slice(0,1)||"♪"}</span>}</div>;
}
export default function Music(){
 const {data,isLoading,isError,refetch}=useQuery({queryKey:["xero-music-static"],queryFn:fetchMusicCatalogue,staleTime:900000,retry:false});
 const [params]=useSearchParams(),artistId=params.get("artist"),chartMode=params.get("chart")==="uk40",lyricMode=params.get("type")==="lyric",videoDirectory=!!artistId||lyricMode;
 const chart=useQuery({queryKey:["xero-music-uk40"],queryFn:fetchUK40,enabled:chartMode,staleTime:900000,retry:false});
 const {user}=useAuth();
 const [query,setQuery]=useState(""),[page,setPage]=useState(0),[playing,setPlaying]=useState(null);
 const player=useRef(null);
 const [manageExclusive,setManageExclusive]=useState(false);
 const [videoType,setVideoType]=useState("music");
 useEffect(()=>{setQuery("");setPage(0);setPlaying(null);setVideoType("music")},[artistId,chartMode,lyricMode]);
 const rows=data?.tracks||[];
 const artists=useMemo(()=>{
  const profiles=new Map((data?.artists||[]).map(a=>[a.id,a])),groups=new Map();
  if(data){const id="UCE_-_lqqTBDk-X7RCUEGgnQ",p=profiles.get(id);groups.set(id,{id,title:p?.title||"ManySongs4You",image:p?.image,count:0,tracks:[]});}
  for(const id of data?.exclusiveIds||[]){const p=profiles.get(id);if(p&&!groups.has(id))groups.set(id,{id,title:p.title,image:p.image,count:0,tracks:[]});}
  for(const t of rows){const id=t.artist_channel||t.channel;if(!id)continue;const a=groups.get(id)||{id,title:profiles.get(id)?.title||t.artist,image:profiles.get(id)?.image,count:0,tracks:[]};a.count++;a.tracks.push(t);groups.set(id,a);}
  return [...groups.values()].sort((a,b)=>a.title.localeCompare(b.title));
 },[data]);
 const active=artists.find(a=>a.id===artistId),q=query.trim().toLowerCase();
 const exclusiveIds=new Set(data?.exclusiveIds||["UCE_-_lqqTBDk-X7RCUEGgnQ"]);
 const admin=user?.role==="admin"&&!user.is_banned;
 const matches=a=>!q||a.title.toLowerCase().includes(q)||a.tracks.some(t=>t.title.toLowerCase().includes(q));
 const exclusive=artists.filter(a=>exclusiveIds.has(a.id)&&matches(a));
 const directory=artists.filter(a=>!exclusiveIds.has(a.id)&&matches(a));
 const filtered=(lyricMode?rows:active?.tracks||[]).filter(t=>(lyricMode?musicType(t)==="lyric":videoType==="all"||musicType(t)===videoType)&&(!q||(t.title+" "+t.artist).toLowerCase().includes(q)));
 const ranked=chart.data?.tracks||[],playable=ranked.filter(t=>t.available&&validMusicId(t.id));
 const queue=chartMode?playable:filtered,idx=playing?queue.findIndex(t=>t.id===playing.id):-1;
 function play(t){setPlaying(t);requestAnimationFrame(()=>player.current?.scrollIntoView({behavior:"smooth",block:"start"}));}
 const paged=videoDirectory?filtered:directory;
 return <div className="min-h-screen bg-background text-foreground pb-16 md:pb-0"><Navbar/><main className="mx-auto max-w-screen-2xl px-5 pt-28 pb-16 md:px-12">
 {(videoDirectory||chartMode)&&<Link to="/music" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary mb-6"><ArrowLeft size={17}/> All artists</Link>}
 <header className="rounded-3xl border border-border bg-gradient-to-br from-card via-card to-primary/10 p-7 md:p-12 mb-8 flex items-center gap-6">
 {active&&<Avatar key={active.id} artist={active} size="h-24 w-24 md:h-36 md:w-36"/>}
 <div><div className="flex items-center gap-2 text-primary font-bold uppercase tracking-widest text-xs"><Music2 size={18}/> XeroMusic</div><h1 className="mt-3 text-3xl md:text-5xl font-black tracking-tight">{chartMode?"UK Top 40 — YouTube Music":lyricMode?"Lyric videos":active?.title||"Artists"}</h1>
 {active&&exclusiveIds.has(active.id)&&<p className="mt-2 text-sm font-bold text-primary">Xero Exclusive Artist</p>}<p className="mt-3 text-muted-foreground">{chartMode?"UK YouTube Music chart · refreshed automatically":lyricMode?filtered.length+" lyric videos":active?active.count+" videos":rows.length.toLocaleString()+" videos · "+artists.length+" artist channels"}</p></div></header>
 {!videoDirectory&&!chartMode&&<div className="mb-7 flex flex-wrap items-center gap-3 justify-between"><Link to="/music?chart=uk40" className="flex items-center gap-3 rounded-xl border border-primary/40 bg-primary/10 px-5 py-4 font-bold"><TrendingUp className="text-primary"/> UK Top 40 <span className="text-xs font-normal text-muted-foreground">YouTube Music</span></Link><Link to="/music?type=lyric" className="flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-5 py-4 font-bold"><Music2 className="text-primary"/> Lyric videos</Link>{user?.role==="admin"&&!user.is_banned&&<Link to="/music/review" className="rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary">Review custom channel tracks</Link>}</div>}
 <div ref={player} className="scroll-mt-24"><MusicPlayer track={playing} onClose={()=>setPlaying(null)} hasNext={idx>=0&&idx<queue.length-1} onNext={()=>play(queue[idx+1])}/></div>
 {chartMode?<>{chart.isLoading?<p>Loading chart…</p>:chart.isError?<div className="py-12 text-center">The chart feed is temporarily unavailable. <button className="underline" onClick={()=>chart.refetch()}>Retry</button></div>:<><div className="mb-5 flex flex-wrap gap-3 items-center justify-between text-sm text-muted-foreground"><span>Last checked: {new Date(chart.data.generated_at).toLocaleString("en-GB")}</span><a href="https://charts.youtube.com/charts/TopSongs/gb/weekly" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-primary">YouTube chart <ExternalLink size={14}/></a></div><div className="divide-y divide-border rounded-xl border border-border bg-card">{ranked.map(t=><button key={t.rank} disabled={!t.available||!validMusicId(t.id)} onClick={()=>play(t)} className="flex w-full items-center gap-4 p-3 text-left hover:bg-muted/40 disabled:opacity-60"><span className="w-8 shrink-0 text-xl font-black text-muted-foreground text-center">{t.rank}</span>{validMusicId(t.id)&&<img loading="lazy" src={"https://i.ytimg.com/vi/"+t.id+"/default.jpg"} alt="" className="w-20 aspect-video rounded object-cover"/>}<div className="min-w-0 flex-1"><p className="font-semibold truncate">{t.title}</p><p className="text-xs text-muted-foreground truncate">{t.artist}</p></div>{t.available?<Play size={18} className="text-primary"/>:<span className="text-xs">Unavailable</span>}</button>)}</div></>}</>:<>
 <label className="relative block mb-7"><Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground"/><input value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}} placeholder={lyricMode?"Search lyric videos":artistId?"Search this artist's videos":"Search artists or songs"} aria-label="Search music" className="w-full rounded-xl border border-border bg-card py-3 pl-11 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary"/></label>
 {isLoading?<div role="status" className="py-20 text-center"><Loader2 className="mx-auto mb-3 animate-spin text-primary"/>Loading music catalogue…</div>:isError?<div className="py-12 text-center">Music catalogue temporarily unavailable. <button className="underline" onClick={()=>refetch()}>Retry</button></div>:<>
 {!videoDirectory&&<section className="mb-10 rounded-2xl border border-primary/30 bg-primary/5 p-5 md:p-7"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-black">Xero Exclusive Artists</h2>{admin&&<button onClick={()=>setManageExclusive(v=>!v)} className="rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary">{manageExclusive?"Close manager":"Manage exclusive artists"}</button>}</div>{admin&&manageExclusive&&<ExclusiveArtistManager artists={artists} onSaved={()=>refetch()}/>}<div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-4 gap-y-8">{exclusive.map(a=><Link key={a.id} to={"/music?artist="+encodeURIComponent(a.id)} className="group flex flex-col items-center text-center"><div className="rounded-full ring-2 ring-primary ring-offset-4 ring-offset-background group-hover:scale-105 transition-transform"><Avatar artist={a}/></div><h3 className="mt-4 font-bold">{a.title}</h3><span className="mt-1 text-xs font-bold text-primary">Xero Exclusive Artist</span><p className="mt-1 text-xs text-muted-foreground">{a.count} videos</p></Link>)}</div>{!exclusive.length&&<p className="text-muted-foreground">No matching exclusive artists.</p>}</section>}
 {!videoDirectory&&<h2 className="text-xl font-bold mb-6">All artists</h2>}
 {artistId&&<nav aria-label="Video category" className="mb-6 flex flex-wrap gap-2">{[["music","Music videos"],["lyric","Lyric videos"],["other","Other videos"],["all","All videos"]].map(([value,label])=><button key={value} onClick={()=>{setVideoType(value);setPage(0)}} className={"rounded-full border px-4 py-2 text-sm "+(videoType===value?"bg-primary text-primary-foreground border-primary":"bg-card border-border")}>{label} ({value==="all"?(active?.tracks||[]).length:(active?.tracks||[]).filter(t=>musicType(t)===value).length})</button>)}</nav>}
 {videoDirectory?<div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">{filtered.slice(page*40,(page+1)*40).map(t=><MusicCard key={t.id} track={t} onPlay={play}/>)}</div>:<div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-4 gap-y-8">{directory.slice(page*40,(page+1)*40).map(a=><Link key={a.id} to={"/music?artist="+encodeURIComponent(a.id)} className="group flex flex-col items-center text-center rounded-xl focus-visible:ring-2 focus-visible:ring-primary"><div className="group-hover:scale-105 transition-transform"><Avatar artist={a}/></div><h2 className="mt-3 font-bold group-hover:text-primary">{a.title}</h2><p className="text-xs text-muted-foreground">{a.count} videos</p></Link>)}</div>}
 {!paged.length&&<p className="py-16 text-center text-muted-foreground">{artistId&&!active?.count?"No approved music videos yet.":"No matching "+(videoDirectory?"videos":"artists")+"."}</p>}
 {paged.length>40&&<nav aria-label="Music pages" className="mt-8 flex justify-center items-center gap-4"><button disabled={page===0} onClick={()=>setPage(p=>p-1)} className="border rounded-lg px-4 py-2 disabled:opacity-40">Previous</button><span>{page+1} / {Math.ceil(paged.length/40)}</span><button disabled={(page+1)*40>=paged.length} onClick={()=>setPage(p=>p+1)} className="border rounded-lg px-4 py-2 disabled:opacity-40">Next</button></nav>}</>}
 </>}
 </main><Footer/></div>;
}
