// A saved hosted source always wins over an external mapping, even if an
// availability flag is stale. Never expose a private source row to clients.
export const hasHostedUrl=(v:any)=>typeof v?.video_url==='string'&&Boolean(v.video_url.trim());
export async function hasHostedSource(db:any,v:any){
 if(v?.has_playback===true||hasHostedUrl(v))return true;
 if(!v?.id||!db.ProtectedMediaSource)return false;
 const rows=await db.ProtectedMediaSource.filter({video_id:v.id},'id',2);
 if(!Array.isArray(rows)||rows.length>1)throw Error('Conflicting hosted media sources');
 return rows.some(hasHostedUrl);
}

// Only the trusted import worker may supply these local file hints. The
// path and explicit S/E coordinates must agree with the catalogue episode.
export function localEpisodeUrl(input:any,season:number,episode:number){
 if(typeof input!=='string'||input.length>2048)return null;
 try{
  const u=new URL(input);
  if(u.protocol!=='https:'||u.hostname!=='vids2.hab-lounge.com'||u.port||u.username||u.password||u.search||u.hash||!u.pathname.startsWith('/tvshows/'))return null;
  const path=decodeURIComponent(u.pathname),name=path.split('/').at(-1)||'';
  if(!/\.mp4$/i.test(name)||path.includes('\\')||path.split('/').some(x=>x==='..'||x==='.'))return null;
  const match=name.match(/(?:^|[^a-z0-9])s(\d{1,3})[ ._-]*e(\d{1,4})(?!\d)/i);
  return match&&Number(match[1])===season&&Number(match[2])===episode?u.href:null;
 }catch{return null;}
}
export async function attachLocalEpisode(db:any,v:any,url:string){
 if(await hasHostedSource(db,v))return false;
 if(!db.ProtectedMediaSource)return false;
 const matches=await db.ProtectedMediaSource.filter({video_id:v.id},'id',2);
 if(matches.length>1)throw Error('Conflicting hosted source');
 const data={video_id:v.id,video_url:url,download_url:url,subtitles:[],source_updated_at:new Date().toISOString()};
 if(matches.length===1){if(matches[0].video_url)return false;await db.ProtectedMediaSource.update(matches[0].id,data);}
 else await db.ProtectedMediaSource.create(data);
 const saved=await db.ProtectedMediaSource.filter({video_id:v.id},'id',2);
 if(saved.length!==1||saved[0].video_url!==url)throw Error('Hosted source not verified');
 const mappings=await db.LicensedEmbedSource.filter({video_id:v.id},'id',2);
 for(const m of mappings)if(m.enabled===true)await db.LicensedEmbedSource.update(m.id,{enabled:false});
 await db.Video.update(v.id,{has_playback:true,has_external_playback:false,coming_soon:false});
 return true;
}
