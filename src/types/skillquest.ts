export type ViewRoute =
  | 'landing'
  | 'dashboard'
  | 'skill-map'
  | 'explore'
  | 'course-detail'
  | 'sub-skill'
  | 'my-learning'
  | 'assessment'
  | 'quests'
  | 'quest-detail'
  | 'portfolio'
  | 'achievements'
  | 'levels'
  | 'profile'
  | 'wallet'
  | 'ai-studio'
  | 'admin-curriculum'
  | 'privacy'
  | 'terms';

export type DemoPersonaId = 'learner';

export type SkillCategoryId =
  | 'programming-software'
  | 'artificial-intelligence'
  | 'design-creativity'
  | 'digital-marketing'
  | 'entrepreneurship-pm'
  | 'finance-business'
  | 'data-analytics'
  | 'cybersecurity'
  | 'blockchain-web3'
  | 'languages-communication'
  | 'content-media'
  | '3d-animation'
  | 'ecommerce'
  | 'cloud-infrastructure'
  | 'engineering-robotics'
  | 'productivity-personal'
  | 'sales-negotiation'
  | 'science-research'
  | 'architecture-spatial'
  | 'sports-fitness';

export type LegacySkillCategoryId =
  | 'ai-productivity'
  | 'professional-communication'
  | 'business-entrepreneurship'
  | 'technology-digital';

export type AnySkillCategoryId = SkillCategoryId | LegacySkillCategoryId;

export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type ProjectStatus = 'Verified' | 'Under Review';

export interface SkillCategory {
  id: SkillCategoryId;
  order: number;
  name: string;
  shortName: string;
  description: string;
  outcomeSummary: string;
  skillCount: number;
  questCount: number;
  imageUrl?: string;
}

export interface SubSkill {
  id: string;
  categoryId: SkillCategoryId;
  name: string;
  shortDescription: string;
  difficulty: DifficultyLevel;
  estimatedHours: number;
  tags: string[];
  learningPathTitle: string;
  learningPathSummary: string;
  questIds: string[];
}

export interface LessonExercise {
  title: string;
  prompt: string;
  hint: string;
  deliverableSteps: string[];
}

