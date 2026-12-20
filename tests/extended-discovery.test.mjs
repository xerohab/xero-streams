import test from "node:test";
import assert from "node:assert/strict";
import {queueTitleBatch} from "../base44/shared/discoverySearch.ts";
import {ingestWorkerDiscovery,discoveryWorkerSettings,DISCOVERY_PAGE_LIMIT} from "../base44/shared/catalogDiscoveryScan.ts";
test("bulk title searches deduplicate, require authorization and respect queue capacity",()=>{
 let i=0;
 const batch=queueTitleBatch({authorized:true},["AEW Collision","aew collision","Ring of Honor"],new Date(),()=>String(++i));
 assert.equal(batch.queued,2);
 assert.equal(batch.patch.search_query,"AEW Collision");
 assert.equal(batch.patch.search_queue[0].query,"Ring of Honor");
 assert.equal(queueTitleBatch({authorized:true,...batch.patch},["AEW COLLISION"]).queued,0);
 assert.ok(queueTitleBatch({authorized:false},["Raw"]).error);
 assert.ok(queueTitleBatch({authorized:true,search_status:"queued",search_queue:Array.from({length:10},(_,i)=>({query:"Title "+i}))},["New title"]).full);
});
test("expanded metadata rotation continues beyond 10 and resets at 50",async()=>{
 const cfg={id:"c",enabled:true,authorized:true,next_page:10};
 const db={DiscoveryControl:{filter:async()=>[cfg],update:async(id,data)=>Object.assign(cfg,data)},Video:{list:async()=>[]},Series:{list:async()=>[]},DiscoveryCandidate:{list:async()=>[],bulkCreate:async()=>{}}};
 const now=new Date("2026-12-20T15:00:00Z");
 assert.equal(DISCOVERY_PAGE_LIMIT,50);
 await ingestWorkerDiscovery(db,[[],[],[],[]],10,now);
 assert.equal(cfg.next_page,11);
 cfg.next_page=50;cfg.last_success="";cfg.last_attempt="";
 assert.equal((await discoveryWorkerSettings(db,now)).page,50);
 await ingestWorkerDiscovery(db,[[],[],[],[]],50,now);
 assert.equal(cfg.next_page,1);
});
