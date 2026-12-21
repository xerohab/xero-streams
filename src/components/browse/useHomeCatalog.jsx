import {homeSnapshotQuery} from "@/lib/homepageSnapshot";
import {splitCatalogue} from '@/lib/upcomingRelease';
import {wrestlingFranchiseIds} from '@/lib/wrestlingCatalogue';
import {partitionAnime} from '@/lib/animeCatalogue';
import {useProfile} from "@/lib/ProfileContext";
import {allowsKidsContent} from "@/lib/parentalControls";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { getCatalogMedia, getItemActivityAt } from "@/lib/activityUtils";
import loadMediaRecords, { mediaCatalogueQuery } from "@/components/browse/loadMediaRecords";

export default function useHomeCatalog() {
  const context = useProfile();
  const profile = context?.activeProfile;
  const pending = Boolean(context?.loading || (context?.user && !profile));
  const kids = Boolean(profile?.is_kids);
  const snapshot = useQuery({...homeSnapshotQuery,enabled:!pending&&!kids});
  const shared = !kids&&!pending&&Date.now()-Date.parse(snapshot.data?.generated_at)<3600000?snapshot.data:null;
  const fallback = !pending&&(kids||(!shared&&(snapshot.isError||snapshot.isSuccess)));
  const { data: liveVideos = [], isLoading: loadingVideos } = useQuery({ ...mediaCatalogueQuery(base44, "videos", kids ? profile.id : null, pending), enabled: fallback, staleTime:120000 });
  const { data: liveSeries = [], isLoading: loadingSeries } = useQuery({ ...mediaCatalogueQuery(base44, "series", kids ? profile.id : null, pending), enabled: fallback, staleTime:120000 });
  const { data: liveFranchises = [], isLoading: loadingFranchises } = useQuery({ queryKey: ["cinema_catalog", "franchises"], enabled: fallback && !kids, staleTime:900000, queryFn: () => loadMediaRecords(base44.entities.Franchise, "-created_date", 1000) });
  const videos=shared?.videos||liveVideos, series=shared?.series||liveSeries, franchises=shared?.franchises||liveFranchises;
  const { data: user } = useQuery({ queryKey: ["current_user"], queryFn: () => base44.auth.me().catch(() => null), staleTime: 0 });
  const rows = user?.homepage_rows || ["hero", "continue_watching", "latest", "tv", "movies"];
  const safeVideos = videos.filter((v) => !v.is_adult && (!kids||allowsKidsContent(v)));
  const safeSeries = series.filter((s) => !s.is_adult && (!kids||allowsKidsContent(s)));
  const {published,publishedSeries}=splitCatalogue(safeVideos,safeSeries);
  const populated = (items) => items.filter((item) => item.type !== "franchise" || item.items > 0).sort((a, b) => b.latestActivityAt - a.latestActivityAt);
  const latest = populated(getCatalogMedia(kids?[]:franchises, publishedSeries.map(s=>kids?{...s,franchise_id:null}:s), published.map(v=>kids?{...v,franchise_id:null}:v)));
  const byActivity = (a, b) => b.latestActivityAt - a.latestActivityAt;
  const {animeSeries,animeVideos,otherSeries,otherVideos}=partitionAnime(publishedSeries,published,franchises);
  const anime=populated(getCatalogMedia(kids?[]:franchises,animeSeries.map(s=>kids?{...s,franchise_id:null}:s),animeVideos.filter(v=>v.series_id||!["episode","book"].includes(v.content_type)).map(v=>kids?{...v,franchise_id:null}:v)));
  const wrestling=wrestlingFranchiseIds(franchises);
  const movieVideos = otherVideos.filter(v => !wrestling.has(v.franchise_id) && !v.series_id && !["episode", "book"].includes(v.content_type));
  const movies = movieVideos.map(data => ({ type: "video", data, latestActivityAt: getItemActivityAt(data) })).sort(byActivity);
  const tv = otherSeries.map(data => ({ type: "series", data, latestActivityAt: getItemActivityAt(data, franchises, publishedSeries, published) })).sort(byActivity);
  const movieFranchises = kids?[]:populated(getCatalogMedia(franchises, otherSeries, movieVideos, "video")).filter(item => item.type === "franchise").map(item => ({ ...item, latestActivityAt: getItemActivityAt(item.data, franchises, publishedSeries, published) })).sort(byActivity);
  const tvFranchises = kids?[]:populated(getCatalogMedia(franchises, otherSeries, otherVideos, "series")).filter(item => item.type === "franchise").sort(byActivity);

  // Rotating hero: top-level items from latest activity with suitable landscape artwork.
  // Eligible: standalone Movie, standalone Series, Franchise — never individual Episodes or Books.
  const heroSlides = latest
    .filter((item) => {
      if (item.type === "franchise") return item.data.backdrop_url || item.data.cover_image;
      if (item.type === "series") return item.data.backdrop_url || item.data.cover_image;
      if (item.type === "video") return !item.data.series_id && item.data.content_type !== "episode" && (item.data.backdrop_url || item.data.thumbnail_url);
      return false;
    })
    .slice(0, 5);

  return { user, rows, snapshot: shared, snapshotFallback: fallback, isLoading: pending || (!kids&&!shared&&snapshot.isLoading) || loadingVideos || loadingSeries || loadingFranchises, heroSlides, videos: safeVideos, series: safeSeries, franchises:kids?[]:franchises, latest, tv, movies, anime, standaloneMovies:movies.filter(i=>!i.data.franchise_id||!franchises.some(f=>f.id===i.data.franchise_id)||kids), standaloneTv:tv.filter(i=>!i.data.franchise_id||!franchises.some(f=>f.id===i.data.franchise_id)||kids), movieFranchises, tvFranchises };
}