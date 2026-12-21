import {useQuery} from "@tanstack/react-query";
import {homeSnapshotQuery} from "@/lib/homepageSnapshot";
import {Card,CardContent,CardHeader,CardTitle} from "@/components/ui/card";

export default function HomepageCacheStatus(){
 const {data,isLoading,isError}=useQuery({...homeSnapshotQuery,refetchInterval:60000});
 const age=data?Math.max(0,Math.floor((Date.now()-Date.parse(data.generated_at))/60000)):null;
 return <Card className="mb-4"><CardHeader><CardTitle>Homepage cache</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
 {isLoading?<p>Checking media server…</p>:data?<><p className={age>5?"text-amber-500":"text-green-500"}>{age>5?"Delayed":"Available"} · Last refreshed {age} minute{age===1?"":"s"} ago{isError?" · Refresh failed":""}</p>
 <div className="grid gap-2 sm:grid-cols-3"><p>Videos: {data.stats?.videos??data.videos.length}</p><p>Series: {data.stats?.series??data.series.length}</p><p>Franchises: {data.stats?.franchises??data.franchises.length}</p><p>Last refresh requests: {data.stats?.last_refresh_requests??"Unknown"}</p><p>Refresh: {data.stats?.strategy??"Unknown"}</p><p>Rankings updated: {data.rankings_at?new Date(data.rankings_at).toLocaleString():"Pending"}</p></div>
 <p className="text-muted-foreground">These are cache export requests, not total Base44 API usage. Kids profiles retain their protected catalogue.</p></>:<p className="text-amber-500">Cache unavailable. Homepage can use the existing protected catalogue fallback.</p>}
 </CardContent></Card>;
}
