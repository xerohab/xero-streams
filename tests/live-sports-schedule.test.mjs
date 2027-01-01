import test from "node:test";
import assert from "node:assert/strict";
import {parseTraceCountry,visitorCountry,eventStatus,eventChannel,sportsChannelRank} from "../src/lib/liveSports.js";
import {validLiveChannel} from "../src/lib/liveChannels.js";
import {normalizeSportsEvent,fetchSportsSchedule,encodeScheduleChunks} from "../base44/functions/liveSportsEvents/entry.ts";
const now=Date.now(),seconds=Math.floor(now/1000);
const raw=(n=1,extra={})=>({sourceKind:"sports",category:"Sports",liveState:"upcoming",title:"Team A vs. Team "+n,channelId:"ppv-"+n,countryCode:"INTL",sport:"Football",startsAt:seconds+600,endsAt:seconds+7200,feedCount:2,...extra});
const page=(p,rows,total=2)=>new Response(JSON.stringify({success:true,source:"events",pager:{page:p,perPage:100,totalPages:total,hasMore:p<total},channels:rows}),{headers:{"content-type":"application/json"}});
test("country lookup reads only the coarse ISO code; fallback on errors",async()=>{
  assert.equal(parseTraceCountry("ip=203.0.113.1\nloc=GB\n"),"GB");
  assert.equal(parseTraceCountry("loc=XX\n"),"");assert.equal(parseTraceCountry("loc=T1\n"),"");assert.equal(parseTraceCountry("loc=France\n"),"");
  assert.equal(await visitorCountry(async(url,opts)=>{assert.equal(url,"/cdn-cgi/trace");assert.equal(opts.credentials,"omit");return new Response("loc=FR\n");}),"FR");
  assert.equal(await visitorCountry(async()=>{throw Error("blocked");}),"");
});
test("valid sports event keeps safe HTTPS artwork metadata but never stream URLs",()=>{
  const e=normalizeSportsEvent(raw(1,{image:"https://images.example.test/event.jpg",url:"https://example.test/stream.m3u8"}),now);
  assert.equal(e.id,"INTL:ppv-1");assert.equal(e.feedCount,2);assert.equal(e.url,undefined);assert.equal(e.imageUrl,"https://images.example.test/event.jpg");
  assert.equal(normalizeSportsEvent(raw(2,{image:"http://images.example.test/event.jpg"}),now).imageUrl,undefined);
  assert.equal(eventStatus(e,now),"upcoming");assert.equal(eventStatus({...e,state:"live",startsAt:seconds-60},now),"live");
  assert.equal(eventStatus({...e,endsAt:seconds-60},now),"ended");
  const ch=eventChannel(e);assert.ok(validLiveChannel(ch));assert.equal(ch.embed_url,"https://framextv.app/embed/live/team-a-vs-team-1?country=INTL&cid=ppv-1");
});
test("reject non-sports, expired, malformed and unsupported event rows",()=>{
  for(const extra of [{sport:""},{sourceKind:"music"},{category:"Music"},{endsAt:seconds-2},{channelId:"/malicious"},{countryCode:"bad"},{liveState:"unknown"},{startsAt:NaN}])assert.equal(normalizeSportsEvent(raw(1,extra),now),null);
});
test("schedule walks all pages, deduplicates, excludes expired and sorts live first",async()=>{
  const calls=[];
  const data=await fetchSportsSchedule(now,async(url,options)=>{calls.push(url.searchParams.get("page"));assert.equal(options.redirect,"manual");assert.equal(url.origin,"https://api.framextv.app");return calls.length===1?page(1,[raw(1),raw(2,{liveState:"live",startsAt:seconds-30}),raw(3,{endsAt:seconds-1})]):page(2,[raw(1),raw(4)]);});
  assert.deepEqual(calls,["1","2"]);assert.deepEqual(data.map(x=>x.channelId),["ppv-2","ppv-1","ppv-4"]);
});
test("partial and redirect schedules are rejected instead of replacing good data",async()=>{
  await assert.rejects(fetchSportsSchedule(now,async()=>new Response(null,{status:302,headers:{location:"https://example.test/"}})));
  await assert.rejects(fetchSportsSchedule(now,async(url)=>url.searchParams.get("page")==="1"?page(1,[raw(1)]):page(2,[raw(2)],3)));
});
test("large schedule snapshot is split into bounded atomic fields",()=>{
  const events=Array.from({length:110},(_,i)=>normalizeSportsEvent(raw(i+1),now));
  const fields=encodeScheduleChunks(events);
  assert.equal(Object.keys(fields).length,32);
  assert.ok(Object.values(fields).every(s=>s.length<=2500));
  assert.deepEqual(JSON.parse(Object.values(fields).join("")),events);
  assert.throws(()=>encodeScheduleChunks([{title:"x".repeat(90000)}]));
});
test("recognized broadcasters have featured ordering without changing catalogue rows",()=>{
  assert.equal(sportsChannelRank({title:"Sky Sports Football"}),0);assert.equal(sportsChannelRank({title:"ESPN"}),1);assert.equal(sportsChannelRank({title:"Local Sports"}),2);
});
