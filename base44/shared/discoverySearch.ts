import {normalizeTitle} from './catalogDiscoveryScan.ts';
// Queue user-supplied title names using the licensed metadata search only.
export function queueTitleBatch(cfg:any,queries:unknown,now=new Date(),makeId=()=>crypto.randomUUID()){
 if(!cfg?.authorized||!Array.isArray(queries)||!queries.length||queries.length>11||queries.some(q=>typeof q!=='string'||q.trim().length<2||q.trim().length>120||!normalizeTitle(q)))return {error:'Enter 1–11 title names, each 2–120 characters, with metadata permission enabled.'};
 const active=cfg.search_status==='queued';
 const pending=Array.isArray(cfg.search_queue)?cfg.search_queue:[];
 const seen=new Set<string>([...(active?[normalizeTitle(cfg.search_query)]:[]),...pending.map((j:any)=>normalizeTitle(j.query))]);
 const jobs:any[]=[];
 for(const raw of queries){const query=raw.trim(),normalized=normalizeTitle(query);if(seen.has(normalized))continue;seen.add(normalized);jobs.push({id:makeId(),query,requested_at:now.toISOString()});}
 if(pending.length+jobs.length>(active?10:11))return {error:'Search queue is full. Wait for the current jobs to finish.',full:true};
 if(!jobs.length)return {queued:0,patch:null};
 if(active)return {queued:jobs.length,patch:{search_queue:[...pending,...jobs]}};
 const [first,...rest]=[...pending,...jobs];
 return {queued:jobs.length,patch:{search_id:first.id,search_query:first.query,search_status:'queued',search_requested_at:first.requested_at,search_count:0,search_queue:rest}};
}
export function searchTerms(query:string){
 const key=normalizeTitle(query);
 if(key==='marvel'||key==='marvel cinematic universe'||key==='mcu')return ['Marvel','Avengers','Iron Man','Captain America','Thor','Spider-Man','Guardians of the Galaxy','Doctor Strange','Black Panther','X-Men'];
 if(key==='pokemon')return ['Pokémon'];
 return [query];
}
const accent:Record<string,string>={a:'[aàáâãäåā]',e:'[eèéêëē]',i:'[iìíîïī]',o:'[oòóôõöøō]',u:'[uùúûüū]',n:'[nñ]',c:'[cç]',y:'[yýÿ]'};
export function discoveryRegex(term:string){
 return normalizeTitle(term).split(' ').map(word=>Array.from(word).map(c=>accent[c]||c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('')).join('[^\\p{L}\\p{N}]+');
}
export function searchState(cfg:any,query:string){
 const term=normalizeTitle(query),current=normalizeTitle(cfg?.search_query);
 if(term&&term===current&&cfg?.search_status==='queued')return (cfg.search_history||[]).find((j:any)=>j.term===term&&j.status==='queued')||{status:'queued',count:0};
 if((cfg?.search_queue||[]).some((j:any)=>normalizeTitle(j.query)===term))return {status:'queued',count:0};
 const prior=(cfg?.search_history||[]).find((j:any)=>j.term===term);
 if(prior)return prior;
 if(term&&term===current&&cfg?.search_status)return {status:cfg.search_status,count:cfg.search_count||0};
 return null;
}
export function searchFilters(cfg:any,query:string){
 const term=normalizeTitle(query);if(!term)return [];
 const title={$regex:discoveryRegex(query),$options:'i'};
 const alternatives:any[]=[{title}];
 if(/^(?:wwe|wwe raw|wwe monday night raw|monday night raw)$/.test(term))alternatives.push({source:'tmdb',kind:'tv',external_id:4656});
 const stored=searchState(cfg,query);
 for(const kind of ['movie','tv']){const ids=stored?.[kind];if(Array.isArray(ids)&&ids.length)alternatives.push({source:'tmdb',kind,external_id:{$in:ids}});}
 if(['marvel','marvel cinematic universe','mcu'].includes(term))for(const alias of searchTerms(query))alternatives.push({title:{$regex:discoveryRegex(alias),$options:'i'}});
 return alternatives;
}
export function nextSearchState(cfg:any,jobId:string,status:string,matches:any[]){
 if(cfg?.search_id!==jobId||cfg.search_status!=='queued')return null;
 const term=normalizeTitle(cfg.search_query),prior=(cfg.search_history||[]).find((j:any)=>j.term===term&&j.status==='queued'),movie=[...new Set([...(prior?.movie||[]),...matches.filter(x=>x.kind==='movie').map(x=>x.external_id)])],tv=[...new Set([...(prior?.tv||[]),...matches.filter(x=>x.kind==='tv').map(x=>x.external_id)])];
 const history=[{term,status,count:movie.length+tv.length,movie,tv},...(cfg.search_history||[]).filter((x:any)=>x.term!==term)].slice(0,12);
 if(status==='queued')return {search_history:history,search_count:movie.length+tv.length};
 const [next,...rest]=cfg.search_queue||[];
 return {search_history:history,search_queue:rest,...(next?{search_id:next.id,search_query:next.query,search_status:'queued',search_requested_at:next.requested_at,search_count:0}:{search_status:status,search_count:movie.length+tv.length})};
}
