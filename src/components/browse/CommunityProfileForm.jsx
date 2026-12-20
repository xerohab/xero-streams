import React,{useState} from "react";
import {Button} from "@/components/ui/button";
export default function CommunityProfileForm({mine,save,busy}){
 const [alias,setAlias]=useState(mine?.alias||""),[bio,setBio]=useState(mine?.bio||""),[visible,setVisible]=useState(mine?.visible||false);
 return <form className="space-y-3 rounded-xl border border-border bg-card p-5" onSubmit={e=>{e.preventDefault();save({alias,bio,visible});}}>
 <h2 className="text-xl font-bold">Your community profile</h2>
 <p className="text-sm text-muted-foreground">Opt in with a public alias. Your account email, watch history and private viewing profiles remain private. Public text requires moderation.</p>
 <label className="block text-sm">Public alias<input className="block w-full rounded border bg-background p-2" maxLength={40} value={alias} onChange={e=>setAlias(e.target.value)}/></label>
 <label className="block text-sm">About me<textarea className="block w-full rounded border bg-background p-2" maxLength={300} value={bio} onChange={e=>setBio(e.target.value)}/></label>
 <label className="flex items-center gap-2"><input type="checkbox" checked={visible} onChange={e=>setVisible(e.target.checked)}/>Show my profile in the community</label>
 <p className="text-sm">{mine?.visible?(mine.approved?"Public":"Awaiting moderator approval"):"Private"}</p><Button disabled={busy}>Save profile</Button></form>;
}
