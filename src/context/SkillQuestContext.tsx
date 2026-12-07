import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  ACHIEVEMENTS,
  calculateLevelInfo,
  computeAssessmentRecommendation,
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
import { storageRepository } from '../services/storageRepository';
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
  TokenTransaction,
  ViewRoute,
  WalletTransaction,
} from '../types/skillquest';

export const MONTHLY_SUBSCRIPTION_PRICE_PI = 5;

export interface MiningYieldBreakdown {
  base: number;
  levelBonus: number;
  streakBonus: number;
  lessonsBonus: number;
  total: number;
}

export interface ToastMessage {
  id: number;
  title: string;
  description?: string;
  tone: 'success' | 'info' | 'warning';
}

export type WalletTabOption = 'entry' | 'deposit' | 'withdraw';

interface NavigateOptions {
  questId?: string;
  categoryFilter?: SkillCategoryId | 'all';
  subSkillId?: string;
  lessonId?: string;
  walletTab?: WalletTabOption;
}

interface SkillQuestContextValue {
  currentView: ViewRoute;
  selectedQuestId: string;
  selectedSubSkillId: string;
  selectedLessonId: string | null;
  selectedWalletTab: WalletTabOption;
  setSelectedWalletTab: (tab: WalletTabOption) => void;
  exploreCategoryFilter: SkillCategoryId | 'all';
  profile: LearnerProfile;
  levelInfo: ReturnType<typeof calculateLevelInfo>;
  toast: ToastMessage | null;
  levelUpEvent: LevelUpEvent | null;
  hasClaimedDailyToday: boolean;
  hasMinedToday: boolean;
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
  resetCurrentProfile: () => void;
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
  toggleQuestRequirement: (questId: string, reqId: string) => void;
  submitQuestProject: (questId: string, input: QuestSubmissionInput) => Promise<PortfolioProject>;
  completeAssessment: (answers: AssessmentAnswers) => AssessmentResult;
  toggleWeeklyDay: (dayIndex: number) => void;
  claimDailyReward: () => void;
  claimDailyMining: (adId?: string) => void;
  repairMissedDay: (dayIndex: number, adId?: string) => void;
  claimAdBonusXp: (adId: string) => void;
  remainingDailyAdBonuses: number;
  claimSpecialReward: (threshold: number) => void;
  activeSubscription: MonthlySubscriptionState | null;
  isProSubscribed: boolean;
  savePiWalletAddress: (address: string) => void;
  depositTestPi: (
    amount: number,
    method: 'pi_sdk' | 'manual_entry',
    note?: string,
    paymentId?: string,
    txid?: string
  ) => boolean;
  withdrawTestPi: (amount: number, recipientAddress: string, note?: string) => Promise<boolean>;
  activateMonthlySubscription: (
    paymentMethod: 'pi_sdk' | 'test_pi_wallet',
    paymentId?: string
  ) => boolean;
  cancelMonthlySubscription: () => void;
  dismissLevelUp: () => void;
  dismissToast: () => void;
  showToast: (title: string, description?: string, tone?: ToastMessage['tone']) => void;
}

