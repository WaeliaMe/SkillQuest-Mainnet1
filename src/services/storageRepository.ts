import { getInitialProfile, normalizeCategoryId } from '../data/catalog';
import {
  DataRepository,
  DemoPersonaId,
  LearnerProfile,
  WalletTransaction,
} from '../types/skillquest';

const PROFILE_KEY_PREFIX_V3 = 'skillquest.v3.profile.';
const LEGACY_PROFILE_KEY_V2 = 'skillquest.v2.profile.learner';
const LEGACY_FRESH_KEY_V1 = 'skillquest.v1.profile.fresh';

let activeAccountKey = 'guest';

function sanitizeAccountKey(raw?: string): string {
  const cleaned = (raw || 'guest').trim().replace(/[^a-zA-Z0-9:._-]/g, '_');
  return cleaned || 'guest';
}

function getStorageKey(accountKey?: string): string {
  return `${PROFILE_KEY_PREFIX_V3}${sanitizeAccountKey(accountKey ?? activeAccountKey)}`;
}

function round4(val: unknown, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.round(val * 10000) / 10000);
}

function normalizeWalletHistory(raw: unknown): WalletTransaction[] {
  if (!Array.isArray(raw)) return [];
  const validTypes = new Set(['deposit', 'withdraw', 'subscription', 'refund']);
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .filter((item) => String(item.type) !== 'entry')
    .slice(0, 50)
    .map((item) => ({
      id: String(item.id || `wtx-${Date.now()}`).slice(0, 64),
      type: (validTypes.has(String(item.type)) ? item.type : 'deposit') as WalletTransaction['type'],
      amountPi: round4(item.amountPi, 0),
      status: (item.status === 'pending' || item.status === 'cancelled'
        ? item.status
        : 'completed') as WalletTransaction['status'],
      note: String(item.note || 'Pi Network transaction').slice(0, 160),
      counterparty:
        typeof item.counterparty === 'string' && item.counterparty.trim()
          ? item.counterparty.trim().slice(0, 128)
          : undefined,
      paymentId:
        typeof item.paymentId === 'string' && item.paymentId.trim()
          ? item.paymentId.trim().slice(0, 128)
          : undefined,
      txid:
        typeof item.txid === 'string' && item.txid.trim()
          ? item.txid.trim().slice(0, 160)
          : undefined,
      a2uOnChain: typeof item.a2uOnChain === 'boolean' ? item.a2uOnChain : undefined,
      createdAt: String(item.createdAt || new Date().toISOString()).slice(0, 40),
    }));
}

