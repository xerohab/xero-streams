import test from 'node:test';
import assert from 'node:assert/strict';
import {imageUrl,mediaMetadata,normalizeEpisode,aired,attachNewEmbed} from '../base44/shared/discoveryImport.ts';
import {isExisting} from '../base44/shared/catalogDiscoveryScan.ts';
import handler from '../base44/functions/frameXDiscoveryImport/entry.ts';
test('import metadata uses validated TMDB artwork, descriptions and dates',()=>{
 const movie=mediaMetadata('movie',{id:25,adult:false,title:'Example',overview:'Synopsis',poster_path:'/poster.jpg',release_date:'2026-01-02',runtime:100});
 assert.equal(movie.thumbnail_url,'https://image.tmdb.org/t/p/w500/poster.jpg');assert.equal(movie.description,'Synopsis');assert.equal(movie.tmdb_id,25);
 assert.equal(imageUrl('https://evil.example/1.jpg'),'');assert.equal(mediaMetadata('movie',{id:25,adult:true,title:'Restricted'}),null);
});
test('TMDB ID deduplicates titles even when an existing title was renamed',()=>{
 assert.equal(isExisting({external_id:25,title:'Original title',year:2026},[{tmdb_id:25,title:'Renamed title'}]),true);
});
test('episode metadata is constrained to one exact season and future releases stay staged',()=>{
 const ep=normalizeEpisode({id:42,season_number:2,episode_number:3,name:'Episode',overview:'Description',still_path:'/still.jpg',air_date:'2027-01-01'},2);
 assert.equal(ep.episode_number,3);assert.equal(ep.image,'https://image.tmdb.org/t/p/w780/still.jpg');assert.equal(normalizeEpisode({id:42,season_number:1,episode_number:3},2),null);assert.equal(aired(ep.air_date,new Date('2026-12-20')),false);
});
test('new embed must be verified before external playback becomes available',async()=>{
 const rows=[],updates=[];
 const db={LicensedEmbedSource:{filter:async()=>rows,create:async x=>rows.push(x)},Video:{update:async(id,data)=>updates.push(data)}};
 const status=await attachNewEmbed(db,{id:'v',series_id:'s',season_number:2,episode_number:3},42,'admin',false);
 assert.equal(status,'staged');assert.equal(rows[0].season,2);assert.equal(rows[0].episode,3);assert.equal(updates[0].has_external_playback,true);assert.equal(updates[0].coming_soon,undefined);
});
test('non-admin users cannot search or import titles',async()=>{
 globalThis.__testClient={auth:{me:async()=>({id:'viewer',role:'user'})},asServiceRole:{entities:{}}};
 const r=await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify({action:'movies',ids:['x'],authorized:true,publish:true})}));
 assert.equal(r.status,403);
});
