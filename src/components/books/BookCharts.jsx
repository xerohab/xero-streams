import React,{useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {base44} from "@/api/base44Client";
import {publicationKinds,publicationId,validId,modernId} from "@/lib/xeroBooks";
export default function BookCharts(){
 const [open,setOpen]=useState(false);
 const q=useQuery({queryKey:["xero-book-chart"],queryFn:()=>base44.entities.BookReaderReview.aggregate({groupBy:["book_key","title"],avg:["rating"],sort:"-count",limit:20}),enabled:open,staleTime:600000,retry:false});
 return <section className="my-6 border border-border rounded-lg p-4 bg-card"><button onClick={()=>setOpen(!open)} className="font-semibold">Book charts — most reviewed {open?"−":"+"}</button>{open&&<div className="mt-3 space-y-2">{q.isLoading?"Loading chart…":q.isError?"Chart temporarily unavailable":!(q.data?.rows||[]).length?"No ratings yet. Add a review to start the chart.":q.data.rows.map((r,i)=>{const [k,...rest]=String(r.book_key).split(":"),id=rest.join(":");const ok=publicationKinds.includes(k)?publicationId(id):k==="modern"?modernId(id):["ebook","audio"].includes(k)&&validId(id);return ok?<a key={r.book_key} href={"/books/read/"+k+"/"+encodeURIComponent(id)} target="_blank" rel="noopener noreferrer" className="flex justify-between gap-3 border-t border-border pt-2 text-sm"><span>{i+1}. {r.title}</span><span className="text-primary">{Number(r.avg_rating||0).toFixed(1)} ★ · {r.count}</span></a>:null})}</div>}</section>;
}
