import {createClientFromRequest} from "npm:@base44/sdk@0.8.54";

const ORIGIN="https://watchnonstop.com";
const SLUG=/^[a-z0-9][a-z0-9-]{0,144}$/;
const DIR=/^\/tv\/([a-z0-9-]+)\/(?:(?:entertainment|sports|kids|business|music|gaming|cams)\/)?$/;
const REGION={uk:"GB",saudi:"SA",uae:"AE",global:"INTL",latam:"INTL",africa:"INTL",mena:"INTL",asia:"INTL",gulf:"INTL",levant:"INTL",eu:"INTL"};
const CAT=new Set(["entertainment","sports","kids","business","music","gaming","cams"]);
const STOP=/\b(?:music|totalmusic|radio|karaoke|concerts?|lo[ -]?fi|gaming|webcams?|live cams|MTV|clubbing\s*TV|K-?pop|DJ sets?|FM radio|nursery rhymes?|lullab(?:y|ies)|baby shark|cocomelon|sing[ -]?along|songs?|e-?sports|FM|IFM|NRJ|RFM|FIP|musica|musique|musik|muzik|musica|เพลง|音乐|音楽|뮤직|музыка)\b|\b\d+Music\b/i;
const DELAY=650;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const text=(value)=>String(value??"").replace(/<[^>]*>/g,"").replace(/&(?:amp|lt|gt|quot|apos|nbsp|middot|rsaquo|ndash|mdash|#\d+|#x[0-9a-f]+);/gi,(m)=>{
  const k=m.slice(1,-1).toLowerCase();
  const map={amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" ",middot:"·",rsaquo:"›",ndash:"–",mdash:"—"};
  if(map[k])return map[k];const n=k.startsWith("#x")?parseInt(k.slice(2),16):parseInt(k.slice(1),10);
  return Number.isInteger(n)&&n>=0&&n<=0x10ffff?String.fromCodePoint(n):"";
}).trim();
const country=(code)=>REGION[code]||(/^[a-z]{2}$/.test(code)?code.toUpperCase():null);
const slugify=(title)=>(title.normalize("NFKD").replace(/[^\x00-\x7F]/g,"").replace(/[^a-zA-Z0-9]+/g,"-").replace(/^-+|-+$/g,"").toLowerCase()||"channel").slice(0,60);

function urls(xml){return Array.from(xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g),m=>text(m[1]));}
function publicPath(url){try{const u=new URL(url);return u.origin===ORIGIN&&!u.search&&!u.hash&&!u.username&&!u.password?u.pathname:null;}catch{return null;}}
export function validMeta(slug,title,cat,region){
  const clean=typeof title==="string"?title.trim():"";
  if(!SLUG.test(slug)||!clean||clean.length>200||!CAT.has(cat)||!country(region))return null;
  const excluded=!["entertainment","sports","kids","business"].includes(cat)||STOP.test(clean.normalize("NFKD").replace(/\p{M}/gu,""));
  let category=cat==="sports"?"Sports":cat==="kids"?"Kids":cat==="business"?"News":"Entertainment";
  if(cat==="entertainment"){
    if(/\b(?:news|noticias|notizie|nachrichten|actualit[eé]s|journal|newsroom|news24|euronews|france\s*24|news\s*24)\b/i.test(clean))category="News";
    else if(/\b(?:movies?|cinema|films?|cine)\b/i.test(clean))category="Movies";
    else if(/\b(?:documentary|documentaries|documental|dokumentation|nature)\b/i.test(clean))category="Documentary";
  }
  return {slug,title:clean,country:country(region),category,excluded};
}

