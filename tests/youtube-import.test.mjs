import test from 'node:test';
import assert from 'node:assert/strict';
import {ingestYoutube,youtubeEmbed,youtubeCategory} from '../base44/shared/youtubeImport.ts';
const channel='UCJ5v_MCY6GNUBTO8-D3XoAg';
function mock(){
 const data={DiscoveryControl:[{id:'control',key:'tmdb',authorized:true,auto_all:true}],Video:[],Franchise:[],ProtectedMediaSource:[]};
 let id=0; const db=Object.fromEntries(Object.entries(data).map(([k,arr])=>[k,{filter:async q=>arr.filter(r=>Object.entries(q).every(([key,v])=>r[key]===v)),create:async d=>{const r={...d,id:'r'+(++id)};arr.push(r);return r;},update:async(id,d)=>Object.assign(arr.find(r=>r.id===id),d)}]));return {db,data};
}
test('official YouTube upcoming to playable, exact ID and local priority',async()=>{
 const {db,data}=mock();const video={id:'abcdefghijk',channel_id:channel,title:'WWE Kickoff',date:'2026-12-25T12:00:00Z',status:'upcoming',embeddable:true};
 const ingest=()=>ingestYoutube(db,{channel_id:channel,items:[video]});
 assert.equal((await ingest()).created,1);assert.equal(data.Video[0].coming_soon,true);assert.equal(await youtubeEmbed(db,data.Video[0]),null);
 video.status='live';assert.equal((await ingest()).updated,1);assert.equal(data.Video.length,1);assert.deepEqual(await youtubeEmbed(db,data.Video[0]),{provider:'youtube',youtube_id:video.id});
 data.ProtectedMediaSource.push({video_id:data.Video[0].id,video_url:'https://example.test/owned.mp4'});
 assert.equal(await youtubeEmbed(db,data.Video[0]),null);video.status='unavailable';assert.equal((await ingest()).skipped,1);
 assert.equal(youtubeCategory('WWE Highlights'),'Highlights & Clips');
 assert.equal((await ingestYoutube(db,{channel_id:'not-official',items:[video]})).status,'invalid');
});

test('added official channels route to their own promotion and remain embeddable',async()=>{
 const {youtubeChannels,youtubePromotion}=await import('../base44/shared/youtubeImport.ts');
 assert.equal(Object.keys(youtubeChannels).length,10);
 for(const [id,names] of Object.entries(youtubePromotion)){
  const {db,data}=mock();
  const video={id:'abcdefghijk',channel_id:id,title:'Full Match',date:'2020-01-01',status:'published',embeddable:true};
  assert.equal((await ingestYoutube(db,{channel_id:id,items:[video]})).created,1);
  assert.deepEqual(await youtubeEmbed(db,data.Video[0]),{provider:'youtube',youtube_id:video.id});
  const chain=[];let f=data.Franchise.find(f=>f.id===data.Video[0].franchise_id);
  while(f){chain.unshift(f.title);f=data.Franchise.find(p=>p.id===f.parent_id);}
  assert.deepEqual(chain,['Wrestling',...names,'Official YouTube',youtubeChannels[id],'Full Events & Matches']);
 }
 assert.equal(youtubeCategory('AEW Buy-In'),'Kickoffs & Pre-shows');
 assert.equal(youtubeCategory('Wrestling documentary'),'Documentaries');
});
