import test from 'node:test';
import assert from 'node:assert/strict';
import {youtubeApi} from '../base44/shared/youtubeApi.ts';
test('YouTube proxy sends key only as header and limits requests to official metadata',async()=>{
 const channel='UCJ5v_MCY6GNUBTO8-D3XoAg';
 const r=await youtubeApi({endpoint:'channels',params:{id:channel}},'test-key',async(url,options)=>{
  assert.equal(url.hostname,'www.googleapis.com');assert.equal(url.searchParams.get('key'),null);assert.equal(options.headers['x-goog-api-key'],'test-key');return new Response(JSON.stringify({items:[{id:channel}]}));
 });
 assert.equal(r.status,'ok');assert.equal((await youtubeApi({endpoint:'channels',params:{id:'other'}},'test-key')).status,'invalid');
 assert.equal((await youtubeApi({endpoint:'channels',params:{id:channel}},undefined)).status,'missing_key');
});
