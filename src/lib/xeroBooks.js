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
  const kind=book.kind==="modern"?"modern":book.kind==="audio"?"audio":"ebook";
  return (kind==="modern"?modernId(book.id):validId(book.id))?"/books/read/"+kind+"/"+book.id:"/books";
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
