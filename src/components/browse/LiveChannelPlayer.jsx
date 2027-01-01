import React, { useState } from "react";
import { ExternalLink, RotateCw, Tv, X } from "lucide-react";
import { liveCountry, validLiveChannel } from "@/lib/liveChannels";

export default function LiveChannelPlayer({channel, onClose}) {
  const [reload, setReload] = useState(0);
  const links = validLiveChannel(channel);
  if (!links) return <div className="rounded-xl border border-border p-8 text-center text-muted-foreground"><Tv className="mx-auto mb-3 h-10 w-10 text-primary"/><p className="font-semibold text-foreground">Select a channel to watch</p><p className="mt-1 text-sm">The player will open here.</p></div>;
  return <section aria-label="Live channel player" className="overflow-hidden rounded-xl border border-border bg-card">
    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0"><h2 className="truncate text-lg font-bold">{channel.title}</h2><p className="text-sm text-muted-foreground">{liveCountry(channel.country)} · {channel.category}</p></div>
      <button type="button" aria-label="Close player" onClick={onClose} className="rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"><X className="h-5 w-5"/></button>
    </div>
    <div className="aspect-video bg-background">
      <iframe key={links.embed_url+reload} src={links.embed_url} title={channel.title+" live channel"} className="h-full w-full border-0" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen sandbox="allow-scripts allow-same-origin allow-presentation" referrerPolicy="strict-origin-when-cross-origin"/>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
      <p className="text-muted-foreground">Provided by FrameXTV. Availability varies by channel and region.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={()=>setReload(n=>n+1)} className="inline-flex items-center gap-1.5 font-semibold hover:text-primary"><RotateCw size={15}/> Reload</button>
        <a href={links.watch_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-primary"><ExternalLink size={15}/> Open on FrameXTV</a>
      </div>
    </div>
  </section>;
}
