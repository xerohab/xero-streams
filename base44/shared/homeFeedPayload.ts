// Compact, public-safe homepage feed payload. Only fields the homepage cards render leave the server.
const VIDEO_FIELDS = ['id','title','thumbnail_url','series_id','franchise_id','category','genres','episode_number','season_number','duration','quality','is_featured','content_type','sort_order','coming_soon','release_date','release_datetime','release_year','age_rating','views','content_updated_at','created_date','editorial_badges','is_requested','is_for_sale','price'];
const SERIES_FIELDS = ['id','title','cover_image','backdrop_url','category','genres','franchise_id','release_year','views','content_updated_at','created_date','editorial_badges','is_requested','age_rating','runtime_or_episodes','sort_order'];
const FRANCHISE_FIELDS = ['id','title','cover_image','backdrop_url','category','genres','parent_id','views','content_updated_at','created_date','editorial_badges','is_requested','sort_order'];
const DESCRIPTION_LIMIT = 90;
const HERO_BACKDROP_LIMIT = 240;

function pick(record:any, fields:string[]) {
  const out:any = {};
  for (const key of fields) if (record[key] !== undefined && record[key] !== null) out[key] = record[key];
  return out;
}

export function publicFeedVideo(video:any, heroIds?:Set<string>) {
  if (!video?.id || video.is_adult === true || video.duplicate_of) return null;
  const out = pick(video, VIDEO_FIELDS);
  // Landscape artwork is only worth its bytes for the few titles that can reach the hero.
  if (video.backdrop_url && (!heroIds || heroIds.has(video.id))) out.backdrop_url = video.backdrop_url;
  if (video.description) out.description = String(video.description).slice(0, DESCRIPTION_LIMIT);
  out.has_playback = Boolean(video.has_playback || video.video_url);
  out.has_external_playback = Boolean(video.has_external_playback);
  if (video.discovery_import_id) out.discovery_import_id = true;
  return out;
}

export function publicFeedSeries(series:any) {
  if (!series?.id || series.is_adult === true || series.duplicate_of) return null;
  const out = pick(series, SERIES_FIELDS);
  if (series.description) out.description = String(series.description).slice(0, DESCRIPTION_LIMIT);
  return out;
}

export function publicFeedFranchise(franchise:any) {
  if (!franchise?.id || franchise.is_adult === true) return null;
  const out = pick(franchise, FRANCHISE_FIELDS);
  if (franchise.description) out.description = String(franchise.description).slice(0, DESCRIPTION_LIMIT);
  return out;
}

export function buildHomeFeedPayload(input:any) {
  const sourceVideos = input.videos || [];
  const heroIds = new Set<string>(sourceVideos.slice(0, HERO_BACKDROP_LIMIT).map((row:any) => row?.id).filter(Boolean));
  const videos = sourceVideos.map((row:any) => publicFeedVideo(row, heroIds)).filter(Boolean);
  const series = (input.series || []).map(publicFeedSeries).filter(Boolean);
  const franchises = (input.franchises || []).map(publicFeedFranchise).filter(Boolean);
  const curated = (input.curated || []).filter((row:any) => row?.enabled !== false).map((row:any) => ({ id: row.id, name: row.name, titles: row.titles || [], sort_order: row.sort_order || 0 }));
  return {
    version: 2,
    generated_at: input.generated_at,
    videos,
    series,
    franchises,
    curated,
    rankings: input.rankings || [],
    episode_counts: input.episode_counts || {},
    stats: { videos: videos.length, series: series.length, franchises: franchises.length, strategy: 'server-feed' },
  };
}