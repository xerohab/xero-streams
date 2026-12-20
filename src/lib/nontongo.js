export const NONTONGO_ORIGIN="https://www.nontongo.win";
const pos=(n,max)=>Number.isSafeInteger(n)&&n>0&&n<=max;
// The public player only accepts a backend-authorized mapping; admin preview uses
// the same validated coordinates but never switches on public availability.
export function nontongoUrl(mapping,{preview=false}={}){
 if(mapping?.provider!=="framextv"||(!preview&&mapping.nontongo_available!==true&&mapping.nontongo_verified!==true)||!pos(mapping.tmdb_id,999999999))return null;
 const movie=mapping.season===0&&mapping.episode===0;
 if(!movie&&(!pos(mapping.season,999)||!pos(mapping.episode,9999)))return null;
 return new URL(movie?"/embed/movie/"+mapping.tmdb_id:"/embed/tv/"+mapping.tmdb_id+"/"+mapping.season+"/"+mapping.episode,NONTONGO_ORIGIN).href;
}
