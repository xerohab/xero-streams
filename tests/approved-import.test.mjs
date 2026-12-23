import test from 'node:test';
import assert from 'node:assert/strict';
import {approvalQueue,ingestApproved} from '../base44/shared/approvedImport.ts';
function mock(row){
 const data={DiscoveryControl:[{id:'control',key:'tmdb',authorized:true}],DiscoveryCandidate:[row],Video:[],Series:[],Franchise:[],LicensedEmbedSource:[]};
 const match=(r,q)=>Object.entries(q).every(([k,v])=>v?.$in?v.$in.includes(r[k]):v?.$nin?!v.$nin.includes(r[k]):v?.$ne!==undefined?r[k]!==v.$ne:r[k]===v);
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
 assert.equal(data.Franchise.find(f=>f.title==='Raw').parent_id,data.Franchise.find(f=>f.title==='WWE Weekly').id);
});
test('fast mode chooses five distinct TV jobs and one movie when only one is queued, retaining a latest-season slot',async()=>{
 const {db,data}=mock({...candidate('tv',4656),title:'Raw'});
 data.DiscoveryControl[0].import_speed='fast';
 for(let i=1;i<=5;i++)data.DiscoveryCandidate.push({...candidate('tv',i),id:'tv'+i,title:'TV '+i});
 data.DiscoveryCandidate.push({...candidate('movie',11),id:'movie'});
 const result=await approvalQueue(db);
 assert.equal(result.jobs.filter(j=>j.kind==='tv').length,5);
 assert.equal(result.jobs.filter(j=>j.kind==='movie').length,1);
 assert.equal(new Set(result.jobs.map(x=>x.id)).size,6);
 assert.equal(result.jobs.find(x=>x.tmdb_id===4656).season,999);
});
test('fast episode batch imports up to 40 and preserves continuation cursor',async()=>{
 const {db,data}=mock(candidate('tv',2));
 data.DiscoveryControl[0].import_speed='fast';
 const detail={id:2,adult:false,name:'Example',first_air_date:'2020-01-01',seasons:[{season_number:1}]};
 const season={season_number:1,episodes:Array.from({length:46},(_,i)=>({id:i+10,season_number:1,episode_number:i+1,name:'Ep '+(i+1),air_date:'2020-01-01'}))};
 const a=await ingestApproved(db,{id:'c',detail,season});
 assert.equal(a.created,40);
 assert.equal(data.DiscoveryCandidate[0].import_episode,40);
 assert.equal(data.LicensedEmbedSource.length,40);
 assert.equal((await ingestApproved(db,{id:'c',detail,season})).created,6);
 assert.equal(data.Video.length,46);
});
test('fast bulk non-wrestling backfills up to 80 coordinates without overwriting hosted episodes',async()=>{
 const {db,data}=mock(candidate('tv',2));
 Object.assign(data.DiscoveryControl[0],{import_speed:'fast',auto_all:true});
 data.Series.push({id:'s',title:'Example',tmdb_id:2});
 data.Video.push({id:'old',series_id:'s',season_number:1,episode_number:1,video_url:'https://example.test/owned.mp4',has_playback:true});
 const detail={id:2,adult:false,name:'Example',first_air_date:'2020-01-01',seasons:[{season_number:1,episode_count:90}]};
 const season={season_number:1,episodes:Array.from({length:90},(_,i)=>({id:i+10,season_number:1,episode_number:i+1,name:'Ep '+(i+1),air_date:'2020-01-01'}))};
 const context={config:data.DiscoveryControl[0],candidates:data.DiscoveryCandidate};
 const a=await ingestApproved(db,{id:'c',detail,season},context);
 assert.equal(a.created,79);assert.equal(data.DiscoveryCandidate[0].import_episode,80);
 assert.equal(data.LicensedEmbedSource.length,79);assert.equal(data.Video[0].video_url,'https://example.test/owned.mp4');
 assert.equal((await ingestApproved(db,{id:'c',detail,season},context)).created,10);
 assert.equal(data.Video.length,90);assert.equal(data.LicensedEmbedSource.length,89);
});
test('legacy season backfill preserves existing episode labels even if numbers were stored incorrectly',async()=>{
 const {legacyEpisodeIndex}=await import('../base44/shared/legacyEpisodeBackfill.ts');
 const episodes=[{title:'Pilot',episode_number:1},{title:'Second',episode_number:2},{title:'Third',episode_number:3}];
 const index=legacyEpisodeIndex([{title:'Episode 1',episode_number:4},{title:'Episode 2',episode_number:4}],episodes);
 assert.deepEqual([...index.numbers.keys()],[1,2]);assert.equal(index.uncertain.length,0);
 const {db,data}=mock({...candidate('tv',2),legacy_seasons:[{season:1,series_id:'old-season'}],catalog_id:'old-season',legacy_franchise_id:'f',library_backfill:true});
 data.Series.push({id:'old-season',title:'Example Season 1',franchise_id:'f'});data.Franchise.push({id:'f',title:'Example'});
 data.Video.push({id:'legacy',series_id:'old-season',episode_number:1,title:'Pilot',has_playback:true});
 const result=await ingestApproved(db,{id:'c',detail:{id:2,adult:false,name:'Example',seasons:[{season_number:1}]},season:{season_number:1,episodes:[{id:1,season_number:1,episode_number:1,name:'Pilot',air_date:'2020-01-01'},{id:2,season_number:1,episode_number:2,name:'Second',air_date:'2020-01-02'}]}});
 assert.equal(result.created,1);assert.equal(data.Video.length,2);assert.equal(data.Video[0].id,'legacy');assert.equal(data.Video[1].series_id,'old-season');
 assert.equal(data.Video[1].season_number,1);assert.equal(data.Series.length,1);
});
test('wrestling refresh picks aired season then previous, not future season',async()=>{
 const {db,data}=mock({...candidate('tv',4656),title:'Raw',wwe:true,library_backfill:true,import_season:2,import_episode:5});
 data.DiscoveryControl[0].import_speed='fast';
 const detail={id:4656,adult:false,name:'Raw',seasons:[{season_number:1,air_date:'1993-01-11'},{season_number:33,air_date:'2025-01-01'},{season_number:34,air_date:'2026-01-01'},{season_number:35,air_date:'2099-01-01'}]};
 assert.equal((await approvalQueue(db)).jobs[0].season,999);
 await ingestApproved(db,{id:'c',detail});assert.equal(data.DiscoveryCandidate[0].wwe_refresh_season,34);
 await ingestApproved(db,{id:'c',detail,season:{season_number:34,episodes:[{id:2,season_number:34,episode_number:1,name:'2026 Raw',air_date:'2026-01-01'}]}});
 assert.equal(data.DiscoveryCandidate[0].wwe_refresh_season,33);
 await ingestApproved(db,{id:'c',detail,season:{season_number:33,episodes:[{id:3,season_number:33,episode_number:1,name:'2025 Raw',air_date:'2025-01-01'}]}});
 assert.equal(data.DiscoveryCandidate[0].wwe_refresh,false);
 assert.equal(data.DiscoveryCandidate[0].import_season,2);
});
test('trusted local video hint is attached before external source for imported episode',async()=>{
 const {db,data}=mock(candidate('tv',2));
 const rows=[];db.ProtectedMediaSource={filter:async q=>rows.filter(r=>r.video_id===q.video_id),create:async d=>{rows.push({...d,id:'source'});}};
 const detail={id:2,adult:false,name:'Example',seasons:[{season_number:1}]};
 const season={season_number:1,episodes:[{id:1,season_number:1,episode_number:1,name:'Ep 1',air_date:'2020-01-01'},{id:2,season_number:1,episode_number:2,name:'Ep 2',air_date:'2020-01-01'}]};
 const url='https://vids2.hab-lounge.com/tvshows/example/Example.S01E01.mp4';
 await ingestApproved(db,{id:'c',detail,season,local_sources:[{season:1,episode:1,url}]});
 assert.equal(data.Video[0].has_playback,true);assert.equal(data.Video[0].has_external_playback,false);assert.equal(rows[0].video_url,url);
 assert.equal(data.Video[1].has_external_playback,true);assert.equal(data.LicensedEmbedSource.length,1);
});
test('new episode on completed series requeues full historical backfill',async()=>{
 const {db,data}=mock({...candidate('tv',2),status:'approved',wwe_refresh:true,wwe_refresh_return:true,wwe_refresh_season:3,import_season:4});
 const detail={id:2,adult:false,name:'Example',seasons:[{season_number:1},{season_number:2},{season_number:3}]};
 const season={season_number:3,episodes:[{id:7,season_number:3,episode_number:1,name:'New',air_date:'2020-01-01'}]};
 await ingestApproved(db,{id:'c',detail,season});
 const row=data.DiscoveryCandidate[0];
 assert.equal(row.status,'approved');assert.equal(row.library_backfill,true);assert.equal(row.import_season,1);assert.equal(row.import_episode,0);assert.equal(row.wwe_refresh,false);
});

