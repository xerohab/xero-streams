import React,{useEffect,useMemo,useState} from "react";
import {Link,Navigate} from "react-router-dom";
import {ArrowLeft,Check,ExternalLink,Loader2,Search} from "lucide-react";
import Navbar from "@/components/browse/Navbar";
import Footer from "@/components/browse/Footer";
import {useAuth} from "@/lib/AuthContext";
import {base44} from "@/api/base44Client";
import MusicReviewRow from "@/components/browse/MusicReviewRow";
export default function MusicReview(){
 const {user}=useAuth();
 const [data,setData]=useState(null),[selected,setSelected]=useState(new Set()),[query,setQuery]=useState(""),[page,setPage]=useState(0),[saving,setSaving]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
 const admin=user?.role==="admin"&&!user?.is_banned;
 function apply(d){setData(d);setSelected(new Set(d.selected||[]));}
 async function load(){setError("");try{const [r,feed]=await Promise.all([base44.functions.invoke("musicReview",{action:"list"}),fetch("https://vids2.hab-lounge.com/xero-music-custom/review-v1.json",{credentials:"omit",cache:"no-cache",signal:AbortSignal.timeout(12000)})]);if(!feed.ok)throw Error("Feed unavailable");const d=await feed.json();if(!Array.isArray(d.tracks)||!Array.isArray(r.data.selected))throw Error("Invalid review data");apply({...d,selected:r.data.selected})}catch{setError("Could not load the review queue. Please try again.");}}
 useEffect(()=>{if(admin)load();},[admin]);
 const filtered=useMemo(()=>(data?.tracks||[]).filter(t=>t.title.toLowerCase().includes(query.toLowerCase().trim())),[data,query]);
 const prior=new Set(data?.selected||[]),add=[...selected].filter(id=>!prior.has(id)),remove=[...prior].filter(id=>!selected.has(id));
 function toggle(id){setMessage("");setSelected(prev=>{const next=new Set(prev);if(next.has(id))next.delete(id);else next.add(id);return next;});}
 async function save(){setSaving(true);setError("");setMessage("");try{if(add.length>500||remove.length>500)throw Error("Limit");const r=await base44.functions.invoke("musicReview",{action:"save",add,remove});apply({...data,selected:r.data.selected});setMessage("Selection saved. Approved tracks will appear after the next successful music scan.");}catch{setError("Could not save your selection. Try again, using at most 500 changes at once.");}finally{setSaving(false);}}
 if(!admin)return <Navigate to="/music" replace/>;
 return <div className="min-h-screen bg-background text-foreground pb-16"><Navbar/><main className="max-w-6xl mx-auto px-5 pt-28 pb-12 md:px-12">
 <Link to="/music" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"><ArrowLeft size={16}/> Music</Link>
 <h1 className="mt-5 text-3xl font-black">Review ManySongs4You tracks</h1>
 <p className="mt-2 text-muted-foreground">Only checked tracks will be published. New uploads remain unselected until you approve them.</p>
 {data?.channel&&<a href={"https://www.youtube.com/channel/"+data.channel.id} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 text-sm text-primary">{data.channel.title} <ExternalLink size={14}/></a>}
 {error&&<p role="alert" className="my-4 text-destructive">{error} <button type="button" className="underline" onClick={load}>Reload</button></p>}
 {message&&<p role="status" className="my-4 text-primary"><Check size={16} className="inline mr-2"/>{message}</p>}
 {!data&&!error?<div className="py-16 text-center" role="status"><Loader2 className="mx-auto animate-spin text-primary"/>Loading review queue…</div>:data&&<><div className="mt-6 sticky top-20 z-10 rounded-xl border border-border bg-card p-4 flex flex-wrap items-center justify-between gap-3"><span className="font-semibold">{selected.size} selected · {data.tracks.length} available</span><button type="button" onClick={save} disabled={saving||(!add.length&&!remove.length)} className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-40">{saving?"Saving…":"Save selection ("+(add.length+remove.length)+" changes)"}</button></div>
 <label className="relative block my-5"><Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/><input value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}} placeholder="Search channel tracks" aria-label="Search tracks" className="w-full rounded-xl border border-border bg-card pl-10 pr-4 py-3"/></label>
 <div className="space-y-2">{filtered.slice(page*40,(page+1)*40).map(t=><MusicReviewRow key={t.id} track={t} checked={selected.has(t.id)} onToggle={()=>toggle(t.id)}/>)}</div>
 {!filtered.length&&<p className="py-10 text-center text-muted-foreground">No matching tracks.</p>}
 {filtered.length>40&&<nav className="flex items-center justify-center gap-4 mt-6"><button type="button" disabled={!page} onClick={()=>setPage(p=>p-1)} className="rounded border px-4 py-2 disabled:opacity-40">Previous</button><span>{page+1} / {Math.ceil(filtered.length/40)}</span><button type="button" disabled={(page+1)*40>=filtered.length} onClick={()=>setPage(p=>p+1)} className="rounded border px-4 py-2 disabled:opacity-40">Next</button></nav>}</>}
 </main><Footer/></div>;
}
