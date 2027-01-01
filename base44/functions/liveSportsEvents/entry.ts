import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const KEY = 'sports-v1';
const TTL = 4 * 60 * 1000;
const STALE_LIMIT = 30 * 60 * 1000;
const CHUNK_SIZE=2500;
const CHUNK_FIELDS=['events_json',...Array.from({length:31},(_,i)=>'chunk_'+String(i+1).padStart(2,'0'))];
export function encodeScheduleChunks(events:any[]) {
  const json=JSON.stringify(events);
  if(json.length>CHUNK_SIZE*CHUNK_FIELDS.length)throw Error('Schedule exceeds safe cache capacity');
  return Object.fromEntries(CHUNK_FIELDS.map((field,i)=>[field,json.slice(i*CHUNK_SIZE,(i+1)*CHUNK_SIZE)]));
}
const ROOT = 'https://api.framextv.app/api/live/channels';
let memory: any = null;
let pending: Promise<any> | null = null;
let retryAt = 0;

// Schedule metadata only: never request media, signed manifests, or player internals.
export function normalizeSportsEvent(row: any, now = Date.now()) {
  if (row?.sourceKind !== 'sports' || row.category !== 'Sports' || !['live','upcoming'].includes(row.liveState)) return null;
  const title = typeof row.title === 'string' ? row.title.trim() : '';
  const sport = typeof row.sport === 'string' ? row.sport.trim() : '';
  // West Ham-specific fixtures/channels were retired; keep the sports hub generic.
  if (/\bwest[\s-]*ham\b/i.test(title) || /\bwest[\s-]*ham\b/i.test(sport)) return null;
  const channelId = row.channelId, country = row.countryCode;
  const startsAt = row.startsAt, endsAt = row.endsAt;
  if (!title || title.length > 200 || !sport || sport.length > 60 || typeof channelId !== 'string' || !/^[a-zA-Z0-9_-]{1,120}$/.test(channelId) || typeof country !== 'string' || !/^(?:[A-Z]{2}|INTL)$/.test(country)) return null;
  if (!Number.isSafeInteger(startsAt) || !Number.isSafeInteger(endsAt) || endsAt <= startsAt || endsAt * 1000 <= now || startsAt * 1000 > now + 31 * 86400000 || startsAt * 1000 < now - 7 * 86400000) return null;
  // Preserve only a direct HTTPS artwork URL supplied as event metadata; never accept stream/player URLs.
  const artworkCandidate = [row.imageUrl,row.image_url,row.image,row.artwork,row.poster,row.thumbnail].find(value => typeof value === 'string' && value.length <= 2048);
  let imageUrl = '';
  if (artworkCandidate) {
    try { const image = new URL(artworkCandidate); if (image.protocol === 'https:' && !image.username && !image.password && !image.port && !image.hash) imageUrl = image.href; } catch {}
  }
  return {id: country + ':' + channelId, channelId, country, title, sport, startsAt, endsAt, state: row.liveState, feedCount: Number.isSafeInteger(row.feedCount) && row.feedCount > 0 ? Math.min(row.feedCount, 50) : 1, ...(imageUrl ? {imageUrl} : {})};
}

