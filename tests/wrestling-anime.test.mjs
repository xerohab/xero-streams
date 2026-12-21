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
test('wrestling promotions classify programmes and documentaries without mixing unrelated acronyms',async()=>{
 const {wrestlingPromotion}=await import('../base44/shared/wrestling.ts');
 for(const [title,expected] of [['AEW Dynamite','AEW'],['TNA Bound for Glory','TNA'],['NWA Powerrr','NWA'],['NJPW Wrestle Kingdom','NJPW'],['WCW Nitro','Others'],['Dark Side of the Ring','Documentaries'],['WWE WrestleMania','WWE'],['NWA: Straight Outta Compton',null],['WWF Wildlife Fund',null]])assert.equal(wrestlingPromotion({title}),expected,title);
});
test('date-only release metadata now waits 24 hours',async()=>{
 const {releaseDelayElapsed}=await import('../base44/shared/discoveryImport.ts');
 assert.equal(releaseDelayElapsed('2026-12-20',new Date('2026-12-20T23:59:59Z')),false);
 assert.equal(releaseDelayElapsed('2026-12-20',new Date('2026-12-21T00:00:00Z')),true);
});
test('wrestling collections keep existing artwork and inherit artwork for blank or new children',async()=>{
 const {wrestlingGroup}=await import('../base44/shared/wrestling.ts');
 const rows=[{id:'root',title:'Wrestling',cover_image:'root.jpg'},{id:'a',title:'AEW',parent_id:'root',cover_image:'aew.jpg'},{id:'p',title:'AEW Events & PPVs',parent_id:'a',cover_image:''}];
 const db={Franchise:{filter:async(q)=>rows.filter(r=>Object.entries(q).every(([k,v])=>v?.$in?v.$in.includes(r[k]):r[k]===v)),update:async(id,data)=>Object.assign(rows.find(r=>r.id===id),data),create:async(data)=>{const item={...data,id:'new'+rows.length};rows.push(item);return item;}}};
 const movie=await wrestlingGroup(db,{title:'AEW All In',kind:'movie'},{title:'AEW All In'});
 assert.equal(movie.cover_image,'aew.jpg');
 assert.equal(rows.find(r=>r.id==='p').cover_image,'aew.jpg');
 await wrestlingGroup(db,{title:'AEW Dynamite',kind:'tv'},{title:'AEW Dynamite',cover_image:'dynamite.jpg'});
 assert.equal(rows.find(r=>r.id==='a').cover_image,'aew.jpg');
 const show=rows.find(r=>r.title==='Dynamite');
 assert.equal(show.cover_image,'dynamite.jpg');
 assert.equal(rows.find(r=>r.id===show.parent_id).title,'AEW Weekly');
});
test('AAA retains its existing event branch under WWE rather than recreating under Others',async()=>{
 const {wrestlingGroup}=await import('../base44/shared/wrestling.ts');
 const rows=[{id:'root',title:'Wrestling'},{id:'wwe',title:'WWE',parent_id:'root'},{id:'aaa',title:'Lucha Libre AAA',parent_id:'wwe'},{id:'events',title:'Lucha Libre AAA Events & PPVs',parent_id:'aaa'},{id:'wc',title:'Lucha Libre World Cup',parent_id:'events'}];
 const db={Franchise:{filter:async q=>rows.filter(r=>Object.entries(q).every(([k,v])=>r[k]===v)),create:async d=>{const r={...d,id:'new'+rows.length};rows.push(r);return r;},update:async(id,d)=>Object.assign(rows.find(r=>r.id===id),d)}};
 const c={kind:'movie',title:'AAA Lucha Libre World Cup 2015',wrestling_promotion:'Others'};
 assert.equal((await wrestlingGroup(db,c,{title:c.title})).id,'wc');
 assert.equal(rows.filter(r=>r.title==='Lucha Libre AAA').length,1);
});
