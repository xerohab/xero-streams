import {test} from 'node:test';
import assert from 'node:assert/strict';
import {namedSeason,seasonOf,sameSeasonCollection} from '../src/lib/seasonIdentity.js';
test('legacy named seasons keep old and newly imported episodes together',()=>{
 const s={id:'a',title:'NCIS Season 5',franchise_id:'f'};
 assert.equal(seasonOf({season_number:null},s),5);assert.equal(seasonOf({season_number:5},s),5);
 assert.equal(seasonOf({season_number:4},s),4);
 assert.equal(seasonOf({}, {title:'NCIS'}),0);
 assert.equal(namedSeason('Series 24').number,24);
 assert.ok(sameSeasonCollection(s,{id:'b',title:'NCIS Season 10',franchise_id:'f'}));
 assert.ok(!sameSeasonCollection(s,{id:'b',title:'NCIS Origins Season 1',franchise_id:'f'}));
 assert.ok(!sameSeasonCollection({id:'c',title:'Spider-Man',franchise_id:'f'},{id:'d',title:'Spider-Man Unlimited',franchise_id:'f'}));
});
