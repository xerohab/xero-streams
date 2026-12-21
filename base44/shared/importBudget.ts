export type Usage={reads:number,gets:number,creates:number,updates:number,bulk:number,deletes:number};
const keys=['reads','gets','creates','updates','bulk','deletes'] as const;
export const emptyUsage=():Usage=>({reads:0,gets:0,creates:0,updates:0,bulk:0,deletes:0});
export class ImportBudgetStop extends Error{constructor(){super('Import budget reached');this.name='ImportBudgetStop';}}
export function retryAfter(e:any):number{
 const h=e?.response?.headers||e?.headers;
 const raw=typeof h?.get==='function'?h.get('retry-after'):h?.['retry-after']??h?.['Retry-After'];
 const n=Number(raw);if(raw!=null&&Number.isFinite(n)&&n>=0)return Math.max(1,Math.ceil(n));
 const date=Date.parse(String(raw||''));return Number.isFinite(date)?Math.max(1,Math.ceil((date-Date.now())/1000)):90;
}
export function rateLimited(e:any){return Number(e?.response?.status||e?.status)===429;}
export function budgetDb(db:any,requested:any,usage=emptyUsage()){
 const ceiling:Usage={reads:60,gets:100,creates:60,updates:90,bulk:35,deletes:0};
 const cap=Object.fromEntries(keys.map(k=>[k,Math.min(ceiling[k], Math.max(0,Number.isSafeInteger(requested?.[k])?requested[k]:ceiling[k]))])) as Usage;
 const methods:Record<string,keyof Usage>={list:'reads',filter:'reads',count:'reads',get:'gets',create:'creates',update:'updates',bulkCreate:'bulk',updateMany:'bulk',upsert:'bulk',delete:'deletes',deleteMany:'deletes'};
 const franchiseCache=new Map<string,any>();
 return {usage,db:new Proxy(db,{get(target,entity,receiver){
  const original=Reflect.get(target,entity,receiver);if(!original||typeof original!=='object')return original;
  return new Proxy(original,{get(obj,method){
   const fn=Reflect.get(obj,method);if(typeof fn!=='function')return fn;
   return async(...args:any[])=>{
    const kind=methods[String(method)];
    const cached=entity==='Franchise'&&(method==='filter'||method==='list'),cacheKey=cached?JSON.stringify([method,args]):'';
    if(cached&&franchiseCache.has(cacheKey))return franchiseCache.get(cacheKey);
    if(kind){if(usage[kind]>=cap[kind])throw new ImportBudgetStop();usage[kind]++;}
    const r=await fn.apply(obj,args);
    if(entity==='Franchise'){
     if(cached)franchiseCache.set(cacheKey,r);
     else if(method==='create'&&r?.id){
      // A new child must invalidate its own title, sibling and full-list query,
      // but does not invalidate unrelated already-verified parent lookups.
      for(const key of franchiseCache.keys()){
       const [op,params]=JSON.parse(key),q=params[0];
       const compatible=op==='list'||!q||Object.entries(q).every(([k,v]:any)=>v?.$in?Array.isArray(v.$in)&&v.$in.includes(r[k]):r[k]===v);
       if(compatible)franchiseCache.delete(key);
      }
     }else if(method==='update'&&args[1]&&Object.keys(args[1]).every(k=>k==='cover_image')){
      for(const [key,value] of franchiseCache){if(Array.isArray(value))franchiseCache.set(key,value.map((v:any)=>v.id===args[0]?{...v,...args[1]}:v));else franchiseCache.delete(key);}
     }else if(kind&&kind!=='gets')franchiseCache.clear();
    }
    return r;
   };
  }});
 }})};
}
