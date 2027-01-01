import React,{useEffect,useRef,useState} from "react";
import {Button} from "@/components/ui/button";
import {base44} from "@/api/base44Client";
import {channelTitleKey,novelWatchRows} from "@/lib/watchNonStopImport";

const PLAN="xero-watchnonstop-catalogue-plan-v1", PROGRESS="xero-watchnonstop-catalogue-progress-v1";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const initial=()=>({phase:"directory",index:0,seen:[],added:0,skipped:0,excluded:0,unavailable:0,done:false});
const restore=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))||fallback;}catch{return fallback;}};
const save=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{/* The current session can still safely retry; no existing data is overwritten. */}};
const remove=key=>{try{localStorage.removeItem(key);}catch{}};

async function readAll(entity,filter=null){
  let cursor,prior,all=[];
  do{
    const options={sort:"id",limit:500,cursor};
    const result=filter?await entity.filter(filter,options):await entity.list(options);
    if(!Array.isArray(result?.items))throw new Error("Unable to safely verify existing channels.");
    all.push(...result.items);
    prior=cursor;cursor=result.has_more?result.next_cursor:undefined;
    if(result.has_more&&(!cursor||cursor===prior))throw new Error("Existing catalogue pagination is incomplete.");
  }while(cursor);
  return all;
}