test('expanded fast queue reserves library and wrestling jobs and selects up to three distinct movies',async()=>{
 const {db,data}=mock({...candidate('tv',4656),title:'Raw',wwe:true,wrestling_promotion:'WWE',library_backfill:true});
 data.DiscoveryControl[0].import_speed='fast';data.DiscoveryControl[0].auto_all=true;
 data.DiscoveryCandidate.push({...candidate('tv',2),id:'local',library_backfill:true,legacy_seasons:[{season:1,series_id:'old'}]});
 for(let i=3;i<9;i++)data.DiscoveryCandidate.push({...candidate('tv',i),id:'tv'+i});
 for(let i=20;i<26;i++)data.DiscoveryCandidate.push({...candidate('movie',i),id:'movie'+i,wrestling_promotion:i===20?'WWE':null});
 const q=await approvalQueue(db);
 assert.equal(q.jobs.length,8);assert.equal(q.jobs.filter(x=>x.kind==='movie').length,3);assert.ok(q.jobs.some(x=>x.id==='local'));assert.ok(q.jobs.some(x=>x.tmdb_id===4656));assert.equal(new Set(q.jobs.map(x=>x.id)).size,8);
});
test('weekly wrestling collections are reused while periodic specials stay separate',async()=>{
 const {isWeeklyWrestlingShow,wrestlingGroup}=await import('../base44/shared/wrestling.ts');
 assert.equal(isWeeklyWrestlingShow('WWE','WWE Friday Night SmackDown'),true);
 assert.equal(isWeeklyWrestlingShow('AEW','All Elite Wrestling: Dynamite'),true);
 assert.equal(isWeeklyWrestlingShow('TNA','TNA iMPACT!'),true);
 for(const [promotion,title] of [['WWE','WWE Evolution (2025)'],['AEW','All Elite Wrestling: Battle of the Belts'],['TNA','TNA British Bootcamp'],['NWA','NWA Powerrr Surge'],['NJPW','NJPW G1 Climax']])assert.equal(isWeeklyWrestlingShow(promotion,title),false);
 const {db,data}=mock(candidate('tv',4656));
 data.Franchise.push({id:'root',title:'Wrestling'},{id:'brand',title:'WWE',parent_id:'root',cover_image:'cover'},{id:'raw',title:'WWE Monday Night Raw',parent_id:'brand',cover_image:'raw-art'});
 const row=await wrestlingGroup(db,{kind:'tv',external_id:4656,title:'Raw',wrestling_promotion:'WWE'},{title:'Raw'});
 assert.equal(row.id,'raw');const weekly=data.Franchise.find(f=>f.title==='WWE Weekly');assert.equal(weekly.parent_id,'brand');assert.equal(weekly.cover_image,'cover');assert.equal(data.Franchise.find(f=>f.id==='raw').parent_id,weekly.id);
 assert.equal(data.Franchise.filter(f=>f.title==='Raw').length,1);
 data.Franchise.push({id:'velocity',title:'WWE Velocity',parent_id:weekly.id});
 const velocity=await wrestlingGroup(db,{kind:'tv',title:'WWE Velocity',wrestling_promotion:'WWE'},{title:'WWE Velocity'});
 assert.equal(velocity.id,'velocity');
 const historical=data.Franchise.find(f=>f.title==='WWE Historical Weekly Shows');
 assert.equal(velocity.parent_id,historical.id);
 const dynamite=await wrestlingGroup(db,{kind:'tv',title:'All Elite Wrestling: Dynamite',wrestling_promotion:'AEW'},{title:'All Elite Wrestling: Dynamite'});
 const rampage=await wrestlingGroup(db,{kind:'tv',title:'All Elite Wrestling: Rampage',wrestling_promotion:'AEW'},{title:'All Elite Wrestling: Rampage'});
 assert.equal(dynamite.parent_id,data.Franchise.find(f=>f.title==='AEW Weekly').id);
 assert.equal(rampage.parent_id,data.Franchise.find(f=>f.title==='AEW Historical Weekly Shows').id);
 assert.equal(data.Franchise.some(f=>f.title==='Weekly Shows'),false);
 const collision=await wrestlingGroup(db,{kind:'tv',external_id:226687,title:'All Elite Wrestling: Collision',wrestling_promotion:'AEW'},{title:'All Elite Wrestling: Collision'});
 const roh=await wrestlingGroup(db,{kind:'tv',external_id:221681,title:'ROH on HonorClub',wrestling_promotion:'Others'},{title:'ROH on HonorClub'});
 const original=await wrestlingGroup(db,{kind:'tv',external_id:17543,title:'Ring of Honor Wrestling',wrestling_promotion:'Others'},{title:'Ring of Honor Wrestling'});
 for(const show of [collision,roh])assert.equal(show.parent_id,dynamite.parent_id);
 assert.equal(original.parent_id,data.Franchise.find(f=>f.title==='AEW Historical Weekly Shows').id);
 const ppv=await wrestlingGroup(db,{kind:'movie',title:'ROH Final Battle',wrestling_promotion:'Others'},{title:'ROH Final Battle'});
 assert.notEqual(ppv.parent_id,dynamite.parent_id);
});
test('fast import reserves two queue slots for authorized AEW and ROH series',async()=>{
 const {db,data}=mock({...candidate('tv',226687),id:'collision',title:'All Elite Wrestling: Collision'});
 data.DiscoveryControl[0].import_speed='fast';
 data.DiscoveryCandidate.push({...candidate('tv',221681),id:'roh',title:'ROH on HonorClub'},{...candidate('tv',17543),id:'unlicensed',auto_import_authorized:false});
 for(let i=0;i<510;i++)data.DiscoveryCandidate.push({...candidate('tv',10000+i),id:'other'+i});
 const jobs=(await approvalQueue(db)).jobs;
 assert.ok(jobs.some(j=>j.id==='collision'));
 assert.ok(jobs.some(j=>j.id==='roh'));
 assert.ok(!jobs.some(j=>j.id==='unlicensed'));
 assert.ok(jobs.filter(j=>j.kind==='tv').length<=5);
});
test('wrestling-first queue excludes general candidates, includes all promotions and resumes general imports after drain',async()=>{
 const {db,data}=mock({...candidate('tv',4656),title:'Raw',wrestling_promotion:'WWE',import_season:9,import_episode:17});
 Object.assign(data.DiscoveryControl[0],{wrestling_first:true,auto_all:true,import_speed:'fast'});
 data.DiscoveryCandidate.push(
  {...candidate('tv',7),id:'regular-tv'},
  {...candidate('movie',8),id:'regular-movie'},
  {...candidate('movie',9),id:'aew',wrestling_promotion:'AEW'},
  {...candidate('movie',10),id:'njpw',wrestling_promotion:'NJPW'},
  {...candidate('tv',11),id:'doc',wrestling_promotion:'Documentaries'},
  {...candidate('movie',12),id:'unlicensed',wrestling_promotion:'WWE',auto_import_authorized:false}
 );
 const q=await approvalQueue(db);
 assert.equal(q.priority,'wrestling');assert.deepEqual(new Set(q.jobs.map(j=>j.id)),new Set(['c','aew','njpw','doc']));assert.notEqual(q.wrestlingDrained,true);
 assert.equal(q.jobs.find(j=>j.id==='c').episode,17);
 for(const r of data.DiscoveryCandidate)if(r.wrestling_promotion)r.status='added';
 const next=await approvalQueue(db);assert.ok(next.jobs.some(j=>j.id==='regular-movie'));assert.notEqual(next.priority,'wrestling');assert.equal(next.wrestlingDrained,true);
});
test('external mapping publication groups released and future episodes into two bulk updates',async()=>{
 const {db,data}=mock(candidate('tv',2));
 data.DiscoveryControl[0].import_speed='fast';
 let updates=0;
 db.Video.updateMany=async(q,op)=>{
  updates++;
  for(const r of data.Video)if(q.id.$in.includes(r.id)&&r.has_playback!==true&&r.has_external_playback!==true)Object.assign(r,op.$set);
 };
 const detail={id:2,adult:false,name:'Example',first_air_date:'2020-01-01',seasons:[{season_number:1}]};
 const season={season_number:1,episodes:Array.from({length:40},(_,i)=>({id:i+10,season_number:1,episode_number:i+1,name:'Ep '+(i+1),air_date:i<30?'2020-01-01':'2099-01-01'}))};
 assert.equal((await ingestApproved(db,{id:'c',detail,season})).created,40);
 assert.equal(updates,2);assert.equal(data.Video.filter(v=>v.has_external_playback).length,40);
 assert.equal(data.Video.filter(v=>v.coming_soon).length,10);
});
test('secondary lane selects only approved non-wrestling movies and series during wrestling-first phase',async()=>{
 const {db,data}=mock({...candidate('tv',4656),title:'Raw',wrestling_promotion:'WWE'});
 Object.assign(data.DiscoveryControl[0],{wrestling_first:true,auto_all:true,import_speed:'fast'});
 data.DiscoveryCandidate.push(
  {...candidate('tv',41),id:'regular-tv',import_season:2,import_episode:17},
  {...candidate('movie',42),id:'regular-movie'},
  {...candidate('tv',43),id:'anime',anime:true},
  {...candidate('tv',44),id:'legacy-wwe',wwe:true},
  {...candidate('tv',221681),id:'roh'},
  {...candidate('movie',45),id:'wrestling-movie',wrestling_promotion:'AEW'},
  {...candidate('movie',46),id:'unlicensed',auto_import_authorized:false}
 );
 const q=await approvalQueue(db,'general');
 assert.equal(q.priority,'general');
 assert.deepEqual(new Set(q.jobs.map(j=>j.id)),new Set(['regular-tv','regular-movie','anime']));
 assert.equal(q.jobs.find(j=>j.id==='regular-tv').episode,17);
 assert.equal((await approvalQueue(db)).priority,'wrestling');
 data.DiscoveryControl[0].auto_all=false;
 assert.equal((await approvalQueue(db,'general')).jobs.length,0);
});
test('general lane supplies up to fifteen jobs of either media type without mixing in wrestling',async()=>{
 for(const kind of ['movie','tv']){
  const {db,data}=mock({...candidate(kind,81),id:'regular0'});
  Object.assign(data.DiscoveryControl[0],{auto_all:true,wrestling_first:true});
  for(let i=1;i<17;i++)data.DiscoveryCandidate.push({...candidate(kind,81+i),id:'regular'+i});
  data.DiscoveryCandidate.push({...candidate(kind,200),id:'wrestling',wrestling_promotion:'WWE'});
  const q=await approvalQueue(db,'general');
  assert.equal(q.jobs.length,15);assert.ok(q.jobs.every(j=>j.kind===kind&&j.id!=='wrestling'));
 }
});

