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
  const response = await fetch(BOOKS_BASE + "/" + (kind === "audio" ? "audiobooks" : kind === "modern" ? "modern" : "ebooks") + "-v1.json", {credentials:"omit", signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw Error("Catalogue unavailable");
  const data = await response.json();
  if (data.version !== 1 || !Array.isArray(data.books)) throw Error("Invalid catalogue");
  return data.books.filter(b => (kind === "modern" ? modernId(b.id) && doabUrl(b.source) : validId(b.id)) && typeof b.title === "string" && typeof b.author === "string" && (kind !== "audio" || Array.isArray(b.chapters) && b.chapters.some(c => archiveUrl(c.url))));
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
