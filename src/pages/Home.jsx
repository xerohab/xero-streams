import {wrestlingRoot} from '@/lib/wrestlingCatalogue';
import { hasPlaybackSource } from "@/lib/parentalControls";
import {useProfile} from "@/lib/ProfileContext";
import { getAll, getWatched } from "@/hooks/useContinueWatching";
import React, { useState, useEffect, useMemo } from "react";
import { Film, Tv, Loader2, Shuffle, Sparkles, Trophy, Music2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import Navbar from "@/components/browse/Navbar";
import Footer from "@/components/browse/Footer";
import HeroSection from "@/components/browse/HeroSection";
import HomeContinueWatching from "@/components/browse/HomeContinueWatching";
import HomeMediaSection from "@/components/browse/HomeMediaSection";
import useHomeCatalog from "@/components/browse/useHomeCatalog";
import {buildDiscoveryRows} from "@/lib/catalogDiscovery";
import "@/components/browse/HomeCinema.css";

const genresOf = v => [...new Set([...(Array.isArray(v.genres)?v.genres:[]),v.category].filter(g=>typeof g==="string" && g.trim()))];

export default function Home() {
  const catalog = useHomeCatalog();
  const navigate = useNavigate();
  const {activeProfile}=useProfile()||{};
  const [selected, setSelected] = useState("movies");
  const [collection,setCollection]=useState("");
  const [genre,setGenre] = useState("");
  const [historyVersion,setHistoryVersion]=useState(0);

  useEffect(()=>{const refresh=()=>setHistoryVersion(n=>n+1);for(const event of ["xero-profile-changed","xero-progress-updated","storage"])window.addEventListener(event,refresh);return()=>{for(const event of ["xero-profile-changed","xero-progress-updated","storage"])window.removeEventListener(event,refresh);};},[]);

  // Everything below is derived once per catalogue/profile change, not on every tab click.
  const discovery = useMemo(()=>buildDiscoveryRows(catalog),[catalog]);
  const curated = catalog.curated;
  const lookup = useMemo(()=>new Map([...catalog.movies,...catalog.tv,...catalog.movieFranchises,...catalog.tvFranchises].map(i=>[i.type+":"+i.data.id,i])),[catalog]);
  const showMovies = catalog.rows.includes("movies");
  const showTv = catalog.rows.includes("tv");
  const tabs=[...(showMovies?["movies"]:[]),...(showTv?["tv"]:[]),"anime"];
  const active=tabs.includes(selected)?selected:tabs[0];
  const surprise = useMemo(()=>catalog.videos.filter(v => !v.series_id && !v.is_adult && !v.coming_soon && hasPlaybackSource(v) && !["book", "episode"].includes(v.content_type)),[catalog]);
  const rankedItems = useMemo(()=>catalog.rankings.map(({key})=>[...catalog.movies,...catalog.tv].find(i=>key===(i.type==="series"?"series:":"video:")+i.data.id)).filter(Boolean).slice(0,10),[catalog]);
  const history = useMemo(()=>{const watched=getWatched();return {watched:new Set(watched),ids:new Set([...watched,...getAll().map(v=>v.id)])};},[historyVersion]);
  const {recommendations,genres,collections} = useMemo(()=>{
    const scores = new Map();
    for (const v of catalog.videos.filter(v=>history.ids.has(v.id))) for (const g of genresOf(v)) scores.set(g,(scores.get(g)||0)+1);
    const finishedSeries=new Set(catalog.series.filter(series=>{const episodes=catalog.videos.filter(v=>v.series_id===series.id && !v.coming_soon && hasPlaybackSource(v));return episodes.length>0 && episodes.every(v=>history.watched.has(v.id));}).map(s=>s.id));
    const recommendations = [...catalog.movies,...catalog.tv].filter(item=>!history.ids.has(item.data.id) && !finishedSeries.has(item.data.id) && !item.data.coming_soon).map(item=>({...item,score:genresOf(item.data).reduce((n,g)=>n+(scores.get(g)||0),0)})).filter(item=>item.score>0).sort((a,b)=>b.score-a.score || b.latestActivityAt-a.latestActivityAt);
    const genres = [...new Set([...catalog.movies,...catalog.tv].flatMap(item=>genresOf(item.data)))].sort();
    const collections=[{name:"Movie Night",items:catalog.movies.filter(i=>hasPlaybackSource(i.data)&&!i.data.coming_soon)},{name:"Binge-worthy TV",items:catalog.tv.filter(i=>catalog.videos.filter(v=>v.series_id===i.data.id&&hasPlaybackSource(v)&&!v.coming_soon).length>=5)},{name:"Rediscover the Classics",items:catalog.movies.filter(i=>hasPlaybackSource(i.data)&&Number(i.data.release_year)>1900&&Number(i.data.release_year)<=2000)},{name:"Franchise Marathons",items:[...catalog.movieFranchises,...catalog.tvFranchises]}].filter(c=>c.items.length);
    return {recommendations,genres,collections};
  },[catalog,history]);
  const genreItems = useMemo(()=>[...catalog.movies,...catalog.tv].filter(item=>genresOf(item.data).includes(genre)).sort((a,b)=>b.latestActivityAt-a.latestActivityAt),[catalog,genre]);
  if (catalog.isLoading) return <div className="flex min-h-screen items-center justify-center bg-background"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  return (
    <div className="home-cinema pb-16 md:pb-0">
      <Navbar />
      {catalog.rows.includes("hero") && catalog.heroSlides.length > 0 && <HeroSection slides={catalog.heroSlides} />}
      <main className={`home-container pb-6 ${catalog.heroSlides.length && catalog.rows.includes("hero") ? "" : "pt-28"}`}>
        {catalog.user && catalog.rows.includes("continue_watching") && <HomeContinueWatching videos={catalog.videos} series={catalog.series} />}
        {catalog.rows.includes("latest") && <HomeMediaSection title="Recently Added & Updated" items={catalog.latest} to="/search" id="home-recent" limit={8} />}
        {surprise.length > 0 && <div className="flex justify-end py-3"><button type="button" className="inline-flex items-center gap-2 rounded-lg border border-primary/50 px-4 py-2 text-sm font-bold text-primary hover:bg-primary/10" onClick={() => navigate("/movie?id=" + encodeURIComponent(surprise[Math.floor(Math.random() * surprise.length)].id))}><Shuffle size={17} /> Surprise Me</button></div>}
        {<section className="home-discovery" aria-label="Explore entertainment">
          {<div className="home-discovery-tabs" role="group" aria-label="Content type">
            {showMovies&&<button type="button" aria-pressed={active === "movies"} onClick={() => setSelected("movies")}><Film size={19} /> Movies</button>}
            {showTv&&<button type="button" aria-pressed={active === "tv"} onClick={() => setSelected("tv")}><Tv size={19} /> TV Series</button>}
            <button type="button" aria-pressed={active==="anime"} onClick={()=>setSelected("anime")}><Sparkles size={19} aria-hidden="true" /> Anime</button>
            {!activeProfile?.is_kids&&<button type="button" onClick={()=>navigate("/live-tv")}><Tv size={19} aria-hidden="true"/> Live TV</button>}
            {!activeProfile?.is_kids&&<button type="button" onClick={()=>navigate("/music")}><Music2 size={19} aria-hidden="true"/> Music</button>}
            {wrestlingRoot(catalog.franchises)&&<button type="button" onClick={()=>navigate("/franchise?id="+encodeURIComponent(wrestlingRoot(catalog.franchises).id))}><Trophy size={19} aria-hidden="true" /> Wrestling</button>}
          </div>}
          {active === "movies" ? <React.Fragment key="movies">
            <HomeMediaSection title="Latest Movies" items={catalog.standaloneMovies} to="/movies" id="home-movies" />
            <HomeMediaSection title="Latest Movie Franchises" items={catalog.movieFranchises} to="/movies" id="home-movie-franchises" />
          </React.Fragment> : active==="tv" ? <React.Fragment key="tv">
            <HomeMediaSection title="Latest TV Series" items={catalog.standaloneTv} to="/tv-series" id="home-series" />
            <HomeMediaSection title="Latest TV Franchises" items={catalog.tvFranchises} to="/tv-series" id="home-tv-franchises" />
          </React.Fragment> : <React.Fragment key="anime"><HomeMediaSection title="Latest Anime" items={catalog.anime} to="/anime" id="home-anime"/>{!catalog.anime.length&&<p className="text-sm text-muted-foreground py-4">Anime titles are coming soon.</p>}</React.Fragment>}
        </section>}
        {catalog.rows.includes("latest") && <><HomeMediaSection title="You Asked, We Delivered" items={discovery.requested} id="home-requested"/><HomeMediaSection title="New Episodes This Week" items={discovery.newEpisodes} id="home-episodes"/><HomeMediaSection title="Coming Next Week" items={discovery.upcoming} to="/releases" id="home-upcoming"/></>}
        {showMovies && <HomeMediaSection title="Hidden Gems" items={discovery.hiddenGems} id="home-hidden-gems"/>}
        {showTv && <HomeMediaSection title="Binge-Worthy Box Sets" items={discovery.boxSets} id="home-box-sets"/>}
        <HomeMediaSection title="Top 10 This Week" items={rankedItems} id="home-top-ten" limit={10} />
        {catalog.user && <HomeMediaSection title="Because You Watched" items={recommendations} id="home-recommendations" />}
        {collections.length>0&&<section className="home-section"><h2 className="font-bold uppercase tracking-widest text-sm mb-4">Explore Collections</h2><div className="flex flex-wrap gap-2">{collections.map(c=><button key={c.name} type="button" aria-pressed={collection===c.name} onClick={()=>setCollection(collection===c.name?"":c.name)} className="rounded-lg border border-border px-4 py-2 text-sm hover:border-primary">{c.name}</button>)}</div>{collections.filter(c=>c.name===collection).map(c=><HomeMediaSection key={c.name} title={c.name} items={c.items} id="home-curated"/>)}</section>}
        {Array.isArray(curated)&&curated.map(c=><HomeMediaSection key={c.id} title={c.name} items={(c.titles||[]).map(k=>lookup.get(k)).filter(Boolean)} id={"curated-"+c.id}/>)}
        {genres.length>0 && <section className="home-section">
          <h2 className="font-bold uppercase tracking-widest text-sm mb-4">Browse by Genre</h2>
          <div className="flex flex-wrap gap-2">{genres.map(g=><button key={g} type="button" aria-pressed={genre===g} onClick={()=>setGenre(genre===g?"":g)} className={`rounded-lg border px-4 py-3 text-sm font-semibold capitalize ${genre===g?"bg-primary text-primary-foreground":"bg-card border-border hover:border-primary"}`}>{g}</button>)}</div>
          {genre && <HomeMediaSection title={genre} items={genreItems} id="home-genre" />}
        </section>}
        {!catalog.latest.length && <p className="py-16 text-center text-muted-foreground">Content is coming soon. Check back later!</p>}
      </main>
      <Footer />
    </div>
  );
}