export interface LessonQuiz {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface Lesson {
  id: string;
  moduleId: string;
  subSkillId: string;
  order: number;
  title: string;
  sessionCount: number;
  sessionOutline?: string[];
  xpReward: number;
  objectives: string[];
  conceptSummary: string;
  practicalExample: string;
  exercise: LessonExercise;
  quiz: LessonQuiz;
}

export interface LearningModule {
  id: string;
  subSkillId: string;
  order: number;
  title: string;
  summary: string;
  lessons: Lesson[];
}

export interface LearningPath {
  id: string;
  title: string;
  categoryId: SkillCategoryId;
  difficulty: DifficultyLevel;
  estimatedHours: number;
  description: string;
  skillsFocused: string[];
  questIds: string[];
  careerOutcome: string;
  subSkillIds?: string[];
}

export interface QuestRequirement {
  id: string;
  label: string;
  detail: string;
}

export interface Quest {
  id: string;
  title: string;
  categoryId: SkillCategoryId;
  pathId: string;
  subSkillId?: string;
  difficulty: DifficultyLevel;
  estimatedMinutes: number;
  xpReward: number;
  isDailyQuest?: boolean;
  summary: string;
  description: string;
  learningObjectives: string[];
  requirements: QuestRequirement[];
  deliverablePrompt: string;
}

export interface PortfolioProject {
  id: string;
  questId: string;
  title: string;
  categoryId: SkillCategoryId;
  summary: string;
  deliverableUrl: string;
  reflection: string;
  status: ProjectStatus;
  submittedAt: string;
  evaluationFeedback: string;
  evaluatorRole: string;
  skillsDemonstrated: string[];
  xpEarned: number;
}

export type BadgeRarity = 'Common' | 'Rare' | 'Epic' | 'Legendary';

export type AchievementCategory =
  | 'Learning'
  | 'Quests'
  | 'Projects'
  | 'Skills'
  | 'Streak'
  | 'Career';

export type RankTierId = 'starter' | 'explorer' | 'specialist' | 'expert' | 'master';

export interface RankTierInfo {
  id: RankTierId;
  label: string;
  rangeLabel: string;
  subtitle: string;
}

export interface RankTierDefinition extends RankTierInfo {
  minLevel: number;
  maxLevel: number | null;
  description: string;
  profileFrame: string;
  accentColor: string;
  perks: string[];
}

export interface NextLevelRewardItem {
  id: string;
  kind: 'xp' | 'badge' | 'frame' | 'quest';
  title: string;
  subtitle: string;
  route?: ViewRoute;
  questId?: string;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  criteriaLabel: string;
  xpBonus: number;
  rarity: BadgeRarity;
  category: AchievementCategory;
  targetValue: number;
  actionRoute: ViewRoute;
  artwork:
    | 'compass'
    | 'spark'
    | 'tome'
    | 'flame'
    | 'nexus'
    | 'rocket'
    | 'phoenix'
    | 'folio'
    | 'pulse'
    | 'pathfinder'
    | 'practitioner'
    | 'vanguard';
}

export interface LevelUpEvent {
  previousLevel: number;
  newLevel: number;
  xpGained: number;
  sourceLabel: string;
}

export interface AssessmentAnswers {
  careerGoal: 'pivot' | 'freelance' | 'advancement' | 'startup';
  experienceLevel: DifficultyLevel;
  weeklyHours: '2-4' | '5-8' | '9+';
  focusCategory: SkillCategoryId;
}

export interface AssessmentResult {
  completedAt: string;
  answers: AssessmentAnswers;
  recommendedPathId: string;
  secondaryPathId: string;
  starterQuestIds: string[];
  readinessSummary: string;
  weeklyTargetXp: number;
}

export interface SkillProgress {
  skillName: string;
  categoryId: SkillCategoryId;
  proficiency: number; // 0 to 100
  questsCompleted: number;
}

export interface WeeklyDayProgress {
  day: string;
  dateKey?: string;
  status?: 'claimed' | 'repaired' | 'missed' | 'upcoming';
  minutes: number;
  completed: boolean;
}

export type LearningLanguage = 'en' | 'ar' | 'fr' | 'es' | 'de' | 'tr';

export interface TokenTransaction {
  id: string;
  amount: number;
  source: 'mining' | 'lesson' | 'quest' | 'level_up' | 'checkin' | 'ad_boost' | 'package';
  label: string;
  createdAt: string;
}

export type WalletTransactionType =
  | 'deposit'
  | 'withdraw'
  | 'subscription'
  | 'refund';

export type SubscriptionTierId = 'free' | 'starter' | 'growth' | 'pro';

export interface WalletTransaction {
  id: string;
  type: WalletTransactionType;
  amountPi: number;
  status: 'completed' | 'pending' | 'cancelled';
  note: string;
  counterparty?: string;
  paymentId?: string;
  txid?: string;
  a2uOnChain?: boolean;
  createdAt: string;
}

export interface MonthlySubscriptionState {
  tierId?: SubscriptionTierId;
  planId: 'starter_monthly' | 'growth_monthly' | 'pro_monthly';
  status: 'active' | 'expired' | 'cancelled';
  amountPi: number;
  startedAt: string;
  expiresAt: string;
  paymentMethod: 'pi_sdk' | 'pi_wallet' | 'test_pi_wallet';
  lastPaymentId?: string;
}

export interface LearnerProfile {
  personaId: DemoPersonaId;
  displayName: string;
  handle: string;
  headline: string;
  bio: string;
  avatarUrl?: string;
  preferredLanguage?: LearningLanguage;
  selectedCategoryId?: SkillCategoryId;
  onboardingCompleted?: boolean;
  xp: number;
  skillTokens?: number;
  miningStreakDays?: number;
  lastMiningClaimDate?: string;
  miningSessionStartedAt?: string | null;
  miningSessionEndsAt?: string | null;
  miningPowerLevel?: number;
  tokenHistory?: TokenTransaction[];
  testPiBalance?: number;
  piWalletAddress?: string;
  walletHistory?: WalletTransaction[];
  subscription?: MonthlySubscriptionState | null;
  streakDays: number;
  repairedDaysCount?: number;
  lastDailyClaimDate?: string;
  weeklyGoalXp: number;
  weeklyEarnedXp: number;
  weeklyDays: WeeklyDayProgress[];
  enrolledPathIds: string[];
  completedQuestIds: string[];
  questChecklist: Record<string, string[]>;
  completedLessonIds?: string[];
  lessonQuizScores?: Record<string, number>;
  lastLessonBySubSkill?: Record<string, string>;
  lessonSessionProgress?: Record<string, number>;
  activeSubSkillId?: string;
  unlockedAchievementIds: string[];
  claimedRewardMilestones?: number[];
  portfolioProjects: PortfolioProject[];
  skillsProgress: SkillProgress[];
  assessmentResult: AssessmentResult | null;
  learningMemory?: LearningMemoryState;
}

export type StudioLearningMode =
  | 'teach-me'
  | 'explain-this'
  | 'test-knowledge'
  | 'practice-with-me'
  | 'coach-me'
  | 'introduce-lesson'
  | 're-explain-gap';

export type TeachingCycleStage =
  | 'understand'
  | 'explore'
  | 'practice'
  | 'evaluate'
  | 'improve'
  | 'apply'
  | 'reflect';

export type LearningBoardType =
  | 'concept'
  | 'flowchart'
  | 'process'
  | 'concept_map'
  | 'comparison'
  | 'chart'
  | 'pie'
  | 'analogy'
  | 'timeline'
  | 'decision'
  | 'workflow'
  | 'architecture'
  | 'code'
  | 'instructions'
  | 'summary';

export interface LearningBoardStep {
  step: string;
  title: string;
  detail: string;
}

export interface LearningBoardNode {
  label: string;
  role: string;
}

export interface LearningBoardTimelineItem {
  marker: string;
  title: string;
  detail: string;
}

export interface LearningBoardDecisionFlow {
  startLabel: string;
  conditionLabel: string;
  yesLabel: string;
  yesOutcome: string;
  noLabel: string;
  noOutcome: string;
  resultLabel: string;
}

export interface LearningBoardComparison {
  headers: string[];
  rows: string[][];
}

export interface LearningBoardCodeExample {
  language: string;
  title: string;
  code: string;
  caption?: string;
}

export interface LearningBoardChartItem {
  label: string;
  value: number;
  highlight?: boolean;
}

export interface LearningBoardChart {
  title: string;
  unit?: string;
  showTrendLine?: boolean;
  items: LearningBoardChartItem[];
}

export interface LearningBoardConceptBranch {
  label: string;
  detail: string;
}

export interface LearningBoardConceptMap {
  center: string;
  branches: LearningBoardConceptBranch[];
}

export interface LearningBoardArchitectureLayer {
  layer: string;
  components: string[];
  role: string;
}

export interface LearningBoardPieSlice {
  label: string;
  value: number;
  detail?: string;
}

export interface LearningBoardPie {
  title: string;
  slices: LearningBoardPieSlice[];
}

export interface LearningBoardAnalogyBlock {
  badge: string;
  label: string;
  sublabel?: string;
  accent?: 'cyan' | 'amber' | 'purple' | 'lime';
}

export type VideoSceneVisualKind =
  | 'nano_image'
  | 'diagram'
  | 'chart'
  | 'pie'
  | 'example'
  | 'comparison';

export type ImageQualityMode = 'lite' | 'hd';

export type ImageProviderChoice = 'auto' | 'gemini' | 'openai';

export type PresentationAspectRatio = '16:9' | '4:3' | '1:1' | '9:16';

export type VoiceTierMode = 'gemini_lite';

export interface VideoLessonScene {
  id: string;
  title: string;
  narration: string;
  visualKind: VideoSceneVisualKind;
  imagePrompt?: string;
  keyword: string;
  takeaway: string;
  accentColor?: 'purple' | 'cyan' | 'lime' | 'amber';
  highlights?: string[];
  analogyBlocks?: LearningBoardAnalogyBlock[];
}

export interface LearningBoardData {
  title: string;
  type: LearningBoardType | string;
  summary: string;
  inShort?: string;
  keywords?: string[];
  shouldShowVisual?: boolean;
  scenes?: VideoLessonScene[];
  steps?: LearningBoardStep[];
  diagramNodes?: LearningBoardNode[];
  timeline?: LearningBoardTimelineItem[];
  decisionFlow?: LearningBoardDecisionFlow;
  comparison?: LearningBoardComparison;
  chartData?: LearningBoardChart;
  pieData?: LearningBoardPie;
  analogyBlocks?: LearningBoardAnalogyBlock[];
  conceptMap?: LearningBoardConceptMap;
  architectureLayers?: LearningBoardArchitectureLayer[];
  codeExample?: LearningBoardCodeExample;
  keyTakeaways?: string[];
}

export interface LessonEvaluationResult {
  score: number;
  passed: boolean;
  cycleStage: TeachingCycleStage;
  summary: string;
  strengths: string[];
  mistakes: string[];
  improvementGuidance: string;
  applyChallenge: string;
  nextRecommendation: string;
  visualBoard?: LearningBoardData;
  model?: string;
  evaluatedAt: string;
}

export interface LearningMemoryState {
  understoodTopics: string[];
  needsReviewTopics: string[];
  learningGoals: string[];
  recommendedNextStep?: string;
  lastCoachSummary?: string;
  updatedAt?: string;
}

export interface MentorChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode: StudioLearningMode;
  cycleStage?: TeachingCycleStage;
  hint?: string;
  boardContent?: LearningBoardData;
  scenes?: VideoLessonScene[];
  shouldShowVisual?: boolean;
  suggestedPrompts?: string[];
  timestamp: string;
}