export function normalizeStoredProfile(rawProfile: LearnerProfile): LearnerProfile {
  const cleanedName = rawProfile.displayName?.trim() || 'SkillQuest Learner';
  const cleanedHandle = rawProfile.handle?.trim() || 'learner';

  // Strip unverified manual Test-Pi entries from legacy v2 snapshots so wallet holds only verified deposits
  const rawHistory = Array.isArray(rawProfile.walletHistory) ? rawProfile.walletHistory : [];
  const verifiedWalletHistory = normalizeWalletHistory(rawHistory);
  const manualEntryTotal = rawHistory
    .filter((item) => (item as { type?: string })?.type === 'entry')
    .reduce((sum, item) => sum + round4((item as { amountPi?: number })?.amountPi, 0), 0);

  const rawBalance = round4(rawProfile.testPiBalance, 0);
  const cleanedBalance =
    manualEntryTotal > 0 ? Math.max(0, round4(rawBalance - manualEntryTotal, 0)) : rawBalance;

  return {
    ...rawProfile,
    personaId: 'learner',
    displayName: cleanedName,
    handle: cleanedHandle,
    skillTokens: round4(rawProfile.skillTokens, 0),
    miningStreakDays:
      typeof rawProfile.miningStreakDays === 'number' && Number.isFinite(rawProfile.miningStreakDays)
        ? Math.max(0, Math.round(rawProfile.miningStreakDays))
        : 0,
    miningSessionStartedAt:
      typeof rawProfile.miningSessionStartedAt === 'string' && rawProfile.miningSessionStartedAt
        ? rawProfile.miningSessionStartedAt
        : null,
    miningSessionEndsAt:
      typeof rawProfile.miningSessionEndsAt === 'string' && rawProfile.miningSessionEndsAt
        ? rawProfile.miningSessionEndsAt
        : null,
    miningPowerLevel:
      typeof rawProfile.miningPowerLevel === 'number' && Number.isFinite(rawProfile.miningPowerLevel)
        ? Math.max(1, Math.round(rawProfile.miningPowerLevel))
        : 1,
    tokenHistory: Array.isArray(rawProfile.tokenHistory)
      ? rawProfile.tokenHistory.slice(0, 50).map((t) => ({
          ...t,
          amount: round4(t.amount, 0),
        }))
      : [],
    testPiBalance: cleanedBalance,
    piWalletAddress: typeof rawProfile.piWalletAddress === 'string' ? rawProfile.piWalletAddress : '',
    walletHistory: verifiedWalletHistory,
    subscription:
      rawProfile.subscription && typeof rawProfile.subscription === 'object'
        ? rawProfile.subscription
        : null,
    completedLessonIds: rawProfile.completedLessonIds ?? [],
    lessonQuizScores: rawProfile.lessonQuizScores ?? {},
    lastLessonBySubSkill: rawProfile.lastLessonBySubSkill ?? {},
    lessonSessionProgress: rawProfile.lessonSessionProgress ?? {},
    questChecklist: rawProfile.questChecklist ?? {},
    portfolioProjects: (rawProfile.portfolioProjects ?? []).map((p) => ({
      ...p,
      categoryId: normalizeCategoryId(p.categoryId),
    })),
    skillsProgress: (rawProfile.skillsProgress ?? []).map((s) => ({
      ...s,
      categoryId: normalizeCategoryId(s.categoryId),
    })),
    assessmentResult: rawProfile.assessmentResult
      ? {
          ...rawProfile.assessmentResult,
          answers: {
            ...rawProfile.assessmentResult.answers,
            focusCategory: normalizeCategoryId(rawProfile.assessmentResult.answers.focusCategory),
          },
        }
      : null,
    learningMemory: rawProfile.learningMemory
      ? {
          understoodTopics: Array.isArray(rawProfile.learningMemory.understoodTopics)
            ? rawProfile.learningMemory.understoodTopics
            : [],
          needsReviewTopics: Array.isArray(rawProfile.learningMemory.needsReviewTopics)
            ? rawProfile.learningMemory.needsReviewTopics
            : [],
          learningGoals: Array.isArray(rawProfile.learningMemory.learningGoals)
            ? rawProfile.learningMemory.learningGoals
            : [],
          recommendedNextStep: rawProfile.learningMemory.recommendedNextStep,
          lastCoachSummary: rawProfile.learningMemory.lastCoachSummary,
          updatedAt: rawProfile.learningMemory.updatedAt,
        }
      : undefined,
  };
}

/**
 * Account-partitioned LocalStorage repository.
 * Each authenticated Pioneer / Firebase account isolates its local snapshot under `skillquest.v3.profile.<accountKey>`.
 */
export const storageRepository: DataRepository = {
  getActivePersonaId(): DemoPersonaId {
    return 'learner';
  },

  getActiveAccountKey(): string {
    return activeAccountKey;
  },

  setActiveAccountKey(accountKey: string): void {
    activeAccountKey = sanitizeAccountKey(accountKey);
  },

  loadProfile(accountKey?: string): LearnerProfile {
    if (typeof window === 'undefined') return getInitialProfile();
    const targetKey = getStorageKey(accountKey);
    try {
      const rawV3 = window.localStorage.getItem(targetKey);
      if (rawV3) {
        return normalizeStoredProfile(JSON.parse(rawV3) as LearnerProfile);
      }

      // Migrate v2/v1 progress once into guest key if present
      const resolvedKey = sanitizeAccountKey(accountKey ?? activeAccountKey);
      if (resolvedKey === 'guest') {
        const rawV2 = window.localStorage.getItem(LEGACY_PROFILE_KEY_V2);
        if (rawV2) {
          const migrated = normalizeStoredProfile(JSON.parse(rawV2) as LearnerProfile);
          this.saveProfile(migrated, 'guest');
          return migrated;
        }

        const rawLegacyFresh = window.localStorage.getItem(LEGACY_FRESH_KEY_V1);
        if (rawLegacyFresh) {
          const parsed = JSON.parse(rawLegacyFresh) as LearnerProfile;
          const hasRealProgress =
            (parsed.xp ?? 0) > 0 ||
            (parsed.completedQuestIds?.length ?? 0) > 0 ||
            (parsed.completedLessonIds?.length ?? 0) > 0 ||
            Boolean(parsed.assessmentResult);
          if (hasRealProgress) {
            const migrated = normalizeStoredProfile(parsed);
            this.saveProfile(migrated, 'guest');
            return migrated;
          }
        }
      }

      const fresh = getInitialProfile();
      this.saveProfile(fresh, accountKey);
      return fresh;
    } catch {
      return getInitialProfile();
    }
  },

  saveProfile(profile: LearnerProfile, accountKey?: string): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        getStorageKey(accountKey),
        JSON.stringify({ ...profile, personaId: 'learner' })
      );
    } catch {
      // Ignore quota errors in restricted preview modes
    }
  },
};