test('movie import scans only movies, in larger bounded pages, and still detects duplicates on later pages',async()=>{
 const {db,data}=mock(candidate('movie',42));
 const pages=[];
 db.Series.list=async()=>{throw Error('Movie import must not scan TV series');};
 db.Video.filter=async(q,sort,limit,offset)=>{
  assert.equal(limit,1000);pages.push(offset);
  if(offset===0)return Array.from({length:1000},(_,i)=>({id:'m'+i,title:'Unrelated '+i,content_type:'movie'}));
  return [{id:'existing',title:'Example',tmdb_id:42,content_type:'movie'}];
 };
 const result=await ingestApproved(db,{id:'c',detail:{id:42,adult:false,title:'Example',release_date:'2020-01-01'}});
 assert.equal(result.status,'existing');assert.deepEqual(pages,[0,1000]);assert.equal(data.Video.length,0);
});

test('general lane prioritises shorter shows and fills unused slots with long shows, preserving cursors',async()=>{
 const {db,data}=mock({...candidate('tv',80),id:'long',metadata_season_count:4,import_season:2,import_episode:17});
 Object.assign(data.DiscoveryControl[0],{auto_all:true,wrestling_first:true,import_speed:'fast'});
 data.DiscoveryCandidate.push(
  {...candidate('tv',81),id:'three',metadata_season_count:3},
  {...candidate('tv',82),id:'unknown'},
  {...candidate('tv',83),id:'legacy-long',import_season:5,import_episode:12},
  {...candidate('movie',84),id:'film'},
  {...candidate('tv',85),id:'wrestling',metadata_season_count:30,wrestling_promotion:'WWE'}
 );
 const first=await approvalQueue(db,'general');
 assert.equal(first.priority,'general');
 assert.deepEqual(new Set(first.jobs.map(j=>j.id)),new Set(['three','unknown','film','long','legacy-long']));
 for(const r of data.DiscoveryCandidate)if(['three','unknown','film'].includes(r.id))r.status='added';
 const second=await approvalQueue(db,'general');
 assert.equal(second.priority,'general-long');
 assert.deepEqual(new Set(second.jobs.map(j=>j.id)),new Set(['long','legacy-long']));
 assert.equal(second.jobs.find(j=>j.id==='long').episode,17);
 assert.equal(second.jobs.find(j=>j.id==='legacy-long').season,5);
});
test('unknown large series is classified from provider season metadata without creating episodes or losing its position',async()=>{
 const {db,data}=mock({...candidate('tv',99),import_season:2,import_episode:8});
 Object.assign(data.DiscoveryControl[0],{auto_all:true,import_speed:'fast'});
 const detail={id:99,adult:false,name:'Example',first_air_date:'2020-01-01',number_of_seasons:4,seasons:[0,1,2,3,4].map(season_number=>({season_number,episode_count:10}))};
 const first=await ingestApproved(db,{id:'c',detail});
 assert.equal(first.deferred,'long-series');assert.equal(first.created,0);
 assert.equal(data.DiscoveryCandidate[0].metadata_season_count,4);
 assert.equal(data.DiscoveryCandidate[0].metadata_episode_count,40);
 assert.equal(data.DiscoveryCandidate[0].import_season,2);
 assert.equal(data.DiscoveryCandidate[0].import_episode,8);
 assert.equal(data.Video.length,0);assert.equal(data.Series.length,0);
 assert.equal((await approvalQueue(db,'general')).priority,'general-long');
});
test('exceptionally large one-season title follows ordinary series in spare slots',async()=>{
 const {db,data}=mock({...candidate('tv',80),id:'huge',metadata_season_count:1,metadata_episode_count:800});
 Object.assign(data.DiscoveryControl[0],{auto_all:true,wrestling_first:true});
 data.DiscoveryCandidate.push({...candidate('tv',81),id:'short',metadata_season_count:3,metadata_episode_count:100});
 const first=await approvalQueue(db,'general');assert.deepEqual(first.jobs.map(x=>x.id),['short','huge']);
 data.DiscoveryCandidate[1].status='added';
 const second=await approvalQueue(db,'general');assert.equal(second.priority,'general-long');assert.equal(second.jobs[0].id,'huge');
});