export function parseDirectory(html,path){
  const match=DIR.exec(path); if(!match)throw new Error("Invalid directory path.");
  const found=[];const seen=new Set();
  for(const a of html.matchAll(/<a\b[^>]*class="card"[^>]*href="\/channel\/([a-z0-9-]+)\/"[^>]*>([\s\S]*?)<\/a>/g)){
    const slug=a[1];const title=text(a[2].match(/<b>([\s\S]*?)<\/b>/)?.[1]||"");
    const extra=a[2].match(/<\/b>\s*<span[^>]*>([\s\S]*?)<\/span>/)?.[1]||"";
    const cat=text(extra).split("·")[1]?.trim().toLowerCase().replace("live cams","cams");
    const meta=validMeta(slug,title,cat,match[1]);
    if(meta&&!seen.has(slug)){found.push(meta);seen.add(slug);}
  }
  if(!found.length)throw new Error("No recognized channel cards on the public directory page.");
  return found;
}

export function parseGuide(html,allowed){
  const m=html.match(/<script[^>]*>\s*window\.__IDX\s*=\s*(\[[\s\S]*?\]);\s*window\.__IDXURL\s*=/);
  if(!m)throw new Error("Public guide index was not recognized.");
  const rows=JSON.parse(m[1]);
  if(!Array.isArray(rows)||rows.length>30000||!rows.length)throw new Error("Invalid public guide index.");
  const found=new Map();
  for(const row of rows){
    if(!Array.isArray(row)||row.length!==5||typeof row[0]!=="string")continue;
    const [title,pathSlug,cat,region]=row;
    const slug=pathSlug||slugify(title);
    if(!allowed.has(slug))continue;
    const meta=validMeta(slug,title,cat,region);
    if(meta)found.set(slug,meta);
  }
  return [...found.values()];
}

export function parseDetail(html,slug){
  if(!SLUG.test(slug))throw new Error("Invalid channel slug.");
  const canonical=html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/)?.[1];
  if(canonical!==ORIGIN+"/channel/"+slug+"/")throw new Error("Channel canonical URL did not match the sitemap.");
  const embed=html.match(/<textarea\b[^>]*\bid="ec"[^>]*>([\s\S]*?)<\/textarea>/)?.[1];
  // Verify the exact public iframe URL; never extract stream/manifests or play media.
  if(!embed||!text(embed).includes('src="'+ORIGIN+'/embed/'+slug+'/"'))throw new Error("Official channel embed could not be verified.");
  const region=html.match(/<nav\b[^>]*>[\s\S]*?href="\/tv\/([a-z0-9-]+)\/"[\s\S]*?<\/nav>/)?.[1];
  const title=text((html.match(/<h1>([\s\S]*?)<\/h1>/)?.[1]||"")).replace(/\s*·\s*live stream\s*$/i,"");
  const cat=text(html.match(/<div class="fact"><b>Category<\/b><span>([\s\S]*?)<\/span>/)?.[1]||"").toLowerCase().replace("live cams","cams");
  const row=validMeta(slug,title,cat,region);
  if(!row)throw new Error("Channel metadata was not recognized.");
  return row;
}

