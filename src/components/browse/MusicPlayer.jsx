import React from "react";
import { X, ExternalLink, SkipForward } from "lucide-react";
export default function MusicPlayer({track,onClose,onNext,hasNext}) {
  if(!track)return null;
  const src="https://www.youtube.com/embed/"+track.id+"?autoplay=1&rel=0&origin="+encodeURIComponent(window.location.origin);
  return <section aria-label="Now playing" className="mb-8 rounded-2xl border border-primary/30 bg-card p-4 md:p-6">
    <div className="mb-4 flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-xs font-bold uppercase text-primary">Now playing on YouTube</p><h2 className="mt-1 text-lg font-bold">{track.title}</h2><p className="text-sm text-muted-foreground">{track.artist}</p></div><button type="button" aria-label="Close music player" onClick={onClose} className="rounded-full border border-border p-2 hover:bg-muted"><X size={20}/></button></div>
    <iframe key={track.id} title={track.title} src={src} className="aspect-video w-full max-w-4xl mx-auto rounded-lg bg-black" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><a target="_blank" rel="noopener noreferrer" href={"https://www.youtube.com/watch?v="+track.id} className="text-sm text-muted-foreground hover:text-primary flex items-center gap-2">Watch on YouTube <ExternalLink size={14}/></a><button type="button" disabled={!hasNext} onClick={onNext} className="flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-40">Next <SkipForward size={15}/></button></div>
  </section>;
}
