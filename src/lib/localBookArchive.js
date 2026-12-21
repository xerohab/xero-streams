const MAX=60*1024*1024, ENTRY_MAX=12*1024*1024;
export function archiveEntries(buffer){
 if(buffer.byteLength>MAX)throw Error("Archive exceeds 60 MB");
 const v=new DataView(buffer);let e=-1;
 for(let i=buffer.byteLength-22;i>=Math.max(0,buffer.byteLength-65557);i--)if(v.getUint32(i,true)===0x06054b50){e=i;break;}
 if(e<0)throw Error("Invalid ZIP archive");
 const count=v.getUint16(e+10,true);let pos=v.getUint32(e+16,true);
 if(count>2000)throw Error("Too many archive entries");
 const entries=new Map();let total=0;
 for(let i=0;i<count;i++){
  if(pos+46>buffer.byteLength||v.getUint32(pos,true)!==0x02014b50)throw Error("Invalid ZIP directory");
  const flags=v.getUint16(pos+8,true),method=v.getUint16(pos+10,true),packed=v.getUint32(pos+20,true),size=v.getUint32(pos+24,true),n=v.getUint16(pos+28,true),x=v.getUint16(pos+30,true),c=v.getUint16(pos+32,true),offset=v.getUint32(pos+42,true);
  const name=new TextDecoder().decode(new Uint8Array(buffer,pos+46,n));
  if(size>ENTRY_MAX|| (total+=size)>150*1024*1024)throw Error("Archive expansion limit exceeded");
  if(!(flags&1)&&[0,8].includes(method)&&!name.startsWith("/")&&!name.split("/").includes(".."))entries.set(name,{method,packed,size,offset});
  pos+=46+n+x+c;
 }
 return {entries,async get(name){
  const z=entries.get(name);if(!z)throw Error("Missing file in archive");
  const p=z.offset;if(p+30>buffer.byteLength||v.getUint32(p,true)!==0x04034b50)throw Error("Invalid local ZIP record");
  const start=p+30+v.getUint16(p+26,true)+v.getUint16(p+28,true);
  if(start+z.packed>buffer.byteLength)throw Error("Invalid ZIP entry size");
  const data=new Uint8Array(buffer,start,z.packed);
  if(z.method===0){if(data.byteLength!==z.size)throw Error("Invalid entry");return data;}
  if(typeof DecompressionStream==="undefined")throw Error("Archive support requires a recent browser");
  const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();let pieces=[],length=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>z.size||length>ENTRY_MAX)throw Error("Unsafe ZIP expansion");pieces.push(value)}}finally{await reader.cancel().catch(()=>{})}
  if(length!==z.size)throw Error("Invalid expanded size");const out=new Uint8Array(length);let off=0;for(const part of pieces){out.set(part,off);off+=part.length;}return out;
 }};
}
function xml(bytes){const doc=new DOMParser().parseFromString(new TextDecoder().decode(bytes),"application/xml");if(doc.querySelector("parsererror"))throw Error("Invalid EPUB XML");return doc;}
export async function readEpub(archive){
 const container=xml(await archive.get("META-INF/container.xml")),root=container.getElementsByTagNameNS("*","rootfile")[0]?.getAttribute("full-path");
 if(!root)throw Error("Missing EPUB package");const opf=xml(await archive.get(root)),items=new Map([...opf.getElementsByTagNameNS("*","item")].map(e=>[e.getAttribute("id"),e.getAttribute("href")]));
 const spine=[...opf.getElementsByTagNameNS("*","itemref")].map(e=>items.get(e.getAttribute("idref"))).filter(Boolean).slice(0,300);const chapters=[];
 for(const href of spine){
  const u=new URL(href,"https://epub.local/"+root);if(u.origin!=="https://epub.local")continue;
  const path=decodeURIComponent(u.pathname.slice(1));if(!archive.entries.has(path))continue;
  try{const doc=xml(await archive.get(path));for(const e of [...doc.getElementsByTagNameNS("*","script"),...doc.getElementsByTagNameNS("*","style")])e.remove();const body=doc.getElementsByTagNameNS("*","body")[0];const parts=body?[...body.querySelectorAll("p,h1,h2,h3,h4,li,blockquote")].map(x=>x.textContent.trim()).filter(Boolean):[];const text=parts.join("\n\n")||body?.textContent?.trim();if(text)chapters.push(text);}catch{/* Skip unreadable markup, never execute it. */}
 }
 if(!chapters.length)throw Error("No readable EPUB chapters; image-only or protected editions are not supported");
 return chapters;
}
