import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeCandidate,isExisting,discoveryScan} from '../base44/shared/catalogDiscoveryScan.ts';
import handler from '../base44/functions/catalogDiscovery/entry.ts';
const req=b=>new Request('https://example.test',{method:'POST',body:JSON.stringify(b)});
test('metadata candidates omit adult titles and streaming URLs',()=>{
 assert.equal(normalizeCandidate('movie',{id:1,title:'X',adult:true}),null);
 const row=normalizeCandidate('movie',{id:1,title:'Example',adult:false,release_date:'2026-01-02',video_url:'https://example.test/stream'});
 assert.equal(row.year,2026);assert.equal(row.video_url,undefined);
});
test('duplicate detection is normalized and handles missing release years conservatively',()=>{
 assert.equal(isExisting({title:'Amélie',year:2001},[{title:'AMELIE',release_year:2001}]),true);
 assert.equal(isExisting({title:'Title',year:2026},[{title:'Title'}]),true);
 assert.equal(isExisting({title:'Title',year:2026},[{title:'Title',release_year:1992}]),false);
});
test('automatic scanning requires explicit enable and metadata authorization',async()=>{
 const db={DiscoveryControl:{filter:async()=>[{id:'x',enabled:true,authorized:false}]}};
 assert.deepEqual(await discoveryScan(db,'fake'),{status:'disabled'});
});
test('non-admin users cannot review catalogue discovery',async()=>{
 globalThis.__testClient={auth:{me:async()=>({id:'viewer',role:'user'})},asServiceRole:{entities:{}}};
 assert.equal((await handler(req({action:'review',ids:['candidate'],status:'approved'}))).status,403);
});
