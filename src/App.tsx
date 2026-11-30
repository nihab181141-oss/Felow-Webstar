import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/Header';
import { MobileBottomNav } from './components/MobileBottomNav';
import { SplitDirectoryWorkspace } from './components/workspace/SplitDirectoryWorkspace';
import { AuthModal } from './components/auth/AuthModal';
import { SeoHead } from './components/seo/SeoHead';
import { PublicFooter } from './components/shared/PublicFooter';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import { OfflineBanner } from './components/shared/OfflineBanner';
import { CheckCircle2, Info, AlertCircle } from 'lucide-react';

// Lazy-load secondary full-page views and modals for fast initial landing paint
const TutorFullProfilePage = lazy(() =>
  import('./components/tutors/TutorFullProfilePage').then(m => ({ default: m.TutorFullProfilePage }))
);
const TuitionFullDetailPage = lazy(() =>
  import('./components/tuitions/TuitionFullDetailPage').then(m => ({ default: m.TuitionFullDetailPage }))
);
const AboutPage = lazy(() =>
  import('./components/pages/AboutPage').then(m => ({ default: m.AboutPage }))
);
const HowItWorksPage = lazy(() =>
  import('./components/pages/HowItWorksPage').then(m => ({ default: m.HowItWorksPage }))
);
const ForGuardiansPage = lazy(() =>
  import('./components/pages/ForGuardiansPage').then(m => ({ default: m.ForGuardiansPage }))
);
const BecomeTutorPage = lazy(() =>
  import('./components/pages/BecomeTutorPage').then(m => ({ default: m.BecomeTutorPage }))
);
const SearchTutorsPage = lazy(() =>
  import('./components/pages/SearchTutorsPage').then(m => ({ default: m.SearchTutorsPage }))
);
const UserManualPage = lazy(() =>
  import('./components/pages/UserManualPage').then(m => ({ default: m.UserManualPage }))
);
const NotFoundPage = lazy(() =>
  import('./components/pages/NotFoundPage').then(m => ({ default: m.NotFoundPage }))
);
const AuthPage = lazy(() =>
  import('./components/auth/AuthPage').then(m => ({ default: m.AuthPage }))
);
const TutorOnboardingWizard = lazy(() =>
  import('./components/tutors/TutorOnboardingWizard').then(m => ({ default: m.TutorOnboardingWizard }))
);
const LearnerDashboard = lazy(() =>
  import('./components/dashboards/LearnerDashboard').then(m => ({ default: m.LearnerDashboard }))
);
const TutorDashboard = lazy(() =>
  import('./components/dashboards/TutorDashboard').then(m => ({ default: m.TutorDashboard }))
);
const AdminDashboard = lazy(() =>
  import('./components/dashboards/AdminDashboard').then(m => ({ default: m.AdminDashboard }))
);
const PostTuitionModal = lazy(() =>
  import('./components/tuitions/PostTuitionModal').then(m => ({ default: m.PostTuitionModal }))
);
const ApplyProposalModal = lazy(() =>
  import('./components/tuitions/ApplyProposalModal').then(m => ({ default: m.ApplyProposalModal }))
);

const ViewFallback: React.FC = () => (
  <div className="max-w-4xl mx-auto px-4 py-10 space-y-4 animate-pulse">
    <div className="h-36 rounded-[24px] bg-[#EFEAFF]/70 border border-[#E1D8FF]/60" />
    <div className="h-24 rounded-[20px] bg-[#FFF6F3] border border-[#F5E4DF]/70" />
    <div className="h-24 rounded-[20px] bg-[#DCEBFA]/60 border border-[#C6DDF5]/60" />
  </div>
);

