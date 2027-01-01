import React, {useEffect, useRef, useState} from "react";
import {Button} from "@/components/ui/button";
import {base44} from "@/api/base44Client";

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const zero = {added:0, existing:0, excluded:0, invalid:0, duplicates:0, read:0};

export default function LiveCatalogueImport({busy, setBusy, onRefresh}) {
  const [page,setPage]=useState(1), [preview,setPreview]=useState(null), [running,setRunning]=useState(false);
  const [totals,setTotals]=useState(zero), [message,setMessage]=useState(""), [finished,setFinished]=useState(false);
  const stop=useRef(false), inFlight=useRef(false), mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stop.current=true;};},[]);
  const call=async (mode,p)=>{
    const {data}=await base44.functions.invoke("importLiveCatalogue",{mode,page:p});
    if(!data?.ok || data.page!==p) throw new Error(data?.error||"Unexpected catalogue response.");
    return data;
  };
  const errorMessage=e=>e.response?.data?.error||e.message||"Unable to access the catalogue.";
  async function check(){
    if(busy||inFlight.current||!Number.isInteger(page)||page<1||page>1000)return;
    inFlight.current=true;setBusy(true);setPreview(null);setMessage("Checking the catalogue…");setFinished(false);
    try{const data=await call("preview",page);if(mounted.current){setPreview(data);setMessage("Catalogue preview ready.");}}
    catch(e){if(mounted.current)setMessage(errorMessage(e));}
    finally{inFlight.current=false;if(mounted.current)setBusy(false);}
  }
  async function run(){
    if(busy||inFlight.current||!Number.isInteger(page)||page<1||page>1000)return;
    inFlight.current=true;stop.current=false;setBusy(true);setRunning(true);setFinished(false);
    let next=page, sum={...zero}, completed=false;setTotals(sum);
    try{
      let checked=preview?.page===page?preview:null;
      if(!checked){
        setMessage("Checking the catalogue before importing…");
        checked=await call("preview",page);
        if(mounted.current)setPreview(checked);
      }
      while(!stop.current&&mounted.current){
        setMessage("Importing page "+next+" of "+checked.totalPages+"…");
        const data=await call("import",next);
        for(const key of Object.keys(zero))sum[key]+=Number(data[key]||0);
        if(!mounted.current)break;
        setTotals({...sum});setPreview(null);
        if(!data.hasMore){completed=true;setFinished(true);setMessage("Catalogue scan completed. Existing records were not overwritten.");break;}
        next=data.page+1;setPage(next);
        if(stop.current){setMessage("Paused. Preview page "+next+" to resume.");break;}
        await wait(1800);
      }
      if(stop.current&&mounted.current&&!completed)setMessage("Paused. Start from page "+next+" to resume.");
    }catch(e){if(mounted.current){setPage(next);setPreview(null);setMessage("Stopped at page "+next+": "+errorMessage(e)+" Start from the same page to retry.");}}
    finally{inFlight.current=false;if(mounted.current){setRunning(false);setBusy(false);try{await onRefresh();}catch{}}}
  }
  return <section className="rounded-xl border border-border bg-card p-5 space-y-3">
    <h2 className="text-xl font-bold">Automatic live channel catalogue</h2>
    <p className="text-sm text-muted-foreground">Start an automatic scan of all remaining pages. The importer checks access before adding channels. New channel IDs are added only; existing channels, including disabled ones, are skipped. Music and temporary events are excluded. Channel listings do not guarantee individual playback.</p>
    <div className="flex flex-wrap items-end gap-3"><label className="text-sm font-semibold">Start page<input type="number" min="1" max="1000" value={page} disabled={busy} onChange={e=>{setPage(Number(e.target.value));setPreview(null);setFinished(false);}} className="mt-1 block w-28 rounded-lg border border-border bg-background p-2"/></label>
      <Button onClick={check} disabled={busy||!Number.isInteger(page)||page<1||page>1000} variant="outline">Preview page</Button>
      <Button onClick={run} disabled={busy||!Number.isInteger(page)||page<1||page>1000}>Start automatic import</Button>
      {running&&<Button onClick={()=>{stop.current=true;setMessage("Pausing after the current page…");}} variant="outline">Pause</Button>}</div>
    {preview&&<div className="rounded-lg border border-border p-3 text-sm space-y-2"><p><strong>{preview.totalCount.toLocaleString()} listings</strong> · {preview.totalPages} pages · page {preview.page}: {preview.newCount} new, {preview.existing} existing, {preview.excluded} excluded, {preview.invalid} invalid.</p>{preview.sample.length>0&&<p className="text-muted-foreground">Sample: {preview.sample.map(c=>c.title).join(", ")}</p>}{preview.invalidExamples?.length>0&&<p>Skipped examples: {preview.invalidExamples.join(", ")}</p>}</div>}
    {(running||totals.read>0||finished)&&<div className="text-sm space-y-1"><p>Read {totals.read.toLocaleString()} · Added {totals.added.toLocaleString()} · Existing {totals.existing.toLocaleString()} · Excluded {totals.excluded.toLocaleString()} · Invalid {totals.invalid.toLocaleString()} · Duplicate rows {totals.duplicates.toLocaleString()}</p><p className="text-xs text-muted-foreground">Keep this tab open. Run only one import at a time; pause or retry the same page safely.</p></div>}
    {message&&<p role="status" aria-live="polite" className="text-sm">{message}</p>}
  </section>;
}
