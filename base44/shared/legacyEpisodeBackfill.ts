import {normalizeTitle} from './catalogDiscoveryScan.ts';
import {ensureSeriesFranchise} from './importFranchise.ts';
import {validId,imageUrl} from './discoveryImport.ts';

export function legacyEpisodeIndex(existing:any[],episodes:any[]){
 const numbers=new Map<number,any[]>(),uncertain:any[]=[];
 const expected=new Set(episodes.map(e=>e.episode_number));
 for(const video of existing){
  const title=normalizeTitle(video.title),label=title.match(/^(?:episode|ep)\s*(\d+)$/),exact=episodes.filter(e=>normalizeTitle(e.title)===title&&title);
  let num=label?Number(label[1]):exact.length===1?exact[0].episode_number:Number(video.episode_number);
  if(!expected.has(num)){
   if(/\b(?:special|christmas|behind the scenes|trailer|bonus|olympics|farewell|fairwell)\b/.test(title))continue;
   uncertain.push(video);continue;
  }
  numbers.set(num,[...(numbers.get(num)||[]),video]);
 }
 // Duplicate legacy records are never deleted or changed. If two distinct titles
 // claim the same episode, leave that season for review rather than guess.
 for(const rows of numbers.values())if(rows.length>1&&new Set(rows.map(v=>normalizeTitle(v.title))).size>1)uncertain.push(...rows);
 return {numbers,uncertain};
}
export async function legacySeasonParent(db:any,row:any,meta:any,season:number,b:any){
 const map=row.legacy_seasons;
 if(!Array.isArray(map)||!map.length||map.length>999||map.some((x:any)=>!validId(x.season,999)||typeof x.series_id!=='string')||new Set(map.map((x:any)=>x.season)).size!==map.length||new Set(map.map((x:any)=>x.series_id)).size!==map.length)throw Error('Invalid legacy season map');
 const mapped=map.find((x:any)=>x.season===season);
 const firstRows=await db.Series.filter({id:map[0].series_id},'id',2),first=firstRows.length===1?firstRows[0]:null;
 if(!first||first.is_adult)throw Error('Missing legacy series');
 let franchiseId=row.legacy_franchise_id||first.franchise_id||'';
 if(mapped){
  const rows=await db.Series.filter({id:mapped.series_id},'id',2),parent=rows.length===1?rows[0]:null;
  if(!parent||parent.is_adult||parent.tmdb_id&&parent.tmdb_id!==row.external_id||franchiseId&&parent.franchise_id!==franchiseId)throw Error('Legacy season identity changed');
  return {parent,map,franchiseId};
 }
 let anchor=first;
 if(!franchiseId){anchor=await ensureSeriesFranchise(db,first);franchiseId=anchor.franchise_id||'';}
 if(!franchiseId)throw Error('Missing legacy franchise');
 const title=meta.title+' Season '+season;
 const hits=await db.Series.filter({title,franchise_id:franchiseId},'id',2);
 if(hits.length>1||hits.some((v:any)=>v.is_adult||v.tmdb_id&&v.tmdb_id!==row.external_id))throw Error('Conflicting season');
 const {tmdb_id,...safeMeta}=meta;
 const parent=hits[0]||await db.Series.create({...safeMeta,title,franchise_id:franchiseId,sort_order:season,cover_image:imageUrl(b.season?.poster_path)||meta.cover_image||anchor.cover_image||''});
 if(!parent?.id||map.some((x:any)=>x.series_id===parent.id))throw Error('Invalid new season');
 const next=[...map,{season,series_id:parent.id}];
 await db.DiscoveryCandidate.update(row.id,{legacy_seasons:next,legacy_franchise_id:franchiseId});
 return {parent,map:next,franchiseId};
}
