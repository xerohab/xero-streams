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

test('search job returns catalogue metadata only and preserves an already approved candidate',async()=>{
 const {workerSearchResult}=await import('../base44/shared/catalogDiscoveryScan.ts');
 const cfg={id:'control',authorized:true,search_status:'queued',search_id:'job'},records=[{id:'one',source:'tmdb',kind:'tv',external_id:1434,status:'approved',auto_import_authorized:true}];
 const db={DiscoveryControl:{filter:async()=>[cfg],update:async(id,data)=>Object.assign(cfg,data)},Video:{list:async()=>[]},Series:{list:async()=>[{id:'series',title:'Family Guy',tmdb_id:1434}]},DiscoveryCandidate:{list:async()=>records,bulkCreate:async rows=>records.push(...rows)}};
 assert.deepEqual(await workerSearchResult(db,{id:'wrong',lists:[[],[]]}),{status:'ignored'});
 const result=await workerSearchResult(db,{id:'job',lists:[[{id:123,title:'Family Film',adult:false}],[{id:1434,name:'Family Guy',adult:false}]]});
 assert.equal(result.status,'complete');assert.equal(cfg.search_count,2);assert.equal(records[0].status,'approved');assert.equal(records[1].status,'pending');assert.equal(records[1].auto_import_authorized,undefined);
});
test('manual scan request overrides daily cadence and is consumed by successful ingest',async()=>{
 const cfg={id:'control',enabled:true,authorized:true,next_page:2,last_success:'2026-12-20T12:00:00Z',last_attempt:'2026-12-20T12:00:00Z',scan_requested_at:'2026-12-20T13:00:00Z'};
 const db={DiscoveryControl:{filter:async()=>[cfg],update:async(id,data)=>Object.assign(cfg,data)},Video:{list:async()=>[]},Series:{list:async()=>[]},DiscoveryCandidate:{list:async()=>[],bulkCreate:async()=>{}}};
 const now=new Date('2026-12-20T13:01:00Z');
 assert.equal((await discoveryWorkerSettings(db,now)).due,true);
 assert.equal((await ingestWorkerDiscovery(db,[[],[],[],[]],2,now)).status,'ok');
 assert.equal((await discoveryWorkerSettings(db,now)).due,false);
});
test('blanket owner authorization auto-approves new metadata but preserves skipped titles',async()=>{
 const cfg={id:'control',enabled:true,authorized:true,auto_all:true,next_page:1},records=[{id:'skip',source:'tmdb',kind:'movie',external_id:3,status:'skipped'}];
 const db={DiscoveryControl:{filter:async()=>[cfg],update:async(id,data)=>Object.assign(cfg,data)},Video:{list:async()=>[]},Series:{list:async()=>[]},DiscoveryCandidate:{list:async()=>records,bulkCreate:async rows=>records.push(...rows)}};
 const movie=(id,title)=>({id,title,adult:false});
 await ingestWorkerDiscovery(db,[[movie(1,'Film'),movie(3,'Skipped')],[],[],[]],1);
 assert.equal(records[0].status,'skipped');assert.equal(records[1].status,'approved');assert.equal(records[1].auto_import_authorized,true);
});
test('discovery search matches accent variants, retains results by ID, and advances separate queued searches',async()=>{
 const {discoveryRegex,searchFilters,searchTerms,nextSearchState,searchState}=await import('../base44/shared/discoverySearch.ts');
 assert.match('Pokémon Horizons',new RegExp(discoveryRegex('Pokemon'),'i'));
 assert.ok(searchTerms('Marvel').includes('Avengers'));
 const cfg={search_id:'job',search_query:'Marvel',search_status:'queued',search_queue:[{id:'next',query:'Pokemon',requested_at:'2026-12-20'}]};
 const update=nextSearchState(cfg,'job','complete',[{kind:'movie',external_id:128},{kind:'movie',external_id:128},{kind:'tv',external_id:24}]);
 assert.equal(update.search_query,'Pokemon');assert.equal(update.search_history[0].count,2);
 const current={...cfg,...update};
 assert.equal(searchState(current,'MARVEL').count,2);
 assert.ok(searchFilters(current,'Marvel').some(f=>f.external_id?.$in?.includes(128)));
 assert.equal(searchState(current,'Pokémon').status,'queued');
});
test('large discovery searches preserve partial match IDs until the final chunk',async()=>{
 const {nextSearchState,searchState}=await import('../base44/shared/discoverySearch.ts');
 let cfg={search_id:'job',search_query:'Marvel',search_status:'queued'};
 cfg={...cfg,...nextSearchState(cfg,'job','queued',[{kind:'movie',external_id:1}])};
 assert.equal(searchState(cfg,'Marvel').status,'queued');
 assert.deepEqual(searchState(cfg,'Marvel').movie,[1]);
 const done=nextSearchState(cfg,'job','complete',[{kind:'movie',external_id:1},{kind:'tv',external_id:2}]);
 assert.equal(done.search_history[0].count,2);
});
test('discovery only looks up candidate IDs in the current batch',async()=>{
 const cfg={id:'control',enabled:true,authorized:true,auto_all:true,next_page:1},records=[{id:'skip',source:'tmdb',kind:'movie',external_id:3,status:'skipped'}];
 let reads=0;
 const db={DiscoveryControl:{filter:async()=>[cfg],update:async(id,data)=>Object.assign(cfg,data)},Video:{list:async()=>[]},Series:{list:async()=>[]},DiscoveryCandidate:{list:async()=>{throw Error('Unexpected full candidate scan')},filter:async(q)=>{reads++;assert.deepEqual(q.external_id.$in,[1,3]);return records.filter(x=>q.external_id.$in.includes(x.external_id));},bulkCreate:async rows=>records.push(...rows)}};
 const movie=(id,title)=>({id,title,adult:false});await ingestWorkerDiscovery(db,[[movie(1,'Film'),movie(3,'Skipped')],[],[],[]],1);
 assert.equal(reads,1);assert.equal(records[0].status,'skipped');assert.equal(records[1].status,'approved');
});
