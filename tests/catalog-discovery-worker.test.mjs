import test from 'node:test';
import assert from 'node:assert/strict';
import {ingestWorkerAnime,ingestWorkerDiscovery,discoveryWorkerSettings} from '../base44/shared/catalogDiscoveryScan.ts';
test('authorized worker discovers and saves missing metadata in a batch, excluding existing titles',async()=>{
 const cfg={id:'control',enabled:true,authorized:true,next_page:2},records=[];
 const db={DiscoveryControl:{filter:async()=>[cfg],update:async(id,data)=>Object.assign(cfg,data)},Video:{list:async()=>[{id:'v',title:'Existing',release_year:2026}]},Series:{list:async()=>[]},DiscoveryCandidate:{list:async()=>records,bulkCreate:async rows=>{records.push(...rows.map((r,i)=>({...r,id:String(i)})))}}};
 assert.deepEqual(await discoveryWorkerSettings(db),{enabled:true,due:true,page:2});
 const movie=(id,title)=>({id,title,adult:false,release_date:'2026-01-01'});
 assert.deepEqual(await ingestWorkerDiscovery(db,[[movie(1,'Existing'),movie(2,'New')],[],[movie(2,'New')],[]],2),{status:'ok',added:1,existing:1});
 assert.equal(records.length,1);assert.equal(records[0].status,'pending');assert.equal(cfg.next_page,3);
 assert.deepEqual(await ingestWorkerDiscovery(db,[[],[],[],[]],3),{status:'recently_scanned'});
});
test('worker cannot ingest disabled or unauthorized catalogue data',async()=>{
 const db={DiscoveryControl:{filter:async()=>[{id:'c',enabled:true,authorized:false}]}};
 assert.deepEqual(await ingestWorkerDiscovery(db,[[],[],[],[]],1),{status:'disabled'});
});

test('anime metadata ingest filters non-Japanese animation and never approves playback',async()=>{
 const cfg={id:'control',key:'tmdb',authorized:true},records=[];
 const db={DiscoveryControl:{filter:async()=>[cfg]},Video:{list:async()=>[]},Series:{list:async()=>[]},DiscoveryCandidate:{list:async()=>records,bulkCreate:async rows=>records.push(...rows)}};
 const a={id:1,title:'Anime film',adult:false,original_language:'ja',genre_ids:[16]},b={...a,id:2,title:'Other',original_language:'en'};
 const result=await ingestWorkerAnime(db,[[a,b],[]]);
 assert.equal(result.added,1);assert.equal(records[0].anime,true);assert.equal(records[0].status,'pending');assert.equal(records[0].auto_import_authorized,undefined);
});
