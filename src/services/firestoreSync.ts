import {
  auth,
  collection,
  db,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  handleFirestoreError,
  limit,
  onSnapshot,
  OperationType,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from '../lib/firebase';
import { normalizeLearningLanguage } from '../lib/languages';
import type { LearnerProfile, SkillCategoryId } from '../types/skillquest';

export interface FirestoreNotificationDoc {
  id: string;
  userId: string;
  title: string;
  body: string;
  category: 'pi_reward' | 'streak' | 'level_up' | 'system';
  read: boolean;
  createdAt?: unknown;
}

export interface FirestoreCheckInDoc {
  id: string;
  userId: string;
  dateKey: string;
  dayLabel: string;
  status: 'claimed' | 'repaired';
  xpEarned: number;
  adId?: string;
}

export interface FirestorePaymentDoc {
  id: string;
  userId: string;
  paymentId: string;
  amountPi: number;
  memo: string;
  status: 'pending' | 'completed' | 'cancelled';
  txid?: string;
  benefit:
    | 'supporter_badge'
    | 'streak_shield'
    | 'pro_pass'
    | 'wallet_deposit'
    | 'monthly_subscription';
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function safeInt(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue;
      if (typeof v === 'number' && !Number.isFinite(v)) continue;
      out[k] = stripUndefinedDeep(v);
    }
    return out as T;
  }
  return value;
}

const REQUIRED_USER_DOC_KEYS = [
  'uid',
  'email',
  'displayName',
  'handle',
  'preferredLanguage',
  'xp',
  'streakDays',
  'weeklyGoalXp',
  'weeklyEarnedXp',
  'enrolledPathIds',
  'completedQuestIds',
  'completedLessonIds',
  'unlockedAchievementIds',
  'createdAt',
  'updatedAt',
] as const;

const ALLOWED_USER_DOC_KEYS = new Set<string>([
  'uid',
  'email',
  'displayName',
  'handle',
  'headline',
  'bio',
  'avatarUrl',
  'authProvider',
  'piUsername',
  'preferredLanguage',
  'selectedCategoryId',
  'activeSubSkillId',
  'onboardingCompleted',
  'xp',
  'skillTokens',
  'miningStreakDays',
  'lastMiningClaimDate',
  'miningSessionStartedAt',
  'miningSessionEndsAt',
  'miningPowerLevel',
  'tokenHistory',
  'testPiBalance',
  'piWalletAddress',
  'walletHistory',
  'subscription',
  'streakDays',
  'repairedDaysCount',
  'lastDailyClaimDate',
  'weeklyGoalXp',
  'weeklyEarnedXp',
  'enrolledPathIds',
  'completedQuestIds',
  'completedLessonIds',
  'lessonQuizScores',
  'lessonSessionProgress',
  'lastLessonBySubSkill',
  'questChecklist',
  'portfolioProjects',
  'assessmentResult',
  'learningMemory',
  'unlockedAchievementIds',
  'claimedRewardMilestones',
  'weeklyDays',
  'skillsProgress',
  'createdAt',
  'updatedAt',
]);

const VALID_LANGUAGES = new Set(['en', 'ar', 'fr', 'es', 'de', 'tr']);
const VALID_AUTH_PROVIDERS = new Set(['google', 'pi', 'hybrid']);

function isNonNegativeBoundedNumber(val: unknown, min: number, max: number): boolean {
  return typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max;
}

function needsUserDocMigration(data: Record<string, unknown>, uid: string): boolean {
  if (data.uid !== uid) return true;
  if (typeof data.email !== 'string' || data.email.length > 200) return true;
  if (typeof data.displayName !== 'string' || data.displayName.length < 1 || data.displayName.length > 100) return true;
  if (typeof data.handle !== 'string' || data.handle.length < 1 || data.handle.length > 64) return true;
  if (typeof data.preferredLanguage !== 'string' || !VALID_LANGUAGES.has(data.preferredLanguage)) return true;
  if ('authProvider' in data && (typeof data.authProvider !== 'string' || !VALID_AUTH_PROVIDERS.has(data.authProvider))) return true;
  if (!(data.createdAt instanceof Timestamp)) return true;
  if (!(data.updatedAt instanceof Timestamp)) return true;
  if (!isNonNegativeBoundedNumber(data.xp, 0, 10000000)) return true;
  if (!isNonNegativeBoundedNumber(data.streakDays, 0, 10000)) return true;
  if (!isNonNegativeBoundedNumber(data.weeklyGoalXp, 0, 100000)) return true;
  if (!isNonNegativeBoundedNumber(data.weeklyEarnedXp, 0, 1000000)) return true;
  if ('miningPowerLevel' in data && !isNonNegativeBoundedNumber(data.miningPowerLevel, 1, 1000)) return true;
  if ('assessmentResult' in data && data.assessmentResult !== null && !isPlainObject(data.assessmentResult)) return true;
  if ('learningMemory' in data && data.learningMemory !== null && !isPlainObject(data.learningMemory)) return true;
  if ('subscription' in data && data.subscription !== null && !isPlainObject(data.subscription)) return true;
  if (!Array.isArray(data.enrolledPathIds) || data.enrolledPathIds.length > 60) return true;
  if (!Array.isArray(data.completedQuestIds) || data.completedQuestIds.length > 200) return true;
  if (!Array.isArray(data.completedLessonIds) || data.completedLessonIds.length > 500) return true;
  if (!Array.isArray(data.unlockedAchievementIds) || data.unlockedAchievementIds.length > 100) return true;
  for (const key of REQUIRED_USER_DOC_KEYS) {
    if (!(key in data)) return true;
  }
  for (const key of Object.keys(data)) {
    if (!ALLOWED_USER_DOC_KEYS.has(key)) return true;
  }
  return false;
}

