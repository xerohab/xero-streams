import { useQuery } from "@tanstack/react-query";
import { homeFeedQuery } from "@/lib/homepageSnapshot";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function HomepageCacheStatus() {
  const { data, isLoading, isError } = useQuery({ ...homeFeedQuery, refetchInterval: 60000 });
  const age = data ? Math.max(0, Math.floor((Date.now() - Date.parse(data.generated_at)) / 60000)) : null;
  return <Card className="mb-4"><CardHeader><CardTitle>Homepage feed</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
    {isLoading ? <p>Checking homepage feed…</p> : data ? <>
      <p className={age > 15 ? "text-amber-500" : "text-green-500"}>{age > 15 ? "Delayed" : "Available"} · Last refreshed {age} minute{age === 1 ? "" : "s"} ago{isError ? " · Refresh failed" : ""}</p>
      <div className="grid gap-2 sm:grid-cols-3"><p>Movies & episodes: {data.stats?.videos ?? data.videos.length}</p><p>Series: {data.stats?.series ?? data.series.length}</p><p>Collections: {data.stats?.franchises ?? data.franchises.length}</p><p>Source: {data.stats?.strategy ?? "server feed"}</p><p>Rankings: {data.rankings?.length ?? 0}</p><p>Curated rows: {data.curated?.length ?? 0}</p></div>
      <p className="text-muted-foreground">The homepage now loads this compact feed instead of the full catalogue. Kids profiles are filtered in the browser.</p>
    </> : <p className="text-amber-500">Homepage feed unavailable. Visitors with a cached copy still see the homepage.</p>}
  </CardContent></Card>;
}