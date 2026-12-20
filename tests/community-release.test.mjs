import test from 'node:test';
import assert from 'node:assert/strict';
import {publishDue} from '../base44/shared/scheduledPublishing.ts';
import community from '../base44/functions/communityHub/entry.ts';
import release from '../base44/functions/releaseManager/entry.ts';
const req=body=>new Request('https://example.test',{method:'POST',body:JSON.stringify(body)});
test('scheduled publishing only updates explicitly due, coming soon, protected titles',async()=>{
 const now=new Date('2026-12-20T12:00:00Z'),changes=[],jobs=[];
 const db={ScheduledRelease:{filter:async(f)=>{assert.equal(f.status,'scheduled');return [{id:'a',video_id:'v',publish_at:'2026-12-20T11:00:00Z'},{id:'b',video_id:'bad',publish_at:'2026-12-20T11:00:00Z'},{id:'c',video_id:'future',publish_at:'2026-12-21T11:00:00Z'}]},update:async(id,data)=>jobs.push([id,data])},Video:{filter:async({id})=>[{id,coming_soon:true}],update:async(id,data)=>changes.push([id,data])},ProtectedMediaSource:{filter:async({video_id})=>video_id==='v'?[{video_url:'https://example.test/ok.mp4'}]:[]}};
 assert.deepEqual(await publishDue(db,now),{published:1,blocked:1});assert.equal(changes.length,1);assert.equal(changes[0][0],'v');assert.equal(changes[0][1].coming_soon,false);assert.equal(jobs.find(x=>x[0]==='b')[1].status,'blocked');
});
test('non-admin cannot moderate community or run release/import operations',async()=>{
 globalThis.__testClient={auth:{me:async()=>({id:'viewer',role:'user'})},asServiceRole:{entities:{}}};
 assert.equal((await community(req({action:'moderation'}))).status,403);
 assert.equal((await release(req({action:'runDue'}))).status,403);
});
test('kids cannot get community access',async()=>{
 globalThis.__testClient={auth:{me:async()=>({id:'viewer',role:'user'})},asServiceRole:{entities:{ViewingProfile:{filter:async()=>[{id:'kid',is_kids:true}]}}}};
 assert.equal((await community(req({action:'hub',profile_id:'kid'}))).status,403);
});
test('import requires explicit distribution rights and rejects external URLs before any network call',async()=>{
 globalThis.__testClient={auth:{me:async()=>({id:'admin',role:'admin'})},asServiceRole:{entities:{}}};
 assert.equal((await release(req({action:'import',urls:['https://example.com/a.mp4']}))).status,400);
 const r=await release(req({action:'import',authorized:true,urls:['https://example.com/a.mp4','https://vids2.hab-lounge.com/movies/a.mkv']}));
 assert.equal(r.status,200);assert.deepEqual((await r.json()).results.map(x=>x.status),['skipped','skipped']);
});
