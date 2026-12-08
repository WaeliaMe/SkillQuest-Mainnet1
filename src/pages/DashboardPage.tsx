import React, { useId, useMemo } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Compass,
  Link2,
  Lock,
  Pickaxe,
  Play,
  Sparkles,
} from '@/src/components/ui/lucideIcons';
import { AchievementBadge } from '../components/gamification/AchievementBadge';
import { DailyMiningCard } from '../components/gamification/DailyMiningCard';
import { GamificationIconContainer } from '../components/gamification/GamificationIcons';
import { LevelRankCard } from '../components/gamification/LevelEmblem';
import { DailyQuestSpotlightCard } from '../components/gamification/QuestCard';
import { SkillMapSection } from '../components/gamification/SkillMapSection';
import { StreakRewardsCard } from '../components/gamification/StreakRewardsCard';
import { XpProgressTrack } from '../components/gamification/XpProgressTrack';
import {
  AISTUDIO_ASSET_PATHS,
  AssetIcon,
  getCategoryAssetName,
  KitCircularProgress,
  KitStatChip,
} from '../components/ui/AssetKitPrimitives';
import { EmptyState } from '../components/ui/EmptyState';
import { SectionBackdrop } from '../components/ui/SectionBackdrop';
import { useSkillQuest } from '../context/SkillQuestContext';
import {
  ACHIEVEMENTS,
  getLocalizedLearningPath,
  getLocalizedRankTier,
  LEARNING_PATHS,
  QUESTS,
} from '../data/catalog';
import { getLocalizedCategories, normalizeCategoryId } from '../data/taxonomy';
import { getUiCopy } from '../lib/i18n';
import { translateTriOrMulti } from '../lib/languages';
import { SUBSCRIPTION_PLANS } from '../lib/subscriptions';
import { usePiUser } from '../pi/PiAuth';
import type { LearningLanguage, SkillCategoryId, WalletTransactionType } from '../types/skillquest';

