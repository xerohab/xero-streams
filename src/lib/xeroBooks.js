export const BOOKS_BASE = "https://vids2.hab-lounge.com/xero-books";
export const sourceBook = id => "https://www.gutenberg.org/ebooks/" + id;
export const bookCover = id => "https://gutenberg.pglaf.org/cache/epub/" + id + "/pg" + id + ".cover.medium.jpg";
export const validId = id => /^[1-9][0-9]{0,6}$/.test(String(id));
export function archiveUrl(value) {
  try { const u = new URL(value); return u.protocol === "https:" && (u.hostname === "archive.org" || u.hostname.endsWith(".archive.org")) && u.pathname.startsWith("/download/") && !u.username && !u.password ? u.href : ""; } catch { return ""; }
}
export const modernId = id => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id));
export function doabUrl(value, type="source") {
  try { const u=new URL(value);return u.protocol==="https:"&&u.hostname==="directory.doabooks.org"&&!u.username&&!u.password&&u.pathname.startsWith(type==="cover"?"/bitstream/":"/handle/")?u.href:""; } catch{return "";}
}
export function libraryPath(book) {
  const kind=publicationKinds.includes(book.kind)?book.kind:book.kind==="modern"?"modern":book.kind==="audio"?"audio":"ebook";
  return (publicationKinds.includes(kind)?publicationId(book.id):kind==="modern"?modernId(book.id):validId(book.id))?"/books/read/"+kind+"/"+book.id:"/books";
}
export async function fetchBooks(kind) {
  const response = await fetch(BOOKS_BASE + "/" + (kind === "audio" ? "audiobooks-v2" : kind === "modern" ? "modern-v1" : "ebooks-v1") + ".json", {credentials:"omit", signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw Error("Catalogue unavailable");
  const data = await response.json();
  if (data.version !== (kind === "audio" ? 2 : 1) || !Array.isArray(data.books)) throw Error("Invalid catalogue");
  return data.books.filter(b => (kind === "modern" ? modernId(b.id) && doabUrl(b.source) : validId(b.id)) && typeof b.title === "string" && typeof b.author === "string" && (kind !== "audio" || Number.isInteger(b.chapter_count) && b.chapter_count>0));
}
export async function fetchAudioChapters(id) {
  if(!validId(id)) throw Error("Invalid audiobook");
  const r=await fetch(BOOKS_BASE+"/chapters/"+id+".json",{credentials:"omit",signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error("Chapters unavailable");
  const d=await r.json();if(d.version!==1||String(d.id)!==String(id)||!Array.isArray(d.chapters))throw Error("Invalid chapters");
  const chapters=d.chapters.filter(c=>typeof c.title==="string"&&archiveUrl(c.url));if(!chapters.length)throw Error("No playable chapters");return chapters;
}
export function localRead(key, fallback) {
  try { return JSON.parse(localStorage.getItem("xerobooks:" + key)) ?? fallback; } catch { return fallback; }
}
export function localWrite(key, value) {
  try { localStorage.setItem("xerobooks:" + key, JSON.stringify(value)); } catch {}
}
export function filterBooks(rows, query, genre, author) {
  const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter(b=>(!genre || b.genres?.includes(genre)) && (!author || b.author===author) && words.every(w=>(b.title+" "+b.author+" "+(b.genres||[]).join(" ")).toLowerCase().includes(w)));
}
export function splitText(text, max=5500) {
  const pages=[];let page="";
  for (const paragraph of text.replace(/\r\n/g,"\n").split(/\n\s*\n/)) {
    if (page && page.length+paragraph.length>max) {pages.push(page);page="";}
    page+=(page?"\n\n":"")+paragraph;
  }
  if(page)pages.push(page);
  return pages;
}
export const publicationKinds=["comics","manga","magazines","google"];
export const publicationId=id=>/^[A-Za-z0-9._-]{1,120}$/.test(String(id))&&id!=="."&&id!=="..";
export function publicationSource(b){
 try{const u=new URL(b.source);if(u.protocol!=="https:"||u.username||u.password)return "";if(b.kind==="google")return u.hostname==="books.google.com"&&u.pathname==="/books"?u.href:"";return u.hostname==="archive.org"&&u.pathname==="/details/"+b.id?u.href:"";}catch{return "";}
}
export function publicationCover(b){try{const u=new URL(b.cover);return u.protocol==="https:"&&["archive.org","books.google.com","books.googleusercontent.com"].includes(u.hostname)&&!u.username&&!u.password?u.href:"";}catch{return "";}}
export async function fetchPublications(kind){
 if(!publicationKinds.includes(kind))throw Error("Invalid publication type");
 const r=await fetch(BOOKS_BASE+"/"+kind+"-v1.json",{credentials:"omit",signal:AbortSignal.timeout(15000)});
 if(kind==="google"&&r.status===404)return [];
 if(!r.ok)throw Error("Publication catalogue unavailable");
 const d=await r.json();if(d.version!==1||!Array.isArray(d.books))throw Error("Invalid publication index");
 return d.books.map(b=>({...b,kind})).filter(b=>publicationId(b.id)&&typeof b.title==="string"&&typeof b.author==="string"&&publicationSource(b)&&(b.kind!=="google"||(b.access==="full"&&b.embeddable===true)));
}
export function seriesName(b){
 if(b.series)return b.series;
 const m=b.title?.match(/^(.{3,100}?)[,:\s]+(?:volume|vol\.|book|part|issue)\s+(?:[0-9]+|[IVXLCDM]+)\b/i);
 return m?m[1].trim():"";
}

export async function fetchGoogleSearch(params){
 const r=await fetch(BOOKS_BASE+"/google-search.php?"+new URLSearchParams(params),{credentials:"omit",signal:AbortSignal.timeout(18000)});
 const d=await r.json();if(!r.ok)throw Error(typeof d.error==="string"?d.error:"Google Books temporarily unavailable");
 if(d.version!==1||!Array.isArray(d.books))throw Error("Invalid search response");
 return d.books.map(b=>({...b,kind:"google"})).filter(b=>publicationId(b.id)&&typeof b.title==="string"&&typeof b.author==="string"&&publicationSource(b)&&(b.kind!=="google"||(b.access==="full"&&b.embeddable===true)));
}
export async function fetchGoogleVolume(id){
 if(!/^[A-Za-z0-9_-]{1,120}$/.test(id))return [];
 try{const rows=await fetchPublications("google");const row=rows.find(b=>b.id===id);if(row)return [row];}catch{/* Fall back to live lookup. */}
 return fetchGoogleSearch({id});
}

