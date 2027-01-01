import {LIVE_CATEGORIES,parseLiveUrl,parseWatchNonStopUrl,liveTitleIdentity} from "./liveChannels.js";

function readCSV(text){
  const grid=[];let row=[],cell="",quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
    else if(c===","&&!quoted){row.push(cell);cell="";}
    else if((c==="\n"||c==="\r")&&!quoted){if(c==="\r"&&text[i+1]==="\n")i++;row.push(cell);if(row.some(v=>v.trim()))grid.push(row);row=[];cell="";}
    else cell+=c;
  }
  if(quoted)throw new Error("Unclosed quotation mark in CSV.");
  row.push(cell);if(row.some(v=>v.trim()))grid.push(row);
  const fields=(grid.shift()||[]).map(h=>h.trim().toLowerCase());
  if(!fields.includes("title")||!fields.some(h=>["url","embed_url","watch_url"].includes(h)))throw new Error("CSV requires title and url (or embed_url/watch_url) columns.");
  return grid.map(values=>Object.fromEntries(fields.map((f,i)=>[f,values[i]||""])));
}

export function parseLiveManifest(raw){
  const result={rows:[],errors:[],duplicates:0,excluded:0};
  try{
    const text=String(raw).replace(/^\uFEFF/,"").trim();
    if(!text||text.length>16000000)throw new Error("Choose a non-empty catalogue file under 16 MB.");
    let input;
    if(/^[\[{]/.test(text)){const obj=JSON.parse(text);input=Array.isArray(obj)?obj:obj.channels;}
    else input=readCSV(text);
    if(!Array.isArray(input)||!input.length||input.length>15000)throw new Error("Provide between 1 and 15,000 channel objects.");
    const seen=new Set(), titles=new Set();
    input.forEach((entry,index)=>{
      const category=String(entry?.category||"Other").trim();
      if(/music/i.test(category)){result.excluded++;return;}
      const title=String(entry?.title||entry?.name||"").trim().slice(0,200);
      const url=entry?.embed_url||entry?.watch_url||entry?.url||"";
      const p=parseLiveUrl(url)||parseWatchNonStopUrl(url,String(entry?.country||"").trim().toUpperCase());
      if(p?.provider==="watchnonstop"&&(/\b(music|radio|karaoke|concerts?|lo[ -]?fi|gaming|webcams?|live cams)\b/i.test(category+" "+title)||/\b\d+Music\b/i.test(title))){result.excluded++;return;}
      if(!p||!title){result.errors.push("Entry "+(index+1)+": missing title or valid official live URL.");return;}
      const identity=liveTitleIdentity({...p,title});
      if(seen.has(p.provider_key)||(p.provider==="watchnonstop"&&titles.has(identity))){result.duplicates++;return;}
      seen.add(p.provider_key);titles.add(identity);
      const {slug,...channel}=p;
      const normalized=LIVE_CATEGORIES.find(c=>c.toLowerCase()===category.toLowerCase())||"Other";
      result.rows.push({...channel,title,category:normalized,is_active:true});
    });
  }catch(error){result.errors.push(error.message||"Unable to read catalogue.");}
  return result;
}
