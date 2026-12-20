import React,{useState} from "react";
import {useQuery} from "@tanstack/react-query";
import Navbar from "@/components/browse/Navbar";
import Footer from "@/components/browse/Footer";
import CommunityProfileForm from "@/components/browse/CommunityProfileForm";
import {callCommunity,useCommunityAccess} from "@/lib/communityHub";
import {Button} from "@/components/ui/button";
export default function Community(){
 const access=useCommunityAccess(),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const q=useQuery({queryKey:["community-hub",access?.profile_id],enabled:!!access,queryFn:()=>callCommunity("hub",access),retry:false});
 const act=async(action,data)=>{setBusy(true);setError("");try{await callCommunity(action,{...access,...data});await q.refetch();}catch(e){setError(e.message);}finally{setBusy(false);}};
 return <div className="min-h-screen bg-background"><Navbar/><main className="xero-container pt-28 pb-24 space-y-8"><h1 className="text-3xl font-black">Xero Community</h1>
 {!access?<p>Sign in and unlock a non-kids viewing profile to join the community.</p>:q.isLoading?<p>Loading community…</p>:q.isError?<p role="alert">Community unavailable. Try again after unlocking your profile.</p>:q.data&&<>
 {error&&<p role="alert" className="text-destructive">{error}</p>}
 <CommunityProfileForm key={access.profile_id+JSON.stringify(q.data.mine)} mine={q.data.mine} busy={busy} save={data=>act("profileSave",data)}/>
 <section className="space-y-3"><h2 className="text-xl font-bold">Community polls</h2>{!q.data.polls.length&&<p className="text-muted-foreground">No polls yet.</p>}
 {q.data.polls.map(p=><article key={p.id} className="rounded-xl border bg-card p-4 space-y-2"><h3 className="font-bold">{p.question}</h3><p className="text-xs text-muted-foreground">{p.closed?"Closed":"Closes "+new Date(p.closes_at).toLocaleString()}</p>{p.options.map((option,i)=><div key={i} className="flex items-center justify-between gap-3"><span>{option}</span>{p.choice===null&&!p.closed?<Button size="sm" variant="outline" disabled={busy} onClick={()=>act("vote",{poll_id:p.id,choice:i})}>Vote</Button>:<span className="text-sm text-primary">{p.counts[i]} votes {p.choice===i?"· Your vote":""}</span>}</div>)}</article>)}</section>
 <section className="space-y-3"><h2 className="text-xl font-bold">Public profiles</h2>{!q.data.profiles.length&&<p className="text-muted-foreground">No public profiles yet.</p>}<div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">{q.data.profiles.map(p=><article key={p.id} className="rounded-xl border bg-card p-4"><h3 className="font-bold text-primary break-words">{p.alias}</h3><p className="text-sm whitespace-pre-wrap break-words">{p.bio}</p></article>)}</div></section>
 </>}</main><Footer/></div>;
}
