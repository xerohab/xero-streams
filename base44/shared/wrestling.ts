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
export const wweGroup=(db:any,c:any,meta:any)=>wrestlingGroup(db,c,meta);

export const WRESTLING_SEARCH_GROUPS=[
 ['WWE','WWF','WrestleMania'],
 ['AEW','All Elite Wrestling','AEW Dynamite'],
 ['TNA Wrestling','TNA','Impact Wrestling'],
 ['NWA Wrestling','National Wrestling Alliance','NWA Powerrr'],
 ['NJPW','New Japan Pro Wrestling','New Japan Wrestling'],
 ['WCW','ECW','Ring of Honor'],
 ['Pro Wrestling','Professional Wrestling','Wrestling Documentary'],
 ['Stardom Wrestling','Pro Wrestling NOAH','DDT Pro Wrestling'],
 ['Lucha Libre AAA','CMLL','Lucha Underground'],
 ['Game Changer Wrestling','Major League Wrestling','Wrestling'],
] as const;
export const WRESTLING_SECTIONS=['WWE','TNA','AEW','NWA','NJPW','Others','Documentaries'] as const;
export function wrestlingPromotion(c:any){
 const t=normalizeTitle(c?.title),overview=normalizeTitle(c?.overview||c?.description),g=(c?.genres||[]).map(normalizeTitle);
 const pro=/\b(?:pro(?:fessional)? wrestling|wrestling promotion|wrestlers?|wrestling ring|wrestling match|wrestling federation)\b/.test(overview)||g.some(x=>x.startsWith('wrestling'));
 const doc=(g.some(x=>x.includes('documentary'))||c?.genre_ids?.includes(99)||/\b(?:documentary|biography|untold|hall of fame|wwe evil|dark side of the ring|wrestling with shadows|beyond the mat|the wrestlers|wrestling legends|wrestling documentary)\b/.test(t));
 const wwe=isWweTitle(c)||c?.wwe===true||/^(?:wwe|wwf)\b/.test(t)&&pro;
 let promo='';
 if(wwe)promo='WWE';
 else if(/^(?:aew|all elite wrestling)\b/.test(t))promo='AEW';
 else if(/^(?:tna|impact wrestling|total nonstop action)\b/.test(t))promo='TNA';
 else if(/^(?:njpw|new japan(?: pro)? wrestling)\b/.test(t))promo='NJPW';
 else if(/^(?:national wrestling alliance|nwa wrestling|nwa powerrr|nwa power|nwa shockwave|nwa hard times|nwa crockett cup|nwa anniversary)\b/.test(t)||/^nwa\b/.test(t)&&pro)promo='NWA';
 else if(/^(?:wcw|ecw|ring of honor|roh wrestling|roh death before dishonor|roh final battle|roh supercard|mlw|major league wrestling|gcw|game changer wrestling|lucha underground|lucha libre aaa|cmll|pro wrestling noah|ddt pro wrestling|world wonder ring stardom|stardom wrestling|chikara|progress wrestling|revpro|revolution pro wrestling|independent wrestling)\b/.test(t))promo='Others';
 else if(/\b(?:dark side of the ring|wrestling with shadows|beyond the mat|the wrestlers|wrestling documentary|wrestling legends|wrestling biography)\b/.test(t))promo='Documentaries';
 else if(pro&&/\bwrestling\b/.test(t))promo='Others';
 if(doc&&(promo||pro&&/\bwrestling\b/.test(t)))return 'Documentaries';
 return promo||null;
}
const specificEvents:Record<string,[string,RegExp][]>={
 AEW:[['All In',/\ball in\b/],['All Out',/\ball out\b/],['Double or Nothing',/\bdouble or nothing\b/],['Full Gear',/\bfull gear\b/],['Revolution',/\brevolution\b/],['Forbidden Door',/\bforbidden door\b/],['WrestleDream',/\bwrestledream\b/],['Dynasty',/\bdynasty\b/],["Worlds End",/\bworlds end\b/]],
 TNA:[['Bound for Glory',/\bbound for glory\b/],['Slammiversary',/\bslammiversary\b/],['Hard to Kill',/\bhard to kill\b/],['Rebellion',/\brebellion\b/],['Against All Odds',/\bagainst all odds\b/],['Turning Point',/\bturning point\b/],['Final Resolution',/\bfinal resolution\b/],['Genesis',/\bgenesis\b/],['Lockdown',/\blockdown\b/],['No Surrender',/\bno surrender\b/],['Victory Road',/\bvictory road\b/],['Destination X',/\bdestination x\b/]],
 NJPW:[['Wrestle Kingdom',/\bwrestle kingdom\b/],['G1 Climax',/\bg1 climax\b/],['Dominion',/\bdominion\b/],['New Japan Cup',/\bnew japan cup\b/],['Battle in the Valley',/\bbattle in the valley\b/],['Sakura Genesis',/\bsakura genesis\b/],['Wrestling Dontaku',/\bwrestling dontaku\b/],['Best of the Super Juniors',/\bbest of the super juniors\b/]],
 NWA:[['Crockett Cup',/\bcrockett cup\b/],['Hard Times',/\bhard times\b/],['Anniversary Events',/\b(?:anniversary|nwa [0-9]{2})\b/],['Into the Fire',/\binto the fire\b/]]
};
export async function wrestlingGroup(db:any,c:any,meta:any){
 const promotion=c.wrestling_promotion==='Documentaries'?'Documentaries':wrestlingPromotion({...c,...meta,title:c.title||meta.title})||c.wrestling_promotion;
 if(!promotion||!WRESTLING_SECTIONS.includes(promotion))return null;
 const root=await group(db,'Wrestling',null);
 const section=await group(db,promotion,root.id);
 const art=meta.cover_image||meta.thumbnail_url||'';
 if(promotion==='Documentaries'){
  return c.kind==='tv'?group(db,meta.title,section.id,art):section;
 }
 if(c.kind==='tv'){
  const name=c.external_id===4656?'WWE Monday Night Raw':meta.title;
  return group(db,name,section.id,art);
 }
 const ppv=await group(db,promotion==='WWE'?'WWE PPVs & Premium Live Events':promotion+' Events & PPVs',section.id);
 const name=promotion==='WWE'?wrestlingSection(meta.title)[1]:specificEvents[promotion]?.find(([,re])=>re.test(normalizeTitle(meta.title)))?.[0]||'Other '+promotion+' Events';
 return group(db,name,ppv.id,art);
}