export function DashboardPage() {
  const {
    profile,
    levelInfo,
    navigate,
    hasClaimedDailyToday,
    claimDailyReward,
    setDailyCheckInModalOpen,
    preferredLanguage,
    effectiveSubscriptionTier,
    isSubscribed,
    isProSubscribed,
    isMiningActive,
    isMiningReadyToClaim,
  } = useSkillQuest();
  const { isSandboxMode } = usePiUser();
  const piUnit = isSandboxMode ? 'Test-π' : 'π';
  const piName = isSandboxMode ? 'Test-Pi' : 'Pi';

  const ui = getUiCopy(preferredLanguage);
  const t = <T,>(map: Record<LearningLanguage, T>): T =>
    translateTriOrMulti(preferredLanguage, map);
  const localizedRank = getLocalizedRankTier(levelInfo.rank, preferredLanguage);
  const localizedCategories = getLocalizedCategories(preferredLanguage);

  const enrolledPaths = LEARNING_PATHS.filter((p) => profile.enrolledPathIds.includes(p.id));
  const dailyQuest =
    QUESTS.find((q) => q.isDailyQuest && !profile.completedQuestIds.includes(q.id)) ??
    QUESTS.find((q) => q.isDailyQuest) ??
    QUESTS[0];

  const isDailyCompleted = profile.completedQuestIds.includes(dailyQuest.id);
  const dailyCheckedCount = (profile.questChecklist[dailyQuest.id] ?? []).length;

  const weeklyGoalPct = Math.min(
    100,
    Math.round((profile.weeklyEarnedXp / Math.max(1, profile.weeklyGoalXp)) * 100)
  );
  const completedDaysCount = profile.weeklyDays.filter((d) => d.completed).length;

  const recentAchievements = ACHIEVEMENTS.filter((a) =>
    profile.unlockedAchievementIds.includes(a.id)
  ).slice(0, 3);

  const uid = useId().replace(/:/g, '');
  const activeQuestsCount = QUESTS.filter(
    (q) => !profile.completedQuestIds.includes(q.id)
  ).length;
  const walletHistory = profile.walletHistory ?? [];

  const compactAxes = useMemo(() => {
    const findSkillEntry = (catId: SkillCategoryId) =>
      profile.skillsProgress.find((s) => normalizeCategoryId(s.categoryId) === catId);

    const getCategoryScore = (catId: SkillCategoryId, fallbackIfAssessed: number) => {
      const skillEntry = findSkillEntry(catId);
      const questsInCat = QUESTS.filter((q) => q.categoryId === catId);
      const completedInCat = questsInCat.filter((q) =>
        profile.completedQuestIds.includes(q.id)
      ).length;
      const checklistBonus = questsInCat.reduce(
        (acc, q) =>
          acc +
          (profile.completedQuestIds.includes(q.id)
            ? 0
            : (profile.questChecklist[q.id]?.length ?? 0) * 7),
        0
      );

      if (skillEntry) {
        return Math.min(100, skillEntry.proficiency + checklistBonus);
      }
      const baseline = profile.assessmentResult ? fallbackIfAssessed : 0;
      return Math.min(100, baseline + completedInCat * 28 + checklistBonus);
    };

    const problemSolvingScore = Math.min(
      100,
      profile.completedQuestIds.length * 14 +
        profile.portfolioProjects.length * 6 +
        (profile.assessmentResult ? 12 : 0)
    );

    return [
      {
        id: 'artificial-intelligence',
        label: t({ en: 'AI & Prompts', ar: 'الذكاء والأوامر', fr: 'IA & Prompts', es: 'IA y Prompts', de: 'KI & Prompts', tr: 'YZ & İstemler' }),
        score: getCategoryScore('artificial-intelligence', 18),
        iconSrc: AISTUDIO_ASSET_PATHS.aiChip,
      },
      {
        id: 'digital-marketing',
        label: t({ en: 'Marketing', ar: 'التسويق', fr: 'Marketing', es: 'Marketing', de: 'Marketing', tr: 'Pazarlama' }),
        score: getCategoryScore('digital-marketing', 14),
        iconSrc: AISTUDIO_ASSET_PATHS.bolt,
      },
      {
        id: 'entrepreneurship-pm',
        label: t({ en: 'Business Mgmt', ar: 'إدارة الأعمال', fr: 'Gestion', es: 'Gestión', de: 'Management', tr: 'İş Yönetimi' }),
        score: getCategoryScore('entrepreneurship-pm', 12),
        iconSrc: AISTUDIO_ASSET_PATHS.growthChart,
      },
      {
        id: 'programming-software',
        label: t({ en: 'Programming', ar: 'البرمجة', fr: 'Code & API', es: 'Código', de: 'Software', tr: 'Yazılım' }),
        score: getCategoryScore('programming-software', 16),
        iconSrc: AISTUDIO_ASSET_PATHS.codeLaptop,
      },
      {
        id: 'problem-solving',
        label: t({ en: 'Problem Solving', ar: 'حل المشكلات', fr: 'Résolution', es: 'Resolución', de: 'Problemlösung', tr: 'Problem Çözme' }),
        score: problemSolvingScore,
        iconSrc: AISTUDIO_ASSET_PATHS.target,
      },
      {
        id: 'languages-communication',
        label: t({ en: 'Languages', ar: 'اللغات', fr: 'Langues', es: 'Idiomas', de: 'Sprachen', tr: 'Diller' }),
        score: getCategoryScore('languages-communication', 15),
        iconSrc: AISTUDIO_ASSET_PATHS.openBook,
      },
    ];
  }, [
    preferredLanguage,
    profile.assessmentResult,
    profile.completedQuestIds,
    profile.portfolioProjects.length,
    profile.questChecklist,
    profile.skillsProgress,
  ]);

  const compactCx = 90;
  const compactCy = 90;
  const compactMaxR = 64;
  const compactHexRing = (pct: number) =>
    [0, 1, 2, 3, 4, 5]
      .map((i) => {
        const angle = (-90 + i * 60) * (Math.PI / 180);
        const r = (pct / 100) * compactMaxR;
        return `${(compactCx + r * Math.cos(angle)).toFixed(1)},${(compactCy + r * Math.sin(angle)).toFixed(1)}`;
      })
      .join(' ');
  const compactDataPoly = compactAxes
    .map((axis, i) => {
      const angle = (-90 + i * 60) * (Math.PI / 180);
      const r = (Math.max(12, axis.score) / 100) * compactMaxR;
      return `${(compactCx + r * Math.cos(angle)).toFixed(1)},${(compactCy + r * Math.sin(angle)).toFixed(1)}`;
    })
    .join(' ');

  const formatTxType = (type: WalletTransactionType) => {
    switch (type) {
      case 'deposit':
        return t({ en: 'Deposit', ar: 'إيداع', fr: 'Dépôt', es: 'Depósito', de: 'Einzahlung', tr: 'Yatırma' });
      case 'withdraw':
        return t({ en: 'Withdraw', ar: 'سحب', fr: 'Retrait', es: 'Retiro', de: 'Auszahlung', tr: 'Çekim' });
      case 'subscription':
        return t({ en: 'Monthly Plan', ar: 'اشتراك شهري', fr: 'Abonnement', es: 'Suscripción', de: 'Monatsabo', tr: 'Aylık Plan' });
      case 'refund':
        return t({ en: 'Refund', ar: 'استرداد', fr: 'Remboursement', es: 'Reembolso', de: 'Rückerstattung', tr: 'İade' });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 lg:px-8 py-5 md:py-7 space-y-5 md:space-y-6">
      {/* Compact 4-Metric Status Strip */}
      <section
        aria-label={ui.views.dashboard}
        className="rounded-2xl border border-[#8B5CF6]/35 bg-[#0A1024]/95 grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x rtl:md:divide-x-reverse divide-white/10 overflow-hidden shadow-[0_8px_30px_rgba(0,0,0,0.45)]"
      >
        <button
          type="button"
          onClick={() => navigate('wallet', { walletTab: 'deposit' })}
          className="px-4 py-2.5 flex items-center gap-3 text-start hover:bg-white/[0.03] transition-colors"
        >
          <img
            src={AISTUDIO_ASSET_PATHS.piCoin}
            alt=""
            aria-hidden="true"
            className="w-8 h-8 object-contain shrink-0 drop-shadow-[0_2px_10px_rgba(245,158,11,0.45)]"
          />
          <div className="min-w-0">
            <p className="text-[11px] text-[#9CA3AF]">{piUnit}</p>
            <p className="font-mono-num text-sm sm:text-base font-bold text-[#F8FAFC] tabular-nums" dir="ltr">
              {(profile.testPiBalance ?? 0).toFixed(4)}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('wallet', { walletTab: 'deposit' })}
          className="px-4 py-2.5 flex items-center gap-3 text-start hover:bg-white/[0.03] transition-colors"
        >
          <img
            src={AISTUDIO_ASSET_PATHS.sqtCoin}
            alt=""
            aria-hidden="true"
            className="w-8 h-8 object-contain shrink-0 drop-shadow-[0_2px_10px_rgba(139,92,246,0.5)]"
          />
          <div className="min-w-0">
            <p className="text-[11px] text-[#9CA3AF] flex items-center gap-1">
              <span>SQT</span>
              <Pickaxe
                className={`w-2.5 h-2.5 ${
                  isMiningReadyToClaim
                    ? 'text-[#B6F36A]'
                    : isMiningActive
                      ? 'text-[#38BDF8]'
                      : 'text-[#A78BFA]'
                }`}
                aria-hidden="true"
              />
            </p>
            <p className="font-mono-num text-sm sm:text-base font-bold text-[#E9D5FF] tabular-nums" dir="ltr">
              {(profile.skillTokens ?? 0).toFixed(4)}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setDailyCheckInModalOpen(true)}
          className="px-4 py-2.5 flex items-center gap-3 text-start hover:bg-white/[0.03] transition-colors"
        >
          <img
            src={AISTUDIO_ASSET_PATHS.flame}
            alt=""
            aria-hidden="true"
            className="w-8 h-8 object-contain shrink-0 drop-shadow-[0_2px_10px_rgba(251,146,60,0.5)]"
          />
          <div className="min-w-0">
            <p className="text-[11px] text-[#9CA3AF]">{ui.common.streak}</p>
            <p className="font-mono-num text-sm sm:text-base font-bold text-[#FBBF24] tabular-nums">
              {profile.streakDays} {ui.common.days}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate('levels')}
          className="px-4 py-2.5 flex items-center gap-3 text-start hover:bg-white/[0.03] transition-colors"
        >
          <img
            src={AISTUDIO_ASSET_PATHS.crown}
            alt=""
            aria-hidden="true"
            className="w-8 h-8 object-contain shrink-0 drop-shadow-[0_2px_10px_rgba(251,191,36,0.5)]"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs font-mono-num tabular-nums">
              <span className="font-bold text-[#F8FAFC]">Lv. {levelInfo.level}</span>
              <span className="text-[11px] text-[#B6F36A]" dir="ltr">
                {levelInfo.xpIntoLevel} / {levelInfo.xpNeededForNext} XP
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#B6F36A]"
                style={{ width: `${Math.min(100, Math.max(6, levelInfo.progressPercent))}%` }}
              />
            </div>
          </div>
        </button>
      </section>

      {/* Immersive Home Hero Banner + 4 KPI Tiles matching reference */}
      <section className="relative rounded-3xl overflow-hidden border border-[#8B5CF6]/35 bg-[#080D1F] p-5 sm:p-7 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.85)]">
        <SectionBackdrop section="home" variant="banner" />

        <div className="relative z-10 space-y-5">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
            {/* Keep visual hiker clear on the start side on large screens; show greeting on end/center */}
            <div className="hidden lg:block w-36 shrink-0" aria-hidden="true" />

            <div className="flex-1 min-w-0 space-y-2">
              <h1 className="font-display text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-[#F8FAFC] via-[#E9D5FF] to-[#C4B5FD]">
                {t({
                  en: `Welcome back, ${profile.displayName.split(' ')[0]}!`,
                  ar: `أهلاً بعودتك، ${profile.displayName.split(' ')[0]}!`,
                  fr: `Bon retour, ${profile.displayName.split(' ')[0]} !`,
                  es: `¡Bienvenido de nuevo, ${profile.displayName.split(' ')[0]}!`,
                  de: `Willkommen zurück, ${profile.displayName.split(' ')[0]}!`,
                  tr: `Tekrar hoş geldin, ${profile.displayName.split(' ')[0]}!`,
                })}
              </h1>
              <p className="text-xs sm:text-sm text-[#D1D5DB] leading-relaxed max-w-xl">
                {profile.xp === 0 && profile.completedQuestIds.length === 0
                  ? t({
                      en: 'Start your skill assessment or pick a starter quest to earn your first XP.',
                      ar: 'ابدأ تقييم المهارات أو اختر مهمة بداية لتكسب أولى نقاط الخبرة.',
                      fr: 'Lancez votre évaluation ou choisissez une quête pour gagner vos premiers XP.',
                      es: 'Inicia tu evaluación o elige una misión inicial para ganar tus primeros XP.',
                      de: 'Starte deine Skill-Bewertung oder wähle eine erste Quest für deine ersten XP.',
                      tr: 'İlk XP puanlarını kazanmak için değerlendirmeyi başlat veya bir görev seç.',
                    })
                  : t({
                      en: "Keep going! You're one quest closer to your next rank milestone.",
                      ar: 'واصل التعلّم وطوّر مهاراتك خطوة بخطوة نحو أهدافك.',
                      fr: 'Continuez ! Vous êtes à une quête du prochain palier.',
                      es: '¡Sigue así! Estás a una misión de tu próximo rango.',
                      de: 'Weiter so! Nur noch eine Quest bis zum nächsten Meilenstein.',
                      tr: 'Devam et! Bir sonraki rütbe hedefine bir adım daha yakınsın.',
                    })}
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => navigate('quest-detail', { questId: dailyQuest.id })}
                  className="sq-btn-lime min-h-[44px] px-5 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5 fill-current shrink-0 rtl:rotate-180" aria-hidden="true" />
                  <span>{ui.common.continueLearning}</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('assessment')}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-white/20 bg-[#0A1024]/80 hover:border-[#8B5CF6]/60 text-xs sm:text-sm font-semibold text-[#F3F4F6] inline-flex items-center gap-2 whitespace-nowrap shrink-0 backdrop-blur-md transition-colors"
                >
                  <img
                    src={AISTUDIO_ASSET_PATHS.layers}
                    alt=""
                    aria-hidden="true"
                    className="w-4 h-4 object-contain shrink-0"
                  />
                  <span>
                    {profile.assessmentResult
                      ? t({
                          en: 'Recalibrate Path',
                          ar: 'إعادة ضبط المسار',
                          fr: 'Recalibrer le parcours',
                          es: 'Recalibrar ruta',
                          de: 'Pfad neu kalibrieren',
                          tr: 'Yolu Yeniden Kalibre Et',
                        })
                      : ui.nav.assessment}
                  </span>
                </button>
              </div>
            </div>

            {/* 3D Emblem Glass Frame on top-end */}
            <div className="hidden sm:flex w-20 h-20 md:w-24 md:h-24 rounded-2xl border border-[#8B5CF6]/55 bg-[#121633]/85 backdrop-blur-md items-center justify-center shadow-[0_0_32px_rgba(139,92,246,0.4)] shrink-0">
              <img
                src={AISTUDIO_ASSET_PATHS.emblemS}
                alt=""
                aria-hidden="true"
                className="w-14 h-14 md:w-16 md:h-16 object-contain drop-shadow-[0_6px_16px_rgba(139,92,246,0.6)]"
              />
            </div>
          </div>

          {/* 4-Tile KPI Bar matching reference order */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-white/12 items-stretch">
            <button
              type="button"
              onClick={() => navigate('quests')}
              className="rounded-2xl bg-[#070B18]/85 border border-[#8B5CF6]/30 hover:border-[#C4B5FD]/65 px-3.5 py-3 flex items-center gap-3 text-start transition-colors"
            >
              <img
                src={AISTUDIO_ASSET_PATHS.target}
                alt=""
                aria-hidden="true"
                className="w-9 h-9 object-contain shrink-0 drop-shadow-[0_4px_12px_rgba(139,92,246,0.45)]"
              />
              <div className="min-w-0">
                <p className="text-[11px] text-[#9CA3AF] truncate">
                  {t({
                    en: 'Active Quests',
                    ar: 'المهام المفتوحة',
                    fr: 'Quêtes actives',
                    es: 'Misiones activas',
                    de: 'Aktive Quests',
                    tr: 'Aktif Görevler',
                  })}
                </p>
                <p className="font-mono-num text-base sm:text-lg font-extrabold text-[#F8FAFC] tabular-nums">
                  {activeQuestsCount}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate('levels')}
              className="rounded-2xl bg-[#070B18]/85 border border-[#8B5CF6]/30 hover:border-[#FBBF24]/60 px-3.5 py-3 flex items-center gap-3 text-start transition-colors"
            >
              <img
                src={AISTUDIO_ASSET_PATHS.crown}
                alt=""
                aria-hidden="true"
                className="w-9 h-9 object-contain shrink-0 drop-shadow-[0_4px_12px_rgba(251,191,36,0.45)]"
              />
              <div className="min-w-0">
                <p className="text-[11px] text-[#9CA3AF] truncate">
                  {t({
                    en: 'Current Level',
                    ar: 'المستوى',
                    fr: 'Niveau actuel',
                    es: 'Nivel actual',
                    de: 'Aktuelles Level',
                    tr: 'Mevcut Seviye',
                  })}
                </p>
                <p className="font-mono-num text-sm sm:text-base font-extrabold text-[#F8FAFC] tabular-nums truncate">
                  Lv. {levelInfo.level} · {localizedRank.label}
                </p>
              </div>
            </button>

            <div className="rounded-2xl bg-[#070B18]/85 border border-[#B6F36A]/30 px-3.5 py-3 flex items-center gap-3">
              <img
                src={AISTUDIO_ASSET_PATHS.layers}
                alt=""
                aria-hidden="true"
                className="w-9 h-9 object-contain shrink-0 drop-shadow-[0_4px_12px_rgba(139,92,246,0.45)]"
              />
              <div className="min-w-0">
                <p className="text-[11px] text-[#9CA3AF] truncate">
                  {t({
                    en: 'Total XP',
                    ar: 'إجمالي النقاط',
                    fr: 'XP Total',
                    es: 'XP Total',
                    de: 'Gesamt-XP',
                    tr: 'Toplam XP',
                  })}
                </p>
                <p className="font-mono-num text-base sm:text-lg font-extrabold text-[#B6F36A] tabular-nums" dir="ltr">
                  {profile.xp.toLocaleString()} XP
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDailyCheckInModalOpen(true)}
              className="rounded-2xl bg-[#070B18]/85 border border-[#F59E0B]/35 hover:border-[#FBBF24]/70 px-3.5 py-3 flex items-center gap-3 text-start transition-colors"
            >
              <img
                src={AISTUDIO_ASSET_PATHS.flame}
                alt=""
                aria-hidden="true"
                className="w-9 h-9 object-contain shrink-0 drop-shadow-[0_4px_12px_rgba(251,146,60,0.5)]"
              />
              <div className="min-w-0">
                <p className="text-[11px] text-[#9CA3AF] truncate">{ui.checkIn.streakDaysLabel}</p>
                <p className="font-mono-num text-base sm:text-lg font-extrabold text-[#FDE68A] tabular-nums">
                  {profile.streakDays} {ui.common.days}
                </p>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* Full-Width Calendar-Synced Daily Check-In Streak Card */}
      <StreakRewardsCard
        streakDays={profile.streakDays}
        weeklyDays={profile.weeklyDays}
        hasClaimedToday={hasClaimedDailyToday}
        onClaimDaily={claimDailyReward}
      />

      {/* Two-Column Row 1: Daily Quest Spotlight + Mining ("تعدين") */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6 flex flex-col [&>*]:flex-1">
          <DailyQuestSpotlightCard
            quest={dailyQuest}
            completed={isDailyCompleted}
            checkedCount={dailyCheckedCount}
            onStart={(questId) => navigate('quest-detail', { questId })}
          />
        </div>
        <div className="lg:col-span-6 flex flex-col [&>*]:flex-1">
          <DailyMiningCard />
        </div>
      </div>

      {/* Two-Column Row 2: Pi Wallet Summary + 3 Micro-Subscription Plans */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Pi Wallet Card */}
        <section className="lg:col-span-6 rounded-2xl border border-[#8B5CF6]/35 bg-gradient-to-br from-[#121330] via-[#0B1024] to-[#080B1A] p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-[#16193A]/70 border border-[#8B5CF6]/35 flex items-center justify-center shrink-0">
              <img
                src={AISTUDIO_ASSET_PATHS.walletPi}
                alt=""
                aria-hidden="true"
                className="w-16 h-16 sm:w-20 sm:h-20 object-contain drop-shadow-[0_10px_22px_rgba(139,92,246,0.5)]"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-extrabold text-[#F8FAFC]">
                  {t({
                    en: `${piName} Wallet`,
                    ar: `محفظة ${piName}`,
                    fr: `Portefeuille ${piName}`,
                    es: `Billetera ${piName}`,
                    de: `${piName}-Wallet`,
                    tr: `${piName} Cüzdanı`,
                  })}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#38BDF8]/35 bg-[#070B18] px-2.5 py-0.5 text-[11px] font-mono-num text-[#BAE6FD] tabular-nums" dir="ltr">
                  <Sparkles className="w-3 h-3 text-[#38BDF8]" aria-hidden="true" />
                  {(profile.skillTokens ?? 0).toFixed(4)} SQT
                </span>
              </div>
              <p className="text-xs text-[#9CA3AF]">
                {t({
                  en: `Wallet deposits & withdrawals are temporarily locked until the developer payout wallet is ready. Direct ${piName} subscription payments work normally.`,
                  ar: `الإيداع والسحب مقفل مؤقتاً لحين تجهيز محفظة المطوّر. الدفع المباشر للاشتراكات عبر ${piName} متاح وشغّال بالكامل.`,
                  fr: `Dépôts et retraits temporairement verrouillés. Les paiements d’abonnement ${piName} restent actifs.`,
                  es: `Depósitos y retiros bloqueados temporalmente. Los pagos de suscripción ${piName} están activos.`,
                  de: `Ein- und Auszahlungen vorübergehend gesperrt. Direkte ${piName}-Abozahlungen aktiv.`,
                  tr: `Yatırma ve çekme geçici olarak kilitli. Doğrudan ${piName} abonelik ödemeleri aktif.`,
                })}
              </p>
              <div className="flex items-baseline gap-2 pt-1" dir="ltr">
                <span className="font-display text-3xl sm:text-4xl font-extrabold text-[#F8FAFC] tabular-nums">
                  {(profile.testPiBalance ?? 0).toFixed(4)}
                </span>
                <span className="font-mono-num text-sm sm:text-base font-bold text-[#FBBF24]">{piUnit}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => navigate('wallet', { walletTab: 'deposit' })}
              className="min-h-[42px] px-3 rounded-xl border border-amber-400/25 bg-[#070B18]/85 hover:border-amber-400/50 text-xs font-semibold text-[#D1D5DB] inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span>
                {t({
                  en: `Deposit ${piUnit} (Locked)`,
                  ar: `إيداع ${piUnit} (مقفل)`,
                  fr: `Dépôt ${piUnit} (Bloqué)`,
                  es: `Depósito ${piUnit} (Pausado)`,
                  de: `Einzahlung (Gesperrt)`,
                  tr: `Yatır (Kilitli)`,
                })}
              </span>
            </button>
            <button
              type="button"
              onClick={() => navigate('wallet', { walletTab: 'withdraw' })}
              className="min-h-[42px] px-3 rounded-xl border border-amber-400/25 bg-[#070B18]/85 hover:border-amber-400/50 text-xs font-semibold text-[#D1D5DB] inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span>
                {t({
                  en: 'Withdraw (Locked)',
                  ar: 'السحب (مقفل)',
                  fr: 'Retrait (Bloqué)',
                  es: 'Retirar (Pausado)',
                  de: 'Auszahlen (Gesperrt)',
                  tr: 'Çekim (Kilitli)',
                })}
              </span>
            </button>
          </div>
        </section>

        {/* 3 Micro-Subscription Tiers Preview Card */}
        <section className="lg:col-span-6 rounded-2xl border border-[#8B5CF6]/45 bg-gradient-to-br from-[#17183B] via-[#10132E] to-[#090D1F] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={AISTUDIO_ASSET_PATHS.crown}
                alt=""
                aria-hidden="true"
                className="w-7 h-7 object-contain drop-shadow-[0_4px_10px_rgba(251,191,36,0.5)] shrink-0"
              />
              <h2 className="font-display text-lg font-extrabold text-[#F8FAFC] truncate">
                {t({
                  en: 'Monthly Pioneer Plans',
                  ar: 'الباقات الشهرية للرواد',
                  fr: 'Plans Mensuels Pionniers',
                  es: 'Planes Mensuales Pionero',
                  de: 'Monatliche Pionier-Pläne',
                  tr: 'Aylık Öncü Paketleri',
                })}
              </h2>
            </div>
            {isSubscribed && (
              <span className="rounded-full border border-[#B6F36A]/50 bg-[#B6F36A]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#B6F36A] uppercase shrink-0">
                {isProSubscribed
                  ? 'PRO LIVE'
                  : effectiveSubscriptionTier === 'growth'
                    ? 'GROWTH'
                    : 'STARTER'}
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {SUBSCRIPTION_PLANS.map((plan) => {
              const isCurrent = effectiveSubscriptionTier === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => navigate('wallet')}
                  className={`rounded-xl border px-2.5 py-2.5 text-center transition-colors ${
                    isCurrent
                      ? 'border-[#B6F36A] bg-[#B6F36A]/12'
                      : plan.popular
                        ? 'border-[#8B5CF6]/65 bg-[#1B1942]/90 hover:border-[#A78BFA]'
                        : 'border-white/12 bg-[#080C1B]/80 hover:border-[#38BDF8]/55'
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#CBD5E1] truncate">
                    {plan.id === 'pro' ? 'Pro Live' : plan.id === 'growth' ? 'Growth' : 'Starter'}
                  </p>
                  <p className="font-display text-sm sm:text-base font-extrabold text-[#FBBF24] tabular-nums mt-0.5" dir="ltr">
                    {plan.pricePi} {piUnit}
                  </p>
                  <p className="text-[10px] text-[#9CA3AF] truncate mt-0.5">
                    +{plan.miningBoostPercent}% SQT
                  </p>
                </button>
              );
            })}
          </div>

          <ul className="space-y-1.5 text-xs text-[#E5E7EB]">
            <li className="flex items-start gap-2">
              <span className="w-4 h-4 rounded-full bg-[#B6F36A] text-[#070B18] inline-flex items-center justify-center shrink-0 mt-0.5">
                <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
              </span>
              <span>
                {t({
                  en: 'Unlock full courses beyond your 2 free starter lessons',
                  ar: 'فتح الكورسات والمسارات الـ10 بالكامل بعد الدرسين المجانيين',
                  fr: 'Débloquez tous les cours au-delà des 2 leçons gratuites',
                  es: 'Desbloquea todos los cursos más allá de tus 2 lecciones gratis',
                  de: 'Schalte alle Kurse über die 2 kostenlosen Lektionen hinaus frei',
                  tr: '2 ücretsiz dersten sonraki tüm kursların ve parkurların kilidini aç',
                })}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="w-4 h-4 rounded-full bg-[#B6F36A] text-[#070B18] inline-flex items-center justify-center shrink-0 mt-0.5">
                <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
              </span>
              <span>
                {t({
                  en: 'Real-Time Live Voice AI Tutor & HD AI slides on Pro Live (0.314 π)',
                  ar: 'تحدث صوتي حي ومباشر مع المعلم الذكي وشرائح HD في باقة 0.314 π',
                  fr: 'Tuteur vocal IA en direct et visuels HD avec Pro Live (0.314 π)',
                  es: 'Tutor de voz IA en vivo y diapositivas HD en Pro Live (0.314 π)',
                  de: 'Echtzeit-Sprachtutor & HD-Folien im Pro-Live-Plan (0.314 π)',
                  tr: 'Pro Live (0.314 π) ile canlı sesli YZ öğretmen ve HD slaytlar',
                })}
              </span>
            </li>
          </ul>

          <button
            type="button"
            onClick={() => navigate('wallet')}
            className={`w-full min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors ${
              isSubscribed
                ? 'border border-[#B6F36A]/50 bg-[#B6F36A]/15 text-[#B6F36A] hover:bg-[#B6F36A]/22'
                : 'bg-gradient-to-r from-[#FBBF24] via-[#F59E0B] to-[#FBBF24] hover:brightness-110 text-[#070B18] shadow-[0_6px_22px_rgba(245,158,11,0.35)]'
            }`}
          >
            <Link2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {isSubscribed
                ? t({
                    en: 'Manage Monthly Plan & Upgrades',
                    ar: 'إدارة أو ترقية الباقة الشهرية',
                    fr: 'Gérer ou améliorer mon forfait',
                    es: 'Administrar o mejorar plan',
                    de: 'Monatsplan verwalten / upgraden',
                    tr: 'Aboneliği Yönet / Yükselt',
                  })
                : t({
                    en: `Explore Plans (${SUBSCRIPTION_PLANS[0].pricePi}–${SUBSCRIPTION_PLANS[2].pricePi} ${piUnit})`,
                    ar: `اشترك أو قارن الباقات (${SUBSCRIPTION_PLANS[0].pricePi}–${SUBSCRIPTION_PLANS[2].pricePi} ${piUnit})`,
                    fr: `Voir les plans (${SUBSCRIPTION_PLANS[0].pricePi}–${SUBSCRIPTION_PLANS[2].pricePi} ${piUnit})`,
                    es: `Ver planes (${SUBSCRIPTION_PLANS[0].pricePi}–${SUBSCRIPTION_PLANS[2].pricePi} ${piUnit})`,
                    de: `Pläne ansehen (${SUBSCRIPTION_PLANS[0].pricePi}–${SUBSCRIPTION_PLANS[2].pricePi} ${piUnit})`,
                    tr: `Paketleri Gör (${SUBSCRIPTION_PLANS[0].pricePi}–${SUBSCRIPTION_PLANS[2].pricePi} ${piUnit})`,
                  })}
            </span>
          </button>
        </section>
      </div>

      {/* Two-Column Row 3 matching reference bottom row: Compact My Skill Map + Test-Pi Wallet History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Compact My Skill Map Card */}
        <section className="lg:col-span-6 rounded-2xl border border-[#8B5CF6]/35 bg-gradient-to-b from-[#111530] to-[#090D1F] p-5 sm:p-6 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base sm:text-lg font-bold text-[#F8FAFC] inline-flex items-center gap-2.5">
              <img
                src={AISTUDIO_ASSET_PATHS.layers}
                alt=""
                aria-hidden="true"
                className="w-6 h-6 object-contain shrink-0"
              />
              <span>{ui.views['skill-map']}</span>
            </h2>
            <button
              type="button"
              onClick={() => navigate('skill-map')}
              className="text-xs font-semibold text-[#C4B5FD] hover:text-[#B6F36A] inline-flex items-center gap-1 transition-colors"
            >
              <span>{ui.common.viewAll}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>

          <div
            onClick={() => navigate('skill-map')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigate('skill-map');
              }
            }}
            className="relative h-[250px] sm:h-[268px] w-full max-w-[380px] mx-auto flex items-center justify-center cursor-pointer group focus:outline-none"
          >
            {/* Central Compact Hexagonal Radar */}
            <svg viewBox="0 0 180 180" className="w-[152px] h-[152px] overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id={`compact-radar-${uid}`} x1="20" y1="20" x2="160" y2="160" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.6" />
                </linearGradient>
              </defs>
              {[33, 66, 100].map((ring) => (
                <polygon
                  key={ring}
                  points={compactHexRing(ring)}
                  fill="none"
                  stroke={ring === 100 ? '#A78BFA' : '#8B5CF6'}
                  strokeOpacity={ring === 100 ? 0.45 : 0.22}
                  strokeWidth={ring === 100 ? 1.4 : 1}
                />
              ))}
              {compactAxes.map((axis, i) => {
                const angle = (-90 + i * 60) * (Math.PI / 180);
                return (
                  <line
                    key={axis.id}
                    x1={compactCx}
                    y1={compactCy}
                    x2={compactCx + compactMaxR * Math.cos(angle)}
                    y2={compactCy + compactMaxR * Math.sin(angle)}
                    stroke="#A78BFA"
                    strokeOpacity="0.28"
                    strokeWidth="1"
                  />
                );
              })}
              <polygon
                points={compactDataPoly}
                fill={`url(#compact-radar-${uid})`}
                stroke="#DDD6FE"
                strokeWidth="1.8"
              />
            </svg>

            {/* Center 3D Emblem */}
            <img
              src={AISTUDIO_ASSET_PATHS.emblemS}
              alt=""
              aria-hidden="true"
              className="absolute w-10 h-10 object-contain drop-shadow-[0_0_16px_rgba(139,92,246,0.75)] group-hover:scale-105 transition-transform"
            />

            {/* 6 Orbital Domain Nodes matching reference */}
            {[
              { idx: 0, pos: 'top-0 left-1/2 -translate-x-1/2' },
              { idx: 1, pos: 'top-[18%] right-1 sm:right-2' },
              { idx: 2, pos: 'bottom-[18%] right-1 sm:right-2' },
              { idx: 3, pos: 'bottom-0 left-1/2 -translate-x-1/2' },
              { idx: 4, pos: 'bottom-[18%] left-1 sm:left-2' },
              { idx: 5, pos: 'top-[18%] left-1 sm:left-2' },
            ].map(({ idx, pos }) => {
              const axis = compactAxes[idx];
              return (
                <div key={axis.id} className={`absolute ${pos} flex flex-col items-center text-center`}>
                  <div className="w-9 h-9 rounded-full border border-[#8B5CF6]/55 bg-[#151A38]/95 flex items-center justify-center shadow-[0_0_14px_rgba(139,92,246,0.4)]">
                    <img src={axis.iconSrc} alt="" aria-hidden="true" className="w-5 h-5 object-contain" />
                  </div>
                  <span className="mt-1 text-[10px] font-semibold text-[#E5E7EB] max-w-[82px] truncate leading-tight">
                    {axis.label}
                  </span>
                  <span className="mt-0.5 rounded-full bg-[#B6F36A] text-[#070B18] font-mono-num text-[9px] font-extrabold px-1.5 py-0.2 tabular-nums">
                    {axis.score}%
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Test-Pi Wallet History Preview Card matching reference */}
        <section className="lg:col-span-6 rounded-2xl border border-[#8B5CF6]/35 bg-gradient-to-b from-[#111530] to-[#090D1F] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
            <h2 className="font-display text-base sm:text-lg font-bold text-[#F8FAFC] inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#C4B5FD] shrink-0" aria-hidden="true" />
              <span>
                {t({
                  en: `${piName} Wallet History`,
                  ar: 'سجل عمليات المحفظة',
                  fr: 'Historique du portefeuille',
                  es: 'Historial de billetera',
                  de: 'Wallet-Verlauf',
                  tr: 'Cüzdan Geçmişi',
                })}
              </span>
            </h2>
            <button
              type="button"
              onClick={() => navigate('wallet')}
              className="font-mono-num text-xs text-[#9CA3AF] hover:text-[#B6F36A] tabular-nums transition-colors"
            >
              {walletHistory.length}{' '}
              {t({
                en: 'records',
                ar: 'سجل',
                fr: 'opérations',
                es: 'registros',
                de: 'Einträge',
                tr: 'kayıt',
              })}
            </button>
          </div>

          {walletHistory.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-6 space-y-2.5">
              <img
                src={AISTUDIO_ASSET_PATHS.docAnalytics}
                alt=""
                aria-hidden="true"
                className="w-16 h-16 object-contain opacity-75 drop-shadow-[0_6px_16px_rgba(139,92,246,0.3)]"
              />
              <p className="font-display text-sm sm:text-base font-bold text-[#F8FAFC]">
                {t({
                  en: 'No transactions yet',
                  ar: 'لا توجد معاملات بعد',
                  fr: 'Aucune transaction pour le moment',
                  es: 'Aún no hay transacciones',
                  de: 'Noch keine Transaktionen',
                  tr: 'Henüz işlem yok',
                })}
              </p>
              <p className="text-xs text-[#9CA3AF] max-w-xs leading-relaxed">
                {t({
                  en: 'Your verified deposits, plans, and withdrawals will appear here.',
                  ar: 'ستظهر هنا جميع عمليات الإيداع والاشتراكات والسحب الموثقة الخاصة بك.',
                  fr: 'Vos dépôts, abonnements et retraits apparaîtront ici.',
                  es: 'Tus depósitos, planes y retiros aparecerán aquí.',
                  de: 'Deine Einzahlungen, Pläne und Auszahlungen erscheinen hier.',
                  tr: 'Yatırma, abonelik ve çekme işlemleriniz burada görünecek.',
                })}
              </p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between gap-3">
              <div className="divide-y divide-white/10">
                {walletHistory.slice(0, 4).map((tx) => {
                  const isCredit = tx.type === 'deposit' || tx.type === 'refund';
                  return (
                    <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#F3F4F6] truncate">{tx.note}</p>
                        <p className="font-mono-num text-[11px] text-[#9CA3AF] truncate tabular-nums">
                          {formatTxType(tx.type)} · {new Date(tx.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <span
                        dir="ltr"
                        className={`font-mono-num font-bold tabular-nums shrink-0 ${
                          isCredit ? 'text-[#B6F36A]' : 'text-[#FBBF24]'
                        }`}
                      >
                        {isCredit ? '+' : '-'}
                        {Number(tx.amountPi).toFixed(4)} {piUnit}
                      </span>
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => navigate('wallet')}
                className="self-end text-xs font-semibold text-[#C4B5FD] hover:text-[#B6F36A] inline-flex items-center gap-1 transition-colors"
              >
                <span>{ui.common.viewAll}</span>
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" aria-hidden="true" />
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Level Rank Card (Balanced Companion Section) */}
      <LevelRankCard
        xp={profile.xp}
        level={levelInfo.level}
        xpIntoLevel={levelInfo.xpIntoLevel}
        xpNeededForNext={levelInfo.xpNeededForNext}
        progressPercent={levelInfo.progressPercent}
        onActionClick={() => navigate('levels')}
        actionLabel={t({
          en: 'View Rank Tiers',
          ar: 'عرض الرتب والمستويات',
          fr: 'Voir les rangs',
          es: 'Ver rangos',
          de: 'Ränge ansehen',
          tr: 'Rütbeleri Gör',
        })}
      />

      {/* Interactive My Skill Map Section */}
      <SkillMapSection />

      {/* Weekly XP Goal & My Learning Path */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 sq-card-cyan rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <GamificationIconContainer size="md" tone="purple">
                <AssetIcon name="growth-chart" size="md" glow="cyan" />
              </GamificationIconContainer>
              <div>
                <p className="text-xs text-[#9CA3AF]">
                  {t({
                    en: 'Weekly XP Target',
                    ar: 'هدف النقاط الأسبوعي',
                    fr: 'Objectif XP hebdomadaire',
                    es: 'Meta semanal de XP',
                    de: 'Wöchentliches XP-Ziel',
                    tr: 'Haftalık XP Hedefi',
                  })}
                </p>
                <p className="font-display text-xl font-bold text-[#F3F4F6] tabular-nums" dir="ltr">
                  {profile.weeklyEarnedXp.toLocaleString()} / {profile.weeklyGoalXp.toLocaleString()} XP
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <KitStatChip
                icon="calendar"
                label={`${completedDaysCount}/7 ${ui.common.days}`}
                tone="lime"
              />
              <KitCircularProgress percent={weeklyGoalPct} size={42} strokeWidth={4} />
            </div>
          </div>

          <XpProgressTrack
            variant="xp"
            percent={weeklyGoalPct}
            currentValueLabel={`${profile.weeklyEarnedXp.toLocaleString()} ${ui.common.xp}`}
            targetValueLabel={`${profile.weeklyGoalXp.toLocaleString()} ${ui.common.xp}`}
            helperLabel={
              weeklyGoalPct >= 100
                ? t({
                    en: 'Weekly XP target achieved! Keep shipping quests to climb faster.',
                    ar: 'تم تحقيق هدف XP الأسبوعي! واصل إنجاز المهام للصعود أسرع.',
                    fr: 'Objectif hebdomadaire atteint ! Continuez ainsi.',
                    es: '¡Meta semanal lograda! Sigue completando misiones.',
                    de: 'Wöchentliches XP-Ziel erreicht! Mach weiter so.',
                    tr: 'Haftalık XP hedefi tamamlandı! Daha hızlı yükselmek için devam et.',
                  })
                : t({
                    en: `${Math.max(0, profile.weeklyGoalXp - profile.weeklyEarnedXp).toLocaleString()} XP remaining for this week's target`,
                    ar: `متبقٍ ${Math.max(0, profile.weeklyGoalXp - profile.weeklyEarnedXp).toLocaleString()} نقطة لتحقيق هدف هذا الأسبوع`,
                    fr: `Plus que ${Math.max(0, profile.weeklyGoalXp - profile.weeklyEarnedXp).toLocaleString()} XP pour l’objectif`,
                    es: `Faltan ${Math.max(0, profile.weeklyGoalXp - profile.weeklyEarnedXp).toLocaleString()} XP para la meta semanal`,
                    de: `Noch ${Math.max(0, profile.weeklyGoalXp - profile.weeklyEarnedXp).toLocaleString()} XP bis zum Wochenziel`,
                    tr: `Bu haftaki hedef için ${Math.max(0, profile.weeklyGoalXp - profile.weeklyEarnedXp).toLocaleString()} XP kaldı`,
                  })
            }
          />

          <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>
              {t({
                en: `${profile.completedQuestIds.length} total quests shipped`,
                ar: `${profile.completedQuestIds.length} مهام منجزة إجمالاً`,
                fr: `${profile.completedQuestIds.length} quêtes livrées`,
                es: `${profile.completedQuestIds.length} misiones completadas`,
                de: `${profile.completedQuestIds.length} Quests abgeschlossen`,
                tr: `Toplam ${profile.completedQuestIds.length} görev tamamlandı`,
              })}
            </span>
            <button
              type="button"
              onClick={() => navigate('quests')}
              className="font-semibold text-[#C4B5FD] hover:text-[#B6F36A] inline-flex items-center gap-1 transition-colors"
            >
              <span>{ui.nav.quests}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 sq-kit-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#F3F4F6] inline-flex items-center gap-2.5">
              <AssetIcon name="learn-books" size="sm" glow="purple" />
              <span>{ui.nav.myLearning}</span>
            </h2>
            <button
              type="button"
              onClick={() => navigate('my-learning')}
              className="text-xs font-semibold text-[#C4B5FD] hover:text-[#B6F36A] transition-colors inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>{ui.common.viewAll}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>

          {enrolledPaths.length === 0 ? (
            <EmptyState
              icon={Compass}
              title={t({
                en: 'No active learning path yet',
                ar: 'لا يوجد مسار تعلّم نشط بعد',
                fr: 'Aucun parcours actif pour le moment',
                es: 'Aún no hay ruta de aprendizaje activa',
                de: 'Noch kein aktiver Lernpfad',
                tr: 'Henüz aktif öğrenme yolu yok',
              })}
              description={t({
                en: 'Take the quick calibration assessment or browse Explore Curricula to activate your first path.',
                ar: 'ابدأ تقييم المهارات السريع أو تصفح المناهج العشرة لتفعيل مسارك الأول.',
                fr: 'Passez l’évaluation rapide ou explorez les programmes pour activer votre premier parcours.',
                es: 'Realiza la evaluación rápida o explora los currículos para activar tu primera ruta.',
                de: 'Starte die kurze Bewertung oder durchstöbere die Lehrpläne für deinen ersten Pfad.',
                tr: 'İlk yolunu aktifleştirmek için hızlı değerlendirmeyi çöz veya müfredatları incele.',
              })}
              actionLabel={ui.nav.assessment}
              onAction={() => navigate('assessment')}
              secondaryLabel={ui.nav.exploreSkills}
              onSecondaryAction={() => navigate('explore')}
            />
          ) : (
            <div className="space-y-3">
              {enrolledPaths.map((rawPath) => {
                const path = getLocalizedLearningPath(rawPath, preferredLanguage);
                const cat = localizedCategories.find((c) => c.id === path.categoryId);
                const assetName = getCategoryAssetName(path.categoryId);
                const doneCount = path.questIds.filter((qid) =>
                  profile.completedQuestIds.includes(qid)
                ).length;
                const pct = Math.round((doneCount / Math.max(1, path.questIds.length)) * 100);
                const nextQuestId =
                  path.questIds.find((qid) => !profile.completedQuestIds.includes(qid)) ??
                  path.questIds[0];

                return (
                  <button
                    key={path.id}
                    type="button"
                    onClick={() => navigate('quest-detail', { questId: nextQuestId })}
                    className="w-full text-start rounded-xl border border-[#8B5CF6]/25 bg-[#0D1222]/85 hover:border-[#C4B5FD]/60 p-4 flex items-center gap-4 transition-all group"
                  >
                    <GamificationIconContainer size="md" tone={pct >= 100 ? 'lime' : 'purple'}>
                      <AssetIcon name={assetName} size="md" glow={pct >= 100 ? 'lime' : 'purple'} />
                    </GamificationIconContainer>
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-display text-sm md:text-base font-bold text-[#F3F4F6] group-hover:text-[#B6F36A] transition-colors truncate">
                            {path.title}
                          </h3>
                          <p className="text-xs text-[#9CA3AF] tabular-nums">
                            {cat?.shortName} · {doneCount} / {path.questIds.length}{' '}
                            {t({
                              en: 'Modules',
                              ar: 'وحدات',
                              fr: 'Modules',
                              es: 'Módulos',
                              de: 'Module',
                              tr: 'Modül',
                            })}
                          </p>
                        </div>
                        <KitCircularProgress percent={pct} size={38} strokeWidth={3.5} />
                      </div>
                      <XpProgressTrack variant="compact" percent={pct} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Skills Being Developed + Recent Collectible Achievements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 sq-card-cyan rounded-2xl p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-display text-lg font-bold text-[#F3F4F6] inline-flex items-center gap-2.5">
              <AssetIcon name="project-layers" size="sm" glow="cyan" />
              <span>
                {t({
                  en: 'Skills Being Developed',
                  ar: 'المهارات قيد التطوير',
                  fr: 'Compétences en développement',
                  es: 'Habilidades en desarrollo',
                  de: 'Skills in Entwicklung',
                  tr: 'Geliştirilen Beceriler',
                })}
              </span>
            </h2>
            <button
              type="button"
              onClick={() => navigate('explore')}
              className="text-xs font-medium text-[#38BDF8] hover:text-[#B6F36A] transition-colors"
            >
              {ui.nav.exploreSkills}
            </button>
          </div>

          {profile.skillsProgress.length === 0 ? (
            <p className="text-sm text-[#9CA3AF] leading-relaxed">
              {t({
                en: 'Complete your first quest to unlock live skill proficiency tracking across career domains.',
                ar: 'أكمل أول مهمة لفتح تتبع مستوى إتقانك الفعلي عبر مختلف المجالات.',
                fr: 'Terminez votre première quête pour suivre votre maîtrise en direct.',
                es: 'Completa tu primera misión para activar el seguimiento de habilidades.',
                de: 'Schließe deine erste Quest ab, um dein Skill-Tracking freizuschalten.',
                tr: 'Beceri takibini açmak için ilk görevini tamamla.',
              })}
            </p>
          ) : (
            <div className="space-y-4">
              {profile.skillsProgress.map((skill) => {
                const assetName = getCategoryAssetName(skill.categoryId);
                return (
                  <div key={skill.skillName} className="flex items-center gap-3">
                    <GamificationIconContainer size="sm" tone="purple">
                      <AssetIcon name={assetName} size="sm" glow="cyan" />
                    </GamificationIconContainer>
                    <div className="flex-1 min-w-0">
                      <XpProgressTrack
                        variant="compact"
                        percent={skill.proficiency}
                        currentValueLabel={skill.skillName}
                        targetValueLabel={`${skill.proficiency}% · ${skill.questsCompleted} ${ui.common.questsLabel}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 sq-card-gold rounded-2xl p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-display text-lg font-bold text-[#F3F4F6] inline-flex items-center gap-2.5">
              <AssetIcon name="trophy-laurel" size="sm" glow="gold" />
              <span>
                {t({
                  en: 'Recent Achievements',
                  ar: 'أحدث الأوسمة والإنجازات',
                  fr: 'Succès récents',
                  es: 'Logros recientes',
                  de: 'Neueste Erfolge',
                  tr: 'Son Başarımlar',
                })}
              </span>
            </h2>
            <button
              type="button"
              onClick={() => navigate('achievements')}
              className="text-xs font-medium text-[#C4B5FD] hover:text-[#F3F4F6] transition-colors"
            >
              {ui.common.viewAll} ({profile.unlockedAchievementIds.length}/{ACHIEVEMENTS.length})
            </button>
          </div>

          {recentAchievements.length === 0 ? (
            <div className="flex items-start gap-3.5 text-sm text-[#9CA3AF]">
              <GamificationIconContainer size="md" tone="purple">
                <AssetIcon name="badge-ribbon" size="md" glow="purple" />
              </GamificationIconContainer>
              <p className="leading-relaxed">
                {t({
                  en: 'No milestones unlocked yet. Complete the skill calibration or ship your first quest deliverable to earn your initial collectible badge.',
                  ar: 'لم تفتح أي أوسمة بعد. أكمل تقييم المهارات أو سلّم أول مهمة لربح وسامك الأول.',
                  fr: 'Aucun succès débloqué pour l’instant. Complétez l’évaluation ou une quête pour obtenir votre premier badge.',
                  es: 'Aún no hay logros. Completa la evaluación o tu primera misión para ganar tu primera insignia.',
                  de: 'Noch keine Meilensteine freigeschaltet. Schließe die Bewertung oder erste Quest ab.',
                  tr: 'Henüz rozet açılmadı. İlk rozetini kazanmak için değerlendirmeyi veya ilk görevini tamamla.',
                })}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentAchievements.map((ach) => (
                <AchievementBadge key={ach.id} achievement={ach} unlocked={true} compact />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
