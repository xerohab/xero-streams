import React,{useState} from "react";
import {Button} from "@/components/ui/button";
import {releaseAction} from "@/components/admin/ScheduledPublishing";
export default function AuthorizedImporter({seriesList=[]}){
 const [urls,U]=useState(""),[series,S]=useState(""),[rights,R]=useState(false),[busy,B]=useState(false),[results,X]=useState([]),[error,E]=useState("");
 const items=urls.split("\n").map(x=>x.trim()).filter(Boolean);
 const run=async(e)=>{e.preventDefault();B(true);E("");X([]);try{const r=await releaseAction("import",{urls:items,series_id:series||null,authorized:rights});X(r.results);}catch(e){E(e.message);}finally{B(false);}};
 return <section className="space-y-4"><h2 className="text-xl font-bold">Media importer</h2><p className="text-sm text-muted-foreground">Import completed, authorised MP4 files already on vids2.hab-lounge.com. Files are staged as Coming Soon for review, not automatically published. Upload MKV files through the existing converter first.</p>
 <form onSubmit={run} className="grid gap-3"><label>Media server links (up to 5)<textarea rows={7} required value={urls} onChange={e=>U(e.target.value)} placeholder="One HTTPS MP4 link per line" className="block w-full rounded border bg-background p-2"/></label>
 <label>Series (for episodes with S01E01-style filenames)<select value={series} onChange={e=>S(e.target.value)} className="block w-full rounded border bg-background p-2"><option value="">Movies</option>{seriesList.filter(s=>!s.is_adult).map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
 <label className="flex items-start gap-2"><input type="checkbox" checked={rights} onChange={e=>R(e.target.checked)}/>I have the rights to distribute these files through Xero Streams.</label><Button disabled={busy||!rights||!items.length||items.length>5}>{busy?"Verifying and staging…":"Verify and stage files"}</Button></form>
 {error&&<p role="alert" className="text-destructive">{error}</p>}{results.map((r,i)=><div className="rounded border p-3 break-words" key={i}><strong>{r.title}</strong><p>{r.status} {r.reason?"· "+r.reason:""}</p></div>)}</section>;
}
