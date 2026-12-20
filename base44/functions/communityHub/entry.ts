import {createClientFromRequest} from 'npm:@base44/sdk@0.8.52';
import {verifyProfileAccess} from '../../shared/profileAccess.ts';
const json=(body:any,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const clean=(v:unknown,n:number)=>typeof v==='string'?v.trim().slice(0,n):'';
const id=(v:unknown)=>typeof v==='string'&&v.length>0&&v.length<=256;
const first=async(e:any,f:any)=>(await e.filter(f,'id',2))[0];
export default async function(req:Request){
 try{
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 const base=createClientFromRequest(req),u=await base.auth.me().catch(()=>null),db=base.asServiceRole.entities,b=await req.json();
 if(!u?.id||u.is_banned)return json({error:'Sign in required'},401);
 const admin=u.role==='admin',a=b.action;
 if(a==='moderation'||a==='moderate'||a==='createPoll'||a==='closePoll'){
  if(!admin)return json({error:'Forbidden'},403);
  if(a==='moderation')return json({profiles:await db.CommunityProfile.filter({visible:true},'-updated_date',100),comments:await db.EpisodeDiscussion.filter({status:{$in:['pending','approved']}},'-created_date',100),polls:await db.CommunityPoll.list('-created_date',50)});
  if(a==='moderate'){
   if(!id(b.id)||!['profile','comment'].includes(b.kind)||typeof b.approve!=='boolean')return json({error:'Invalid review'},400);
   if(b.kind==='profile')await db.CommunityProfile.update(b.id,b.approve?{approved:true}:{approved:false,visible:false});
   else await db.EpisodeDiscussion.update(b.id,{status:b.approve?'approved':'hidden'});
   return json({ok:true});
  }
  if(a==='closePoll'){if(!id(b.id))return json({error:'Invalid poll'},400);await db.CommunityPoll.update(b.id,{closed:true});return json({ok:true});}
  const question=clean(b.question,180),options=Array.isArray(b.options)?b.options.map((x:unknown)=>clean(x,80)).filter(Boolean):[],end=Date.parse(b.closes_at);
  if(!question||options.length<2||options.length>6||new Set(options.map((x:string)=>x.toLowerCase())).size!==options.length||!Number.isFinite(end)||end<=Date.now()||end>Date.now()+90*86400000)return json({error:'Enter 2–6 unique options and a closing date within 90 days'},400);
  await db.CommunityPoll.create({question,options,closes_at:new Date(end).toISOString(),closed:false});return json({ok:true});
 }
 if(!id(b.profile_id))return json({error:'Select an unlocked adult profile'},403);
 const profile=await first(db.ViewingProfile,{id:b.profile_id,user_id:u.id});
 if(!profile||profile.is_kids||!(await verifyProfileAccess(db,u.id,profile.id,b.access_token)))return json({error:'Unlock a non-kids profile'},403);
 const scope={user_id:u.id,profile_id:profile.id};
 const mine=await first(db.CommunityProfile,scope);
 const isPublic=(p:any)=>p?.visible===true&&p?.approved===true;
 if(a==='profileSave'){
  if(typeof b.visible!=='boolean')return json({error:'Invalid visibility'},400);
  const alias=clean(b.alias,40),bio=clean(b.bio,300);
  if(b.visible&&alias.length<2)return json({error:'Enter a public alias'},400);
  const data={...scope,alias,bio,visible:b.visible,approved:!!(mine?.approved&&mine.alias===alias&&mine.bio===bio&&b.visible)};
  if(mine)await db.CommunityProfile.update(mine.id,data);else await db.CommunityProfile.create(data);return json({ok:true});
 }
 const publicProfiles=async()=>{const rows=await db.CommunityProfile.filter({visible:true,approved:true},'-updated_date',100);return rows.map(p=>({id:p.id,alias:p.alias,bio:p.bio}));};
 if(a==='hub'){
  const polls=await db.CommunityPoll.list('-created_date',50),ids=polls.map(p=>p.id);
  const votes=ids.length?await db.CommunityPollVote.filter({poll_id:{$in:ids}},'created_date',10000):[];
  return json({mine:mine?{alias:mine.alias,bio:mine.bio,visible:mine.visible,approved:mine.approved}:null,profiles:await publicProfiles(),polls:polls.map(p=>{
   const counts=p.options.map(()=>0),seen=new Set();let choice=null;
   for(const v of votes){if(v.poll_id!==p.id||seen.has(v.user_id)||!Number.isInteger(v.choice)||v.choice<0||v.choice>=counts.length)continue;seen.add(v.user_id);counts[v.choice]++;if(v.user_id===u.id)choice=v.choice;}
   return {id:p.id,question:p.question,options:p.options,counts,choice,closed:p.closed||Date.parse(p.closes_at)<=Date.now(),closes_at:p.closes_at};
  })});
 }
 if(a==='vote'){
  if(!id(b.poll_id)||!Number.isInteger(b.choice))return json({error:'Invalid vote'},400);
  const p=await first(db.CommunityPoll,{id:b.poll_id});
  if(!p||p.closed||Date.parse(p.closes_at)<=Date.now()||b.choice<0||b.choice>=p.options.length)return json({error:'Poll closed or invalid choice'},400);
  const old=await first(db.CommunityPollVote,{poll_id:p.id,user_id:u.id});
  if(old)return json({error:'You have already voted'},409);
  await db.CommunityPollVote.create({poll_id:p.id,user_id:u.id,choice:b.choice});return json({ok:true});
 }
 if(a==='discussion'||a==='post'){
  if(!id(b.video_id))return json({error:'Invalid episode'},400);
  const v=await first(db.Video,{id:b.video_id});
  const parent=v?.series_id?await first(db.Series,{id:v.series_id}):null;
  if(!v||v.is_adult||v.coming_soon||!parent||parent.is_adult)return json({error:'Episode unavailable'},404);
  if(a==='post'){
   if(!isPublic(mine))return json({error:'An approved public community profile is required'},403);
   const body=clean(b.body,1500);if(!body)return json({error:'Enter a comment'},400);
   const recent=await db.EpisodeDiscussion.filter({...scope,created_date:{$gte:new Date(Date.now()-60000).toISOString()}},'-created_date',5);
   if(recent.length>=3)return json({error:'Please slow down'},429);
   await db.EpisodeDiscussion.create({...scope,public_profile_id:mine.id,video_id:v.id,body,spoiler:b.spoiler!==false,status:'pending'});
   return json({ok:true});
  }
  const rows=await db.EpisodeDiscussion.filter({video_id:v.id,status:'approved'},'-created_date',100);
  const ids=[...new Set(rows.map(r=>r.public_profile_id))],people=ids.length?await db.CommunityProfile.filter({id:{$in:ids},visible:true,approved:true},'id',100):[];
  return json({comments:rows.filter(r=>people.some(p=>p.id===r.public_profile_id)).map(r=>({id:r.id,alias:people.find(p=>p.id===r.public_profile_id).alias,body:r.body,spoiler:r.spoiler,created_date:r.created_date,own:r.user_id===u.id})),canPost:isPublic(mine)});
 }
 if(a==='deleteComment'){
  if(!id(b.id))return json({error:'Invalid comment'},400);
  const c=await first(db.EpisodeDiscussion,{id:b.id,...scope});
  if(!c)return json({error:'Not found'},404);
  await db.EpisodeDiscussion.update(c.id,{status:'hidden'});return json({ok:true});
 }
 return json({error:'Unknown action'},400);
 }catch{return json({error:'Community service unavailable'},500);}
}
