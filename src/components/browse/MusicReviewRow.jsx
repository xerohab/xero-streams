import React from "react";
import {ExternalLink} from "lucide-react";
export default function MusicReviewRow({track,checked,onToggle}){
 return <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
 <input type="checkbox" checked={checked} onChange={onToggle} aria-label={"Select "+track.title} className="h-5 w-5 accent-primary shrink-0"/>
 <img src={"https://i.ytimg.com/vi/"+track.id+"/hqdefault.jpg"} alt="" loading="lazy" className="w-24 rounded-md aspect-video object-contain bg-muted"/>
 <div className="flex-1 min-w-0"><p className="font-semibold text-sm">{track.title}</p><p className="text-xs text-muted-foreground">{track.published_at?.slice(0,10)}</p></div>
 <a href={"https://www.youtube.com/watch?v="+track.id} target="_blank" rel="noopener noreferrer" aria-label={"Preview "+track.title} className="p-2 text-muted-foreground hover:text-primary"><ExternalLink size={17}/></a></div>;
}
