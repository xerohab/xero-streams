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
export async function group(db:any,title:string,parent_id:string|null,art=''){
 const arr=await db.Franchise.filter({title},'id',20),hits=arr.filter((f:any)=>(f.parent_id||null)===parent_id&&!f.is_adult);
 if(hits.length!==0){
  const existing=hits[0];
  if(art&&!existing.cover_image){await db.Franchise.update(existing.id,{cover_image:art});return {...existing,cover_image:art};}
  return existing;
 }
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
const aewRohWeekly=(c:any)=>c?.kind==='tv'&&([17543,221681].includes(Number(c.external_id||c.tmdb_id))||['roh on honorclub','ring of honor wrestling','ring of honor on honorclub'].includes(normalizeTitle(c.title)));
export function wrestlingPromotion(c:any){
 if(aewRohWeekly(c))return 'AEW';
 const t=normalizeTitle(c?.title),overview=normalizeTitle(c?.overview||c?.description),g=(c?.genres||[]).map(normalizeTitle);
 const pro=/\b(?:pro(?:fessional)? wrestling|wrestling promotion|wrestlers?|wrestling ring|wrestling match|wrestling federation)\b/.test(overview)||g.some(x=>x.startsWith('wrestling'));
 const doc=(g.some(x=>x.includes('documentary'))||c?.genre_ids?.includes(99)||/\b(?:documentary|biography|untold|hall of fame|wwe evil|dark side of the ring|wrestling with shadows|beyond the mat|the wrestlers|wrestling legends|wrestling documentary)\b/.test(t));
 const wwe=isWweTitle(c)||c?.wwe===true||/^wwf (?:wrestling challenge|championship wrestling|all star wrestling|superstars|prime time wrestling|saturday night main event)\b/.test(t)||/^(?:wwe|wwf)\b/.test(t)&&pro;
 let promo='';
 if(wwe)promo='WWE';
 else if(/^(?:aew|all elite wrestling)\b/.test(t))promo='AEW';
 else if(/^(?:nwa tna|tna|impact wrestling|total nonstop action)\b/.test(t))promo='TNA';
 else if(/^(?:njpw|new japan(?: pro)? wrestling)\b/.test(t))promo='NJPW';
 else if(/^(?:national wrestling alliance|nwa wrestling|nwa world championship wrestling|nwa mountain state wrestling|nwa powerrr|nwa power|nwa shockwave|nwa hard times|nwa crockett cup|nwa anniversary)\b/.test(t)||/^nwa\b/.test(t)&&pro)promo='NWA';
 else if(/^(?:wcw|ecw|ring of honor|roh|mlw|major league wrestling|gcw|game changer wrestling|lucha underground|lucha libre aaa|aaa lucha libre|cmll|pro wrestling noah|noah|ddt|world wonder ring stardom|stardom|chikara|progress wrestling|revpro|revolution pro wrestling|independent wrestling|maple leaf pro wrestling|tjpw|tokyo joshi pro wrestling|sendai girls pro wrestling|pro wrestling eve|glory pro wrestling|razor pro wrestling|attack pro wrestling|power pro wrestling|tampa bay pro wrestling|fight pro wrestling|xtreme pro wrestling|north pro canadian wrestling|world pro wrestling classics|world of pro wrestling|chocopro|mlp mayhem|ajw classics|georgia championship wrestling|uswa championship wrestling|mid south wrestling|wow women of wrestling|world class championship wrestling|memphis wrestling|mid atlantic championship wrestling|catalyst wrestling|monday magic|bar wrestling|warrior wrestling)\b/.test(t))promo='Others';
 else if(/\b(?:dark side of the ring|wrestling with shadows|beyond the mat|the wrestlers|wrestling documentary|wrestling legends|wrestling biography|who killed wcw|the monday night war|inside pro wrestling|history of professional wrestling|the secret world of professional wrestling|story of the national wrestling alliance)\b/.test(t))promo='Documentaries';
 else if(pro&&/\bwrestling\b/.test(t))promo='Others';
 if(/\bvideo game wrestling\b/.test(t))return null;
 if(doc&&(promo||pro&&/\bwrestling\b/.test(t)))return 'Documentaries';
 return promo||null;
}
const specificEvents:Record<string,[string,RegExp][]>={
 AEW:[['All In',/\ball in\b/],['All Out',/\ball out\b/],['Double or Nothing',/\bdouble or nothing\b/],['Full Gear',/\bfull gear\b/],['Revolution',/\brevolution\b/],['Forbidden Door',/\bforbidden door\b/],['WrestleDream',/\bwrestledream\b/],['Dynasty',/\bdynasty\b/],["Worlds End",/\bworlds end\b/]],
 TNA:[['Bound for Glory',/\bbound for glory\b/],['Slammiversary',/\bslammiversary\b/],['Hard to Kill',/\bhard to kill\b/],['Rebellion',/\brebellion\b/],['Against All Odds',/\bagainst all odds\b/],['Turning Point',/\bturning point\b/],['Final Resolution',/\bfinal resolution\b/],['Genesis',/\bgenesis\b/],['Lockdown',/\blockdown\b/],['No Surrender',/\bno surrender\b/],['Victory Road',/\bvictory road\b/],['Destination X',/\bdestination x\b/]],
 NJPW:[['Wrestle Kingdom',/\bwrestle kingdom\b/],['G1 Climax',/\bg1 climax\b/],['Dominion',/\bdominion\b/],['New Japan Cup',/\bnew japan cup\b/],['Battle in the Valley',/\bbattle in the valley\b/],['Sakura Genesis',/\bsakura genesis\b/],['Wrestling Dontaku',/\bwrestling dontaku\b/],['Best of the Super Juniors',/\bbest of the super juniors\b/]],
 NWA:[['Crockett Cup',/\bcrockett cup\b/],['Hard Times',/\bhard times\b/],['Anniversary Events',/\b(?:anniversary|nwa [0-9]{2})\b/],['Into the Fire',/\binto the fire\b/]]
};
// Known recurring wrestling programmes (including historical weekly runs).
// Deliberately exclude PPVs, tournaments, documentaries, seasonal competitions,
// irregular specials and unverified generic event collections.
const weeklyTitles:Record<string,string[]>={
 WWE:['Raw','WWE Raw','WWE Monday Night Raw','Monday Night Raw','WWE SmackDown','WWE Friday Night SmackDown','Friday Night SmackDown','SmackDown','WWE NXT','NXT','WWE Main Event','WWE NXT UK','WWE NXT: Level Up','WWE 205 Live','WWE EVOLVE','WWE ECW','WWE Heat','WWE Superstars','WWE Velocity','WWE Afterburn','WWE Experience','WWE Bottom Line','WWE Vintage','WWE Metal','WWE Saturday Morning Slam','WWE Talking Smack',"WWE's The Bump",'WWE Ahora','WWE Confidential','WWF Jakked','WWF Prime Time Wrestling','WWF All-Star Wrestling','WWF Championship Wrestling','WWF Wrestling Challenge'],
 AEW:['All Elite Wrestling: Dynamite','AEW Dynamite','Dynamite','All Elite Wrestling: Collision','AEW Collision','Collision','All Elite Wrestling: Rampage','AEW Rampage','Rampage','AEW Dark','AEW Dark: Elevation','All Elite Wrestling: Dark','AEW Unrestricted','ROH on HonorClub','Ring of Honor Wrestling','Ring of Honor on HonorClub'],
 TNA:['TNA iMPACT!','TNA Impact','Impact Wrestling','TNA Xplosion','Impact Wrestling Xplosion','Xplosion'],
 NWA:['NWA Powerrr','NWA Power','NWA USA','NWA Wrestling Showcase','NWA Mountain State Wrestling','NWA World Championship Wrestling'],
 NJPW:['NJPW STRONG','NJPW Strong on Demand'],
 Others:['ROH on HonorClub','Ring of Honor Wrestling','Ring of Honor','ECW on TNN','ECW Hardcore TV','WCW Power Hour','WCW Prime','WCW WorldWide','WCW Pro','WCW Main Event','WCW Thunder','WCW Monday Nitro','WCW Saturday Night','Georgia Championship Wrestling','Power Pro Wrestling','Memphis Wrestling','Mid-Atlantic Championship Wrestling','Mid-South Wrestling','USWA Championship Wrestling','World Class Championship Wrestling','Florida Championship Wrestling','MLW Underground Wrestling','Major League Wrestling: Underground TV','MLW Fusion','Lucha Underground','WOW - Women of Wrestling','Women of Wrestling','Wrestling Society X'],
};
export function isWeeklyWrestlingShow(promotion:string,title:string){
 return (weeklyTitles[promotion]||[]).some(name=>normalizeTitle(name)===normalizeTitle(title));
}
const historicalWeeklyTitles:Record<string,string[]>={
 WWE:['WWE Velocity','WWE Afterburn','WWE Experience','WWE Ahora',"WWE's The Bump",'WWE The Bump','WWE Talking Smack'],
 AEW:['All Elite Wrestling: Rampage','AEW Rampage','Rampage','AEW Dark','All Elite Wrestling: Dark','AEW Dark: Elevation','All Elite Wrestling: Dark Elevation'],
};
const mainWeekly:Record<string,string[][]>={
 WWE:[['Raw','WWE Monday Night Raw','WWE Raw','Monday Night Raw'],['NXT','WWE NXT'],['SmackDown','WWE Friday Night SmackDown','WWE SmackDown','Friday Night SmackDown'],['Evolve','WWE EVOLVE']],
 AEW:[['Dynamite','All Elite Wrestling: Dynamite','AEW Dynamite'],['Collision','All Elite Wrestling: Collision','AEW Collision'],['ROH on HonorClub','Ring of Honor on HonorClub']],
 TNA:[['Impact','TNA iMPACT!','TNA Impact','Impact Wrestling']],
};
const otherShows=(db:any,section:any,art:string)=>group(db,section.title+' Other Shows & Specials',section.id,section.cover_image||art);
async function weeklyShowGroup(db:any,section:any,promotion:string,name:string,art:string){
 const prefix=section.title==='Others'?'Other Wrestling':section.title;
 const main=mainWeekly[promotion];
 const aliases=main?.find(names=>names.some(t=>normalizeTitle(t)===normalizeTitle(name)));
 const historical=(historicalWeeklyTitles[promotion]||[]).some(t=>normalizeTitle(t)===normalizeTitle(name))||(promotion==='AEW'&&normalizeTitle(name)==='ring of honor wrestling');
 const other=main&&!aliases?await otherShows(db,section,art):null;
 const weekly=other?(historical?await group(db,prefix+' Historical Weekly Shows',other.id,section.cover_image||art):other):await group(db,prefix+(historical?' Historical Weekly Shows':main?' Weekly':' Weekly Shows'),section.id,section.cover_image||art);
 const canonical=aliases?.[0]||name;
 const same=(await db.Franchise.filter({title:{$in:[...new Set([canonical,name,...(aliases||[])])]}},'id',50)).filter((f:any)=>!f.is_adult);
 const nested=same.find((f:any)=>f.parent_id===weekly.id&&f.title===canonical);
 if(nested)return nested;
 const siblings=await db.Franchise.filter({parent_id:section.id},'id',100);
 const priorIds=new Set([section.id,weekly.id,...siblings.filter((f:any)=>['Weekly Shows',prefix+' Weekly',prefix+' Weekly Shows',prefix+' Historical Weekly Shows',prefix+' Other Shows & Specials'].includes(f.title)).map((f:any)=>f.id)]);
 const old=same.find((f:any)=>priorIds.has(f.parent_id));
 const fields={title:canonical,parent_id:weekly.id,...(aliases?{sort_order:main.indexOf(aliases)}:{})};
 if(old){await db.Franchise.update(old.id,{...fields,...(!old.cover_image&&art?{cover_image:art}:{})});return {...old,...fields};}
 const created=await group(db,canonical,weekly.id,art);
 if(aliases)await db.Franchise.update(created.id,{sort_order:main.indexOf(aliases)});
 return created;
}
export async function wrestlingGroup(db:any,c:any,meta:any){
 const detected=wrestlingPromotion({...c,...meta,title:c.title||meta.title});
 const promotion=aewRohWeekly({...c,title:c.title||meta.title})?'AEW':detected==='Documentaries'||c.wrestling_promotion==='Documentaries'?'Documentaries':c.wrestling_promotion||detected;
 if(!promotion||!WRESTLING_SECTIONS.includes(promotion))return null;
 const art=meta.cover_image||meta.thumbnail_url||'';
 const root=await group(db,'Wrestling',null,art);
 // AAA is displayed within WWE, while keeping its own event and show collections.
 const aaaTitle=normalizeTitle(meta.title||c.title);
 if((promotion==='Others'||promotion==='WWE')&&/^(?:aaa|lucha libre aaa)\b/.test(aaaTitle)){
  const wwe=await group(db,'WWE',root.id,art||root.cover_image||'');
  const aaa=await group(db,'Lucha Libre AAA',wwe.id,art||wwe.cover_image||'');
  const fallback=art||aaa.cover_image||wwe.cover_image||'';
  if(c.kind==='tv')return group(db,meta.title,aaa.id,fallback);
  const events=await group(db,'Lucha Libre AAA Events & PPVs',aaa.id,fallback);
  return group(db,/\blucha libre world cup\b/.test(aaaTitle)?'Lucha Libre World Cup':'Other Lucha Libre AAA Events',events.id,fallback);
 }
 let section=await group(db,promotion,root.id,art||root.cover_image||'');
 if(promotion==='Others'){
  const t=normalizeTitle(meta.title);
  const sub=[['WCW',/^wcw\b/],['ECW',/^ecw\b/],['Ring of Honor',/^(?:roh|ring of honor)\b/],['CMLL',/^cmll\b/],['GCW',/^(?:gcw|game changer wrestling)\b/],['MLW',/^(?:mlw|major league wrestling)\b/],['STARDOM',/^(?:stardom|world wonder ring stardom)\b/],['Pro Wrestling NOAH',/^(?:noah|pro wrestling noah)\b/],['DDT',/^ddt\b/],['Lucha Libre AAA',/^(?:aaa|lucha libre aaa)\b/],['Tokyo Joshi Pro-Wrestling',/^(?:tjpw|tokyo joshi pro wrestling)\b/]].find(([,re]:any)=>re.test(t));
  if(sub)section=await group(db,String(sub[0]),section.id,art||section.cover_image||root.cover_image||'');
 }
 const fallbackArt=art||section.cover_image||root.cover_image||'';
 if(promotion==='Documentaries'){
  return c.kind==='tv'?group(db,meta.title,section.id,fallbackArt):section;
 }
 if(c.kind==='tv'){
  const name=c.external_id===4656?'WWE Monday Night Raw':meta.title;
  if(isWeeklyWrestlingShow(promotion,name)||mainWeekly[promotion]?.some(names=>names.some(t=>normalizeTitle(t)===normalizeTitle(name))))return weeklyShowGroup(db,section,promotion,name,fallbackArt);
  const parent=mainWeekly[promotion]?await otherShows(db,section,fallbackArt):section;
  return group(db,name,parent.id,fallbackArt);
 }
 const ppv=await group(db,promotion==='WWE'?'WWE PPVs & Premium Live Events':section.title+' Events & PPVs',section.id,fallbackArt);
 const name=promotion==='WWE'?wrestlingSection(meta.title)[1]:specificEvents[promotion]?.find(([,re])=>re.test(normalizeTitle(meta.title)))?.[0]||'Other '+section.title+' Events';
 const parent=promotion==='WWE'&&name==='WWE Specials'?await otherShows(db,section,fallbackArt):ppv;
 return group(db,name,parent.id,fallbackArt||ppv.cover_image||'');
}
