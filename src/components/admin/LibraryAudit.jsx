import React,{useState} from "react";
import {base44} from "@/api/base44Client";
import loadMediaRecords from "@/components/browse/loadMediaRecords";
import {auditCatalog} from "@/lib/catalogAudit";
import {Button} from "@/components/ui/button";
export default function LibraryAudit(){
 const [issues,setIssues]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const scan=async()=>{setBusy(true);setError("");try{const [videos,series]=await Promise.all([loadMediaRecords(base44.entities.Video),loadMediaRecords(base44.entities.Series)]);setIssues(auditCatalog(videos,series));}catch{setError("Could not run library audit.");}finally{setBusy(false);}};
 return <section className="rounded-lg border border-border p-4 space-y-3"><h3 className="font-bold">Duplicate and episode-gap detector</h3><p className="text-sm text-muted-foreground">Flags possible duplicates and gaps for review; does not delete anything.</p><Button disabled={busy} onClick={scan}>{busy?"Scanning…":"Scan library"}</Button>{error&&<p role="alert">{error}</p>}{issues!==null&&<><p>{issues.length} possible issues</p><div className="max-h-80 overflow-y-auto">{issues.map((v,i)=><div className="border-t py-2" key={i}><strong className="text-sm">{v.type}</strong><p>{v.label}</p>{v.ids.map(id=><a key={id} className="mr-3 text-xs text-primary" href={"/watch?id="+encodeURIComponent(id)}>View record</a>)}</div>)}</div></>}</section>;
}
