import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  ACHIEVEMENTS,
  calculateLevelInfo,
  computeAssessmentRecommendation,
  getInitialProfile,
  getLocalizedAchievement,
  getLocalizedLearningPath,
  getLocalizedQuest,
  LEARNING_PATHS,
  QUESTS,
  SKILL_CATEGORIES,
  SPECIAL_REWARD_MILESTONES,
} from '../data/catalog';
import {
  getContinueLessonForSubSkill,
  getLocalizedSubSkill,
  getSubSkillById,
  SUB_SKILLS,
} from '../data/taxonomy';
import { normalizeLearningLanguage, translateTriOrMulti } from '../lib/languages';
import {
  canUseLiveVoiceTutor,
  canUseUnlimitedAiMentor,
  FREE_AI_PREVIEW_LIMIT,
  getEffectiveSubscriptionTier,
  getMiningBoostPercentForSubscription,
  getSubscriptionPlan,
  getXpMultiplierForSubscription,
  isLessonUnlocked,
  isSubSkillUnlocked,
} from '../lib/subscriptions';
import { stopAllVoiceAudio } from '../services/voiceAudioEngine';
import { deriveLearningMemorySummary } from '../services/aiTutorService';
import {
  addNotificationToFirestore,
  ensureFirestoreUserProfile,
  type FirestoreNotificationDoc,
  markNotificationReadInFirestore,
  recordCheckInToFirestore,
  subscribeUserNotifications,
  syncLearnerProfileToFirestore,
} from '../services/firestoreSync';
import {
  playCheckInSound,
  playRewardChime,
  playStreakRepairSound,
} from '../services/gameSoundEffects';
import { normalizeStoredProfile, storageRepository } from '../services/storageRepository';
import {
  AiStudioLaunchIntent,
  AssessmentAnswers,
  AssessmentResult,
  LearnerProfile,
  LearningLanguage,
  LearningMemoryState,
  LevelUpEvent,
  MonthlySubscriptionState,
  PortfolioProject,
  QuestSubmissionInput,
  SkillCategoryId,
  SubscriptionTierId,
  TokenTransaction,
  ViewRoute,
  WalletTransaction,
  WeeklyDayProgress,
} from '../types/skillquest';

export const MINING_CYCLE_MS = 24 * 60 * 60 * 1000;
const PI_SESSION_STORAGE_KEY = 'sq_pi_session_token_v1';
const FREE_AI_TURNS_STORAGE_KEY = 'sq_free_ai_turns_used_v1';

export interface MiningYieldBreakdown {
  base: number;
  levelBonus: number;
  streakBonus: number;
  lessonsBonus: number;
  tierBonus: number;
  total: number;
}

export interface ToastMessage {
  id: number;
  title: string;
  description?: string;
  tone: 'success' | 'info' | 'warning';
}

export type WalletTabOption = 'deposit' | 'withdraw';

interface NavigateOptions {
  questId?: string;
  categoryFilter?: SkillCategoryId | 'all';
  subSkillId?: string;
  lessonId?: string;
  courseId?: string;
  walletTab?: WalletTabOption;
}

interface PiCloudSession {
  uid: string;
  username: string;
  sessionToken?: string | null;
}

interface SkillQuestContextValue {
  currentView: ViewRoute;
  selectedQuestId: string;
  selectedSubSkillId: string;
  selectedCourseId: string;
  selectedLessonId: string | null;
  selectedWalletTab: WalletTabOption;
  setSelectedWalletTab: (tab: WalletTabOption) => void;
  exploreCategoryFilter: SkillCategoryId | 'all';
  profile: LearnerProfile;
  levelInfo: ReturnType<typeof calculateLevelInfo>;
  toast: ToastMessage | null;
  levelUpEvent: LevelUpEvent | null;
  todayDateKey: string;
  hasClaimedDailyToday: boolean;
  hasMinedToday: boolean;
  isMiningActive: boolean;
  isMiningReadyToClaim: boolean;
  miningTimeRemainingMs: number;
  miningYieldBreakdown: MiningYieldBreakdown;
  learningMemory: LearningMemoryState;
  aiStudioLaunchIntent: AiStudioLaunchIntent | null;
  preferredLanguage: LearningLanguage;
  setPreferredLanguage: (lang: LearningLanguage) => void;
  isLessonTheaterActive: boolean;
  setLessonTheaterActive: (active: boolean) => void;
  cloudNotifications: FirestoreNotificationDoc[];
  markCloudNotificationRead: (notifId: string) => void;
  dailyCheckInModalOpen: boolean;
  setDailyCheckInModalOpen: (open: boolean) => void;
  navigate: (view: ViewRoute, options?: NavigateOptions) => void;
  openSubSkillLesson: (subSkillId: string, lessonId?: string) => void;
  openCourse: (courseId: string, lessonId?: string, autoLaunchTheater?: boolean) => void;
  autoLaunchCourseTheater: boolean;
  setAutoLaunchCourseTheater: (launch: boolean) => void;
  grantCurriculumXp: (xpAmount: number, sqtAmount: number, sourceLabel: string, lessonIdCompleted?: string) => void;
  openAiStudio: (intent?: AiStudioLaunchIntent) => void;
  clearAiStudioLaunchIntent: () => void;
  applyTutorMemoryUpdate: (update: {
    understoodTopic?: string;
    gapTopic?: string;
    recommendedNext?: string;
    coachSummary?: string;
  }) => void;
  markTopicUnderstood: (topic: string) => void;
  flagTopicForReview: (topic: string) => void;
  addLearningGoal: (goal: string) => void;
  removeLearningGoal: (goal: string) => void;
  hasCompletedOnboarding: boolean;
  markOnboardingCompleted: () => void;
  setExploreCategoryFilter: (cat: SkillCategoryId | 'all') => void;
  enrollInPath: (pathId: string) => void;
  selectCurriculumAndStart: (categoryId: SkillCategoryId) => void;
  completeLesson: (
    subSkillId: string,
    lessonId: string,
    xpReward: number,
    quizScore?: number
  ) => void;
  saveLessonSessionProgress: (
    subSkillId: string,
    lessonId: string,
    sessionIndex: number
  ) => void;
  saveLessonEvaluationScore: (
    subSkillId: string,
    lessonId: string,
    score: number
  ) => void;
  linkPiAccountHandle: (piUsername: string) => void;
  hydratePiCloudAccount: (
    piUser: { uid: string; username: string },
    sessionToken?: string | null
  ) => Promise<void>;
  clearPiCloudAccount: () => void;
  toggleQuestRequirement: (questId: string, reqId: string) => void;
  submitQuestProject: (questId: string, input: QuestSubmissionInput) => Promise<PortfolioProject>;
  completeAssessment: (answers: AssessmentAnswers) => AssessmentResult;
  claimDailyReward: () => void;
  startMiningSession: () => void;
  claimDailyMining: (adId?: string) => void;
  repairMissedDay: (dayIndex: number, adId?: string) => void;
  claimAdBonusXp: (adId: string) => void;
  remainingDailyAdBonuses: number;
  claimSpecialReward: (threshold: number) => void;
  activeSubscription: MonthlySubscriptionState | null;
  effectiveSubscriptionTier: SubscriptionTierId;
  isSubscribed: boolean;
  isProSubscribed: boolean;
  canAccessLiveVoice: boolean;
  canAccessFullAi: boolean;
  freeAiTurnsRemaining: number;
  consumeFreeAiTurn: () => boolean;
  starterSubSkillId: string;
  isSubSkillAccessible: (subSkillId: string, categoryId?: string) => boolean;
  isLessonAccessible: (
    subSkillId: string,
    categoryId: string | undefined,
    lessonOrder: number
  ) => boolean;
  savePiWalletAddress: (address: string) => void;
  depositTestPi: (
    amount: number,
    method: 'pi_sdk',
    note?: string,
    paymentId?: string,
    txid?: string
  ) => boolean;
  withdrawTestPi: (
    amount: number,
    recipientAddress?: string,
    note?: string,
    sessionToken?: string | null
  ) => Promise<boolean>;
  activateSubscriptionTier: (
    tierId: Exclude<SubscriptionTierId, 'free'>,
    paymentMethod: 'pi_sdk' | 'pi_wallet',
    paymentId?: string
  ) => boolean;
  cancelMonthlySubscription: () => void;
  dismissLevelUp: () => void;
  dismissToast: () => void;
  showToast: (title: string, description?: string, tone?: ToastMessage['tone']) => void;
}

const SkillQuestContext = createContext<SkillQuestContextValue | null>(null);

function round4(val: number): number {
  return Math.max(0, Math.round(val * 10000) / 10000);
}

function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const WEEK_DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

function getCurrentWeekDateKeys(reference: Date = new Date()): string[] {
  const d = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate());
  const jsDay = d.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMonday);

  return WEEK_DAY_LABELS.map((_, idx) => {
    const slotDate = new Date(monday);
    slotDate.setDate(monday.getDate() + idx);
    return getLocalDateKey(slotDate);
  });
}

function reconcileWeeklyCalendar(
  weeklyDays: WeeklyDayProgress[] | undefined,
  lastDailyClaimDate?: string
): WeeklyDayProgress[] {
  const todayKey = getLocalDateKey();
  const weekKeys = getCurrentWeekDateKeys();
  const existingList = Array.isArray(weeklyDays) ? weeklyDays : [];

  return WEEK_DAY_LABELS.map((label, idx) => {
    const dateKey = weekKeys[idx];
    const matchedByDate = existingList.find((d) => d?.dateKey === dateKey);
    let completed = false;
    let minutes = 0;
    let prevStatus: WeeklyDayProgress['status'] | undefined;

    if (matchedByDate) {
      completed = Boolean(matchedByDate.completed);
      minutes = typeof matchedByDate.minutes === 'number' ? matchedByDate.minutes : 0;
      prevStatus = matchedByDate.status;
    } else if (lastDailyClaimDate === dateKey) {
      completed = true;
      minutes = 30;
      prevStatus = 'claimed';
    }

    let status: WeeklyDayProgress['status'];
    if (completed) {
      status = prevStatus === 'repaired' ? 'repaired' : 'claimed';
    } else if (dateKey < todayKey) {
      status = 'missed';
    } else {
      status = 'upcoming';
    }

    return {
      day: label,
      dateKey,
      status,
      minutes: completed ? Math.max(25, minutes || 30) : 0,
      completed,
    };
  });
}

function isDefaultNameOrHandle(profile: LearnerProfile): boolean {
  const name = profile.displayName?.trim() || '';
  const handle = profile.handle?.trim() || '';
  return (
    !name ||
    name === 'SkillQuest Learner' ||
    !handle ||
    handle === 'learner'
  );
}

