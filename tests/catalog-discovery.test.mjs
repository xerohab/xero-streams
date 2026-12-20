import test from 'node:test';import assert from 'node:assert/strict';import {buildDiscoveryRows} from '../src/lib/catalogDiscovery.js';import {auditCatalog} from '../src/lib/catalogAudit.js';import {getEditorialBadges} from '../src/lib/catalogBadges.js';import {requestContentPath,requestStatusLabel} from '../src/lib/requestStatus.js';
test('allowlisted badges dedupe and do not support leaving soon',()=>assert.deepEqual(getEditorialBadges({editorial_badges:['Staff Pick','Leaving Soon','Staff Pick']}),['Staff Pick']));
test('upcoming and requested rows are based on catalog metadata',()=>{const v={id:'a',title:'Movie',has_playback:true,is_requested:true},coming={id:'b',coming_soon:true,release_date:'2026-12-23'},cat={movies:[{type:'video',data:v}],tv:[],movieFranchises:[],tvFranchises:[],videos:[v,coming]};const rows=buildDiscoveryRows(cat,Date.parse('2026-12-20'));assert.equal(rows.requested.length,1);assert.equal(rows.upcoming.length,1);});
test('audit flags internal gaps and duplicate episode numbers',()=>{const series=[{id:'s',title:'Show',runtime_or_episodes:'3 Episodes'}];const videos=[{id:'a',series_id:'s',episode_number:1},{id:'b',series_id:'s',episode_number:1},{id:'c',series_id:'s',episode_number:3}];const issues=auditCatalog(videos,series);assert.equal(issues.length,2);assert.match(issues[1].label,/Missing 2/);});
test('requests show links only when fulfilled',()=>{assert.equal(requestStatusLabel('processing'),'Processing');assert.equal(requestContentPath({status:'pending',fulfilled_content_id:'id',fulfilled_content_type:'series'}),null);assert.equal(requestContentPath({status:'fulfilled',fulfilled_content_id:'id',fulfilled_content_type:'series'}),'/series?id=id');});

test('latest episode row keeps one newest upload per show, including legacy season records',()=>{
 const now=Date.parse('2026-12-20');
 const series=[{id:'one',title:'Example Season 1',franchise_id:'f'},{id:'two',title:'Example Season 2',franchise_id:'f'},{id:'other',title:'Other'}];
 const videos=[{id:'a',series_id:'one',has_playback:true,created_date:'2026-12-18'},{id:'b',series_id:'two',has_playback:true,created_date:'2026-12-19'},{id:'c',series_id:'other',has_playback:true,created_date:'2026-12-18'}];
 const result=buildDiscoveryRows({series,videos,franchises:[{id:'f',title:'Example'}],movies:[],tv:[],movieFranchises:[],tvFranchises:[]},now);
 assert.deepEqual(result.newEpisodes.map(i=>i.data.id),['b','c']);
});
