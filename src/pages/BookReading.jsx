import React,{useEffect,useState} from "react";
import {useParams,useNavigate,Link} from "react-router-dom";
import {useQuery} from "@tanstack/react-query";
import {ArrowLeft,BookOpen,Bookmark,Copy,Loader2} from "lucide-react";
import BookReader from "@/components/books/BookReader";
import AudioBookPlayer from "@/components/books/AudioBookPlayer";
import ModernBookDetail from "@/components/books/ModernBookDetail";
import {fetchBooks,fetchAudioChapters,localRead,localWrite,validId,modernId} from "@/lib/xeroBooks";
import toast from "react-hot-toast";
import PublicationDetail from "@/components/books/PublicationDetail";
import BookReviews from "@/components/books/BookReviews";
import {useBookAccountInternal} from "@/lib/useBookAccount";
import {publicationKinds,publicationId,fetchPublications,fetchGoogleVolume} from "@/lib/xeroBooks";
export default function BookReading(){
  const {kind,id}=useParams(),navigate=useNavigate();
  const isPub=publicationKinds.includes(kind);
  const valid=isPub?publicationId(id):["ebook","audio","modern"].includes(kind)&&(kind==="modern"?modernId(id):validId(id));
  const {data,isLoading,isError,refetch}=useQuery({queryKey:["xero-reader-catalogue",kind,kind==="google"?id:null],queryFn:()=>kind==="google"?fetchGoogleVolume(id):isPub?fetchPublications(kind):fetchBooks(kind),enabled:valid,staleTime:900000,retry:1});
  const book=valid&&data?.find(b=>String(b.id)===id);
  const chapterQuery=useQuery({queryKey:["xero-audio-chapters",id],queryFn:()=>fetchAudioChapters(id),enabled:kind==="audio"&&!!book,staleTime:900000,retry:1});
  const key=kind+":"+id;
  const account=useBookAccountInternal();
  const [saved,setSaved]=useState(()=>localRead("shelf",[]).includes(key));
  useEffect(()=>{document.title=book?book.title+" | XeroBooks":"XeroBooks reader";return()=>{document.title="Xero Streams"};},[book]);
  useEffect(()=>{setSaved(localRead("shelf",[]).includes(key));},[key]);
  const accountSaved=account.user?!!account.state.entries[key]?.saved:saved;
  function save(){const shelf=localRead("shelf",[]),has=accountSaved;if(!account.user){localWrite("shelf",has?shelf.filter(x=>x!==key):[...shelf,key]);setSaved(!has);}account.change(key,{title:book?.title,saved:!has});}
  const progress=account.state.entries[key];
  const onProgress=React.useCallback(p=>account.change(key,{title:book?.title,...p}),[account.change,key,book?.title]);
  const onMinutes=React.useCallback(n=>account.change(key,v=>({title:book?.title,seconds:(v.seconds||0)+n})),[account.change,key,book?.title]);
  useEffect(()=>{if(!valid||data&&!book){const m=document.createElement("meta");m.name="prerender-status-code";m.content="404";document.head.append(m);return()=>m.remove();}},[valid,data,book]);
  return <main className="min-h-screen bg-background text-foreground">
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur"><div className="mx-auto max-w-6xl px-4 py-3 flex flex-wrap items-center justify-between gap-3"><Link to="/books" className="flex items-center gap-2 text-sm"><ArrowLeft className="h-4 w-4"/>Library</Link><span className="font-bold flex items-center gap-2"><BookOpen className="h-5 w-5 text-primary"/>XeroBooks</span>{book&&<div className="flex gap-2"><button aria-label="Save book" aria-pressed={accountSaved} onClick={save} className="p-2 rounded-md border border-border"><Bookmark className={"h-4 w-4 "+(accountSaved?"fill-primary text-primary":"")}/></button><button onClick={async()=>{try{await navigator.clipboard.writeText(window.location.href);toast.success("Book link copied");}catch{toast.error("Copy the link from your address bar");}}} className="flex gap-2 items-center rounded-md border border-border px-3 py-2 text-xs"><Copy className="h-4 w-4"/>Copy link</button><button onClick={account.sync} className="text-xs text-muted-foreground" title={account.status}>Sync</button></div>}</div></header>
    <div className="mx-auto max-w-6xl px-4 pb-10">{valid&&(isLoading||account.status==="Loading")?<div className="py-24 flex justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary"/></div>:isError?<div className="p-8 text-center">Catalogue temporarily unavailable. <button onClick={()=>refetch()} className="text-primary underline">Retry</button></div>:!book?<div className="p-12 text-center">Book not found. <Link to="/books" className="text-primary underline">Return to library</Link></div>:isPub?<PublicationDetail book={book}/>:kind==="modern"?<ModernBookDetail book={book}/>:kind==="audio"?chapterQuery.isLoading?<div className="p-12 text-center">Loading chapters…</div>:chapterQuery.isError?<div className="p-8 text-center">Chapters unavailable. <button onClick={()=>chapterQuery.refetch()} className="text-primary underline">Retry</button></div>:<AudioBookPlayer key={key} book={{...book,chapters:chapterQuery.data||[]}} progress={progress} onProgress={onProgress} onMinutes={onMinutes} onClose={()=>navigate("/books")}/>:<BookReader key={key} book={book} saved={accountSaved} onSave={save} progress={progress} onProgress={onProgress} onMinutes={onMinutes} onClose={()=>navigate("/books")}/>} {book&&<BookReviews book={book} bookKey={key} user={account.user}/>}</div>
  </main>;
}
