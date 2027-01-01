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
  const [iptvHost,setIptvHost]=useState("http://cf.strong1.top");
  const [iptvUser,setIptvUser]=useState("");
  const [iptvPass,setIptvPass]=useState("");
  const [iptvDirectChannels,setIptvDirectChannels]=useState([]);
  const [iptvSelected,setIptvSelected]=useState(null);
  const qc=useQueryClient();
  async function connectDirectIptv(){
    if(busy)return;
    setBusy(true);setStatus("");setIptvDirectChannels([]);setIptvSelected(null);
    try{
      const base=iptvHost.trim().replace(/\\/+$/,"");
      const parsed=new URL(base);
      if(!["http:","https:"].includes(parsed.protocol)||parsed.username||parsed.password)throw new Error("Enter a valid provider host URL without credentials.");
      if(!iptvUser.trim()||!iptvPass)throw new Error("Enter your IPTV username and password.");
      const params=new URLSearchParams({username:iptvUser.trim(),password:iptvPass});
      const response=await fetch(base+"/player_api.php?"+params.toString(),{method:"GET",mode:"cors",credentials:"omit",cache:"no-store"});
      if(!response.ok)throw new Error("Provider returned HTTP "+response.status+".");
      const account=await response.json();
      if(!account?.user_info||Number(account.user_info.auth)!==1)throw new Error("The provider did not authenticate this account.");
      const [catsRes,streamsRes]=await Promise.all([
        fetch(base+"/player_api.php?"+params.toString()+"&action=get_live_categories",{mode:"cors",credentials:"omit",cache:"no-store"}),
        fetch(base+"/player_api.php?"+params.toString()+"&action=get_live_streams",{mode:"cors",credentials:"omit",cache:"no-store"})
      ]);
      if(!catsRes.ok||!streamsRes.ok)throw new Error("Provider catalogue request failed (HTTP "+(!catsRes.ok?catsRes.status:streamsRes.status)+").");
      const [cats,streams]=await Promise.all([catsRes.json(),streamsRes.json()]);
      if(!Array.isArray(streams))throw new Error("Provider returned an unexpected channel catalogue.");
      const categoryNames=new Map((Array.isArray(cats)?cats:[]).map(c=>[String(c.category_id),c.category_name]));
      const channels=streams.filter(c=>c&&c.stream_id!=null&&c.name).map(c=>({id:String(c.stream_id),name:String(c.name),category:categoryNames.get(String(c.category_id))||"Other",logo:c.stream_icon||"",url:base+"/live/"+encodeURIComponent(iptvUser.trim())+"/"+encodeURIComponent(iptvPass)+"/"+encodeURIComponent(String(c.stream_id))+"."+(["m3u8","ts"].includes(String(c.container_extension||"").toLowerCase())?String(c.container_extension).toLowerCase():"ts")}));
      setIptvDirectChannels(channels);
      setStatus("Connected in this browser · "+channels.length.toLocaleString()+" live channels loaded. Nothing has been saved to XeroStreams.");
    }catch(error){
      const message=error?.message||"Unable to connect.";
      setStatus(/failed to fetch|networkerror|load failed/i.test(message)?"The browser could not access the provider. This usually means browser CORS restrictions; the provider has confirmed server-side requests are blocked. No proxy or bypass was attempted.":message);
    }finally{setBusy(false);}
  }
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
      const rows=iptvPreview.channels.map(c=>({title:c.title,provider:"iptv",provider_key:c.provider_key,country:c.country||"INTL",category:c.category,watch_url:"https://iptv.xerostreams.invalid/player",embed_url:"https://iptv.xerostreams.invalid/player",is_active:true,iptv_source_id:c.iptv_source_id,logo_url:c.logo||"",stream_type:c.stream_type||"mpegts"}));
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
  return <div className="space-y-6"><section className="rounded-xl border border-border bg-card p-5 space-y-3"><h2 className="text-xl font-bold">Private IPTV browser connection</h2><p className="text-sm text-muted-foreground">Connect directly from this browser. Your credentials are used only for this request and are not saved to XeroStreams or imported into the public channel catalogue. The provider may still reject browser access.</p><label className="block text-sm font-semibold" htmlFor="iptv-host">Provider URL</label><input id="iptv-host" value={iptvHost} onChange={e=>setIptvHost(e.target.value)} className="w-full rounded-lg border border-border bg-background p-2 text-sm" placeholder="https://provider.example"/><label className="block text-sm font-semibold" htmlFor="iptv-user">Username</label><input id="iptv-user" autoComplete="off" value={iptvUser} onChange={e=>setIptvUser(e.target.value)} className="w-full rounded-lg border border-border bg-background p-2 text-sm"/><label className="block text-sm font-semibold" htmlFor="iptv-pass">Password</label><input id="iptv-pass" type="password" autoComplete="new-password" value={iptvPass} onChange={e=>setIptvPass(e.target.value)} className="w-full rounded-lg border border-border bg-background p-2 text-sm"/><Button disabled={busy||!iptvUser||!iptvPass} onClick={connectDirectIptv}>{busy?"Connecting…":"Connect directly in browser"}</Button>{status&&<p role="status" className="text-sm">{status}</p>}{iptvDirectChannels.length>0&&<div className="space-y-2"><p className="font-semibold">{iptvDirectChannels.length.toLocaleString()} channels</p><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search provider channels…" className="w-full rounded-lg border border-border bg-background p-2 text-sm"/><div className="max-h-64 overflow-auto rounded-lg border border-border">{iptvDirectChannels.filter(c=>c.name.toLowerCase().includes(search.toLowerCase())).slice(0,300).map(c=><button type="button" key={c.id} onClick={()=>setIptvSelected(c)} className="flex w-full items-center justify-between gap-3 border-b border-border px-3 py-2 text-left text-sm hover:bg-secondary"><span>{c.name}</span><span className="text-xs text-muted-foreground">{c.category}</span></button>)}</div>{iptvSelected&&<div className="space-y-2 rounded-lg border border-border p-3"><p className="font-semibold">{iptvSelected.name}</p><video key={iptvSelected.id} controls autoPlay playsInline className="aspect-video w-full bg-black" src={iptvSelected.url}/><p className="text-xs text-muted-foreground">Playback depends on the provider permitting direct browser requests and the stream format being supported.</p></div>}</div>}</section><LiveCatalogueImport busy={busy} setBusy={setBusy} onRefresh={refresh}/><WatchNonStopCatalogueImport busy={busy} setBusy={setBusy} onRefresh={refresh}/><section className="rounded-xl border border-border bg-card p-5 space-y-3"><h2 className="text-xl font-bold">Live TV channel imports</h2><p className="text-sm text-muted-foreground">Copy official iframe snippets from <a className="text-primary underline" href={FRAME_LIVE_DIRECTORY} target="_blank" rel="noopener noreferrer">FrameXTV’s directory</a> or paste its public channel-detail URLs. Paste up to 100 channels, or upload an official FrameXTV or WatchNonstop JSON/CSV catalogue of up to 15,000 channels. Existing channels are never overwritten.</p>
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
