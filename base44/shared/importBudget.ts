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
 let franchiseIndex:any[]|null=null;
 return {usage,db:new Proxy(db,{get(target,entity,receiver){
  const original=Reflect.get(target,entity,receiver);if(!original||typeof original!=='object')return original;
  return new Proxy(original,{get(obj,method){
   const fn=Reflect.get(obj,method);if(typeof fn!=='function')return fn;
   return async(...args:any[])=>{
    const kind=methods[String(method)];
    const cached=entity==='Franchise'&&(method==='filter'||method==='list'),cacheKey=cached?JSON.stringify([method,args]):'';
    const query=method==='filter'?args[0]:{},sort=method==='filter'?args[1]:args[0],lim=method==='filter'?args[2]:args[1],offset=method==='filter'?args[3]:args[2];
    const canIndex=cached&&typeof obj.list==='function'&&sort==='id'&&query&&Object.entries(query).every(([k,v]:any)=>['id','title','parent_id'].includes(k)&&(typeof v==='string'||v===null||(v&&Array.isArray(v.$in)&&Object.keys(v).length===1)));
    if(canIndex){
     if(!franchiseIndex){
      const complete:any[]=[],seen=new Set();
      for(let page=0;page<20;page++){
       if(usage.reads>=cap.reads)throw new ImportBudgetStop();usage.reads++;
       const rows=await obj.list('id',1000,page*1000);
       if(!Array.isArray(rows)||rows.length>1000||rows.some((v:any)=>!v.id||seen.has(v.id)))throw Error('Incomplete franchise snapshot');
       for(const row of rows){seen.add(row.id);complete.push(row);}
       if(rows.length<1000){franchiseIndex=complete;break;}
      }
      if(!franchiseIndex)throw Error('Franchise snapshot too large');
     }
     return franchiseIndex.filter(r=>Object.entries(query).every(([k,v]:any)=>v?.$in?v.$in.includes(r[k]):r[k]===v)).sort((a,b)=>a.id.localeCompare(b.id)).slice(offset||0,(offset||0)+(lim||100));
    }
    if(cached&&franchiseCache.has(cacheKey))return franchiseCache.get(cacheKey);
    if(kind){if(usage[kind]>=cap[kind])throw new ImportBudgetStop();usage[kind]++;}
    const r=await fn.apply(obj,args);
    if(entity==='Franchise'){
     if(franchiseIndex&&method==='create'&&r?.id)franchiseIndex.push(r);else if(franchiseIndex&&method==='update')franchiseIndex=franchiseIndex.map(v=>v.id===args[0]?{...v,...args[1]}:v);else if(franchiseIndex&&kind&&!['reads','gets'].includes(kind))franchiseIndex=null;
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
