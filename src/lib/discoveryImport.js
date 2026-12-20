import {base44} from "@/api/base44Client";
export const tmdbPoster=path=>typeof path==="string"&&/^\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/.test(path)?"https://image.tmdb.org/t/p/w500"+path:"";
export async function discoveryImport(action,data={}){
 const r=await base44.functions.invoke("frameXDiscoveryImport",{action,...data});
 if(!r.data||r.data.error)throw Error(r.data?.error||"Discovery import unavailable");return r.data;
}