export interface AiStudioLaunchIntent {
  subSkillId?: string;
  lessonId?: string;
  mode?: StudioLearningMode;
  initialPrompt?: string;
}

export interface QuestSubmissionInput {
  projectTitle: string;
  deliverableUrl: string;
  summary: string;
  reflection: string;
}

export interface AuthProviderAdapter {
  providerName: 'local-demo' | 'pi-network' | 'supabase';
  isAuthenticated: boolean;
  userHandle: string | null;
}

export interface DataRepository {
  getActivePersonaId: () => DemoPersonaId;
  getActiveAccountKey: () => string;
  setActiveAccountKey: (accountKey: string) => void;
  loadProfile: (accountKey?: string) => LearnerProfile;
  saveProfile: (profile: LearnerProfile, accountKey?: string) => void;
}

// ============================================================================
// STRUCTURED CURRICULUM & LEARNING MANAGEMENT SYSTEM (LMS) TYPES
// ============================================================================

export type CurriculumCourseStatus = 'draft' | 'published';

export type CurriculumResourceType =
  | 'official_docs'
  | 'syllabus_reference'
  | 'article'
  | 'video'
  | 'tool';

export interface CurriculumCodeExample {
  id: string;
  title: string;
  language: string;
  code: string;
  explanation: string;
}