function sanitizeNumberMap(raw: unknown, maxEntries = 200, minVal = 0, maxVal = 100): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, number> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= maxEntries) break;
    const key = String(k).trim().slice(0, 80);
    if (!key || typeof v !== 'number' || !Number.isFinite(v)) continue;
    result[key] = Math.max(minVal, Math.min(maxVal, Math.round(v)));
    count += 1;
  }
  return result;
}

function sanitizeStringMap(raw: unknown, maxEntries = 60, maxValLen = 80): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= maxEntries) break;
    const key = String(k).trim().slice(0, 80);
    const val = typeof v === 'string' ? v.trim().slice(0, maxValLen) : '';
    if (!key || !val) continue;
    result[key] = val;
    count += 1;
  }
  return result;
}

function sanitizeChecklistMap(raw: unknown, maxEntries = 100): Record<string, string[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, string[]> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= maxEntries) break;
    const key = String(k).trim().slice(0, 80);
    if (!key || !Array.isArray(v)) continue;
    result[key] = v
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim().slice(0, 64))
      .slice(0, 30);
    count += 1;
  }
  return result;
}

function sanitizePortfolioProjects(raw: unknown): LearnerProfile['portfolioProjects'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === 'object')
    .slice(0, 40)
    .map((p) => ({
      id: String(p.id || `proj-${Date.now()}`).slice(0, 80),
      questId: String(p.questId || '').slice(0, 80),
      title: String(p.title || 'Project').slice(0, 140),
      categoryId: String(p.categoryId || 'ai-software') as SkillCategoryId,
      summary: String(p.summary || '').slice(0, 600),
      deliverableUrl: String(p.deliverableUrl || '').slice(0, 300),
      reflection: String(p.reflection || '').slice(0, 500),
      status: p.status === 'Verified' ? ('Verified' as const) : ('Under Review' as const),
      submittedAt: String(p.submittedAt || '').slice(0, 32),
      evaluationFeedback: String(p.evaluationFeedback || '').slice(0, 400),
      evaluatorRole: String(p.evaluatorRole || '').slice(0, 80),
      skillsDemonstrated: Array.isArray(p.skillsDemonstrated)
        ? p.skillsDemonstrated.filter((s): s is string => typeof s === 'string').slice(0, 8).map((s) => s.slice(0, 60))
        : [],
      xpEarned: typeof p.xpEarned === 'number' && Number.isFinite(p.xpEarned) ? Math.max(0, Math.round(p.xpEarned)) : 0,
    }));
}

function sanitizeAssessmentResult(raw: unknown): LearnerProfile['assessmentResult'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const ans = r.answers && typeof r.answers === 'object' ? (r.answers as Record<string, unknown>) : {};
  const careerGoal =
    ans.careerGoal === 'pivot' ||
    ans.careerGoal === 'freelance' ||
    ans.careerGoal === 'advancement' ||
    ans.careerGoal === 'startup'
      ? ans.careerGoal
      : 'advancement';
  const experienceLevel =
    ans.experienceLevel === 'Beginner' ||
    ans.experienceLevel === 'Intermediate' ||
    ans.experienceLevel === 'Advanced'
      ? ans.experienceLevel
      : 'Beginner';
  const weeklyHours =
    ans.weeklyHours === '2-4' || ans.weeklyHours === '5-8' || ans.weeklyHours === '9+'
      ? ans.weeklyHours
      : '5-8';
  return {
    completedAt: String(r.completedAt || new Date().toISOString().slice(0, 10)).slice(0, 32),
    answers: {
      careerGoal,
      experienceLevel,
      weeklyHours,
      focusCategory: String(ans.focusCategory || 'ai-software').slice(0, 64) as SkillCategoryId,
    },
    recommendedPathId: String(r.recommendedPathId || '').slice(0, 80),
    secondaryPathId: String(r.secondaryPathId || '').slice(0, 80),
    starterQuestIds: Array.isArray(r.starterQuestIds)
      ? r.starterQuestIds.filter((q): q is string => typeof q === 'string').slice(0, 10).map((q) => q.slice(0, 80))
      : [],
    weeklyTargetXp: typeof r.weeklyTargetXp === 'number' ? Math.max(0, Math.round(r.weeklyTargetXp)) : 350,
    readinessSummary: String(r.readinessSummary || '').slice(0, 600),
  };
}

