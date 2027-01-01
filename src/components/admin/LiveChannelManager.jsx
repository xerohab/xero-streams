import React, {useState} from "react";
import {useInfiniteQuery, useQueryClient} from "@tanstack/react-query";
import {base44} from "@/api/base44Client";
import {Button} from "@/components/ui/button";
import {FRAME_LIVE_DIRECTORY, LIVE_CATEGORIES, liveCountry, parseLiveImport} from "@/lib/liveChannels";

export default function LiveChannelManager(){
  const [raw,setRaw]=useState(""), [category,setCategory]=useState("Entertainment"), [status,setStatus]=useState(""), [busy,setBusy]=useState(false), [search,setSearch]=useState("");
  const qc=useQueryClient();
  const records=useInfiniteQuery({queryKey:["admin-live-channels"],initialPageParam:undefined,queryFn:({pageParam})=>base44.entities.LiveChannel.list({sort:"title",limit:100,cursor:pageParam}),getNextPageParam:p=>p.has_more?p.next_cursor:undefined});
  const all=records.data?.pages.flatMap(p=>p.items||[])||[];
  const imports=parseLiveImport(raw,category);
  const refresh=async()=>Promise.all([qc.invalidateQueries({queryKey:["admin-live-channels"]}),qc.invalidateQueries({queryKey:["live-channels"]}),qc.invalidateQueries({queryKey:["live-channel-countries"]})]);
  async function addChannels(){
    if(busy||imports.errors.length||!imports.rows.length)return;
    setBusy(true);setStatus("");
    try{
      const keys=imports.rows.map(r=>r.provider_key);
      const old=await base44.entities.LiveChannel.filter({provider_key:{$in:keys}},{limit:100});
      const existing=new Set((old.items||[]).map(r=>r.provider_key));
      const next=imports.rows.filter(r=>!existing.has(r.provider_key));
      if(next.length)await base44.entities.LiveChannel.bulkCreate(next);
      setStatus("Added "+next.length+" channels. Skipped "+(imports.rows.length-next.length)+" existing; no records overwritten.");setRaw("");await refresh();
    }catch(error){setStatus("Import failed: "+(error.message||"Try again."));}
    finally{setBusy(false);}
  }
  async function toggle(channel){
    setBusy(true);setStatus("");
    try{await base44.entities.LiveChannel.update(channel.id,{is_active:!channel.is_active});await refresh();setStatus(channel.title+(channel.is_active?" disabled.":" enabled."));}
    catch(error){setStatus("Unable to update: "+(error.message||"Try again."));}finally{setBusy(false);}
  }
  return <div className="space-y-6"><section className="rounded-xl border border-border bg-card p-5 space-y-3"><h2 className="text-xl font-bold">Live TV channel imports</h2><p className="text-sm text-muted-foreground">Copy official iframe snippets from <a className="text-primary underline" href={FRAME_LIVE_DIRECTORY} target="_blank" rel="noopener noreferrer">FrameXTV’s directory</a> or paste its public channel-detail URLs. Import up to 100 channels at a time; existing channels are never overwritten.</p>
    <label className="block text-sm font-semibold" htmlFor="live-category">Category for this batch</label><select id="live-category" value={category} onChange={e=>setCategory(e.target.value)} className="xero-filter-select">{LIVE_CATEGORIES.map(c=><option key={c}>{c}</option>)}</select>
    <label htmlFor="live-paste" className="block text-sm font-semibold">Iframe snippets or Title | URL (one per line)</label><textarea id="live-paste" className="min-h-36 w-full rounded-lg border border-border bg-background p-3 font-mono text-sm" value={raw} onChange={e=>setRaw(e.target.value)} placeholder="Paste official FrameXTV iframe code or channel URLs"/>
    {raw.trim()&&<div className="space-y-2 text-sm"><p>{imports.rows.length} valid unique channels</p>{imports.errors.length>0&&<ul className="text-destructive">{imports.errors.slice(0,8).map(e=><li key={e}>{e}</li>)}</ul>}{imports.rows.length>0&&<div className="max-h-28 overflow-auto rounded border border-border p-2">{imports.rows.map(c=><p key={c.provider_key}>{c.title} · {liveCountry(c.country)}</p>)}</div>}</div>}
    <Button disabled={busy||!imports.rows.length||imports.errors.length>0} onClick={addChannels}>{busy?"Working…":"Import channels"}</Button>{status&&<p role="status" className="text-sm">{status}</p>}</section>
    <section className="rounded-xl border border-border bg-card p-5 space-y-3"><h2 className="text-xl font-bold">Manage channels</h2><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Filter loaded channels…" aria-label="Filter loaded channels" className="w-full rounded-lg border border-border bg-background p-2 text-sm"/>
      {records.isPending?<p className="text-muted-foreground">Loading…</p>:records.isError?<p role="alert">Unable to load channels. <button onClick={()=>records.refetch()} className="text-primary">Retry</button></p>:all.filter(c=>c.title.toLowerCase().includes(search.toLowerCase())).map(c=><div key={c.id} className="flex flex-wrap items-center gap-3 border-b border-border py-3"><div className="flex-1 min-w-32"><p className="font-semibold">{c.title}</p><p className="text-xs text-muted-foreground">{liveCountry(c.country)} · {c.category} · {c.is_active?"Enabled":"Disabled"}</p></div><Button variant="outline" size="sm" disabled={busy} onClick={()=>toggle(c)}>{c.is_active?"Disable":"Enable"}</Button></div>)}
      {records.hasNextPage&&<Button variant="outline" disabled={records.isFetchingNextPage} onClick={()=>records.fetchNextPage()}>Load more</Button>}</section>
  </div>;
}
