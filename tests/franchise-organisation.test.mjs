import {test} from 'node:test';
import assert from 'node:assert/strict';
import {curatedGroup,lookupGroup,organiseCatalogue} from '../base44/shared/franchiseOrganisation.ts';
test('exact Marvel titles match, misleading names and historic Avengers/Iron Man do not',()=>{
 assert.deepEqual(curatedGroup({title:'Iron Man 3',release_year:2013},'movie'),{root:'Marvel',branch:'Iron Man'});
 assert.equal(curatedGroup({title:'Iron Man',release_year:1951},'movie'),null);
 assert.equal(curatedGroup({title:'The Avengers',release_year:1998},'movie'),null);
 assert.equal(curatedGroup({title:'Thor: God of Thunder',release_year:2022},'movie'),null);
 for(const title of ['Masked Avengers','Iron Man Tiger Seven','Hulk Hogan','Doomsday Avengers'])assert.equal(curatedGroup({title},'movie'),null);
 assert.deepEqual(curatedGroup({title:'Blade Runner 2049'},'movie'),{root:'Blade Runner'});
 assert.equal(curatedGroup({title:'Iron Man 3',is_adult:true},'movie'),null);
 assert.equal(curatedGroup({title:'Iron Man 3',series_id:'s'},'movie'),null);
 assert.deepEqual(curatedGroup({title:'Spider-Man Unlimited'},'series'),{root:'Marvel',branch:'Spider-Man'});
});
test('existing nested collections are reused and ambiguous duplicates are refused',()=>{
 const rows=[{id:'m',title:'Marvel'},{id:'s',title:'Spider-Man',parent_id:'m'},{id:'x',title:'Spider-Man'},{id:'j',title:'Jumanji',parent_id:'disney'}];
 assert.equal(lookupGroup(rows,{root:'Marvel',branch:'Spider-Man'}).branch.id,'s');
 assert.equal(lookupGroup(rows,{root:'Jumanji'}).root.id,'j');
 assert.equal(lookupGroup([...rows,{id:'s2',title:'Spider-Man',parent_id:'m'}],{root:'Marvel',branch:'Spider-Man'}).ambiguous,true);
});
test('bounded sort nests a verified show, uses existing groups, and leaves assigned or unrelated movies unchanged',async()=>{
 const data={Franchise:[{id:'m',title:'Marvel'},{id:'i',title:'Iron Man'},{id:'a',title:'Avengers',parent_id:'m'}],Series:[{id:'s',title:'Iron Man: Armored Adventures',franchise_id:'i'}],Video:[{id:'v',title:'Iron Man 3',release_year:2013,content_type:'movie'},{id:'v2',title:'The Avengers',release_year:1998,content_type:'movie'},{id:'v3',title:'Avengers: Endgame',franchise_id:'custom',content_type:'movie'}]};
 const db=Object.fromEntries(Object.entries(data).map(([k,arr])=>[k,{list:async()=>arr,filter:async()=>arr,update:async(id,patch)=>Object.assign(arr.find(x=>x.id===id),patch),create:async(r)=>{const a={id:'new'+arr.length,...r};arr.push(a);return a;}}]));
 const first=await organiseCatalogue(db,1);assert.equal(first.changed,1);assert.ok(first.remaining>=1);assert.equal(data.Franchise[1].parent_id,'m');
 const second=await organiseCatalogue(db,12);assert.equal(second.changed,1);assert.equal(data.Video[0].franchise_id,'i');assert.equal(data.Video[1].franchise_id,undefined);assert.equal(data.Video[2].franchise_id,'custom');
 assert.equal((await organiseCatalogue(db,12)).changed,0);
});