export interface CurriculumExercise {
  id: string;
  title: string;
  prompt: string;
  starterCode: string;
  expectedBehavior: string;
  hints: string[];
  rubric: string[];
}

export interface CurriculumQuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CurriculumQuiz {
  id: string;
  title: string;
  passingScore: number;
  questions: CurriculumQuizQuestion[];
}

export interface CurriculumLesson {
  id: string;
  moduleId: string;
  orderIndex: number;
  title: string;
  estimatedMinutes: number;
  xpReward: number;
  prerequisiteLessonId: string | null;
  learningObjectives: string[];
  contentMarkdown: string;
  codeExamples: CurriculumCodeExample[];
  exercise: CurriculumExercise;
  quiz: CurriculumQuiz;
}

export interface CurriculumProject {
  id: string;
  title: string;
  isCapstone: boolean;
  xpReward: number;
  description: string;
  deliverables: string[];
  starterFiles: Record<string, string>;
  rubric: string[];
}

export interface CurriculumModule {
  id: string;
  courseId: string;
  weekNumber: number;
  orderIndex: number;
  title: string;
  summary: string;
  learningObjectives: string[];
  lessons: CurriculumLesson[];
  project?: CurriculumProject | null;
}

export interface CurriculumLearningResource {
  id: string;
  title: string;
  url: string;
  resourceType: CurriculumResourceType;
  licenseName: string;
  attribution: string;
}

