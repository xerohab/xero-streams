import React from "react";
import { Play } from "lucide-react";
export default function MusicCard({track, onPlay}) {
  return <button type="button" onClick={()=>onPlay(track)} className="group min-w-0 text-left rounded-xl focus-visible:ring-2 focus-visible:ring-primary">
    <div className="relative aspect-video overflow-hidden rounded-xl border border-border bg-muted">
      <img src={"https://i.ytimg.com/vi/"+track.id+"/hqdefault.jpg"} alt="" loading="lazy" className="h-full w-full object-contain"/>
      <span className="absolute bottom-3 right-3 rounded-full bg-primary p-3 text-primary-foreground shadow-lg opacity-100 md:opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity"><Play size={18} fill="currentColor"/></span>
    </div>
    <h3 className="mt-2 line-clamp-2 text-sm font-semibold text-foreground">{track.title}</h3>
    <p className="mt-1 truncate text-xs text-muted-foreground">{track.artist}</p>
  </button>;
}
