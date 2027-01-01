import {BrowserNotificationMonitor} from "@/components/dashboard/BrowserNotifications";
import React, { useEffect } from 'react';
import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate, Outlet, useLocation } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import { CastProvider } from '@/lib/CastContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import Home from '@/pages/Home';
import Community from '@/pages/Community';
import ReleaseCalendar from '@/pages/ReleaseCalendar';
import Watch from '@/pages/Watch';
import Admin from '@/pages/Admin';
import SeriesDetail from '@/pages/SeriesDetail';
import MoviesBrowse from '@/pages/MoviesBrowse';
import SeriesBrowse from '@/pages/SeriesBrowse';
import LiveTV from '@/pages/LiveTV';
import AnimeBrowse from '@/pages/AnimeBrowse';
import Music from '@/pages/Music';
import MusicReview from '@/pages/MusicReview';
import Search from '@/pages/Search';
import FranchiseDetail from '@/pages/FranchiseDetail';
import MovieDetail from '@/pages/MovieDetail';
import Dashboard from '@/pages/Dashboard';
import Donate from '@/pages/Donate';
import Leaks from '@/pages/Leaks';
import LeaksSection from '@/pages/LeaksSection';
import CastPlayer from '@/pages/CastPlayer';
import Books from '@/pages/Books';
import BookReading from '@/pages/BookReading';
import PurchaseCallback from '@/pages/PurchaseCallback';
import DownloadProxy from '@/pages/DownloadProxy';
import PrivacyPolicy from '@/pages/PrivacyPolicy';
import TermsOfService from '@/pages/TermsOfService';
import { DownloadManagerProvider } from '@/lib/DownloadManagerContext';
import DownloadManagerPopup from '@/components/browse/DownloadManagerPopup';
import { PremiumModalProvider } from '@/lib/PremiumModalContext';
import PremiumModal from '@/components/browse/PremiumModal';
import { ProfileProvider, useProfile } from '@/lib/ProfileContext';
import ProfileSelect from '@/pages/ProfileSelect';

function ProfileNotificationMonitor({userId}){const {activeProfile,loading}=useProfile()||{};return !loading&&activeProfile&&!activeProfile.is_kids?<BrowserNotificationMonitor userId={userId}/>:null;}
function ProfileRouteGate(){
 const {user}=useAuth(),{activeProfile,loading}=useProfile()||{},location=useLocation();
 if(user&&loading)return <div className="fixed inset-0 bg-background" role="status" aria-label="Loading"><div className="h-0.5 w-full overflow-hidden bg-muted"><div className="h-full w-1/3 animate-pulse bg-primary"/></div></div>;
 if(user&&!activeProfile&&!["/privacy","/terms","/callback"].includes(location.pathname.toLowerCase()))return <Navigate to="/profiles" replace state={{from:location.pathname+location.search}}/>;
 if(activeProfile?.is_kids&&["/live-tv","/music","/music/review","/community","/admin","/leaks","/leaks/section","/cast","/books","/dashboard","/franchise","/donate"].includes(location.pathname.toLowerCase().replace(/\/+$/,"")))return <Navigate to="/" replace/>;
 if(activeProfile?.is_kids&&location.pathname.toLowerCase().startsWith("/dl/"))return <Navigate to="/" replace/>;
 return <Outlet/>;
}
const AuthenticatedApp = () => {
  const { user, isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  useEffect(() => {
    const root = document.documentElement;
    // Standardise Xero Streams primary accent to Gold/Amber
    root.style.setProperty('--primary', '45 93% 47%'); 
    root.style.setProperty('--ring', '45 93% 47%');
  }, []);

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // Redirect to login automatically
      navigateToLogin();
      return null;
    }
  }

  if (user?.is_banned) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-3xl font-black text-destructive mb-2">Account Suspended</h1>
        <p className="text-muted-foreground mb-6">Your account has been banned from accessing this site.</p>
      </div>
    );
  }

  // Render the main app
  return (
    <>
    <PremiumModalProvider>
    <ProfileProvider key={user?.id||"guest"} authenticatedUser={user||null}>
    <DownloadManagerProvider>
    <ProfileNotificationMonitor userId={user?.id}/>
    <Routes>
      <Route path="/profiles" element={<ProfileSelect />} />
      <Route element={<ProfileRouteGate />}>
      <Route path="/" element={<Home />} />
      <Route path="/community" element={<Community />} />
      <Route path="/releases" element={<ReleaseCalendar />} />
      <Route path="/watch" element={<Watch />} />
      <Route path="/admin" element={<Admin />} />
      <Route path="/series" element={<SeriesDetail />} />
      <Route path="/movies" element={<MoviesBrowse />} />
      <Route path="/tv-series" element={<SeriesBrowse />} />
      <Route path="/live-tv" element={<LiveTV />} />
      <Route path="/anime" element={<AnimeBrowse />} />
      <Route path="/music" element={<Music />} />
      <Route path="/music/review" element={<MusicReview />} />
      <Route path="/search" element={<Search />} />
      <Route path="/franchise" element={<FranchiseDetail />} />
      <Route path="/movie" element={<MovieDetail />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/donate" element={<Donate />} />
      <Route path="/leaks" element={<Leaks />} />
      <Route path="/leaks/section" element={<LeaksSection />} />
      <Route path="/cast" element={<CastPlayer />} />
      <Route path="/books" element={<Books />} />
      <Route path="/books/read/:kind/:id" element={<BookReading />} />
      <Route path="/callback" element={<PurchaseCallback />} />
      <Route path="/dl/:type/:id/*" element={<DownloadProxy />} />
      <Route path="/privacy" element={<PrivacyPolicy />} />
      <Route path="/terms" element={<TermsOfService />} />
      <Route path="*" element={<PageNotFound />} />
      </Route>
    </Routes>
    <DownloadManagerPopup />
    </DownloadManagerProvider>
    </ProfileProvider>
    <PremiumModal />
    </PremiumModalProvider>
    </>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <CastProvider>
            <AuthenticatedApp />
          </CastProvider>
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App