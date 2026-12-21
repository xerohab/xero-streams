import React,{useState,useMemo} from "react";
import {useQuery} from "@tanstack/react-query";
import LibraryCard from "./LibraryCard";
import GoogleBookSearch from "./GoogleBookSearch";
import {fetchPublications,filterBooks} from "@/lib/xeroBooks";
import {useBookAccount} from "@/lib/useBookAccount";
export default function PublicationLibrary(){
 const [tab,setTab]=useState("comics"),[query,setQuery]=useState(""),[limit,setLimit]=useState(24);const account=useBookAccount();
 const local=useQuery({queryKey:["xero-publications",tab],queryFn:()=>fetchPublications(tab),enabled:tab!=="google",staleTime:900000,retry:1});
 const google=useQuery({queryKey:["xero-publications","google"],queryFn:()=>fetchPublications("google"),staleTime:900000,retry:1});
 const rows=useMemo(()=>filterBooks([...(tab==="google"?[]:local.data||[]),...(google.data||[]).filter(b=>tab==="google"?b.category==="modern":b.category===tab)],query,"",""),[tab,local.data,google.data,query]);
 return <section className="py-8 border-t border-border"><h2 className="text-2xl font-bold mb-4">Comics, manga & magazines</h2><div className="flex flex-wrap gap-2 mb-4">{[["comics","Comics"],["manga","Manga"],["magazines","Magazines"],["google","Google Books · Full books"]].map(([k,label])=><button key={k} onClick={()=>{setTab(k);setQuery("");setLimit(24)}} className={"rounded-md border px-4 py-2 text-sm "+(tab===k?"bg-primary text-primary-foreground":"border-border bg-card")}>{label}</button>)}</div>{tab==="google"&&<GoogleBookSearch account={account}/>}<input value={query} onChange={e=>{setQuery(e.target.value);setLimit(24)}} aria-label="Search publications" placeholder={tab==="google"?"Filter imported titles…":"Search title or author…"} className="w-full bg-card border border-border rounded-lg px-4 py-3 mb-4"/>
 <p className="text-sm text-muted-foreground mb-4">{rows.length} {tab==="google"?"full editions · Read inside XeroStreams.":"source listings · Archive access depends on provider availability; Google Books entries are full editions."}</p>{(tab!=="google"&&local.isLoading)||google.isLoading?<p>Loading catalogue…</p>:!rows.length?<p className="py-8 text-muted-foreground">No matching publications yet. {tab==="google"?"Try a live full-book search above.":null}</p>:<div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-4">{rows.slice(0,limit).map(b=>{const k=b.kind+":"+b.id;return <LibraryCard key={k} book={b} saved={!!account.state.entries[k]?.saved} onSave={()=>account.change(k,{title:b.title,saved:!account.state.entries[k]?.saved})}/>})}</div>}{rows.length>limit&&<button onClick={()=>setLimit(n=>n+24)} className="block mx-auto mt-5 border rounded px-4 py-2">Load more</button>}</section>;
}
