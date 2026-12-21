// A named season folder supplies a fallback only for missing season numbers.
export function namedSeason(title){
 const match=String(title||'').trim().match(/^(.*?)(?:\bseason|\bseries)\s*(\d+)\s*$/i);
 if(!match)return null;
 const number=Number(match[2]);if(!Number.isSafeInteger(number)||number<1||number>999)return null;
 return {number,base:match[1].trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()};
}
export function seasonOf(episode,series){
 const n=Number(episode?.season_number);
 return Number.isSafeInteger(n)&&n>0?n:(namedSeason(series?.title)?.number||0);
}
export function sameSeasonCollection(a,b){
 if(a?.id===b?.id)return true;
 const x=namedSeason(a?.title),y=namedSeason(b?.title);
 return Boolean(x&&y&&x.base===y.base&&a?.franchise_id&&a.franchise_id===b?.franchise_id);
}
