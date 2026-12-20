import test from 'node:test';import assert from 'node:assert/strict';
import {isWweTitle,wrestlingSection} from '../base44/shared/wrestling.ts';
import {partitionAnime} from '../src/lib/animeCatalogue.js';
test('WWE metadata grouping does not auto-match wildlife WWF',()=>{
 assert.equal(isWweTitle({title:'WWF Wildlife Fund',kind:'movie'}),false);
 assert.equal(isWweTitle({title:'WWF WrestleMania IX',kind:'movie'}),true);
 assert.equal(isWweTitle({title:'Raw',kind:'tv',external_id:4656}),true);
 assert.deepEqual(wrestlingSection('WWE WrestleMania XL Saturday'),['WWE PPVs & Premium Live Events','WrestleMania']);
});
test('anime split excludes classified movies and series episodes from main browse',()=>{
 const s=[{id:'a',genres:['Anime']},{id:'b',genres:['Animation']}];
 const v=[{id:'1',series_id:'a'},{id:'2',series_id:'b'},{id:'3',genres:['Anime']},{id:'4',genres:['Animation']}];
 const p=partitionAnime(s,v);
 assert.deepEqual(p.animeVideos.map(v=>v.id),['1','3']);assert.deepEqual(p.otherVideos.map(v=>v.id),['2','4']);
});
