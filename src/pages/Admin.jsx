import HomepageCacheStatus from "@/components/admin/HomepageCacheStatus";
import CommunityModeration from "@/components/admin/CommunityModeration";
import ScheduledPublishing from "@/components/admin/ScheduledPublishing";
import LicensedEmbeds from "@/components/admin/LicensedEmbeds";
import LiveChannelManager from "@/components/admin/LiveChannelManager";
import NontongoTest from "@/components/admin/NontongoTest";
import CatalogDiscovery from "@/components/admin/CatalogDiscovery";
import AuthorizedImporter from "@/components/admin/AuthorizedImporter";
import ConversionDashboard from "@/components/admin/ConversionDashboard";
import BulkCatalogLabels from "@/components/admin/BulkCatalogLabels";
import ProtectedSources from "@/components/admin/ProtectedSources";
import CatalogAnalytics from "@/components/admin/CatalogAnalytics";
import CatalogHealth from "@/components/admin/CatalogHealth";
import CuratedCollections from "@/components/admin/CuratedCollections";
import PlaybackReports from "@/components/admin/PlaybackReports";
import MediaIntelligence from "@/components/admin/MediaIntelligence";
import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Film, Video, Loader2, ImageIcon, Users, ShieldCheck, ShieldAlert, Heart, Pencil } from "lucide-react";
import ManageSection from "@/components/admin/ManageSection";
import ImageScraper from "@/components/admin/ImageScraper";
import VideoUploadForm from "@/components/admin/VideoUploadForm";
import SeriesForm from "@/components/admin/SeriesForm";
import BulkEpisodeUpload from "@/components/admin/BulkEpisodeUpload";
import WebScraper from "@/components/admin/WebScraper";
import EditVideoModal from "@/components/admin/EditVideoModal";
import EditSeriesModal from "@/components/admin/EditSeriesModal";
import EditFranchiseModal from "@/components/admin/EditFranchiseModal";
import FranchiseForm from "@/components/admin/FranchiseForm";
import FranchiseMassEditor from "@/components/admin/FranchiseMassEditor";
import SortOrderManager from "@/components/admin/SortOrderManager";
import EditUserModal from "@/components/admin/EditUserModal";
import DonationSettings from "@/components/admin/DonationSettings";
import MassLinkUpdater from "@/components/admin/MassLinkUpdater";
import BillingPlansManager from "@/components/admin/BillingPlansManager";
import BooksManager from "@/components/admin/BooksManager";
import StoreManager from "@/components/admin/StoreManager";
import RequestsManager from "@/components/admin/RequestsManager";
import EmailManager from "@/components/admin/EmailManager";
import DownloadsManager from "@/components/admin/DownloadsManager";
import PerkSphereAdminSection from "@/components/admin/PerkSphereAdminSection";
import { Toaster } from "react-hot-toast";


