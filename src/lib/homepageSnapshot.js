export const HOME_SNAPSHOT_URL="https://vids2.hab-lounge.com/xero-home-cache/v1.json";
export async function fetchHomeSnapshot() {
 const response=await fetch(HOME_SNAPSHOT_URL,{credentials:"omit",signal:AbortSignal.timeout(10000),cache:"no-cache"});
 if(!response.ok)throw Error("Homepage snapshot unavailable");
 const data=await response.json();
 if(data.version!==1||!Number.isFinite(Date.parse(data.generated_at))||Date.now()-Date.parse(data.generated_at)>3600000||!["videos","series","franchises","curated","rankings"].every(k=>Array.isArray(data[k])))throw Error("Invalid or expired homepage snapshot");
 return data;
}
export const homeSnapshotQuery={queryKey:["home-public-snapshot"],queryFn:fetchHomeSnapshot,staleTime:120000,refetchInterval:120000,retry:false};
