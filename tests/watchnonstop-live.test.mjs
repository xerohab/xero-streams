import {test} from "node:test";
import assert from "node:assert/strict";
import {parseWatchNonStopUrl,validLiveChannel,parseLiveUrl,liveTitleIdentity} from "../src/lib/liveChannels.js";
import {parseLiveManifest} from "../src/lib/liveManifest.js";

const official="https://watchnonstop.com/embed/sky-news/";
const channel=parseWatchNonStopUrl(official,"GB");
test("official embed and detail URLs resolve to one provider key",()=>{
  assert.equal(channel.provider,"watchnonstop");
  assert.equal(channel.provider_key,"watchnonstop:sky-news");
  assert.deepEqual(channel,parseWatchNonStopUrl("https://watchnonstop.com/channel/sky-news/","GB"));
  assert.deepEqual(validLiveChannel(channel),channel);
});
test("WatchNonstop rejects other origins, raw streams, queries and invalid countries",()=>{
  for(const url of ["https://watchnonstop.com.evil.test/embed/sky-news/","https://watchnonstop.com@evil.test/embed/sky-news/","https://watchnonstop.com/stream.m3u8","http://watchnonstop.com/embed/sky-news/","https://watchnonstop.com/embed/sky-news/?x=1","https://watchnonstop.com/embed/sky-news/#x","https://watchnonstop.com/embed/sky-news/extra","https://user@watchnonstop.com/embed/sky-news/"])assert.equal(parseWatchNonStopUrl(url,"GB"),null,url);
  assert.equal(parseWatchNonStopUrl(official,""),null);
  assert.equal(parseWatchNonStopUrl(official,"UK GB"),null);
});
test("mismatched and noncanonical provider records are invalid",()=>{
  for(const changes of [{provider_key:"watchnonstop:gb-news"},{provider:"framextv"},{watch_url:"https://watchnonstop.com/channel/gb-news/"},{embed_url:"https://watchnonstop.com/channel/sky-news/"},{country:""}])assert.equal(validLiveChannel({...channel,...changes}),null);
});
test("FrameXTV opaque IDs and validation are unchanged",()=>{
  const p=parseLiveUrl("https://framextv.app/embed/live/example?country=GB&cid=9223372036854775807");
  assert.equal(p.provider_key,"GB:9223372036854775807");
  assert.deepEqual(validLiveChannel(p),p);
});
test("manifest accepts WatchNonstop JSON and CSV and excludes music, gaming and cams",()=>{
  const data=[{title:"Sky News",url:official,country:"GB",category:"News"},{title:"SKY NEWS",url:"https://watchnonstop.com/embed/sky-news-other/",country:"GB",category:"News"},{title:"4Music",url:"https://watchnonstop.com/embed/4music/",country:"GB",category:"Entertainment"},{title:"Game",url:"https://watchnonstop.com/embed/game/",country:"GB",category:"Gaming"},{title:"Camera",url:"https://watchnonstop.com/embed/camera/",country:"GB",category:"Live cams"}];
  const parsed=parseLiveManifest(JSON.stringify(data));
  assert.equal(parsed.rows.length,1);assert.equal(parsed.duplicates,1);assert.equal(parsed.excluded,3);assert.equal(parsed.errors.length,0);
  assert.equal(parseLiveManifest("title,url,country,category\nSky News,"+official+",GB,News").rows[0].provider_key,channel.provider_key);
  assert.equal(parseLiveManifest(JSON.stringify([{title:"Sky News",url:official}])).errors.length,1);
});
test("duplicate title identity tolerates casing and whitespace without conflating regions",()=>{
  assert.equal(liveTitleIdentity({country:"GB",title:" SKY   NEWS "}),liveTitleIdentity({country:"GB",title:"Sky News"}));
  assert.notEqual(liveTitleIdentity({country:"GB",title:"Sky News"}),liveTitleIdentity({country:"AU",title:"Sky News"}));
});
