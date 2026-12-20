import test from 'node:test';
import assert from 'node:assert/strict';
import {approvalQueue,ingestApproved} from '../base44/shared/approvedImport.ts';
function mock(row){
 const data={DiscoveryControl:[{id:'control',key:'tmdb',authorized:true}],DiscoveryCandidate:[row],Video:[],Series:[],Franchise:[],LicensedEmbedSource:[]};
 const match=(r,q)=>Object.entries(q).every(([k,v])=>v?.$in?v.$in.includes(r[k]):r[k]===v);
 let n=0;
 const db=Object.fromEntries(Object.entries(data).map(([k,arr])=>[k,{
 list:async()=>arr,filter:async q=>arr.filter(r=>match(r,q)),
 create:async d=>{const r={...d,id:'record'+(++n)};arr.push(r);return r;},
 bulkCreate:async ds=>{for(const d of ds)arr.push({...d,id:'record'+(++n)});},
 update:async(id,d)=>Object.assign(arr.find(r=>r.id===id),d)
 }]));
 return {db,data};
}
const candidate=(kind,id)=>({id:'c',source:'tmdb',external_id:id,kind,title:'Example',year:2020,status:'approved',auto_import_authorized:true,auto_import_by:'admin'});
test('approval queue never imports pending or unlicensed titles',async()=>{
 const {db,data}=mock({...candidate('movie',1),auto_import_authorized:false});
 data.DiscoveryCandidate.push({...candidate('movie',2),status:'pending'});
 assert.deepEqual(await approvalQueue(db),{jobs:[]});
 assert.equal((await ingestApproved(db,{id:'c'})).status,'ignored');
});
test('approved movie creates metadata plus a verified embed and publishes only released content',async()=>{
 const {db,data}=mock(candidate('movie',1));
 const job={id:'c',detail:{id:1,adult:false,title:'Example',release_date:'2020-01-01',poster_path:'/poster.jpg',overview:'Description'}};
 assert.equal((await ingestApproved(db,job)).status,'added');
 assert.equal(data.Video[0].coming_soon,false);assert.equal(data.Video[0].has_external_playback,true);assert.equal(data.LicensedEmbedSource[0].tmdb_id,1);
 assert.equal((await ingestApproved(db,job)).status,'ignored');assert.equal(data.Video.length,1);
});
test('future movie remains coming soon',async()=>{
 const {db,data}=mock(candidate('movie',1));
 await ingestApproved(db,{id:'c',detail:{id:1,adult:false,title:'Example',release_date:'2099-01-01'}});
 assert.equal(data.Video[0].coming_soon,true);
});
test('series imports episodes in bounded batches and preserves existing hosted episodes',async()=>{
 const {db,data}=mock(candidate('tv',2));
 data.Series.push({id:'s',title:'Example',tmdb_id:2});
 data.Video.push({id:'old',series_id:'s',season_number:1,episode_number:1,video_url:'https://example.test/owned.mp4'});
 const detail={id:2,adult:false,name:'Example',first_air_date:'2020-01-01',seasons:[{season_number:1}]};
 const season={season_number:1,episodes:Array.from({length:17},(_,i)=>({id:i+10,season_number:1,episode_number:i+1,name:'Ep '+(i+1),air_date:'2020-01-01'}))};
 assert.equal((await ingestApproved(db,{id:'c',detail,season})).status,'progress');
 assert.equal(data.Video.length,15);assert.equal(data.LicensedEmbedSource.length,14);
 assert.equal((await ingestApproved(db,{id:'c',detail,season})).status,'added');
 assert.equal(data.Franchise.length,1);assert.equal(data.Series[0].franchise_id,data.Franchise[0].id);assert.equal(data.Video.length,17);assert.equal(data.LicensedEmbedSource.length,16);assert.equal(data.Video[0].video_url,'https://example.test/owned.mp4');
});

test('queue returns a single bounded job per worker tick',async()=>{
 const {db,data}=mock(candidate('movie',1));
 data.DiscoveryCandidate.push({...candidate('movie',2),id:'second'});
 assert.equal((await approvalQueue(db)).jobs.length,1);
});

test('completed authorized series is requeued daily, not on every tick',async()=>{
 const {db,data}=mock({...candidate('tv',2),status:'added',catalog_id:'series',import_season:4,import_updated:'2020-01-01T00:00:00Z'});
 const result=await approvalQueue(db);
 assert.equal(result.jobs[0].season,3);assert.equal(data.DiscoveryCandidate[0].status,'approved');
});
test('WWE recent season uses an independent cursor without resetting backfill',async()=>{
 const {db,data}=mock({...candidate('tv',4656),title:'Raw',wwe:true,import_season:2,import_episode:5});
 data.DiscoveryControl[0].wwe_auto=true;data.DiscoveryControl[0].wwe_scan_after='2099-01-01';
 const job=(await approvalQueue(db)).jobs[0];assert.equal(job.season,999);
 const detail={id:4656,adult:false,name:'Raw',seasons:[{season_number:1},{season_number:34}]};
 await ingestApproved(db,{id:'c',detail});assert.equal(data.DiscoveryCandidate[0].wwe_refresh_season,34);
 assert.equal((await approvalQueue(db)).jobs[0].season,34);
 await ingestApproved(db,{id:'c',detail,season:{season_number:34,episodes:[{id:1,season_number:34,episode_number:1,name:'Raw',air_date:'2026-01-01'}]}});
 assert.equal(data.DiscoveryCandidate[0].import_season,2);assert.equal(data.DiscoveryCandidate[0].import_episode,5);assert.equal(data.DiscoveryCandidate[0].wwe_refresh,false);
 assert.equal(data.Franchise.find(f=>f.title==='WWE Monday Night Raw').parent_id,data.Franchise.find(f=>f.title==='Wrestling').id);
});
test('fast mode chooses three distinct TV jobs and one movie, retaining a latest-season slot',async()=>{
 const {db,data}=mock({...candidate('tv',4656),title:'Raw'});
 data.DiscoveryControl[0].import_speed='fast';
 for(let i=1;i<=5;i++)data.DiscoveryCandidate.push({...candidate('tv',i),id:'tv'+i,title:'TV '+i});
 data.DiscoveryCandidate.push({...candidate('movie',11),id:'movie'});
 const result=await approvalQueue(db);
 assert.equal(result.jobs.filter(j=>j.kind==='tv').length,3);
 assert.equal(result.jobs.filter(j=>j.kind==='movie').length,1);
 assert.equal(new Set(result.jobs.map(x=>x.id)).size,4);
 assert.equal(result.jobs.find(x=>x.tmdb_id===4656).season,999);
});
test('fast episode batch imports up to 25 and preserves continuation cursor',async()=>{
 const {db,data}=mock(candidate('tv',2));
 data.DiscoveryControl[0].import_speed='fast';
 const detail={id:2,adult:false,name:'Example',first_air_date:'2020-01-01',seasons:[{season_number:1}]};
 const season={season_number:1,episodes:Array.from({length:31},(_,i)=>({id:i+10,season_number:1,episode_number:i+1,name:'Ep '+(i+1),air_date:'2020-01-01'}))};
 const a=await ingestApproved(db,{id:'c',detail,season});
 assert.equal(a.created,25);
 assert.equal(data.DiscoveryCandidate[0].import_episode,25);
 assert.equal(data.LicensedEmbedSource.length,25);
 assert.equal((await ingestApproved(db,{id:'c',detail,season})).created,6);
 assert.equal(data.Video.length,31);
});
