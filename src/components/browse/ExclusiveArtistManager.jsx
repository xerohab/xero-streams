import React,{useEffect,useState} from "react";
import ExclusiveChannelReview from "@/components/browse/ExclusiveChannelReview";
import {base44} from "@/api/base44Client";
const CUSTOM="UCE_-_lqqTBDk-X7RCUEGgnQ";
export default function ExclusiveArtistManager({artists,onSaved}){
 const [ids,setIds]=useState(null),[query,setQuery]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 useEffect(()=>{let active=true;base44.functions.invoke("musicReview",{action:"exclusiveList"}).then(r=>{if(active)setIds(r.data.exclusive_ids||[CUSTOM])}).catch(()=>{if(active)setMessage("Could not load exclusive artists.")});return()=>{active=false}},[]);
 async function save(){setBusy(true);setMessage("");try{const r=await base44.functions.invoke("musicReview",{action:"exclusiveSave",ids});setIds(r.data.exclusive_ids);setMessage("Saved. The public section updates on the next successful music scan.");onSaved?.();}catch{setMessage("Could not save your changes. Try again.")}finally{setBusy(false)}}
 const filtered=artists.filter(a=>a.title.toLowerCase().includes(query.toLowerCase())).sort((a,b)=>Number(ids?.includes(b.id))-Number(ids?.includes(a.id))||a.title.localeCompare(b.title));
 return <div className="mb-6 rounded-xl border border-border bg-card p-4"><ExclusiveChannelReview/><h3 className="font-bold mb-2">Feature existing catalogue artists</h3><p className="text-sm text-muted-foreground mb-3">Select artist channels to feature here. ManySongs4You is always included. This does not change track approvals.</p>
 {ids===null?<p className="text-sm">{message||"Loading…"}</p>:<><input aria-label="Find artist" placeholder="Find artist" value={query} onChange={e=>setQuery(e.target.value)} className="mb-3 w-full rounded-lg border border-border bg-background px-3 py-2"/>
 <div className="max-h-64 overflow-auto divide-y divide-border">{filtered.map(a=><label key={a.id} className="flex items-center gap-3 p-2"><input type="checkbox" checked={ids.includes(a.id)} disabled={a.id===CUSTOM||busy} onChange={e=>setIds(prev=>e.target.checked?[...prev,a.id]:prev.filter(id=>id!==a.id))}/><span>{a.title}</span></label>)}</div>
 <button onClick={save} disabled={busy} className="mt-3 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50">{busy?"Saving…":"Save exclusive artists"}</button>{message&&<p role="status" className="mt-2 text-sm">{message}</p>}</>}
 </div>
}
