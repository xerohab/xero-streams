import test from "node:test";
import assert from "node:assert/strict";
import {groupLiveChannels,parseLiveUrl,parseWatchNonStopUrl,liveDisplayKey} from "../src/lib/liveChannels.js";

const frame=(title,country,cid,id,category="Entertainment")=>({...parseLiveUrl("https://framextv.app/embed/live/example?country="+country+"&cid="+cid),title,id,category,is_active:true});
const watch=(title,country,id)=>({...parseWatchNonStopUrl("https://watchnonstop.com/embed/example/",country),title,id,category:"Entertainment",is_active:true});
test("channel guide groups old repeated display names without losing any feed",()=>{
  const first=frame("Channel A","GB","1","a");
  const second=frame(" channel A ","GB","2","b");
  const third=watch("Channel A","GB","c");
  const differentCountry=frame("Channel A","US","4","d");
  const differentCategory=frame("Channel A","GB","5","e","News");
  const invalid={...first,id:"f",embed_url:"https://other.invalid"};
  const groups=groupLiveChannels([first,second,third,differentCountry,differentCategory,invalid,first]);
  assert.equal(groups.length,3);
  assert.deepEqual(groups[0].feeds.map(r=>r.id),["a","b","c"]);
  assert.equal(groups[0].channel,first);
  assert.equal(groups[1].feeds[0],differentCountry);
  assert.equal(groups[2].feeds[0],differentCategory);
  assert.equal(liveDisplayKey(first),liveDisplayKey(second));
  assert.equal(new Set(groups.flatMap(g=>g.feeds.map(x=>x.id))).size,5);
});
