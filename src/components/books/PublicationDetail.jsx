import React,{useState} from "react";
import {BookOpen,ExternalLink} from "lucide-react";
import {publicationSource,publicationCover} from "@/lib/xeroBooks";
export default function PublicationDetail({book}){
 const source=publicationSource(book),cover=publicationCover(book),[failed,setFailed]=useState(false),[preview,setPreview]=useState(false);
 const google=book.kind==="google";
 return <section className="my-6 rounded-xl border border-border bg-card p-5 space-y-5"><div className="grid md:grid-cols-[180px_1fr] gap-5">
 <div className="aspect-[2/3] bg-background rounded-lg grid place-items-center overflow-hidden">{cover&&!failed?<img src={cover} alt={book.title+" cover"} onError={()=>setFailed(true)} className="w-full h-full object-contain"/>:<BookOpen className="h-10 w-10"/>}</div>
 <div className="space-y-3"><h1 className="text-2xl font-bold">{book.title}</h1><p className="text-muted-foreground">{book.author} {book.issued}</p><p className="text-sm text-muted-foreground">{google?"Google Books metadata and provider-controlled preview.":"Historical archive listing. Availability and rights are determined by the source."}</p><a href={source} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-md bg-primary text-primary-foreground px-4 py-2">Open source edition <ExternalLink className="h-4 w-4"/></a>{((!google&&book.historical)||(google&&book.embeddable&&book.access==="preview"))&&<button onClick={()=>setPreview(v=>!v)} className="ml-3 text-primary text-sm">{preview?"Hide reader":google?"Open Google preview":"Open archive reader"}</button>}</div></div>
 {preview&&google&&book.embeddable&&book.access==="preview"&&<iframe title={"Google Books preview: "+book.title} src={"https://books.google.com/books?id="+encodeURIComponent(book.id)+"&output=embed"} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" className="w-full min-h-[72vh] rounded border border-border"/>}
 {preview&&!google&&book.historical&&<iframe title={"Archive reader: "+book.title} src={"https://archive.org/embed/"+encodeURIComponent(book.id)} sandbox="allow-scripts allow-same-origin allow-fullscreen" allowFullScreen referrerPolicy="no-referrer" className="w-full min-h-[72vh] rounded border border-border"/>}
 </section>;
}
