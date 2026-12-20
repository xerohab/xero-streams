import {normalizeTitle} from './catalogDiscoveryScan.ts';

// Keep episode and series identifiers stable; seasons remain episode metadata.
export async function ensureSeriesFranchise(db:any,series:any){
 if(!series?.id||series.is_adult||series.franchise_id)return series;
 const hits=(await db.Franchise.filter({title:series.title},'id',10)).filter((f:any)=>!f.is_adult&&!f.parent_id);
 if(hits.length>1)return series;
 const f=hits[0]||await db.Franchise.create({title:series.title,description:series.description||'',cover_image:series.cover_image||'',genres:series.genres||[]});
 if(!f?.id)throw Error('Missing franchise id');
 await db.Series.update(series.id,{franchise_id:f.id});
 return {...series,franchise_id:f.id};
}
export async function movieCollection(db:any,detail:any){
 const c=detail?.belongs_to_collection;
 if(!c||!Number.isSafeInteger(c.id)||c.id<=0||typeof c.name!=='string'||!c.name.trim())return {};
 const title=c.name.trim().slice(0,200);
 const existing=await db.Franchise.list('id',500);
 const hits=existing.filter((f:any)=>!f.is_adult&&!f.parent_id&&normalizeTitle(f.title).replace(/ collection$/,'')===normalizeTitle(title).replace(/ collection$/,''));
 if(hits.length>1)return {};
 const f=hits[0]||await db.Franchise.create({title,cover_image:typeof c.poster_path==='string'&&/^\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/.test(c.poster_path)?'https://image.tmdb.org/t/p/w500'+c.poster_path:typeof detail.poster_path==='string'&&/^\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/.test(detail.poster_path)?'https://image.tmdb.org/t/p/w500'+detail.poster_path:''});
 return f?.id?{franchise_id:f.id}:{};
}
