import React from "react";
import {BookOpen,ExternalLink} from "lucide-react";
import {doabUrl} from "@/lib/xeroBooks";
export default function ModernBookDetail({book}){
  const cover=doabUrl(book.cover,"cover"),source=doabUrl(book.source);
  const [failed,setFailed]=React.useState(false);
  return <section className="my-6 rounded-xl border border-border bg-card p-5 md:p-8 grid gap-6 md:grid-cols-[200px_1fr]">
    <div className="aspect-[2/3] rounded-lg border border-border bg-background overflow-hidden flex items-center justify-center">{cover&&!failed?<img src={cover} alt={book.title+" cover"} className="h-full w-full object-contain" onError={()=>setFailed(true)}/>:<BookOpen className="h-14 w-14 text-muted-foreground"/>}</div>
    <div className="space-y-4"><span className="text-primary text-sm font-medium">Open-access edition</span><h1 className="text-2xl md:text-3xl font-bold">{book.title}</h1><p className="text-muted-foreground">{book.author} {book.issued&&" · "+book.issued}</p>{book.publisher&&<p className="text-sm">{book.publisher}</p>}{book.description&&<p className="text-sm leading-relaxed text-foreground/90">{book.description}</p>}<div className="flex flex-wrap gap-2">{(book.genres||[]).map(g=><span key={g} className="rounded-full bg-secondary px-3 py-1 text-xs">{g}</span>)}</div><a href={source} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-md px-4 py-2 bg-primary text-primary-foreground font-medium">Read full edition at provider <ExternalLink className="h-4 w-4"/></a><p className="text-xs text-muted-foreground">This listing links to the publisher through DOAB. Formats and access are set by the source.</p></div>
  </section>;
}
