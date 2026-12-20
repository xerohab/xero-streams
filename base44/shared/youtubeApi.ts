import {youtubeChannels,validYoutubeId} from './youtubeImport.ts';
// Server-to-server metadata access; never return the API key or accept arbitrary URLs.
export async function youtubeApi(b:any,key:string|undefined,request=fetch){
 if(!key)return {status:'missing_key'};
 const channels=Object.keys(youtubeChannels),p=b.params||{},url=new URL('https://www.googleapis.com/youtube/v3/');
 const allowedChannel=(x:any)=>typeof x==='string'&&channels.includes(x);
 const set=(name:string,value:string)=>url.searchParams.set(name,value);
 if(b.endpoint==='channels'&&allowedChannel(p.id)){url.pathname+='channels';set('part','contentDetails');set('id',p.id);}
 else if(b.endpoint==='playlistItems'&&typeof p.playlistId==='string'&&channels.some(id=>'UU'+id.slice(2)===p.playlistId)){
  url.pathname+='playlistItems';set('part','contentDetails');set('playlistId',p.playlistId);set('maxResults','50');
  if(p.pageToken!==undefined){if(typeof p.pageToken!=='string'||p.pageToken.length>500||!/^[A-Za-z0-9_=-]+$/.test(p.pageToken))return {status:'invalid'};set('pageToken',p.pageToken);}
 }
 else if(b.endpoint==='videos'&&typeof p.id==='string'&&p.id.split(',').length<=50&&p.id.split(',').every(validYoutubeId)){
  url.pathname+='videos';set('part','snippet,contentDetails,status,liveStreamingDetails');set('id',p.id);
 }
 else if(b.endpoint==='search'&&allowedChannel(p.channelId)){url.pathname+='search';set('part','snippet');set('channelId',p.channelId);set('eventType','upcoming');set('type','video');set('maxResults','50');}
 else return {status:'invalid'};
 try{
  const result=await request(url,{headers:{'x-goog-api-key':key,accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!result.ok){let reason='';try{const error=await result.json();reason=String(error?.error?.errors?.[0]?.reason||'').replace(/[^a-zA-Z0-9_]/g,'').slice(0,80);}catch{}return {status:'api_error',http:result.status,reason};}
  const data=await result.json();if(!Array.isArray(data.items))return {status:'invalid_response'};
  return {status:'ok',data:{items:data.items,...(typeof data.nextPageToken==='string'?{nextPageToken:data.nextPageToken}:{})}};
 }catch{return {status:'connection_failed'};}
}