class UpstreamError extends Error{status:number;constructor(message,status=502){super(message);this.status=status;}}
async function read(path,kind="html"){
  if(!/^\/(?:robots\.txt|sitemap\.xml|sitemap-countries\.xml|sitemap-channels-\d+\.xml|guide\/|tv\/[a-z0-9-]+\/(?:[a-z]+\/)?|channel\/[a-z0-9-]+\/)$/.test(path))throw new UpstreamError("Unsupported public catalogue route.",400);
  const c=new AbortController(),tm=setTimeout(()=>c.abort(),12000);
  try{
    const response=await fetch(ORIGIN+path,{redirect:"manual",signal:c.signal,headers:{Accept:kind==="xml"?"application/xml,text/xml":kind==="robots"?"text/plain":"text/html","User-Agent":"XeroStreams catalogue importer (public TV guide metadata)"}});
    if(!response.ok)throw new UpstreamError("Public catalogue returned HTTP "+response.status+". Scan paused.",response.status===429?429:response.status===404?404:502);
    if(Number(response.headers.get("content-length")||0)>3500000)throw new UpstreamError("Public catalogue response too large.");
    const body=await response.text();
    if(body.length>3500000)throw new UpstreamError("Public catalogue response too large.");
    return body;
  }finally{clearTimeout(tm);}
}
function checkRobots(body){
  // The published robots file currently allows the sitemap, channel pages and TV guide.
  // Stop conservatively if any group adds a rule targeting those routes.
  const paths=body.split(/\r?\n/).map(x=>x.match(/^\s*Disallow:\s*([^#\s]+)/i)?.[1]).filter(Boolean);
  if(paths.some(p=>["/","/guide/","/tv/","/channel/","/sitemap.xml"].some(route=>route.startsWith(p))||/^\/(?:tv|channel|guide|sitemap)[/*]/.test(p)))throw new UpstreamError("The provider's robots policy restricts this catalogue scan.");
}
export default async function(req:Request):Promise<Response>{
  try{
    if(req.method!=="POST")return Response.json({error:"Method not allowed."},{status:405});
    const client=createClientFromRequest(req), user=await client.auth.me().catch(e=>e.status===401?null:Promise.reject(e));
    if(!user||user.role!=="admin")return Response.json({error:"Admin access required."},{status:403});
    const body=await req.json().catch(()=>null);
    if(body?.mode==="discover"){
      checkRobots(await read("/robots.txt","robots"));await wait(DELAY);
      const index=await read("/sitemap.xml","xml"), files=urls(index).map(publicPath).filter(Boolean);
      const channelMaps=files.filter(p=>/^\/sitemap-channels-\d+\.xml$/.test(p));
      if(!files.includes("/sitemap-countries.xml")||!channelMaps.length||channelMaps.length>10)throw new UpstreamError("Public sitemap index was not recognized.");
      const slugs=new Set<string>();
      for(const path of channelMaps){await wait(DELAY);for(const url of urls(await read(path,"xml"))){const m=publicPath(url)?.match(/^\/channel\/([a-z0-9-]+)\/$/);if(m&&SLUG.test(m[1]))slugs.add(m[1]);}}
      if(!slugs.size||slugs.size>30000)throw new UpstreamError("Public channel sitemap was not recognized.");
      await wait(DELAY);
      const directories=[...new Set(urls(await read("/sitemap-countries.xml","xml")).map(publicPath).filter(p=>p&&DIR.test(p)))];
      if(!directories.length||directories.length>1000)throw new UpstreamError("Public country sitemap was not recognized.");
      // First country pages and category folders provide richer, fresher metadata than the search index.
      directories.sort((a,b)=>a.split("/").length-b.split("/").length||a.localeCompare(b));
      await wait(DELAY);const guide=parseGuide(await read("/guide/"),slugs);
      return Response.json({ok:true,slugs:[...slugs],directories,guide});
    }
    if(body?.mode==="directory"&&typeof body.path==="string"&&DIR.test(body.path)){
      try{
        const rows=parseDirectory(await read(body.path),body.path);
        return Response.json({ok:true,rows});
      }catch(error){
        if(error instanceof UpstreamError&&error.status===404)return Response.json({ok:true,rows:[],unavailable:true});
        throw error;
      }
    }
    if(body?.mode==="detail"&&typeof body.slug==="string"&&SLUG.test(body.slug)){
      let html;
      try{html=await read("/channel/"+body.slug+"/");}
      catch(error){if(error instanceof UpstreamError&&error.status===404)return Response.json({ok:true,rows:[],unavailable:true});throw error;}
      try{
        const row=parseDetail(html,body.slug);
        return Response.json({ok:true,rows:[row]});
      }catch{return Response.json({ok:true,rows:[],unavailable:true});}
    }
    return Response.json({error:"Invalid catalogue scan request."},{status:400});
  }catch(error){
    return Response.json({error:String(error?.message||"Catalogue unavailable.").slice(0,250)+" No existing channels changed."},{status:error instanceof UpstreamError?error.status:502});
  }
}
