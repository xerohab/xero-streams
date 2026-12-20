import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
export default async function(req: Request) {
 try {
  const base = createClientFromRequest(req);
  const db = base.asServiceRole.entities;
  const body = await req.json().catch(()=>({}));
  const action = body.action;
  const user = await base.auth.me().catch(()=>null);
  if(action !== 'rankings' && !user) return Response.json({error:'Sign in required'},{status:401});
  if(action === 'rankings'){
   const cutoff = new Date(Date.now()-7*86400000).toISOString();
   const sessions = await db.ViewingSession.filter({started_at:{$gte:cutoff}},'-started_at',5000);
   const scores = new Map<string,number>();
   for(const s of sessions) if(s.video_id && s.accumulated_watch_seconds>0) scores.set(s.video_id,(scores.get(s.video_id)||0)+s.accumulated_watch_seconds);
   const ids = [...scores.keys()];
   const videos = ids.length ? await db.Video.filter({id:{$in:ids}},'-created_date',5000):[];
   const totals = new Map<string,number>();
   for(const v of videos) if(!v.is_adult && !v.coming_soon && (v.has_playback||v.video_url||v.has_external_playback) && v.content_type!=='book'){
    const key = v.series_id?'series:'+v.series_id:'video:'+v.id;
    totals.set(key,(totals.get(key)||0)+(scores.get(v.id)||0));
   }
   return Response.json({rankings:[...totals].sort((a,b)=>b[1]-a[1]).slice(0,100).map(([key])=>({key}))});
  }
  if(action==='requestStatus'){
   if(user?.role!=='admin'||user.is_banned) return Response.json({error:'Forbidden'},{status:403});
   const status=body.status;
   if(typeof body.id!=='string'||!['pending','approved','processing','fulfilled','declined'].includes(status))return Response.json({error:'Invalid request status'},{status:400});
   const record=(await db.ContentRequest.filter({id:body.id},'id',1))[0];
   if(!record)return Response.json({error:'Request not found'},{status:404});
   if(record.status==='fulfilled')return Response.json({error:'Request is already fulfilled'},{status:409});
   const update={status,fulfilled_content_type:undefined,fulfilled_content_id:''};
   if(status==='fulfilled'&&body.link){
    const type=body.link.type, id=body.link.id, entity=({video:'Video',series:'Series',franchise:'Franchise'})[type];
    if(!['video','series','franchise'].includes(type)||!entity||typeof id!=='string')return Response.json({error:'Invalid catalogue item'},{status:400});
    const item=(await db[entity].filter({id},'id',1))[0];
    if(!item||item.is_adult||item.coming_soon||item.content_type==='book'||(type==='video'&&!item.has_playback&&!item.video_url&&!item.has_external_playback))return Response.json({error:'Catalogue item is not available'},{status:400});
    await db[entity].update(id,{is_requested:true});
    Object.assign(update,{fulfilled_content_type:type,fulfilled_content_id:id});
   }
   await db.ContentRequest.update(record.id,update);
   let notified=false;
   if(status==='fulfilled'){
    try{const recipient=(await db.User.filter({id:record.user_id},'id',1))[0];
      if(recipient?.email){const route=update.fulfilled_content_type==='series'?'/series':update.fulfilled_content_type==='franchise'?'/franchise':'/watch';const url=update.fulfilled_content_id?'******'+route+'?id='+encodeURIComponent(update.fulfilled_content_id):'******';await base.asServiceRole.integrations.Core.SendEmail({to:recipient.email,subject:'Your XeroStreams request is available',body:'Your requested title "'+record.title+'" is now available. View it here: '+url});notified=true;}
    }catch{ /* status and link are saved even if the notification fails */ }
   }
   return Response.json({ok:true,notified});
  }
  if(action==='votes'){
   const requests=await db.ContentRequest.filter({status:{$in:['pending','approved','processing']}},'-created_date',100);
   const ids=requests.map(r=>r.id);
   const votes=ids.length?await db.RequestVote.filter({request_id:{$in:ids}},'-created_date',5000):[];
   return Response.json({requests:requests.map(r=>({id:r.id,title:r.title,status:r.status,count:new Set(votes.filter(v=>v.request_id===r.id).map(v=>v.user_id)).size})).sort((a,b)=>b.count-a.count)});
  }
  return Response.json({error:'Unknown action'},{status:400});
 } catch(e){return Response.json({error:'Community data unavailable'},{status:500});}
}
