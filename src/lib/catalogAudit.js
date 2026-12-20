export function auditCatalog(videos,series) {
 const groups=new Map(),seq=new Map(),issues=[];
 for(const v of videos){
  if(v.content_type==="episode"||v.series_id){
   if(!v.series_id||!Number.isInteger(v.episode_number)||v.episode_number<1)continue;
   const season=Number(v.season_number)||1,key=v.series_id+":"+season;
   if(!seq.has(key))seq.set(key,{seriesId:v.series_id,season,episodes:new Set()});
   seq.get(key).episodes.add(v.episode_number);
   const id="ep:"+key+":"+v.episode_number; if(!groups.has(id))groups.set(id,[]);groups.get(id).push(v);
  }else if(v.content_type==="movie"&&v.title){
   const key="movie:"+v.title.toLowerCase().trim().replace(/\s+/g," ")+":"+(v.release_year||"unknown");
   if(!groups.has(key))groups.set(key,[]);groups.get(key).push(v);
  }
 }
 for(const values of groups.values())if(values.length>1)issues.push({type:"Possible duplicate",label:values[0].title,ids:values.map(v=>v.id)});
 const byId=new Map(series.map(s=>[s.id,s]));
 for(const group of seq.values()){
  const s=byId.get(group.seriesId);const expected=String(s?.runtime_or_episodes||"").match(/^\s*(\d{1,3})\s+episodes?\s*$/i);
  const max=Math.min(500,Math.max(...group.episodes,expected?Number(expected[1]):0));const missing=[];
  for(let n=1;n<=max;n++)if(!group.episodes.has(n))missing.push(n);
  if(missing.length)issues.push({type:"Possible episode gap",label:(s?.title||group.seriesId)+" · Season "+group.season+" · Missing "+missing.join(", "),ids:[]});
 }
 return issues;
}
