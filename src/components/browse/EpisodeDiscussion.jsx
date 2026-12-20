import React,{useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Link} from "react-router-dom";
import {Button} from "@/components/ui/button";
import {callCommunity,useCommunityAccess} from "@/lib/communityHub";
export default function EpisodeDiscussion({videoId}){
 const access=useCommunityAccess(),[body,setBody]=useState(""),[spoiler,setSpoiler]=useState(true),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 const q=useQuery({queryKey:["episode-discussion",videoId,access?.profile_id],enabled:!!access,queryFn:()=>callCommunity("discussion",{...access,video_id:videoId}),retry:false});
 const act=async(action,data)=>{setBusy(true);setNotice("");try{await callCommunity(action,{...access,video_id:videoId,...data});if(action==="post"){setBody("");setNotice("Comment submitted for moderation.");}await q.refetch();}catch(e){setNotice(e.message);}finally{setBusy(false);}};
 if(!access)return null;
 return <section className="rounded-xl border bg-card p-4 space-y-3"><h2 className="text-xl font-bold">Episode discussion</h2><p className="text-sm text-muted-foreground">Spoilers are hidden until opened.</p>
 {q.isLoading?<p>Loading discussion…</p>:q.isError?<p>Discussion unavailable.</p>:q.data&&<>
 {q.data.comments.map(c=><article className="border-b pb-3 space-y-1" key={c.id}><strong className="text-primary">{c.alias}</strong>{c.spoiler?<details><summary className="cursor-pointer">Reveal spoiler</summary><p className="whitespace-pre-wrap break-words">{c.body}</p></details>:<p className="whitespace-pre-wrap break-words">{c.body}</p>}{c.own&&<Button size="sm" variant="ghost" disabled={busy} onClick={()=>act("deleteComment",{id:c.id})}>Remove</Button>}</article>)}
 {!q.data.comments.length&&<p>No approved comments yet.</p>}{q.data.canPost?<form className="space-y-2" onSubmit={e=>{e.preventDefault();act("post",{body,spoiler});}}><textarea aria-label="Comment" required maxLength={1500} placeholder="What did you think?" className="w-full rounded border bg-background p-2" value={body} onChange={e=>setBody(e.target.value)}/><label className="flex gap-2 items-center"><input type="checkbox" checked={spoiler} onChange={e=>setSpoiler(e.target.checked)}/>Contains spoilers</label><Button disabled={busy||!body.trim()}>Submit comment</Button></form>:<Link className="text-primary underline" to="/community">Create an approved public profile to comment</Link>}
 </>}{notice&&<p role="status">{notice}</p>}</section>;
}