export default function WatchNonStopCatalogueImport({busy,setBusy,onRefresh}){
  const [progress,setProgress]=useState(()=>restore(PROGRESS,initial()));
  const [plan,setPlan]=useState(()=>restore(PLAN,null));
  const [running,setRunning]=useState(false),[message,setMessage]=useState("");
  const active=useRef(false),stop=useRef(false),mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stop.current=true;};},[]);
  const call=async input=>{
    const {data}=await base44.functions.invoke("watchNonStopCatalogue",input);
    if(!data?.ok)throw new Error(data?.error||"Unexpected public catalogue response.");
    return data;
  };
  function checkpoint(state,seen){
    const snapshot={...state,seen:[...seen]};save(PROGRESS,snapshot);
    if(mounted.current)setProgress(snapshot);
  }
  async function begin(fresh=false,fullRescan=false){
    if(busy||active.current)return;
    active.current=true;stop.current=false;setBusy(true);setRunning(true);setMessage("Checking the public catalogue…");
    let current=initial(),source=plan,seen=new Set();
    try{
      if(!fresh&&source&&!progress.done){current={...progress};seen=new Set(current.seen||[]);}
      else{
        const data=await call({mode:"discover"});
        if(!Array.isArray(data.slugs)||!Array.isArray(data.directories)||!Array.isArray(data.guide))throw new Error("The catalogue plan is incomplete.");
        source={slugs:data.slugs,directories:data.directories,guide:data.guide};
        // Resume the completed initial directory pass only when the upstream sitemap fingerprint matches.
        if(!fullRescan&&Array.isArray(data.initialCoverage?.pending)){
          const pending=new Set(data.initialCoverage.pending);
          seen=new Set(source.slugs.filter(slug=>!pending.has(slug)));
          current={...initial(),phase:"detail",seen:[...seen]};
        }
        save(PLAN,source);save(PROGRESS,current);if(mounted.current){setPlan(source);setProgress(current);}
      }
      const allowed=new Set(source.slugs);
      const entity=base44.entities.LiveChannel;
      setMessage("Reading existing channels, including disabled ones…");
      const existing=await readAll(entity);
      const keys=new Set(existing.map(r=>r.provider_key)),titles=new Set(existing.map(r=>channelTitleKey(r.title)).filter(Boolean));
      const addExisting=(records)=>records.forEach(r=>{keys.add(r.provider_key);const title=channelTitleKey(r.title);if(title)titles.add(title);});
      const add=async rows=>{
        const pending=rows.filter(r=>allowed.has(r.slug)&&!seen.has(r.slug));
        // Recheck the live database before insert. This also sees records added since the full scan.
        for(let i=0;i<pending.length;i+=75){
          const batch=pending.slice(i,i+75);
          const candidate=novelWatchRows(batch,keys,titles);
          const lookup=candidate.next;
          if(lookup.length){
            const latest=await readAll(entity,{$or:[{provider_key:{$in:lookup.map(r=>r.provider_key)}},{title:{$in:lookup.map(r=>r.title)}}]});
            addExisting(latest);
          }
          const result=novelWatchRows(batch,keys,titles);
          if(result.next.length){
            await entity.bulkCreate(result.next);
            const confirmed=await readAll(entity,{provider_key:{$in:result.next.map(r=>r.provider_key)}});
            const found=new Set(confirmed.map(r=>r.provider_key));
            if(result.next.some(r=>!found.has(r.provider_key)))throw new Error("Insertion not fully confirmed. Retry safely.");
            addExisting(confirmed);
          }
          current.added+=result.next.length;current.skipped+=result.skipped;current.excluded+=result.excluded;
          batch.forEach(r=>seen.add(r.slug));
          // Save each completed batch so partial failures resume safely.
          checkpoint(current,seen);
          if(i+75<pending.length)await sleep(600);
        }
      };
      while(mounted.current&&!stop.current&&!current.done){
        if(current.phase==="directory"){
          if(current.index>=source.directories.length){current.phase="guide";current.index=0;checkpoint(current,seen);continue;}
          setMessage("Scanning public TV directory "+(current.index+1)+" of "+source.directories.length+"…");
          const data=await call({mode:"directory",path:source.directories[current.index]});
          await add(data.rows||[]);current.index++;checkpoint(current,seen);await sleep(900);
        }else if(current.phase==="guide"){
          if(current.index>=source.guide.length){current.phase="detail";current.index=0;checkpoint(current,seen);continue;}
          const rows=source.guide.slice(current.index,current.index+75);
          setMessage("Checking remaining guide entries "+(current.index+1)+" of "+source.guide.length+"…");
          await add(rows);current.index+=rows.length;checkpoint(current,seen);await sleep(500);
        }else if(current.phase==="detail"){
          // Every sitemap slug is accounted for: already classified, or checked on its official channel page.
          while(current.index<source.slugs.length&&seen.has(source.slugs[current.index]))current.index++;
          if(current.index>=source.slugs.length){current.done=true;checkpoint(current,seen);setMessage("Catalogue scan completed. Existing records were not overwritten.");break;}
          const slug=source.slugs[current.index];
          setMessage("Checking remaining channel pages · "+seen.size.toLocaleString()+" of "+allowed.size.toLocaleString()+" classified…");
          const data=await call({mode:"detail",slug});
          if(data.unavailable){current.unavailable++;seen.add(slug);}else await add(data.rows||[]);
          current.index++;checkpoint(current,seen);await sleep(1100);
        }else throw new Error("Unknown catalogue phase. Start a new scan.");
      }
      if(stop.current&&mounted.current&&!current.done)setMessage("Paused. Resume to continue from this checkpoint.");
    }catch(error){checkpoint(current,seen);if(mounted.current)setMessage("Scan paused: "+(error.response?.data?.error||error.message||"Unable to continue.")+" Resume safely to retry.");}
    finally{active.current=false;if(mounted.current){setRunning(false);setBusy(false);try{await onRefresh();}catch{}}}
  }
  const total=plan?.slugs?.length||0,checked=progress.seen?.length||0,percent=total?Math.min(100,Math.round(checked/total*100)):0;
  return <section className="rounded-xl border border-border bg-card p-5 space-y-3">
    <div><h2 className="text-xl font-bold">WatchNonstop automatic catalogue</h2><p className="mt-1 text-sm text-muted-foreground">Scans the public sitemap, TV directory and any remaining channel pages. Adds only new channel identities, including checks against disabled records and other providers. Music, radio, gaming and webcams are excluded.</p></div>
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy} onClick={()=>begin(!plan||progress.done,progress.done)}>{plan&&!progress.done?"Resume automatic scan":progress.done?"Start new scan":"Continue automatic scan"}</Button>
      {!running&&<Button variant="outline" disabled={busy} onClick={()=>begin(true,true)}>Full catalogue rescan</Button>}
      {running&&<Button variant="outline" onClick={()=>{stop.current=true;setMessage("Pausing after the current request…");}}>Pause</Button>}
      {plan&&!running&&<Button variant="outline" disabled={busy} onClick={()=>{remove(PLAN);remove(PROGRESS);setPlan(null);setProgress(initial());setMessage("Scan checkpoint cleared. All channel records are preserved.");}}>Reset scan checkpoint</Button>}
    </div>
    {total>0&&<div className="space-y-2 rounded-lg border border-border p-3 text-sm"><div className="flex justify-between gap-2"><span className="font-semibold">{checked.toLocaleString()} of {total.toLocaleString()} catalogue listings checked</span><span>{percent}%</span></div><div className="h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full bg-primary transition-all" style={{width:percent+"%"}}/></div><p>Added this run {progress.added.toLocaleString()} · Skipped existing {progress.skipped.toLocaleString()} · Excluded {progress.excluded.toLocaleString()} · Unavailable {progress.unavailable.toLocaleString()}</p></div>}
    <p className="text-xs text-muted-foreground">Keep this tab open during the scan. Progress is saved on this browser. Continue resumes the previous directory pass when the sitemap is unchanged; Full catalogue rescan starts from the beginning. Individual channel checks are paced to avoid overloading the provider. Listings do not guarantee live playback.</p>
    {message&&<p role="status" aria-live="polite" className="text-sm">{message}</p>}
  </section>;
}
