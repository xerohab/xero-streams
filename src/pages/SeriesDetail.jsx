import {seasonOf,sameSeasonCollection,namedSeason} from "@/lib/seasonIdentity";
import EditorialBadges from "@/components/browse/EditorialBadges";
import { mediaCatalogueQuery, loadFilteredRecords } from "@/components/browse/loadMediaRecords";
import {useProfile} from "@/lib/ProfileContext";
import {allowsKidsContent, hasPlaybackSource} from "@/lib/parentalControls";
import {useProfileFavourites} from "@/lib/useProfileFavourites";
import React, { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Film, Tv, Loader2, Play, Heart, Download as DownloadIcon, Search, SkipForward, Eye, PlayCircle, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/browse/Navbar";
import DetailHero from "@/components/browse/DetailHero";
import SeasonSelect from "@/components/browse/SeasonSelect";
import {compareUpcoming,RELEASE_DISCLAIMER} from '@/lib/upcomingRelease';
import EpisodeCard from "@/components/browse/EpisodeCard";
import EpisodeGrid from "@/components/browse/EpisodeGrid";
import SeriesCard from "@/components/browse/SeriesCard";
import MediaGrid from "@/components/browse/MediaGrid";
import SectionHeader from "@/components/browse/SectionHeader";
import StatusBadge from "@/components/browse/StatusBadge";
import ReviewSection from "@/components/browse/ReviewSection";
import CastCredits from "@/components/browse/CastCredits";
import GenreChips from "@/components/browse/GenreChips";
import { usePremiumModal } from "@/lib/PremiumModalContext";
import Footer from "@/components/browse/Footer";
import WatchlistButton from "@/components/browse/WatchlistButton";
import { getAll, getWatched } from "@/hooks/useContinueWatching";
import { getItemActivityAt, isRecentlyUpdated } from "@/lib/activityUtils";

const OUTLINE_BTN = "xero-action px-5";

export default function SeriesDetail() {
  const context = useProfile();
  const profile = context?.activeProfile;
  const pending = Boolean(context?.loading || (context?.user && !profile));
  const kids = Boolean(profile?.is_kids);
  const [searchParams,setSearchParams] = useSearchParams();
  const seriesId = searchParams.get("id");
  const from = searchParams.get("from") || "/";

  const [user, setUser] = useState(null);
  const [epSearch, setEpSearch] = useState("");
  const [episodeLimit, setEpisodeLimit] = useState(48);
  const [upcomingLimit, setUpcomingLimit] = useState(48);
  useEffect(() => { setEpisodeLimit(48); setUpcomingLimit(48); }, [seriesId, searchParams.get("season"), epSearch]);
  const { open: openPremium } = usePremiumModal();
  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
  }, []);

  const [followRows,setFollowRows] = useState([]);
  const [followBusy,setFollowBusy] = useState(false);
  const [followError,setFollowError] = useState("");
  useEffect(()=>{
    let active=true;
    setFollowRows([]);
    if(user?.id && seriesId) base44.entities.SeriesFollow.filter({user_id:user.id,series_id:seriesId}).then(rows=>{if(active)setFollowRows(rows)}).catch(()=>{if(active)setFollowError("Unable to load follow status")});
    return ()=>{active=false};
  },[user?.id,seriesId]);
  const toggleFollow=async()=>{
    if(!user){base44.auth.redirectToLogin(window.location.href);return;}
    setFollowBusy(true);setFollowError("");
    try{
      if(followRows.length){await Promise.all(followRows.map(r=>base44.entities.SeriesFollow.delete(r.id)));setFollowRows([]);}
      else{const row=await base44.entities.SeriesFollow.create({user_id:user.id,series_id:seriesId,email_enabled:true});setFollowRows([row]);}
    }catch{setFollowError("Unable to save follow preference. Please try again.");}
    finally{setFollowBusy(false);}
  };
  const profileFavourites=useProfileFavourites(user,"favourite_series");
  const isFavourited=profileFavourites.values.includes(seriesId);
  const handleToggleFavourite = async () => {
    if (!user) { base44.auth.redirectToLogin(window.location.pathname + window.location.search); return; }
    await profileFavourites.toggle(seriesId);
  };

  const { data: kidsSeries = [], isLoading: kidsSeriesLoading } = useQuery({
    ...mediaCatalogueQuery(base44, "series", kids ? profile.id : null, pending), enabled: !pending && kids,
  });
  const { data: kidsVideos = [], isLoading: kidsVideosLoading } = useQuery({
    ...mediaCatalogueQuery(base44, "videos", kids ? profile.id : null, pending), enabled: !pending && kids,
  });
  const { data: directSeries, isLoading: directSeriesLoading } = useQuery({
    queryKey: ["series", seriesId],
    queryFn: async () => {
      const list = await base44.entities.Series.filter({ id: seriesId });
      return list[0];
    },
    enabled: !pending && !kids && !!seriesId,
  });

  const series = pending ? null : kids ? kidsSeries.find(item => item.id === seriesId) : directSeries;
  const loadingSeries = kids ? kidsSeriesLoading : directSeriesLoading;
  useEffect(()=>{if(series?.duplicate_of && series.duplicate_of!==seriesId){const params=new URLSearchParams(searchParams);params.set("id",series.duplicate_of);setSearchParams(params,{replace:true});}},[series?.duplicate_of,seriesId,searchParams,setSearchParams]);

  useEffect(() => {
    if (series && (!kids||allowsKidsContent(series))) document.title = `${series.title} | Xero Streams`;
    return () => { document.title = "Xero Streams"; };
  }, [series,kids]);

  const { data: directEpisodes = [], isLoading: directEpisodesLoading, isError: directEpisodesError, refetch: retryEpisodes } = useQuery({
    queryKey: ["episodes", seriesId],
    queryFn: async () => (await loadFilteredRecords(base44.entities.Video, { series_id: seriesId })).filter(v=>!v.duplicate_of),
    staleTime: 60_000,
    enabled: !pending && !kids && !!seriesId,
  });

  const episodes = kids && series ? kidsVideos.filter(item => item.series_id === seriesId) : kids ? [] : directEpisodes;
  const loadingEpisodes = kids ? kidsVideosLoading : directEpisodesLoading;

  const { data: images = [], isLoading: loadingImages } = useQuery({
    queryKey: ["series-images", seriesId],
    queryFn: () => base44.entities.Image.filter({ series_id: seriesId }, "-created_date"),
    enabled: !pending && !!seriesId && (!kids || Boolean(series)),
  });

  const { data: premiumSubs = [] } = useQuery({
    queryKey: ["active_subscription", user?.id],
    queryFn: () => base44.entities.UserSubscription.filter({ user_id: user.id, status: "active" }),
    enabled: !!user
  });
  const { data: directFranchise } = useQuery({ queryKey: ["franchise", series?.franchise_id], queryFn: async () => { const res = await base44.entities.Franchise.filter({id: series.franchise_id}); return res[0]; }, enabled: !pending && !kids && !!series?.franchise_id });

  const franchise = kids ? null : directFranchise;

  // Seasons = the sibling series inside the same collection
  const { data: directSiblings = [] } = useQuery({
    queryKey: ["series_siblings", series?.franchise_id],
    queryFn: () => base44.entities.Series.filter({ franchise_id: series.franchise_id }, "sort_order", 500),
    enabled: !pending && !kids && !!series?.franchise_id,
  });

  const siblings = kids ? kidsSeries.filter(item => series?.franchise_id && item.franchise_id === series.franchise_id) : directSiblings;

  const { data: directRecentSeries = [] } = useQuery({
    queryKey: ["series_recommendations"],
    enabled: !pending && !kids,
    queryFn: () => base44.entities.Series.filter({ is_adult: false }, "-updated_date", 60),
  });

  const recentSeries = kids ? kidsSeries : directRecentSeries;
  const isPremium = user?.role === "admin" || premiumSubs.length > 0;

  const visibleEpisodes = episodes.filter(ep=>!kids||allowsKidsContent(ep));
  const seasonNumbers = [...new Set(visibleEpisodes.map(ep=>seasonOf(ep,series)))].sort((a,b)=>a-b);
  const selectedSeason = seasonNumbers.includes(Number(searchParams.get("season"))) && searchParams.has("season") ? Number(searchParams.get("season")) : seasonNumbers[0];
  const sortedEpisodes = visibleEpisodes.filter(ep=>seasonNumbers.length<=1||seasonOf(ep,series)===selectedSeason).sort((a, b) => {
    if (a.episode_number && b.episode_number) return a.episode_number - b.episode_number;
    return a.title.localeCompare(b.title);
  });

  const seasons = siblings.filter(s=>(!kids||allowsKidsContent(s))&&sameSeasonCollection(series,s)).sort(
    (a, b) => (namedSeason(a.title)?.number || a.sort_order || 0) - (namedSeason(b.title)?.number || b.sort_order || 0) || a.title.localeCompare(b.title, undefined, { numeric: true })
  );

  const recommendations = recentSeries
    .filter((s) => (!kids||allowsKidsContent(s)) && s.id !== seriesId && (!series?.franchise_id || s.franchise_id !== series.franchise_id))
    .sort((a, b) => Number(b.category === series?.category) - Number(a.category === series?.category))
    .slice(0, 14);

  if (pending || loadingSeries || (kids && loadingEpisodes)) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if(kids&&series&&!allowsKidsContent(series))return <div className="min-h-screen p-12 text-center">This series is unavailable on Kids profiles.<Link to="/tv-series" className="block text-primary">Back to TV Series</Link></div>;
  if (!series) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="flex flex-col items-center justify-center min-h-screen">
          <h2 className="text-2xl font-bold text-foreground mb-2">Series not found</h2>
          <Link to={from}><Button variant="secondary">Back to Browse</Button></Link>
        </div>
      </div>
    );
  }

  const firstPlayable = sortedEpisodes.find((ep) => !ep.coming_soon && hasPlaybackSource(ep));
  const progressEntries = getAll();
  const progressIds = new Set(progressEntries.map(p=>p.id));
  const playableIds = new Set(sortedEpisodes.filter(ep=>hasPlaybackSource(ep)&&!ep.coming_soon).map(ep=>ep.id));
  const resumeEntry = progressEntries.find(entry=>playableIds.has(entry.id));
  const playEpisode = resumeEntry ? sortedEpisodes.find((ep) => ep.id === resumeEntry.id) : firstPlayable;
  const isUpdated = isRecentlyUpdated(getItemActivityAt(series, [], [series], episodes));

  // Episode search + quick actions
  const watchedIds = new Set(getWatched());
  const latestEpisode = [...sortedEpisodes].reverse().find((ep) => !ep.coming_soon && hasPlaybackSource(ep));
  const nextUnwatched = sortedEpisodes.find((ep) => !ep.coming_soon && hasPlaybackSource(ep) && !watchedIds.has(ep.id) && !progressIds.has(ep.id));
  const filteredEpisodes = (() => {
    const q = epSearch.trim().toLowerCase();
    if (!q) return sortedEpisodes;
    return sortedEpisodes.filter((ep) =>
      ep.title?.toLowerCase().includes(q) ||
      String(ep.episode_number || "").includes(q) ||
      ep.description?.toLowerCase().includes(q)
    );
  })();

  const availableEpisodes=filteredEpisodes.filter(ep=>!ep.coming_soon);
  const upcomingEpisodes=filteredEpisodes.filter(ep=>ep.coming_soon).sort(compareUpcoming);
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />

      <DetailHero
        image={series.cover_image}
        backdrop={series.backdrop_url}
        title={series.title}
        FallbackIcon={Tv}
        backTo={from}
        eyebrow={<>
          <StatusBadge status="TV Series" />
          {series.is_requested === true && <StatusBadge status="Viewer Requested" />}<EditorialBadges record={series} />
          {isUpdated && <StatusBadge status="UPDATED" />}
          {!kids && franchise && <Link to={`/franchise?id=${franchise.id}`} className="text-xs font-semibold text-primary hover:underline">{franchise.title} Collection</Link>}
        </>}
        meta={
          <>
            {series.release_year && <span>{series.release_year}</span>}
            {series.category && <span className="capitalize">{series.category}</span>}
            {series.is_adult && <StatusBadge status="18+" />}
            {series.age_rating && (
              <span className="rounded border border-border bg-secondary px-2 py-0.5 text-xs font-bold uppercase text-foreground">{series.age_rating}</span>
            )}
            {!loadingEpisodes && !directEpisodesError && <span>{sortedEpisodes.length} Episode{sortedEpisodes.length !== 1 && "s"}</span>}
            {series.runtime_or_episodes && <span>{series.runtime_or_episodes}</span>}
          </>
        }
        description={series.description}
      >
        {playEpisode && (
          <Button asChild className="h-11 gap-2 rounded-lg px-6 font-bold">
            <Link to={`/watch?id=${playEpisode.id}${resumeEntry ? `&t=${Math.floor(resumeEntry.currentTime)}` : ""}`}>
              <Play className="h-4 w-4 fill-current" />{resumeEntry ? "Resume" : "Watch Now"}
            </Link>
          </Button>
        )}
        <Button variant={followRows.length?"default":"outline"} disabled={followBusy} onClick={toggleFollow} className={OUTLINE_BTN} aria-pressed={followRows.length>0}>{followRows.length?"Following":"Follow Series"}</Button>
        {followError && <span role="alert" className="text-xs text-red-400">{followError}</span>}
        <WatchlistButton videoId={null} seriesId={series.id} variant="outline" className={OUTLINE_BTN} label="My List" />
        <Button
          variant={isFavourited ? "default" : "outline"}
          className={isFavourited ? "gap-2 rounded-full h-11 px-6" : OUTLINE_BTN}
          onClick={handleToggleFavourite}
        >
          <Heart className={`w-4 h-4 ${isFavourited ? "fill-current" : ""}`} />
          {isFavourited ? "Favourited" : "Favourite Series"}
        </Button>
      </DetailHero>

      <main className="xero-container flex-1 space-y-8 pb-12 pt-6">
        <GenreChips record={series} legacyField="category" />
        {seasonNumbers.length>1 && <section className="flex flex-wrap gap-2 items-center"><h2 className="font-bold text-sm mr-2">Seasons</h2>{seasonNumbers.map(n=><Button key={n} size="sm" variant={selectedSeason===n?"default":"outline"} onClick={()=>{setSearchParams(prev=>{const next=new URLSearchParams(prev);next.set("season",String(n));return next;});setEpSearch("");}}>{n===0?"Other episodes":"Season "+n}</Button>)}</section>}
        {seasons.length > 1 && <section className="flex flex-wrap items-center gap-4 rounded-lg border border-border/60 bg-card/40 p-3"><h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Season</h2><SeasonSelect currentId={seriesId} seasons={seasons} /></section>}
        {loadingEpisodes ? <div className="flex items-center gap-2 py-6 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin"/> Loading episodes…</div> : directEpisodesError && !kids ? <div role="alert" className="py-6">Unable to load episodes. <Button variant="outline" onClick={()=>retryEpisodes()}>Retry</Button></div> : sortedEpisodes.length > 0 ? (
          <section>
            <SectionHeader
              title="Available Episodes"
              subtitle={`${sortedEpisodes.filter(ep=>!ep.coming_soon).length} available`}
            />
            {/* Quick episode actions */}
            {sortedEpisodes.some((ep) => !ep.coming_soon && hasPlaybackSource(ep)) && (
              <div className="mb-4 flex flex-wrap gap-2">
                {resumeEntry && (
                  <Button asChild variant="default" className="h-9 gap-2 rounded-lg px-4 text-xs font-bold">
                    <Link to={`/watch?id=${resumeEntry.id}&t=${Math.floor(resumeEntry.currentTime)}`}><Play className="h-3.5 w-3.5 fill-current" /> Continue Watching</Link>
                  </Button>
                )}
                {nextUnwatched && nextUnwatched.id !== resumeEntry?.id && (
                  <Button asChild variant="outline" className="h-9 gap-2 rounded-lg px-4 text-xs font-bold">
                    <Link to={`/watch?id=${nextUnwatched.id}`}><SkipForward className="h-3.5 w-3.5" /> Next Unwatched</Link>
                  </Button>
                )}
                {firstPlayable && (
                  <Button asChild variant="outline" className="h-9 gap-2 rounded-lg px-4 text-xs font-bold">
                    <Link to={`/watch?id=${firstPlayable.id}`}><PlayCircle className="h-3.5 w-3.5" /> First Episode</Link>
                  </Button>
                )}
                {latestEpisode && latestEpisode.id !== firstPlayable?.id && (
                  <Button asChild variant="outline" className="h-9 gap-2 rounded-lg px-4 text-xs font-bold">
                    <Link to={`/watch?id=${latestEpisode.id}`}><Eye className="h-3.5 w-3.5" /> Latest Episode</Link>
                  </Button>
                )}
              </div>
            )}
            {/* Episode search */}
            {sortedEpisodes.length > 3 && (
              <div className="relative mb-4">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  value={epSearch}
                  onChange={(e) => setEpSearch(e.target.value)}
                  placeholder="Search episodes..."
                  className="h-10 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-sm text-foreground outline-none focus:border-primary"
                />
              </div>
            )}
            {!kids && sortedEpisodes.some((ep) => !ep.coming_soon && (ep.has_playback || ep.video_url)) && (
              <p className="mb-5 flex items-center gap-3 rounded-lg border border-border/60 bg-card/40 p-3 text-sm text-muted-foreground">
                <DownloadIcon className="h-5 w-5 shrink-0 text-primary" />
                <span>
                  Premium members can download episodes for offline viewing.
                  {!isPremium && (
                    <button type="button" onClick={openPremium} className="ml-2 font-bold text-primary underline hover:text-primary/80">
                      View plans
                    </button>
                  )}
                </span>
              </p>
            )}
            {availableEpisodes.length > 0 ? (
              <EpisodeGrid>
                {availableEpisodes.slice(0,episodeLimit).map((ep) => (
                  <EpisodeCard key={ep.id} video={ep} isPremium={isPremium} />
                ))}
              </EpisodeGrid>
            ) : (
              <div className="rounded-lg border border-border bg-card py-8 text-center text-sm text-muted-foreground">
                {epSearch?`No available episodes match "${epSearch}"`:"No available episodes yet."}
              </div>
            )}
            {availableEpisodes.length>episodeLimit && <Button variant="outline" className="mt-4" onClick={()=>setEpisodeLimit(n=>n+48)}>Show more episodes ({episodeLimit} of {availableEpisodes.length})</Button>}
          </section>
        ) : (
          <div className="rounded-xl border border-border bg-card py-12 text-center">
            <Film className="mx-auto mb-4 h-12 w-12 text-muted-foreground opacity-50" />
            <h3 className="text-lg font-bold">No Episodes Yet</h3>
            <p className="text-muted-foreground">Check back later for new episodes.</p>
          </div>
        )}

        {upcomingEpisodes.length>0&&<section><SectionHeader title="Coming Soon Episodes" subtitle={RELEASE_DISCLAIMER}/><EpisodeGrid>{upcomingEpisodes.slice(0,upcomingLimit).map(ep=><EpisodeCard key={ep.id} video={ep} isPremium={isPremium}/>)}</EpisodeGrid>{upcomingEpisodes.length>upcomingLimit&&<Button variant="outline" className="mt-4" onClick={()=>setUpcomingLimit(n=>n+48)}>Show more upcoming episodes</Button>}</section>}
        <CastCredits
          mainCast={series.main_cast?.length ? series.main_cast : (series.cast ? series.cast.split(",").map(c => c.trim()).filter(Boolean) : [])}
          guestStars={series.guest_stars || []}
          directorOrCreator={series.director_or_creator}
        />

        {sortedEpisodes.some((ep) => ep.guest_stars?.length) && (
          <section>
            <SectionHeader title="Episode Guest Stars" />
            <div className="space-y-3">
              {sortedEpisodes.filter((ep) => ep.guest_stars?.length).slice(0,episodeLimit).map((ep) => (
                <div key={ep.id} className="rounded-lg border border-border bg-card/40 p-3">
                  <p className="mb-2 text-sm font-bold text-foreground">
                    {ep.episode_number ? `Ep ${ep.episode_number}: ` : ""}{ep.title}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {ep.guest_stars.map((name) => (
                      <Link
                        key={name}
                        to={`/search?cast=${encodeURIComponent(name)}`}
                        className="rounded-full border border-primary/40 bg-primary/5 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary hover:bg-primary/10 hover:text-primary"
                      >
                        {name}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {!kids && images.length > 0 && (
          <section>
            <SectionHeader title="Gallery" />
            <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide snap-x">
              {images.map((img) => (
                <div key={img.id} className="group relative aspect-video min-w-[260px] flex-none snap-start overflow-hidden rounded-lg ring-1 ring-border md:min-w-[360px]">
                  <img src={img.image_url} alt={img.title || "Gallery Image"} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" onContextMenu={(e) => e.preventDefault()} />
                  {img.title && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
                      <p className="px-4 text-center font-bold text-white">{img.title}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {recommendations.length > 0 && (
          <section>
            <SectionHeader title="More Like This" />
            <MediaGrid>
              {recommendations.map((s) => (
                <SeriesCard key={s.id} series={s} />
              ))}
            </MediaGrid>
          </section>
        )}

        <ReviewSection contentId={seriesId} contentType="series" />
      </main>
      <Footer />
    </div>
  );
}