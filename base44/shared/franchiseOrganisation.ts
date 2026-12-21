import {normalizeTitle,getCatalogRows} from './catalogDiscoveryScan.ts';
const norm=(s:any)=>normalizeTitle(s).replace(/ collection$/,'');
const MARVEL='Marvel';
type Group={root:string,branch?:string};
const movieRules:Record<string,[string,number?]>={};
function films(branch:string,items:[string,number?][]){for(const [title,year] of items)movieRules[norm(title)]=[branch,year];}
films('Avengers',[['The Avengers',2012],['Avengers: Age of Ultron'],['Avengers: Infinity War'],['Avengers: Endgame'],['Avengers: Doomsday'],['Avengers: Secret Wars'],['Ultimate Avengers: The Movie'],['Ultimate Avengers 2'],['Next Avengers: Heroes of Tomorrow'],['Avengers Confidential: Black Widow & Punisher'],['LEGO Marvel Avengers: Code Red'],['LEGO Marvel Avengers: Mission Demolition']]);
films('Iron Man',[['Iron Man',2008],['Iron Man 2',2010],['Iron Man 3',2013],['Iron Man: Rise of Technovore'],['Iron Man & Captain America: Heroes United']]);
films('Captain America',[['Captain America: The First Avenger'],['Captain America: The Winter Soldier'],['Captain America: Civil War'],['Captain America: Brave New World']]);
films('Spider-Man',[['Spider-Man',2002],['Spider-Man 2',2004],['Spider-Man 3',2007],['The Amazing Spider-Man',2012],['The Amazing Spider-Man 2',2014],['Spider-Man: Homecoming'],['Spider-Man: Far From Home'],['Spider-Man: No Way Home'],['Spider-Man: Into the Spider-Verse'],['Spider-Man: Across the Spider-Verse'],['Spider-Man: Beyond the Spider-Verse'],['Spider-Man: Brand New Day'],['Daredevil vs. Spider-Man']]);
films('Thor',[['Thor',2011],['Thor: The Dark World'],['Thor: Ragnarok'],['Thor: Love and Thunder'],['Team Thor'],['Team Thor: Part 2'],['Hulk vs. Thor']]);
films('Doctor Strange',[['Doctor Strange',2016],['Doctor Strange in the Multiverse of Madness']]);
films('Guardians of the Galaxy',[['Guardians of the Galaxy',2014],['Guardians of the Galaxy Vol. 2'],['Guardians of the Galaxy Vol. 3'],['The Guardians of the Galaxy Holiday Special']]);
films('Ant-Man',[['Ant-Man',2015],['Ant-Man and the Wasp'],['Ant-Man and the Wasp: Quantumania']]);
films('Black Panther',[['Black Panther',2018],['Black Panther: Wakanda Forever'],['Black Panther 3']]);
films('Captain Marvel',[['Captain Marvel',2019],['The Marvels',2023]]);
films('Marvel Rising',[['Marvel Rising: Secret Warriors'],['Marvel Rising: Operation Shuri'],['Marvel Rising: Chasing Ghosts'],['Marvel Rising: Heart of Iron'],['Marvel Rising: Battle of the Bands'],['Marvel Rising: Playing with Fire']]);
films('X-Men',[['X-Men',2000],['X2',2003],['X-Men: The Last Stand'],['X-Men: First Class'],['X-Men: Days of Future Past'],['X-Men: Apocalypse'],['Dark Phoenix',2019],['X-Men Origins: Wolverine'],['The Wolverine',2013],['Logan',2017],['The New Mutants',2020],['Untitled X-Men Film']]);
films('Deadpool',[['Deadpool',2016],['Deadpool 2',2018],['Deadpool & Wolverine',2024]]);
films('Fantastic Four',[['Fantastic Four',2005],['Fantastic Four: Rise of the Silver Surfer'],['The Fantastic Four: First Steps']]);
films('Marvel',[['Black Widow',2021],['Eternals',2021],['Shang-Chi and the Legend of the Ten Rings'],['Thunderbolts*',2025],['The Incredible Hulk',2008],['Marvel Studios: Assembling a Universe']]);
const marvelBranches=['Avengers','Spider-Man','Iron Man','Captain America','Thor','Doctor Strange','Guardians of the Galaxy','Ant-Man','Black Panther','Captain Marvel','Marvel Rising','X-Men','Deadpool','Fantastic Four'];
const shows:Record<string,string>={};
function show(branch:string,names:string[]){for(const title of names)shows[norm(title)]=branch;}
show('Spider-Man',['Spider-Man','The Spectacular Spider-Man','Spider-Man Unlimited','Spider-Man and His Amazing Friends','Spider-Man: The New Animated Series','Your Friendly Neighborhood Spider-Man',"Marvel's Spider-Man' Origin Short","Marvel's Spider-Man",'Spider-Man Safety Series']);
show('Iron Man',['Iron Man','Iron Man: Armored Adventures','Iron Man: Extremis','Iron Man and His Awesome Friends','Meet Iron Man and His Awesome Friends','Iron Man y su superequipo']);
show('Thor',['Thor & Loki: Blood Brothers']);
show('X-Men',['X-Men','X-Men: Pryde of the X-Men','X-Men: The Animated Series','X-Men ’97','X-Men: Evolution','Wolverine and the X-Men']);
for(const title of ["Marvel's The Defenders","Marvel's The Punisher","Marvel's Agents of S.H.I.E.L.D.","Marvel's Daredevil","Marvel's Jessica Jones","Marvel's Luke Cage","Marvel's Iron Fist",'WandaVision','Loki','Hawkeye','Moon Knight','She-Hulk: Attorney at Law','Ms. Marvel','Secret Invasion','The Falcon and the Winter Soldier','Agatha All Along','What If...?','Echo','Daredevil: Born Again'])show(title,[title]);
const otherGroups:Array<[string,RegExp]>=[
 ['The Lord of the Rings',/^the lord of the rings (the fellowship of the ring|the two towers|the return of the king|the war of the rohirrim)$/],
 ['The Hunger Games',/^the hunger games( catching fire| mockingjay part [12]| the ballad of songbirds and snakes| sunrise on the reaping)?$/],
 ['Ghostbusters',/^ghostbusters( ii| 2| afterlife| frozen empire)?$/],
 ['Scream',/^scream [2-7]$/],
 ['Jumanji',/^jumanji( welcome to the jungle| the next level| open world)?$/],
 ['Avatar',/^avatar (the way of water|fire and ash)$/],
 ['Demon Slayer',/^demon slayer kimetsu no yaiba( the movie)? (mugen train|infinity castle)$/],
 ['Chainsaw Man',/^chainsaw man the movie reze arc$/],
 ['Pokémon',/^pokemon night out$/],
 ['Mad Max',/^mad max (fury road|beyond thunderdome|2)$/],
 ['Batman',/^(the batman|batman begins|the dark knight|the dark knight rises|batman returns|batman forever|batman and robin|the lego batman movie)$/],
 ['Blade Runner',/^blade runner( 2049)?$/],
 ['Resident Evil',/^resident evil( apocalypse| extinction| afterlife| retribution| the final chapter| welcome to raccoon city)?$/],
 ['Avatar: The Last Airbender',/^aang the last airbender$/],
 ['Tom and Jerry',/^tom and jerry (forbidden compass|the movie)$/],
 ['Harry Potter',/^harry potter and the (philosopher s stone|sorcerer s stone|chamber of secrets|prisoner of azkaban|goblet of fire|order of the phoenix|half blood prince|deathly hallows part [12])$/],
 ['Pirates of the Caribbean',/^pirates of the caribbean (the curse of the black pearl|dead man s chest|at world s end|on stranger tides|dead men tell no tales|salazar s revenge)$/],
 ['Jurassic Park',/^(jurassic park|the lost world jurassic park|jurassic park iii|jurassic world|jurassic world fallen kingdom|jurassic world dominion|jurassic world rebirth)$/]
];
export function curatedGroup(record:any,kind:'movie'|'series'|'franchise'):Group|null{
 if(!record||record.is_adult||record.duplicate_of||record.youtube_video_id||record.series_id)return null;
 const n=norm(record.title),year=Number(record.release_year||String(record.release_date||'').slice(0,4));
 if(kind==='movie'){
  const r=movieRules[n];if(r&&(!r[1]||year===r[1]))return {root:MARVEL,...(r[0]!==MARVEL?{branch:r[0]}:{})};
  if(/^marvel one shot (item 47|the consultant|agent carter|a funny thing happened on the way to thor s hammer|all hail the king)$/.test(n))return {root:MARVEL};
  for(const [root,re] of otherGroups)if(re.test(n))return {root};
  return null;
 }
 const ambiguousShows:Record<string,number>={echo:2024,loki:2021,hawkeye:2021,wandavision:2021,'what if':2021};
 if(kind==='series'&&ambiguousShows[n]&&year!==ambiguousShows[n])return null;
 if(shows[n])return {root:MARVEL,branch:shows[n]};
 if(kind==='franchise'){
  const branch=marvelBranches.find(x=>norm(x)===n);
  if(branch)return {root:MARVEL,branch};
 }
 return null;
}
export async function allFranchises(db:any){
 const out:any[]=[],seen=new Set();for(let i=0;i<30;i++){
 const raw=await db.Franchise.list('id',1000,i*1000),rows=Array.isArray(raw)?raw:raw?.items;
 if(!Array.isArray(rows)||rows.length>1000||rows.some(r=>!r.id||seen.has(r.id)))throw Error('Incomplete franchise scan');
 for(const r of rows){seen.add(r.id);out.push(r);}
 if(rows.length<1000)return out;
 }throw Error('Franchise scan limit');
}
export function lookupGroup(franchises:any[],g:Group){
 const roots=franchises.filter(f=>!f.is_adult&&(g.root!==MARVEL||!f.parent_id)&&norm(f.title)===norm(g.root));
 if(roots.length!==1)return {root:null,branch:null,ambiguous:roots.length>1};
 const root=roots[0];if(!g.branch||norm(g.branch)===norm(g.root))return {root,branch:root,ambiguous:false};
 const children=franchises.filter(f=>!f.is_adult&&f.parent_id===root.id&&norm(f.title)===norm(g.branch));
 return {root,branch:children.length===1?children[0]:null,ambiguous:children.length>1};
}
export async function resolveGroup(db:any,franchises:any[],g:Group,art:any,create=true){
 const hit=lookupGroup(franchises,g);
 if(hit.ambiguous)return null;
 let root=hit.root;
 if(!root){if(!create)return null;root=await db.Franchise.create({title:g.root,cover_image:art||''});franchises.push(root);}
 if(!g.branch||norm(g.branch)===norm(g.root))return root;
 if(hit.branch)return hit.branch;
 const standalone=franchises.filter(f=>!f.is_adult&&!f.parent_id&&norm(f.title)===norm(g.branch));
 if(standalone.length===1){const f=standalone[0];await db.Franchise.update(f.id,{parent_id:root.id});f.parent_id=root.id;return f;}
 if(standalone.length>1||!create)return null;
 const f=await db.Franchise.create({title:g.branch,parent_id:root.id,cover_image:art||root.cover_image||''});
 if(f?.id)franchises.push(f);return f;
}
// A bounded housekeeping pass. Only exact, curated or provider-backed matches;
// never overwrite a manually assigned non-Marvel movie or delete any records. Existing show collections
// are retained as nested franchises, rather than flattening their seasons.
export async function organiseCatalogue(db:any,limit=12){
 const [franchises,catalog]=await Promise.all([allFranchises(db),getCatalogRows(db,{pageSize:1000})]);
 let changed=0,remaining=0;const actions:any[]=[];
 const marvelRoot=lookupGroup(franchises,{root:MARVEL}).root;
 const movieRows=catalog.movie.filter(v=>!v.is_adult&&(!v.franchise_id||(marvelRoot&&v.franchise_id===marvelRoot.id&&curatedGroup(v,'movie')?.root===MARVEL&&curatedGroup(v,'movie')?.branch)));
 for(const f of franchises.slice()){
  if(f.parent_id||f.is_adult)continue;
  const g=curatedGroup(f,'franchise');if(!g)continue;
  const found=lookupGroup(franchises,g);if(!found.root||found.ambiguous||found.root.id===f.id)continue;
  const seriesMembers=catalog.tv.filter(x=>x.franchise_id===f.id);
  const filmMembers=catalog.movie.filter(x=>x.franchise_id===f.id);
  const verified=seriesMembers.some(x=>curatedGroup(x,'series')?.root===MARVEL)||filmMembers.some(x=>curatedGroup(x,'movie')?.root===MARVEL);
  // Do not move a root merely because its name is similar; require known members
  // and do not move a mixed-content franchise under Marvel.
  if(!verified||seriesMembers.some(x=>curatedGroup(x,'series')?.root!==MARVEL)||filmMembers.some(x=>curatedGroup(x,'movie')?.root!==MARVEL))continue;
  if(found.branch&&found.branch.id!==f.id){
   // A same-name established branch already exists. Move only exact show
   // members of the duplicate root; leave unknown members and the old record.
   const members=catalog.tv.filter(s=>s.franchise_id===f.id&&curatedGroup(s,'series')?.root===MARVEL);
   for(const s of members){if(changed>=limit){remaining++;continue;}await db.Series.update(s.id,{franchise_id:found.branch.id});s.franchise_id=found.branch.id;changed++;actions.push({kind:'series',title:s.title,group:found.branch.title});}
   continue;
  }
  if(changed>=limit){remaining++;continue;}
  await db.Franchise.update(f.id,{parent_id:found.root.id});f.parent_id=found.root.id;changed++;actions.push({kind:'franchise',title:f.title,group:found.root.title});
 }
 for(const v of movieRows){
  const g=curatedGroup(v,'movie');if(!g)continue;
  if(changed>=limit){remaining++;continue;}
  // These are explicit collection aliases, not loose title-prefix guesses.
  // A verified sequel may establish the franchise before the other films arrive.
  const f=await resolveGroup(db,franchises,g,v.thumbnail_url,true);if(!f?.id)continue;
  await db.Video.update(v.id,{franchise_id:f.id});changed++;actions.push({kind:'movie',title:v.title,group:f.title});
 }
 for(const s of catalog.tv){
  if(s.is_adult||s.franchise_id)continue;
  const g=curatedGroup(s,'series');if(!g)continue;
  if(changed>=limit){remaining++;continue;}
  const f=await resolveGroup(db,franchises,g,s.cover_image,true);if(!f?.id)continue;
  await db.Series.update(s.id,{franchise_id:f.id});changed++;actions.push({kind:'series',title:s.title,group:f.title});
 }
 return {changed,remaining,actions};
}
