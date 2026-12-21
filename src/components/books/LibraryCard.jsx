import React, { useState } from "react";
import { BookOpen, Headphones, Bookmark } from "lucide-react";
import { archiveUrl, bookCover, doabUrl, libraryPath, publicationKinds, publicationCover } from "@/lib/xeroBooks";
export default function LibraryCard({ book, audio, saved, onSave }) {
  const [failed,setFailed]=useState(false);
  const modern=book.kind==="modern";
  const publication=publicationKinds.includes(book.kind);
  const image=publication?publicationCover(book):modern?doabUrl(book.cover,"cover"):audio?archiveUrl(book.cover):bookCover(book.id);
  const href=libraryPath(book);
  return <article className="group min-w-0">
    <div className="relative">
      <a href={href} target="_blank" rel="noopener noreferrer" className="block w-full text-left overflow-hidden rounded-lg border border-border bg-card focus-visible:ring-2 focus-visible:ring-primary">
        <div className="aspect-[2/3] bg-gradient-to-br from-secondary to-background flex items-center justify-center">
          {image&&!failed?<img src={image} alt={book.title+" cover"} loading="lazy" decoding="async" onError={()=>setFailed(true)} className="h-full w-full object-contain"/>:<div className="p-3 text-center text-muted-foreground"><BookOpen className="mx-auto mb-2 h-7 w-7"/><p className="line-clamp-4 font-serif text-sm">{book.title}</p></div>}
        </div>
      </a>
      <button aria-label={saved?"Remove from bookshelf":"Save to bookshelf"} aria-pressed={saved} onClick={onSave} className="absolute right-2 top-2 rounded-full bg-background/90 p-2 text-foreground hover:text-primary"><Bookmark className={"h-4 w-4 "+(saved?"fill-primary text-primary":"")}/></button>
    </div>
    <a href={href} target="_blank" rel="noopener noreferrer" className="mt-2 block w-full text-left hover:text-primary"><h3 className="line-clamp-2 text-sm font-semibold">{book.title}</h3></a>
    <p className="mt-1 truncate text-xs text-muted-foreground">{book.author}{modern&&book.issued?" · "+book.issued:""}</p>
    {book.kind==="google"&&<p className="mt-1 text-xs text-muted-foreground">{book.access==="full"?"Read full book here":book.access==="preview"?"Provider preview":"Listing only"}</p>}
    <a href={href} target="_blank" rel="noopener noreferrer" className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md bg-card border border-border px-2 py-2 text-xs font-medium hover:border-primary hover:text-primary">{audio?<Headphones className="h-3.5 w-3.5"/>:<BookOpen className="h-3.5 w-3.5"/>}{audio?"Listen":book.kind==="google"?"Read book":modern||publication?"Open edition":"Read book"}</a>
  </article>;
}
