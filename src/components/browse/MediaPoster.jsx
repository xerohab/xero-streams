import React from "react";
import { Play } from "lucide-react";

export default function MediaPoster({ image, alt, FallbackIcon, HoverIcon, badges, topRight, posterOverlay }) {
  return (
    <div className="relative aspect-[2/3] w-full overflow-hidden bg-secondary">
      {image ? <img src={image} alt={alt} loading="lazy" className="h-full w-full object-cover" /> : <div className="flex h-full flex-col items-center justify-center gap-4 bg-gradient-to-br from-slate-950 via-slate-800 to-zinc-900 p-4 text-center text-slate-100">{FallbackIcon && <FallbackIcon className="h-8 w-8 opacity-50" />}<span className="line-clamp-5 text-sm font-bold leading-tight tracking-wide sm:text-base">{alt}</span></div>}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background/80 via-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100" />
      {HoverIcon && <div className="pointer-events-none absolute inset-0 hidden items-center justify-center opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:hover)]:flex"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground"><HoverIcon className={HoverIcon === Play ? "h-4 w-4 fill-current" : "h-4 w-4"} /></span></div>}
      {badges && <div className="pointer-events-none absolute left-2 top-2 flex flex-col items-start gap-1">{badges}</div>}
      {topRight && <div className="absolute right-2 top-2">{topRight}</div>}
      {posterOverlay}
    </div>
  );
}