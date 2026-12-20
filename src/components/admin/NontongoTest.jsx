import React,{useState} from "react";
import {Button} from "@/components/ui/button";
import {base44} from "@/api/base44Client";
import {nontongoUrl} from "@/lib/nontongo";

const DEFAULT_ID="6b27eb7345d1259b2e17f8ba";
function extractId(value){
 const t=value.trim();
 try{const u=new URL(t);if(u.origin!==location.origin)return null;return u.searchParams.get("id");}catch{return /^[a-zA-Z0-9_-]{1,128}$/.test(t)?t:null;}
}
export default function NontongoTest(){
 const [input,setInput]=useState(DEFAULT_ID),[info,setInfo]=useState(null),[active,setActive]=useState(false),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState("");
 const call=async(action,video_id,extra={})=>{
  const r=await base44.functions.invoke("server4Admin",{action,video_id,...extra});
  if(r.data?.error)throw Error(r.data.error);
  return r.data;
 };
 const inspect=async()=>{
  setBusy(true);setActive(false);setConfirmed(false);setInfo(null);setStatus("");
  try{const id=extractId(input);if(!id)throw Error("Enter a catalogue video ID or XeroStreams watch URL.");const result=await call("inspect",id);setInfo(result);setStatus("Mapping loaded. Test playback before recording verification.");}catch(e){setStatus(e?.response?.data?.error||e.message||"Unable to load mapping.");}finally{setBusy(false);}
 };
 const change=async(enable)=>{
  if(!info||enable&&!confirmed)return;
  setBusy(true);
  try{await call(enable?"enable":"disable",info.video_id,{confirmed,mapping_key:info.key});setInfo(x=>({...x,enabled:enable,verified:enable}));setStatus(enable?"Server 4 enabled for this exact title/episode.":"Server 4 disabled for this title.");setConfirmed(false);}catch(e){setStatus(e?.response?.data?.error||e.message||"Update failed.");}finally{setBusy(false);}
 };
 return <section className="space-y-4 rounded-lg border border-border bg-card p-4">
  <h2 className="text-xl font-bold">Server 4 — NontonGo</h2>
  <p className="text-sm text-muted-foreground">Server 4 is offered for eligible authorized external mappings; verify playback or disable it for individual titles. Locally hosted, paid, adult and unreleased titles are ineligible.</p>
  <label className="block text-sm font-medium" htmlFor="server-four-id">Catalogue video ID or watch URL</label>
  <div className="flex flex-wrap gap-2"><input id="server-four-id" className="min-w-0 flex-1 rounded border border-border bg-background px-3 py-2" value={input} onChange={e=>{setInput(e.target.value);setInfo(null);setActive(false);setConfirmed(false);}}/><Button onClick={inspect} disabled={busy}>Load title</Button></div>
  {status&&<p role="status" className="text-sm text-muted-foreground">{status}</p>}
  {info&&<div className="space-y-3">
   <div><h3 className="font-semibold">{info.title}</h3><p className="text-xs text-muted-foreground">TMDB {info.mapping.tmdb_id}{info.mapping.season>0?" · S"+info.mapping.season+" E"+info.mapping.episode:" · Film"} · {info.enabled?(info.verified?"Public fallback enabled · verified":"Public fallback enabled · untested"):"Not enabled"}</p></div>
   <div className="flex flex-wrap gap-2"><Button disabled={active} onClick={()=>{setActive(true);setConfirmed(false);}}>Test sandboxed player</Button>{active&&<Button variant="outline" onClick={()=>{setActive(false);setConfirmed(false);}}>Close test</Button>}{info.enabled&&<Button variant="outline" disabled={busy} onClick={()=>change(false)}>Disable Server 4</Button>}</div>
   {active&&<><div className="aspect-video overflow-hidden rounded border border-border bg-black"><iframe src={nontongoUrl(info.mapping,{preview:true})} title={info.title+" — Server 4 test"} className="w-full h-full border-0" sandbox="allow-scripts allow-same-origin" allow="encrypted-media; autoplay *; fullscreen *" allowFullScreen referrerPolicy="no-referrer"/></div>
   <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I verified correct playback in the sandbox and have authorization for this provider and exact title.</label>
   <Button disabled={busy||!confirmed||info.verified} onClick={()=>change(true)}>Verify and enable Server 4</Button></>}
  </div>}
 </section>;
}
