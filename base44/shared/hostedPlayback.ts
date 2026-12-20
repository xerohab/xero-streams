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
