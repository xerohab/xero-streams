import React,{useEffect,useMemo,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {BookOpen,Headphones,Bookmark,Search,Loader2,ExternalLink} from "lucide-react";
import LibraryCard from "./LibraryCard";
import BookReader from "./BookReader";
import AudioBookPlayer from "./AudioBookPlayer";
import {fetchBooks,filterBooks,localRead,localWrite} from "@/lib/xeroBooks";
const PAGE=32;
export default function OpenBookLibrary(){
  const [tab,setTab]=useState("ebook"),[query,setQuery]=useState(""),[genre,setGenre]=useState(""),[author,setAuthor]=useState(""),[limit,setLimit]=useState(PAGE),[chosen,setChosen]=useState(null),[saved,setSaved]=useState(()=>localRead("shelf",[]));
  const ebooks=useQuery({queryKey:["xero-open-books"],queryFn:()=>fetchBooks("ebook"),staleTime:900000,retry:1});
  const audio=useQuery({queryKey:["xero-audio-books"],queryFn:()=>fetchBooks("audio"),staleTime:900000,retry:1,enabled:tab==="audio"||tab==="shelf"});
  const all=useMemo(()=>[...(ebooks.data||[]).map(b=>({...b,kind:"ebook"})),...(audio.data||[]).map(b=>({...b,kind:"audio"}))],[ebooks.data,audio.data]);
  const id=b=>b.kind+":"+b.id;
  const rows=useMemo(()=>all.filter(b=>tab==="shelf"?saved.includes(id(b)):b.kind===tab),[all,tab,saved]);
  const genres=useMemo(()=>[...new Set(rows.flatMap(b=>b.genres||[]))].sort(),[rows]);
  const authors=useMemo(()=>[...new Set(rows.map(b=>b.author))].sort(),[rows]);
  const filtered=useMemo(()=>filterBooks(rows,query,genre,author),[rows,query,genre,author]);
  const loading=tab==="audio"?audio.isLoading:ebooks.isLoading;
  const failed=tab==="audio"?audio.isError:ebooks.isError;
  useEffect(()=>{setLimit(PAGE)},[query,genre,author,tab]);
  function changeTab(t){setTab(t);setGenre("");setAuthor("");setQuery("");setChosen(null);}
  function save(b){setSaved(prev=>{const next=prev.includes(id(b))?prev.filter(x=>x!==id(b)):[...prev,id(b)];localWrite("shelf",next);return next;});}
  function open(b){setChosen(b);setTimeout(()=>document.getElementById("xero-active-reader")?.scrollIntoView({behavior:"smooth",block:"start"}),0);}
  return <section className="pt-8 pb-12" id="free-library">
    <div className="flex flex-wrap items-end justify-between gap-4 mb-5"><div><h2 className="text-2xl md:text-3xl font-bold tracking-tight">Read & listen</h2><p className="text-sm mt-1 text-muted-foreground">{(ebooks.data?.length||0).toLocaleString()} free classic ebook listings</p></div><div className="flex flex-wrap gap-2">{[["ebook","Ebooks",BookOpen],["audio","Audiobooks",Headphones],["shelf","My bookshelf",Bookmark]].map(([t,label,Icon])=><button key={t} onClick={()=>changeTab(t)} className={"flex items-center gap-2 rounded-lg px-3 py-2 text-sm border "+(tab===t?"bg-primary text-primary-foreground border-primary":"bg-card border-border")}><Icon className="h-4 w-4"/>{label}</button>)}</div></div>
    <div id="xero-active-reader" className="scroll-mt-24">{chosen&&(chosen.kind==="audio"?<AudioBookPlayer key={id(chosen)} book={chosen} onClose={()=>setChosen(null)}/>:<BookReader key={id(chosen)} book={chosen} onClose={()=>setChosen(null)} saved={saved.includes(id(chosen))} onSave={()=>save(chosen)}/>)}</div>
    <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr] mb-5"><label className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"/><input aria-label="Search books" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search title, author or genre…" className="w-full rounded-lg border border-border bg-card py-2.5 pl-9 pr-3 text-sm"/></label><select aria-label="Genre" value={genre} onChange={e=>setGenre(e.target.value)} className="min-w-0 rounded-lg border border-border bg-card px-3 py-2.5 text-sm"><option value="">All genres</option>{genres.map(g=><option key={g}>{g}</option>)}</select><select aria-label="Author" value={author} onChange={e=>setAuthor(e.target.value)} className="min-w-0 rounded-lg border border-border bg-card px-3 py-2.5 text-sm"><option value="">All authors</option>{authors.map(a=><option key={a}>{a}</option>)}</select></div>
    {loading?<div className="py-16 flex justify-center"><Loader2 className="animate-spin text-primary"/></div>:failed?<p className="py-8 text-muted-foreground">Catalogue unavailable. <button className="text-primary" onClick={()=>tab==="audio"?audio.refetch():ebooks.refetch()}>Retry</button></p>:<><p className="text-xs text-muted-foreground mb-4">{filtered.length.toLocaleString()} results {tab==="shelf"?"· saved on this device":""}</p><div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-4">{filtered.slice(0,limit).map(b=><LibraryCard key={id(b)} book={b} audio={b.kind==="audio"} saved={saved.includes(id(b))} onOpen={()=>open(b)} onSave={()=>save(b)}/>)}</div>{!filtered.length&&<p className="py-8 text-muted-foreground">No matching titles. Try a different search or filter.</p>}{filtered.length>limit&&<button onClick={()=>setLimit(n=>n+PAGE)} className="mx-auto mt-8 block rounded-lg border border-border px-6 py-2 text-sm hover:border-primary">Load more</button>}</>}
    <div className="mt-10 border-t border-border pt-5 flex flex-wrap gap-3 items-center"><span className="text-sm text-muted-foreground">Find more editions:</span>{[["Google Books","https://books.google.com/books?q="+encodeURIComponent(query)],["Open Library","https://openlibrary.org/search?q="+encodeURIComponent(query)],["Standard Ebooks","https://standardebooks.org/ebooks"]].map(([label,url])=><a key={label} href={url} target="_blank" rel="noopener noreferrer" className="text-sm text-primary flex items-center gap-1">{label}<ExternalLink className="h-3 w-3"/></a>)}</div>
  </section>;
}
