import test from "node:test";
import assert from "node:assert/strict";
import handler from "../base44/functions/importLiveCatalogue/entry.ts";

const sample = [{"title":"CNN","countryCode":"INTL","channelId":"ppv-31729","category":"News","sourceKind":"tv","streamCount":2},{"title":"Tennis Channel","countryCode":"INTL","channelId":"ppv-17779","category":"Sports","sourceKind":"tv","streamCount":2},{"title":"24/7 Family Guy","countryCode":"INTL","channelId":"ppv-8008","category":"Entertainment","sourceKind":"tv","streamCount":2},{"title":"Willow","countryCode":"INTL","channelId":"ppv-27493","category":"Sports","sourceKind":"tv","streamCount":6},{"title":"24/7 South Park","countryCode":"INTL","channelId":"ppv-5112","category":"Entertainment","sourceKind":"tv","streamCount":2},{"title":"NFL Network","countryCode":"INTL","channelId":"ppv-18172","category":"Sports","sourceKind":"tv","streamCount":2},{"title":"24/7 SpongeBob Squarepants","countryCode":"INTL","channelId":"ppv-16623","category":"Kids","sourceKind":"tv","streamCount":2},{"title":"NHL Network","countryCode":"INTL","channelId":"ppv-29780","category":"Sports","sourceKind":"tv","streamCount":2},{"title":"24/7 COWS","countryCode":"INTL","channelId":"ppv-3663","category":"Entertainment","sourceKind":"tv","streamCount":2},{"title":"24/7 The Simpsons","countryCode":"INTL","channelId":"ppv-5191","category":"Entertainment","sourceKind":"tv","streamCount":2},{"title":"Fox Cricket","countryCode":"INTL","channelId":"ppv-27496","category":"Sports","sourceKind":"tv","streamCount":2},{"title":"Fox News","countryCode":"INTL","channelId":"ppv-31730","category":"News","sourceKind":"tv","streamCount":2},{"title":"Fox Footy","countryCode":"INTL","channelId":"ppv-27406","category":"Sports","sourceKind":"tv","streamCount":2},{"title":"Rally TV","countryCode":"INTL","channelId":"ppv-17270","category":"Sports","sourceKind":"tv","streamCount":1},{"title":"Fox League","countryCode":"INTL","channelId":"ppv-27405","category":"Entertainment","sourceKind":"tv","streamCount":2},{"title":"00s Replay","countryCode":"US","channelId":"8607872966904400192","category":"Entertainment","streamCount":1},{"title":"123 Go! Spanish","countryCode":"US","channelId":"2335054092722137200","category":"Kids","streamCount":1},{"title":"30A Darcizzle Offshore","countryCode":"US","channelId":"9180709728882675272","category":"Entertainment","streamCount":1},{"title":"30A Darcizzle Offshore","countryCode":"US","channelId":"8084308035386108016","category":"Entertainment","streamCount":1},{"title":"30A Georgia Hollywood Review","countryCode":"US","channelId":"2371267092298485320","category":"Entertainment","streamCount":1},{"title":"30A Golf Kingdom","countryCode":"US","channelId":"5830031606119024960","category":"Sports","streamCount":1},{"title":"30A Investment Pitch","countryCode":"US","channelId":"4754278740992091016","category":"Entertainment","streamCount":1},{"title":"30A Investment Pitch","countryCode":"US","channelId":"641884835388214856","category":"Entertainment","streamCount":2},{"title":"30A Luxe Life Discovered","countryCode":"US","channelId":"7271183486877688768","category":"Entertainment","streamCount":1},{"title":"30A Music","countryCode":"US","channelId":"5607328240332430128","category":"Music","streamCount":2},{"title":"30A Music","countryCode":"US","channelId":"3812418973057042752","category":"Music","streamCount":2},{"title":"30A Ridiculous TV","countryCode":"US","channelId":"3235958220753722624","category":"Entertainment","streamCount":1},{"title":"30A Sidewalks","countryCode":"US","channelId":"1980061370531867744","category":"Entertainment","streamCount":1},{"title":"30A Sidewalks","countryCode":"US","channelId":"6694722734574161480","category":"Entertainment","streamCount":1},{"title":"30A Television Channel","countryCode":"US","channelId":"209539271160645952","category":"Entertainment","streamCount":1},{"title":"30A The Beach Show","countryCode":"US","channelId":"2515382280374444104","category":"Entertainment","streamCount":1},{"title":"30A The Beach Show","countryCode":"US","channelId":"1455009383896738912","category":"Entertainment","streamCount":1},{"title":"30A TV Classic Movies","countryCode":"US","channelId":"3668303784981188168","category":"Movies","streamCount":1},{"title":"30A We Love Cars","countryCode":"US","channelId":"786000023464072272","category":"Entertainment","streamCount":1},{"title":"3ABN Kids","countryCode":"US","channelId":"2587439874412269464","category":"Kids","streamCount":1},{"title":"3ABN Latino","countryCode":"US","channelId":"1434518369805422488","category":"Spanish","streamCount":1},{"title":"3ABN Praise Him Music Network","countryCode":"US","channelId":"5469743635929490368","category":"Music","streamCount":1},{"title":"3ABN Proclaim! Network","countryCode":"US","channelId":"2010979122108953536","category":"Entertainment","streamCount":1},{"title":"3TV","countryCode":"US","channelId":"6636175939418447104","category":"Entertainment","streamCount":1},{"title":"48 Hours","countryCode":"US","channelId":"150992476004831128","category":"Entertainment","streamCount":6},{"title":"48 Hours US","countryCode":"US","channelId":"6535932592435643120","category":"Entertainment","streamCount":1},{"title":"5 Cops","countryCode":"US","channelId":"7861155038063118656","category":"Entertainment","streamCount":1},{"title":"5 Minute Crafts Spanish (AR) Alt","countryCode":"US","channelId":"8784208759116686216","category":"Spanish","streamCount":1},{"title":"5 Minute Crafts Spanish (CL) Alt","countryCode":"US","channelId":"3307831612234165344","category":"Spanish","streamCount":1},{"title":"5 Minute Crafts Spanish (MX)","countryCode":"US","channelId":"713758226868757384","category":"Spanish","streamCount":1},{"title":"5 Minute Crafts Spanish (MX) Alt","countryCode":"US","channelId":"4316637928765155440","category":"Spanish","streamCount":1},{"title":"5 Minute Crafts Spanish (PE) Alt","countryCode":"US","channelId":"1980030584206383920","category":"Spanish","streamCount":1},{"title":"50 Cent Action","countryCode":"US","channelId":"4114160148090970184","category":"Movies","streamCount":2}];
const pageOne = {success:true,country:"ALL",pager:{page:1,perPage:48,totalCount:11790,totalPages:246,hasMore:true},channels:sample};
const request=(mode="preview",page=1)=>new Request("https://example.test/functions/importLiveCatalogue",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({mode,page})});

