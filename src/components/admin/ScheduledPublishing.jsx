import React,{useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {base44} from "@/api/base44Client";
import {Button} from "@/components/ui/button";
export async function releaseAction(action,data={}){
 const r=await base44.functions.invoke("releaseManager",{action,...data});if(!r.data||r.data.error)throw Error(r.data?.error||"Release tools unavailable");return r.data;
}
export default function ScheduledPublishing(){
 const q=useQuery({queryKey:["scheduled-publishing"],queryFn:()=>releaseAction("list"),retry:false,refetchInterval:60000});
 const [id,I]=useState(""),[date,D]=useState(""),[notice,N]=useState(""),[busy,B]=useState(false);
 const act=async(action,data)=>{B(true);N("");try{const r=await releaseAction(action,data);N(action==="runDue"?`Published: ${r.published}; blocked: ${r.blocked}`:"Saved");await q.refetch();}catch(e){N(e.message);}finally{B(false);}};
 return <section className="space-y-4"><h2 className="text-xl font-bold">Scheduled publishing</h2><p className="text-sm text-muted-foreground">Schedule Coming Soon titles with a saved protected source. The media server checks due releases approximately every two minutes. Automatically imported titles with an authorized player mapping are also enabled 24 hours after their recorded release date; actual provider availability can lag. Times are entered in your device timezone.</p>{notice&&<p role="status">{notice}</p>}
 {q.isLoading?<p>Loading…</p>:q.isError?<p>Unable to load schedules.</p>:q.data&&<><form onSubmit={e=>{e.preventDefault();act("schedule",{video_id:id,publish_at:new Date(date).toISOString()});}} className="grid gap-3"><label>Title<select required className="block w-full rounded border bg-background p-2" value={id} onChange={e=>I(e.target.value)}><option value="">Select a Coming Soon title</option>{q.data.upcoming.map(v=><option key={v.id} value={v.id}>{v.title}{v.series_id?" · S"+v.season_number+"E"+v.episode_number:""}</option>)}</select></label><label>Publish at<input required type="datetime-local" value={date} onChange={e=>D(e.target.value)} className="block rounded border bg-background p-2"/></label><Button disabled={busy}>Schedule release</Button></form>
 <Button variant="outline" disabled={busy} onClick={()=>act("runDue",{})}>Process due releases</Button>{q.data.jobs.map(j=><article key={j.id} className="rounded border p-3 flex flex-wrap items-center justify-between gap-2"><div><strong>{j.title}</strong><p className="text-xs">{new Date(j.publish_at).toLocaleString()} · {j.status} {j.note||""}</p></div>{j.status==="scheduled"&&<Button size="sm" variant="outline" disabled={busy} onClick={()=>act("cancel",{id:j.id})}>Cancel</Button>}</article>)}</>}</section>;
}