const SkillQuestContext = createContext<SkillQuestContextValue | null>(null);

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

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function SkillQuestProvider({ children }: { children: React.ReactNode }) {
  const { googleUser } = useAuth();
  const [currentView, setCurrentView] = useState<ViewRoute>('landing');
  const [selectedQuestId, setSelectedQuestId] = useState<string>(QUESTS[0].id);
  const [profile, setProfile] = useState<LearnerProfile>(() => storageRepository.loadProfile());
  const [selectedSubSkillId, setSelectedSubSkillId] = useState<string>(
    () => profile.activeSubSkillId ?? SUB_SKILLS[4]?.id ?? SUB_SKILLS[0].id
  );
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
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

  const firestoreHydratedUidRef = useRef<string | null>(null);
  const firestoreSyncTimerRef = useRef<number | null>(null);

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

  // Hydrate learner profile and live notifications from Firestore on Google Sign-In
  useEffect(() => {
    if (!googleUser || !googleUser.emailVerified) {
      firestoreHydratedUidRef.current = null;
      setCloudNotifications([]);
      return;
    }

    let cancelled = false;
    const uid = googleUser.uid;

    const hydrate = async () => {
      try {
        const merged = await ensureFirestoreUserProfile(uid, profile, {
          email: googleUser.email,
          authProvider: 'google',
        });
        if (!cancelled && merged) {
          firestoreHydratedUidRef.current = uid;
          const display = googleUser.displayName?.trim();
          const emailPrefix = googleUser.email?.split('@')[0];
          const isPlaceholder =
            !merged.displayName ||
            merged.displayName === 'SkillQuest Learner' ||
            merged.displayName === 'Alex Rivera' ||
            merged.displayName === 'Maya Lin';
          const finalProfile: LearnerProfile = {
            ...merged,
            displayName: isPlaceholder && display ? display : merged.displayName,
            handle:
              merged.handle === 'learner' && emailPrefix
                ? emailPrefix.toLowerCase().replace(/[^a-z0-9._-]/g, '') || 'learner'
                : merged.handle,
            avatarUrl: merged.avatarUrl || googleUser.photoURL || undefined,
          };
          setProfile(finalProfile);
          storageRepository.saveProfile(finalProfile);
        }
      } catch {
        // Keep local fallback seamlessly if offline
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleUser?.uid, googleUser?.emailVerified]);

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
      }).catch(() => {});
    }, 650);

    return () => {
      if (firestoreSyncTimerRef.current) {
        window.clearTimeout(firestoreSyncTimerRef.current);
      }
    };
  }, [googleUser, profile]);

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

  const navigate = useCallback((view: ViewRoute, options?: NavigateOptions) => {
    if (options?.questId) {
      setSelectedQuestId(options.questId);
    }
    if (options?.categoryFilter) {
      setExploreCategoryFilter(options.categoryFilter);
    }
    if (options?.subSkillId) {
      setSelectedSubSkillId(options.subSkillId);
    }
    if (options?.lessonId !== undefined) {
      setSelectedLessonId(options.lessonId);
    }
    if (options?.walletTab) {
      setSelectedWalletTab(options.walletTab);
    }
    if (view !== 'sub-skill') {
      setLessonTheaterActive(false);
    }
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openSubSkillLesson = useCallback(
    (subSkillId: string, lessonId?: string) => {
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
      const hasDefaultHandle =
        !prev.handle ||
        prev.handle === 'learner' ||
        prev.handle === 'alexrivera.pi' ||
        prev.handle === 'mayalin.pi';
      const hasDefaultName =
        !prev.displayName ||
        prev.displayName === 'SkillQuest Learner' ||
        prev.displayName === 'Alex Rivera' ||
        prev.displayName === 'Maya Lin';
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

  const resetCurrentProfile = useCallback(() => {
    const reset = storageRepository.resetProfile();
    setProfile(reset);
    setLevelUpEvent(null);
    showToast(
      translateTriOrMulti(preferredLanguage, {
        en: 'Progress reset',
        ar: 'تمت إعادة تعيين التقدّم',
        fr: 'Progression réinitialisée',
        es: 'Progreso restablecido',
        de: 'Fortschritt zurückgesetzt',
        tr: 'İlerleme sıfırlandı',
      }),
      translateTriOrMulti(preferredLanguage, {
        en: 'Profile restored to Level 1 starting state.',
        ar: 'تمت استعادة الحساب إلى نقطة البداية (المستوى 1).',
        fr: 'Profil réinitialisé au Niveau 1.',
        es: 'Perfil restaurado al Nivel 1.',
        de: 'Profil auf Level 1 zurückgesetzt.',
        tr: 'Profil Seviye 1 başlangıç durumuna sıfırlandı.',
      }),
      'info'
    );
  }, [preferredLanguage, showToast]);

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
      openSubSkillLesson(matchingSubSkill.id);
    },
    [openSubSkillLesson, persistAndSetProfile, preferredLanguage, showToast]
  );

  const activeSubscription = useMemo<MonthlySubscriptionState | null>(() => {
    const sub = profile.subscription;
    if (!sub || sub.status !== 'active') return null;
    const expiresMs = Date.parse(sub.expiresAt);
    if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) return null;
    return sub;
  }, [profile.subscription]);

  const isProSubscribed = Boolean(activeSubscription);

  const completeLesson = useCallback(
    (subSkillId: string, lessonId: string, xpReward: number, quizScore?: number) => {
      const subSkill = getSubSkillById(subSkillId);
      const alreadyDone = (profile.completedLessonIds ?? []).includes(lessonId);
      const baseXp = alreadyDone ? 0 : xpReward;
      const awardedXp = isProSubscribed ? Math.round(baseXp * 1.25) : baseXp;
      const awardedSqt = alreadyDone ? 0 : 5;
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
            skillTokens: (prev.skillTokens ?? 0) + awardedSqt,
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
    [isProSubscribed, persistAndSetProfile, preferredLanguage, profile.completedLessonIds, showToast]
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

  const toggleWeeklyDay = useCallback(
    (dayIndex: number) => {
      persistAndSetProfile((prev) => {
        const updatedDays = prev.weeklyDays.map((d, idx) =>
          idx === dayIndex
            ? {
                ...d,
                completed: !d.completed,
                minutes: !d.completed ? Math.max(25, d.minutes || 30) : 0,
              }
            : d
        );
        return {
          ...prev,
          weeklyDays: updatedDays,
        };
      });
    },
    [persistAndSetProfile]
  );

  const hasClaimedDailyToday = profile.lastDailyClaimDate === getTodayKey();

  const claimDailyReward = useCallback(() => {
    const today = getTodayKey();
    if (profile.lastDailyClaimDate === today) {
      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: 'Daily reward already claimed',
          ar: 'تم استلام المكافأة اليومية بالفعل',
          fr: 'Récompense déjà réclamée aujourd’hui',
          es: 'Recompensa diaria ya reclamada',
          de: 'Tagesbelohnung bereits abgeholt',
          tr: 'Günlük ödül zaten alındı',
        }),
        translateTriOrMulti(preferredLanguage, {
          en: 'Come back tomorrow to extend your streak.',
          ar: 'عد غداً لمواصلة سلسلتك اليومية.',
          fr: 'Revenez demain pour prolonger votre série.',
          es: 'Vuelve mañana para ampliar tu racha.',
          de: 'Komm morgen wieder, um deine Serie fortzusetzen.',
          tr: 'Serini uzatmak için yarın tekrar gel.',
        }),
        'info'
      );
      return;
    }

    const baseBonus = profile.streakDays >= 6 ? 75 : 35;
    const dailyBonus = isProSubscribed ? Math.round(baseBonus * 1.25) : baseBonus;
    const targetDayLabel =
      profile.weeklyDays.find((d) => !d.completed)?.day ??
      profile.weeklyDays[profile.weeklyDays.length - 1]?.day ??
      'Today';

    persistAndSetProfile((prev) => {
      const nextStreak = prev.streakDays + 1;
      const firstIncompleteIdx = prev.weeklyDays.findIndex((d) => !d.completed);
      const updatedDays = prev.weeklyDays.map((d, idx) =>
        idx === (firstIncompleteIdx >= 0 ? firstIncompleteIdx : prev.weeklyDays.length - 1)
          ? { ...d, completed: true, minutes: Math.max(25, d.minutes || 30) }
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
        body: `Streak extended on ${targetDayLabel}.`,
        category: 'streak',
        read: false,
      }).catch(() => {});
    }

    showToast(
      translateTriOrMulti(preferredLanguage, {
        en: `Daily streak reward claimed (+${dailyBonus} XP)`,
        ar: `تم استلام مكافأة السلسلة اليومية (+${dailyBonus} XP)`,
        fr: `Récompense quotidienne réclamée (+${dailyBonus} XP)`,
        es: `Recompensa diaria reclamada (+${dailyBonus} XP)`,
        de: `Tägliche Belohnung erhalten (+${dailyBonus} XP)`,
        tr: `Günlük seri ödülü alındı (+${dailyBonus} XP)`,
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
            en: 'Streak extended—keep building momentum.',
            ar: 'تم تمديد سلسلتك — واصل التقدم!',
            fr: 'Série prolongée — continuez sur votre lancée.',
            es: 'Racha extendida: sigue sumando impulso.',
            de: 'Serie verlängert — bleib am Ball!',
            tr: 'Seri uzatıldı — ivmeni koru.',
          })
    );
  }, [
    googleUser?.emailVerified,
    googleUser?.uid,
    isProSubscribed,
    persistAndSetProfile,
    preferredLanguage,
    profile.lastDailyClaimDate,
    profile.streakDays,
    profile.weeklyDays,
    showToast,
  ]);

  const repairMissedDay = useCallback(
    (dayIndex: number, adId?: string) => {
      const targetDay = profile.weeklyDays[dayIndex];
      if (!targetDay || targetDay.completed) return;

      const repairBonusXp = 20;
      persistAndSetProfile((prev) => {
        const updatedDays = prev.weeklyDays.map((d, idx) =>
          idx === dayIndex ? { ...d, completed: true, minutes: Math.max(25, d.minutes || 25) } : d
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
          dateKey: getTodayKey(),
          dayLabel: targetDay.day,
          status: 'repaired',
          xpEarned: repairBonusXp,
          adId,
        }).catch(() => {});
        void addNotificationToFirestore(googleUser.uid, {
          title: `Streak Day Repaired (${targetDay.day})`,
          body: `Missed check-in restored via Pi Ad (+${repairBonusXp} XP).`,
          category: 'streak',
          read: false,
        }).catch(() => {});
      }

      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: `Repaired ${targetDay.day} (+${repairBonusXp} XP)`,
          ar: `تم إصلاح يوم ${targetDay.day} (+${repairBonusXp} XP)`,
          fr: `Jour ${targetDay.day} réparé (+${repairBonusXp} XP)`,
          es: `Día ${targetDay.day} reparado (+${repairBonusXp} XP)`,
          de: `${targetDay.day} wiederhergestellt (+${repairBonusXp} XP)`,
          tr: `${targetDay.day} onarıldı (+${repairBonusXp} XP)`,
        }),
        translateTriOrMulti(preferredLanguage, {
          en: 'Your streak day has been restored.',
          ar: 'تم ترقيع اليوم الفائت بنجاح.',
          fr: 'Votre série a été restaurée.',
          es: 'Tu racha fue restaurada.',
          de: 'Dein verpasster Tag wurde gerettet.',
          tr: 'Seri günün başarıyla onarıldı.',
        }),
        'success'
      );
    },
    [
      googleUser?.emailVerified,
      googleUser?.uid,
      persistAndSetProfile,
      preferredLanguage,
      profile.weeklyDays,
      showToast,
    ]
  );

  const AD_BONUS_STORAGE_KEY = 'sq_pi_ad_bonus_claims_v1';
  const MAX_DAILY_AD_BONUSES = 3;

  const readAdBonusState = useCallback((): { date: string; count: number; adIds: string[] } => {
    const today = getTodayKey();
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

      const bonusXp = isProSubscribed ? 38 : 30;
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
      googleUser?.emailVerified,
      googleUser?.uid,
      isProSubscribed,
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

  const hasMinedToday = profile.lastMiningClaimDate === getTodayKey();

  const miningYieldBreakdown = useMemo<MiningYieldBreakdown>(() => {
    const base = 2;
    const levelBonus = levelInfo.level;
    const streakBonus = Math.min(10, profile.miningStreakDays ?? 0);
    const lessonsBonus = Math.min(
      15,
      Math.floor((profile.completedLessonIds?.length ?? 0) * 0.5)
    );
    return {
      base,
      levelBonus,
      streakBonus,
      lessonsBonus,
      total: base + levelBonus + streakBonus + lessonsBonus,
    };
  }, [levelInfo.level, profile.completedLessonIds, profile.miningStreakDays]);

  const claimDailyMining = useCallback(
    (adId?: string) => {
      const MINING_COMING_SOON_LOCKED = true;
      if (MINING_COMING_SOON_LOCKED) {
        showToast(
          translateTriOrMulti(preferredLanguage, {
            en: 'SQT Mining — Coming Soon',
            ar: 'التعدين قريباً — Coming Soon',
            fr: 'Minage SQT — Bientôt disponible',
            es: 'Minería SQT — Próximamente',
            de: 'SQT-Mining — Demnächst',
            tr: 'SQT Madenciliği — Yakında',
          }),
          translateTriOrMulti(preferredLanguage, {
            en: 'Daily mining is temporarily locked while we finalize the next mining release.',
            ar: 'نظام التعدين اليومي مغلق مؤقتاً حتى اكتمال التحديث القادم.',
            fr: 'Le minage quotidien est temporairement verrouillé avant la prochaine version.',
            es: 'La minería diaria está bloqueada temporalmente hasta la próxima actualización.',
            de: 'Das tägliche Mining ist vorübergehend bis zum nächsten Update gesperrt.',
            tr: 'Günlük madencilik bir sonraki sürüm hazırlanana kadar geçici olarak kilitlidir.',
          }),
          'info'
        );
        return;
      }

      const today = getTodayKey();
      if (profile.lastMiningClaimDate === today) {
        showToast(
          translateTriOrMulti(preferredLanguage, {
            en: 'Daily SQT already mined',
            ar: 'تم تعدين حصة SQT اليومية بالفعل',
            fr: 'SQT quotidien déjà miné',
            es: 'SQT diario ya minado',
            de: 'Tägliches SQT bereits gemint',
            tr: 'Günlük SQT zaten kazıldı',
          }),
          translateTriOrMulti(preferredLanguage, {
            en: 'Return tomorrow for your next session.',
            ar: 'عد غداً للحصول على دورتك القادمة.',
            fr: 'Revenez demain pour votre prochaine session.',
            es: 'Vuelve mañana para tu próxima sesión.',
            de: 'Komm morgen wieder für die nächste Sitzung.',
            tr: 'Bir sonraki oturum için yarın tekrar gel.',
          }),
          'info'
        );
        return;
      }

      const yesterdayKey = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
      let creditedAmount = miningYieldBreakdown.total;

      persistAndSetProfile((prev) => {
        if (prev.lastMiningClaimDate === today) return prev;
        const prevLevel = calculateLevelInfo(prev.xp).level;
        const base = 2;
        const levelBonus = prevLevel;
        const streakBonus = Math.min(10, prev.miningStreakDays ?? 0);
        const lessonsBonus = Math.min(
          15,
          Math.floor((prev.completedLessonIds?.length ?? 0) * 0.5)
        );
        const yieldAmount = base + levelBonus + streakBonus + lessonsBonus;
        creditedAmount = yieldAmount;

        const nextMiningStreak =
          prev.lastMiningClaimDate === yesterdayKey ? (prev.miningStreakDays ?? 0) + 1 : 1;

        const tx: TokenTransaction = {
          id: `sqt-mine-${Date.now()}`,
          amount: yieldAmount,
          source: 'mining',
          label: adId
            ? `Daily Pi Ad Mining (${today})`
            : `Daily SQT Mining (${today})`,
          createdAt: new Date().toISOString(),
        };

        return {
          ...prev,
          skillTokens: (prev.skillTokens ?? 0) + yieldAmount,
          miningStreakDays: nextMiningStreak,
          lastMiningClaimDate: today,
          miningPowerLevel: Math.max(1, prevLevel),
          tokenHistory: [tx, ...(prev.tokenHistory ?? [])].slice(0, 50),
        };
      });

      playRewardChime();

      if (googleUser?.uid && googleUser.emailVerified) {
        void addNotificationToFirestore(googleUser.uid, {
          title: `Daily SQT Mined (+${creditedAmount} SQT)`,
          body: adId
            ? `Verified Pi Rewarded Ad session (${adId.slice(0, 24)}).`
            : `Daily mining yield credited for ${today}.`,
          category: 'pi_reward',
          read: false,
        }).catch(() => {});
      }

      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: `+${creditedAmount} SQT mined!`,
          ar: `تم تعدين +${creditedAmount} SQT بنجاح!`,
          fr: `+${creditedAmount} SQT minés !`,
          es: `¡+${creditedAmount} SQT minados!`,
          de: `+${creditedAmount} SQT gemint!`,
          tr: `+${creditedAmount} SQT kazıldı!`,
        }),
        translateTriOrMulti(preferredLanguage, {
          en: 'Your daily mining yield has been added to your SQT balance.',
          ar: 'تمت إضافة عائد التعدين اليومي إلى رصيدك من SQT.',
          fr: 'Votre rendement quotidien a été ajouté à votre solde SQT.',
          es: 'Tu rendimiento diario se sumó a tu saldo SQT.',
          de: 'Dein täglicher Ertrag wurde deinem SQT-Konto gutgeschrieben.',
          tr: 'Günlük kazım ödülün SQT bakiyene eklendi.',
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
      profile.lastMiningClaimDate,
      showToast,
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
          en: 'Pi wallet address saved',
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
      method: 'pi_sdk' | 'manual_entry',
      note?: string,
      paymentId?: string,
      txid?: string
    ): boolean => {
      if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) {
        showToast(
          translateTriOrMulti(preferredLanguage, {
            en: 'Enter a valid Pi amount',
            ar: 'أدخل مبلغ Pi صالحاً',
            fr: 'Montant Pi invalide',
            es: 'Ingresa un monto Pi válido',
            de: 'Gültigen Pi-Betrag eingeben',
            tr: 'Geçerli bir Pi tutarı girin',
          }),
          undefined,
          'warning'
        );
        return false;
      }

      const cleanAmount = Math.round(amount * 10000) / 10000;
      const defaultNote =
        method === 'pi_sdk'
          ? translateTriOrMulti(preferredLanguage, {
              en: 'Pi Deposit',
              ar: 'إيداع Pi',
              fr: 'Dépôt Pi',
              es: 'Depósito Pi',
              de: 'Pi-Einzahlung',
              tr: 'Pi Yatırma',
            })
          : translateTriOrMulti(preferredLanguage, {
              en: 'Direct Test-Pi Wallet Entry',
              ar: 'إدخال رصيد Test-Pi في المحفظة',
              fr: 'Entrée directe Test-Pi',
              es: 'Ingreso directo de Test-Pi',
              de: 'Direkte Test-Pi-Einbuchung',
              tr: 'Doğrudan Test-Pi Girişi',
            });

      const tx: WalletTransaction = {
        id: `wtx-in-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        type: method === 'pi_sdk' ? 'deposit' : 'entry',
        amountPi: cleanAmount,
        status: 'completed',
        note: (note?.trim() || defaultNote).slice(0, 160),
        paymentId: paymentId?.slice(0, 128),
        txid: txid?.slice(0, 160),
        createdAt: new Date().toISOString(),
      };

      persistAndSetProfile((prev) => ({
        ...prev,
        testPiBalance: Math.round(((prev.testPiBalance ?? 0) + cleanAmount) * 10000) / 10000,
        walletHistory: [tx, ...(prev.walletHistory ?? [])].slice(0, 50),
      }));

      playRewardChime();
      if (googleUser?.uid && googleUser.emailVerified) {
        void addNotificationToFirestore(googleUser.uid, {
          title: `+${cleanAmount} π Added`,
          body: tx.note,
          category: 'pi_reward',
          read: false,
        }).catch(() => {});
      }

      showToast(
        `+${cleanAmount} π`,
        tx.note,
        'success'
      );
      return true;
    },
    [googleUser?.emailVerified, googleUser?.uid, persistAndSetProfile, preferredLanguage, showToast]
  );

  const withdrawTestPi = useCallback(
    async (amount: number, recipientAddress: string, note?: string): Promise<boolean> => {
      const cleanAddress = recipientAddress.trim().slice(0, 128);
      const cleanAmount = Math.round(amount * 10000) / 10000;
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

      if (cleanAddress.length < 3) {
        showToast(
          translateTriOrMulti(preferredLanguage, {
            en: 'Enter your Pi username or wallet address',
            ar: 'أدخل اسم مستخدم Pi أو عنوان المحفظة',
            fr: 'Entrez votre nom Pi ou adresse wallet',
            es: 'Ingresa tu usuario Pi o dirección de billetera',
            de: 'Gib deinen Pi-Namen oder deine Wallet-Adresse ein',
            tr: 'Pi kullanıcı adınızı veya cüzdan adresinizi girin',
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
            ar: 'رصيد Pi غير كافٍ للسحب',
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

      let receiptId = `pi_wd_${Date.now()}`;
      try {
        const res = await fetch('/api/pi/wallet/withdraw', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'SkillQuest',
          },
          body: JSON.stringify({
            amountPi: cleanAmount,
            destination: cleanAddress,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { receiptId?: string };
          if (data.receiptId) receiptId = data.receiptId;
        }
      } catch {
        // Proceed with local + Firestore ledger sync if offline
      }

      const defaultNote = translateTriOrMulti(preferredLanguage, {
        en: `Pi withdrawal to ${cleanAddress}`,
        ar: `سحب Pi إلى ${cleanAddress}`,
        fr: `Retrait Pi vers ${cleanAddress}`,
        es: `Retiro Pi a ${cleanAddress}`,
        de: `Pi-Auszahlung an ${cleanAddress}`,
        tr: `${cleanAddress} adresine Pi çekimi`,
      });

      const tx: WalletTransaction = {
        id: `wtx-out-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        type: 'withdraw',
        amountPi: cleanAmount,
        status: 'completed',
        note: (note?.trim() || defaultNote).slice(0, 160),
        counterparty: cleanAddress,
        txid: receiptId,
        createdAt: new Date().toISOString(),
      };

      let debited = false;
      persistAndSetProfile((prev) => {
        const bal = prev.testPiBalance ?? 0;
        if (cleanAmount > bal) return prev;
        debited = true;
        return {
          ...prev,
          testPiBalance: Math.max(0, Math.round((bal - cleanAmount) * 10000) / 10000),
          piWalletAddress: prev.piWalletAddress || cleanAddress,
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
        cleanAddress,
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

  const activateMonthlySubscription = useCallback(
    (paymentMethod: 'pi_sdk' | 'test_pi_wallet', paymentId?: string): boolean => {
      const price = MONTHLY_SUBSCRIPTION_PRICE_PI;
      if (paymentMethod === 'test_pi_wallet' && (profile.testPiBalance ?? 0) < price) {
        showToast(
          translateTriOrMulti(preferredLanguage, {
            en: `You need ${price} π in your wallet to subscribe`,
            ar: `تحتاج إلى ${price} π في محفظتك لتفعيل الاشتراك`,
            fr: `Solde requis : ${price} π`,
            es: `Necesitas ${price} π en tu billetera`,
            de: `Du benötigst ${price} π im Wallet`,
            tr: `Abonelik için cüzdanınızda ${price} π gerekir`,
          }),
          undefined,
          'warning'
        );
        return false;
      }

      let activated = false;
      persistAndSetProfile((prev) => {
        if (paymentMethod === 'test_pi_wallet' && (prev.testPiBalance ?? 0) < price) {
          return prev;
        }
        activated = true;
        const now = Date.now();
        const existingEnd =
          prev.subscription?.status === 'active' ? Date.parse(prev.subscription.expiresAt) : 0;
        const baseTime = Number.isFinite(existingEnd) && existingEnd > now ? existingEnd : now;
        const expiresAt = new Date(baseTime + 30 * 24 * 60 * 60 * 1000).toISOString();

        const nextSub: MonthlySubscriptionState = {
          planId: 'pro_monthly',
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
          note: translateTriOrMulti(preferredLanguage, {
            en: 'SkillQuest Pro Monthly Subscription (30 days · Pi)',
            ar: 'الاشتراك الشهري SkillQuest Pro (30 يوماً · Pi)',
            fr: 'Abonnement Mensuel SkillQuest Pro (30 j · Pi)',
            es: 'Suscripción Mensual SkillQuest Pro (30 d · Pi)',
            de: 'SkillQuest Pro Monatsabo (30 Tage · Pi)',
            tr: 'SkillQuest Pro Aylık Abonelik (30 gün · Pi)',
          }),
          paymentId: paymentId?.slice(0, 128),
          createdAt: new Date(now).toISOString(),
        };

        return {
          ...prev,
          testPiBalance:
            paymentMethod === 'test_pi_wallet'
              ? Math.max(0, Math.round(((prev.testPiBalance ?? 0) - price) * 10000) / 10000)
              : prev.testPiBalance ?? 0,
          subscription: nextSub,
          walletHistory: [subTx, ...(prev.walletHistory ?? [])].slice(0, 50),
        };
      }, 'SkillQuest Pro Monthly Activated');

      if (!activated) return false;

      playRewardChime();
      if (googleUser?.uid && googleUser.emailVerified) {
        void addNotificationToFirestore(googleUser.uid, {
          title: 'SkillQuest Pro Monthly Activated',
          body: `Active for 30 days via ${paymentMethod === 'pi_sdk' ? 'Pi Network' : 'Pi Wallet'}.`,
          category: 'pi_reward',
          read: false,
        }).catch(() => {});
      }

      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: 'Monthly Subscription Activated!',
          ar: 'تم تفعيل الاشتراك الشهري بنجاح!',
          fr: 'Abonnement mensuel activé !',
          es: '¡Suscripción mensual activada!',
          de: 'Monatsabo aktiviert!',
          tr: 'Aylık Abonelik Aktifleştirildi!',
        }),
        translateTriOrMulti(preferredLanguage, {
          en: 'All Pro features (HD AI visuals, +25% XP boost & Streak Protection) are now unlocked.',
          ar: 'تم فتح جميع مزايا الاشتراك: شرائح HD بالذكاء الاصطناعي وزيادة +25% XP وحماية السلسلة.',
          fr: 'Visuels HD, +25% XP et protection de série débloqués.',
          es: 'Visuales HD, +25% XP y protección de racha desbloqueados.',
          de: 'HD-Visuals, +25% XP und Serienschutz sind jetzt freigeschaltet.',
          tr: 'HD görseller, +%25 XP ve seri koruması artık açık.',
        }),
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

  const value = useMemo<SkillQuestContextValue>(
    () => ({
      currentView,
      selectedQuestId,
      selectedSubSkillId,
      selectedLessonId,
      selectedWalletTab,
      setSelectedWalletTab,
      exploreCategoryFilter,
      profile,
      levelInfo,
      toast,
      levelUpEvent,
      hasClaimedDailyToday,
      hasMinedToday,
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
      resetCurrentProfile,
      enrollInPath,
      selectCurriculumAndStart,
      completeLesson,
      saveLessonSessionProgress,
      saveLessonEvaluationScore,
      linkPiAccountHandle,
      toggleQuestRequirement,
      submitQuestProject,
      completeAssessment,
      toggleWeeklyDay,
      claimDailyReward,
      claimDailyMining,
      repairMissedDay,
      claimAdBonusXp,
      remainingDailyAdBonuses,
      claimSpecialReward,
      activeSubscription,
      isProSubscribed,
      savePiWalletAddress,
      depositTestPi,
      withdrawTestPi,
      activateMonthlySubscription,
      cancelMonthlySubscription,
      dismissLevelUp,
      dismissToast,
      showToast,
    }),
    [
      currentView,
      selectedQuestId,
      selectedSubSkillId,
      selectedLessonId,
      selectedWalletTab,
      exploreCategoryFilter,
      profile,
      levelInfo,
      toast,
      levelUpEvent,
      hasClaimedDailyToday,
      hasMinedToday,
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
      openAiStudio,
      clearAiStudioLaunchIntent,
      applyTutorMemoryUpdate,
      markTopicUnderstood,
      flagTopicForReview,
      addLearningGoal,
      removeLearningGoal,
      hasCompletedOnboarding,
      markOnboardingCompleted,
      resetCurrentProfile,
      enrollInPath,
      selectCurriculumAndStart,
      completeLesson,
      saveLessonSessionProgress,
      saveLessonEvaluationScore,
      linkPiAccountHandle,
      toggleQuestRequirement,
      submitQuestProject,
      completeAssessment,
      toggleWeeklyDay,
      claimDailyReward,
      claimDailyMining,
      repairMissedDay,
      claimAdBonusXp,
      remainingDailyAdBonuses,
      claimSpecialReward,
      activeSubscription,
      isProSubscribed,
      savePiWalletAddress,
      depositTestPi,
      withdrawTestPi,
      activateMonthlySubscription,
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