export interface CurriculumCourse {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  categoryId: SkillCategoryId;
  level: DifficultyLevel;
  durationWeeks: number;
  estimatedHours: number;
  status: CurriculumCourseStatus;
  currentVersion: string;
  authorHandle: string;
  isFreePreviewCourse?: boolean;
  officialReferenceUrl?: string;
  attributionNotice?: string;
  certificateTitle?: string;
  modules: CurriculumModule[];
  finalAssessmentQuiz?: CurriculumQuiz | null;
  resources: CurriculumLearningResource[];
  createdAt: string;
  updatedAt: string;
  publishedAt?: string | null;
}

export interface CurriculumVersionSnapshot {
  id: string;
  courseId: string;
  versionTag: string;
  changelog: string;
  publishedBy: string;
  snapshotJson?: CurriculumCourse;
  createdAt: string;
}

export interface StudentCourseEnrollment {
  courseId: string;
  enrolledAt: string;
  lastAccessedLessonId: string | null;
  completedAt: string | null;
  progressPercent: number;
}

export interface StudentLessonProgress {
  lessonId: string;
  courseId: string;
  status: 'not_started' | 'in_progress' | 'completed';
  exerciseSubmittedCode?: string;
  exerciseFeedback?: string;
  exerciseScore?: number;
  quizBestScore?: number;
  completedAt?: string | null;
}

export interface StudentQuizAttempt {
  id: string;
  courseId: string;
  quizId: string;
  lessonId: string | null;
  scorePercent: number;
  passed: boolean;
  answers: number[];
  createdAt: string;
}

export interface StudentProjectSubmission {
  id: string;
  courseId: string;
  projectId: string;
  projectTitle: string;
  isCapstone: boolean;
  submissionCode: string;
  reflection: string;
  scorePercent: number;
  passed: boolean;
  aiFeedback: string;
  strengths: string[];
  improvements: string[];
  status: 'submitted' | 'reviewed';
  submittedAt: string;
}

export interface StudentCurriculumProgressBundle {
  enrollments: Record<string, StudentCourseEnrollment>;
  lessonProgress: Record<string, StudentLessonProgress>;
  quizAttempts: StudentQuizAttempt[];
  projectSubmissions: Record<string, StudentProjectSubmission>;
}

export type CurriculumAiCoachAction =
  | 'simplify'
  | 'answer'
  | 'hint'
  | 'diagnose_code'
  | 'extra_practice'
  | 'evaluate_project';

export interface CurriculumPracticeQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  hint: string;
}

export interface CurriculumAiCoachResponse {
  reply: string;
  hint?: string;
  diagnostics?: string[];
  scorePercent?: number;
  passed?: boolean;
  strengths?: string[];
  improvements?: string[];
  practiceQuestion?: CurriculumPracticeQuestion;
  suggestedFollowUps: string[];
  model: string;
}

