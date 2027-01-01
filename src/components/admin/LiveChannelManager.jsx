import React, {useMemo,useState} from "react";
import {useInfiniteQuery, useQueryClient} from "@tanstack/react-query";
import {base44} from "@/api/base44Client";
import {Button} from "@/components/ui/button";
import {FRAME_LIVE_DIRECTORY, LIVE_CATEGORIES, liveCountry, parseLiveImport, liveTitleIdentity} from "@/lib/liveChannels";
import {parseLiveManifest} from "@/lib/liveManifest";
import LiveCatalogueImport from "./LiveCatalogueImport";
import WatchNonStopCatalogueImport from "./WatchNonStopCatalogueImport";

export default function LiveChannelManager(){
  const [raw,setRaw]=useState(""), [category,setCategory]=useState("Entertainment"), [status,setStatus]=useState(""), [busy,setBusy]=useState(false), [search,setSearch]=useState("");
  const [manifest,setManifest]=useState(null);
  const [iptvPreview,setIptvPreview]=useState(null);
  const qc=useQueryClient();
  async function previewIptv(){
    if(busy)return;
    setBusy(true);setStatus("");setIptvPreview(null);
    try{
      const response=await base44.functions.invoke("iptvCatalogue",{action:"list"});
      if(!response?.data?.ok)throw new Error(response?.data?.error||"Playlist preview failed.");
      setIptvPreview(response.data);
      setStatus("Playlist loaded successfully. Review the channel matches below.");
    }catch(error){setStatus("IPTV preview failed: "+(error.message||"Provider request failed."));}
    finally{setBusy(false);}
  }
  async function importIptv(){
    if(busy||!iptvPreview?.channels?.length)return;
    setBusy(true);setStatus("");
    try{
      const rows=iptvPreview.channels.map(c=>({title:c.title,provider:"iptv",provider_key:c.provider_key,country:c.country||"INTL",category:c.category,watch_url:"https://iptv.xerostreams.invalid/player",embed_url:"https://iptv.xerostreams.invalid/player",is_active:true,iptv_source_id:c.iptv_source_id,logo_url:c.logo||""}));
      const existingKeys=new Set();let cursor,previous;
      do{
        const page=await base44.entities.LiveChannel.list({sort:"id",limit:500,cursor});
        if(!Array.isArray(page.items))throw new Error("Unable to verify existing channels.");
        page.items.forEach(row=>existingKeys.add(row.provider_key));
        previous=cursor;cursor=page.has_more?page.next_cursor:undefined;
        if(page.has_more&&(!cursor||cursor===previous))throw new Error("Existing catalogue pagination incomplete.");
      }while(cursor);
      const next=rows.filter(row=>!existingKeys.has(row.provider_key));
      let added=0;
      for(let offset=0;offset<next.length;offset+=100){await base44.entities.LiveChannel.bulkCreate(next.slice(offset,offset+100));added+=Math.min(100,next.length-offset);setStatus("Imported "+added+" of "+next.length+" channels…");}
      setStatus("IPTV import finished · Added "+added+" new channels · Preserved "+(rows.length-next.length)+" existing IPTV records.");
      await refresh();
    }catch(error){setStatus("IPTV import paused: "+(error.message||"Try again."));await refresh();}
    finally{setBusy(false);}
  }
  const records=useInfiniteQuery({queryKey:["admin-live-channels"],initialPageParam:undefined,queryFn:({pageParam})=>base44.entities.LiveChannel.list({sort:"title",limit:100,cursor:pageParam}),getNextPageParam:p=>p.has_more?p.next_cursor:undefined});
  const all=records.data?.pages.flatMap(p=>p.items||[])||[];
  const imports=useMemo(()=>manifest?.parsed||parseLiveImport(raw,category),[raw,category,manifest]);
  async function loadManifest(file){if(!file)return;setBusy(true);setRaw("");setStatus("");try{if(file.size>16000000)throw new Error("Catalogue files must be under 16 MB.");setManifest({name:file.name,parsed:parseLiveManifest(await file.text())});}catch(error){setStatus(error.message);setManifest(null);}finally{setBusy(false);}}
  const refresh=async()=>Promise.all([qc.invalidateQueries({queryKey:["admin-live-channels"]}),qc.invalidateQueries({queryKey:["live-channels"]}),qc.invalidateQueries({queryKey:["live-channel-countries"]})]);
  async function addChannels(){
    if(busy||imports.errors.length||!imports.rows.length)return;
    setBusy(true);setStatus("");
    try{
      let added=0,skipped=0;
      // Include disabled records and all existing providers when checking new WatchNonstop titles.
      const existingTitles=new Set();
      if(imports.rows.some(r=>r.provider==="watchnonstop")){
        let cursor, previous;
        do {
          const page=await base44.entities.LiveChannel.list({sort:"id",limit:500,cursor});
          if(!Array.isArray(page.items))throw new Error("Unable to verify existing channels.");
          page.items.forEach(row=>existingTitles.add(liveTitleIdentity(row)));
          previous=cursor;cursor=page.has_more?page.next_cursor:undefined;
          if(page.has_more&&(!cursor||cursor===previous))throw new Error("Existing catalogue pagination incomplete.");
        }while(cursor);
      }
      for(let offset=0;offset<imports.rows.length;offset+=100){
        const batch=imports.rows.slice(offset,offset+100),keys=batch.map(r=>r.provider_key);
        const old=await base44.entities.LiveChannel.filter({provider_key:{$in:keys}},{limit:100});
        const existing=new Set((old.items||[]).map(r=>r.provider_key));
        const next=batch.filter(r=>!existing.has(r.provider_key)&&(r.provider!=="watchnonstop"||!existingTitles.has(liveTitleIdentity(r))));
        next.forEach(r=>existingTitles.add(liveTitleIdentity(r)));
        if(next.length)await base44.entities.LiveChannel.bulkCreate(next);
        added+=next.length;skipped+=batch.length-next.length;
        setStatus("Processed "+(added+skipped)+" of "+imports.rows.length+" · Added "+added+" · Skipped "+skipped);
        if(offset+100<imports.rows.length)await new Promise(resolve=>setTimeout(resolve,2000));
      }
      setStatus("Added "+added+" channels. Skipped "+skipped+" existing; no records overwritten.");setRaw("");setManifest(null);await refresh();
    }catch(error){setStatus("Import paused: "+(error.message||"Try again.")+" — Retry the same file to skip channels already added.");await refresh();}
    finally{setBusy(false);}
  }
  async function toggle(channel){
    setBusy(true);setStatus("");
    try{await base44.entities.LiveChannel.update(channel.id,{is_active:!channel.is_active});await refresh();setStatus(channel.title+(channel.is_active?" disabled.":" enabled."));}
    catch(error){setStatus("Unable to update: "+(error.message||"Try again."));}finally{setBusy(false);}
  }
  return <div className="space-y-6"><section className="rounded-xl border border-border bg-card p-5 space-y-3"><h2 className="text-xl font-bold">IPTV playlist connection</h2><p className="text-sm text-muted-foreground">Read the configured M3U playlist securely from the server. Provider credentials and stream URLs are never sent to the browser or exposed in the preview.</p><div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={previewIptv}>{busy?"Checking playlist…":"Read IPTV playlist"}</Button><Button disabled={busy||!iptvPreview?.channels?.length} onClick={importIptv}>Import new IPTV channels</Button></div>{iptvPreview&&<div className="space-y-3 rounded-lg border border-border p-3"><div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><div><p className="text-xs text-muted-foreground">Playlist entries</p><p className="text-xl font-bold">{iptvPreview.totalEntries.toLocaleString()}</p></div><div><p className="text-xs text-muted-foreground">Unique channels</p><p className="text-xl font-bold">{iptvPreview.uniqueChannels.toLocaleString()}</p></div><div><p className="text-xs text-muted-foreground">Existing matches</p><p className="text-xl font-bold">{iptvPreview.matchedExisting.toLocaleString()}</p></div><div><p className="text-xs text-muted-foreground">New names</p><p className="text-xl font-bold">{iptvPreview.newChannelNames.toLocaleString()}</p></div></div><h3 className="font-semibold">Existing channel matches</h3>{iptvPreview.matches.length? <div className="max-h-56 overflow-auto text-sm">{iptvPreview.matches.map((m,i)=><div key={m.playlistTitle+"-"+i} className="flex flex-wrap justify-between gap-2 border-b border-border py-2"><span>{m.playlistTitle}</span><span className="text-muted-foreground">Matches: {m.existingTitle}</span></div>)}</div>:<p className="text-sm text-muted-foreground">No exact title matches found in the current channel catalogue.</p>}<h3 className="font-semibold">Playlist sample</h3><div className="max-h-56 overflow-auto text-sm">{iptvPreview.sample.map((m,i)=><div key={m.title+"-"+i} className="flex justify-between gap-2 border-b border-border py-2"><span>{m.title}</span><span className="text-muted-foreground">{m.category}</span></div>)}</div>{iptvPreview.truncated&&<p className="text-xs text-muted-foreground">Preview lists are capped; totals include the full playlist.</p>}<p className="text-xs text-muted-foreground">This is a read-only preview. No channel records or playback sources have been changed.</p></div>}{status&&<p role="status" className="text-sm">{status}</p>}</section><LiveCatalogueImport busy={busy} setBusy={setBusy} onRefresh={refresh}/><WatchNonStopCatalogueImport busy={busy} setBusy={setBusy} onRefresh={refresh}/><section className="rounded-xl border border-border bg-card p-5 space-y-3"><h2 className="text-xl font-bold">Live TV channel imports</h2><p className="text-sm text-muted-foreground">Copy official iframe snippets from <a className="text-primary underline" href={FRAME_LIVE_DIRECTORY} target="_blank" rel="noopener noreferrer">FrameXTV’s directory</a> or paste its public channel-detail URLs. Paste up to 100 channels, or upload an official FrameXTV or WatchNonstop JSON/CSV catalogue of up to 15,000 channels. Existing channels are never overwritten.</p>
    <label className="block text-sm font-semibold" htmlFor="live-manifest">Bulk catalogue file (JSON or CSV)</label><input id="live-manifest" type="file" accept=".json,.csv,application/json,text/csv" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value="";loadManifest(file);}} className="block w-full text-sm text-muted-foreground"/><p className="text-xs text-muted-foreground">Required fields: title, url (or embed_url/watch_url); optional category. WatchNonstop also requires country (two-letter code or INTL). JSON accepts an array or a channels array.</p>{manifest&&<div className="flex items-center justify-between gap-2 text-sm"><span>{manifest.name}</span><button type="button" disabled={busy} onClick={()=>setManifest(null)} className="text-primary">Clear file</button></div>}
    <label className="block text-sm font-semibold" htmlFor="live-category">Category for this batch</label><select id="live-category" value={category} disabled={busy||!!manifest} onChange={e=>setCategory(e.target.value)} className="xero-filter-select">{LIVE_CATEGORIES.map(c=><option key={c}>{c}</option>)}</select>
    <label htmlFor="live-paste" className="block text-sm font-semibold">Iframe snippets or Title | URL (one per line)</label><textarea id="live-paste" className="min-h-36 w-full rounded-lg border border-border bg-background p-3 font-mono text-sm" value={raw} disabled={busy||!!manifest} onChange={e=>setRaw(e.target.value)} placeholder="Paste official FrameXTV iframe code or channel URLs"/>
    {(manifest||raw.trim())&&<div className="space-y-2 text-sm"><p>{imports.rows.length} valid unique channels{imports.duplicates?" · "+imports.duplicates+" duplicates":""}{imports.excluded?" · "+imports.excluded+" excluded entries":""}</p>{imports.errors.length>0&&<ul className="text-destructive">{imports.errors.slice(0,8).map(e=><li key={e}>{e}</li>)}</ul>}{imports.rows.length>0&&<div className="max-h-28 overflow-auto rounded border border-border p-2">{imports.rows.slice(0,30).map(c=><p key={c.provider_key}>{c.title} · {liveCountry(c.country)}</p>)}</div>}</div>}
    <Button disabled={busy||!imports.rows.length||imports.errors.length>0} onClick={addChannels}>{busy?"Working…":"Import channels"}</Button>{status&&<p role="status" className="text-sm">{status}</p>}</section>
    <section className="rounded-xl border border-border bg-card p-5 space-y-3"><h2 className="text-xl font-bold">Manage channels</h2><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Filter loaded channels…" aria-label="Filter loaded channels" className="w-full rounded-lg border border-border bg-background p-2 text-sm"/>
      {records.isPending?<p className="text-muted-foreground">Loading…</p>:records.isError?<p role="alert">Unable to load channels. <button onClick={()=>records.refetch()} className="text-primary">Retry</button></p>:all.filter(c=>c.title.toLowerCase().includes(search.toLowerCase())).map(c=><div key={c.id} className="flex flex-wrap items-center gap-3 border-b border-border py-3"><div className="flex-1 min-w-32"><p className="font-semibold">{c.title}</p><p className="text-xs text-muted-foreground">{liveCountry(c.country)} · {c.category} · {c.is_active?"Enabled":"Disabled"}</p></div><Button variant="outline" size="sm" disabled={busy} onClick={()=>toggle(c)}>{c.is_active?"Disable":"Enable"}</Button></div>)}
      {records.hasNextPage&&<Button variant="outline" disabled={records.isFetchingNextPage} onClick={()=>records.fetchNextPage()}>Load more</Button>}</section>
  </div>;
}