function mergeProfilesPreferProgress(
  localProfile: LearnerProfile,
  cloudProfile: LearnerProfile
): LearnerProfile {
  const localNorm = normalizeStoredProfile(localProfile);
  const cloudNorm = normalizeStoredProfile(cloudProfile);

  const cloudScores = cloudNorm.lessonQuizScores ?? {};
  const localScores = localNorm.lessonQuizScores ?? {};
  const mergedScores: Record<string, number> = { ...cloudScores };
  for (const [k, v] of Object.entries(localScores)) {
    mergedScores[k] = k in mergedScores ? Math.max(mergedScores[k], v) : v;
  }

  const cloudSessions = cloudNorm.lessonSessionProgress ?? {};
  const localSessions = localNorm.lessonSessionProgress ?? {};
  const mergedSessions: Record<string, number> = { ...cloudSessions };
  for (const [k, v] of Object.entries(localSessions)) {
    mergedSessions[k] = k in mergedSessions ? Math.max(mergedSessions[k], v) : v;
  }

  const walletById = new Map<string, WalletTransaction>();
  for (const tx of [...(localNorm.walletHistory ?? []), ...(cloudNorm.walletHistory ?? [])]) {
    if (!walletById.has(tx.id)) walletById.set(tx.id, tx);
  }
  const tokenById = new Map<string, TokenTransaction>();
  for (const tx of [...(localNorm.tokenHistory ?? []), ...(cloudNorm.tokenHistory ?? [])]) {
    if (!tokenById.has(tx.id)) tokenById.set(tx.id, tx);
  }
  const projectById = new Map<string, PortfolioProject>();
  for (const proj of [...(localNorm.portfolioProjects ?? []), ...(cloudNorm.portfolioProjects ?? [])]) {
    if (!projectById.has(proj.id)) projectById.set(proj.id, proj);
  }

  const mergedChecklist: Record<string, string[]> = { ...(cloudNorm.questChecklist ?? {}) };
  for (const [qid, reqs] of Object.entries(localNorm.questChecklist ?? {})) {
    mergedChecklist[qid] = Array.from(new Set([...(mergedChecklist[qid] ?? []), ...reqs]));
  }

  const mergedSub = (() => {
    const a = localNorm.subscription;
    const b = cloudNorm.subscription;
    if (a && b) {
      return Date.parse(a.expiresAt) >= Date.parse(b.expiresAt) ? a : b;
    }
    return a ?? b ?? null;
  })();

  const localMiningEnd = Date.parse(localNorm.miningSessionEndsAt || '');
  const cloudMiningEnd = Date.parse(cloudNorm.miningSessionEndsAt || '');
  const useLocalMining =
    Number.isFinite(localMiningEnd) &&
    (!Number.isFinite(cloudMiningEnd) || localMiningEnd >= cloudMiningEnd);

  const lastDaily =
    [localNorm.lastDailyClaimDate || '', cloudNorm.lastDailyClaimDate || ''].sort().pop() || undefined;
  const rawMergedWeekly =
    (cloudNorm.weeklyDays?.length ?? 0) > 0 && lastDaily === cloudNorm.lastDailyClaimDate
      ? cloudNorm.weeklyDays
      : localNorm.weeklyDays;

  return {
    ...cloudNorm,
    ...localNorm,
    displayName:
      !isDefaultNameOrHandle(cloudNorm)
        ? cloudNorm.displayName
        : localNorm.displayName,
    handle:
      cloudNorm.handle && cloudNorm.handle !== 'learner'
        ? cloudNorm.handle
        : localNorm.handle,
    xp: Math.max(localNorm.xp, cloudNorm.xp),
    skillTokens: Math.max(localNorm.skillTokens ?? 0, cloudNorm.skillTokens ?? 0),
    miningStreakDays: Math.max(localNorm.miningStreakDays ?? 0, cloudNorm.miningStreakDays ?? 0),
    lastMiningClaimDate:
      [localNorm.lastMiningClaimDate || '', cloudNorm.lastMiningClaimDate || ''].sort().pop() ||
      undefined,
    miningSessionStartedAt: useLocalMining
      ? localNorm.miningSessionStartedAt ?? null
      : cloudNorm.miningSessionStartedAt ?? null,
    miningSessionEndsAt: useLocalMining
      ? localNorm.miningSessionEndsAt ?? null
      : cloudNorm.miningSessionEndsAt ?? null,
    miningPowerLevel: Math.max(localNorm.miningPowerLevel ?? 1, cloudNorm.miningPowerLevel ?? 1),
    tokenHistory: Array.from(tokenById.values())
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 50),
    testPiBalance: Math.max(localNorm.testPiBalance ?? 0, cloudNorm.testPiBalance ?? 0),
    piWalletAddress: localNorm.piWalletAddress || cloudNorm.piWalletAddress || '',
    walletHistory: Array.from(walletById.values())
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 50),
    subscription: mergedSub,
    streakDays: Math.max(localNorm.streakDays, cloudNorm.streakDays),
    repairedDaysCount: Math.max(localNorm.repairedDaysCount ?? 0, cloudNorm.repairedDaysCount ?? 0),
    lastDailyClaimDate: lastDaily,
    weeklyEarnedXp: Math.max(localNorm.weeklyEarnedXp, cloudNorm.weeklyEarnedXp),
    weeklyGoalXp: cloudNorm.assessmentResult ? cloudNorm.weeklyGoalXp : localNorm.weeklyGoalXp,
    weeklyDays: reconcileWeeklyCalendar(rawMergedWeekly, lastDaily),
    enrolledPathIds: Array.from(new Set([...(cloudNorm.enrolledPathIds ?? []), ...(localNorm.enrolledPathIds ?? [])])),
    completedQuestIds: Array.from(new Set([...(cloudNorm.completedQuestIds ?? []), ...(localNorm.completedQuestIds ?? [])])),
    completedLessonIds: Array.from(new Set([...(cloudNorm.completedLessonIds ?? []), ...(localNorm.completedLessonIds ?? [])])),
    lessonQuizScores: mergedScores,
    lessonSessionProgress: mergedSessions,
    lastLessonBySubSkill: { ...(cloudNorm.lastLessonBySubSkill ?? {}), ...(localNorm.lastLessonBySubSkill ?? {}) },
    questChecklist: mergedChecklist,
    portfolioProjects: Array.from(projectById.values()).slice(0, 40),
    unlockedAchievementIds: Array.from(
      new Set([...(cloudNorm.unlockedAchievementIds ?? []), ...(localNorm.unlockedAchievementIds ?? [])])
    ),
    claimedRewardMilestones: Array.from(
      new Set([...(cloudNorm.claimedRewardMilestones ?? []), ...(localNorm.claimedRewardMilestones ?? [])])
    ),
    skillsProgress:
      (cloudNorm.skillsProgress?.length ?? 0) >= (localNorm.skillsProgress?.length ?? 0)
        ? cloudNorm.skillsProgress
        : localNorm.skillsProgress,
    assessmentResult: localNorm.assessmentResult ?? cloudNorm.assessmentResult ?? null,
    onboardingCompleted: Boolean(
      localNorm.onboardingCompleted ||
        cloudNorm.onboardingCompleted ||
        (cloudNorm.xp ?? 0) > 0 ||
        (localNorm.xp ?? 0) > 0
    ),
    selectedCategoryId: localNorm.selectedCategoryId || cloudNorm.selectedCategoryId,
    activeSubSkillId: localNorm.activeSubSkillId || cloudNorm.activeSubSkillId,
    preferredLanguage: normalizeLearningLanguage(localNorm.preferredLanguage ?? cloudNorm.preferredLanguage),
  };
}

function readStoredPiSessionToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(PI_SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

function evaluateUnlockedAchievements(profile: LearnerProfile): {
  unlockedIds: string[];
  newlyUnlocked: string[];
  bonusXp: number;
} {
  const existing = new Set(profile.unlockedAchievementIds);
  const next = new Set(existing);

  if (profile.assessmentResult) {
    next.add('ach-first-assessment');
  }
  if (profile.completedQuestIds.length >= 1) {
    next.add('ach-first-quest');
  }
  if (profile.enrolledPathIds.length >= 1) {
    next.add('ach-learning-enrolled');
  }
  if (profile.streakDays >= 5) {
    next.add('ach-streak-5');
  }
  if (profile.streakDays >= 10) {
    next.add('ach-streak-10');
  }

  const completedCategories = new Set(
    profile.completedQuestIds
      .map((qid) => QUESTS.find((q) => q.id === qid)?.categoryId)
      .filter(Boolean)
  );
  if (completedCategories.size >= 2) {
    next.add('ach-multi-domain');
  }
  if (profile.completedQuestIds.length >= 5) {
    next.add('ach-quest-sprint');
  }
  if (profile.portfolioProjects.length >= 3) {
    next.add('ach-portfolio-3');
  }
  if (profile.skillsProgress.some((s) => s.proficiency >= 75)) {
    next.add('ach-skill-75');
  }

  const completedAnyPath = LEARNING_PATHS.some((path) =>
    path.questIds.every((qid) => profile.completedQuestIds.includes(qid))
  );
  if (completedAnyPath) {
    next.add('ach-path-complete');
  }

  const projectedLevel = calculateLevelInfo(profile.xp).level;
  if (projectedLevel >= 5) {
    next.add('ach-level-5');
  }
  if (projectedLevel >= 6 || profile.completedQuestIds.length >= 6) {
    next.add('ach-explorer-tier');
  }

  const newlyUnlocked = Array.from(next).filter((id) => !existing.has(id));
  const bonusXp = newlyUnlocked.reduce((sum, id) => {
    const ach = ACHIEVEMENTS.find((a) => a.id === id);
    return sum + (ach?.xpBonus ?? 0);
  }, 0);

  return {
    unlockedIds: Array.from(next),
    newlyUnlocked,
    bonusXp,
  };
}

function getViewFromPathname(pathname: string): ViewRoute | null {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  if (clean === '/privacy' || clean === '/privacy-policy') return 'privacy';
  if (clean === '/terms' || clean === '/terms-of-service') return 'terms';
  return null;
}

export function SkillQuestProvider({ children }: { children: React.ReactNode }) {
  const { googleUser } = useAuth();
  const [currentView, setCurrentView] = useState<ViewRoute>(() => {
    if (typeof window === 'undefined') return 'landing';
    return getViewFromPathname(window.location.pathname) ?? 'landing';
  });
  const [selectedQuestId, setSelectedQuestId] = useState<string>(QUESTS[0].id);
  const [profile, setProfile] = useState<LearnerProfile>(() => {
    const initial = storageRepository.loadProfile('guest');
    return {
      ...initial,
      weeklyDays: reconcileWeeklyCalendar(initial.weeklyDays, initial.lastDailyClaimDate),
    };
  });
  const [selectedSubSkillId, setSelectedSubSkillId] = useState<string>(
    () => profile.activeSubSkillId ?? SUB_SKILLS[4]?.id ?? SUB_SKILLS[0].id
  );
  const [selectedCourseId, setSelectedCourseId] = useState<string>('course-python-foundations');
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [autoLaunchCourseTheater, setAutoLaunchCourseTheater] = useState<boolean>(false);
  const [selectedWalletTab, setSelectedWalletTab] = useState<WalletTabOption>('deposit');
  const [exploreCategoryFilter, setExploreCategoryFilter] = useState<SkillCategoryId | 'all'>('all');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [levelUpEvent, setLevelUpEvent] = useState<LevelUpEvent | null>(null);
  const [aiStudioLaunchIntent, setAiStudioLaunchIntent] = useState<AiStudioLaunchIntent | null>(
    null
  );
  const [isLessonTheaterActive, setLessonTheaterActive] = useState(false);
  const [cloudNotifications, setCloudNotifications] = useState<FirestoreNotificationDoc[]>([]);
  const [dailyCheckInModalOpen, setDailyCheckInModalOpen] = useState(false);
  const [freeAiTurnsUsed, setFreeAiTurnsUsed] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    try {
      const raw = window.localStorage.getItem(FREE_AI_TURNS_STORAGE_KEY);
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
    } catch {
      return 0;
    }
  });
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const firestoreHydratedUidRef = useRef<string | null>(null);
  const firestoreSyncTimerRef = useRef<number | null>(null);
  const piSessionRef = useRef<PiCloudSession | null>(null);
  const piHydratedUidRef = useRef<string | null>(null);
  const piSyncTimerRef = useRef<number | null>(null);
  const profileRef = useRef<LearnerProfile>(profile);
  profileRef.current = profile;

  const showToast = useCallback(
    (title: string, description?: string, tone: ToastMessage['tone'] = 'success') => {
      const id = Date.now();
      setToast({ id, title, description, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback(() => setToast(null), []);
  const dismissLevelUp = useCallback(() => setLevelUpEvent(null), []);

  // Reconcile weekly calendar on day transitions & tick 24h mining countdown smoothly
  useEffect(() => {
    const endsAt = profile.miningSessionEndsAt ? Date.parse(profile.miningSessionEndsAt) : NaN;
    const isRunning = Number.isFinite(endsAt) && endsAt > Date.now();
    const intervalMs = isRunning ? 1000 : 60_000;

    const timer = window.setInterval(() => {
      const currentNow = Date.now();
      setNowMs(currentNow);

      const todayKey = getLocalDateKey(new Date(currentNow));
      const curWeekly = profileRef.current.weeklyDays;
      const expectedKeys = getCurrentWeekDateKeys(new Date(currentNow));
      const needsWeekUpdate =
        !Array.isArray(curWeekly) ||
        curWeekly.length !== 7 ||
        curWeekly.some((d, idx) => d.dateKey !== expectedKeys[idx]) ||
        curWeekly.some(
          (d) => !d.completed && d.dateKey && ((d.dateKey < todayKey && d.status !== 'missed') || (d.dateKey >= todayKey && d.status === 'missed'))
        );

      if (needsWeekUpdate) {
        setProfile((prev) => {
          const reconciled = {
            ...prev,
            weeklyDays: reconcileWeeklyCalendar(prev.weeklyDays, prev.lastDailyClaimDate),
          };
          storageRepository.saveProfile(reconciled);
          return reconciled;
        });
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [profile.miningSessionEndsAt]);

  // Hydrate learner profile and live notifications from Firestore on Google Sign-In
  useEffect(() => {
    if (!googleUser || !googleUser.emailVerified) {
      firestoreHydratedUidRef.current = null;
      setCloudNotifications([]);
      if (!piSessionRef.current) {
        storageRepository.setActiveAccountKey('guest');
      }
      return;
    }

    let cancelled = false;
    const uid = googleUser.uid;
    const accountKey = `fb:${uid}`;
    storageRepository.setActiveAccountKey(accountKey);
    const baseLocalProfile = storageRepository.loadProfile(accountKey);

    const hydrate = async () => {
      try {
        const merged = await ensureFirestoreUserProfile(uid, baseLocalProfile, {
          email: googleUser.email,
          piUsername: piSessionRef.current?.username ?? null,
          authProvider: piSessionRef.current ? 'hybrid' : 'google',
        });
        if (!cancelled && merged) {
          firestoreHydratedUidRef.current = uid;
          const display = googleUser.displayName?.trim();
          const emailPrefix = googleUser.email?.split('@')[0];
          const isPlaceholder =
            !merged.displayName || merged.displayName === 'SkillQuest Learner';
          const finalProfile: LearnerProfile = {
            ...merged,
            displayName: isPlaceholder && display ? display : merged.displayName,
            handle:
              merged.handle === 'learner' && emailPrefix
                ? emailPrefix.toLowerCase().replace(/[^a-z0-9._-]/g, '') || 'learner'
                : merged.handle,
            avatarUrl: merged.avatarUrl || googleUser.photoURL || undefined,
            weeklyDays: reconcileWeeklyCalendar(merged.weeklyDays, merged.lastDailyClaimDate),
          };
          setProfile(finalProfile);
          storageRepository.saveProfile(finalProfile, accountKey);
        }
      } catch {
        if (!cancelled) {
          setProfile({
            ...baseLocalProfile,
            weeklyDays: reconcileWeeklyCalendar(
              baseLocalProfile.weeklyDays,
              baseLocalProfile.lastDailyClaimDate
            ),
          });
        }
      }
    };

    void hydrate();

    let unsubscribe = () => {};
    try {
      unsubscribe = subscribeUserNotifications(uid, (items) => {
        if (!cancelled) {
          setCloudNotifications(items);
        }
      });
    } catch {
      // Ignore subscription startup error
    }

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [googleUser]);

  // Debounced sync of profile mutations to Firestore for authenticated Google users
  useEffect(() => {
    if (!googleUser || !googleUser.emailVerified) return;
    if (firestoreHydratedUidRef.current !== googleUser.uid) return;

    if (firestoreSyncTimerRef.current) {
      window.clearTimeout(firestoreSyncTimerRef.current);
    }

    firestoreSyncTimerRef.current = window.setTimeout(() => {
      void syncLearnerProfileToFirestore(googleUser.uid, profile, {
        email: googleUser.email,
        piUsername: piSessionRef.current?.username ?? null,
        authProvider: piSessionRef.current ? 'hybrid' : 'google',
      }).catch(() => {});
    }, 650);

    return () => {
      if (firestoreSyncTimerRef.current) {
        window.clearTimeout(firestoreSyncTimerRef.current);
      }
    };
  }, [googleUser, profile]);

  // Debounced sync of profile mutations to /api/pi/profile for Pi-only signed-in Pioneers
  useEffect(() => {
    const piSession = piSessionRef.current;
    if (!piSession || googleUser?.emailVerified) return;
    if (piHydratedUidRef.current !== piSession.uid) return;

    if (piSyncTimerRef.current) {
      window.clearTimeout(piSyncTimerRef.current);
    }

    piSyncTimerRef.current = window.setTimeout(() => {
      const token = piSession.sessionToken || readStoredPiSessionToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'SkillQuest',
      };
      if (token) {
        headers['X-Pi-Session'] = token;
      }
      void fetch('/api/pi/profile', {
        method: 'PUT',
        credentials: 'include',
        headers,
        body: JSON.stringify({ profile }),
      }).catch(() => {});
    }, 700);

    return () => {
      if (piSyncTimerRef.current) {
        window.clearTimeout(piSyncTimerRef.current);
      }
    };
  }, [googleUser?.emailVerified, profile]);

  const hydratePiCloudAccount = useCallback(
    async (piUser: { uid: string; username: string }, sessionToken?: string | null) => {
      piSessionRef.current = {
        uid: piUser.uid,
        username: piUser.username,
        sessionToken: sessionToken ?? readStoredPiSessionToken(),
      };

      // When Google is already primary, bind handle cleanly and let Firestore hold combined cloud sync
      if (googleUser?.emailVerified) {
        const cleaned = piUser.username
          .trim()
          .replace(/^@+/, '')
          .toLowerCase()
          .replace(/[^a-z0-9._-]/g, '');
        if (cleaned) {
          setProfile((prev) => {
            const updated: LearnerProfile = {
              ...prev,
              handle: !prev.handle || prev.handle === 'learner' ? cleaned : prev.handle,
              displayName:
                !prev.displayName || prev.displayName === 'SkillQuest Learner'
                  ? `@${cleaned}`
                  : prev.displayName,
            };
            storageRepository.saveProfile(updated);
            return updated;
          });
        }
        return;
      }

      const accountKey = `pi:${piUser.uid}`;
      storageRepository.setActiveAccountKey(accountKey);
      const localForPi = storageRepository.loadProfile(accountKey);
      const cleaned = piUser.username
        .trim()
        .replace(/^@+/, '')
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, '');

      const withHandleLocal: LearnerProfile = {
        ...localForPi,
        handle:
          (!localForPi.handle || localForPi.handle === 'learner') && cleaned
            ? cleaned
            : localForPi.handle,
        displayName:
          (!localForPi.displayName || localForPi.displayName === 'SkillQuest Learner') && cleaned
            ? `@${cleaned}`
            : localForPi.displayName,
        weeklyDays: reconcileWeeklyCalendar(
          localForPi.weeklyDays,
          localForPi.lastDailyClaimDate
        ),
      };

      setProfile(withHandleLocal);
      storageRepository.saveProfile(withHandleLocal, accountKey);

      try {
        const token = piSessionRef.current?.sessionToken || readStoredPiSessionToken();
        const headers: Record<string, string> = {
          'X-Requested-With': 'SkillQuest',
        };
        if (token) {
          headers['X-Pi-Session'] = token;
        }
        const res = await fetch('/api/pi/profile', {
          method: 'GET',
          credentials: 'include',
          headers,
        });
        if (res.ok) {
          const data = (await res.json()) as { profile?: LearnerProfile | null };
          if (data.profile && typeof data.profile === 'object') {
            const merged = mergeProfilesPreferProgress(withHandleLocal, data.profile);
            piHydratedUidRef.current = piUser.uid;
            setProfile(merged);
            storageRepository.saveProfile(merged, accountKey);
            if (merged.activeSubSkillId) {
              setSelectedSubSkillId(merged.activeSubSkillId);
            }
            return;
          }
        }
      } catch {
        // Offline or network hiccup — local partitioned snapshot stays intact
      }

      piHydratedUidRef.current = piUser.uid;
    },
    [googleUser?.emailVerified]
  );

  const clearPiCloudAccount = useCallback(() => {
    piSessionRef.current = null;
    piHydratedUidRef.current = null;
    if (piSyncTimerRef.current) {
      window.clearTimeout(piSyncTimerRef.current);
      piSyncTimerRef.current = null;
    }

    if (!googleUser?.emailVerified) {
      storageRepository.setActiveAccountKey('guest');
      const guestProfile = storageRepository.loadProfile('guest');
      setProfile({
        ...guestProfile,
        weeklyDays: reconcileWeeklyCalendar(
          guestProfile.weeklyDays,
          guestProfile.lastDailyClaimDate
        ),
      });
    }
  }, [googleUser?.emailVerified]);

  const markCloudNotificationRead = useCallback(
    (notifId: string) => {
      setCloudNotifications((prev) =>
        prev.map((n) => (n.id === notifId ? { ...n, read: true } : n))
      );
      if (googleUser?.uid && googleUser.emailVerified) {
        void markNotificationReadInFirestore(googleUser.uid, notifId).catch(() => {});
      }
    },
    [googleUser?.emailVerified, googleUser?.uid]
  );

  const persistAndSetProfile = useCallback(
    (updater: (prev: LearnerProfile) => LearnerProfile, sourceLabel?: string) => {
      setProfile((prev) => {
        const prevLevel = calculateLevelInfo(prev.xp).level;
        const updated = updater(prev);
        storageRepository.saveProfile(updated);
        const nextLevel = calculateLevelInfo(updated.xp).level;
        if (nextLevel > prevLevel && sourceLabel) {
          setLevelUpEvent({
            previousLevel: prevLevel,
            newLevel: nextLevel,
            xpGained: updated.xp - prev.xp,
            sourceLabel,
          });
          if (googleUser?.uid && googleUser.emailVerified) {
            void addNotificationToFirestore(googleUser.uid, {
              title: `Level ${nextLevel} Reached!`,
              body: `${sourceLabel} (+${updated.xp - prev.xp} XP)`,
              category: 'level_up',
              read: false,
            }).catch(() => {});
          }
        }
        return updated;
      });
    },
    [googleUser?.emailVerified, googleUser?.uid]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const pathView = getViewFromPathname(window.location.pathname);
      if (pathView) {
        setLessonTheaterActive(false);
        setCurrentView(pathView);
      } else {
        setCurrentView((prev) => (prev === 'privacy' || prev === 'terms' ? 'landing' : prev));
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((view: ViewRoute, options?: NavigateOptions) => {
    stopAllVoiceAudio(true);
    if (options?.questId) {
      setSelectedQuestId(options.questId);
    }
    if (options?.categoryFilter) {
      setExploreCategoryFilter(options.categoryFilter);
    }
    if (options?.subSkillId) {
      setSelectedSubSkillId(options.subSkillId);
    }
    if (options?.courseId) {
      setSelectedCourseId(options.courseId);
    }
    if (options?.lessonId !== undefined) {
      setSelectedLessonId(options.lessonId);
    }
    if (options?.walletTab) {
      setSelectedWalletTab(options.walletTab);
    }
    if (view !== 'sub-skill' && view !== 'course-detail') {
      setLessonTheaterActive(false);
    }
    if (typeof window !== 'undefined') {
      const search = window.location.search || '';
      const currentPathView = getViewFromPathname(window.location.pathname);
      if (view === 'privacy' && currentPathView !== 'privacy') {
        window.history.pushState({ view: 'privacy' }, '', `/privacy${search}`);
      } else if (view === 'terms' && currentPathView !== 'terms') {
        window.history.pushState({ view: 'terms' }, '', `/terms${search}`);
      } else if (view !== 'privacy' && view !== 'terms' && currentPathView) {
        window.history.pushState({ view }, '', `/${search}`);
      }
    }
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openSubSkillLesson = useCallback(
    (subSkillId: string, lessonId?: string) => {
      stopAllVoiceAudio(true);
      const targetLessonId =
        lessonId ??
        getContinueLessonForSubSkill(
          subSkillId,
          profile.completedLessonIds ?? [],
          profile.lastLessonBySubSkill ?? {}
        ).nextLesson.id;

      setSelectedSubSkillId(subSkillId);
      setSelectedLessonId(targetLessonId);
      setProfile((prev) => {
        if (
          prev.activeSubSkillId === subSkillId &&
          prev.lastLessonBySubSkill?.[subSkillId] === targetLessonId
        ) {
          return prev;
        }
        const updated: LearnerProfile = {
          ...prev,
          activeSubSkillId: subSkillId,
          lastLessonBySubSkill: {
            ...(prev.lastLessonBySubSkill ?? {}),
            [subSkillId]: targetLessonId,
          },
        };
        storageRepository.saveProfile(updated);
        return updated;
      });
      setCurrentView('sub-skill');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [profile.completedLessonIds, profile.lastLessonBySubSkill]
  );

  const openCourse = useCallback(
    (courseId: string, lessonId?: string, autoLaunchTheater = false) => {
      stopAllVoiceAudio(true);
      setSelectedCourseId(courseId || 'course-python-foundations');
      setSelectedLessonId(lessonId ?? null);
      setAutoLaunchCourseTheater(autoLaunchTheater);
      setCurrentView('course-detail');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const grantCurriculumXp = useCallback(
    (xpAmount: number, sqtAmount: number, sourceLabel: string, lessonIdCompleted?: string) => {
      const xpMult = getXpMultiplierForSubscription(
        profileRef.current.subscription?.status === 'active'
          ? profileRef.current.subscription
          : null
      );
      const awardedXp = Math.max(0, Math.round(xpAmount * xpMult));
      const awardedSqt = Math.max(0, round4(sqtAmount));

      persistAndSetProfile((prev) => {
        const prevCompleted = prev.completedLessonIds ?? [];
        const nextCompleted =
          lessonIdCompleted && !prevCompleted.includes(lessonIdCompleted)
            ? [...prevCompleted, lessonIdCompleted]
            : prevCompleted;

        const existingHistory = prev.tokenHistory ?? [];
        const nextHistory: TokenTransaction[] =
          awardedSqt > 0
            ? [
                {
                  id: `sqt-curr-${Date.now()}`,
                  amount: awardedSqt,
                  source: 'lesson' as const,
                  label: `${sourceLabel} (+${awardedSqt} SQT)`,
                  createdAt: new Date().toISOString(),
                },
                ...existingHistory,
              ].slice(0, 50)
            : existingHistory;

        const nextSkills = [...prev.skillsProgress];
        const progIdx = nextSkills.findIndex((s) => s.categoryId === 'programming-software');
        if (progIdx >= 0) {
          nextSkills[progIdx] = {
            ...nextSkills[progIdx],
            proficiency: Math.min(100, nextSkills[progIdx].proficiency + 4),
          };
        } else {
          nextSkills.push({
            skillName: 'Python Programming',
            categoryId: 'programming-software',
            proficiency: 12,
            questsCompleted: 0,
          });
        }

        const draft: LearnerProfile = {
          ...prev,
          xp: prev.xp + awardedXp,
          skillTokens: round4((prev.skillTokens ?? 0) + awardedSqt),
          tokenHistory: nextHistory,
          weeklyEarnedXp: prev.weeklyEarnedXp + awardedXp,
          streakDays: Math.max(1, prev.streakDays),
          completedLessonIds: nextCompleted,
          skillsProgress: nextSkills,
        };
        const ach = evaluateUnlockedAchievements(draft);
        return {
          ...draft,
          xp: draft.xp + ach.bonusXp,
          unlockedAchievementIds: ach.unlockedIds,
        };
      }, sourceLabel);

      if (awardedXp > 0 || awardedSqt > 0) {
        playRewardChime();
      }
    },
    [persistAndSetProfile]
  );

  const saveLessonSessionProgress = useCallback(
    (subSkillId: string, lessonId: string, sessionIndex: number) => {
      const clampedSession = Math.max(0, Math.min(99, Math.floor(sessionIndex)));
      setProfile((prev) => {
        const currentSession = prev.lessonSessionProgress?.[lessonId];
        const currentLast = prev.lastLessonBySubSkill?.[subSkillId];
        if (
          prev.activeSubSkillId === subSkillId &&
          currentLast === lessonId &&
          currentSession === clampedSession
        ) {
          return prev;
        }
        const updated: LearnerProfile = {
          ...prev,
          activeSubSkillId: subSkillId,
          lastLessonBySubSkill: {
            ...(prev.lastLessonBySubSkill ?? {}),
            [subSkillId]: lessonId,
          },
          lessonSessionProgress: {
            ...(prev.lessonSessionProgress ?? {}),
            [lessonId]: clampedSession,
          },
        };
        storageRepository.saveProfile(updated);
        return updated;
      });
    },
    []
  );

  const saveLessonEvaluationScore = useCallback(
    (subSkillId: string, lessonId: string, score: number) => {
      const cleanScore = Math.max(0, Math.min(100, Math.round(score)));
      setProfile((prev) => {
        const prevBest = prev.lessonQuizScores?.[lessonId];
        const nextScore = typeof prevBest === 'number' ? Math.max(prevBest, cleanScore) : cleanScore;
        if (prevBest === nextScore && prev.activeSubSkillId === subSkillId) {
          return prev;
        }
        const updated: LearnerProfile = {
          ...prev,
          activeSubSkillId: subSkillId,
          lessonQuizScores: {
            ...(prev.lessonQuizScores ?? {}),
            [lessonId]: nextScore,
          },
        };
        storageRepository.saveProfile(updated);
        return updated;
      });
    },
    []
  );

  const linkPiAccountHandle = useCallback((piUsername: string) => {
    const cleaned = piUsername
      .trim()
      .replace(/^@+/, '')
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');
    if (!cleaned) return;
    setProfile((prev) => {
      const hasDefaultHandle = !prev.handle || prev.handle === 'learner';
      const hasDefaultName = !prev.displayName || prev.displayName === 'SkillQuest Learner';
      if (!hasDefaultHandle && !hasDefaultName) return prev;
      const updated: LearnerProfile = {
        ...prev,
        handle: hasDefaultHandle ? cleaned : prev.handle,
        displayName: hasDefaultName ? `@${cleaned}` : prev.displayName,
      };
      storageRepository.saveProfile(updated);
      return updated;
    });
  }, []);

  const openAiStudio = useCallback((intent?: AiStudioLaunchIntent) => {
    stopAllVoiceAudio(true);
    if (intent?.subSkillId) {
      setSelectedSubSkillId(intent.subSkillId);
    }
    if (intent?.lessonId !== undefined) {
      setSelectedLessonId(intent.lessonId);
    }
    setAiStudioLaunchIntent(intent ?? null);
    setCurrentView('ai-studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const clearAiStudioLaunchIntent = useCallback(() => {
    setAiStudioLaunchIntent(null);
  }, []);

  const preferredLanguage: LearningLanguage = normalizeLearningLanguage(profile.preferredLanguage);

  const setPreferredLanguage = useCallback(
    (lang: LearningLanguage) => {
      const cleanLang = normalizeLearningLanguage(lang);
      persistAndSetProfile((prev) => ({
        ...prev,
        preferredLanguage: cleanLang,
      }));
    },
    [persistAndSetProfile]
  );

  const activeSubSkill = useMemo(
    () => getSubSkillById(selectedSubSkillId) ?? SUB_SKILLS[0],
    [selectedSubSkillId]
  );

  const learningMemory = useMemo(
    () => deriveLearningMemorySummary(profile, activeSubSkill),
    [activeSubSkill, profile]
  );

  const applyTutorMemoryUpdate = useCallback(
    (update: {
      understoodTopic?: string;
      gapTopic?: string;
      recommendedNext?: string;
      coachSummary?: string;
    }) => {
      const understood = update.understoodTopic?.trim();
      const gap = update.gapTopic?.trim();
      const recommendedNext = update.recommendedNext?.trim();
      const coachSummary = update.coachSummary?.trim();
      if (!understood && !gap && !recommendedNext && !coachSummary) return;

      persistAndSetProfile((prev) => {
        const sub = getSubSkillById(selectedSubSkillId) ?? SUB_SKILLS[0];
        const base = deriveLearningMemorySummary(prev, sub);
        let understoodTopics = [...base.understoodTopics];
        let needsReviewTopics = [...base.needsReviewTopics];

        if (understood) {
          understoodTopics = Array.from(new Set([understood, ...understoodTopics])).slice(0, 12);
          needsReviewTopics = needsReviewTopics.filter((t) => t !== understood);
        }
        if (gap) {
          needsReviewTopics = Array.from(new Set([gap, ...needsReviewTopics])).slice(0, 12);
          understoodTopics = understoodTopics.filter((t) => t !== gap);
        }

        return {
          ...prev,
          learningMemory: {
            ...base,
            understoodTopics,
            needsReviewTopics,
            recommendedNextStep: recommendedNext || base.recommendedNextStep,
            lastCoachSummary: coachSummary || base.lastCoachSummary,
            updatedAt: new Date().toISOString(),
          },
        };
      });
    },
    [persistAndSetProfile, selectedSubSkillId]
  );

  const markTopicUnderstood = useCallback(
    (topic: string) => {
      const cleaned = topic.trim();
      if (!cleaned) return;
      applyTutorMemoryUpdate({ understoodTopic: cleaned });
    },
    [applyTutorMemoryUpdate]
  );

  const flagTopicForReview = useCallback(
    (topic: string) => {
      const cleaned = topic.trim();
      if (!cleaned) return;
      applyTutorMemoryUpdate({ gapTopic: cleaned });
    },
    [applyTutorMemoryUpdate]
  );

  const addLearningGoal = useCallback(
    (goal: string) => {
      const cleaned = goal.trim();
      if (!cleaned) return;
      persistAndSetProfile((prev) => {
        const sub = getSubSkillById(selectedSubSkillId) ?? SUB_SKILLS[0];
        const base = deriveLearningMemorySummary(prev, sub);
        const nextGoals = Array.from(new Set([cleaned, ...base.learningGoals])).slice(0, 6);
        return {
          ...prev,
          learningMemory: {
            ...base,
            learningGoals: nextGoals,
            updatedAt: new Date().toISOString(),
          },
        };
      });
    },
    [persistAndSetProfile, selectedSubSkillId]
  );

  const removeLearningGoal = useCallback(
    (goal: string) => {
      persistAndSetProfile((prev) => {
        const sub = getSubSkillById(selectedSubSkillId) ?? SUB_SKILLS[0];
        const base = deriveLearningMemorySummary(prev, sub);
        return {
          ...prev,
          learningMemory: {
            ...base,
            learningGoals: base.learningGoals.filter((g) => g !== goal),
            updatedAt: new Date().toISOString(),
          },
        };
      });
    },
    [persistAndSetProfile, selectedSubSkillId]
  );

  const enrollInPath = useCallback(
    (pathId: string) => {
      const path = LEARNING_PATHS.find((p) => p.id === pathId);
      if (!path) return;
      const alreadyEnrolled = profile.enrolledPathIds.includes(pathId);
      if (alreadyEnrolled) {
        showToast('Already enrolled', `${path.title} is already in My Learning.`, 'info');
        return;
      }
      persistAndSetProfile((prev) => {
        const draft: LearnerProfile = {
          ...prev,
          enrolledPathIds: [...prev.enrolledPathIds, pathId],
        };
        const ach = evaluateUnlockedAchievements(draft);
        return {
          ...draft,
          xp: draft.xp + ach.bonusXp,
          unlockedAchievementIds: ach.unlockedIds,
        };
      }, `Enrolled in ${path.title}`);
      playRewardChime();
      showToast('Path added to My Learning', `Enrolled in ${path.title}.`);
    },
    [persistAndSetProfile, profile.enrolledPathIds, showToast]
  );

  const hasCompletedOnboarding = Boolean(
    profile.onboardingCompleted ||
      profile.selectedCategoryId ||
      profile.assessmentResult ||
      profile.enrolledPathIds.length > 0 ||
      (profile.completedLessonIds?.length ?? 0) > 0 ||
      profile.xp > 0
  );

  const markOnboardingCompleted = useCallback(() => {
    persistAndSetProfile((prev) =>
      prev.onboardingCompleted ? prev : { ...prev, onboardingCompleted: true }
    );
  }, [persistAndSetProfile]);

  const selectCurriculumAndStart = useCallback(
    (categoryId: SkillCategoryId) => {
      const cat = SKILL_CATEGORIES.find((c) => c.id === categoryId);
      const matchingPath =
        LEARNING_PATHS.find((p) => p.categoryId === categoryId) ?? LEARNING_PATHS[0];
      const matchingSubSkill =
        SUB_SKILLS.find((s) => s.categoryId === categoryId) ?? SUB_SKILLS[0];

      persistAndSetProfile((prev) => {
        const nextEnrolled =
          matchingPath && !prev.enrolledPathIds.includes(matchingPath.id)
            ? [matchingPath.id, ...prev.enrolledPathIds]
            : prev.enrolledPathIds;
        return {
          ...prev,
          selectedCategoryId: categoryId,
          onboardingCompleted: true,
          activeSubSkillId: matchingSubSkill.id,
          enrolledPathIds: nextEnrolled,
        };
      });

      playRewardChime();
      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: 'Curriculum Selected',
          ar: 'تم اختيار المنهج التعليمي',
          fr: 'Programme sélectionné',
          es: 'Currículo seleccionado',
          de: 'Lehrplan ausgewählt',
          tr: 'Müfredat Seçildi',
        }),
        cat?.name ?? matchingSubSkill.name,
        'success'
      );

      setExploreCategoryFilter(categoryId);
      if (categoryId === 'programming-software') {
        openCourse('course-python-foundations');
      } else {
        openSubSkillLesson(matchingSubSkill.id);
      }
    },
    [openCourse, openSubSkillLesson, persistAndSetProfile, preferredLanguage, showToast]
  );

  const activeSubscription = useMemo<MonthlySubscriptionState | null>(() => {
    const sub = profile.subscription;
    if (!sub || sub.status !== 'active') return null;
    const expiresMs = Date.parse(sub.expiresAt);
    if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) return null;
    return sub;
  }, [nowMs, profile.subscription]);

  const effectiveSubscriptionTier = useMemo<SubscriptionTierId>(
    () => getEffectiveSubscriptionTier(activeSubscription),
    [activeSubscription]
  );

  const isSubscribed = effectiveSubscriptionTier !== 'free';
  const isProSubscribed = effectiveSubscriptionTier === 'pro';
  const canAccessLiveVoice = canUseLiveVoiceTutor(activeSubscription);
  const canAccessFullAi = canUseUnlimitedAiMentor(activeSubscription);
  const freeAiTurnsRemaining = canAccessFullAi
    ? Number.POSITIVE_INFINITY
    : Math.max(0, FREE_AI_PREVIEW_LIMIT - freeAiTurnsUsed);

  const consumeFreeAiTurn = useCallback(() => {
    if (canAccessFullAi) return true;
    if (freeAiTurnsUsed >= FREE_AI_PREVIEW_LIMIT) {
      return false;
    }
    const next = Math.min(FREE_AI_PREVIEW_LIMIT, freeAiTurnsUsed + 1);
    setFreeAiTurnsUsed(next);
    try {
      window.localStorage.setItem(FREE_AI_TURNS_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage error
    }
    return true;
  }, [canAccessFullAi, freeAiTurnsUsed]);

  const starterSubSkillId = useMemo(() => {
    if (profile.activeSubSkillId) return profile.activeSubSkillId;
    if (profile.selectedCategoryId) {
      const firstInCat = SUB_SKILLS.find((s) => s.categoryId === profile.selectedCategoryId);
      if (firstInCat) return firstInCat.id;
    }
    return 'sub-ai-prompts';
  }, [profile.activeSubSkillId, profile.selectedCategoryId]);

  const isSubSkillAccessible = useCallback(
    (subSkillId: string, categoryId?: string) =>
      isSubSkillUnlocked(subSkillId, categoryId, starterSubSkillId, activeSubscription),
    [activeSubscription, starterSubSkillId]
  );

  const isLessonAccessible = useCallback(
    (subSkillId: string, categoryId: string | undefined, lessonOrder: number) =>
      isLessonUnlocked(subSkillId, categoryId, lessonOrder, starterSubSkillId, activeSubscription),
    [activeSubscription, starterSubSkillId]
  );

  const completeLesson = useCallback(
    (subSkillId: string, lessonId: string, xpReward: number, quizScore?: number) => {
      const subSkill = getSubSkillById(subSkillId);
      const alreadyDone = (profile.completedLessonIds ?? []).includes(lessonId);
      const baseXp = alreadyDone ? 0 : xpReward;
      const xpMult = getXpMultiplierForSubscription(activeSubscription);
      const awardedXp = Math.round(baseXp * xpMult);
      const awardedSqt = alreadyDone ? 0 : 0.025;
      const localizedSub = subSkill ? getLocalizedSubSkill(subSkill, preferredLanguage) : undefined;

      persistAndSetProfile(
        (prev) => {
          const existingCompleted = prev.completedLessonIds ?? [];
          const nextCompleted = alreadyDone
            ? existingCompleted
            : [...existingCompleted, lessonId];

          const nextScores = {
            ...(prev.lessonQuizScores ?? {}),
            ...(quizScore !== undefined ? { [lessonId]: quizScore } : {}),
          };

          const nextLastLesson = {
            ...(prev.lastLessonBySubSkill ?? {}),
            [subSkillId]: lessonId,
          };

          const nextSkills = [...prev.skillsProgress];
          if (subSkill && !alreadyDone) {
            const idx = nextSkills.findIndex((s) => s.categoryId === subSkill.categoryId);
            if (idx >= 0) {
              nextSkills[idx] = {
                ...nextSkills[idx],
                proficiency: Math.min(100, nextSkills[idx].proficiency + 4),
              };
            } else {
              nextSkills.push({
                skillName: subSkill.name,
                categoryId: subSkill.categoryId,
                proficiency: 12,
                questsCompleted: 0,
              });
            }
          }

          const existingHistory = prev.tokenHistory ?? [];
          const nextHistory: TokenTransaction[] =
            awardedSqt > 0
              ? [
                  {
                    id: `sqt-lesson-${Date.now()}`,
                    amount: awardedSqt,
                    source: 'lesson' as const,
                    label: `${localizedSub?.name ?? subSkill?.name ?? 'Lesson'} (+${awardedSqt} SQT)`,
                    createdAt: new Date().toISOString(),
                  },
                  ...existingHistory,
                ].slice(0, 50)
              : existingHistory;

          const draft: LearnerProfile = {
            ...prev,
            xp: prev.xp + awardedXp,
            skillTokens: round4((prev.skillTokens ?? 0) + awardedSqt),
            tokenHistory: nextHistory,
            weeklyEarnedXp: prev.weeklyEarnedXp + awardedXp,
            streakDays: Math.max(1, prev.streakDays),
            completedLessonIds: nextCompleted,
            lessonQuizScores: nextScores,
            lastLessonBySubSkill: nextLastLesson,
            activeSubSkillId: subSkillId,
            skillsProgress: nextSkills,
          };

          const ach = evaluateUnlockedAchievements(draft);
          return {
            ...draft,
            xp: draft.xp + ach.bonusXp,
            unlockedAchievementIds: ach.unlockedIds,
          };
        },
        alreadyDone ? undefined : `Lesson Completed: ${subSkill?.name ?? 'Sub-Skill'}`
      );

      if (!alreadyDone) {
        playRewardChime();
      }

      showToast(
        alreadyDone
          ? translateTriOrMulti(preferredLanguage, {
              en: 'Lesson progress saved',
              ar: 'تم حفظ تقدم الدرس',
              fr: 'Progrès de leçon enregistré',
              es: 'Progreso de lección guardado',
              de: 'Lektionsfortschritt gespeichert',
              tr: 'Ders ilerlemesi kaydedildi',
            })
          : translateTriOrMulti(preferredLanguage, {
              en: `Lesson completed (+${awardedXp} XP · +${awardedSqt} SQT)`,
              ar: `اكتمل الدرس (+${awardedXp} XP · +${awardedSqt} SQT)`,
              fr: `Leçon terminée (+${awardedXp} XP · +${awardedSqt} SQT)`,
              es: `Lección completada (+${awardedXp} XP · +${awardedSqt} SQT)`,
              de: `Lektion abgeschlossen (+${awardedXp} XP · +${awardedSqt} SQT)`,
              tr: `Ders tamamlandı (+${awardedXp} XP · +${awardedSqt} SQT)`,
            }),
        localizedSub
          ? translateTriOrMulti(preferredLanguage, {
              en: `Progress saved in ${localizedSub.name}.`,
              ar: `تم حفظ التقدم في ${localizedSub.name}.`,
              fr: `Progrès enregistré dans ${localizedSub.name}.`,
              es: `Progreso guardado en ${localizedSub.name}.`,
              de: `Fortschritt in ${localizedSub.name} gespeichert.`,
              tr: `${localizedSub.name} ilerlemesi kaydedildi.`,
            })
          : translateTriOrMulti(preferredLanguage, {
              en: 'Your learning checkpoint has been recorded.',
              ar: 'تم تسجيل نقطة التقدم التعليمية الخاصة بك.',
              fr: 'Votre étape d’apprentissage a été enregistrée.',
              es: 'Tu punto de avance ha sido registrado.',
              de: 'Dein Lernfortschritt wurde gespeichert.',
              tr: 'Öğrenme kontrol noktan kaydedildi.',
            })
      );
    },
    [activeSubscription, persistAndSetProfile, preferredLanguage, profile.completedLessonIds, showToast]
  );

  const toggleQuestRequirement = useCallback(
    (questId: string, reqId: string) => {
      persistAndSetProfile((prev) => {
        const current = prev.questChecklist[questId] ?? [];
        const exists = current.includes(reqId);
        const updatedList = exists ? current.filter((id) => id !== reqId) : [...current, reqId];
        return {
          ...prev,
          questChecklist: {
            ...prev.questChecklist,
            [questId]: updatedList,
          },
        };
      });
    },
    [persistAndSetProfile]
  );

  const submitQuestProject = useCallback(
    async (questId: string, input: QuestSubmissionInput): Promise<PortfolioProject> => {
      const quest = QUESTS.find((q) => q.id === questId);
      if (!quest) {
        throw new Error('Quest not found');
      }

      await new Promise((resolve) => window.setTimeout(resolve, 550));

      const cat = SKILL_CATEGORIES.find((c) => c.id === quest.categoryId);
      const path = LEARNING_PATHS.find((p) => p.id === quest.pathId);
      const alreadyCompleted = profile.completedQuestIds.includes(questId);

      const newProject: PortfolioProject = {
        id: `proj-${Date.now()}`,
        questId: quest.id,
        title: input.projectTitle.trim(),
        categoryId: quest.categoryId,
        summary: input.summary.trim(),
        deliverableUrl: input.deliverableUrl.trim(),
        reflection: input.reflection.trim(),
        status: 'Under Review',
        submittedAt: new Date().toISOString().slice(0, 10),
        evaluationFeedback:
          'Deliverable recorded in your SkillQuest portfolio. Ready for peer and mentor rubric verification.',
        evaluatorRole: `${cat?.shortName ?? 'Career'} Review Queue`,
        skillsDemonstrated: path?.skillsFocused.slice(0, 3) ?? [cat?.shortName ?? 'Applied Skill'],
        xpEarned: alreadyCompleted ? 0 : quest.xpReward,
      };

      let awardedXp = alreadyCompleted ? 0 : quest.xpReward;
      let unlockedTitle: string | undefined;

      persistAndSetProfile(
        (prev) => {
          const nextCompletedQuests = alreadyCompleted
            ? prev.completedQuestIds
            : [...prev.completedQuestIds, questId];

          const nextEnrolled = prev.enrolledPathIds.includes(quest.pathId)
            ? prev.enrolledPathIds
            : [...prev.enrolledPathIds, quest.pathId];

          const nextChecklist = {
            ...prev.questChecklist,
            [questId]: quest.requirements.map((r) => r.id),
          };

          const primarySkillName = path?.skillsFocused[0] ?? cat?.shortName ?? 'Applied Execution';
          const existingSkillIdx = prev.skillsProgress.findIndex(
            (s) => s.categoryId === quest.categoryId
          );
          const nextSkills = [...prev.skillsProgress];
          if (existingSkillIdx >= 0) {
            const existing = nextSkills[existingSkillIdx];
            nextSkills[existingSkillIdx] = {
              ...existing,
              proficiency: Math.min(100, existing.proficiency + 18),
              questsCompleted: existing.questsCompleted + (alreadyCompleted ? 0 : 1),
            };
          } else {
            nextSkills.push({
              skillName: primarySkillName,
              categoryId: quest.categoryId,
              proficiency: 32,
              questsCompleted: 1,
            });
          }

          const baseProfile: LearnerProfile = {
            ...prev,
            xp: prev.xp + awardedXp,
            weeklyEarnedXp: prev.weeklyEarnedXp + awardedXp,
            streakDays: Math.max(1, prev.streakDays + (alreadyCompleted ? 0 : 1)),
            enrolledPathIds: nextEnrolled,
            completedQuestIds: nextCompletedQuests,
            questChecklist: nextChecklist,
            portfolioProjects: [newProject, ...prev.portfolioProjects],
            skillsProgress: nextSkills,
          };

          const achResult = evaluateUnlockedAchievements(baseProfile);
          if (achResult.newlyUnlocked.length > 0) {
            const firstAch = ACHIEVEMENTS.find((a) => a.id === achResult.newlyUnlocked[0]);
            unlockedTitle = firstAch ? getLocalizedAchievement(firstAch, preferredLanguage).title : undefined;
            awardedXp += achResult.bonusXp;
          }

          return {
            ...baseProfile,
            xp: baseProfile.xp + achResult.bonusXp,
            unlockedAchievementIds: achResult.unlockedIds,
          };
        },
        `${translateTriOrMulti(preferredLanguage, {
          en: 'Quest Completed',
          ar: 'اكتملت المهمة',
          fr: 'Quête terminée',
          es: 'Misión completada',
          de: 'Quest abgeschlossen',
          tr: 'Görev Tamamlandı',
        })}: ${getLocalizedQuest(quest, preferredLanguage).title}`
      );

      playRewardChime();
      showToast(
        alreadyCompleted
          ? translateTriOrMulti(preferredLanguage, {
              en: 'Portfolio project added',
              ar: 'تمت إضافة المشروع إلى ملف الأعمال',
              fr: 'Projet ajouté au portfolio',
              es: 'Proyecto añadido al portafolio',
              de: 'Portfolio-Projekt hinzugefügt',
              tr: 'Portfolyo projesi eklendi',
            })
          : translateTriOrMulti(preferredLanguage, {
              en: `Quest completed (+${awardedXp} XP)`,
              ar: `اكتملت المهمة (+${awardedXp} XP)`,
              fr: `Quête terminée (+${awardedXp} XP)`,
              es: `Misión completada (+${awardedXp} XP)`,
              de: `Quest abgeschlossen (+${awardedXp} XP)`,
              tr: `Görev tamamlandı (+${awardedXp} XP)`,
            }),
        unlockedTitle
          ? translateTriOrMulti(preferredLanguage, {
              en: `Achievement unlocked: ${unlockedTitle}`,
              ar: `تم فتح وسام: ${unlockedTitle}`,
              fr: `Succès débloqué : ${unlockedTitle}`,
              es: `Logro desbloqueado: ${unlockedTitle}`,
              de: `Erfolg freigeschaltet: ${unlockedTitle}`,
              tr: `Başarım açıldı: ${unlockedTitle}`,
            })
          : translateTriOrMulti(preferredLanguage, {
              en: 'Your project deliverable is now visible in Portfolio.',
              ar: 'أصبح مشروعك ظاهراً الآن في صفحة ملف الأعمال.',
              fr: 'Votre livrable est désormais visible dans votre Portfolio.',
              es: 'Tu entregable ya es visible en tu Portafolio.',
              de: 'Dein Projekt ist jetzt im Portfolio sichtbar.',
              tr: 'Proje çıktın artık Portfolyo bölümünde görünür.',
            })
      );

      return newProject;
    },
    [persistAndSetProfile, preferredLanguage, profile.completedQuestIds, showToast]
  );

  const completeAssessment = useCallback(
    (answers: AssessmentAnswers): AssessmentResult => {
      const result = computeAssessmentRecommendation(answers, preferredLanguage);
      persistAndSetProfile(
        (prev) => {
          const nextEnrolled = prev.enrolledPathIds.includes(result.recommendedPathId)
            ? prev.enrolledPathIds
            : [result.recommendedPathId, ...prev.enrolledPathIds];

          const draft: LearnerProfile = {
            ...prev,
            selectedCategoryId: answers.focusCategory,
            onboardingCompleted: true,
            enrolledPathIds: nextEnrolled,
            weeklyGoalXp: result.weeklyTargetXp,
            assessmentResult: result,
          };

          const ach = evaluateUnlockedAchievements(draft);
          return {
            ...draft,
            xp: draft.xp + ach.bonusXp,
            unlockedAchievementIds: ach.unlockedIds,
          };
        },
        translateTriOrMulti(preferredLanguage, {
          en: 'Career Path Calibrated',
          ar: 'تمت معايرة المسار المهني',
          fr: 'Parcours calibré',
          es: 'Ruta calibrada',
          de: 'Lernpfad kalibriert',
          tr: 'Kariyer Yolu Kalibre Edildi',
        })
      );

      playRewardChime();
      const rawPath = LEARNING_PATHS.find((p) => p.id === result.recommendedPathId);
      const recPath = rawPath ? getLocalizedLearningPath(rawPath, preferredLanguage) : undefined;
      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: 'Learning path calibrated',
          ar: 'تم تخصيص مسار التعلّم',
          fr: 'Parcours d’apprentissage calibré',
          es: 'Ruta de aprendizaje calibrada',
          de: 'Lernpfad kalibriert',
          tr: 'Öğrenme yolu kalibre edildi',
        }),
        recPath
          ? translateTriOrMulti(preferredLanguage, {
              en: `Activated ${recPath.title}.`,
              ar: `تم تفعيل مسار ${recPath.title}.`,
              fr: `Parcours activé : ${recPath.title}.`,
              es: `Ruta activada: ${recPath.title}.`,
              de: `Aktiviert: ${recPath.title}.`,
              tr: `${recPath.title} aktifleştirildi.`,
            })
          : undefined
      );
      return result;
    },
    [persistAndSetProfile, preferredLanguage, showToast]
  );

  const todayDateKey = getLocalDateKey(new Date(nowMs));
  const reconciledWeeklyDays = useMemo(
    () => reconcileWeeklyCalendar(profile.weeklyDays, profile.lastDailyClaimDate),
    [profile.lastDailyClaimDate, profile.weeklyDays, todayDateKey]
  );

  const hasClaimedDailyToday = useMemo(() => {
    if (profile.lastDailyClaimDate === todayDateKey) return true;
    const todaySlot = reconciledWeeklyDays.find((d) => d.dateKey === todayDateKey);
    return Boolean(todaySlot?.completed);
  }, [profile.lastDailyClaimDate, reconciledWeeklyDays, todayDateKey]);

  const claimDailyReward = useCallback(() => {
    const today = getLocalDateKey();
    const currentWeek = reconcileWeeklyCalendar(profile.weeklyDays, profile.lastDailyClaimDate);
    const todaySlot = currentWeek.find((d) => d.dateKey === today);
    if (profile.lastDailyClaimDate === today || todaySlot?.completed) {
      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: 'Daily reward already claimed today',
          ar: 'تم تسجيل حضور اليوم بالفعل',
          fr: 'Récompense déjà réclamée aujourd’hui',
          es: 'Recompensa diaria ya reclamada hoy',
          de: 'Tagesbelohnung heute bereits abgeholt',
          tr: 'Günlük ödül bugün zaten alındı',
        }),
        translateTriOrMulti(preferredLanguage, {
          en: 'Come back tomorrow for your next daily check-in.',
          ar: 'عد غداً لتسجيل يوم جديد في سلسلتك.',
          fr: 'Revenez demain pour prolonger votre série.',
          es: 'Vuelve mañana para continuar tu racha.',
          de: 'Komm morgen wieder für deinen nächsten Check-in.',
          tr: 'Serini uzatmak için yarın tekrar gel.',
        }),
        'info'
      );
      return;
    }

    const baseBonus = profile.streakDays >= 6 ? 75 : 35;
    const xpMult = getXpMultiplierForSubscription(activeSubscription);
    const dailyBonus = Math.round(baseBonus * xpMult);
    const targetDayLabel = todaySlot?.day ?? 'Today';

    persistAndSetProfile((prev) => {
      const nextStreak = prev.streakDays + 1;
      const syncedWeek = reconcileWeeklyCalendar(prev.weeklyDays, prev.lastDailyClaimDate);
      const updatedDays = syncedWeek.map((d) =>
        d.dateKey === today
          ? {
              ...d,
              completed: true,
              status: 'claimed' as const,
              minutes: Math.max(25, d.minutes || 30),
            }
          : d
      );

      const draft: LearnerProfile = {
        ...prev,
        xp: prev.xp + dailyBonus,
        weeklyEarnedXp: prev.weeklyEarnedXp + dailyBonus,
        streakDays: nextStreak,
        lastDailyClaimDate: today,
        weeklyDays: updatedDays,
      };

      const ach = evaluateUnlockedAchievements(draft);
      return {
        ...draft,
        xp: draft.xp + ach.bonusXp,
        unlockedAchievementIds: ach.unlockedIds,
      };
    }, 'Daily Streak Reward');

    playCheckInSound();

    if (googleUser?.uid && googleUser.emailVerified) {
      void recordCheckInToFirestore(googleUser.uid, {
        dateKey: today,
        dayLabel: targetDayLabel,
        status: 'claimed',
        xpEarned: dailyBonus,
      }).catch(() => {});
      void addNotificationToFirestore(googleUser.uid, {
        title: `Daily Check-In Claimed (+${dailyBonus} XP)`,
        body: `Checked in on ${targetDayLabel} (${today}).`,
        category: 'streak',
        read: false,
      }).catch(() => {});
    }

    showToast(
      translateTriOrMulti(preferredLanguage, {
        en: `Daily check-in complete (+${dailyBonus} XP)`,
        ar: `تم تسجيل حضور اليوم بنجاح (+${dailyBonus} XP)`,
        fr: `Check-in quotidien validé (+${dailyBonus} XP)`,
        es: `Registro diario completado (+${dailyBonus} XP)`,
        de: `Täglicher Check-in erledigt (+${dailyBonus} XP)`,
        tr: `Günlük giriş tamamlandı (+${dailyBonus} XP)`,
      }),
      profile.streakDays >= 6
        ? translateTriOrMulti(preferredLanguage, {
            en: '7-day milestone bonus awarded!',
            ar: 'تم منح مكافأة إتمام 7 أيام متتالية!',
            fr: 'Bonus de palier 7 jours attribué !',
            es: '¡Bono de hito de 7 días otorgado!',
            de: '7-Tage-Meilensteinbonus gewährt!',
            tr: '7 günlük seri bonusu verildi!',
          })
        : translateTriOrMulti(preferredLanguage, {
            en: 'Streak extended for today—see you tomorrow!',
            ar: 'تم تمديد سلسلتك لليوم — نراك غداً!',
            fr: 'Série prolongée pour aujourd’hui !',
            es: 'Racha extendida para hoy.',
            de: 'Serie für heute verlängert!',
            tr: 'Seri bugün için uzatıldı!',
          })
    );
  }, [
    activeSubscription,
    googleUser?.emailVerified,
    googleUser?.uid,
    persistAndSetProfile,
    preferredLanguage,
    profile.lastDailyClaimDate,
    profile.streakDays,
    profile.weeklyDays,
    showToast,
  ]);

  const repairMissedDay = useCallback(
    (dayIndex: number, adId?: string) => {
      const today = getLocalDateKey();
      const syncedWeek = reconcileWeeklyCalendar(profile.weeklyDays, profile.lastDailyClaimDate);
      const targetDay = syncedWeek[dayIndex];
      if (!targetDay || targetDay.completed || !targetDay.dateKey || targetDay.dateKey >= today) {
        return;
      }

      if (!adId) {
        showToast(
          translateTriOrMulti(preferredLanguage, {
            en: 'Watch a Pi Ad to restore a missed day',
            ar: 'شاهد إعلان Pi لتعويض اليوم الفائت',
            fr: 'Regardez une annonce Pi pour réparer le jour manqué',
            es: 'Mira un anuncio Pi para reparar el día perdido',
            de: 'Sieh dir eine Pi-Anzeige an, um den verpassten Tag zu retten',
            tr: 'Kaçırılan günü telafi etmek için Pi reklamı izleyin',
          }),
          undefined,
          'info'
        );
        return;
      }

      const repairBonusXp = 20;
      persistAndSetProfile((prev) => {
        const curWeek = reconcileWeeklyCalendar(prev.weeklyDays, prev.lastDailyClaimDate);
        const updatedDays = curWeek.map((d, idx) =>
          idx === dayIndex
            ? {
                ...d,
                completed: true,
                status: 'repaired' as const,
                minutes: Math.max(25, d.minutes || 25),
              }
            : d
        );
        const draft: LearnerProfile = {
          ...prev,
          xp: prev.xp + repairBonusXp,
          weeklyEarnedXp: prev.weeklyEarnedXp + repairBonusXp,
          streakDays: prev.streakDays + 1,
          repairedDaysCount: (prev.repairedDaysCount ?? 0) + 1,
          weeklyDays: updatedDays,
        };
        const ach = evaluateUnlockedAchievements(draft);
        return {
          ...draft,
          xp: draft.xp + ach.bonusXp,
          unlockedAchievementIds: ach.unlockedIds,
        };
      }, `Missed Day Repaired: ${targetDay.day}`);

      playStreakRepairSound();

      if (googleUser?.uid && googleUser.emailVerified) {
        void recordCheckInToFirestore(googleUser.uid, {
          dateKey: targetDay.dateKey,
          dayLabel: targetDay.day,
          status: 'repaired',
          xpEarned: repairBonusXp,
          adId,
        }).catch(() => {});
        void addNotificationToFirestore(googleUser.uid, {
          title: `Streak Day Repaired (${targetDay.day})`,
          body: `Missed check-in on ${targetDay.dateKey} restored via Pi Ad (+${repairBonusXp} XP).`,
          category: 'streak',
          read: false,
        }).catch(() => {});
      }

      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: `Repaired ${targetDay.day} (+${repairBonusXp} XP)`,
          ar: `تم تعويض يوم ${targetDay.day} (+${repairBonusXp} XP)`,
          fr: `Jour ${targetDay.day} réparé (+${repairBonusXp} XP)`,
          es: `Día ${targetDay.day} reparado (+${repairBonusXp} XP)`,
          de: `${targetDay.day} wiederhergestellt (+${repairBonusXp} XP)`,
          tr: `${targetDay.day} onarıldı (+${repairBonusXp} XP)`,
        }),
        translateTriOrMulti(preferredLanguage, {
          en: 'Missed day restored via Pi Rewarded Ad.',
          ar: 'تم تعويض اليوم الفائت بنجاح عبر مشاهدة الإعلان.',
          fr: 'Jour manqué restauré via Pi Ad.',
          es: 'Día perdido restaurado mediante Pi Ad.',
          de: 'Verpasster Tag über Pi-Anzeige gerettet.',
          tr: 'Kaçırılan gün Pi reklamı ile telafi edildi.',
        }),
        'success'
      );
    },
    [
      googleUser?.emailVerified,
      googleUser?.uid,
      persistAndSetProfile,
      preferredLanguage,
      profile.lastDailyClaimDate,
      profile.weeklyDays,
      showToast,
    ]
  );

  const AD_BONUS_STORAGE_KEY = 'sq_pi_ad_bonus_claims_v1';
  const MAX_DAILY_AD_BONUSES = 3;

  const readAdBonusState = useCallback((): { date: string; count: number; adIds: string[] } => {
    const today = getLocalDateKey();
    if (typeof window === 'undefined') return { date: today, count: 0, adIds: [] };
    try {
      const raw = window.localStorage.getItem(AD_BONUS_STORAGE_KEY);
      if (!raw) return { date: today, count: 0, adIds: [] };
      const parsed = JSON.parse(raw) as { date?: string; count?: number; adIds?: string[] };
      if (parsed.date !== today) return { date: today, count: 0, adIds: [] };
      return {
        date: today,
        count: typeof parsed.count === 'number' ? Math.max(0, parsed.count) : 0,
        adIds: Array.isArray(parsed.adIds) ? parsed.adIds.filter((x) => typeof x === 'string') : [],
      };
    } catch {
      return { date: today, count: 0, adIds: [] };
    }
  }, []);

  const [adBonusClaimsCount, setAdBonusClaimsCount] = useState<number>(
    () => readAdBonusState().count
  );
  const remainingDailyAdBonuses = Math.max(0, MAX_DAILY_AD_BONUSES - adBonusClaimsCount);

  const claimAdBonusXp = useCallback(
    (adId: string) => {
      if (!adId) return;
      const state = readAdBonusState();
      if (state.count >= MAX_DAILY_AD_BONUSES || state.adIds.includes(adId)) {
        return;
      }

      const xpMult = getXpMultiplierForSubscription(activeSubscription);
      const bonusXp = Math.round(30 * xpMult);
      const nextCount = state.count + 1;
      const nextIds = [...state.adIds, adId].slice(-10);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            AD_BONUS_STORAGE_KEY,
            JSON.stringify({ date: state.date, count: nextCount, adIds: nextIds })
          );
        } catch {
          // Ignore storage error
        }
      }
      setAdBonusClaimsCount(nextCount);

      persistAndSetProfile((prev) => {
        const draft: LearnerProfile = {
          ...prev,
          xp: prev.xp + bonusXp,
          weeklyEarnedXp: prev.weeklyEarnedXp + bonusXp,
        };
        const ach = evaluateUnlockedAchievements(draft);
        return {
          ...draft,
          xp: draft.xp + ach.bonusXp,
          unlockedAchievementIds: ach.unlockedIds,
        };
      }, `Pi Rewarded Ad Bonus (+${bonusXp} XP)`);

      playRewardChime();

      if (googleUser?.uid && googleUser.emailVerified) {
        void addNotificationToFirestore(googleUser.uid, {
          title: `Pi Ad Bonus (+${bonusXp} XP)`,
          body: `Verified Pi Rewarded Ad session (${adId.slice(0, 24)}).`,
          category: 'pi_reward',
          read: false,
        }).catch(() => {});
      }

      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: `+${bonusXp} Bonus XP Claimed!`,
          ar: `تمت إضافة +${bonusXp} XP مكافأة الإعلان!`,
          fr: `+${bonusXp} XP bonus crédités !`,
          es: `¡+${bonusXp} XP extra acreditados!`,
          de: `+${bonusXp} Bonus-XP gutgeschrieben!`,
          tr: `+${bonusXp} Bonus XP Kazanıldı!`,
        }),
        translateTriOrMulti(preferredLanguage, {
          en: 'Verified Pi Rewarded Ad boost added to your XP.',
          ar: 'تم التحقق من إعلان Pi وإضافة نقاط الخبرة إلى رصيدك.',
          fr: 'Bonus XP Pi Ad vérifié ajouté à votre progression.',
          es: 'Bono XP de anuncio Pi verificado sumado a tu cuenta.',
          de: 'Verifizierter Pi-Ad-Bonus zu deinen XP hinzugefügt.',
          tr: 'Doğrulanmış Pi reklam bonusu XP puanına eklendi.',
        }),
        'success'
      );
    },
    [
      activeSubscription,
      googleUser?.emailVerified,
      googleUser?.uid,
      persistAndSetProfile,
      preferredLanguage,
      readAdBonusState,
      showToast,
    ]
  );

  const claimSpecialReward = useCallback(
    (threshold: number) => {
      const milestone = SPECIAL_REWARD_MILESTONES.find((m) => m.threshold === threshold);
      if (!milestone) return;
      const alreadyClaimed = (profile.claimedRewardMilestones ?? []).includes(threshold);
      if (alreadyClaimed || profile.unlockedAchievementIds.length < threshold) return;

      persistAndSetProfile((prev) => {
        const claimed = prev.claimedRewardMilestones ?? [];
        if (claimed.includes(threshold)) return prev;
        const draft: LearnerProfile = {
          ...prev,
          xp: prev.xp + milestone.xpReward,
          weeklyEarnedXp: prev.weeklyEarnedXp + milestone.xpReward,
          claimedRewardMilestones: [...claimed, threshold],
        };
        const ach = evaluateUnlockedAchievements(draft);
        return {
          ...draft,
          xp: draft.xp + ach.bonusXp,
          unlockedAchievementIds: ach.unlockedIds,
        };
      }, `Reward Claimed: ${milestone.title}`);

      playRewardChime();
      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: `${milestone.title} claimed (+${milestone.xpReward} XP)`,
          ar: `تم استلام مكافأة: ${milestone.title} (+${milestone.xpReward} XP)`,
          fr: `${milestone.title} réclamé (+${milestone.xpReward} XP)`,
          es: `${milestone.title} reclamado (+${milestone.xpReward} XP)`,
          de: `${milestone.title} abgeholt (+${milestone.xpReward} XP)`,
          tr: `${milestone.title} alındı (+${milestone.xpReward} XP)`,
        }),
        translateTriOrMulti(preferredLanguage, {
          en: 'Special milestone reward added to your total XP.',
          ar: 'تمت إضافة مكافأة المعلم الخاص إلى مجموع نقاطك.',
          fr: 'Récompense spéciale ajoutée à votre total XP.',
          es: 'Recompensa especial añadida a tu XP total.',
          de: 'Besondere Meilenstein-Belohnung zu deinen XP hinzugefügt.',
          tr: 'Özel dönüm noktası ödülü toplam XP puanına eklendi.',
        })
      );
    },
    [
      persistAndSetProfile,
      preferredLanguage,
      profile.claimedRewardMilestones,
      profile.unlockedAchievementIds.length,
      showToast,
    ]
  );

  const levelInfo = useMemo(() => calculateLevelInfo(profile.xp), [profile.xp]);

  const endsAtMs = profile.miningSessionEndsAt ? Date.parse(profile.miningSessionEndsAt) : NaN;
  const isMiningActive = Number.isFinite(endsAtMs) && endsAtMs > nowMs;
  const isMiningReadyToClaim = Boolean(profile.miningSessionEndsAt) && Number.isFinite(endsAtMs) && endsAtMs <= nowMs;
  const miningTimeRemainingMs = isMiningActive ? Math.max(0, endsAtMs - nowMs) : 0;
  const hasMinedToday = isMiningActive;

  const miningYieldBreakdown = useMemo<MiningYieldBreakdown>(() => {
    const base = 0.12;
    const levelBonus = round4(Math.min(0.08, levelInfo.level * 0.005));
    const streakBonus = round4(Math.min(0.06, (profile.miningStreakDays ?? 0) * 0.005));
    const lessonsBonus = round4(Math.min(0.06, (profile.completedLessonIds?.length ?? 0) * 0.002));
    const subTotal = round4(base + levelBonus + streakBonus + lessonsBonus);
    const boostPct = getMiningBoostPercentForSubscription(activeSubscription);
    const tierBonus = round4((subTotal * boostPct) / 100);
    return {
      base,
      levelBonus,
      streakBonus,
      lessonsBonus,
      tierBonus,
      total: round4(subTotal + tierBonus),
    };
  }, [activeSubscription, levelInfo.level, profile.completedLessonIds, profile.miningStreakDays]);

  const startMiningSession = useCallback(() => {
    const now = Date.now();
    const existingEnds = profile.miningSessionEndsAt
      ? Date.parse(profile.miningSessionEndsAt)
      : NaN;
    if (Number.isFinite(existingEnds) && existingEnds > now) {
      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: '24h Mining session already active',
          ar: 'جلسة التعدين (24 ساعة) قيد التشغيل بالفعل',
          fr: 'Session de minage 24h déjà active',
          es: 'Sesión de minería de 24h ya activa',
          de: '24h-Mining-Sitzung läuft bereits',
          tr: '24 saatlik madencilik oturumu zaten aktif',
        }),
        undefined,
        'info'
      );
      return;
    }

    if (Number.isFinite(existingEnds) && existingEnds <= now) {
      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: 'Mining reward ready — claim your completed session first!',
          ar: 'مكافأة التعدين جاهزة — اجمع رصيدك أولاً ثم ابدأ جلسة جديدة!',
          fr: 'Récompense prête — réclamez votre session d’abord !',
          es: 'Recompensa lista: ¡reclama tu sesión primero!',
          de: 'Belohnung bereit — zuerst Sitzung einsammeln!',
          tr: 'Madencilik ödülü hazır — önce mevcut oturumu toplayın!',
        }),
        undefined,
        'info'
      );
      return;
    }

    const startedAt = new Date(now).toISOString();
    const endsAt = new Date(now + MINING_CYCLE_MS).toISOString();

    persistAndSetProfile((prev) => ({
      ...prev,
      miningSessionStartedAt: startedAt,
      miningSessionEndsAt: endsAt,
      miningPowerLevel: Math.max(1, calculateLevelInfo(prev.xp).level),
    }));

    playRewardChime();
    showToast(
      translateTriOrMulti(preferredLanguage, {
        en: '24-hour SQT Mining Started!',
        ar: 'بدأ التعدين المستدام لمدة 24 ساعة!',
        fr: 'Minage SQT 24h démarré !',
        es: '¡Minería SQT de 24h iniciada!',
        de: '24h-SQT-Mining gestartet!',
        tr: '24 saatlik SQT madenciliği başlatıldı!',
      }),
      translateTriOrMulti(preferredLanguage, {
        en: `Estimated sustainable yield: +${miningYieldBreakdown.total.toFixed(4)} SQT after 24h.`,
        ar: `العائد المستدام المتوقع: +${miningYieldBreakdown.total.toFixed(4)} SQT بعد 24 ساعة.`,
        fr: `Rendement durable estimé : +${miningYieldBreakdown.total.toFixed(4)} SQT après 24h.`,
        es: `Rendimiento sostenible estimado: +${miningYieldBreakdown.total.toFixed(4)} SQT tras 24h.`,
        de: `Geschätzter nachhaltiger Ertrag: +${miningYieldBreakdown.total.toFixed(4)} SQT nach 24h.`,
        tr: `Tahmini sürdürülebilir kazanç: 24 saat sonra +${miningYieldBreakdown.total.toFixed(4)} SQT.`,
      }),
      'success'
    );
  }, [miningYieldBreakdown.total, persistAndSetProfile, preferredLanguage, profile.miningSessionEndsAt, showToast]);

  const claimDailyMining = useCallback(
    (adId?: string) => {
      const now = Date.now();
      const endsMs = profile.miningSessionEndsAt ? Date.parse(profile.miningSessionEndsAt) : NaN;

      if (!profile.miningSessionEndsAt || !Number.isFinite(endsMs)) {
        // If no session started yet, start the 24h mining session directly
        startMiningSession();
        return;
      }

      if (endsMs > now) {
        showToast(
          translateTriOrMulti(preferredLanguage, {
            en: '24h mining cycle still running',
            ar: 'جلسة التعدين (24 ساعة) مازالت قيد التقدم',
            fr: 'Cycle de minage 24h en cours',
            es: 'Ciclo de minería de 24h en progreso',
            de: '24h-Mining-Zyklus läuft noch',
            tr: '24 saatlik madencilik döngüsü devam ediyor',
          }),
          undefined,
          'info'
        );
        return;
      }

      const today = getLocalDateKey(new Date(now));
      const yesterdayKey = getLocalDateKey(new Date(now - 86_400_000));
      let creditedAmount = miningYieldBreakdown.total;

      persistAndSetProfile((prev) => {
        const curEnds = prev.miningSessionEndsAt ? Date.parse(prev.miningSessionEndsAt) : NaN;
        if (!Number.isFinite(curEnds) || curEnds > Date.now()) return prev;

        const prevLevel = calculateLevelInfo(prev.xp).level;
        const base = 0.12;
        const levelBonus = round4(Math.min(0.08, prevLevel * 0.005));
        const streakBonus = round4(Math.min(0.06, (prev.miningStreakDays ?? 0) * 0.005));
        const lessonsBonus = round4(Math.min(0.06, (prev.completedLessonIds?.length ?? 0) * 0.002));
        const subTotal = round4(base + levelBonus + streakBonus + lessonsBonus);
        const boostPct = getMiningBoostPercentForSubscription(prev.subscription);
        const tierBonus = round4((subTotal * boostPct) / 100);
        const rawTotal = round4(subTotal + tierBonus);
        const adMultiplier = adId ? 1.15 : 1;
        const yieldAmount = round4(rawTotal * adMultiplier);
        creditedAmount = yieldAmount;

        const nextMiningStreak =
          prev.lastMiningClaimDate === yesterdayKey || prev.lastMiningClaimDate === today
            ? (prev.miningStreakDays ?? 0) + 1
            : 1;

        const tx: TokenTransaction = {
          id: `sqt-mine-${Date.now()}`,
          amount: yieldAmount,
          source: 'mining',
          label: adId
            ? `24h Sustainable Mining + Ad Boost (${today})`
            : `24h Sustainable SQT Mining (${today})`,
          createdAt: new Date().toISOString(),
        };

        return {
          ...prev,
          skillTokens: round4((prev.skillTokens ?? 0) + yieldAmount),
          miningStreakDays: nextMiningStreak,
          lastMiningClaimDate: today,
          miningSessionStartedAt: null,
          miningSessionEndsAt: null,
          miningPowerLevel: Math.max(1, prevLevel),
          tokenHistory: [tx, ...(prev.tokenHistory ?? [])].slice(0, 50),
        };
      });

      playRewardChime();

      if (googleUser?.uid && googleUser.emailVerified) {
        void addNotificationToFirestore(googleUser.uid, {
          title: `24h SQT Mined (+${creditedAmount.toFixed(4)} SQT)`,
          body: adId
            ? `24h mining cycle harvested with Pi Ad boost (${adId.slice(0, 20)}).`
            : `24h sustainable SQT mining yield credited.`,
          category: 'pi_reward',
          read: false,
        }).catch(() => {});
      }

      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: `+${creditedAmount.toFixed(4)} SQT claimed!`,
          ar: `تم جمع +${creditedAmount.toFixed(4)} SQT بنجاح!`,
          fr: `+${creditedAmount.toFixed(4)} SQT réclamés !`,
          es: `¡+${creditedAmount.toFixed(4)} SQT reclamados!`,
          de: `+${creditedAmount.toFixed(4)} SQT eingesammelt!`,
          tr: `+${creditedAmount.toFixed(4)} SQT toplandı!`,
        }),
        translateTriOrMulti(preferredLanguage, {
          en: 'Added to your SQT balance. Start your next 24h cycle whenever ready.',
          ar: 'تمت إضافة التوكن لرصيدك — يمكنك بدء دورة 24 ساعة جديدة الآن.',
          fr: 'Ajouté à votre solde SQT. Vous pouvez lancer un nouveau cycle de 24h.',
          es: 'Sumado a tu saldo SQT. Puedes iniciar otro ciclo de 24h ahora.',
          de: 'Deinem SQT-Guthaben gutgeschrieben. Du kannst jetzt eine neue 24h-Runde starten.',
          tr: 'SQT bakiyene eklendi. Yeni bir 24 saatlik döngü başlatabilirsin.',
        }),
        'success'
      );
    },
    [
      googleUser?.emailVerified,
      googleUser?.uid,
      miningYieldBreakdown.total,
      persistAndSetProfile,
      preferredLanguage,
      profile.miningSessionEndsAt,
      showToast,
      startMiningSession,
    ]
  );

  const savePiWalletAddress = useCallback(
    (address: string) => {
      const clean = address.trim().slice(0, 128);
      persistAndSetProfile((prev) => ({
        ...prev,
        piWalletAddress: clean,
      }));
      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: 'Pi wallet address updated',
          ar: 'تم حفظ عنوان محفظة Pi',
          fr: 'Adresse Pi enregistrée',
          es: 'Dirección Pi guardada',
          de: 'Pi-Adresse gespeichert',
          tr: 'Pi cüzdan adresi kaydedildi',
        }),
        clean || undefined,
        'success'
      );
    },
    [persistAndSetProfile, preferredLanguage, showToast]
  );

  const depositTestPi = useCallback(
    (
      amount: number,
      _method: 'pi_sdk',
      note?: string,
      paymentId?: string,
      txid?: string
    ): boolean => {
      if (!Number.isFinite(amount) || amount <= 0 || amount > 100000 || !paymentId) {
        showToast(
          translateTriOrMulti(preferredLanguage, {
            en: 'A verified Pi Network payment is required to deposit.',
            ar: 'يتطلب الإيداع إتمام عملية دفع حقيقية وموثقة عبر شبكة Pi.',
            fr: 'Un paiement Pi Network vérifié est requis.',
            es: 'Se requiere un pago verificado de Pi Network para depositar.',
            de: 'Eine verifizierte Pi-Zahlung ist für Einzahlungen erforderlich.',
            tr: 'Yatırma işlemi için doğrulanmış bir Pi ödemesi gerekir.',
          }),
          undefined,
          'warning'
        );
        return false;
      }

      const cleanAmount = round4(amount);
      const defaultNote = translateTriOrMulti(preferredLanguage, {
        en: 'Pi Network Deposit',
        ar: 'إيداع Pi موثّق',
        fr: 'Dépôt Pi Network',
        es: 'Depósito Pi Network',
        de: 'Pi-Einzahlung',
        tr: 'Pi Yatırma',
      });

      const tx: WalletTransaction = {
        id: `wtx-in-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        type: 'deposit',
        amountPi: cleanAmount,
        status: 'completed',
        note: (note?.trim() || defaultNote).slice(0, 160),
        paymentId: paymentId.slice(0, 128),
        txid: txid?.slice(0, 160),
        createdAt: new Date().toISOString(),
      };

      persistAndSetProfile((prev) => ({
        ...prev,
        testPiBalance: round4((prev.testPiBalance ?? 0) + cleanAmount),
        walletHistory: [tx, ...(prev.walletHistory ?? [])].slice(0, 50),
      }));

      playRewardChime();
      if (googleUser?.uid && googleUser.emailVerified) {
        void addNotificationToFirestore(googleUser.uid, {
          title: `+${cleanAmount} π Deposited`,
          body: tx.note,
          category: 'pi_reward',
          read: false,
        }).catch(() => {});
      }

      showToast(`+${cleanAmount} π`, tx.note, 'success');
      return true;
    },
    [googleUser?.emailVerified, googleUser?.uid, persistAndSetProfile, preferredLanguage, showToast]
  );

  const withdrawTestPi = useCallback(
    async (
      amount: number,
      recipientAddress?: string,
      note?: string,
      sessionToken?: string | null
    ): Promise<boolean> => {
      const autoHandle = piSessionRef.current?.username
        ? `@${piSessionRef.current.username}`
        : profile.handle && profile.handle !== 'learner'
          ? `@${profile.handle}`
          : '';
      const cleanAddress = (
        recipientAddress?.trim() ||
        profile.piWalletAddress?.trim() ||
        autoHandle
      ).slice(0, 128);
      const cleanAmount = round4(amount);
      const currentBalance = profile.testPiBalance ?? 0;

      if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
        showToast(
          translateTriOrMulti(preferredLanguage, {
            en: 'Enter a valid withdrawal amount',
            ar: 'أدخل مبلغ سحب صالحاً',
            fr: 'Montant de retrait invalide',
            es: 'Ingresa un monto de retiro válido',
            de: 'Gültigen Auszahlungsbetrag eingeben',
            tr: 'Geçerli bir çekim tutarı girin',
          }),
          undefined,
          'warning'
        );
        return false;
      }

      if (cleanAddress.length < 2) {
        showToast(
          translateTriOrMulti(preferredLanguage, {
            en: 'Sign in with Pi Network to receive your withdrawal',
            ar: 'سجّل الدخول بحساب Pi لإرسال السحب مباشرة إلى حسابك',
            fr: 'Connectez-vous avec Pi Network pour recevoir le retrait',
            es: 'Inicia sesión con Pi Network para recibir tu retiro',
            de: 'Mit Pi Network anmelden, um die Auszahlung zu erhalten',
            tr: 'Çekim almak için Pi Network ile giriş yapın',
          }),
          undefined,
          'warning'
        );
        return false;
      }

      if (cleanAmount > currentBalance) {
        showToast(
          translateTriOrMulti(preferredLanguage, {
            en: 'Insufficient Pi balance',
            ar: 'رصيد المحفظة غير كافٍ للسحب',
            fr: 'Solde Pi insuffisant',
            es: 'Saldo Pi insuficiente',
            de: 'Unzureichendes Pi-Guthaben',
            tr: 'Yetersiz Pi bakiyesi',
          }),
          `${currentBalance} π`,
          'warning'
        );
        return false;
      }

      const token =
        sessionToken ?? piSessionRef.current?.sessionToken ?? readStoredPiSessionToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'SkillQuest',
      };
      if (token) {
        headers['X-Pi-Session'] = token;
      }

      let receiptId = `pi_wd_${Date.now()}`;
      let txid: string | undefined;
      let a2uOnChain = false;
      let resolvedDest = cleanAddress;

      try {
        const res = await fetch('/api/pi/wallet/withdraw', {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({
            amountPi: cleanAmount,
            destination: recipientAddress?.trim() || 'self',
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          receiptId?: string;
          txid?: string;
          a2uOnChain?: boolean;
          destination?: string;
          error?: string;
        };
        if (!res.ok) {
          showToast(
            translateTriOrMulti(preferredLanguage, {
              en: 'Withdrawal could not be processed',
              ar: 'تعذّر إتمام عملية السحب',
              fr: 'Échec du retrait',
              es: 'No se pudo procesar el retiro',
              de: 'Auszahlung fehlgeschlagen',
              tr: 'Çekim işlemi başarısız',
            }),
            data.error || `HTTP ${res.status}`,
            'warning'
          );
          return false;
        }
        if (data.receiptId) receiptId = data.receiptId;
        if (data.txid) txid = data.txid;
        if (typeof data.a2uOnChain === 'boolean') a2uOnChain = data.a2uOnChain;
        if (data.destination) resolvedDest = data.destination;
      } catch {
        showToast(
          translateTriOrMulti(preferredLanguage, {
            en: 'Network error during withdrawal',
            ar: 'خطأ اتصال أثناء معالجة السحب',
            fr: 'Erreur réseau lors du retrait',
            es: 'Error de red durante el retiro',
            de: 'Netzwerkfehler bei Auszahlung',
            tr: 'Çekim sırasında ağ hatası',
          }),
          undefined,
          'warning'
        );
        return false;
      }

      const defaultNote = translateTriOrMulti(preferredLanguage, {
        en: `Pi withdrawal to ${resolvedDest}`,
        ar: `سحب Pi إلى ${resolvedDest}`,
        fr: `Retrait Pi vers ${resolvedDest}`,
        es: `Retiro Pi a ${resolvedDest}`,
        de: `Pi-Auszahlung an ${resolvedDest}`,
        tr: `${resolvedDest} adresine Pi çekimi`,
      });

      const tx: WalletTransaction = {
        id: `wtx-out-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        type: 'withdraw',
        amountPi: cleanAmount,
        status: 'completed',
        note: (note?.trim() || defaultNote).slice(0, 160),
        counterparty: resolvedDest,
        txid: txid || receiptId,
        a2uOnChain,
        createdAt: new Date().toISOString(),
      };

      let debited = false;
      persistAndSetProfile((prev) => {
        const bal = prev.testPiBalance ?? 0;
        if (cleanAmount > bal) return prev;
        debited = true;
        return {
          ...prev,
          testPiBalance: round4(Math.max(0, bal - cleanAmount)),
          walletHistory: [tx, ...(prev.walletHistory ?? [])].slice(0, 50),
        };
      });

      if (!debited) return false;

      playRewardChime();
      if (googleUser?.uid && googleUser.emailVerified) {
        void addNotificationToFirestore(googleUser.uid, {
          title: `-${cleanAmount} π Withdrawn`,
          body: defaultNote,
          category: 'pi_reward',
          read: false,
        }).catch(() => {});
      }

      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: `Withdrew ${cleanAmount} π`,
          ar: `تم سحب ${cleanAmount} π بنجاح`,
          fr: `Retrait de ${cleanAmount} π effectué`,
          es: `Retiro de ${cleanAmount} π completado`,
          de: `${cleanAmount} π ausgezahlt`,
          tr: `${cleanAmount} π çekildi`,
        }),
        resolvedDest,
        'success'
      );
      return true;
    },
    [
      googleUser?.emailVerified,
      googleUser?.uid,
      persistAndSetProfile,
      preferredLanguage,
      profile.handle,
      profile.piWalletAddress,
      profile.testPiBalance,
      showToast,
    ]
  );

  const activateSubscriptionTier = useCallback(
    (
      tierId: Exclude<SubscriptionTierId, 'free'>,
      paymentMethod: 'pi_sdk' | 'pi_wallet',
      paymentId?: string
    ): boolean => {
      const spec = getSubscriptionPlan(tierId);
      if (!spec) return false;
      const price = spec.pricePi;
      const planTitle = spec.titles[preferredLanguage] || spec.titles.en;

      if (paymentMethod === 'pi_wallet' && (profile.testPiBalance ?? 0) < price) {
        showToast(
          translateTriOrMulti(preferredLanguage, {
            en: `You need ${price} π in your wallet for ${planTitle}`,
            ar: `تحتاج إلى ${price} π في محفظتك لتفعيل ${planTitle}`,
            fr: `Solde requis : ${price} π pour ${planTitle}`,
            es: `Necesitas ${price} π en tu billetera para ${planTitle}`,
            de: `Du benötigst ${price} π im Wallet für ${planTitle}`,
            tr: `${planTitle} için cüzdanınızda ${price} π gerekir`,
          }),
          undefined,
          'warning'
        );
        return false;
      }

      let activated = false;
      persistAndSetProfile((prev) => {
        if (paymentMethod === 'pi_wallet' && (prev.testPiBalance ?? 0) < price) {
          return prev;
        }
        activated = true;
        const now = Date.now();
        const existingSameTier =
          prev.subscription?.status === 'active' &&
          getEffectiveSubscriptionTier(prev.subscription) === tierId
            ? Date.parse(prev.subscription.expiresAt)
            : 0;
        const baseTime =
          Number.isFinite(existingSameTier) && existingSameTier > now ? existingSameTier : now;
        const expiresAt = new Date(
          baseTime + spec.durationDays * 24 * 60 * 60 * 1000
        ).toISOString();

        const planId: MonthlySubscriptionState['planId'] =
          tierId === 'pro'
            ? 'pro_monthly'
            : tierId === 'growth'
              ? 'growth_monthly'
              : 'starter_monthly';

        const nextSub: MonthlySubscriptionState = {
          tierId,
          planId,
          status: 'active',
          amountPi: price,
          startedAt: new Date(now).toISOString(),
          expiresAt,
          paymentMethod,
          lastPaymentId: paymentId?.slice(0, 128),
        };

        const subTx: WalletTransaction = {
          id: `wtx-sub-${now}`,
          type: 'subscription',
          amountPi: price,
          status: 'completed',
          note: `${planTitle} (${spec.durationDays}d · ${price} π)`,
          paymentId: paymentId?.slice(0, 128),
          createdAt: new Date(now).toISOString(),
        };

        return {
          ...prev,
          testPiBalance:
            paymentMethod === 'pi_wallet'
              ? round4(Math.max(0, (prev.testPiBalance ?? 0) - price))
              : prev.testPiBalance ?? 0,
          subscription: nextSub,
          walletHistory: [subTx, ...(prev.walletHistory ?? [])].slice(0, 50),
        };
      }, `${planTitle} Activated`);

      if (!activated) return false;

      playRewardChime();
      if (googleUser?.uid && googleUser.emailVerified) {
        void addNotificationToFirestore(googleUser.uid, {
          title: `${planTitle} Activated`,
          body: `Active for ${spec.durationDays} days via ${paymentMethod === 'pi_sdk' ? 'Pi Network' : 'App Wallet'}.`,
          category: 'pi_reward',
          read: false,
        }).catch(() => {});
      }

      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: `${planTitle} Activated!`,
          ar: `تم تفعيل ${planTitle} بنجاح!`,
          fr: `${planTitle} activé !`,
          es: `¡${planTitle} activado!`,
          de: `${planTitle} aktiviert!`,
          tr: `${planTitle} Aktifleştirildi!`,
        }),
        spec.taglines[preferredLanguage] || spec.taglines.en,
        'success'
      );
      return true;
    },
    [
      googleUser?.emailVerified,
      googleUser?.uid,
      persistAndSetProfile,
      preferredLanguage,
      profile.testPiBalance,
      showToast,
    ]
  );

  const cancelMonthlySubscription = useCallback(() => {
    persistAndSetProfile((prev) => {
      if (!prev.subscription) return prev;
      return {
        ...prev,
        subscription: {
          ...prev.subscription,
          status: 'cancelled',
        },
      };
    });
    showToast(
      translateTriOrMulti(preferredLanguage, {
        en: 'Subscription cancelled',
        ar: 'تم إلغاء الاشتراك الشهري',
        fr: 'Abonnement annulé',
        es: 'Suscripción cancelada',
        de: 'Abonnement gekündigt',
        tr: 'Abonelik iptal edildi',
      }),
      undefined,
      'info'
    );
  }, [persistAndSetProfile, preferredLanguage, showToast]);

  const profileWithReconciledWeek = useMemo<LearnerProfile>(
    () => ({
      ...profile,
      weeklyDays: reconciledWeeklyDays,
    }),
    [profile, reconciledWeeklyDays]
  );

  const value = useMemo<SkillQuestContextValue>(
    () => ({
      currentView,
      selectedQuestId,
      selectedSubSkillId,
      selectedCourseId,
      selectedLessonId,
      selectedWalletTab,
      setSelectedWalletTab,
      exploreCategoryFilter,
      profile: profileWithReconciledWeek,
      levelInfo,
      toast,
      levelUpEvent,
      todayDateKey,
      hasClaimedDailyToday,
      hasMinedToday,
      isMiningActive,
      isMiningReadyToClaim,
      miningTimeRemainingMs,
      miningYieldBreakdown,
      learningMemory,
      aiStudioLaunchIntent,
      preferredLanguage,
      setPreferredLanguage,
      isLessonTheaterActive,
      setLessonTheaterActive,
      cloudNotifications,
      markCloudNotificationRead,
      dailyCheckInModalOpen,
      setDailyCheckInModalOpen,
      navigate,
      openSubSkillLesson,
      openCourse,
      autoLaunchCourseTheater,
      setAutoLaunchCourseTheater,
      grantCurriculumXp,
      openAiStudio,
      clearAiStudioLaunchIntent,
      applyTutorMemoryUpdate,
      markTopicUnderstood,
      flagTopicForReview,
      addLearningGoal,
      removeLearningGoal,
      hasCompletedOnboarding,
      markOnboardingCompleted,
      setExploreCategoryFilter,
      enrollInPath,
      selectCurriculumAndStart,
      completeLesson,
      saveLessonSessionProgress,
      saveLessonEvaluationScore,
      linkPiAccountHandle,
      hydratePiCloudAccount,
      clearPiCloudAccount,
      toggleQuestRequirement,
      submitQuestProject,
      completeAssessment,
      claimDailyReward,
      startMiningSession,
      claimDailyMining,
      repairMissedDay,
      claimAdBonusXp,
      remainingDailyAdBonuses,
      claimSpecialReward,
      activeSubscription,
      effectiveSubscriptionTier,
      isSubscribed,
      isProSubscribed,
      canAccessLiveVoice,
      canAccessFullAi,
      freeAiTurnsRemaining,
      consumeFreeAiTurn,
      starterSubSkillId,
      isSubSkillAccessible,
      isLessonAccessible,
      savePiWalletAddress,
      depositTestPi,
      withdrawTestPi,
      activateSubscriptionTier,
      cancelMonthlySubscription,
      dismissLevelUp,
      dismissToast,
      showToast,
    }),
    [
      currentView,
      selectedQuestId,
      selectedSubSkillId,
      selectedCourseId,
      selectedLessonId,
      selectedWalletTab,
      exploreCategoryFilter,
      profileWithReconciledWeek,
      levelInfo,
      toast,
      levelUpEvent,
      todayDateKey,
      hasClaimedDailyToday,
      hasMinedToday,
      isMiningActive,
      isMiningReadyToClaim,
      miningTimeRemainingMs,
      miningYieldBreakdown,
      learningMemory,
      aiStudioLaunchIntent,
      preferredLanguage,
      setPreferredLanguage,
      isLessonTheaterActive,
      cloudNotifications,
      markCloudNotificationRead,
      dailyCheckInModalOpen,
      navigate,
      openSubSkillLesson,
      openCourse,
      autoLaunchCourseTheater,
      grantCurriculumXp,
      openAiStudio,
      clearAiStudioLaunchIntent,
      applyTutorMemoryUpdate,
      markTopicUnderstood,
      flagTopicForReview,
      addLearningGoal,
      removeLearningGoal,
      hasCompletedOnboarding,
      markOnboardingCompleted,
      enrollInPath,
      selectCurriculumAndStart,
      completeLesson,
      saveLessonSessionProgress,
      saveLessonEvaluationScore,
      linkPiAccountHandle,
      hydratePiCloudAccount,
      clearPiCloudAccount,
      toggleQuestRequirement,
      submitQuestProject,
      completeAssessment,
      claimDailyReward,
      startMiningSession,
      claimDailyMining,
      repairMissedDay,
      claimAdBonusXp,
      remainingDailyAdBonuses,
      claimSpecialReward,
      activeSubscription,
      effectiveSubscriptionTier,
      isSubscribed,
      isProSubscribed,
      canAccessLiveVoice,
      canAccessFullAi,
      freeAiTurnsRemaining,
      consumeFreeAiTurn,
      starterSubSkillId,
      isSubSkillAccessible,
      isLessonAccessible,
      savePiWalletAddress,
      depositTestPi,
      withdrawTestPi,
      activateSubscriptionTier,
      cancelMonthlySubscription,
      dismissLevelUp,
      dismissToast,
      showToast,
    ]
  );

  return <SkillQuestContext.Provider value={value}>{children}</SkillQuestContext.Provider>;
}

export function useSkillQuest() {
  const ctx = useContext(SkillQuestContext);
  if (!ctx) {
    throw new Error('useSkillQuest must be used within SkillQuestProvider');
  }
  return ctx;
}

export { getInitialProfile };
