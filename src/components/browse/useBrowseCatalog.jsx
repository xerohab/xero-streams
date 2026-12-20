import {compareUpcoming,splitCatalogue} from '@/lib/upcomingRelease';
import {wrestlingFranchiseIds} from '@/lib/wrestlingCatalogue';
import {partitionAnime} from '@/lib/animeCatalogue';
import {useProfile} from "@/lib/ProfileContext";
import {allowsKidsContent} from "@/lib/parentalControls";
import { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { getCatalogMedia } from "@/lib/activityUtils";
import { buildGenreIndex, listGenres } from "@/lib/genreUtils";
import loadMediaRecords, { mediaCatalogueQuery } from "@/components/browse/loadMediaRecords";

const MIN_ROW_ITEMS = 6;
const MAX_GENRE_ROWS = 3;

/** Movies / TV catalogue: reuses the shared cached catalogue queries and filters them in memory. */
export default function useBrowseCatalog(type) {
  const context = useProfile();
  const profile = context?.activeProfile;
  const pending = Boolean(context?.loading || (context?.user && !profile));
  const kids = Boolean(profile?.is_kids);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setSize] = useState(() => { const n = Number(localStorage.getItem("xero_page_size")); return [20, 30, 40, 50].includes(n) ? n : 20; });
  const genre = params.get("genre") || "all";
  const canShowUpcoming=type==='video'||type==='series';
  const upcomingView=canShowUpcoming&&params.get('view')==='coming-soon';
  const sort = params.get("sort") === "title" ? "title" : "latest";
  const { data: videos = [], isLoading: lv } = useQuery({ ...mediaCatalogueQuery(base44, "videos", kids ? profile.id : null, pending), enabled: !pending });
  const { data: series = [], isLoading: ls } = useQuery({ ...mediaCatalogueQuery(base44, "series", kids ? profile.id : null, pending), enabled: !pending });
  const { data: franchises = [], isLoading: lf } = useQuery({ queryKey: ["cinema_catalog", "franchises"], enabled: !pending && !kids, queryFn: () => loadMediaRecords(base44.entities.Franchise, "-created_date", 1000) });
  const { data: categories = [] } = useQuery({ queryKey: ["video_categories"], queryFn: () => base44.entities.VideoCategory.list() });

  const { groups, genreIndex, genres } = useMemo(() => {
    const safeSeries = series.filter((s) => !s.is_adult && (!kids||allowsKidsContent(s)));
    const safeVideos = videos.filter((v) => !v.is_adult && (!kids||allowsKidsContent(v)));
    const partition=partitionAnime(safeSeries,safeVideos,franchises);
    const selectedSeries=type==="anime"?partition.animeSeries:partition.otherSeries;
    const wrestling=wrestlingFranchiseIds(franchises);
    const selectedVideos=type==="anime"?partition.animeVideos:type==="video"?partition.otherVideos.filter(v=>!wrestling.has(v.franchise_id)):partition.otherVideos;
    const {upcoming,published,publishedSeries}=splitCatalogue(selectedVideos,selectedSeries);
    const seriesById=new Map(selectedSeries.map(s=>[s.id,s]));
    const allGroups = upcomingView?upcoming.filter(v=>type==='video'?(!v.series_id&&!["episode","book"].includes(v.content_type)):Boolean(v.series_id&&seriesById.has(v.series_id))).map(data=>({type:"video",data,showTitle:seriesById.get(data.series_id)?.title,latestActivityAt:Date.parse(data.created_date)||0})):getCatalogMedia(kids?[]:franchises, (canShowUpcoming?publishedSeries:selectedSeries).map(s=>kids?{...s,franchise_id:null}:s), (canShowUpcoming?published:selectedVideos).map(v=>kids?{...v,franchise_id:null}:v), type==="anime"?undefined:type).filter(g=>g.type!=="video"||(!g.data.series_id&&!["episode","book"].includes(g.data.content_type)));
    const genreIndex = buildGenreIndex(allGroups, { franchises, series: selectedSeries, videos: selectedVideos, categories, type });
    const groups = allGroups;
    return { groups, genreIndex, genres: listGenres(groups, genreIndex) };
  }, [videos, series, franchises, categories, type, kids, canShowUpcoming, upcomingView]);

  const sorted = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return groups.filter((g) => !needle || (g.data.title+' '+(g.showTitle||'')).toLowerCase().includes(needle)).sort((a, b) => {
      if(upcomingView&&sort!=='title')return compareUpcoming(a.data,b.data); 
      const franchiseFirst = Number(b.type === "franchise") - Number(a.type === "franchise");
      return franchiseFirst || (sort === "title" ? a.data.title.localeCompare(b.data.title) : b.latestActivityAt - a.latestActivityAt);
    });
  }, [groups, query, sort, upcomingView]);

  const inGenre = (g, name) => genreIndex.get(g.data.id)?.has(name);
  const items = genre === "all" ? sorted : sorted.filter((g) => inGenre(g, genre));
  const genreRows = !upcomingView && genre === "all" && !query.trim() && currentPage === 1
    ? [...genres].filter((g) => g.count >= MIN_ROW_ITEMS).sort((a, b) => b.count - a.count).slice(0, MAX_GENRE_ROWS)
        .map((g) => ({ genre: g.name, total: g.count, items: sorted.filter((x) => inGenre(x, g.name)).slice(0, 14) }))
    : [];

  const updateParams = (patch) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    Object.entries(patch).forEach(([key, value]) => { if (!value || value === "all" || (key === "sort" && value === "latest")) next.delete(key); else next.set(key, value); });
    return next;
  }, { replace: true });

  useEffect(() => setCurrentPage(1), [query, genre, sort, itemsPerPage, upcomingView]);
  const onSize = (n) => { setSize(n); localStorage.setItem("xero_page_size", String(n)); };
  const clearFilters = () => { setQuery(""); updateParams({ genre: null }); };
  return {
    canShowUpcoming, upcomingView, setUpcomingView: (value) => updateParams({ view: value?'coming-soon':null, genre:null }), query, setQuery, genre, setGenre: (value) => updateParams({ genre: value }), sort, setSort: (value) => updateParams({ sort: value }), genres, genreRows, clearFilters,
    currentPage, setCurrentPage, itemsPerPage, onSize, totalItems: items.length, totalPages: Math.ceil(items.length / itemsPerPage) || 1,
    items: items.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage), isLoading: pending || lv || ls || lf,
  };
}