function setup({role="admin",payload=pageOne,status=200,fetchFailure=false,startRows=[]}={}) {
  let fetches=0, writes=0, requested=[];
  const data=startRows.map(r=>({...r}));
  globalThis.__testClient={auth:{me:async()=>({role})},entities:{LiveChannel:{
    filter:async(query,options)=>{assert.equal(options.limit,100);return {items:data.filter(r=>query.provider_key.$in.includes(r.provider_key)),has_more:false}},
    bulkCreate:async(rows)=>{writes++;data.push(...rows.map(r=>({...r})));return rows},
  }}};
  globalThis.fetch=async (url,options)=>{fetches++;requested.push(url);assert.equal(options.redirect,"manual");assert.ok(options.signal);assert.ok(url.startsWith("https://api.framextv.app/api/live/channels?country=ALL&page="));if(fetchFailure)throw new Error("offline");return new Response(JSON.stringify(payload),{status,headers:{"Content-Type":"application/json"}});};
  return {data,get writes(){return writes},get fetches(){return fetches},requested};
}

test("actual 48-entry page: preview only, first import 30, retry idempotent and disabled entries preserved",async()=>{
  const existing=sample.slice(0,15).map((r,i)=>({provider_key:r.countryCode+":"+r.channelId,title:"Existing "+i,is_active:i!==0,embed_url:"unchanged"}));
  const env=setup({startRows:existing});
  const preview=await (await handler(request())).json();
  assert.equal(preview.ok,true);assert.equal(preview.read,48);assert.equal(preview.totalPages,246);assert.equal(preview.totalCount,11790);assert.equal(preview.newCount,30);assert.equal(preview.existing,15);assert.equal(preview.excluded,3);assert.equal(env.writes,0);
  const added=await (await handler(request("import"))).json();
  assert.equal(added.added,30);assert.equal(env.data.length,45);assert.deepEqual(env.data.slice(0,15),existing);
  const large=env.data.find(r=>r.provider_key==="US:8607872966904400192");
  assert.equal(large.embed_url,"https://framextv.app/embed/live/00s-replay?country=US&cid=8607872966904400192");
  assert.equal(env.data.filter(r=>r.title==="30A Darcizzle Offshore").length,2);
  assert.equal(env.data.filter(r=>r.category==="Music").length,0);
  const retry=await (await handler(request("import"))).json();
  assert.equal(retry.added,0);assert.equal(retry.existing,45);assert.equal(env.writes,1);
});
test("reject nonadmin and invalid requests before fetch or writes",async()=>{
  let env=setup({role:"user"});let res=await handler(request("import"));assert.equal(res.status,403);assert.equal(env.fetches,0);assert.equal(env.writes,0);
  env=setup();for(const [mode,page] of [["invalid",1],["import",0],["import","1"],["import",1001]]) {res=await handler(request(mode,page));assert.equal(res.status,400)};
  assert.equal(env.fetches,0);assert.equal(env.writes,0);
});
test("rate limit and bad responses stop without writes",async()=>{
  for (const [options,expected] of [[{status:429},429],[{status:403},502],[{fetchFailure:true},502],[{payload:{success:true,channels:[]}},502],[{payload:{...pageOne,pager:{...pageOne.pager,page:2}}},502]]) {
    const env=setup(options);const res=await handler(request("import"));assert.equal(res.status,expected);assert.equal(env.writes,0);
  }
});
test("deduplicate exact keys, reject imprecise numeric IDs and invalid URLs, exclude music and events",async()=>{
 const good={title:"Pokémon & TV+",countryCode:"GB",channelId:"9092182777805559808",category:"Entertainment",streamCount:1};
 const payload={success:true,country:"ALL",pager:{page:2,perPage:48,totalCount:54,totalPages:2,hasMore:false},channels:[good,good,{...good,channelId:9092182777805559808},{...good,channelId:"bad?id"},{...good,channelId:"music1",title:"MTV"},{...good,channelId:"event1",sourceKind:"event"}]};
 const env=setup({payload});const response=await handler(request("import",2));const result=await response.json();assert.equal(response.status,200);assert.equal(result.hasMore,false);assert.equal(result.added,1);assert.equal(result.duplicates,1);assert.equal(result.invalid,2);assert.equal(result.excluded,2);assert.equal(env.data[0].embed_url,"https://framextv.app/embed/live/pokemon-tv?country=GB&cid=9092182777805559808");assert.equal(env.requested[0],"https://api.framextv.app/api/live/channels?country=ALL&page=2&perPage=48");
});