test('general lane fills unused slots by rank, keeps daily archives last and excludes ambiguous provider listings',async()=>{
 const {db,data}=mock({...candidate('tv',80),id:'daily',title:'Tagesschau',metadata_season_count:75});
 Object.assign(data.DiscoveryControl[0],{auto_all:true,wrestling_first:true});
 const rows=[
  {...candidate('tv',81),id:'soap',title:'EastEnders'},
  {...candidate('tv',82),id:'entertainment',title:'House Hunters'},
  {...candidate('tv',83),id:'anime',anime:true},
  {...candidate('tv',84),id:'scripted',metadata_season_count:20},
  {...candidate('tv',85),id:'library',library_backfill:true,import_season:9},
  {...candidate('tv',30623),id:'hold',title:'Crayon Shin-chan',anime:true}
 ];
 data.DiscoveryCandidate.push(...rows);
 const first=await approvalQueue(db,'general',2);
 assert.deepEqual(first.jobs.map(j=>j.id),['library','scripted']);
 const filled=await approvalQueue(db,'general');
 assert.deepEqual(filled.jobs.map(j=>j.id),['library','scripted','anime','entertainment','soap']);
 for(const id of ['library','scripted','anime','entertainment','soap'])data.DiscoveryCandidate.find(r=>r.id===id).status='added';
 const daily=await approvalQueue(db,'general');
 assert.deepEqual(daily.jobs.map(j=>j.id),['daily']);
 data.DiscoveryCandidate.find(r=>r.id==='daily').status='added';
 assert.equal((await approvalQueue(db,'general')).jobs.length,0);
});
test('newly identified talk show is classified before importing episodes',async()=>{
 const {db,data}=mock({...candidate('tv',99),import_season:2,import_episode:8});
 Object.assign(data.DiscoveryControl[0],{auto_all:true,import_speed:'fast'});
 const result=await ingestApproved(db,{id:'c',detail:{id:99,adult:false,name:'Example',first_air_date:'2020-01-01',genres:[{id:10767,name:'Talk'}],number_of_seasons:3,seasons:[{season_number:2,episode_count:10}]}});
 assert.equal(result.deferred,'category');assert.equal(data.DiscoveryCandidate[0].import_episode,8);
 assert.deepEqual(data.DiscoveryCandidate[0].metadata_genre_ids,[10767]);assert.equal(data.Video.length,0);
});

