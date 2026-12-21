import { loadProfileWatchlists } from "@/lib/profileWatchlists";
import BrowserNotifications from "@/components/dashboard/BrowserNotifications";
import DevicesSection from "@/components/dashboard/DevicesSection";
import FriendsSection from "@/components/dashboard/FriendsSection";
import WrappedSection from "@/components/dashboard/WrappedSection";
import { getAll, getWatched } from "@/hooks/useContinueWatching";
import { useProfile } from "@/lib/ProfileContext";
import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Loader2, Play, Heart, Download as DownloadIcon, Book, Clock, Star, MessageSquare, Crown, Settings } from "lucide-react";
import Navbar from "@/components/browse/Navbar";
import Footer from "@/components/browse/Footer";
import DashboardHeader from "@/components/dashboard/DashboardHeader";
import DashboardNav from "@/components/dashboard/DashboardNav";
import ContinueSection from "@/components/dashboard/ContinueSection";
import MyListSection from "@/components/dashboard/MyListSection";
import DownloadsSection from "@/components/dashboard/DownloadsSection";
import MyBooksSection from "@/components/dashboard/MyBooksSection";
import HistorySection from "@/components/dashboard/HistorySection";
import MyReviewsSection from "@/components/dashboard/MyReviewsSection";
import RequestsSection from "@/components/dashboard/RequestsSection";
import SubscriptionSection from "@/components/dashboard/SubscriptionSection";
import SettingsSection from "@/components/dashboard/SettingsSection";
import loadMediaRecords from "@/components/browse/loadMediaRecords";

const TABS = [
  { id: "continue", label: "Continue Watching", icon: Play },
  { id: "list", label: "My List", icon: Heart },
  { id: "downloads", label: "Downloads", icon: DownloadIcon },
  { id: "books", label: "My Books", icon: Book },
  { id: "history", label: "History", icon: Clock },
  { id: "reviews", label: "Reviews", icon: Star },
  { id: "requests", label: "Requests", icon: MessageSquare },
  { id: "subscription", label: "Subscription", icon: Crown },
  { id: "notifications", label: "Notifications", icon: MessageSquare },
  { id: "following", label: "Following & Reminders", icon: Star },
  { id: "friends", label: "Friends", icon: MessageSquare },
  { id: "wrapped", label: "XeroStreams Wrapped", icon: Star },
  { id: "stats", label: "Viewing Statistics", icon: Star },
  { id: "settings", label: "Settings", icon: Settings },
];

// Older links used #billing-section
const HASH_TO_TAB = { "billing-section": "subscription" };
const tabFromHash = (hash) => {
  const key = hash.replace("#", "");
  const id = HASH_TO_TAB[key] || key;
  return TABS.some((t) => t.id === id) ? id : "continue";
};

function useContinueWatching() {
  const [data, setData] = useState({ inProgress: [], completed: [] });
  useEffect(() => {
    const read = () => {
      try {
        const inProgress = (getAll())
          .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
        const completed = (getWatched());
        return { inProgress, completed: completed.map((id) => ({ id })) };
      } catch {
        return { inProgress: [], completed: [] };
      }
    };
    setData(read());
    const handler = () => setData(read());
    window.addEventListener("storage", handler);
    window.addEventListener("focus", handler);
    window.addEventListener("xero-profile-changed", handler);
    window.addEventListener("xero-progress-updated", handler);
    return () => {
      window.removeEventListener("storage", handler);
      window.removeEventListener("focus", handler);
      window.removeEventListener("xero-profile-changed", handler);
      window.removeEventListener("xero-progress-updated", handler);
    };
  }, []);
  return data;
}