test("catalogue failures report actionable stages without writing records",async()=>{
  for (const [failure,code] of [
    [new TypeError("fetch failed"),"network"],
    [new Error("request rejected: egress denied"),"denied"],
    [new TypeError("redirect not permitted"),"redirect"],
    [new DOMException("aborted","AbortError"),"timeout"],
    [new Response("<html>Unavailable</html>",{status:200,headers:{"Content-Type":"text/html"}}),"not_json"],
    [new Response("{}",{status:200,headers:{"Content-Length":"2000000"}}),"size"]
  ]) {
    const env=setup();
    globalThis.fetch=async()=>{if(failure instanceof Error)throw failure;return failure};
    const response=await handler(request("import")), data=await response.json();
    assert.equal(response.status,502);assert.equal(data.code,code);assert.equal(env.writes,0);
    assert.ok(data.error.includes("no records changed"));
  }
});

test("same-origin canonical redirect preserves query and permits only valid catalogue data",async()=>{
  const env=setup();const calls=[];
  globalThis.fetch=async(url,options)=>{
    calls.push(url);assert.equal(options.redirect,"manual");
    if(calls.length===1)return new Response(null,{status:308,headers:{Location:"/api/live/channels/?perPage=48&page=1&country=ALL"}});
    return new Response(JSON.stringify(pageOne),{status:200,headers:{"Content-Type":"application/json"}});
  };
  const result=await (await handler(request("preview"))).json();
  assert.equal(result.ok,true);assert.equal(result.newCount,45);assert.equal(env.writes,0);assert.equal(calls.length,2);
  assert.equal(calls[1],"https://api.framextv.app/api/live/channels/?perPage=48&page=1&country=ALL");
});
test("redirects outside the catalogue, altered queries and loops stop before writes or further requests",async()=>{
  for(const [location,code] of [
    ["https://unrelated.example/api/live/channels?country=ALL&page=1&perPage=48","redirect_other_origin"],
    ["https://framextv.app/api/live/channels?country=ALL&page=1&perPage=48","redirect_other_origin"],
    ["http://api.framextv.app/api/live/channels?country=ALL&page=1&perPage=48","redirect_other_origin"],
    ["/login?country=ALL&page=1&perPage=48","redirect_other_route"],
    ["/cdn-cgi/challenge-platform?country=ALL&page=1&perPage=48","redirect_other_route"],
    ["/api/live/channels/?country=ALL&page=99&perPage=48","redirect_query_changed"],
    ["/api/live/channels?country=ALL&page=1&perPage=48&token=unexpected","redirect_query_changed"],
    ["/api/live/channels?country=ALL&page=1&perPage=48","redirect_loop"],
    [null,"redirect_no_location"]
  ]){
    const env=setup();let calls=0;
    globalThis.fetch=async()=>{calls++;return new Response(null,{status:302,headers:location?{Location:location}:{}})};
    const response=await handler(request("import")), data=await response.json();
    assert.equal(response.status,502);assert.equal(data.code,code);assert.equal(calls,1);assert.equal(env.writes,0);
  }
});