function sanitizeLearningMemory(raw: unknown): LearnerProfile['learningMemory'] | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const m = raw as Record<string, unknown>;
  const clean: NonNullable<LearnerProfile['learningMemory']> = {
    understoodTopics: Array.isArray(m.understoodTopics)
      ? m.understoodTopics
          .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          .slice(0, 20)
          .map((t) => t.trim().slice(0, 120))
      : [],
    needsReviewTopics: Array.isArray(m.needsReviewTopics)
      ? m.needsReviewTopics
          .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          .slice(0, 20)
          .map((t) => t.trim().slice(0, 120))
      : [],
    learningGoals: Array.isArray(m.learningGoals)
      ? m.learningGoals
          .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          .slice(0, 10)
          .map((t) => t.trim().slice(0, 140))
      : [],
  };
  if (typeof m.recommendedNextStep === 'string' && m.recommendedNextStep.trim()) {
    clean.recommendedNextStep = m.recommendedNextStep.trim().slice(0, 220);
  }
  if (typeof m.lastCoachSummary === 'string' && m.lastCoachSummary.trim()) {
    clean.lastCoachSummary = m.lastCoachSummary.trim().slice(0, 400);
  }
  if (typeof m.updatedAt === 'string' && m.updatedAt.trim()) {
    clean.updatedAt = m.updatedAt.trim().slice(0, 40);
  }
  return clean;
}

function safePiDecimal(val: unknown, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  const clamped = Math.max(0, Math.min(1000000, val));
  return Math.round(clamped * 10000) / 10000;
}

function sanitizeWalletHistory(raw: unknown): NonNullable<LearnerProfile['walletHistory']> {
  if (!Array.isArray(raw)) return [];
  const validTypes = new Set(['deposit', 'withdraw', 'subscription', 'refund']);
  const validStatus = new Set(['completed', 'pending', 'cancelled']);
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .filter((item) => String(item.type) !== 'entry')
    .slice(0, 50)
    .map((item) => {
      const tx: NonNullable<LearnerProfile['walletHistory']>[number] = {
        id: String(item.id || `wtx-${Date.now()}`).slice(0, 64),
        type: (validTypes.has(String(item.type)) ? item.type : 'deposit') as NonNullable<
          LearnerProfile['walletHistory']
        >[number]['type'],
        amountPi: safePiDecimal(item.amountPi, 0),
        status: (validStatus.has(String(item.status)) ? item.status : 'completed') as
          | 'completed'
          | 'pending'
          | 'cancelled',
        note: String(item.note || 'Pi Network transaction').slice(0, 160),
        createdAt: String(item.createdAt || new Date().toISOString()).slice(0, 40),
      };
      if (typeof item.counterparty === 'string' && item.counterparty.trim()) {
        tx.counterparty = item.counterparty.trim().slice(0, 128);
      }
      if (typeof item.paymentId === 'string' && item.paymentId.trim()) {
        tx.paymentId = item.paymentId.trim().slice(0, 128);
      }
      if (typeof item.txid === 'string' && item.txid.trim()) {
        tx.txid = item.txid.trim().slice(0, 160);
      }
      if (typeof item.a2uOnChain === 'boolean') {
        tx.a2uOnChain = item.a2uOnChain;
      }
      return tx;
    });
}

function sanitizeSubscription(raw: unknown): LearnerProfile['subscription'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const s = raw as Record<string, unknown>;
  const status =
    s.status === 'active' || s.status === 'expired' || s.status === 'cancelled'
      ? s.status
      : 'active';
  const paymentMethod =
    s.paymentMethod === 'pi_sdk'
      ? 'pi_sdk'
      : s.paymentMethod === 'pi_wallet'
        ? 'pi_wallet'
        : 'test_pi_wallet';
  const amountPi = safePiDecimal(s.amountPi, 0.0569);
  const rawTier = typeof s.tierId === 'string' ? s.tierId : '';
  const tierId =
    rawTier === 'starter' || rawTier === 'growth' || rawTier === 'pro'
      ? rawTier
      : amountPi >= 0.3
        ? 'pro'
        : amountPi >= 0.085
          ? 'growth'
          : 'starter';
  const planId =
    s.planId === 'starter_monthly' || s.planId === 'growth_monthly' || s.planId === 'pro_monthly'
      ? s.planId
      : tierId === 'pro'
        ? 'pro_monthly'
        : tierId === 'growth'
          ? 'growth_monthly'
          : 'starter_monthly';
  const clean: NonNullable<LearnerProfile['subscription']> = {
    tierId,
    planId,
    status,
    amountPi,
    startedAt: String(s.startedAt || new Date().toISOString()).slice(0, 40),
    expiresAt: String(s.expiresAt || new Date().toISOString()).slice(0, 40),
    paymentMethod,
  };
  if (typeof s.lastPaymentId === 'string' && s.lastPaymentId.trim()) {
    clean.lastPaymentId = s.lastPaymentId.trim().slice(0, 128);
  }
  return clean;
}