export async function fetchSportsSchedule(now = Date.now(), fetcher = fetch) {
  const events = new Map<string,any>();
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page++) {
    const url = new URL(ROOT);
    url.search = new URLSearchParams({source:'events',perPage:'100',page:String(page)}).toString();
    let current=url.href, response:Response;
    const signal=AbortSignal.timeout(9000);
    const visited=new Set([current]);
    for(let followed=0;;followed++){
      response=await fetcher(new URL(current),{redirect:'manual',headers:{accept:'application/json'},signal});
      if(![301,302,303,307,308].includes(response.status)&&response.type!=='opaqueredirect')break;
      const location=response.headers.get('location');
      if(!location||followed>=2)throw Error('Schedule canonical redirect unavailable');
      const target=new URL(location,current);
      if(target.origin!==url.origin||target.username||target.password||target.hash||!['/api/live/channels','/api/live/channels/'].includes(target.pathname)||[...target.searchParams.keys()].length!==3||['source','perPage','page'].some(k=>target.searchParams.getAll(k).length!==1||target.searchParams.get(k)!==url.searchParams.get(k))||visited.has(target.href))throw Error('Schedule redirect did not preserve the authorised endpoint');
      current=target.href;visited.add(current);
    }
    if (!response.ok || !response.headers.get('content-type')?.includes('json')) throw Error('Schedule response unavailable: HTTP '+response.status);
    const data = await response.json();
    const p = data?.pager;
    if (data?.success !== true || data.source !== 'events' || !Array.isArray(data.channels) || data.channels.length > 100 || p?.page !== page || p?.perPage !== 100 || !Number.isInteger(p.totalPages) || p.totalPages < 0 || p.totalPages > 10 || (page > 1 && p.totalPages !== totalPages)) throw Error('Schedule pagination incomplete');
    totalPages = Math.max(1,p.totalPages);
    if (Boolean(p.hasMore) !== (page < totalPages)) throw Error('Schedule pagination inconsistent');
    for (const row of data.channels) {
      const event = normalizeSportsEvent(row, now);
      if (event) events.set(event.id,event);
    }
  }
  return [...events.values()].sort((a,b)=>Number(b.state==='live')-Number(a.state==='live') || a.startsAt-b.startsAt || a.id.localeCompare(b.id));
}

function visible(snapshot:any, stale=false) {
  const now=Date.now();
  return {updatedAt:snapshot.updatedAt, stale, events:snapshot.events.filter((e:any)=>e.endsAt*1000>now)};
}
function readSnapshot(row:any) {
  try {
    const events=JSON.parse(CHUNK_FIELDS.map(field=>row?.[field]||'').join('') || '[]');
    if (!Array.isArray(events) || !Number.isFinite(Date.parse(row?.fetched_at))) return null;
    const filtered = events.filter((event:any) => !/\bwest[\s-]*ham\b/i.test(String(event?.title || "")) && !/\bwest[\s-]*ham\b/i.test(String(event?.sport || "")));
    return {updatedAt:row.fetched_at,events:filtered};
  } catch { return null; }
}

export default async function (req:Request):Promise<Response> {
  const now=Date.now();
  if (memory && now-Date.parse(memory.updatedAt)<TTL) return Response.json(visible(memory));
  if (pending) {
    try { return Response.json(await pending); } catch { return Response.json({error:'Sports schedule temporarily unavailable'},{status:503}); }
  }
  pending=(async()=>{
    const db = createClientFromRequest(req).asServiceRole.entities;
    let row:any;
    try {
      const result = await db.LiveEventSchedule.filter({key:KEY},{sort:'-fetched_at',limit:1});
      row = (Array.isArray(result)?result:result?.items)?.[0];
      const saved=readSnapshot(row);
      if(saved && (!memory || Date.parse(saved.updatedAt)>Date.parse(memory.updatedAt))) memory=saved;
    } catch (error) { console.warn('Sports schedule cache read failed',String(error?.message||error).slice(0,200)); }
    if (memory && now-Date.parse(memory.updatedAt)<TTL) return visible(memory);
    try {
      if (now<retryAt) throw Error('Backoff');
      const events=await fetchSportsSchedule(now);
      const snapshot={updatedAt:new Date().toISOString(),events};
      // Persist one schedule snapshot; permanent LiveChannel rows are never accessed.
      try {
        const cacheFields={key:KEY,fetched_at:snapshot.updatedAt,...encodeScheduleChunks(events)};
        if(row?.id) await db.LiveEventSchedule.update(row.id,cacheFields);
        else await db.LiveEventSchedule.create(cacheFields);
      } catch(error) { console.warn('Sports schedule cache write failed',String(error?.message||error).slice(0,200)); }
      memory=snapshot;
      return visible(snapshot);
    } catch (error) {
      console.warn('Sports schedule refresh failed',String(error?.message||error).slice(0,200));
      retryAt=Date.now()+60000;
      if(memory && Date.now()-Date.parse(memory.updatedAt)<STALE_LIMIT) return visible(memory,true);
      throw Error('Schedule unavailable');
    }
  })();
  try { return Response.json(await pending); }
  catch { return Response.json({error:'Sports schedule temporarily unavailable'},{status:503}); }
  finally { pending=null; }
}
