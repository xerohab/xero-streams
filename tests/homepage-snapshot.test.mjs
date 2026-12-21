import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicCatalogueRecord,catalogueRankings} from '../base44/shared/homepageSnapshot.ts';
import {buildDiscoveryRows} from '../src/lib/catalogDiscovery.js';
test('public snapshot omits playback URLs, private source mappings and provenance ID',()=>{
 const record=publicCatalogueRecord({id:'a',title:'Title',video_url:'https://private',download_url:'https://private',subtitles:[{url:'https://private'}],discovery_import_id:'internal',created_by:'private',has_external_playback:true},'videos');
 assert.equal(record.has_playback,true);assert.equal(record.has_external_playback,true);assert.equal(record.discovery_import_id,true);
 for(const key of ['video_url','download_url','subtitles','created_by'])assert.equal(record[key],undefined);
 assert.deepEqual(publicCatalogueRecord({id:'b',is_adult:true,title:'Restricted'},'videos'),{id:'b',removed:true});
 assert.deepEqual(publicCatalogueRecord({id:'c',duplicate_of:'a'},'videos'),{id:'c',removed:true});
});
test('recently published episode and delayed release date are reflected on homepage',()=>{
 const now=Date.parse('2026-12-21T12:00:00Z');
 const result=buildDiscoveryRows({movies:[],tv:[],movieFranchises:[],tvFranchises:[],franchises:[],series:[{id:'show',title:'Show'}],videos:[{id:'ep',series_id:'show',has_playback:true,created_date:'2026-12-01',content_updated_at:'2026-12-21'},{id:'next',coming_soon:true,release_date:'2026-12-20',discovery_import_id:true}]},now);
 assert.equal(result.newEpisodes[0].data.id,'ep');assert.equal(result.upcoming[0].data.id,'next');
});
test('rankings export only public IDs and excludes duplicates',async()=>{
 const db={ViewingSession:{filter:async()=>[{video_id:'a',accumulated_watch_seconds:99,user_id:'private'},{video_id:'b',accumulated_watch_seconds:20}]},Video:{filter:async()=>[{id:'a',has_playback:true,duplicate_of:'b'},{id:'b',has_playback:true}]}};
 assert.deepEqual(await catalogueRankings(db),[{key:'video:b'}]);
});