test('wrestling-first supplies fifteen jobs with balanced media types',async()=>{
 const {db,data}=mock({...candidate('tv',4656),title:'Raw',wrestling_promotion:'WWE'});
 Object.assign(data.DiscoveryControl[0],{wrestling_first:true,auto_all:true});
 for(let i=0;i<9;i++){
  data.DiscoveryCandidate.push({...candidate('tv',100+i),id:'tv'+i,wrestling_promotion:'AEW'});
  data.DiscoveryCandidate.push({...candidate('movie',200+i),id:'movie'+i,wrestling_promotion:'NJPW'});
 }
 const q=await approvalQueue(db);
 assert.equal(q.jobs.length,15);assert.equal(q.jobs.filter(x=>x.kind==='tv').length,8);
 assert.equal(q.jobs.filter(x=>x.kind==='movie').length,7);assert.ok(q.jobs.some(x=>x.tmdb_id===4656));
});

test('batch reuses movie identity snapshot, refuses duplicate title and observes read caps',async()=>{
 const {ingestApprovedBatch}=await import('../base44/shared/approvedImport.ts');
 const {db,data}=mock(candidate('movie',1));
 data.DiscoveryCandidate.push({...candidate('movie',1),id:'second'});
 let scans=0;const orig=db.Video.filter;db.Video.filter=async(...args)=>{scans++;return orig(...args);};
 const job={id:'c',detail:{id:1,adult:false,title:'Example',release_date:'2020-01-01'}};
 const result=await ingestApprovedBatch(db,[job,{...job,id:'second'}],{reads:60});
 assert.equal(result.status,'ok');assert.equal(data.Video.length,1);assert.equal(result.results[1].status,'existing');assert.equal(scans,1);
 const capped=await ingestApprovedBatch(db,[job],{reads:1});assert.equal(capped.status,'budget_stop');assert.equal(capped.usage.reads,1);
});
test('batch never remaps a locally hosted movie',async()=>{
 const {ingestApprovedBatch}=await import('../base44/shared/approvedImport.ts');
 const {db,data}=mock(candidate('movie',1));data.Video.push({id:'local',title:'Example',tmdb_id:1,content_type:'movie',has_playback:true,video_url:'https://example.test/owned.mp4'});
 const result=await ingestApprovedBatch(db,[{id:'c',detail:{id:1,adult:false,title:'Example',release_date:'2020-01-01'}}],{reads:60});
 assert.equal(result.status,'ok');assert.equal(data.Video.length,1);assert.equal(data.Video[0].video_url,'https://example.test/owned.mp4');assert.equal(data.LicensedEmbedSource.length,0);
});
