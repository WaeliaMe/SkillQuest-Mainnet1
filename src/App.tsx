import React, { useState } from 'react';
import { AiAssistantChatDrawer } from './components/ai/AiAssistantChatDrawer';
import { LevelUpOverlay } from './components/gamification/LevelUpOverlay';
import {
  LandingTopBar,
  MobileBottomNav,
  WorkspaceSidebar,
  WorkspaceTopBar,
} from './components/layout/Navigation';
import { WorkspaceSectionNav } from './components/layout/WorkspaceSectionNav';
import { AmbientBackdrop } from './components/ui/AmbientBackdrop';
import { AuthModal } from './components/ui/AuthModal';
import { CurriculumOnboardingModal } from './components/ui/CurriculumOnboardingModal';
import { DailyCheckInModal } from './components/gamification/DailyCheckInModal';
import {
  mapViewToSectionBackdrop,
  SectionBackdrop,
} from './components/ui/SectionBackdrop';
import { ToastBanner } from './components/ui/ToastBanner';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SkillQuestProvider, useSkillQuest } from './context/SkillQuestContext';
import { QUESTS } from './data/catalog';
import { PiAuthProvider, usePiUser } from './pi/PiAuth';
import { AchievementsPage } from './pages/AchievementsPage';
import { AiLearningStudioPage } from './pages/AiLearningStudioPage';
import { AssessmentPage } from './pages/AssessmentPage';
import { CourseDetailPage } from './pages/CourseDetailPage';
import { CurriculumAdminPage } from './pages/CurriculumAdminPage';
import { DashboardPage } from './pages/DashboardPage';
import { ExploreSkillsPage } from './pages/ExploreSkillsPage';
import { LandingPage } from './pages/LandingPage';
import { LevelsRanksPage } from './pages/LevelsRanksPage';
import { MyLearningPage } from './pages/MyLearningPage';
import { PortfolioPage } from './pages/PortfolioPage';
import { PrivacyPolicyPage, TermsOfServicePage } from './pages/LegalPages';
import { ProfilePage } from './pages/ProfilePage';
import { QuestDetailPage } from './pages/QuestDetailPage';
import { QuestsPage } from './pages/QuestsPage';
import { SkillMapPage } from './pages/SkillMapPage';
import { SubSkillDetailPage } from './pages/SubSkillDetailPage';
import { WalletPage } from './pages/WalletPage';
import { SkillQuestLogo } from './components/ui/SkillQuestLogo';
import { getUiCopy } from './lib/i18n';

