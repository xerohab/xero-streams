import React,{useEffect,useState} from "react";
const sizes=["100%","125%","150%","175%","200%"];
const colours=["white","yellow","cyan"];
const backgrounds=["rgba(0,0,0,0.8)","rgba(0,0,0,0.4)","transparent"];
export default function SubtitleSettings({videoRef,tracks,profileId}){
 const key="xero_caption_"+(profileId||"guest");
 const [prefs,setPrefs]=useState(()=>{try{const p=JSON.parse(localStorage.getItem(key)||"{}");return {language:typeof p.language==="string"?p.language:"",size:sizes.includes(p.size)?p.size:sizes[0],colour:colours.includes(p.colour)?p.colour:colours[0],bg:backgrounds.includes(p.bg)?p.bg:backgrounds[0]};}catch{return {language:"",size:sizes[0],colour:colours[0],bg:backgrounds[0]};}});
 useEffect(()=>{
  const v=videoRef.current;if(!v)return;
  const apply=()=>{v.style.setProperty("--caption-size",prefs.size);v.style.setProperty("--caption-colour",prefs.colour);v.style.setProperty("--caption-bg",prefs.bg);for(const t of Array.from(v.textTracks||[]))if(t.kind==="subtitles"||t.kind==="captions")t.mode=prefs.language&&t.language===prefs.language?"showing":"disabled";};
  apply();v.textTracks?.addEventListener("addtrack",apply);v.addEventListener("loadedmetadata",apply);try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}
  return ()=>{v.textTracks?.removeEventListener("addtrack",apply);v.removeEventListener("loadedmetadata",apply);};
 },[prefs,videoRef,key,tracks]);
 const change=(k,v)=>setPrefs(p=>({...p,[k]:v}));
 return <details className="rounded-lg border border-border p-3 my-2"><summary className="cursor-pointer font-semibold">Subtitle settings</summary><div className="grid grid-cols-2 gap-3 pt-3 sm:grid-cols-4">
 <label>Language<select className="block w-full rounded border bg-background p-2" value={prefs.language} onChange={e=>change("language",e.target.value)}><option value="">Off</option>{[...new Map(tracks.map(t=>[t.language,t])).values()].map(t=><option key={t.language} value={t.language}>{t.label||t.language}</option>)}</select></label>
 <label>Size<select className="block w-full rounded border bg-background p-2" value={prefs.size} onChange={e=>change("size",e.target.value)}>{sizes.map(s=><option key={s}>{s}</option>)}</select></label>
 <label>Colour<select className="block w-full rounded border bg-background p-2" value={prefs.colour} onChange={e=>change("colour",e.target.value)}>{colours.map(s=><option key={s}>{s}</option>)}</select></label>
 <label>Background<select className="block w-full rounded border bg-background p-2" value={prefs.bg} onChange={e=>change("bg",e.target.value)}>{backgrounds.map((s,i)=><option key={s} value={s}>{["Dark","Dim","None"][i]}</option>)}</select></label>
 </div><p className="text-xs text-muted-foreground pt-2">Saved on this device. Native fullscreen and casting may use device caption styles.</p></details>;
}
