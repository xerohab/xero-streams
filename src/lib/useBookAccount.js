import {createContext,useContext,useCallback,useEffect,useRef,useState} from "react";
import {base44} from "@/api/base44Client";
import {localRead,localWrite} from "@/lib/xeroBooks";
const maxEntries=250;
const empty=()=>({entries:{},goal:12,goalAt:0});
function parse(raw){try {const s=typeof raw==="string"?JSON.parse(raw):raw;return s&&typeof s.entries==="object"?s:empty();} catch{return empty();}}
function merge(a,b){const entries={...a.entries};for(const [k,v] of Object.entries(b.entries||{})){if(!entries[k]||Number(v.at)>Number(entries[k].at))entries[k]=v;}return {entries:Object.fromEntries(Object.entries(entries).sort((a,b)=>b[1].at-a[1].at).slice(0,maxEntries)),goal:Number(b.goalAt)>Number(a.goalAt)?b.goal:a.goal,goalAt:Math.max(a.goalAt||0,b.goalAt||0)};}
export function useBookAccountInternal(){
 const [state,setState]=useState(empty),[status,setStatus]=useState("Loading"),[user,setUser]=useState(null);
 const ref=useRef(empty()),record=useRef(null),dirty=useRef(false),busy=useRef(false),uid=useRef(""),last=useRef(0);
 const apply=useCallback(s=>{ref.current=s;setState(s);if(uid.current)localWrite("account:"+uid.current,s)},[]);
 useEffect(()=>{let mounted=true;(async()=>{try{const u=await base44.auth.me();if(!mounted)return;uid.current=u.id;setUser(u);const cached=parse(localRead("account:"+u.id,empty()));apply(cached);const rows=await base44.entities.BookLibraryState.filter({user_id:u.id},"-updated_date",5);if(!mounted)return;record.current=rows[0]?.id||null;let remote=empty();for(const row of rows)remote=merge(remote,parse(row.state_json));const next=merge(remote,ref.current);apply(next);dirty.current=JSON.stringify(next)!==JSON.stringify(remote);setStatus("Synced");}catch{if(mounted){if(!uid.current){apply(parse(localRead("guest-state",empty())));setStatus("On this device");}else setStatus("Offline — saved on this device");}}})();return()=>{mounted=false};},[apply]);
 const sync=useCallback(async()=>{if(!uid.current||!dirty.current||busy.current||Date.now()-last.current<30000)return;busy.current=true;last.current=Date.now();try{const rows=await base44.entities.BookLibraryState.filter({user_id:uid.current},"-updated_date",5);let remote=empty();for(const row of rows)remote=merge(remote,parse(row.state_json));const snapshot=merge(remote,ref.current);apply(snapshot);const body={user_id:uid.current,state_json:JSON.stringify(snapshot)};if(rows[0]?.id){await base44.entities.BookLibraryState.update(rows[0].id,body);record.current=rows[0].id;}else{const row=await base44.entities.BookLibraryState.create(body);record.current=row.id;}dirty.current=JSON.stringify(ref.current)!==JSON.stringify(snapshot);setStatus("Synced");}catch{dirty.current=true;setStatus("Offline — changes kept locally");}finally{busy.current=false;}},[apply]);
 useEffect(()=>{const t=setInterval(sync,30000);const visible=()=>{if(document.visibilityState==="hidden")void sync()};document.addEventListener("visibilitychange",visible);return()=>{clearInterval(t);document.removeEventListener("visibilitychange",visible);void sync();}},[sync]);
 const change=useCallback((key,patch)=>{const prev=ref.current,entry={...prev.entries[key],...(typeof patch==="function"?patch(prev.entries[key]||{}):patch),at:Math.max(Date.now(),Number(prev.entries[key]?.at||0)+1)};const next=merge(prev,{...prev,entries:{[key]:entry}});apply(next);if(uid.current){dirty.current=true;setStatus("Saved locally — syncing");}else localWrite("guest-state",next);},[apply]);
 const setGoal=useCallback(n=>{const next={...ref.current,goal:Math.min(365,Math.max(1,Number(n)||12)),goalAt:Date.now()};apply(next);if(uid.current)dirty.current=true;else localWrite("guest-state",next);},[apply]);
 return {state,change,setGoal,sync,status,user};
}

export const BookAccountContext=createContext(null);
export function useBookAccount(){const account=useContext(BookAccountContext);if(!account)throw Error("Book account provider missing");return account;}