function mergeNumberMapsMax(a: Record<string, number>, b: Record<string, number>, maxEntries = 200): Record<string, number> {
  const merged: Record<string, number> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    merged[k] = k in merged ? Math.max(merged[k], v) : v;
  }
  const entries = Object.entries(merged).slice(0, maxEntries);
  return Object.fromEntries(entries);
}

export async function ensureFirestoreUserProfile(
  uid: string,
  profile: LearnerProfile,
  extra?: {
    email?: string | null;
    piUsername?: string | null;
    authProvider?: 'google' | 'pi' | 'hybrid';
  }
): Promise<LearnerProfile | null> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return null;
  }

  const userPath = `users/${uid}`;
  const docRef = doc(db, 'users', uid);

  try {
    const snap = await getDocFromServer(docRef);
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      const cloudCompletedPaths = Array.isArray(data.enrolledPathIds)
        ? (data.enrolledPathIds as string[]).slice(0, 60)
        : [];
      const cloudCompletedQuests = Array.isArray(data.completedQuestIds)
        ? (data.completedQuestIds as string[]).slice(0, 200)
        : [];
      const cloudCompletedLessons = Array.isArray(data.completedLessonIds)
        ? (data.completedLessonIds as string[]).slice(0, 500)
        : [];
      const cloudAchievements = Array.isArray(data.unlockedAchievementIds)
        ? (data.unlockedAchievementIds as string[]).slice(0, 100)
        : [];
      const cloudMilestones = Array.isArray(data.claimedRewardMilestones)
        ? (data.claimedRewardMilestones as number[]).slice(0, 40)
        : [];

      const cloudScores = sanitizeNumberMap(data.lessonQuizScores, 200, 0, 100);
      const localScores = sanitizeNumberMap(profile.lessonQuizScores, 200, 0, 100);
      const cloudSessions = sanitizeNumberMap(data.lessonSessionProgress, 200, 0, 99);
      const localSessions = sanitizeNumberMap(profile.lessonSessionProgress, 200, 0, 99);
      const cloudLastLesson = sanitizeStringMap(data.lastLessonBySubSkill, 60, 80);
      const localLastLesson = sanitizeStringMap(profile.lastLessonBySubSkill, 60, 80);
      const cloudChecklist = sanitizeChecklistMap(data.questChecklist, 100);
      const localChecklist = sanitizeChecklistMap(profile.questChecklist, 100);
      const mergedChecklist: Record<string, string[]> = { ...cloudChecklist };
      for (const [qid, reqs] of Object.entries(localChecklist)) {
        mergedChecklist[qid] = Array.from(new Set([...(mergedChecklist[qid] ?? []), ...reqs])).slice(0, 30);
      }

      const cloudProjects = sanitizePortfolioProjects(data.portfolioProjects);
      const localProjects = sanitizePortfolioProjects(profile.portfolioProjects);
      const projectById = new Map<string, (typeof cloudProjects)[number]>();
      for (const proj of [...localProjects, ...cloudProjects]) {
        if (!projectById.has(proj.id)) {
          projectById.set(proj.id, proj);
        }
      }

      const cloudMemory = sanitizeLearningMemory(data.learningMemory);
      const localMemory = sanitizeLearningMemory(profile.learningMemory);
      let mergedMemory: LearnerProfile['learningMemory'] | undefined;
      if (cloudMemory || localMemory) {
        mergedMemory = {
          understoodTopics: Array.from(
            new Set([
              ...(cloudMemory?.understoodTopics ?? []),
              ...(localMemory?.understoodTopics ?? []),
            ])
          ).slice(0, 20),
          needsReviewTopics: Array.from(
            new Set([
              ...(cloudMemory?.needsReviewTopics ?? []),
              ...(localMemory?.needsReviewTopics ?? []),
            ])
          ).slice(0, 20),
          learningGoals: Array.from(
            new Set([
              ...(cloudMemory?.learningGoals ?? []),
              ...(localMemory?.learningGoals ?? []),
            ])
          ).slice(0, 10),
        };
        const nextStep = localMemory?.recommendedNextStep || cloudMemory?.recommendedNextStep;
        if (nextStep) mergedMemory.recommendedNextStep = nextStep;
        const summary = localMemory?.lastCoachSummary || cloudMemory?.lastCoachSummary;
        if (summary) mergedMemory.lastCoachSummary = summary;
        const memUpdatedAt = localMemory?.updatedAt || cloudMemory?.updatedAt;
        if (memUpdatedAt) mergedMemory.updatedAt = memUpdatedAt;
      }

      const mergedProfile: LearnerProfile = {
        ...profile,
        displayName:
          typeof data.displayName === 'string' && data.displayName.trim()
            ? data.displayName
            : profile.displayName,
        handle:
          typeof data.handle === 'string' && data.handle.trim()
            ? data.handle
            : profile.handle,
        headline: typeof data.headline === 'string' ? data.headline : profile.headline,
        bio: typeof data.bio === 'string' ? data.bio : profile.bio,
        avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : profile.avatarUrl,
        preferredLanguage: normalizeLearningLanguage(profile.preferredLanguage ?? data.preferredLanguage),
        selectedCategoryId:
          profile.selectedCategoryId ||
          (typeof data.selectedCategoryId === 'string' && data.selectedCategoryId
            ? (data.selectedCategoryId as SkillCategoryId)
            : undefined),
        activeSubSkillId:
          profile.activeSubSkillId ||
          (typeof data.activeSubSkillId === 'string' && data.activeSubSkillId
            ? data.activeSubSkillId
            : undefined),
        onboardingCompleted: Boolean(
          profile.onboardingCompleted ||
            data.onboardingCompleted ||
            cloudCompletedPaths.length > 0 ||
            cloudCompletedLessons.length > 0 ||
            (typeof data.xp === 'number' && data.xp > 0)
        ),
        xp: Math.max(typeof data.xp === 'number' ? data.xp : 0, profile.xp),
        skillTokens: Math.max(
          safePiDecimal(data.skillTokens, 0),
          safePiDecimal(profile.skillTokens, 0)
        ),
        miningStreakDays: Math.max(
          typeof data.miningStreakDays === 'number' ? Math.max(0, data.miningStreakDays) : 0,
          profile.miningStreakDays ?? 0
        ),
        lastMiningClaimDate:
          typeof data.lastMiningClaimDate === 'string' && data.lastMiningClaimDate
            ? data.lastMiningClaimDate
            : profile.lastMiningClaimDate,
        miningSessionStartedAt:
          typeof data.miningSessionStartedAt === 'string' && data.miningSessionStartedAt
            ? data.miningSessionStartedAt
            : profile.miningSessionStartedAt ?? null,
        miningSessionEndsAt:
          typeof data.miningSessionEndsAt === 'string' && data.miningSessionEndsAt
            ? data.miningSessionEndsAt
            : profile.miningSessionEndsAt ?? null,
        miningPowerLevel: Math.max(
          typeof data.miningPowerLevel === 'number' ? Math.max(1, data.miningPowerLevel) : 1,
          profile.miningPowerLevel ?? 1
        ),
        tokenHistory: Array.isArray(data.tokenHistory) && data.tokenHistory.length >= (profile.tokenHistory?.length ?? 0)
          ? (data.tokenHistory as LearnerProfile['tokenHistory'])?.slice(0, 50)
          : (profile.tokenHistory ?? []),
        testPiBalance: Math.max(
          safePiDecimal(data.testPiBalance, 0),
          safePiDecimal(profile.testPiBalance, 0)
        ),
        piWalletAddress:
          profile.piWalletAddress ||
          (typeof data.piWalletAddress === 'string' ? data.piWalletAddress.slice(0, 128) : ''),
        walletHistory: (() => {
          const cloudW = sanitizeWalletHistory(data.walletHistory);
          const localW = sanitizeWalletHistory(profile.walletHistory);
          const byId = new Map<string, (typeof cloudW)[number]>();
          for (const item of [...localW, ...cloudW]) {
            if (!byId.has(item.id)) byId.set(item.id, item);
          }
          return Array.from(byId.values()).slice(0, 50);
        })(),
        subscription: (() => {
          const localSub = sanitizeSubscription(profile.subscription);
          const cloudSub = sanitizeSubscription(data.subscription);
          if (localSub && cloudSub) {
            return Date.parse(localSub.expiresAt) >= Date.parse(cloudSub.expiresAt)
              ? localSub
              : cloudSub;
          }
          return localSub ?? cloudSub ?? null;
        })(),
        streakDays: Math.max(typeof data.streakDays === 'number' ? data.streakDays : 0, profile.streakDays),
        repairedDaysCount: Math.max(
          typeof data.repairedDaysCount === 'number' ? data.repairedDaysCount : 0,
          profile.repairedDaysCount ?? 0
        ),
        lastDailyClaimDate:
          typeof data.lastDailyClaimDate === 'string' && data.lastDailyClaimDate
            ? data.lastDailyClaimDate
            : profile.lastDailyClaimDate,
        weeklyGoalXp:
          typeof data.weeklyGoalXp === 'number' ? data.weeklyGoalXp : profile.weeklyGoalXp,
        weeklyEarnedXp: Math.max(
          typeof data.weeklyEarnedXp === 'number' ? data.weeklyEarnedXp : 0,
          profile.weeklyEarnedXp
        ),
        enrolledPathIds: Array.from(new Set([...cloudCompletedPaths, ...(profile.enrolledPathIds ?? [])])).slice(0, 60),
        completedQuestIds: Array.from(new Set([...cloudCompletedQuests, ...(profile.completedQuestIds ?? [])])).slice(0, 200),
        completedLessonIds: Array.from(new Set([...cloudCompletedLessons, ...(profile.completedLessonIds ?? [])])).slice(0, 500),
        lessonQuizScores: mergeNumberMapsMax(cloudScores, localScores, 200),
        lessonSessionProgress: mergeNumberMapsMax(cloudSessions, localSessions, 200),
        lastLessonBySubSkill: { ...cloudLastLesson, ...localLastLesson },
        questChecklist: mergedChecklist,
        portfolioProjects: Array.from(projectById.values()).slice(0, 40),
        assessmentResult: profile.assessmentResult ?? sanitizeAssessmentResult(data.assessmentResult),
        learningMemory: mergedMemory,
        unlockedAchievementIds: Array.from(new Set([...cloudAchievements, ...(profile.unlockedAchievementIds ?? [])])).slice(0, 100),
        claimedRewardMilestones: Array.from(new Set([...cloudMilestones, ...(profile.claimedRewardMilestones ?? [])])).slice(0, 40),
        weeklyDays: Array.isArray(data.weeklyDays) && data.weeklyDays.length > 0
          ? (data.weeklyDays as LearnerProfile['weeklyDays']).slice(0, 7)
          : profile.weeklyDays,
        skillsProgress: Array.isArray(data.skillsProgress) && data.skillsProgress.length >= profile.skillsProgress.length
          ? (data.skillsProgress as LearnerProfile['skillsProgress']).slice(0, 40)
          : profile.skillsProgress,
      };

      if (needsUserDocMigration(data, uid)) {
        const freshPayload = buildFirestoreUserPayload(uid, mergedProfile, extra, true);
        await deleteDoc(docRef);
        await setDoc(docRef, freshPayload);
      }

      return mergedProfile;
    }

    const payload = buildFirestoreUserPayload(uid, profile, extra, true);
    await setDoc(docRef, payload);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