export default function Dashboard() {
  // "My Profile" is the user-facing name; the route stays /dashboard
  const {activeProfile,loading:profileLoading}=useProfile();
  const location = useLocation();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [subscribingTo, setSubscribingTo] = useState(null);

  // The active section lives in the URL hash so deep links like /dashboard#downloads work
  const activeTab = tabFromHash(location.hash);
  const changeTab = (id) => navigate({ hash: `#${id}` }, { replace: true });

  useEffect(() => {
    document.title = "My Profile | Xero Streams";
    return () => { document.title = "Xero Streams"; };
  }, []);

  const { inProgress: continueWatching, completed: watchedHistory } = useContinueWatching();

  const fetchUser = () =>
    base44.auth.me().then((u) => {
      setUser(u);
      setLoadingUser(false);
      if (!u) base44.auth.redirectToLogin("/dashboard");
    }).catch(() => {
      setLoadingUser(false);
      base44.auth.redirectToLogin("/dashboard");
    });

  useEffect(() => { fetchUser(); }, []);

  // Refresh user data (favourites etc.) when the tab regains focus
  useEffect(() => {
    const onFocus = () => { if (user) fetchUser(); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [user]);

  const { data: plans = [] } = useQuery({
    queryKey: ["subscription_plans"],
    queryFn: () => base44.entities.SubscriptionPlan.list()
  });

  const { data: subscriptions = [], refetch: refetchSubscriptions } = useQuery({
    queryKey: ["user_subscriptions", user?.id],
    queryFn: () => base44.entities.UserSubscription.filter({ user_id: user.id }),
    enabled: !!user
  });

  const { data: videos = [] } = useQuery({
    queryKey: ["cinema_catalog", "videos"],
    queryFn: async () => (await loadMediaRecords(base44.entities.Video)).filter(v=>!v.duplicate_of),
    enabled: !!user,
  });

  const { data: bookPurchases = [] } = useQuery({
    queryKey: ["book_purchases", user?.id],
    queryFn: () => base44.entities.BookPurchase.filter({ user_id: user.id }),
    enabled: !!user
  });

  const { data: videoPurchases = [] } = useQuery({
    queryKey: ["video_purchases", user?.id],
    queryFn: () => base44.entities.VideoPurchase.filter({ user_id: user.id }),
    enabled: !!user
  });

  const { data: downloadLogs = [] } = useQuery({
    queryKey: ["download_logs", user?.id],
    queryFn: () => base44.entities.DownloadLog.filter({ user_id: user.id }, "-created_date"),
    enabled: !!user
  });

  const { data: books = [] } = useQuery({
    queryKey: ["dashboard_books"],
    queryFn: () => base44.entities.Book.list()
  });

  const { data: authors = [] } = useQuery({
    queryKey: ["book_authors"],
    queryFn: () => base44.entities.BookAuthor.list()
  });

  const { data: allSeries = [] } = useQuery({
    queryKey: ["cinema_catalog", "series"],
    queryFn: async () => (await loadMediaRecords(base44.entities.Series, "-created_date", 1000)).filter(s=>!s.duplicate_of)
  });

  const { data: allFranchises = [] } = useQuery({
    queryKey: ["cinema_catalog", "franchises"],
    queryFn: () => loadMediaRecords(base44.entities.Franchise, "-created_date", 1000)
  });

  const { data: myRequests = [], refetch: refetchRequests } = useQuery({
    queryKey: ["my_requests", user?.id],
    queryFn: () => base44.entities.ContentRequest.filter({ user_id: user.id }),
    enabled: !!user
  });

  const { data: watchlists = [], refetch: refetchWatchlists } = useQuery({
    queryKey: ["watchlists", user?.id, activeProfile?.id],
    queryFn: () => loadProfileWatchlists(base44.entities.Watchlist, user.id, activeProfile),
    enabled: !!user && !!activeProfile && !profileLoading
  });

  const { data: watchlistItems = [] } = useQuery({
    queryKey: ["watchlistItems", user?.id, activeProfile?.id, watchlists.map(w=>w.id).join(",")],
    queryFn: async () => (await Promise.all(watchlists.map(w=>base44.entities.WatchlistItem.filter({watchlist_id:w.id})))).flat(),
    enabled: !!user && !!activeProfile && watchlists.length>0
  });

  const inbox=useQuery({queryKey:["streaming-inbox",user?.id],enabled:!!user,queryFn:()=>base44.entities.StreamingNotification.filter({user_id:user.id},"-created_date",100)});
  const follows = useQuery({queryKey:["series-follows",user?.id],enabled:!!user,queryFn:()=>base44.entities.SeriesFollow.filter({user_id:user.id})});
  const reminders = useQuery({queryKey:["release-reminders",user?.id],enabled:!!user,queryFn:()=>base44.entities.ReleaseReminder.filter({user_id:user.id})});
  const [preferenceError,setPreferenceError]=useState("");
  const changePreference=async(action)=>{setPreferenceError("");try{await action();await Promise.all([follows.refetch(),reminders.refetch()]);}catch{setPreferenceError("Unable to update preference. Please try again.");}};
  const handleSubscribe = async (plan) => {
    if (!user) return;
    setSubscribingTo(plan.id);
    try {
      const res = await base44.functions.invoke("premiumCheckout", { action: "create", plan_id: plan.id });
      if (res.data?.approvalUrl) {
        localStorage.setItem("pending_plan_purchase", JSON.stringify({ plan_id: plan.id }));
        window.location.href = res.data.approvalUrl;
      } else {
        throw new Error(res.data?.error || "Failed to start checkout");
      }
    } catch (err) {
      console.error(err);
      setSubscribingTo(null);
    }
  };

  const handleCancelSub = async (subId) => {
    if (confirm("Are you sure you want to cancel your subscription?")) {
      try {
        const result = await base44.functions.invoke("cancelSubscription", { subscription_id: subId });
        if (!result.data?.ok) throw new Error("Cancellation failed");
        await refetchSubscriptions();
      } catch {
        window.alert("Subscription could not be cancelled. Please try again.");
      }
    }
  };

  const deleteWatchlist = async (id) => {
    if (confirm("Are you sure you want to delete this watchlist?")) {
      await base44.entities.Watchlist.delete(id);
      refetchWatchlists();
    }
  };

  const handleToggleDigest = async (optOut) => {
    await base44.auth.updateMe({ weekly_digest_opt_out: optOut });
    fetchUser();
  };

  const handleToggleRow = async (rowId, checked) => {
    const currentRows = user.homepage_rows || ["hero", "continue_watching", "latest", "tv", "movies"];
    const newRows = checked ? [...currentRows, rowId] : currentRows.filter(r => r !== rowId);
    await base44.auth.updateMe({ homepage_rows: newRows });
    fetchUser();
  };

  if (loadingUser) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return null;

  const activeSub = subscriptions.find(s => {
    if (s.status === 'active') return true;
    const plan = plans.find(p => p.id === s.plan_id);
    return plan?.interval === 'lifetime';
  });
  const activePlan = activeSub ? plans.find(p => p.id === activeSub.plan_id) : null;
  const hasAccess = !!activeSub || user?.role === 'admin';

  const profileValues = field => activeProfile ? (activeProfile[field] ?? (activeProfile.is_default ? user?.[field] : []) ?? []) : [];
  const favouriteVideos = videos.filter((v) => profileValues("favourites").includes(v.id));
  const favouriteSeries = allSeries.filter((s) => profileValues("favourite_series").includes(s.id));
  const favouriteFranchises = allFranchises.filter((f) => profileValues("favourite_franchises").includes(f.id));
  const cwVideos = continueWatching
    .map(({ id, progress, currentTime }) => ({ video: videos.find((v) => v.id === id), percent: (progress || 0) / 100, currentTime }))
    .filter((x) => x.video);
  const completedVideos = watchedHistory
    .map(({ id }) => videos.find((v) => v.id === id))
    .filter(Boolean);

  const stats = [
    { label: "Favourites", value: favouriteVideos.length + favouriteSeries.length + favouriteFranchises.length },
    { label: "In Progress", value: cwVideos.length },
    { label: "Watched", value: completedVideos.length },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <div className="xero-container flex-1 space-y-6 pb-16 pt-24">
        <DashboardHeader user={user} activeSub={activeSub} activePlan={activePlan} stats={stats} />
        <div className="grid items-start gap-6 lg:grid-cols-[200px_minmax(0,1fr)]">
          <DashboardNav tabs={TABS} active={activeTab} onChange={changeTab} />
          <main className="min-w-0 rounded-lg border border-border/60 bg-card/40 p-4 md:p-5">
        {activeTab === "continue" && <ContinueSection items={cwVideos} isPremium={hasAccess} />}
        {activeTab === "list" && (
          <MyListSection
            favouriteVideos={favouriteVideos}
            favouriteSeries={favouriteSeries}
            favouriteFranchises={favouriteFranchises}
            watchlists={watchlists}
            watchlistItems={watchlistItems}
            videos={videos}
            allSeries={allSeries}
            isPremium={hasAccess}
            onDeleteWatchlist={deleteWatchlist}
          />
        )}
        {activeTab === "downloads" && <DownloadsSection downloadLogs={downloadLogs} videoPurchases={videoPurchases} videos={videos} />}
        {activeTab === "books" && <MyBooksSection bookPurchases={bookPurchases} books={books} authors={authors} />}
        {activeTab === "history" && <HistorySection completedVideos={completedVideos} isPremium={hasAccess} />}
        {activeTab === "reviews" && <MyReviewsSection userId={user.id} videos={videos} allSeries={allSeries} allFranchises={allFranchises} />}
        {activeTab === "requests" && (
          <RequestsSection
            userId={user.id}
            hasAccess={hasAccess}
            requests={myRequests}
            onChanged={refetchRequests}
            onViewPlans={() => changeTab("subscription")}
          />
        )}
        {activeTab === "subscription" && (
          <SubscriptionSection
            activeSub={activeSub}
            activePlan={activePlan}
            plans={plans}
            subscribingTo={subscribingTo}
            onSubscribe={handleSubscribe}
            onCancel={handleCancelSub}
          />
        )}
        {activeTab==="notifications" && <section><h2 className="font-bold text-lg mb-4">Notifications</h2>{inbox.isError?<p>Unable to load notifications.</p>:!inbox.data?.length?<p>No notifications yet.</p>:inbox.data.map(n=><div key={n.id} className="border-b border-border py-3"><Link to={n.link?.startsWith("/watch?id=")?n.link:"/dashboard"} className="font-semibold">{n.title}</Link><p className="text-sm text-muted-foreground">{n.message}</p>{!n.read&&<button className="text-primary text-xs" onClick={async()=>{try{await base44.functions.invoke("streamingAlerts",{action:"read",id:n.id});await inbox.refetch();}catch{setPreferenceError("Unable to mark read");}}}>Mark as read</button>}</div>)}{preferenceError&&<p role="alert">{preferenceError}</p>}</section>}
        {activeTab==="following" && <section className="space-y-5">
          <h2 className="text-lg font-bold">Followed Series</h2>
          {follows.isError?<p>Unable to load followed series.</p>:follows.isLoading?<p>Loading…</p>:!follows.data?.length?<p className="text-muted-foreground">Follow shows from their series pages.</p>:follows.data.map(row=><div key={row.id} className="flex flex-wrap items-center gap-3 border-b border-border py-2 text-sm"><Link className="flex-1 font-semibold" to={"/series?id="+row.series_id}>{allSeries.find(s=>s.id===row.series_id)?.title||"Series"}</Link><label className="flex items-center gap-2"><input type="checkbox" checked={row.email_enabled!==false} onChange={e=>{const checked=e.target.checked;changePreference(()=>base44.entities.SeriesFollow.update(row.id,{email_enabled:checked}));}}/> Email alerts</label><button className="text-primary" onClick={()=>changePreference(()=>base44.entities.SeriesFollow.delete(row.id))}>Unfollow</button></div>)}
          <h2 className="text-lg font-bold">Release Reminders</h2>
          {reminders.isError?<p>Unable to load reminders.</p>:reminders.isLoading?<p>Loading…</p>:!reminders.data?.length?<p className="text-muted-foreground">No reminders saved.</p>:reminders.data.map(row=><div key={row.id} className="flex justify-between gap-3 border-b border-border py-2 text-sm"><span>{videos.find(v=>v.id===row.video_id)?.title||"Upcoming release"}</span><button className="text-primary" onClick={()=>changePreference(()=>base44.entities.ReleaseReminder.delete(row.id))}>Remove</button></div>)}
          {preferenceError&&<p role="alert" className="text-red-400">{preferenceError}</p>}
        </section>}
        {activeTab === "friends" && <FriendsSection userId={user.id}/>}
        {activeTab === "wrapped" && <WrappedSection userId={user.id}/>}
        {activeTab === "stats" && <section className="space-y-4"><h2 className="text-xl font-bold">Viewing Statistics</h2><p className="text-muted-foreground text-sm">Current profile history on this device.</p><div className="grid grid-cols-2 gap-3">{[["Movies completed",completedVideos.filter(v=>!v.series_id&&v.content_type==="movie").length],["Episodes completed",completedVideos.filter(v=>v.series_id).length],["Series completed",allSeries.filter(s=>{const ep=videos.filter(v=>v.series_id===s.id&&!v.coming_soon);return ep.length&&ep.every(v=>completedVideos.some(c=>c.id===v.id));}).length],["Titles in progress",cwVideos.length]].map(([label,value])=><div key={label} className="border rounded p-4"><strong className="text-2xl text-primary">{value}</strong><p>{label}</p></div>)}</div><h3 className="font-bold">Achievements</h3>{[[1,"First Screening"],[10,"Film Fan"],[50,"Binge Master"],[100,"Cinema Legend"]].map(([n,label])=><p key={n} className={completedVideos.length>=n?"text-primary":"text-muted-foreground"}>{label} — {Math.min(n,completedVideos.length)}/{n} completed titles</p>)}</section>}
        {activeTab === "settings" && <div className="space-y-8"><SettingsSection user={user} onToggleRow={handleToggleRow} onToggleDigest={handleToggleDigest} /><DevicesSection /><BrowserNotifications userId={user.id}/></div>}
          </main>
        </div>
      </div>
      <Footer />
    </div>
  );
}