const ADMIN_SECTIONS = [
  {
    "label": "Content library",
    "items": [
      {
        "id": "manage",
        "label": "Manage"
      },
      {
        "id": "upload",
        "label": "Add Movie"
      },
      {
        "id": "bulkmovies",
        "label": "Bulk Add Movies"
      },
      {
        "id": "episodes",
        "label": "Add Episodes"
      },
      {
        "id": "series",
        "label": "Add Series"
      },
      {
        "id": "franchise",
        "label": "Add Franchise"
      },
      {
        "id": "scheduled-publishing", "label": "Scheduled Publishing" },
      { "id": "bulk-labels",
        "label": "Bulk Labels"
      },
      {
        "id": "franchiseedit",
        "label": "Franchise Editor"
      },
      {
        "id": "sortorder",
        "label": "Sort Order"
      },
      {
        "id": "curated",
        "label": "Curated Collections"
      },
      {
        "id": "books",
        "label": "Books"
      }
    ]
  },
  {
    "label": "Media tools",
    "items": [
      {
        "id": "scrape",
        "label": "Scrape URL"
      },
      {
        "id": "imagescrape",
        "label": "Image Scraper"
      },
      {
        "id": "masslinks",
        "label": "Mass Links"
      },
      {
        "id": "licensed-embeds", "label": "External Playback" },
      { "id": "live-channels", "label": "Live TV Channels" },
      { "id": "nontongo-test", "label": "Server 4 Test" },
      { "id": "catalogue-discovery", "label": "Catalogue Discovery" },
      { "id": "authorized-importer", "label": "Media Importer" },
      { "id": "conversion-status",
        "label": "Media Processing"
      },
      {
        "id": "protected-sources",
        "label": "Protected Sources"
      }
    ]
  },
  {
    "label": "Reports & analytics",
    "items": [
      {
        "id": "catalog-analytics",
        "label": "Viewing Analytics"
      },
      {
        "id": "catalog-health",
        "label": "Catalog Health"
      },
      {
        "id": "playback-reports",
        "label": "Playback Reports"
      },
      {
        "id": "media-intelligence",
        "label": "Media Intelligence"
      }
    ]
  },
  {
    "label": "Users & support",
    "items": [
      {
        "id": "community-moderation", "label": "Community Moderation" },
      { "id": "users",
        "label": "Users"
      },
      {
        "id": "requests",
        "label": "Requests"
      },
      {
        "id": "emails",
        "label": "Emails"
      }
    ]
  },
  {
    "label": "Commerce & integrations",
    "items": [
      {
        "id": "donations",
        "label": "Donations"
      },
      {
        "id": "billing",
        "label": "Billing"
      },
      {
        "id": "store",
        "label": "Store & Downloads"
      },
      {
        "id": "downloads",
        "label": "Downloads"
      },
      {
        "id": "perksphere",
        "label": "Perk Sphere"
      }
    ]
  }
];

