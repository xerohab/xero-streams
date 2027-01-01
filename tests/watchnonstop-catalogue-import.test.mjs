import test from "node:test";
import assert from "node:assert/strict";
import handler,{parseDirectory,parseGuide,parseDetail,validMeta} from "../base44/functions/watchNonStopCatalogue/entry.ts";
import {channelFromMeta,channelTitleKey,novelWatchRows} from "../src/lib/watchNonStopImport.js";

const card=(slug,title,category)=>'<a class="card" href="/channel/'+slug+'/" data-ch="unused"><span class="st on" data-live="1"><span class="dot"></span>Live</span><b>'+title+'</b><span>United Kingdom &middot; '+category+' &middot; 10 watching</span></a>';
const page=card("bbc-news","BBC News HD","Entertainment")+card("sky-sports","Sky Sports","Sports")+card("music-channel","Music Channel","Entertainment")+card("test-gaming","Test Gaming","Gaming")+card("nursery-rhymes","Nursery Rhymes","Kids");
const meta=validMeta("sky-news","Sky News","entertainment","uk");
test("public directory metadata is classified without fetching streams",()=>{
  const rows=parseDirectory(page,"/tv/uk/");
  assert.equal(rows.length,5);
  assert.equal(rows[0].category,"News");
  assert.equal(rows[1].category,"Sports");
  assert.equal(rows[0].country,"GB");
  assert.equal(rows.filter(r=>r.excluded).length,3);
  assert.throws(()=>parseDirectory("<html>challenge</html>","/tv/uk/"));
  assert.throws(()=>parseDirectory(page,"/x.php"));
});
test("genre directories read country labels and protect excluded genres",()=>{
  const results=parseDirectory(card("news-channel","Channel A","Entertainment"),"/live/news/world-news/");
  assert.equal(results[0].country,"GB");assert.equal(results[0].category,"News");
  const music=parseDirectory(card("mislabeled","Channel B","Entertainment"),"/live/music/");
  assert.equal(music[0].excluded,true);
  assert.equal(parseDirectory(card("random","Channel C","Entertainment"),"/tv/uk/gaming/")[0].excluded,true);
  assert.equal(validMeta("fm-test","Test FM","entertainment","uk").excluded,true);
  assert.equal(validMeta("radio-test","Rádio Test","entertainment","br").excluded,true);
});
test("public guide only uses exact sitemap slugs, correctly normalizes regions",()=>{
  const a=[["Sky News","","entertainment","uk",1],["Channel B","custom-slug","sports","saudi",1],["Radio Jazz","","music","us",1],["Not in sitemap","","sports","ca",0]];
  const rows=parseGuide("<script>window.__IDX="+JSON.stringify(a)+";window.__IDXURL=\"\";</script>",new Set(["sky-news","custom-slug","radio-jazz"]));
  assert.equal(rows.length,3); assert.equal(rows[1].country,"SA");assert.equal(rows[2].excluded,true);
});
test("detail parser requires canonical channel and exact published iframe",()=>{
  const html='<link rel="canonical" href="https://watchnonstop.com/channel/sky-news/"><nav><a href="/tv/uk/">United Kingdom</a></nav><h1>Sky News &middot; live stream</h1><div class="fact"><b>Category</b><span>Entertainment</span></div><textarea id="ec">&lt;iframe src="https://watchnonstop.com/embed/sky-news/"&gt;&lt;/iframe&gt;</textarea>';
  assert.deepEqual(parseDetail(html,"sky-news"),meta);
  assert.throws(()=>parseDetail(html.replace("/embed/sky-news/","/embed/other/"),"sky-news"));
  assert.throws(()=>parseDetail(html,"other"));
});
test("candidate creation validates provider metadata and excludes music and non-TV listings",()=>{
  const result=channelFromMeta(meta);
  assert.equal(result.embed_url,"https://watchnonstop.com/embed/sky-news/");
  assert.equal(result.provider_key,"watchnonstop:sky-news");
  assert.equal(result.is_active,true);
  assert.equal(channelFromMeta({...meta,slug:"../../other"}),null);
  assert.equal(channelFromMeta({...meta,excluded:true}),null);
  assert.equal(channelFromMeta({...meta,title:"4Music"}),null);
  assert.equal(channelFromMeta({...meta,title:"Cocomelon"}),null);
});
test("conservative global cross-provider deduplication retains disabled entries and non-Latin names",()=>{
  const existingKeys=new Set(["watchnonstop:existing"]);
  const existingTitles=new Set([channelTitleKey("SKY NEWS HD"),channelTitleKey("NBC News NOW"),channelTitleKey("ABC News Live")]);
  const rows=[meta,validMeta("nbc-news","NBC News","entertainment","us"),validMeta("abc-news","ABC News","entertainment","us"),validMeta("gb-news","GB News","entertainment","uk"),validMeta("gb-news-alt","GB NEWS HD","entertainment","uk"),validMeta("existing","Something Else","sports","us")];
  const r=novelWatchRows(rows,existingKeys,existingTitles);
  assert.equal(r.next.length,1);assert.equal(r.next[0].title,"GB News");assert.equal(r.skipped,5);
  assert.notEqual(channelTitleKey("東京"),channelTitleKey("北京"));
  assert.equal(existingKeys.size,1);assert.equal(existingTitles.size,3);
});
test("backend denies non-admins before any outbound request",async()=>{
  globalThis.__testClient={auth:{me:async()=>({role:"user"})}};
  globalThis.fetch=async()=>{throw new Error("Must not fetch")};
  const r=await handler(new Request("https://x.test/",{method:"POST",body:JSON.stringify({mode:"discover"})}));
  assert.equal(r.status,403);
});
test("backend rejects arbitrary URLs and stops on upstream rate limits",async()=>{
  globalThis.__testClient={auth:{me:async()=>({role:"admin"})}};
  let calls=0;
  globalThis.fetch=async(url,options)=>{calls++;assert.equal(url,"https://watchnonstop.com/tv/uk/");assert.equal(options.redirect,"manual");return new Response("",{status:429});};
  const req=body=>new Request("https://x.test/",{method:"POST",body:JSON.stringify(body)});
  assert.equal((await handler(req({mode:"directory",path:"https://evil.test"}))).status,400);
  assert.equal(calls,0);
  assert.equal((await handler(req({mode:"directory",path:"/tv/uk/"}))).status,429);
  assert.equal(calls,1);
});