const MainAppContent: React.FC = () => {
  const {
    activeView,
    currentRole,
    isAuthReady,
    isAuthenticated,
    selectedTuition,
    isPostTuitionOpen,
    isApplyModalOpen,
    setIsApplyModalOpen,
    toast
  } = useApp();

  const isDirectoryView =
    activeView === 'landing' ||
    activeView === 'tutors' ||
    activeView === 'tuitions';

  const isPublicFooterVisible =
    isDirectoryView ||
    activeView === 'search' ||
    activeView === 'user-manual' ||
    activeView === 'tutor-detail' ||
    activeView === 'tuition-detail' ||
    activeView === 'about' ||
    activeView === 'how-it-works' ||
    activeView === 'for-guardians' ||
    activeView === 'become-a-tutor';

  const isAuthView = activeView === 'login';
  const [hasMountedDirectory, setHasMountedDirectory] = useState(isDirectoryView);

  useEffect(() => {
    if (isDirectoryView && !hasMountedDirectory) {
      setHasMountedDirectory(true);
    }
  }, [isDirectoryView, hasMountedDirectory]);

  // Warm up secondary route chunks on browser idle for instant tab/page switches
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefetch = () => {
      void import('./components/pages/SearchTutorsPage');
      void import('./components/tutors/TutorFullProfilePage');
      void import('./components/dashboards/LearnerDashboard');
      void import('./components/dashboards/TutorDashboard');
      void import('./components/tuitions/PostTuitionModal');
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const idleId = w.requestIdleCallback(prefetch, { timeout: 2000 });
      return () => w.cancelIdleCallback?.(idleId);
    }
    const timer = window.setTimeout(prefetch, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      className={`min-h-screen flex flex-col bg-[#FCFBFA] text-[#18181B] font-sans overflow-x-clip ${
        isAuthView ? '' : 'pb-16 md:pb-0'
      }`}
    >
      <SeoHead />
      {!isAuthView && <Header />}

      <main className="flex-1 min-w-0">
        {hasMountedDirectory && (
          <div className={isDirectoryView ? 'block' : 'hidden'}>
            <SplitDirectoryWorkspace />
          </div>
        )}

        <Suspense fallback={<ViewFallback />}>
          {activeView === 'search' && <SearchTutorsPage />}
          {activeView === 'user-manual' && <UserManualPage />}
          {activeView === 'tutor-detail' && <TutorFullProfilePage />}
          {activeView === 'tuition-detail' && <TuitionFullDetailPage />}
          {activeView === 'about' && <AboutPage />}
          {activeView === 'how-it-works' && <HowItWorksPage />}
          {activeView === 'for-guardians' && <ForGuardiansPage />}
          {activeView === 'become-a-tutor' && <BecomeTutorPage />}
          {activeView === 'not-found' && <NotFoundPage />}
          {activeView === 'login' && <AuthPage />}
          {(activeView === 'tutor-onboarding' || activeView === 'admin' || activeView === 'dashboard') &&
            !isAuthReady && <ViewFallback />}
          {activeView === 'tutor-onboarding' && isAuthReady && isAuthenticated && (
            <TutorOnboardingWizard />
          )}
          {activeView === 'admin' && isAuthReady && isAuthenticated && currentRole === 'admin' && (
            <AdminDashboard />
          )}
          {activeView === 'dashboard' && isAuthReady && isAuthenticated && (
            <>
              {currentRole === 'learner' && <LearnerDashboard />}
              {currentRole === 'tutor' && <TutorDashboard />}
              {currentRole === 'admin' && <AdminDashboard />}
            </>
          )}
        </Suspense>
      </main>

      {isPublicFooterVisible && <PublicFooter />}

      <Suspense fallback={null}>
        {isPostTuitionOpen && <PostTuitionModal />}
        {isApplyModalOpen && (
          <ApplyProposalModal
            post={selectedTuition}
            onClose={() => setIsApplyModalOpen(false)}
          />
        )}
      </Suspense>
      <AuthModal />

      {toast && (
        <div
          className={`fixed right-3 sm:right-5 left-3 sm:left-auto z-50 animate-fade-up flex justify-end pointer-events-none ${
            isAuthView ? 'bottom-5' : 'bottom-20 md:bottom-5'
          }`}
        >
          <div
            className={`pointer-events-auto px-4 py-3 rounded-[20px] shadow-[0_12px_32px_rgba(24,24,27,0.12)] flex items-center gap-2.5 text-xs font-semibold max-w-sm bg-white border ${
              toast.type === 'success'
                ? 'text-[#18181B] border-[#15803D]/35'
                : toast.type === 'error'
                ? 'text-rose-800 border-rose-200'
                : 'text-[#18181B] border-[#EFEAE7]'
            }`}
          >
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />}
            {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />}
            {toast.type === 'info' && <Info className="w-4 h-4 text-[#EB624B] shrink-0" />}
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      <OfflineBanner />
      {!isAuthView && <MobileBottomNav />}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <MainAppContent />
      </AppProvider>
    </ErrorBoundary>
  );
}