export default function Admin() {
  const [adminTab, setAdminTab] = useState("manage");
  const activeSection = ADMIN_SECTIONS.find(section => section.items.some(item => item.id === adminTab));
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(null); // null = loading
  const [editingVideo, setEditingVideo] = useState(null);
  const [editingSeries, setEditingSeries] = useState(null);
  const [editingFranchise, setEditingFranchise] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [fetchingPosterFor, setFetchingPosterFor] = useState(null);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const queryClient = useQueryClient();

  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
    base44.functions.invoke("checkAdminStatus", {}).then(r => setIsAdmin(r.data?.isAdmin === true)).catch(() => setIsAdmin(false));
  }, []);

  const { data: seriesList = [] } = useQuery({
    queryKey: ["series"],
    queryFn: async () => {
      const page = await base44.entities.Series.filter({}, { sort: "-title", limit: 500 });
      return page.items;
    },
  });

  const { data: videos = [] } = useQuery({
    queryKey: ["videos"],
    queryFn: async () => {
      const page = await base44.entities.Video.filter({}, { sort: "-created_date", limit: 500 });
      return page.items;
    },
  });

  const { data: videoCount = 0 } = useQuery({
    queryKey: ["videoCount"],
    queryFn: () => base44.entities.Video.count({}),
  });

  const { data: seriesCount = 0 } = useQuery({
    queryKey: ["seriesCount"],
    queryFn: () => base44.entities.Series.count({}),
  });

  const { data: franchises = [] } = useQuery({
    queryKey: ["franchises"],
    queryFn: () => base44.entities.Franchise.list(),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["videoCategories"],
    queryFn: () => base44.entities.VideoCategory.list(),
  });

  const { data: allUsers = [], isLoading: loadingUsers, refetch: refetchUsers } = useQuery({
    queryKey: ["allUsers"],
    queryFn: async () => {
      const res = await base44.functions.invoke("getAllUsers", {});
      return res.data?.users || [];
    },
    enabled: isAdmin === true,
  });

  const { data: allSubscriptions = [] } = useQuery({
    queryKey: ["allSubscriptions"],
    queryFn: () => base44.entities.UserSubscription.list("-created_date", 5000),
    enabled: isAdmin === true,
  });

  const { data: allPlans = [] } = useQuery({
    queryKey: ["allPlans"],
    queryFn: () => base44.entities.SubscriptionPlan.list(),
    enabled: isAdmin === true,
  });

  const setUserAgeVerified = async (userId, verified) => {
    await base44.functions.invoke("updateUser", { userId, data: { age_verified: verified } });
    refetchUsers();
  };

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["series"] });
    queryClient.invalidateQueries({ queryKey: ["franchises"] });
    queryClient.invalidateQueries({ queryKey: ["videoCount"] });
    queryClient.invalidateQueries({ queryKey: ["seriesCount"] });
    setRefreshSignal(s => s + 1);
  };

  const deleteVideo = async (id) => {
    await base44.entities.Video.delete(id);
    queryClient.invalidateQueries({ queryKey: ["videoCount"] });
  };

  const deleteSeries = async (id) => {
    await base44.entities.Series.delete(id);
    queryClient.invalidateQueries({ queryKey: ["seriesCount"] });
    queryClient.invalidateQueries({ queryKey: ["series"] });
  };

  const deleteFranchise = async (id) => {
    await base44.entities.Franchise.delete(id);
    refresh();
  };

  const fetchPoster = async (v) => {
    setFetchingPosterFor(v.id);
    const series = seriesList.find((s) => s.id === v.series_id);
    const titleToSearch = series ? series.title : v.title;
    const type = v.content_type === "movie" ? "movie" : "tv";
    await base44.functions.invoke("fetchPoster", { title: titleToSearch, type, videoId: v.id });
    refresh();
    setFetchingPosterFor(null);
  };

  if (isAdmin === null) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-border border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (isAdmin === false) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center text-center p-6">
        <div>
          <h2 className="text-2xl font-bold text-foreground mb-2">Access Denied</h2>
          <p className="text-muted-foreground mb-4">Admin access is required.</p>
          <Link to="/"><Button>Go Home</Button></Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Toaster position="top-center" toastOptions={{ style: { background: "#1a1a1a", color: "#fff", border: "1px solid #333" } }} />

      <div className="max-w-5xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <Link to="/">
              <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-foreground">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl md:text-3xl font-black text-foreground">Admin Panel</h1>
              <p className="text-sm text-muted-foreground">Manage your video library</p>
            </div>
          </div>
          <div className="flex gap-3 flex-wrap">
            <Badge variant="secondary" className="gap-1.5">
              <Film className="w-3 h-3" />{seriesCount} Series
            </Badge>
            <Badge variant="secondary" className="gap-1.5">
              <Video className="w-3 h-3" />{videoCount} Videos
            </Badge>
            {/* Adult Admin link hidden */}
          </div>
        </div>

        <Tabs value={adminTab} onValueChange={setAdminTab} className="space-y-6">
          <nav aria-label="Admin sections" className="rounded-xl border border-border bg-card p-4 space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {ADMIN_SECTIONS.map(section => <button type="button" key={section.label} aria-pressed={activeSection === section} onClick={() => setAdminTab(section.items[0].id)} className={`rounded-lg border px-3 py-3 text-sm font-semibold text-left transition ${activeSection === section ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-secondary hover:text-foreground"}`}>{section.label}</button>)}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label htmlFor="admin-tool" className="text-sm font-medium text-muted-foreground">{activeSection.label}</label>
              <select id="admin-tool" value={adminTab} onChange={event => setAdminTab(event.target.value)} className="w-full sm:max-w-sm rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground">
                {activeSection.items.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </div>
          </nav>

          <TabsContent value="community-moderation"><CommunityModeration /></TabsContent>
          <TabsContent value="scheduled-publishing"><ScheduledPublishing /></TabsContent>
          <TabsContent value="licensed-embeds"><LicensedEmbeds seriesList={seriesList}/></TabsContent>
          <TabsContent value="live-channels"><LiveChannelManager /></TabsContent>
          <TabsContent value="nontongo-test"><NontongoTest /></TabsContent>
          <TabsContent value="catalogue-discovery"><CatalogDiscovery /></TabsContent>
          <TabsContent value="authorized-importer"><AuthorizedImporter seriesList={seriesList}/></TabsContent>
          <TabsContent value="conversion-status"><ConversionDashboard /></TabsContent>
          <TabsContent value="bulk-labels"><BulkCatalogLabels /></TabsContent>
          <TabsContent value="curated"><CuratedCollections /></TabsContent>
          <TabsContent value="catalog-analytics"><HomepageCacheStatus /><CatalogAnalytics /></TabsContent>
          <TabsContent value="catalog-health"><CatalogHealth /></TabsContent>
          <TabsContent value="playback-reports"><PlaybackReports /></TabsContent>
          <TabsContent value="media-intelligence"><MediaIntelligence /></TabsContent>
          <TabsContent value="upload">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground">Upload Movie / Standalone Video</CardTitle>
              </CardHeader>
              <CardContent>
                <VideoUploadForm seriesList={seriesList} franchises={franchises} onSuccess={refresh} />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="episodes">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground">Add Episodes to a Series</CardTitle>
              </CardHeader>
              <CardContent>
                <BulkEpisodeUpload seriesList={seriesList} onSuccess={refresh} />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="bulkmovies">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground">Bulk Add Movies</CardTitle>
              </CardHeader>
              <CardContent>
                <BulkEpisodeUpload seriesList={seriesList} isMovieMode={true} onSuccess={refresh} />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="scrape">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground">Scrape Video Links from URL</CardTitle>
              </CardHeader>
              <CardContent>
                <WebScraper seriesList={seriesList} franchises={franchises} onSuccess={refresh} />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="series">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground">Create New Series</CardTitle>
              </CardHeader>
              <CardContent>
                <SeriesForm franchises={franchises} onSuccess={refresh} />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="franchise">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground">Create New Franchise / Collection</CardTitle>
              </CardHeader>
              <CardContent>
                <FranchiseForm onSuccess={refresh} />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="franchiseedit">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground">Bulk Assign to Franchise</CardTitle>
              </CardHeader>
              <CardContent>
                <FranchiseMassEditor
                  franchises={franchises}
                  videos={videos}
                  seriesList={seriesList}
                  onSuccess={refresh}
                />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="sortorder">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground">Reorder Movies / Episodes</CardTitle>
              </CardHeader>
              <CardContent>
                <SortOrderManager
                  franchises={franchises}
                  videos={videos}
                  seriesList={seriesList}
                  onSuccess={refresh}
                />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="imagescrape">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground flex items-center gap-2">
                  <ImageIcon className="w-5 h-5" /> Image Scraper
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ImageScraper
                  seriesList={seriesList}
                  videos={videos}
                  franchises={franchises}
                  onSuccess={refresh}
                />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="protected-sources"><ProtectedSources /></TabsContent>
          <TabsContent value="masslinks">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground">Mass Link Updater</CardTitle>
              </CardHeader>
              <CardContent>
                <MassLinkUpdater
                  videos={videos}
                  seriesList={seriesList}
                  franchises={franchises}
                  onSuccess={refresh}
                />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="manage">
            <ManageSection
            seriesList={seriesList}
            franchises={franchises}
            categories={categories}
            fetchingPosterFor={fetchingPosterFor}
            refreshSignal={refreshSignal}
            onEditVideo={setEditingVideo}
            onDeleteVideo={deleteVideo}
            onEditSeries={setEditingSeries}
            onDeleteSeries={deleteSeries}
            onEditFranchise={setEditingFranchise}
            onDeleteFranchise={deleteFranchise}
            onFetchPoster={fetchPoster}
            />
          </TabsContent>
          <TabsContent value="users">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground flex items-center gap-2">
                  <Users className="w-5 h-5" /> User Management & Age Verification
                </CardTitle>
              </CardHeader>
              <CardContent>
                {loadingUsers ? (
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                ) : allUsers.length === 0 ? (
                  <p className="text-muted-foreground text-sm">No users yet.</p>
                ) : (
                  <div className="space-y-3">
                    {allUsers.map((u) => (
                      <div key={u.id} className="flex items-center justify-between bg-secondary rounded-lg p-3 gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-foreground text-sm truncate">{u.full_name || "—"}</p>
                            <Badge variant="outline" className="text-xs capitalize">{u.role}</Badge>
                            {u.age_verified && (
                              <Badge className="text-xs bg-green-500/20 text-green-400 border-green-500/30">18+ Verified</Badge>
                            )}
                            {u.age_verification_requested && !u.age_verified && (
                              <Badge className="text-xs bg-yellow-500/20 text-yellow-400 border-yellow-500/30">Verification Pending</Badge>
                            )}
                            {allSubscriptions.filter(s => s.user_id === u.id).length > 0 && (() => {
                              const uSub = allSubscriptions.filter(s => s.user_id === u.id)[0];
                              const p = allPlans.find(pl => pl.id === uSub.plan_id);
                              return (
                                <Badge className="text-xs bg-purple-500/20 text-purple-400 border-purple-500/30">
                                  Plan: {p?.name || "Unknown"} {uSub.status !== "active" ? "(Inactive)" : ""}
                                </Badge>
                              );
                            })()}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">{u.email}</p>
                          {u.date_of_birth && (
                            <p className="text-xs text-muted-foreground">DOB: {u.date_of_birth}</p>
                          )}
                        </div>
                        <div className="flex gap-2 flex-shrink-0">
                          {u.age_verified ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive hover:text-destructive text-xs gap-1"
                              onClick={() => setUserAgeVerified(u.id, false)}
                            >
                              <ShieldAlert className="w-3.5 h-3.5" /> Revoke 18+
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-green-400 hover:text-green-300 text-xs gap-1"
                              onClick={() => setUserAgeVerified(u.id, true)}
                            >
                              <ShieldCheck className="w-3.5 h-3.5" /> Approve 18+
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-muted-foreground hover:text-foreground"
                            onClick={() => setEditingUser(u)}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="donations">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground flex items-center gap-2">
                  <Heart className="w-5 h-5 text-primary" /> Donation Settings
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DonationSettings />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="billing">
            <Card className="bg-card border-border">
              <CardContent className="pt-6">
                <BillingPlansManager />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="books">
            <Card className="bg-card border-border">
              <CardContent className="pt-6">
                <BooksManager />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="store">
            <Card className="bg-card border-border">
              <CardContent className="pt-6">
                <StoreManager />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="requests">
            <Card className="bg-card border-border">
              <CardContent className="pt-6">
                <RequestsManager />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="downloads">
            <DownloadsManager />
          </TabsContent>

          <TabsContent value="emails">
            <Card className="bg-card border-border">
              <CardContent className="pt-6">
                <EmailManager />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="perksphere">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-primary" /> Perk Sphere Integration
                </CardTitle>
              </CardHeader>
              <CardContent>
                <PerkSphereAdminSection />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Edit Modals */}
      {editingVideo && (
        <EditVideoModal
          video={editingVideo}
          seriesList={seriesList}
          franchises={franchises}
          categories={categories}
          open={!!editingVideo}
          onClose={() => setEditingVideo(null)}
          onSaved={refresh}
        />
      )}
      {editingSeries && (
        <EditSeriesModal
          series={editingSeries}
          franchises={franchises}
          open={!!editingSeries}
          onClose={() => setEditingSeries(null)}
          onSaved={refresh}
        />
      )}
      {editingFranchise && (
        <EditFranchiseModal
          franchise={editingFranchise}
          franchises={franchises}
          open={!!editingFranchise}
          onClose={() => setEditingFranchise(null)}
          onSaved={refresh}
        />
      )}
      {editingUser && (
        <EditUserModal
          user={editingUser}
          open={!!editingUser}
          onClose={() => setEditingUser(null)}
          onSaved={refetchUsers}
        />
      )}
    </div>
  );
}