function SkillQuestShell() {
  const {
    currentView,
    isLessonTheaterActive,
    dailyCheckInModalOpen,
    setDailyCheckInModalOpen,
    preferredLanguage,
    hasCompletedOnboarding,
    markOnboardingCompleted,
    navigate,
  } = useSkillQuest();
  const { isAuthenticated, isPasswordRecovery } = useAuth();
  const { user: piUser } = usePiUser();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [pendingPostAuthStart, setPendingPostAuthStart] = useState(false);
  const [onboardingModalOpen, setOnboardingModalOpen] = useState(false);
  const ui = getUiCopy(preferredLanguage);

  const isSignedIn = isAuthenticated || Boolean(piUser);

  React.useEffect(() => {
    if (!pendingPostAuthStart || !isSignedIn) return;
    setPendingPostAuthStart(false);
    setAuthModalOpen(false);
    if (hasCompletedOnboarding) {
      navigate('dashboard');
    } else {
      setOnboardingModalOpen(true);
    }
  }, [hasCompletedOnboarding, isSignedIn, navigate, pendingPostAuthStart]);

  const handleOpenLogin = () => {
    setPendingPostAuthStart(false);
    setAuthModalMode('login');
    setAuthModalOpen(true);
  };

  const handleOpenGetStarted = () => {
    if (!isSignedIn) {
      setPendingPostAuthStart(true);
      setAuthModalMode('signup');
      setAuthModalOpen(true);
      return;
    }
    if (hasCompletedOnboarding) {
      navigate('dashboard');
      return;
    }
    setOnboardingModalOpen(true);
  };
  const isLanding = currentView === 'landing';
  const isLegalView = currentView === 'privacy' || currentView === 'terms';
  const hideOuterWorkspaceChrome =
    (currentView === 'sub-skill' || currentView === 'course-detail') && isLessonTheaterActive;
  const ambientSection = mapViewToSectionBackdrop(currentView);
  const dir = preferredLanguage === 'ar' ? 'rtl' : 'ltr';

  React.useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = preferredLanguage;
  }, [dir, preferredLanguage]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const pathMatch = window.location.pathname.match(/^\/u\/([^/]+)(?:\/([^/]+))?\/?$/i);
    const params = new URLSearchParams(window.location.search);
    const questParam = pathMatch?.[2] ? decodeURIComponent(pathMatch[2]) : params.get('quest');
    const userParam = pathMatch?.[1] ? decodeURIComponent(pathMatch[1]) : params.get('u');

    if (questParam) {
      const matchedQuest = QUESTS.find((q) => q.id === questParam);
      if (matchedQuest) {
        markOnboardingCompleted();
        navigate('quest-detail', { questId: matchedQuest.id });
        return;
      }
    }
    if (userParam) {
      markOnboardingCompleted();
      navigate('profile');
    }
    // Run once on initial deep link mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const renderView = () => {
    switch (currentView) {
      case 'landing':
        return (
          <LandingPage
            onOpenLogin={handleOpenLogin}
            onGetStarted={handleOpenGetStarted}
          />
        );
      case 'dashboard':
        return <DashboardPage />;
      case 'skill-map':
        return <SkillMapPage />;
      case 'explore':
        return <ExploreSkillsPage />;
      case 'sub-skill':
        return <SubSkillDetailPage />;
      case 'course-detail':
        return <CourseDetailPage />;
      case 'admin-curriculum':
        return <CurriculumAdminPage />;
      case 'my-learning':
        return <MyLearningPage />;
      case 'assessment':
        return <AssessmentPage />;
      case 'quests':
        return <QuestsPage />;
      case 'quest-detail':
        return <QuestDetailPage />;
      case 'portfolio':
        return <PortfolioPage />;
      case 'achievements':
        return <AchievementsPage />;
      case 'levels':
        return <LevelsRanksPage />;
      case 'profile':
        return <ProfilePage onOpenLogin={handleOpenLogin} />;
      case 'ai-studio':
        return <AiLearningStudioPage />;
      case 'wallet':
        return <WalletPage />;
      case 'privacy':
        return <PrivacyPolicyPage />;
      case 'terms':
        return <TermsOfServicePage />;
      default:
        return (
          <LandingPage
            onOpenLogin={handleOpenLogin}
            onGetStarted={handleOpenGetStarted}
          />
        );
    }
  };

  const quietLegalFooter = (
    <footer className="border-t border-white/10 mt-10 py-6 px-4 md:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#9CA3AF]">
        <div className="flex items-center gap-2.5">
          <SkillQuestLogo variant="horizontal" size="sm" />
          <span aria-hidden="true">·</span>
          <span>SkillQuest</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-5">
          <a
            href="/privacy"
            onClick={(e) => {
              e.preventDefault();
              navigate('privacy');
            }}
            className={`transition-colors whitespace-nowrap ${
              currentView === 'privacy'
                ? 'text-[#F3F4F6] font-semibold'
                : 'hover:text-[#F3F4F6]'
            }`}
          >
            {ui.nav.privacyPolicy}
          </a>
          <a
            href="/terms"
            onClick={(e) => {
              e.preventDefault();
              navigate('terms');
            }}
            className={`transition-colors whitespace-nowrap ${
              currentView === 'terms'
                ? 'text-[#F3F4F6] font-semibold'
                : 'hover:text-[#F3F4F6]'
            }`}
          >
            {ui.nav.termsOfService}
          </a>
        </div>
      </div>
    </footer>
  );

  const authDialog = (
    <>
      <AuthModal
        isOpen={authModalOpen || isPasswordRecovery}
        initialMode={isPasswordRecovery ? 'recovery' : authModalMode}
        onClose={() => {
          setAuthModalOpen(false);
          if (!isSignedIn) {
            setPendingPostAuthStart(false);
          }
        }}
        onAuthSuccess={() => {
          setPendingPostAuthStart(false);
          if (hasCompletedOnboarding) {
            navigate('dashboard');
          } else {
            setOnboardingModalOpen(true);
          }
        }}
      />
      <CurriculumOnboardingModal
        isOpen={onboardingModalOpen}
        onClose={() => {
          setOnboardingModalOpen(false);
          if (isAuthenticated || piUser) {
            markOnboardingCompleted();
          }
        }}
      />
      <DailyCheckInModal
        isOpen={dailyCheckInModalOpen}
        onClose={() => setDailyCheckInModalOpen(false)}
      />
    </>
  );

  if (isLanding || isLegalView) {
    return (
      <div dir={dir} className="relative min-h-screen sq-ambient-canvas text-[#F3F4F6] flex flex-col">
        <AmbientBackdrop />
        <div className="relative z-10 flex-1 flex flex-col">
          <LandingTopBar onGetStarted={handleOpenGetStarted} />
          <main className="flex-1">{renderView()}</main>
          {isLegalView && quietLegalFooter}
        </div>
        {authDialog}
        <LevelUpOverlay />
        <ToastBanner />
      </div>
    );
  }

  const sectionGroup: 'learn' | 'progress' | null =
    currentView === 'explore' ||
    currentView === 'my-learning' ||
    currentView === 'skill-map' ||
    currentView === 'assessment'
      ? 'learn'
      : currentView === 'portfolio' ||
          currentView === 'achievements' ||
          currentView === 'levels' ||
          currentView === 'profile'
        ? 'progress'
        : null;

  return (
    <div dir={dir} className="relative min-h-screen sq-ambient-canvas text-[#F3F4F6] flex">
      {ambientSection && <SectionBackdrop section={ambientSection} variant="ambient" />}
      <AmbientBackdrop />
      {!hideOuterWorkspaceChrome && <WorkspaceSidebar />}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        {!hideOuterWorkspaceChrome && <WorkspaceTopBar />}
        <main className={`flex-1 flex flex-col ${hideOuterWorkspaceChrome ? 'pb-0' : 'pb-24 md:pb-8'}`}>
          {sectionGroup && (
            <div className="max-w-7xl mx-auto w-full px-4 md:px-6 lg:px-8 pt-5 -mb-2">
              <WorkspaceSectionNav group={sectionGroup} />
            </div>
          )}
          <div className="flex-1">{renderView()}</div>
          {!hideOuterWorkspaceChrome && quietLegalFooter}
        </main>
      </div>
      {!hideOuterWorkspaceChrome && <MobileBottomNav />}
      {!hideOuterWorkspaceChrome && <AiAssistantChatDrawer />}
      {authDialog}
      <LevelUpOverlay />
      <ToastBanner />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SkillQuestProvider>
          <PiAuthProvider>
            <SkillQuestShell />
          </PiAuthProvider>
        </SkillQuestProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
