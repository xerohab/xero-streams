import {useProfile} from "@/lib/ProfileContext";
import {allowsKidsContent} from "@/lib/parentalControls";
import React, { useState, useMemo, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2 } from "lucide-react";
import Navbar from "@/components/browse/Navbar";
import Footer from "@/components/browse/Footer";
import VideoCard from "@/components/browse/VideoCard";
import SeriesCard from "@/components/browse/SeriesCard";
import FranchiseCard from "@/components/browse/FranchiseCard";
import BookCard from "@/components/browse/BookCard";
import MediaGrid from "@/components/browse/MediaGrid";
import SectionHeader from "@/components/browse/SectionHeader";
import SearchFilters from "@/components/browse/SearchFilters";
import PaginationControls from "@/components/browse/PaginationControls";
import { getItemActivityAt, isRecentlyUpdated } from "@/lib/activityUtils";
import loadMediaRecords, { mediaCatalogueQuery } from "@/components/browse/loadMediaRecords";

export default function Search() {
  const context = useProfile();
  const profile = context?.activeProfile;
  const pending = Boolean(context?.loading || (context?.user && !profile));
  const kids = Boolean(profile?.is_kids);
  const navigate = useNavigate();
  const urlParams = new URLSearchParams(window.location.search);
  const [query, setQuery] = useState(urlParams.get("q") || "");
  const [filterType, setFilterType] = useState("all"); 
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterYear, setFilterYear] = useState("");
  const [filterCast, setFilterCast] = useState(urlParams.get("cast") || "");
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [itemsPerPage, setItemsPerPage] = useState(() => {
    const saved = Number(localStorage.getItem("xero_page_size"));
    return [20, 30, 40, 50].includes(saved) ? saved : 20;
  });
  const [currentPage, setCurrentPage] = useState(1);

  const handleItemsPerPageChange = (val) => {
    setItemsPerPage(val);
    localStorage.setItem("xero_page_size", val.toString());
    setCurrentPage(1);
  };

  const { data: videos = [], isLoading: loadingVideos } = useQuery({ ...mediaCatalogueQuery(base44, "videos", kids ? profile.id : null, pending), enabled: !pending });
  const { data: seriesList = [], isLoading: loadingSeries } = useQuery({ ...mediaCatalogueQuery(base44, "series", kids ? profile.id : null, pending), enabled: !pending });
  const { data: franchises = [] } = useQuery({ queryKey: ["cinema_catalog", "franchises"], enabled: !pending && !kids, queryFn: () => loadMediaRecords(base44.entities.Franchise, "-created_date", 1000) });
  const { data: categories = [] } = useQuery({ queryKey: ["video_categories"], queryFn: () => base44.entities.VideoCategory.list() });
  const { data: books = [] } = useQuery({ queryKey: ["search_books"], enabled: !pending && !kids, queryFn: () => base44.entities.Book.filter({ is_active: true }, "sort_order", 200) });
  const { data: authors = [] } = useQuery({ queryKey: ["book_authors"], enabled: !pending && !kids, queryFn: () => base44.entities.BookAuthor.list() });

  useEffect(() => { if (kids && filterType === "books") setFilterType("all"); }, [kids, filterType]);
  useEffect(() => { document.title = "Search | Xero Streams"; return () => { document.title = "Xero Streams"; }; }, []);
  useEffect(() => setCurrentPage(1), [query, filterType, filterCategory, filterYear, filterCast]);
  const results = useMemo(() => {
    
    const fold = value => String(value||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase();
    const q = fold(query).trim();
    const terms = ["marvel","marvel cinematic universe","mcu"].includes(q)?["marvel","avengers","iron man","captain america","thor","spider-man","x-men","guardians of the galaxy","black panther","doctor strange"]:[q];
    const matches = item => terms.some(term=>fold(item.title).includes(term)||fold(item.description).includes(term));
    if (!q && filterType === "all" && filterCategory === "all" && !filterYear && !filterCast) {
      return [];
    }

    const restrictedSeries = new Set(seriesList.filter(s => s.is_adult).map(s => s.id));
    let filteredVideos = videos.filter(v => !v.is_adult && !restrictedSeries.has(v.series_id) && (!kids || allowsKidsContent(v)));
    let filteredSeries = seriesList.filter(s => !s.is_adult && (!kids || allowsKidsContent(s)));
    let filteredFranchises = kids ? [] : franchises.filter(f => !f.is_adult);
    let filteredBooks = kids ? [] : books.filter(b => !b.is_adult);

    if (q) {
      filteredVideos = filteredVideos.filter(v => matches(v));
      filteredSeries = filteredSeries.filter(s => matches(s));
      filteredFranchises = filteredFranchises.filter(f => matches(f));
      filteredBooks = filteredBooks.filter(b => {
        const authorName = authors.find(a => a.id === b.author_id)?.name || "";
        return matches(b) || fold(authorName).includes(q);
      });
    }

    // Books have no genre / year / cast, so those filters exclude them (like collections)
    if (filterCategory !== "all") {
      filteredVideos = filteredVideos.filter(v => v.category_id === filterCategory);
      filteredSeries = filteredSeries.filter(s => s.category === filterCategory);
      filteredFranchises = filteredFranchises.filter(f => f.category === filterCategory);
      filteredBooks = [];
    }

    if (filterYear) {
      filteredVideos = filteredVideos.filter(v => (v.release_year && v.release_year.toString() === filterYear) || (v.release_date && v.release_date.startsWith(filterYear)));
      filteredSeries = filteredSeries.filter(s => s.release_year && s.release_year.toString() === filterYear);
      filteredFranchises = []; 
      filteredBooks = [];
    }

    if (filterCast) {
      const c = filterCast.toLowerCase().trim();
      filteredVideos = filteredVideos.filter(v =>
        v.cast?.toLowerCase().includes(c) ||
        v.main_cast?.some(a => a.toLowerCase().includes(c)) ||
        v.guest_stars?.some(a => a.toLowerCase().includes(c))
      );
      filteredSeries = filteredSeries.filter(s =>
        s.cast?.toLowerCase().includes(c) ||
        s.main_cast?.some(a => a.toLowerCase().includes(c)) ||
        s.guest_stars?.some(a => a.toLowerCase().includes(c))
      );
      filteredFranchises = [];
      filteredBooks = [];
    }

    if (filterType === "movies") {
      filteredSeries = [];
      filteredFranchises = []; 
      filteredBooks = [];
      filteredVideos = filteredVideos.filter(v => v.content_type === 'movie');
    }
    if (filterType === "series") {
      filteredVideos = [];
      filteredBooks = [];
    }
    if (filterType === "books") {
      filteredVideos = [];
      filteredSeries = [];
      filteredFranchises = [];
    }

    const items = [
      ...filteredFranchises.map(f => ({ type: 'franchise', data: f })),
      ...filteredSeries.map(s => ({ type: 'series', data: s })),
      ...filteredVideos.map(v => ({ type: 'video', data: v })),
      ...filteredBooks.map(b => ({ type: 'book', data: b }))
    ];

    return items;
  }, [kids, query, videos, seriesList, franchises, books, authors, filterType, filterCategory, filterYear, filterCast]);

  const hasResults = results.length > 0;
  const totalPages = Math.ceil(results.length / itemsPerPage) || 1;
  const paginatedItems = results.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const getFranchiseCount = (fId) => {
    return seriesList.filter(s => s.franchise_id === fId).length + videos.filter(v => v.franchise_id === fId).length;
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="xero-container min-h-[70vh] pb-16 pt-24">
        <button onClick={() => navigate(-1)} className="mb-5 flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back
        </button>

        <header className="xero-page-header"><p className="xero-kicker">Xero Cinema / Discover</p><SectionHeader level={1} title="Search" subtitle={kids ? "Find movies and TV series in the Kids catalogue." : "Find movies, series, collections and books in one library."} className="mb-0" /></header>

        <SearchFilters
          includeBooks={!kids}
          query={query} onQuery={setQuery}
          filterType={filterType} onType={setFilterType}
          filterCategory={filterCategory} onCategory={setFilterCategory}
          filterYear={filterYear} onYear={setFilterYear}
          filterCast={filterCast} onCast={setFilterCast}
          showAdvanced={showAdvanced} onToggleAdvanced={() => setShowAdvanced(!showAdvanced)}
          categories={categories}
        />

        {!hasResults && query.trim() === "" && filterType === "all" && filterCategory === "all" && !filterYear && !filterCast && (
          <p className="text-muted-foreground">Start typing or use filters to search...</p>
        )}

        {query.trim() !== "" && !hasResults && (
          <p className="text-muted-foreground">No results found for "<strong>{query}</strong>"</p>
        )}

        {pending || loadingVideos || loadingSeries ? <div className="flex justify-center py-16"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div> : hasResults && (
          <>
            <p className="mb-5 text-xs text-muted-foreground">{results.length} matching titles</p>
            <MediaGrid>
              {paginatedItems.map((item) => {
                if (item.type === 'book') {
                  return <BookCard key={`b-${item.data.id}`} book={item.data} author={authors.find(a => a.id === item.data.author_id)} to="/books" />;
                }
                const activity = getItemActivityAt(item.data, franchises, seriesList, videos);
                const isUpdated = isRecentlyUpdated(activity);
                if (item.type === 'franchise') return <FranchiseCard key={`f-${item.data.id}`} franchise={item.data} itemCount={getFranchiseCount(item.data.id)} isUpdated={isUpdated} />;
                if (item.type === 'series') return <SeriesCard key={`s-${item.data.id}`} series={item.data} isUpdated={isUpdated} />;
                return <VideoCard key={`v-${item.data.id}`} video={item.data} isUpdated={isUpdated} />;
              })}
            </MediaGrid>
            
            <PaginationControls 
              currentPage={currentPage} 
              totalPages={totalPages} 
              onPageChange={setCurrentPage} 
              itemsPerPage={itemsPerPage} 
              onItemsPerPageChange={handleItemsPerPageChange}
              totalItems={results.length}
            />
          </>
        )}
      </div>
      <Footer />
    </div>
  );
}