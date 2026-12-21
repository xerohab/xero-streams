import {normalizeTitle} from './catalogDiscoveryScan.ts';
// These overlapping 1992 provider listings need coordinate-level reconciliation.
// Never merge or import them automatically merely because their names agree.
const ambiguousIds=new Set([30623,323180,324301]);
export const generalDuplicateReview=(r:any)=>r?.kind==='tv'&&ambiguousIds.has(r.external_id);
const names=(xs:string[])=>new Set(xs.map(normalizeTitle));
const daily=names(["Tagesschau","Jeopardy!","LIVE with Kelly and Mark","DAS!","Volle Kanne","The View","The Daily Show","Late Show with David Letterman","The Tonight Show Starring Johnny Carson","Good Mythical Morning","ZIBB","Jimmy Kimmel Live!","Watch What Happens Live with Andy Cohen","Morgenmagazin","Bares für Rares","MDR um 4","The Tonight Show Starring Jimmy Fallon","Markus Lanz","Late Night with Seth Meyers","The Late Show with Stephen Colbert","Quotidien","The Late Late Show with James Corden","The Mike Douglas Show","Idol Radio","Hollywood Squares","Radio Star","The Kelly Clarkson Show","Real Time with Bill Maher","The Jennifer Hudson Show","You Hee-yeol's Sketchbook","NHL News","Hello Saturday","Conan","Men on a Mission","Amazing Saturday","Operation X","Match of the Day","Esporte Espetacular"]);
const soaps=names(["Home and Away","Gute Zeiten, schlechte Zeiten","Goede Tijden, Slechte Tijden","EastEnders","Young Hearts","7de Laan","Binnelanders","Coronation Street","Egoli: Place of Gold","Plus belle la vie","Sturm der Liebe","CentoVetrine","Come Home Love: Lo and Behold","All My Children","Tomorrow Is Ours","Passions","Kyunki Saas Bhi Kabhi Bahu Thi","Mentiras verdaderas","Chronicles of the Sun","El cor de la ciutat","Ici tout commence","A Kindred Spirit","Dark Shadows","The Thorn and the Rose"]);
const entertainment=names(["Sesame Street","NPR Tiny Desk Concerts","Inkigayo","House Hunters","Saturday Night Live","Show! Music Core","2 Days and 1 Night","Law of the Jungle","The Voice","Home Alone","Infinite Challenge","My Little Old Boy","Pokemon no Uchi Atsumaru?","Pokémon Sunday","Pokemon to doko iku!?","The Voice Thailand","90 Day Fiancé: The Other Way","Running Man","Dark Side of the Ring"]);
export function generalTvRank(r:any){
 const name=normalizeTitle(r?.title),genres=Array.isArray(r?.metadata_genre_ids)?r.metadata_genre_ids:[];
 if(daily.has(name)||genres.some((n:number)=>[10763,10767].includes(n))||/\b(?:news|talk show|tonight show|late night with|late show with|morning news)\b/.test(name))return 5;
 if(soaps.has(name)||genres.includes(10766))return 4;
 if(r?.library_backfill===true||r?.legacy_seasons?.length)return 0;
 if(r?.anime===true||genres.includes(16))return 2;
 if(entertainment.has(name)||genres.some((n:number)=>[10764,99].includes(n)))return 3;
 return 1;
}
