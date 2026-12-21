import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../base44/functions/guestPlayback/entry.ts';
test('guest playback only resolves public free available titles',async()=>{
 let user=null;const video={id:'v'},source={video_url:'https://example.test/media'};
 globalThis.__testClient={auth:{me:async()=>user},asServiceRole:{entities:{Video:{filter:async()=>[video]},ProtectedMediaSource:{filter:async()=>[source]},Series:{filter:async()=>[{is_adult:true}]}}}};
 const call=()=>handler(new Request('https://example.test',{method:'POST',body:JSON.stringify({video_id:'v'})}));
 assert.equal((await (await call()).json()).source,source.video_url);
 for(const flag of ['is_adult','is_for_sale','coming_soon']){video[flag]=true;assert.equal((await call()).status,404);delete video[flag];}
 video.series_id='parent';assert.equal((await call()).status,404);delete video.series_id;
 user={id:'u'};assert.equal((await call()).status,403);
});
test('a hosted source takes precedence over a valid external mapping',async()=>{
 const v={id:'v',has_external_playback:true},m={provider:'framextv',tmdb_id:10,season:0,episode:0,authorized:true,enabled:true};
 let sources=[{video_url:'https://vids2.hab-lounge.com/tvshows/example.mp4'}];
 globalThis.__testClient={auth:{me:async()=>null},asServiceRole:{entities:{Video:{filter:async()=>[v]},ProtectedMediaSource:{filter:async()=>sources},LicensedEmbedSource:{filter:async()=>[m]}}}};
 const call=async()=>await (await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify({video_id:'v'})}))).json();
 assert.equal((await call()).embed,undefined);assert.equal((await call()).source,sources[0].video_url);
 sources=[];assert.equal((await call()).embed.tmdb_id,10);
 v.has_playback=true;assert.equal((await call()).embed,undefined);
});

test('explicit movie alternatives coexist with hosted playback without changing the source',async()=>{
 const v={id:'v',content_type:'movie',has_playback:true,has_external_playback:true,alternate_external_playback:true};
 const local={video_url:'https://example.test/owned.mp4'},mapping={provider:'framextv',tmdb_id:10,season:0,episode:0,authorized:true,enabled:true};
 globalThis.__testClient={auth:{me:async()=>null},asServiceRole:{entities:{Video:{filter:async()=>[v]},ProtectedMediaSource:{filter:async()=>[local]},LicensedEmbedSource:{filter:async()=>[mapping]}}}};
 const response=await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify({video_id:'v'})}));
 const data=await response.json();assert.equal(data.source,local.video_url);assert.equal(data.embed.tmdb_id,10);
});

test('external lookup failure does not interrupt the hosted movie or its duplicate link',async()=>{
 const local={video_url:'https://example.test/owned.mp4'},v={id:'canonical',content_type:'movie',has_playback:true,has_external_playback:true,alternate_external_playback:true};
 globalThis.__testClient={auth:{me:async()=>null},asServiceRole:{entities:{Video:{filter:async({id})=>[id==='old'?{id:'old',duplicate_of:'canonical'}:v]},ProtectedMediaSource:{filter:async()=>[local]},LicensedEmbedSource:{filter:async()=>{throw Error('rate limit')}}}}};
 for(const id of ['canonical','old']){const res=await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify({video_id:id})}));assert.equal(res.status,200);assert.equal((await res.json()).source,local.video_url);}
});
