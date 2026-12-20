import test from 'node:test';
import assert from 'node:assert/strict';
import {iframeObservation,expectedDurationSeconds} from '../base44/shared/playbackEvidence.ts';
import {frameXObservation,FRAME_X_ORIGIN} from '../src/lib/frameXTV.js';
test('identity mismatch is review evidence, not proof of different content',()=>{
 const mapping={tmdb_id:4656,season:1,episode:13};
 assert.equal(iframeObservation(mapping,{tmdb_id:4656,season:1,episode:13},'90 min'),null);
 const r=iframeObservation(mapping,{tmdb_id:4656,season:33,episode:13},'90 min');
 assert.equal(r.evidence_type,'iframe_identity');assert.equal(r.reported_season,33);
 assert.equal(iframeObservation(mapping,{},'90 min'),null);
});
test('duration flags only a large discrepancy and preserves observed values',()=>{
 const m={tmdb_id:4656,season:1,episode:1};
 assert.equal(expectedDurationSeconds('90 min'),5400);
 assert.equal(iframeObservation(m,{duration_seconds:5000},'90 min'),null);
 assert.equal(iframeObservation(m,{duration_seconds:1200},'90 min').evidence_type,'iframe_duration');
});
test('observation rejects unrelated origin and window',()=>{
 const win={};const event={origin:FRAME_X_ORIGIN,source:win,data:{event:'frameXTV:progress',id:4656,season:1,episode:2,duration:5400}};
 assert.equal(frameXObservation({...event,source:{}},win),null);
 assert.equal(frameXObservation({...event,origin:'https://other.example'},win),null);
 assert.equal(frameXObservation(event,win).duration_seconds,5400);
});
