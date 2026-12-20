const normalizeTitle=(x:unknown)=>String(x||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function isWweTitle(c:any){
 const title=normalizeTitle(c?.title);
 return (c?.kind==='tv'&&c.external_id===4656)||/^wwe\b/.test(title)||/^(the best of wwe|biography wwe legends)\b/.test(title)||/^wrestlemania\b/.test(title)||/^wwf\s+(?:wrestlemania|royal rumble|summer ?slam|survivor series|king of the ring|in your house|backlash|no mercy|fully loaded|judgment day|over the edge|unforgiven|no way out|armageddon|st valentine|one night only)\b/.test(title);
}
const groups=[
 ['WrestleMania',/\bwrestlemania\b/],['Royal Rumble',/\broyal rumble\b/],['SummerSlam',/\bsummer ?slam\b/],['Survivor Series',/\bsurvivor series\b/],['Money in the Bank',/\bmoney in the bank\b/],['Elimination Chamber',/\belimination chamber\b/],['Backlash',/\bbacklash\b/],['Night of Champions',/\bnight of champions\b/],['Clash of Champions',/\bclash of champions\b/],['King of the Ring',/\bking of the ring\b/],['Hell in a Cell',/\bhell in a cell\b/],['Extreme Rules',/\bextreme rules\b/],['TLC',/\b(?:tlc|tables ladders and chairs)\b/],['Payback',/\bpayback\b/],['Fastlane',/\bfastlane\b/],['Crown Jewel',/\bcrown jewel\b/],['Super ShowDown',/\bsuper show ?down\b/],['Starrcade',/\bstarrcade\b/],['Worlds Collide',/\bworlds collide\b/],['Wrestlepalooza',/\bwrestlepalooza\b/],['NXT TakeOver',/\bnxt takeover\b/],['In Your House',/\bin your house\b/],['No Mercy',/\bno mercy\b/],['No Way Out',/\bno way out\b/],['Unforgiven',/\bunforgiven\b/],['Armageddon',/\barmageddon\b/],['Judgment Day',/\bjudgment day\b/],['Vengeance',/\bvengeance\b/],['Bad Blood',/\bbad blood\b/],['Great American Bash',/\bgreat american bash\b/],['Over the Limit',/\bover the limit\b/],['One Night Stand',/\bone night stand\b/],['Evolution',/\bevolution\b/],['Bash in Berlin',/\bbash in berlin\b/],['Clash at the Castle',/\bclash at the castle\b/]
] as const;
export function wrestlingSection(title:string){
 const t=normalizeTitle(title);
 if(/\b(?:documentary|hall of fame|brothers of destruction|news dvd|biography|best of|john cena classic)\b/.test(t))return ['Wrestling Documentaries Collection','WWE Specials'];
 return ['WWE PPVs & Premium Live Events',groups.find(([,re])=>re.test(t))?.[0]||'Other WWE Events'];
}
async function group(db:any,title:string,parent_id:string|null,art=''){
 const arr=await db.Franchise.filter({title},'id',20),hits=arr.filter((f:any)=>(f.parent_id||null)===parent_id&&!f.is_adult);
 if(hits.length!==0)return hits[0];
 return db.Franchise.create({title,...(parent_id?{parent_id}:{}),genres:['Wrestling','Sports'],...(art?{cover_image:art}:{})});
}
export async function wweGroup(db:any,c:any,meta:any){
 if(!isWweTitle(c)&&c?.wwe!==true)return null;
 const root=await group(db,'Wrestling',null);
 if(c.kind==='tv'){
  const name=c.external_id===4656?'WWE Monday Night Raw':meta.title;
  return group(db,name,root.id,meta.cover_image||'');
 }
 const [category,name]=wrestlingSection(meta.title);
 const sub=await group(db,category,root.id);
 return group(db,name,sub.id,meta.thumbnail_url||'');
}
