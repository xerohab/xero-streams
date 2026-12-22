import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { secrets } from 'base44:runtime';
import { buildHomeFeedPayload } from '../../shared/homeFeedPayload.ts';
import { catalogueRankings } from '../../shared/homepageSnapshot.ts';

const FEED_TTL_MS = 9 * 60 * 1000;
const MOVIE_PAGE = 1000;
const MOVIE_PAGES = 6;
let cachedFeed:any = null;

function trustedRefresh(req:Request) {
  const presented = req.headers.get('x-scanner-token');
  if (!presented) return false;
  return ['XERO_SCANNER_TOKEN', 'XERO_LINUX_SCANNER_TOKEN'].some((name) => {
    try {
      const token = secrets.get(name);
      return !!token && token === presented;
    } catch {
      return false;
    }
  });
}

async function safe(work:()=>Promise<any>, fallback:any) {
  try {
    return await work();
  } catch {
    return fallback;
  }
}

function asRows(page:any) {
  if (Array.isArray(page)) return page;
  if (Array.isArray(page?.items)) return page.items;
  throw Error('Invalid catalogue page');
}

export default async function(req:Request):Promise<Response>{
  try{
    const body = await req.json().catch(() => ({}));
    const fresh = cachedFeed && Date.now() - Date.parse(cachedFeed.generated_at) < FEED_TTL_MS;
    if (fresh && !(body?.refresh === true && trustedRefresh(req))) return Response.json(cachedFeed);

    const db = createClientFromRequest(req).asServiceRole.entities;

    const moviePages = await Promise.all(
      Array.from({ length: MOVIE_PAGES }, (_, index) => db.Video.filter({ content_type: 'movie' }, '-created_date', MOVIE_PAGE, index * MOVIE_PAGE))
    );
    const seen = new Set<string>();
    const movies:any[] = [];
    for (const page of moviePages) {
      for (const row of asRows(page)) {
        if (!row?.id || seen.has(row.id)) continue;
        seen.add(row.id);
        movies.push(row);
      }
    }

    const cutoff = new Date(Date.now() - 7 * 86400000).toISOString();
    const [series, franchises, curated, recent, coming, counts] = await Promise.all([
      db.Series.list('-created_date', 1000),
      db.Franchise.list('-created_date', 1000),
      db.CuratedCollection.filter({ enabled: true }, 'sort_order', 50),
      db.Video.filter({ content_updated_at: { $gte: cutoff } }, '-content_updated_at', 400),
      db.Video.filter({ coming_soon: true }, '-created_date', 200),
      safe(() => db.Video.aggregate({ query: { series_id: { $exists: true } }, groupBy: 'series_id' }), null),
    ]);
    const rankings = await safe(() => catalogueRankings(db), []);

    const episodes = [...new Map([...asRows(recent), ...asRows(coming)].map((row) => [row.id, row])).values()];
    const episodeCounts:Record<string, number> = {};
    for (const row of counts?.rows || []) if (row?.series_id) episodeCounts[row.series_id] = row.count;

    const payload = buildHomeFeedPayload({
      videos: [...movies, ...episodes],
      series: asRows(series),
      franchises: asRows(franchises),
      curated: asRows(curated),
      rankings,
      episode_counts: episodeCounts,
      generated_at: new Date().toISOString(),
    });
    cachedFeed = payload;
    return Response.json(payload);
  }catch(error:any){
    if (cachedFeed) return Response.json(cachedFeed);
    return Response.json({ error: 'Home feed unavailable' }, { status: 503 });
  }
}