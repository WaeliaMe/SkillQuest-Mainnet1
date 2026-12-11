import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Briefcase,
  Check,
  ChevronDown,
  Crown,
  Flame,
  GraduationCap,
  Home,
  LayoutGrid,
  Menu,
  Radar,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  User,
  Wallet,
  Zap,
} from '@/src/components/ui/lucideIcons';
import { useAuth } from '../../context/AuthContext';
import { useSkillQuest } from '../../context/SkillQuestContext';
import {
  ACHIEVEMENTS,
  getLocalizedAchievement,
  getLocalizedQuest,
  getLocalizedRankTier,
  QUESTS,
} from '../../data/catalog';
import { getUiCopy } from '../../lib/i18n';
import { translateTriOrMulti } from '../../lib/languages';
import { usePiUser } from '../../pi/PiAuth';
import { isCurriculumAdminHandle } from '../../services/curriculumService';
import { ViewRoute } from '../../types/skillquest';
import { LevelEmblem } from '../gamification/LevelEmblem';
import { LanguageSelector } from '../ui/LanguageSelector';
import { SafeImage } from '../ui/SafeImage';
import { SkillQuestLogo } from '../ui/SkillQuestLogo';

export function LandingTopBar({ onGetStarted }: { onGetStarted?: () => void }) {
  const { currentView, navigate, preferredLanguage } = useSkillQuest();
  const { isAuthenticated, profileRecord, user: authUser, googleUser } = useAuth();
  const { user: piUser } = usePiUser();
  const [isScrolled, setIsScrolled] = useState(false);
  const copy = getUiCopy(preferredLanguage);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 16);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const signedInLabel = piUser
    ? `@${piUser.username}`
    : isAuthenticated
      ? googleUser?.displayName?.split(' ')[0] ||
        profileRecord?.display_name?.split(' ')[0] ||
        googleUser?.email?.split('@')[0] ||
        authUser?.email?.split('@')[0] ||
        copy.nav.account
      : null;

  const isSignedIn = isAuthenticated || Boolean(piUser);

  const links: { id: ViewRoute; label: string }[] = [
    { id: 'landing', label: copy.nav.home },
    { id: 'explore', label: copy.nav.learn },
    { id: 'quests', label: copy.nav.quests },
    { id: 'portfolio', label: copy.nav.portfolio },
  ];

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-40 h-[58px] md:h-16 border-b transition-[background-color,border-color,box-shadow,backdrop-filter] duration-300 ease-out ${
        isScrolled
          ? 'border-white/10 bg-[#0B0F1E]/75 backdrop-blur-xl shadow-[0_12px_36px_-10px_rgba(5,8,20,0.85)]'
          : 'border-transparent bg-transparent shadow-none'
      }`}
    >
      <div className="max-w-7xl mx-auto h-full px-3 sm:px-4 md:px-6 flex items-center justify-between gap-2 sm:gap-6">
        <button
          type="button"
          onClick={() => navigate(isSignedIn ? 'dashboard' : 'landing')}
          className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8B5CF6] rounded-lg shrink-0"
        >
          <SkillQuestLogo variant="horizontal" size="md" />
        </button>

        <nav aria-label="Landing navigation" className="hidden md:flex items-center gap-7">
          {links.map((link) => {
            const active = currentView === link.id;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => navigate(link.id)}
                className={`text-sm font-medium py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 drop-shadow-[0_1px_8px_rgba(6,9,20,0.75)] ${
                  active
                    ? 'border-[#8B5CF6] text-[#F3F4F6]'
                    : 'border-transparent text-[#E5E7EB] hover:text-[#F3F4F6] hover:border-[#8B5CF6]/60'
                }`}
              >
                {link.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <LanguageSelector compact />
          {signedInLabel ? (
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="sq-btn-primary min-h-[38px] px-3.5 sm:px-4 py-1.5 rounded-full text-xs md:text-sm font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <span>{signedInLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{copy.nav.dashboard}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => (onGetStarted ? onGetStarted() : navigate('assessment'))}
              className="sq-btn-primary min-h-[38px] px-4 sm:px-5 py-1.5 rounded-full text-xs md:text-sm font-semibold whitespace-nowrap shrink-0"
            >
              {copy.nav.getStarted}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

const LEARN_VIEWS = new Set<ViewRoute>([
  'explore',
  'my-learning',
  'skill-map',
  'sub-skill',
  'course-detail',
  'assessment',
]);

const PORTFOLIO_VIEWS = new Set<ViewRoute>([
  'portfolio',
  'achievements',
  'levels',
  'profile',
]);

interface PrimaryNavItem {
  id: ViewRoute;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  matchViews: ViewRoute[];
}

function getPrimaryNavItems(copy: ReturnType<typeof getUiCopy>): PrimaryNavItem[] {
  return [
    { id: 'dashboard', label: copy.nav.dashboard, icon: Home, matchViews: ['dashboard'] },
    {
      id: 'explore',
      label: copy.nav.learn,
      icon: LayoutGrid,
      matchViews: ['explore', 'my-learning', 'skill-map', 'sub-skill', 'course-detail', 'assessment'],
    },
    { id: 'ai-studio', label: copy.nav.aiStudio, icon: Sparkles, matchViews: ['ai-studio'] },
    { id: 'quests', label: copy.nav.quests, icon: Target, matchViews: ['quests', 'quest-detail'] },
    {
      id: 'portfolio',
      label: copy.nav.portfolio,
      icon: Briefcase,
      matchViews: ['portfolio', 'achievements', 'levels'],
    },
    { id: 'wallet', label: copy.nav.wallet, icon: Wallet, matchViews: ['wallet'] },
  ];
}

function getSecondaryTools(copy: ReturnType<typeof getUiCopy>): {
  id: ViewRoute;
  label: string;
  groupKey: 'learning' | 'progress';
  groupLabel: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}[] {
  return [
    {
      id: 'my-learning',
      label: copy.nav.myLearning,
      groupKey: 'learning',
      groupLabel: copy.nav.learningTools,
      icon: GraduationCap,
    },
    {
      id: 'skill-map',
      label: copy.nav.skillMap,
      groupKey: 'learning',
      groupLabel: copy.nav.learningTools,
      icon: Radar,
    },
    {
      id: 'assessment',
      label: copy.nav.assessment,
      groupKey: 'learning',
      groupLabel: copy.nav.learningTools,
      icon: Sparkles,
    },
    {
      id: 'portfolio',
      label: copy.nav.portfolio,
      groupKey: 'progress',
      groupLabel: copy.nav.progressIdentity,
      icon: Briefcase,
    },
    {
      id: 'achievements',
      label: copy.nav.achievements,
      groupKey: 'progress',
      groupLabel: copy.nav.progressIdentity,
      icon: Trophy,
    },
    {
      id: 'levels',
      label: copy.nav.levels,
      groupKey: 'progress',
      groupLabel: copy.nav.progressIdentity,
      icon: Crown,
    },
    {
      id: 'profile',
      label: copy.nav.profile,
      groupKey: 'progress',
      groupLabel: copy.nav.progressIdentity,
      icon: User,
    },
    {
      id: 'wallet',
      label: copy.nav.wallet,
      groupKey: 'progress',
      groupLabel: copy.nav.progressIdentity,
      icon: Wallet,
    },
  ];
}

export function WorkspaceSidebar() {
  const { currentView, navigate, profile, levelInfo, preferredLanguage, effectiveSubscriptionTier } =
    useSkillQuest();
  const { isAuthenticated } = useAuth();
  const { user: piUser } = usePiUser();
  const isSignedIn = isAuthenticated || Boolean(piUser);
  const isCurriculumAdmin = isCurriculumAdminHandle(piUser?.username);
  const copy = getUiCopy(preferredLanguage);
  const primaryItems = getPrimaryNavItems(copy);
  const secondaryTools = getSecondaryTools(copy);
  const localizedRank = getLocalizedRankTier(levelInfo.rank, preferredLanguage);
  const isInLearnGroup = LEARN_VIEWS.has(currentView);
  const isInPortfolioGroup = PORTFOLIO_VIEWS.has(currentView);
  const isRtl = preferredLanguage === 'ar';

  return (
    <aside
      aria-label="Workspace navigation"
      className={`hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 ${
        isRtl ? 'border-l' : 'border-r'
      } border-white/10 bg-[#070B18]/92 backdrop-blur-xl min-h-screen sticky top-0 h-screen justify-between p-5 z-20`}
    >
      <div className="space-y-6 overflow-y-auto pe-1">
        <div className="px-2 pt-1">
          <button
            type="button"
            onClick={() => navigate(isSignedIn ? 'dashboard' : 'landing')}
            className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8B5CF6] rounded-lg"
          >
            <SkillQuestLogo variant="horizontal" size="md" />
          </button>
        </div>

        <nav aria-label="Primary workspace destinations" className="space-y-1.5">
          {primaryItems.map((item) => {
            const Icon = item.icon;
            const active = item.matchViews.includes(currentView);
            return (
              <div key={item.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-all whitespace-nowrap ${
                    active
                      ? 'sq-btn-primary text-white'
                      : 'text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-white/5'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-[#B6F36A]' : 'text-[#C4B5FD]'}`}
                    strokeWidth={1.85}
                  />
                  <span>{item.label}</span>
                </button>

                {item.id === 'explore' && isInLearnGroup && (
                  <div className="ps-6 space-y-1 pt-0.5 pb-1">
                    {secondaryTools
                      .filter((t) => t.groupKey === 'learning')
                      .map((sub) => {
                        const SubIcon = sub.icon;
                        const subActive = currentView === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => navigate(sub.id)}
                            className={`w-full min-h-[34px] px-3 py-1.5 rounded-lg flex items-center gap-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                              subActive
                                ? 'bg-[#8B5CF6]/20 text-[#F3F4F6] border border-[#8B5CF6]/40'
                                : 'text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-white/5'
                            }`}
                          >
                            <SubIcon className="w-3.5 h-3.5 text-[#C4B5FD] shrink-0" />
                            <span>{sub.label}</span>
                          </button>
                        );
                      })}
                  </div>
                )}

                {item.id === 'portfolio' && isInPortfolioGroup && (
                  <div className="ps-6 space-y-1 pt-0.5 pb-1">
                    {secondaryTools
                      .filter((t) => t.groupKey === 'progress' && t.id !== 'profile')
                      .map((sub) => {
                        const SubIcon = sub.icon;
                        const subActive = currentView === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => navigate(sub.id)}
                            className={`w-full min-h-[34px] px-3 py-1.5 rounded-lg flex items-center gap-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                              subActive
                                ? 'bg-[#8B5CF6]/20 text-[#F3F4F6] border border-[#8B5CF6]/40'
                                : 'text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-white/5'
                            }`}
                          >
                            <SubIcon className="w-3.5 h-3.5 text-[#C4B5FD] shrink-0" />
                            <span>{sub.label}</span>
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            );
          })}

          {isCurriculumAdmin && (
            <button
              type="button"
              onClick={() => navigate('admin-curriculum')}
              className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl flex items-center gap-3 text-xs font-semibold transition-all whitespace-nowrap border ${
                currentView === 'admin-curriculum'
                  ? 'border-[#B6F36A]/60 bg-[#B6F36A]/15 text-[#B6F36A]'
                  : 'border-[#8B5CF6]/35 bg-[#8B5CF6]/10 text-[#DDD6FE] hover:border-[#B6F36A]/45'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-[#B6F36A] shrink-0" strokeWidth={1.85} />
              <span>{copy.views['admin-curriculum']}</span>
            </button>
          )}
        </nav>
      </div>

      {/* Bottom Profile Card */}
      <div className="pt-4 border-t border-white/10">
        <button
          type="button"
          onClick={() => navigate('profile')}
          className={`w-full rounded-xl border p-2.5 flex items-center gap-3 text-start transition-colors ${
            currentView === 'profile'
              ? 'border-[#38BDF8]/55 bg-[#38BDF8]/12'
              : 'border-white/10 bg-[#0D1326] hover:border-[#38BDF8]/40'
          }`}
        >
          <LevelEmblem level={levelInfo.level} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#F3F4F6] truncate">
              {profile.displayName}
              {effectiveSubscriptionTier === 'pro'
                ? ' · PRO LIVE'
                : effectiveSubscriptionTier === 'growth'
                  ? ' · GROWTH'
                  : effectiveSubscriptionTier === 'starter'
                    ? ' · STARTER'
                    : ''}
            </p>
            <p className="font-mono-num text-[11px] text-[#B6F36A] tabular-nums truncate">
              {localizedRank.label} · {profile.xp.toLocaleString()} XP
            </p>
          </div>
        </button>
      </div>
    </aside>
  );
}

export function WorkspaceTopBar() {
  const {
    currentView,
    navigate,
    profile,
    levelInfo,
    preferredLanguage,
    cloudNotifications,
    markCloudNotificationRead,
    hasClaimedDailyToday,
    setDailyCheckInModalOpen,
  } = useSkillQuest();
  const { isAuthenticated } = useAuth();
  const { user: piUser, isSandboxMode, piNotifications, markPiNotificationsRead } = usePiUser();
  const isSignedIn = isAuthenticated || Boolean(piUser);
  const [notifOpen, setNotifOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [unreadRead, setUnreadRead] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const copy = getUiCopy(preferredLanguage);
  const secondaryTools = getSecondaryTools(copy);
  const isRtl = preferredLanguage === 'ar';

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setNotifOpen(false);
        setToolsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const rawDailyQuest = QUESTS.find((q) => q.isDailyQuest) ?? QUESTS[0];
  const dailyQuest = getLocalizedQuest(rawDailyQuest, preferredLanguage);
  const rawLatestAch = ACHIEVEMENTS.find((a) => profile.unlockedAchievementIds.includes(a.id));
  const latestAchievement = rawLatestAch
    ? getLocalizedAchievement(rawLatestAch, preferredLanguage)
    : undefined;

  const notifications = [
    ...cloudNotifications.slice(0, 4).map((cn) => ({
      id: cn.id,
      title: cn.title,
      meta: cn.body,
      unread: !cn.read,
      action: () => {
        markCloudNotificationRead(cn.id);
        setNotifOpen(false);
        if (cn.category === 'streak') setDailyCheckInModalOpen(true);
      },
    })),
    ...piNotifications.slice(0, 4).map((pn) => ({
      id: pn.id,
      title: `π · ${pn.title}`,
      meta: pn.body,
      unread: !pn.read,
      action: () => {
        markPiNotificationsRead();
        setNotifOpen(false);
        setDailyCheckInModalOpen(true);
      },
    })),
    {
      id: 'notif-daily',
      title: translateTriOrMulti(preferredLanguage, {
        en: `Daily Quest Ready: ${dailyQuest.title}`,
        ar: `مهمة اليوم جاهزة: ${dailyQuest.title}`,
        fr: `Quête du jour : ${dailyQuest.title}`,
        es: `Misión diaria lista: ${dailyQuest.title}`,
        de: `Tages-Quest bereit: ${dailyQuest.title}`,
        tr: `Günlük Görev Hazır: ${dailyQuest.title}`,
      }),
      meta: `+${dailyQuest.xpReward} XP · ${dailyQuest.requirements.length} ${copy.classroom.stepsLabel}`,
      unread: !unreadRead,
      action: () => {
        setNotifOpen(false);
        navigate('quest-detail', { questId: dailyQuest.id });
      },
    },
    ...(latestAchievement
      ? [
          {
            id: 'notif-ach',
            title: translateTriOrMulti(preferredLanguage, {
              en: `Achievement Unlocked: ${latestAchievement.title}`,
              ar: `إنجاز مفتوح: ${latestAchievement.title}`,
              fr: `Succès débloqué : ${latestAchievement.title}`,
              es: `Logro desbloqueado: ${latestAchievement.title}`,
              de: `Erfolg freigeschaltet: ${latestAchievement.title}`,
              tr: `Başarı Açıldı: ${latestAchievement.title}`,
            }),
            meta: `+${latestAchievement.xpBonus} XP`,
            unread: !unreadRead,
            action: () => {
              setNotifOpen(false);
              navigate('achievements');
            },
          },
        ]
      : [
          {
            id: 'notif-assess',
            title: translateTriOrMulti(preferredLanguage, {
              en: 'Calibrate your starter learning path',
              ar: 'حدّد مستواك واختر مسار البداية',
              fr: 'Calibrez votre parcours',
              es: 'Calibra tu ruta de inicio',
              de: 'Start-Lernpfad festlegen',
              tr: 'Başlangıç yolunu belirle',
            }),
            meta: copy.nav.assessment,
            unread: !unreadRead,
            action: () => {
              setNotifOpen(false);
              navigate('assessment');
            },
          },
        ]),
  ];

  const unreadCount = notifications.filter((n) => n.unread).length;

  const isSecondaryActive = secondaryTools.some(
    (t) => t.id === currentView && t.id !== 'profile'
  );

  return (
    <header
      ref={menuContainerRef}
      className="sticky top-0 z-30 h-[58px] lg:h-16 border-b border-white/10 bg-[#070B18]/94 backdrop-blur-xl"
    >
      <div className="relative h-full px-3 sm:px-5 lg:px-8 grid grid-cols-[1fr_auto_1fr] lg:flex items-center justify-between gap-2 sm:gap-3">
        {/* Start Zone: Mobile/Tablet [Menu · Avatar · Bell] · Desktop [View Title] */}
        <div className="flex items-center justify-self-start gap-1.5 sm:gap-2 min-w-0">
          <div className="flex lg:hidden items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setToolsOpen((prev) => !prev);
                setNotifOpen(false);
              }}
              aria-expanded={toolsOpen}
              aria-label={copy.nav.tools}
              className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                isSecondaryActive
                  ? 'border-[#38BDF8]/60 bg-[#38BDF8]/18 text-[#F3F4F6]'
                  : 'border-white/14 bg-[#0D1326] hover:border-[#38BDF8]/45 text-[#D1D5DB]'
              }`}
            >
              <Menu className="w-4 h-4 text-[#E5E7EB]" strokeWidth={1.9} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => navigate('profile')}
              aria-label={copy.nav.profile}
              className="relative w-9 h-9 rounded-full border border-[#8B5CF6]/45 bg-[#0D1326] hover:border-[#38BDF8]/65 flex items-center justify-center overflow-hidden shrink-0 transition-colors"
            >
              {profile.avatarUrl ? (
                <SafeImage
                  src={profile.avatarUrl}
                  alt={profile.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="w-full h-full bg-[#8B5CF6]/30 flex items-center justify-center text-[11px] font-bold text-[#F3F4F6]">
                  {profile.displayName
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)}
                </span>
              )}
              <span className="absolute bottom-0 end-0 w-2.5 h-2.5 rounded-full bg-[#38BDF8] ring-2 ring-[#070B18]" />
            </button>

            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setToolsOpen(false);
              }}
              aria-label={copy.nav.notificationsTitle}
              aria-expanded={notifOpen}
              className="relative w-9 h-9 rounded-full border border-white/14 bg-[#0D1326] hover:border-[#38BDF8]/45 flex items-center justify-center text-[#D1D5DB] transition-colors shrink-0"
            >
              <Bell
                className={`w-4 h-4 ${unreadCount > 0 ? 'text-[#E5E7EB]' : 'text-[#9CA3AF]'}`}
                strokeWidth={1.85}
              />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -end-1 min-w-[16px] h-4 px-1 rounded-full bg-[#B6F36A] text-[#070B18] font-mono-num text-[10px] font-bold flex items-center justify-center tabular-nums shadow-[0_0_8px_rgba(182,243,106,0.65)]">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>

          <span className="hidden lg:inline-block font-display text-sm font-semibold text-[#D1D5DB] whitespace-nowrap truncate">
            {copy.views[currentView]}
          </span>
        </div>

        {/* Center Zone: Unobstructed Logo on Mobile & Tablet -> Always Home/Dashboard when signed in */}
        <button
          type="button"
          onClick={() => navigate(isSignedIn ? 'dashboard' : 'landing')}
          className="lg:hidden justify-self-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] rounded-lg px-1 py-1 shrink-0"
        >
          <SkillQuestLogo variant="horizontal" size="sm" />
        </button>

        {/* End Zone: Clean Language Selector on Mobile · Tools + Bell + Profile on Desktop */}
        <div className="flex items-center justify-self-end gap-2 sm:gap-2.5 shrink-0">
          <LanguageSelector compact />

          <button
            type="button"
            onClick={() => {
              setToolsOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            aria-expanded={toolsOpen}
            aria-label={copy.nav.tools}
            className={`hidden lg:inline-flex min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              isSecondaryActive
                ? 'border-[#38BDF8]/55 bg-[#38BDF8]/15 text-[#F3F4F6]'
                : 'border-white/12 bg-[#0D1326] hover:border-[#38BDF8]/45 text-[#D1D5DB]'
            }`}
          >
            <span>{copy.nav.tools}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#38BDF8]" />
          </button>

          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setToolsOpen(false);
            }}
            aria-label={copy.nav.notificationsTitle}
            aria-expanded={notifOpen}
            className="hidden lg:flex relative w-10 h-10 rounded-xl border border-white/12 bg-[#0D1326] hover:border-[#38BDF8]/45 items-center justify-center text-[#D1D5DB] transition-colors shrink-0"
          >
            <Bell className={`w-4 h-4 ${unreadCount > 0 ? 'text-[#B6F36A]' : 'text-[#9CA3AF]'}`} strokeWidth={1.85} />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -end-1 min-w-[16px] h-4 px-1 rounded-full bg-[#B6F36A] text-[#070B18] font-mono-num text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => navigate('profile')}
            aria-label={copy.nav.profile}
            className="hidden lg:inline-flex min-h-[40px] ps-1.5 pe-3 py-1 rounded-xl border border-white/12 bg-[#0D1326] hover:border-[#38BDF8]/45 text-xs font-medium text-[#F3F4F6] items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
          >
            {profile.avatarUrl ? (
              <SafeImage
                src={profile.avatarUrl}
                alt={profile.displayName}
                className="w-7 h-7 rounded-lg object-cover"
              />
            ) : (
              <span className="w-7 h-7 rounded-lg bg-[#8B5CF6]/30 flex items-center justify-center text-[11px] font-bold">
                {profile.displayName
                  .split(' ')
                  .map((n) => n[0])
                  .join('')}
              </span>
            )}
            <span>{profile.displayName.split(' ')[0]}</span>
            <span className="font-mono-num text-[#B6F36A] tabular-nums">
              {isRtl ? `م${levelInfo.level}` : `Lv.${levelInfo.level}`}
            </span>
          </button>
        </div>

        {/* Tools Popover */}
        {toolsOpen && (
          <div
            className={`absolute top-14 start-3 lg:start-auto lg:end-8 w-64 max-w-[calc(100vw-24px)] rounded-2xl sq-card p-3 z-50 space-y-3 border border-[#8B5CF6]/35 shadow-[0_18px_40px_-10px_rgba(4,6,18,0.95)]`}
          >
            <button
              type="button"
              onClick={() => {
                setToolsOpen(false);
                setDailyCheckInModalOpen(true);
              }}
              className={`w-full min-h-[40px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs font-semibold transition-colors ${
                hasClaimedDailyToday
                  ? 'border-white/12 bg-[#0D1326] text-[#D1D5DB] hover:border-[#FBBF24]/50'
                  : 'border-[#F59E0B]/55 bg-[#F59E0B]/15 text-[#FDE68A] hover:bg-[#F59E0B]/25'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#FBBF24] shrink-0" aria-hidden="true" />
                <span>{copy.checkIn.weeklyCheckInTitle}</span>
              </span>
              <span className="font-mono-num tabular-nums text-[#FBBF24]">
                {profile.streakDays} {copy.common.days}
              </span>
            </button>

            {(['learning', 'progress'] as const).map((groupKey) => {
              const groupTools = secondaryTools.filter((t) => t.groupKey === groupKey);
              const groupLabel = groupTools[0]?.groupLabel ?? '';
              return (
                <div key={groupKey} className="space-y-1">
                  <p className="px-2 font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                    {groupLabel}
                  </p>
                  {groupTools.map((tool) => {
                    const Icon = tool.icon;
                    const active = currentView === tool.id;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => {
                          setToolsOpen(false);
                          navigate(tool.id);
                        }}
                        className={`w-full min-h-[38px] px-2.5 py-2 rounded-xl flex items-center gap-2.5 text-xs font-medium transition-colors ${
                          active
                            ? 'bg-[#8B5CF6]/25 text-[#F3F4F6] border border-[#8B5CF6]/45'
                            : 'text-[#D1D5DB] hover:bg-white/5 hover:text-[#F3F4F6]'
                        }`}
                      >
                        <Icon className="w-4 h-4 text-[#B6F36A] shrink-0" />
                        <span className="flex-1 text-start truncate">{tool.label}</span>
                        {tool.id === 'wallet' && (
                          <span className="font-mono-num text-[11px] text-[#FDE68A] tabular-nums" dir="ltr">
                            {Number((profile.testPiBalance ?? 0).toFixed(4))} {isSandboxMode ? 'Test-π' : 'π'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
            {isCurriculumAdminHandle(piUser?.username) && (
              <button
                type="button"
                onClick={() => {
                  setToolsOpen(false);
                  navigate('admin-curriculum');
                }}
                className={`w-full min-h-[38px] px-2.5 py-2 rounded-xl border flex items-center gap-2.5 text-xs font-semibold transition-colors ${
                  currentView === 'admin-curriculum'
                    ? 'border-[#B6F36A]/55 bg-[#B6F36A]/15 text-[#B6F36A]'
                    : 'border-[#8B5CF6]/35 bg-[#8B5CF6]/12 text-[#DDD6FE] hover:border-[#B6F36A]/45'
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-[#B6F36A] shrink-0" />
                <span className="flex-1 text-start truncate">
                  {copy.views['admin-curriculum']} (@waeliame)
                </span>
              </button>
            )}
          </div>
        )}

        {/* Notifications Popover */}
        {notifOpen && (
          <div className="absolute top-14 start-3 lg:start-auto lg:end-8 w-80 max-w-[calc(100vw-24px)] rounded-2xl sq-card p-4 z-50 space-y-3 border border-[#8B5CF6]/35 shadow-[0_18px_40px_-10px_rgba(4,6,18,0.95)]">
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <span className="font-display text-xs font-bold text-[#F3F4F6] inline-flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-[#B6F36A]" />
                <span>{copy.nav.notificationsTitle}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setUnreadRead(true);
                  markPiNotificationsRead();
                  cloudNotifications.forEach((cn) => {
                    if (!cn.read) markCloudNotificationRead(cn.id);
                  });
                }}
                className="text-[11px] text-[#A78BFA] hover:text-[#B6F36A] inline-flex items-center gap-1"
              >
                <Check className="w-3 h-3" />
                <span>{copy.nav.markRead}</span>
              </button>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto pe-0.5">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={n.action}
                  className="w-full text-start rounded-xl border border-white/10 bg-[#0D1222]/80 hover:border-[#8B5CF6]/50 p-3 transition-colors"
                >
                  <p className="text-xs font-semibold text-[#F3F4F6] leading-snug">{n.title}</p>
                  <p className="font-mono-num text-[11px] text-[#B6F36A] mt-1 line-clamp-2">
                    {n.meta}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

export function MobileBottomNav() {
  const { currentView, navigate, preferredLanguage } = useSkillQuest();
  const copy = getUiCopy(preferredLanguage);

  if (currentView === 'landing') {
    return null;
  }

  const tabs: {
    id: ViewRoute;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    matchViews: ViewRoute[];
  }[] = [
    { id: 'dashboard', label: copy.nav.home, icon: Home, matchViews: ['dashboard'] },
    { id: 'wallet', label: copy.nav.wallet, icon: Wallet, matchViews: ['wallet'] },
    { id: 'quests', label: copy.nav.quests, icon: Zap, matchViews: ['quests', 'quest-detail'] },
    { id: 'ai-studio', label: copy.nav.aiStudio, icon: Sparkles, matchViews: ['ai-studio'] },
    {
      id: 'explore',
      label: copy.nav.learn,
      icon: LayoutGrid,
      matchViews: ['explore', 'my-learning', 'skill-map', 'sub-skill', 'course-detail', 'assessment'],
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-white/12 bg-[#070B18]/96 backdrop-blur-xl pb-safe"
    >
      <div className="grid grid-cols-5 h-16 items-stretch">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = tab.matchViews.includes(currentView);
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigate(tab.id)}
              className={`relative min-h-[44px] h-full flex flex-col items-center justify-center gap-1 transition-colors overflow-hidden ${
                active
                  ? 'text-[#B6F36A] bg-gradient-to-b from-[#B6F36A]/18 via-[#B6F36A]/5 to-transparent'
                  : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-3 h-[3px] rounded-b-full bg-[#B6F36A] shadow-[0_0_12px_rgba(182,243,106,0.9)]"
                />
              )}
              <Icon
                className={`w-5 h-5 ${active ? 'text-[#B6F36A]' : 'text-[#9CA3AF]'}`}
                strokeWidth={active ? 2.1 : 1.85}
              />
              <span className={`text-[10px] tracking-tight whitespace-nowrap ${active ? 'font-bold' : 'font-medium'}`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
