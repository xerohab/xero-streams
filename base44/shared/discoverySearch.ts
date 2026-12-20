import {normalizeTitle} from './catalogDiscoveryScan.ts';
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
