import {retryAfter} from '../../shared/importBudget.ts';
import {organiseCatalogue} from "../../shared/franchiseOrganisation.ts";
import {publishDue,publishImportedDue} from "../../shared/scheduledPublishing.ts";
import {createClientFromRequest} from 'npm:@base44/sdk@0.8.52';
import {publicCatalogueRecord,catalogueRankings} from '../../shared/homepageSnapshot.ts';
export default async function(req:Request):Promise<Response>{
 try{
  const presented=req.headers.get('x-scanner-token');
  const trusted=['XERO_SCANNER_TOKEN','XERO_LINUX_SCANNER_TOKEN'].some(name=>{const token=Deno.env.get(name);return !!token&&token===presented;});
  if(!trusted)return Response.json({error:'Forbidden'},{status:403});
  const body=await req.json().catch(()=>({}));
  const kinds:any={videos:'Video',series:'Series',franchises:'Franchise',curated:'CuratedCollection'};
  if(!['rankings','releases','organise'].includes(body.kind)&&!Object.hasOwn(kinds,body.kind))return Response.json({error:'Invalid kind'},{status:400});
  const offset=body.offset??0;
  if(!Number.isSafeInteger(offset)||offset<0||offset>500000)return Response.json({error:'Invalid offset'},{status:400});
  if(body.since&&(!Number.isFinite(Date.parse(body.since))||Date.parse(body.since)>Date.now()))return Response.json({error:'Invalid date'},{status:400});
  const db=createClientFromRequest(req).asServiceRole.entities;
  if(body.kind==='organise')return Response.json(await organiseCatalogue(db,12,body.since));
  if(body.kind==='releases'){const now=new Date();return Response.json({manual:await publishDue(db,now,5,true),imported:await publishImportedDue(db,now,5,true)});}
  if(body.kind==='rankings')return Response.json({rankings:await catalogueRankings(db)});
  const entity=db[kinds[body.kind]], limit=1000;
  const keyset=body.cursor_mode===true;
  if(keyset&&body.after!==undefined&&(typeof body.after!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(body.after)))return Response.json({error:'Invalid cursor'},{status:400});
  const filter={...(body.since?{updated_date:{$gte:body.since}}:{}),...(keyset&&body.after?{id:{$gt:body.after}}:{})};
  const rows=Object.keys(filter).length?await entity.filter(filter,'id',limit,keyset?0:offset):await entity.list('id',limit,keyset?0:offset);
  if(!Array.isArray(rows)||rows.length>limit)throw Error('Invalid catalogue page');
  const data=rows.map(v=>body.ids_only===true?{id:v.id}:body.kind==='curated'?(v.enabled?{id:v.id,name:v.name,titles:v.titles,sort_order:v.sort_order}:{id:v.id,removed:true}):publicCatalogueRecord(v,body.kind));
  return Response.json({rows:data,next:rows.length===limit?offset+limit:null,...(keyset?{next_after:rows.length===limit?rows.at(-1)?.id:null}:{})});
 }catch(e:any){const status=Number(e?.response?.status||e?.status);return Response.json({error:'Snapshot unavailable'},{status:status===429?429:503,...(status===429?{headers:{'Retry-After':String(retryAfter(e))}}:{})});}
}