function buildFirestoreUserPayload(
  uid: string,
  profile: LearnerProfile,
  extra?: {
    email?: string | null;
    piUsername?: string | null;
    authProvider?: 'google' | 'pi' | 'hybrid';
  },
  isCreate = false
): Record<string, unknown> {
  const email = (extra?.email ?? auth.currentUser?.email ?? '').slice(0, 200);
  const displayName =
    (profile.displayName || auth.currentUser?.displayName || 'SkillQuest Learner')
      .trim()
      .slice(0, 100) || 'SkillQuest Learner';
  const handle = (profile.handle || 'learner').trim().slice(0, 64) || 'learner';

  const base: Record<string, unknown> = {
    uid,
    email,
    displayName,
    handle,
    headline: (profile.headline || 'SkillQuest Learner').slice(0, 160),
    bio: (profile.bio || '').slice(0, 600),
    avatarUrl: (profile.avatarUrl || auth.currentUser?.photoURL || '').slice(0, 512),
    authProvider: extra?.authProvider ?? (extra?.piUsername ? 'hybrid' : 'google'),
    piUsername: (extra?.piUsername || '').slice(0, 64),
    preferredLanguage: normalizeLearningLanguage(profile.preferredLanguage),
    selectedCategoryId: (profile.selectedCategoryId || '').slice(0, 64),
    activeSubSkillId: (profile.activeSubSkillId || '').slice(0, 80),
    onboardingCompleted: Boolean(profile.onboardingCompleted),
    xp: safeInt(profile.xp, 0, 0, 10000000),
    skillTokens: safePiDecimal(profile.skillTokens, 0),
    miningStreakDays: safeInt(profile.miningStreakDays, 0, 0, 10000),
    lastMiningClaimDate: (profile.lastMiningClaimDate || '').slice(0, 20),
    miningSessionStartedAt:
      typeof profile.miningSessionStartedAt === 'string'
        ? profile.miningSessionStartedAt.slice(0, 48)
        : null,
    miningSessionEndsAt:
      typeof profile.miningSessionEndsAt === 'string'
        ? profile.miningSessionEndsAt.slice(0, 48)
        : null,
    miningPowerLevel: safeInt(profile.miningPowerLevel, 1, 1, 1000),
    tokenHistory: (profile.tokenHistory ?? []).slice(0, 50).map((tx) => ({
      id: String(tx.id || '').slice(0, 64),
      amount: safePiDecimal(tx.amount, 0),
      source: String(tx.source || 'mining').slice(0, 24),
      label: String(tx.label || '').slice(0, 120),
      createdAt: String(tx.createdAt || '').slice(0, 40),
    })),
    testPiBalance: safePiDecimal(profile.testPiBalance, 0),
    piWalletAddress: (profile.piWalletAddress || '').trim().slice(0, 128),
    walletHistory: sanitizeWalletHistory(profile.walletHistory),
    subscription: sanitizeSubscription(profile.subscription),
    streakDays: safeInt(profile.streakDays, 0, 0, 10000),
    repairedDaysCount: safeInt(profile.repairedDaysCount, 0, 0, 10000),
    lastDailyClaimDate: (profile.lastDailyClaimDate || '').slice(0, 20),
    weeklyGoalXp: safeInt(profile.weeklyGoalXp, 350, 0, 100000),
    weeklyEarnedXp: safeInt(profile.weeklyEarnedXp, 0, 0, 1000000),
    enrolledPathIds: (profile.enrolledPathIds ?? [])
      .filter((s): s is string => typeof s === 'string')
      .map((s) => s.slice(0, 120))
      .slice(0, 60),
    completedQuestIds: (profile.completedQuestIds ?? [])
      .filter((s): s is string => typeof s === 'string')
      .map((s) => s.slice(0, 120))
      .slice(0, 200),
    completedLessonIds: (profile.completedLessonIds ?? [])
      .filter((s): s is string => typeof s === 'string')
      .map((s) => s.slice(0, 120))
      .slice(0, 500),
    lessonQuizScores: sanitizeNumberMap(profile.lessonQuizScores, 200, 0, 100),
    lessonSessionProgress: sanitizeNumberMap(profile.lessonSessionProgress, 200, 0, 99),
    lastLessonBySubSkill: sanitizeStringMap(profile.lastLessonBySubSkill, 60, 80),
    questChecklist: sanitizeChecklistMap(profile.questChecklist, 100),
    portfolioProjects: sanitizePortfolioProjects(profile.portfolioProjects),
    unlockedAchievementIds: (profile.unlockedAchievementIds ?? [])
      .filter((s): s is string => typeof s === 'string')
      .map((s) => s.slice(0, 120))
      .slice(0, 100),
    claimedRewardMilestones: (profile.claimedRewardMilestones ?? [])
      .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
      .slice(0, 40),
    weeklyDays: (profile.weeklyDays ?? []).slice(0, 7).map((d) => ({
      day: String(d?.day || '').slice(0, 24),
      ...(d?.dateKey ? { dateKey: String(d.dateKey).slice(0, 20) } : {}),
      ...(d?.status ? { status: String(d.status).slice(0, 16) } : {}),
      minutes: safeInt(d?.minutes, 0, 0, 10000),
      completed: Boolean(d?.completed),
    })),
    skillsProgress: (profile.skillsProgress ?? []).slice(0, 40).map((s) => ({
      skillName: String(s?.skillName || '').slice(0, 100),
      categoryId: String(s?.categoryId || 'programming-software').slice(0, 64),
      proficiency: safeInt(s?.proficiency, 0, 0, 100),
      questsCompleted: safeInt(s?.questsCompleted, 0, 0, 10000),
    })),
    updatedAt: serverTimestamp(),
  };

  const cleanAssessment = profile.assessmentResult
    ? sanitizeAssessmentResult(profile.assessmentResult)
    : null;
  base.assessmentResult = cleanAssessment ?? null;

  const cleanMem = sanitizeLearningMemory(profile.learningMemory);
  base.learningMemory = cleanMem ?? null;

  if (isCreate) {
    base.createdAt = serverTimestamp();
  }
  return stripUndefinedDeep(base);
}

