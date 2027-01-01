import React from "react";
import { Tv, X } from "lucide-react";
import { liveCountry, validLiveChannel } from "@/lib/liveChannels";

export default function LiveChannelPlayer({channel, feeds=[], onSelectFeed, onClose}) {
  const links = validLiveChannel(channel);
  if (!links) return <div className="rounded-xl border border-border p-8 text-center text-muted-foreground"><Tv className="mx-auto mb-3 h-10 w-10 text-primary"/><p className="font-semibold text-foreground">Select a channel to watch</p><p className="mt-1 text-sm">The player will open here.</p></div>;
  return <section aria-label="Live channel player" className="overflow-hidden rounded-xl border border-border bg-card">
    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0"><h2 className="truncate text-lg font-bold">{channel.title}</h2><p className="text-sm text-muted-foreground">{liveCountry(channel.country)} · {channel.category}</p></div>
      <button type="button" aria-label="Close player" onClick={onClose} className="rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"><X className="h-5 w-5"/></button>
    </div>
    {feeds.length>1&&onSelectFeed&&<div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5"><label htmlFor="live-feed" className="text-sm font-semibold">Available feeds</label><select id="live-feed" aria-label="Select channel feed" value={channel.id} onChange={e=>{const next=feeds.find(c=>c.id===e.target.value);if(next)onSelectFeed(next);}} className="max-w-[65%] rounded-lg border border-border bg-background px-3 py-2 text-sm">{feeds.map((feed,i)=><option value={feed.id} key={feed.id}>Feed {i+1}</option>)}</select></div>}
    <div className="aspect-video bg-background">
      <iframe key={links.embed_url} src={links.embed_url} title={channel.title+" live channel"} className="h-full w-full border-0" allow={links.provider==="watchnonstop"?"autoplay; encrypted-media; fullscreen; picture-in-picture":"autoplay; fullscreen; picture-in-picture"} allowFullScreen sandbox="allow-scripts allow-same-origin allow-presentation" referrerPolicy="strict-origin-when-cross-origin"/>
    </div>
  </section>;
}
