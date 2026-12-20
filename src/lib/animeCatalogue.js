export const hasAnimeGenre = record => [...(Array.isArray(record?.genres)?record.genres:[]),record?.category].some(x=>typeof x==='string'&&x.trim().toLowerCase()==='anime');
export function partitionAnime(series,videos,franchises=[]){
 const byId=new Map(franchises.map(f=>[f.id,f]));
 const animeFranchise=id=>{const seen=new Set();while(id&&!seen.has(id)){seen.add(id);const f=byId.get(id);if(!f)return false;if(hasAnimeGenre(f))return true;id=f.parent_id;}return false;};
 const animeSeries=series.filter(s=>hasAnimeGenre(s)||animeFranchise(s.franchise_id));
 const seriesIds=new Set(animeSeries.map(s=>s.id));
 const animeVideos=videos.filter(v=>hasAnimeGenre(v)||seriesIds.has(v.series_id)||animeFranchise(v.franchise_id));
 const videoIds=new Set(animeVideos.map(v=>v.id));
 return {animeSeries,animeVideos,otherSeries:series.filter(s=>!seriesIds.has(s.id)),otherVideos:videos.filter(v=>!videoIds.has(v.id))};
}