export async function syncLearnerProfileToFirestore(
  uid: string,
  profile: LearnerProfile,
  extra?: {
    email?: string | null;
    piUsername?: string | null;
    authProvider?: 'google' | 'pi' | 'hybrid';
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const userPath = `users/${uid}`;
  const docRef = doc(db, 'users', uid);

  try {
    const updateFields = buildFirestoreUserPayload(uid, profile, extra, false);
    delete updateFields.uid;
    delete updateFields.email;
    await updateDoc(docRef, updateFields);
  } catch (error) {
    // If doc doesn't exist yet or uses an older legacy schema, migrate/create cleanly
    const code = (error as { code?: string })?.code ?? '';
    const msg = error instanceof Error ? error.message : String(error);
    if (
      code === 'not-found' ||
      msg.toLowerCase().includes('not-found') ||
      msg.toLowerCase().includes('no document')
    ) {
      try {
        await setDoc(docRef, buildFirestoreUserPayload(uid, profile, extra, true));
        return;
      } catch (createErr) {
        handleFirestoreError(createErr, OperationType.CREATE, userPath);
      }
    }
    if (
      code === 'permission-denied' ||
      msg.toLowerCase().includes('insufficient permissions')
    ) {
      try {
        const snap = await getDocFromServer(docRef);
        if (!snap.exists()) {
          await setDoc(docRef, buildFirestoreUserPayload(uid, profile, extra, true));
          return;
        }
        const existingData = snap.data() as Record<string, unknown>;
        if (needsUserDocMigration(existingData, uid)) {
          await deleteDoc(docRef);
          await setDoc(docRef, buildFirestoreUserPayload(uid, profile, extra, true));
          return;
        }
      } catch {
        // Fall through to structured error reporting below
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function recordCheckInToFirestore(
  uid: string,
  entry: Omit<FirestoreCheckInDoc, 'id' | 'userId'>
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const docId = sanitizeId(`${entry.dateKey}_${entry.status}_${Date.now()}`);
  const path = `users/${uid}/checkins/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'checkins', docId), {
      userId: uid,
      dateKey: entry.dateKey,
      dayLabel: entry.dayLabel.trim().slice(0, 24) || 'Today',
      status: entry.status,
      xpEarned: safeInt(entry.xpEarned, 0, 0, 10000),
      adId: (entry.adId || '').slice(0, 128),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createOrCompletePaymentInFirestore(
  uid: string,
  payment: Omit<FirestorePaymentDoc, 'id' | 'userId'>
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const cleanPayId = sanitizeId(payment.paymentId);
  const path = `users/${uid}/payments/${cleanPayId}`;
  const docRef = doc(db, 'users', uid, 'payments', cleanPayId);
  try {
    if (payment.status !== 'pending') {
      try {
        await updateDoc(docRef, {
          status: payment.status,
          txid: (payment.txid || '').slice(0, 160),
          updatedAt: serverTimestamp(),
        });
        return;
      } catch {
        // Fall back to initial create if pending record was not created yet
      }
    }
    await setDoc(docRef, {
      userId: uid,
      paymentId: cleanPayId,
      amountPi: payment.amountPi,
      memo: payment.memo.trim().slice(0, 240) || 'SkillQuest Pi Payment',
      status: payment.status,
      txid: (payment.txid || '').slice(0, 160),
      benefit: payment.benefit,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addNotificationToFirestore(
  uid: string,
  notif: Omit<FirestoreNotificationDoc, 'id' | 'userId' | 'createdAt'>
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const docId = sanitizeId(`notif_${Date.now()}_${Math.floor(Math.random() * 1000)}`);
  const path = `users/${uid}/notifications/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'notifications', docId), {
      userId: uid,
      title: notif.title.trim().slice(0, 140) || 'SkillQuest Update',
      body: notif.body.trim().slice(0, 400) || 'Progress updated.',
      category: notif.category,
      read: Boolean(notif.read),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationReadInFirestore(
  uid: string,
  notifId: string
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const path = `users/${uid}/notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notifId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserNotifications(
  uid: string,
  onData: (items: FirestoreNotificationDoc[]) => void
): () => void {
  const path = `users/${uid}/notifications`;
  const q = query(
    collection(db, 'users', uid, 'notifications'),
    orderBy('createdAt', 'desc'),
    limit(15)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: FirestoreNotificationDoc[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          userId: String(raw.userId ?? uid),
          title: String(raw.title ?? ''),
          body: String(raw.body ?? ''),
          category: (raw.category as FirestoreNotificationDoc['category']) ?? 'system',
          read: Boolean(raw.read),
          createdAt: raw.createdAt,
        };
      });
      onData(list);
    },
    (error) => {
      if (!auth.currentUser || auth.currentUser.uid !== uid) return;
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function listRecentCheckIns(uid: string): Promise<FirestoreCheckInDoc[]> {
  const path = `users/${uid}/checkins`;
  try {
    const q = query(
      collection(db, 'users', uid, 'checkins'),
      orderBy('createdAt', 'desc'),
      limit(14)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        userId: String(raw.userId ?? uid),
        dateKey: String(raw.dateKey ?? ''),
        dayLabel: String(raw.dayLabel ?? ''),
        status: raw.status === 'repaired' ? 'repaired' : 'claimed',
        xpEarned: Number(raw.xpEarned ?? 0),
        adId: typeof raw.adId === 'string' ? raw.adId : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
