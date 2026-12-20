export function wrestlingRoot(franchises){
 return franchises.find(f=>!f.parent_id&&String(f.title).toLowerCase()==='wrestling');
}
export function wrestlingFranchiseIds(franchises){
 const root=wrestlingRoot(franchises),ids=new Set(root?[root.id]:[]);
 for(let i=0;i<franchises.length;i++)for(const f of franchises)if(ids.has(f.parent_id))ids.add(f.id);
 return ids;
}
// Latest actual airing per series and enclosing collection; future episodes do not count.
export function wrestlingAirDates(franchises,series,videos,now=Date.now()){
 const parent=new Map(franchises.map(f=>[f.id,f.parent_id]));
 const seriesParent=new Map(series.map(s=>[s.id,s.franchise_id]));
 const dates=new Map();
 const stamp=row=>{
   const value=row.release_date||row.release_datetime||(row.release_year?String(row.release_year):'');
   const n=Date.parse(value);return Number.isFinite(n)&&n<=now?n:0;
 };
 const record=(id,n)=>{if(id&&n>(dates.get(id)||0))dates.set(id,n);};
 const ancestors=(id,n)=>{const seen=new Set();while(id&&!seen.has(id)){seen.add(id);record(id,n);id=parent.get(id);}};
 for(const s of series){const n=stamp(s);record(s.id,n);ancestors(s.franchise_id,n);}
 for(const v of videos){if(v.is_adult)continue;const n=stamp(v);record(v.id,n);if(v.series_id){record(v.series_id,n);ancestors(seriesParent.get(v.series_id),n);}else ancestors(v.franchise_id,n);}
 return dates;
}
export function wrestlingCollectionComparator(dates,parentTitle=''){
 const rank=f=>/ historical weekly shows$/i.test(f.title)?3:/ weekly(?: shows)?$/i.test(f.title)?0:/ppvs|premium live events/i.test(f.title)?1:/other shows & specials/i.test(f.title)?2:3;
 return (a,b)=>{
   const ordered=/^(WWE|AEW|TNA) Weekly$/i.test(parentTitle);
   const pinned=rank(a)-rank(b);
   if(pinned)return pinned;
   if(ordered||rank(a)<3){const delta=(a.sort_order||0)-(b.sort_order||0);if(delta)return delta;}
   return (dates.get(b.id)||0)-(dates.get(a.id)||0)||a.title.localeCompare(b.title);
 };
}
