import test from 'node:test';
import assert from 'node:assert/strict';
import {loadFilteredRecords,loadScopedRecords} from '../src/components/browse/loadMediaRecords.js';
test('filtered reads page through just the selected series',async()=>{
 const calls=[]; const rows=[{id:'a'},{id:'b'},{id:'c'}];
 const entity={filter:async(q,s,l,o)=>{calls.push([q,s,l,o]);return rows.slice(o,o+l)}};
 assert.deepEqual(await loadFilteredRecords(entity,{series_id:'one'},2),rows);
 assert.deepEqual(calls.map(c=>c[3]),[0,2]);
 assert.ok(calls.every(c=>c[0].series_id==='one'&&c[1]==='-id'));
});
test('collection queries stay scoped, are batched and deduplicate matching paths',async()=>{
 const calls=[];const entity={filter:async(q)=>{calls.push(q);return [{id:'shared'}]}};
 assert.deepEqual(await loadScopedRecords(entity,{franchise_id:['a','b','c'],series_id:['d','e']},2),[{id:'shared'}]);
 assert.deepEqual(calls,[{franchise_id:{$in:['a','b']}},{franchise_id:{$in:['c']}},{series_id:{$in:['d','e']}}]);
});
