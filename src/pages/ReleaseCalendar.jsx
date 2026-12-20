import React from "react";
import {Link} from "react-router-dom";
import Navbar from "@/components/browse/Navbar";
import Footer from "@/components/browse/Footer";
import useHomeCatalog from "@/components/browse/useHomeCatalog";
import {buildDiscoveryRows} from "@/lib/catalogDiscovery";
export default function ReleaseCalendar(){
 const catalog=useHomeCatalog(); const {releases}=buildDiscoveryRows(catalog);
 const today=new Date().toISOString().slice(0,10);
 const groups=new Map();
 for(const {data:v} of releases){const key=v.release_date&&v.release_date>=today?v.release_date:"Date to be confirmed";if(!groups.has(key))groups.set(key,[]);groups.get(key).push(v);}
 return <div className="min-h-screen bg-background"><Navbar/><main className="xero-container pt-28 pb-24 space-y-6"><h1 className="text-3xl font-black">Release Calendar</h1><p className="text-muted-foreground">Upcoming movies and episodes on XeroStreams. Dates may change.</p>{catalog.isLoading?<p role="status">Loading releases…</p>:groups.size===0?<p className="rounded-lg border border-border p-6">No upcoming releases have been scheduled.</p>:[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([date,items])=><section key={date} className="space-y-3"><h2 className="font-bold text-primary">{date==="Date to be confirmed"?date:new Date(date+"T12:00:00").toLocaleDateString(undefined,{weekday:"long",year:"numeric",month:"long",day:"numeric"})}</h2><div className="grid gap-3 sm:grid-cols-2">{items.map(v=><Link className="flex items-center gap-3 rounded-lg border border-border bg-card p-3 hover:border-primary" key={v.id} to={(v.series_id?"/watch?id=":"/movie?id=")+encodeURIComponent(v.id)}><div className="min-w-0"><strong>{v.title}</strong><p className="text-xs text-muted-foreground">{v.series_id?(catalog.series.find(s=>s.id===v.series_id)?.title||"TV Episode")+(v.episode_number?" · Ep "+v.episode_number:""):"Movie"}</p><p className="text-xs text-primary">Coming Soon</p></div></Link>)}</div></section>)}</main><Footer/></div>;
}
