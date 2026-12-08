import {
  Achievement,
  AssessmentAnswers,
  AssessmentResult,
  LearnerProfile,
  LearningLanguage,
  LearningPath,
  NextLevelRewardItem,
  Quest,
  RankTierDefinition,
} from '../types/skillquest';

import {
  ACHIEVEMENT_TRANSLATIONS,
  PATH_TRANSLATIONS,
  QUEST_TRANSLATIONS,
  RANK_TIER_TRANSLATIONS,
} from './catalogTranslations';
import { getLocalizedCategory, normalizeCategoryId, SKILL_CATEGORIES_10 } from './taxonomy';
import { translateDifficulty } from '../lib/i18n';
import { translateTriOrMulti } from '../lib/languages';

export { LEGACY_CATEGORY_MAP, normalizeCategoryId, SKILL_CATEGORIES_10 as SKILL_CATEGORIES } from './taxonomy';

export const HERO_IMAGE_URL = '/src/assets/images/hero_skillquest_workspace_1795638972022.jpg';
export const AI_CATEGORY_IMAGE_URL = '/src/assets/images/category_ai_productivity_1795638972373.jpg';
export const MARKETING_CATEGORY_IMAGE_URL = '/src/assets/images/category_digital_marketing_1795638972798.jpg';

export const LEARNING_PATHS: LearningPath[] = [
  {
    id: 'path-ai-operator',
    title: 'AI Workflow Architect',
    categoryId: 'artificial-intelligence',
    difficulty: 'Intermediate',
    estimatedHours: 10,
    description:
      'Move beyond ad-hoc prompting into reliable multi-step research, synthesis, and QA systems for modern teams.',
    skillsFocused: ['Prompt Systems', 'Workflow Automation', 'Output Verification'],
    questIds: ['quest-prompt-sop', 'quest-research-matrix', 'quest-automation-audit'],
    careerOutcome: 'Operations Specialist / AI Enablement Lead',
    subSkillIds: ['sub-ai-prompts', 'sub-ai-automation', 'sub-ai-evals'],
  },
  {
    id: 'path-growth-strategist',
    title: 'Full-Funnel Growth Strategist',
    categoryId: 'digital-marketing',
    difficulty: 'Beginner',
    estimatedHours: 8,
    description:
      'Learn how to diagnose landing page drop-offs, sharpen value propositions, and design repeatable acquisition experiments.',
    skillsFocused: ['Positioning Copy', 'Funnel Analytics', 'Campaign Experimentation'],
    questIds: ['quest-landing-teardown', 'quest-launch-sprint'],
    careerOutcome: 'Growth Marketer / Freelance Conversion Consultant',
    subSkillIds: ['sub-mkt-conversion', 'sub-mkt-distribution'],
  },
  {
    id: 'path-executive-comms',
    title: 'Languages Mastery Tracks (Alphabet to Fluency)',
    categoryId: 'languages-communication',
    difficulty: 'Beginner',
    estimatedHours: 6,
    description:
      'Choose English, Arabic, French, Spanish, or German and progress from alphabet & phonics to everyday conversations.',
    skillsFocused: ['Alphabet & Sounds', 'Daily Vocabulary', 'Real Dialogues'],
    questIds: ['quest-decision-memo', 'quest-stakeholder-brief'],
    careerOutcome: 'Multilingual Speaker / Global Communicator',
    subSkillIds: [
      'sub-lang-english',
      'sub-lang-arabic',
      'sub-lang-french',
      'sub-lang-spanish',
      'sub-lang-german',
    ],
  },
  {
    id: 'path-lean-venture',
    title: 'Lean Venture & Client Validation',
    categoryId: 'entrepreneurship-pm',
    difficulty: 'Intermediate',
    estimatedHours: 9,
    description:
      'Test product hypotheses quickly using customer discovery interviews, pricing tiers, and unit-economics sanity checks.',
    skillsFocused: ['Customer Discovery', 'Pricing Strategy', 'Unit Economics'],
    questIds: ['quest-validation-canvas', 'quest-pricing-model'],
    careerOutcome: 'Founder / Independent Consultant',
    subSkillIds: ['sub-ent-discovery', 'sub-ent-pricing'],
  },
  {
    id: 'path-digital-systems',
    title: 'Applied Product & Data Systems',
    categoryId: 'programming-software',
    difficulty: 'Advanced',
    estimatedHours: 12,
    description:
      'Translate business workflows into clean data schemas, KPI spreadsheets, and developer-ready product requirement specs.',
    skillsFocused: ['Data Modeling', 'Product Specs', 'KPI Architecture'],
    questIds: ['quest-schema-blueprint', 'quest-kpi-workbook'],
    careerOutcome: 'Technical Product Analyst / Solutions Builder',
    subSkillIds: ['sub-prog-backend-apis', 'sub-prog-typescript'],
  },
];

export const QUESTS: Quest[] = [
  {
    id: 'quest-prompt-sop',
    title: 'Design a Reusable Research & Brief SOP',
    categoryId: 'artificial-intelligence',
    pathId: 'path-ai-operator',
    difficulty: 'Beginner',
    estimatedMinutes: 45,
    xpReward: 250,
    isDailyQuest: true,
    summary:
      'Create a structured 3-stage prompt playbook that turns raw meeting notes into an accurate client-ready brief.',
    description:
      'Modern teams waste hours re-writing AI prompts from scratch. In this practical quest, you will architect a repeatable Standard Operating Procedure (SOP) with strict input constraints, verification checkpoints, and formatting templates.',
    learningObjectives: [
      'Separate context framing, task constraints, and output schema into modular blocks',
      'Add human-in-the-loop verification rules to catch hallucinated claims',
      'Document usage instructions so any teammate can run the SOP consistently',
    ],
    requirements: [
      {
        id: 'req-sop-1',
        label: 'Define target workflow and input format',
        detail: 'Specify exact input type (e.g., 30-min discovery call transcript) and desired deliverable.',
      },
      {
        id: 'req-sop-2',
        label: 'Author 3-step prompt chain with constraints',
        detail: 'Include extraction, synthesis, and tone-calibration stages with explicit guardrails.',
      },
      {
        id: 'req-sop-3',
        label: 'Include a 5-point QA checklist',
        detail: 'Document how a reviewer verifies facts, numbers, and missing context before sending.',
      },
    ],
    deliverablePrompt: 'Link to your SOP document (Notion, Google Doc, or GitHub Gist) and summarize the workflow saved.',
  },
  {
    id: 'quest-research-matrix',
    title: 'Build a Competitive Intelligence Matrix',
    categoryId: 'artificial-intelligence',
    pathId: 'path-ai-operator',
    difficulty: 'Intermediate',
    estimatedMinutes: 60,
    xpReward: 340,
    summary:
      'Evaluate 4 real products in a chosen niche using a structured comparison rubric and cited evidence.',
    description:
      'Decision-makers value synthesis over raw data dumps. You will compare four competing tools across pricing, onboarding friction, core differentiator, and target persona.',
    learningObjectives: [
      'Construct an objective evaluation rubric with weighted criteria',
      'Synthesize strengths and gaps without marketing bias',
      'Deliver a 1-page executive recommendation memo',
    ],
    requirements: [
      {
        id: 'req-mat-1',
        label: 'Select 4 comparable products and 6 evaluation criteria',
        detail: 'Focus on verifiable attributes: pricing floor, setup time, integrations, and limitations.',
      },
      {
        id: 'req-mat-2',
        label: 'Complete evidence-backed scoring table',
        detail: 'Attach source links or observed product screenshots for every score.',
      },
      {
        id: 'req-mat-3',
        label: 'Write 150-word strategic positioning takeaway',
        detail: 'Highlight the clearest underserved gap a new entrant could win.',
      },
    ],
    deliverablePrompt: 'Share your comparison matrix link and outline the biggest market gap you uncovered.',
  },
  {
    id: 'quest-automation-audit',
    title: 'Audit & Spec a Weekly Reporting Automation',
    categoryId: 'artificial-intelligence',
    pathId: 'path-ai-operator',
    difficulty: 'Advanced',
    estimatedMinutes: 75,
    xpReward: 420,
    summary:
      'Map a manual recurring workflow end-to-end and write an automation blueprint specifying triggers, transformations, and failure alerts.',
    description:
      'Before writing code or connecting Zapier/Make, strong operators map edge cases. Document a complete automation design that cuts manual reporting overhead by at least 70%.',
    learningObjectives: [
      'Calculate baseline time cost vs. automated maintenance cost',
      'Design idempotent triggers and human fallback alerts',
      'Present a clear before/after process diagram',
    ],
    requirements: [
      {
        id: 'req-auto-1',
        label: 'Measure baseline manual steps and weekly minutes',
        detail: 'Break down each manual handoff and failure point.',
      },
      {
        id: 'req-auto-2',
        label: 'Define trigger, data schema, and error-handling flow',
        detail: 'Specify what happens when an API call or webhook fails.',
      },
      {
        id: 'req-auto-3',
        label: 'Draft rollout & rollback checklist',
        detail: 'Ensure the team can revert safely during the first week.',
      },
    ],
    deliverablePrompt: 'Paste your blueprint URL and share the estimated hours saved per month.',
  },
  {
    id: 'quest-landing-teardown',
    title: 'Conversion Teardown & Hero Rewrite',
    categoryId: 'digital-marketing',
    pathId: 'path-growth-strategist',
    difficulty: 'Beginner',
    estimatedMinutes: 40,
    xpReward: 240,
    isDailyQuest: true,
    summary:
      'Diagnose friction on a live B2B or SaaS landing page and rewrite its above-the-fold headline, subcopy, and CTA.',
    description:
      'Most landing pages lose visitors in five seconds due to vague jargon. Pick a real product page, critique three conversion blockers, and craft two sharper messaging variants.',
    learningObjectives: [
      'Spot clarity, trust, and cognitive-load issues above the fold',
      'Write benefit-driven headlines anchored to concrete user outcomes',
      'Design a simple A/B test hypothesis with a primary success metric',
    ],
    requirements: [
      {
        id: 'req-land-1',
        label: 'Capture 3 specific friction points on the original page',
        detail: 'Focus on value clarity, proof placement, and CTA specificity.',
      },
      {
        id: 'req-land-2',
        label: 'Write 2 distinct hero copy alternatives',
        detail: 'Include headline, subheadline, and action-oriented CTA label.',
      },
      {
        id: 'req-land-3',
        label: 'Define primary test hypothesis and success metric',
        detail: 'State expected lift in signup or click-through rate and measurement window.',
      },
    ],
    deliverablePrompt: 'Link to your teardown deck or doc and include your strongest rewritten headline.',
  },
  {
    id: 'quest-launch-sprint',
    title: '7-Day Product Launch Distribution Plan',
    categoryId: 'digital-marketing',
    pathId: 'path-growth-strategist',
    difficulty: 'Intermediate',
    estimatedMinutes: 65,
    xpReward: 350,
    summary:
      'Orchestrate a realistic 7-day launch calendar across 3 organic channels with tailored hooks and tracking UTM taxonomy.',
    description:
      'Great launches rarely rely on one post. Plan a coordinated sequence that builds momentum across community channels, partner newsletters, and short-form case studies.',
    learningObjectives: [
      'Adapt core messaging for different platform expectations without copy-pasting',
      'Standardize UTM naming conventions for clean attribution',
      'Set realistic day-by-day KPI checkpoints',
    ],
    requirements: [
      {
        id: 'req-spr-1',
        label: 'Select 3 complementary organic channels',
        detail: 'Explain why your target persona actively pays attention there.',
      },
      {
        id: 'req-spr-2',
        label: 'Draft 5 ready-to-publish launch assets/hooks',
        detail: 'Include specific proof points rather than generic hype.',
      },
      {
        id: 'req-spr-3',
        label: 'Create UTM link matrix and day-7 retrospective criteria',
        detail: 'Define what counts as a signal to double down vs. pivot.',
      },
    ],
    deliverablePrompt: 'Share your launch plan sheet or doc link and highlight your top distribution channel.',
  },
  {
    id: 'quest-decision-memo',
    title: 'Write a 1-Page Executive Decision Memo',
    categoryId: 'languages-communication',
    pathId: 'path-executive-comms',
    difficulty: 'Beginner',
    estimatedMinutes: 35,
    xpReward: 220,
    summary:
      'Compress a messy multi-team tradeoff into a crisp 1-page recommendation memo with clear options, risks, and owner.',
    description:
      'Senior operators earn trust by making decisions easy for busy leaders. Turn an ambiguous product or operational dilemma into a structured Amazon/Stripe-style memo.',
    learningObjectives: [
      'Lead with the recommendation (BLUF: Bottom Line Up Front)',
      'Present 2–3 realistic alternatives with honest pros and cons',
      'Specify reversible vs. irreversible risks and next steps',
    ],
    requirements: [
      {
        id: 'req-memo-1',
        label: 'Write a 3-sentence executive recommendation upfront',
        detail: 'No mystery buildup—state the decision and expected impact immediately.',
      },
      {
        id: 'req-memo-2',
        label: 'Compare 3 options in a clean tradeoff table',
        detail: 'Evaluate cost, timeline, and risk for each path.',
      },
      {
        id: 'req-memo-3',
        label: 'Assign concrete owner, deadline, and review trigger',
        detail: 'Ensure accountability once the memo is approved.',
      },
    ],
    deliverablePrompt: 'Link to your 1-page memo and explain which tradeoff was hardest to frame.',
  },
  {
    id: 'quest-stakeholder-brief',
    title: 'Async Project Status & Escalation Brief',
    categoryId: 'languages-communication',
    pathId: 'path-executive-comms',
    difficulty: 'Intermediate',
    estimatedMinutes: 45,
    xpReward: 280,
    summary:
      'Draft an asynchronous weekly stakeholder brief communicating a schedule slip, root cause, and concrete recovery plan.',
    description:
      'Delivering bad news early and constructively is a defining leadership skill. Practice communicating a realistic 2-week delay without defensiveness or ambiguity.',
    learningObjectives: [
      'State status, root cause, and impact in plain, non-defensive language',
      'Propose two concrete mitigation options with scope/date tradeoffs',
      'Eliminate unnecessary status meetings with scannable formatting',
    ],
    requirements: [
      {
        id: 'req-st-1',
        label: 'Summarize milestone status and variance in 4 lines',
        detail: 'Clarify exactly what slipped and what remains on track.',
      },
      {
        id: 'req-st-2',
        label: 'Outline 2 recovery options for leadership sign-off',
        detail: 'Contrast scope trim vs. deadline extension clearly.',
      },
      {
        id: 'req-st-3',
        label: 'List immediate next 72-hour actions',
        detail: 'Demonstrate ownership and momentum.',
      },
    ],
    deliverablePrompt: 'Share your brief document link and summarize the mitigation option you recommended.',
  },
  {
    id: 'quest-validation-canvas',
    title: 'Customer Discovery & Demand Validation Script',
    categoryId: 'entrepreneurship-pm',
    pathId: 'path-lean-venture',
    difficulty: 'Beginner',
    estimatedMinutes: 50,
    xpReward: 260,
    summary:
      'Design an unbiased 8-question discovery interview guide and synthesize 3 simulated or real user insights into an MVP scope.',
    description:
      'Most products fail because builders ask leading questions. Craft a Mom-Test compliant interview guide that uncovers real past behaviors and willingness to pay.',
    learningObjectives: [
      'Avoid hypothetical future questions and compliment traps',
      'Quantify current workaround cost in time or money',
      'Translate interview patterns into a tight v1 scope',
    ],
    requirements: [
      {
        id: 'req-val-1',
        label: 'Draft 8 non-leading behavioral interview questions',
        detail: 'Focus on past actions, budget ownership, and existing workarounds.',
      },
      {
        id: 'req-val-2',
        label: 'Log structured notes from at least 2 discovery conversations',
        detail: 'Separate verbatim quotes from your interpretation.',
      },
      {
        id: 'req-val-3',
        label: 'Define MVP Must-Haves vs. Explicit Non-Goals',
        detail: 'Cut at least 3 features that interviewees never struggled with.',
      },
    ],
    deliverablePrompt: 'Link your validation notes and state the single strongest pain point surfaced.',
  },
  {
    id: 'quest-pricing-model',
    title: 'Unit Economics & Tiered Pricing Model',
    categoryId: 'entrepreneurship-pm',
    pathId: 'path-lean-venture',
    difficulty: 'Intermediate',
    estimatedMinutes: 60,
    xpReward: 330,
    summary:
      'Build a transparent 3-tier pricing architecture and gross-margin sensitivity sheet for a digital service or SaaS tool.',
    description:
      'Pricing determines positioning and survival. Model customer acquisition cost assumptions, variable delivery costs, and clear value metrics across three customer segments.',
    learningObjectives: [
      'Pick a value metric that scales naturally with customer success',
      'Calculate contribution margin and payback period per tier',
      'Eliminate ambiguous tier differentiation',
    ],
    requirements: [
      {
        id: 'req-pr-1',
        label: 'Define 3 distinct customer tiers and value metric',
        detail: 'State concrete limits and support SLAs per tier.',
      },
      {
        id: 'req-pr-2',
        label: 'Model unit economics for 100 active accounts',
        detail: 'Include variable infrastructure/support costs and net margin.',
      },
      {
        id: 'req-pr-3',
        label: 'Write 100-word pricing page positioning rationale',
        detail: 'Explain why the middle tier is anchored as the natural default.',
      },
    ],
    deliverablePrompt: 'Share your spreadsheet or pricing memo link and state your target gross margin.',
  },
  {
    id: 'quest-schema-blueprint',
    title: 'Design a Normalized Relational Data Schema',
    categoryId: 'programming-software',
    pathId: 'path-digital-systems',
    difficulty: 'Intermediate',
    estimatedMinutes: 65,
    xpReward: 360,
    summary:
      'Model a production-ready database schema with entities, foreign keys, indexes, and row-level access rules for a learning app.',
    description:
      'Clean data architecture prevents painful rewrites later. Design a 5-table relational blueprint ready for PostgreSQL/Supabase with clear ownership boundaries.',
    learningObjectives: [
      'Identify core entities and normalize many-to-many relationships',
      'Specify primary keys, foreign key cascades, and query indexes',
      'Define user-scoped access control rules per table',
    ],
    requirements: [
      {
        id: 'req-sch-1',
        label: 'Map 5 core tables and entity relationships',
        detail: 'Include users, paths, quests, submissions, and achievements.',
      },
      {
        id: 'req-sch-2',
        label: 'Specify column types, constraints, and indexes',
        detail: 'Document unique constraints and performance indexes for common queries.',
      },
      {
        id: 'req-sch-3',
        label: 'Write plain-English access policies per table',
        detail: 'Clarify who can read, insert, and update each record.',
      },
    ],
    deliverablePrompt: 'Link to your schema diagram or SQL spec and note one edge case you prevented.',
  },
  {
    id: 'quest-kpi-workbook',
    title: 'Executive KPI & Cohort Retention Workbook',
    categoryId: 'programming-software',
    pathId: 'path-digital-systems',
    difficulty: 'Advanced',
    estimatedMinutes: 70,
    xpReward: 400,
    summary:
      'Construct a clean cohort retention table and North Star KPI tracker using structured formulas and zero hardcoded totals.',
    description:
      'Turn raw event exports into actionable retention visibility. Build a formula-driven workbook tracking weekly active learners, quest completion rate, and 4-week cohort retention.',
    learningObjectives: [
      'Structure raw data tab separately from summary dashboard tab',
      'Compute cohort retention percentages dynamically',
      'Flag leading vs. lagging indicators with clear thresholds',
    ],
    requirements: [
      {
        id: 'req-kpi-1',
        label: 'Separate raw sample events from calculation layer',
        detail: 'Ensure summary metrics update automatically when sample rows change.',
      },
      {
        id: 'req-kpi-2',
        label: 'Build 4-week cohort retention matrix',
        detail: 'Track Week 0 through Week 4 retention across 4 starter cohorts.',
      },
      {
        id: 'req-kpi-3',
        label: 'Write 3 data-backed insights from the retention curve',
        detail: 'Identify where drop-off is sharpest and recommend one product fix.',
      },
    ],
    deliverablePrompt: 'Share your workbook link and state the biggest retention insight you modeled.',
  },
];

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'ach-first-assessment',
    title: 'Calibrated Direction',
    description: 'Completed the SkillQuest career calibration assessment.',
    criteriaLabel: 'Complete Skill Assessment',
    xpBonus: 50,
    rarity: 'Common',
    category: 'Career',
    targetValue: 1,
    actionRoute: 'assessment',
    artwork: 'compass',
  },
  {
    id: 'ach-first-quest',
    title: 'First Quest',
    description: 'Submitted your first practical quest deliverable to your portfolio.',
    criteriaLabel: 'Complete 1 Quest',
    xpBonus: 100,
    rarity: 'Common',
    category: 'Quests',
    targetValue: 1,
    actionRoute: 'quests',
    artwork: 'spark',
  },
  {
    id: 'ach-learning-enrolled',
    title: 'Path Initiated',
    description: 'Enrolled in your first structured career learning path.',
    criteriaLabel: 'Enroll in 1 Learning Path',
    xpBonus: 75,
    rarity: 'Common',
    category: 'Learning',
    targetValue: 1,
    actionRoute: 'explore',
    artwork: 'tome',
  },
  {
    id: 'ach-streak-5',
    title: 'Steady Momentum',
    description: 'Maintained a 5-day consistent learning and quest cadence.',
    criteriaLabel: '5-Day Learning Streak',
    xpBonus: 120,
    rarity: 'Rare',
    category: 'Streak',
    targetValue: 5,
    actionRoute: 'dashboard',
    artwork: 'flame',
  },
  {
    id: 'ach-multi-domain',
    title: 'Cross-Disciplinary Builder',
    description: 'Completed quests across two or more distinct career skill domains.',
    criteriaLabel: '2+ Skill Categories',
    xpBonus: 150,
    rarity: 'Rare',
    category: 'Skills',
    targetValue: 2,
    actionRoute: 'explore',
    artwork: 'nexus',
  },
  {
    id: 'ach-quest-sprint',
    title: 'Fast Learner',
    description: 'Completed five practical quests across SkillQuest career tracks.',
    criteriaLabel: 'Complete 5 Quests',
    xpBonus: 220,
    rarity: 'Rare',
    category: 'Quests',
    targetValue: 5,
    actionRoute: 'quests',
    artwork: 'rocket',
  },
  {
    id: 'ach-portfolio-3',
    title: 'Project Deliverer',
    description: 'Published at least three documented project deliverables in your portfolio.',
    criteriaLabel: '3 Portfolio Projects',
    xpBonus: 200,
    rarity: 'Epic',
    category: 'Projects',
    targetValue: 3,
    actionRoute: 'portfolio',
    artwork: 'folio',
  },
  {
    id: 'ach-skill-75',
    title: 'Skill Specialist',
    description: 'Reached 75% or higher mastery in any core career skill domain.',
    criteriaLabel: 'Reach 75% Skill Mastery',
    xpBonus: 250,
    rarity: 'Epic',
    category: 'Skills',
    targetValue: 75,
    actionRoute: 'skill-map',
    artwork: 'pulse',
  },
  {
    id: 'ach-path-complete',
    title: 'Pathfinder Mastery',
    description: 'Completed every practical quest inside an enrolled learning path.',
    criteriaLabel: 'Finish 1 Full Learning Path',
    xpBonus: 250,
    rarity: 'Epic',
    category: 'Learning',
    targetValue: 1,
    actionRoute: 'my-learning',
    artwork: 'pathfinder',
  },
  {
    id: 'ach-streak-10',
    title: 'Consistent Legend',
    description: 'Sustained a 10-day streak of daily quests and learning check-ins.',
    criteriaLabel: '10-Day Learning Streak',
    xpBonus: 300,
    rarity: 'Epic',
    category: 'Streak',
    targetValue: 10,
    actionRoute: 'dashboard',
    artwork: 'phoenix',
  },
  {
    id: 'ach-level-5',
    title: 'Senior Practitioner',
    description: 'Crossed 2,000 XP and reached Level 5 through sustained project execution.',
    criteriaLabel: 'Reach Level 5',
    xpBonus: 350,
    rarity: 'Legendary',
    category: 'Career',
    targetValue: 5,
    actionRoute: 'quests',
    artwork: 'practitioner',
  },
  {
    id: 'ach-explorer-tier',
    title: 'Ascendant Vanguard',
    description: 'Reached Explorer Rank (Level 6) or shipped 6+ verified quests.',
    criteriaLabel: 'Level 6 or 6 Quests',
    xpBonus: 500,
    rarity: 'Legendary',
    category: 'Projects',
    targetValue: 6,
    actionRoute: 'profile',
    artwork: 'vanguard',
  },
];

export const SPECIAL_REWARD_MILESTONES = [
  { threshold: 3, title: 'Bronze Vault Chest', xpReward: 150 },
  { threshold: 6, title: 'Violet Crystal Cache', xpReward: 300 },
  { threshold: 9, title: 'Arcane Mastery Crown', xpReward: 500 },
  { threshold: 12, title: 'Sovereign Vanguard Relic', xpReward: 750 },
];

export function getAchievementProgress(
  achievement: Achievement,
  profile: LearnerProfile
): { current: number; target: number; percent: number; unlocked: boolean } {
  const unlocked = profile.unlockedAchievementIds.includes(achievement.id);
  const target = achievement.targetValue;
  let current = 0;

  switch (achievement.id) {
    case 'ach-first-assessment':
      current = profile.assessmentResult ? 1 : 0;
      break;
    case 'ach-first-quest':
      current = Math.min(1, profile.completedQuestIds.length);
      break;
    case 'ach-learning-enrolled':
      current = Math.min(1, profile.enrolledPathIds.length);
      break;
    case 'ach-streak-5':
    case 'ach-streak-10':
      current = Math.min(target, profile.streakDays);
      break;
    case 'ach-multi-domain': {
      const cats = new Set(
        profile.completedQuestIds
          .map((qid) => QUESTS.find((q) => q.id === qid)?.categoryId)
          .filter(Boolean)
      );
      current = Math.min(target, cats.size);
      break;
    }
    case 'ach-quest-sprint':
      current = Math.min(target, profile.completedQuestIds.length);
      break;
    case 'ach-portfolio-3':
      current = Math.min(target, profile.portfolioProjects.length);
      break;
    case 'ach-skill-75': {
      const maxSkill = profile.skillsProgress.reduce(
        (max, s) => Math.max(max, s.proficiency),
        0
      );
      current = Math.min(target, maxSkill);
      break;
    }
    case 'ach-path-complete': {
      const donePath = LEARNING_PATHS.some((p) =>
        p.questIds.every((qid) => profile.completedQuestIds.includes(qid))
      );
      current = donePath ? 1 : 0;
      break;
    }
    case 'ach-level-5':
      current = Math.min(target, calculateLevelInfo(profile.xp).level);
      break;
    case 'ach-explorer-tier':
      current = Math.min(
        target,
        Math.max(calculateLevelInfo(profile.xp).level, profile.completedQuestIds.length)
      );
      break;
    default:
      current = unlocked ? target : 0;
  }

  if (unlocked) {
    current = target;
  }

  const percent = Math.min(100, Math.round((current / Math.max(1, target)) * 100));
  return { current, target, percent, unlocked };
}

export const XP_PER_LEVEL = 500;

export const RANK_TIER_DEFINITIONS: RankTierDefinition[] = [
  {
    id: 'starter',
    label: 'Starter',
    rangeLabel: 'Lv. 1 – 5',
    subtitle: 'Foundation Builder',
    minLevel: 1,
    maxLevel: 5,
    description: 'Build your foundation and learn the basics.',
    profileFrame: 'Bronze Sprout Frame',
    accentColor: '#B6F36A',
    perks: [
      'Access beginner quests across all 10 curated curricula',
      'Calibrate your personalized AI skill roadmap',
      'Bronze Sprout portfolio profile frame',
    ],
  },
  {
    id: 'explorer',
    label: 'Explorer',
    rangeLabel: 'Lv. 6 – 10',
    subtitle: 'Pathfinder Tier',
    minLevel: 6,
    maxLevel: 10,
    description: 'Explore new skills and complete real challenges.',
    profileFrame: 'Cobalt Pathfinder Frame',
    accentColor: '#38BDF8',
    perks: [
      'Unlock cross-disciplinary intermediate quests',
      'Cobalt Pathfinder winged profile frame',
      '+50 XP streak milestone amplifier',
    ],
  },
  {
    id: 'specialist',
    label: 'Specialist',
    rangeLabel: 'Lv. 11 – 20',
    subtitle: 'Domain Authority',
    minLevel: 11,
    maxLevel: 20,
    description: 'Develop deeper expertise and build practical projects.',
    profileFrame: 'Amethyst Crystal Frame',
    accentColor: '#A855F7',
    perks: [
      'Unlock advanced systems & strategy deliverables',
      'Amethyst Crystal layered profile frame',
      'Priority Skill Map mastery benchmarks',
    ],
  },
  {
    id: 'expert',
    label: 'Expert',
    rangeLabel: 'Lv. 21 – 35',
    subtitle: 'Principal Architect',
    minLevel: 21,
    maxLevel: 35,
    description: 'Lead complex projects and master your domain.',
    profileFrame: 'Solar Gold Crest Frame',
    accentColor: '#FBBF24',
    perks: [
      'Solar Gold winged profile frame',
      'Principal Architect portfolio verification seal',
      'Capstone multi-domain strategy challenges',
    ],
  },
  {
    id: 'master',
    label: 'Master',
    rangeLabel: 'Lv. 36+',
    subtitle: 'Sovereign Vanguard',
    minLevel: 36,
    maxLevel: null,
    description: 'Achieve top-level mastery and earn exclusive opportunities.',
    profileFrame: 'Sovereign Laurel Crown Frame',
    accentColor: '#F59E0B',
    perks: [
      'Sovereign Laurel Crown profile frame & halo',
      'Vanguard career showcase spotlight',
      'Full mastery recognition across all SkillQuest tracks',
    ],
  },
];

export function getRankTierInfo(level: number): RankTierDefinition {
  return (
    RANK_TIER_DEFINITIONS.find(
      (tier) => level >= tier.minLevel && (tier.maxLevel === null || level <= tier.maxLevel)
    ) ?? RANK_TIER_DEFINITIONS[0]
  );
}

export function getLocalizedRankTier(
  tier: RankTierDefinition,
  language: LearningLanguage = 'en'
): RankTierDefinition {
  if (language === 'en') return tier;
  const tr = RANK_TIER_TRANSLATIONS[tier.id];
  if (!tr) return tier;
  return {
    ...tier,
    label: tr.label[language] ?? tier.label,
    subtitle: tr.subtitle[language] ?? tier.subtitle,
    description: tr.description[language] ?? tier.description,
    profileFrame: tr.profileFrame[language] ?? tier.profileFrame,
    perks: tr.perks[language] ?? tier.perks,
  };
}

export function getLocalizedLearningPath(
  path: LearningPath,
  language: LearningLanguage = 'en'
): LearningPath {
  if (language === 'en') return path;
  const tr = PATH_TRANSLATIONS[path.id];
  if (!tr) return path;
  return {
    ...path,
    title: tr.title[language] ?? path.title,
    description: tr.description[language] ?? path.description,
    careerOutcome: tr.careerOutcome[language] ?? path.careerOutcome,
    skillsFocused: tr.skillsFocused[language] ?? path.skillsFocused,
  };
}

export function getLocalizedQuest(quest: Quest, language: LearningLanguage = 'en'): Quest {
  if (language === 'en') return quest;
  const tr = QUEST_TRANSLATIONS[quest.id];
  if (!tr) return quest;
  return {
    ...quest,
    title: tr.title[language] ?? quest.title,
    summary: tr.summary[language] ?? quest.summary,
  };
}

export function getLocalizedAchievement(
  ach: Achievement,
  language: LearningLanguage = 'en'
): Achievement {
  if (language === 'en') return ach;
  const tr = ACHIEVEMENT_TRANSLATIONS[ach.id];
  if (!tr) return ach;
  return {
    ...ach,
    title: tr.title[language] ?? ach.title,
    description: tr.description[language] ?? ach.description,
    criteriaLabel: tr.criteriaLabel[language] ?? ach.criteriaLabel,
  };
}

export function getNextLevelRewards(
  targetLevel: number,
  profile: LearnerProfile,
  language: LearningLanguage = 'en'
): NextLevelRewardItem[] {
  const targetTier = getLocalizedRankTier(getRankTierInfo(targetLevel), language);
  const currentTier = getRankTierInfo(Math.max(1, targetLevel - 1));
  const isRankUp = targetTier.id !== currentTier.id;

  const xpBonus = isRankUp ? 500 : 150 + targetLevel * 25;

  const rawBadge =
    ACHIEVEMENTS.find((a) => !profile.unlockedAchievementIds.includes(a.id)) ??
    ACHIEVEMENTS[ACHIEVEMENTS.length - 1];
  const nextLockedBadge = getLocalizedAchievement(rawBadge, language);

  const rawQuest =
    QUESTS.find((q) => !profile.completedQuestIds.includes(q.id)) ?? QUESTS[QUESTS.length - 1];
  const nextUnfinishedQuest = getLocalizedQuest(rawQuest, language);

  const rarityLabels: Record<Achievement['rarity'], string> = {
    Common: translateTriOrMulti(language, { en: 'Common', ar: 'شائع', fr: 'Commun', es: 'Común', de: 'Gewöhnlich', tr: 'Yaygın' }),
    Rare: translateTriOrMulti(language, { en: 'Rare', ar: 'نادر', fr: 'Rare', es: 'Raro', de: 'Selten', tr: 'Nadir' }),
    Epic: translateTriOrMulti(language, { en: 'Epic', ar: 'ملحمي', fr: 'Épique', es: 'Épico', de: 'Episch', tr: 'Destansı' }),
    Legendary: translateTriOrMulti(language, { en: 'Legendary', ar: 'أسطوري', fr: 'Légendaire', es: 'Legendario', de: 'Legendär', tr: 'Efsanevi' }),
  };

  return [
    {
      id: 'reward-xp',
      kind: 'xp',
      title: `+${xpBonus} XP`,
      subtitle: isRankUp
        ? translateTriOrMulti(language, {
            en: `${targetTier.label} Tier Bonus`,
            ar: `مكافأة رتبة ${targetTier.label}`,
            fr: `Bonus rang ${targetTier.label}`,
            es: `Bono rango ${targetTier.label}`,
            de: `${targetTier.label}-Rangbonus`,
            tr: `${targetTier.label} Kademe Bonusu`,
          })
        : translateTriOrMulti(language, {
            en: `Level ${targetLevel} Milestone`,
            ar: `إنجاز المستوى ${targetLevel}`,
            fr: `Palier Niveau ${targetLevel}`,
            es: `Hito Nivel ${targetLevel}`,
            de: `Level-${targetLevel}-Meilenstein`,
            tr: `Seviye ${targetLevel} Hedefi`,
          }),
    },
    {
      id: 'reward-badge',
      kind: 'badge',
      title: nextLockedBadge.title,
      subtitle: translateTriOrMulti(language, {
        en: `${rarityLabels[rawBadge.rarity]} Badge`,
        ar: `وسام ${rarityLabels[rawBadge.rarity]}`,
        fr: `Badge ${rarityLabels[rawBadge.rarity]}`,
        es: `Insignia ${rarityLabels[rawBadge.rarity]}`,
        de: `${rarityLabels[rawBadge.rarity]}-Abzeichen`,
        tr: `${rarityLabels[rawBadge.rarity]} Rozeti`,
      }),
      route: 'achievements',
    },
    {
      id: 'reward-frame',
      kind: 'frame',
      title: targetTier.profileFrame,
      subtitle: isRankUp
        ? translateTriOrMulti(language, {
            en: 'New Tier Frame',
            ar: 'إطار رتبة جديد',
            fr: 'Nouveau cadre',
            es: 'Nuevo marco',
            de: 'Neuer Rangrahmen',
            tr: 'Yeni Kademe Çerçevesi',
          })
        : translateTriOrMulti(language, {
            en: `${targetTier.label} Frame`,
            ar: `إطار ${targetTier.label}`,
            fr: `Cadre ${targetTier.label}`,
            es: `Marco ${targetTier.label}`,
            de: `${targetTier.label}-Rahmen`,
            tr: `${targetTier.label} Çerçevesi`,
          }),
      route: 'profile',
    },
    {
      id: 'reward-quest',
      kind: 'quest',
      title: nextUnfinishedQuest.title,
      subtitle: translateTriOrMulti(language, {
        en: `${translateDifficulty(rawQuest.difficulty, language)} Quest`,
        ar: `مهمة (${translateDifficulty(rawQuest.difficulty, language)})`,
        fr: `Quête ${translateDifficulty(rawQuest.difficulty, language)}`,
        es: `Misión ${translateDifficulty(rawQuest.difficulty, language)}`,
        de: `${translateDifficulty(rawQuest.difficulty, language)}-Quest`,
        tr: `${translateDifficulty(rawQuest.difficulty, language)} Görevi`,
      }),
      route: 'quest-detail',
      questId: nextUnfinishedQuest.id,
    },
  ];
}

export function getJourneyMilestones(currentLevel: number) {
  return RANK_TIER_DEFINITIONS.map((tier) => {
    const isCurrent =
      currentLevel >= tier.minLevel && (tier.maxLevel === null || currentLevel <= tier.maxLevel);
    const isUnlocked = currentLevel >= tier.minLevel;
    return {
      tier,
      displayLevel: isCurrent ? currentLevel : tier.minLevel,
      status: (isCurrent ? 'current' : isUnlocked ? 'completed' : 'locked') as
        | 'current'
        | 'completed'
        | 'locked',
    };
  });
}

export function calculateLevelInfo(xp: number) {
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  const currentLevelFloor = (level - 1) * XP_PER_LEVEL;
  const nextLevelThreshold = level * XP_PER_LEVEL;
  const xpIntoLevel = xp - currentLevelFloor;
  const progressPercent = Math.min(100, Math.round((xpIntoLevel / XP_PER_LEVEL) * 100));
  const rank = getRankTierInfo(level);
  return {
    level,
    rank,
    xpIntoLevel,
    xpNeededForNext: XP_PER_LEVEL - xpIntoLevel,
    nextLevelThreshold,
    progressPercent,
  };
}

export function computeAssessmentRecommendation(
  answers: AssessmentAnswers,
  language: LearningLanguage = 'en'
): AssessmentResult {
  const normalizedCat = normalizeCategoryId(answers.focusCategory);
  const rawCat = SKILL_CATEGORIES_10.find((c) => c.id === normalizedCat);
  const matchingCat = rawCat ? getLocalizedCategory(rawCat, language) : undefined;
  const rawPrimaryPath =
    LEARNING_PATHS.find((p) => p.categoryId === normalizedCat) ?? LEARNING_PATHS[0];
  const primaryPath = getLocalizedLearningPath(rawPrimaryPath, language);

  const complementaryMap: Record<AssessmentAnswers['careerGoal'], string> = {
    pivot: 'path-executive-comms',
    freelance: 'path-growth-strategist',
    advancement: 'path-ai-operator',
    startup: 'path-lean-venture',
  };

  let secondaryPathId = complementaryMap[answers.careerGoal];
  if (secondaryPathId === rawPrimaryPath.id) {
    secondaryPathId =
      rawPrimaryPath.id === 'path-executive-comms' ? 'path-ai-operator' : 'path-executive-comms';
  }

  const starterQuests = QUESTS.filter(
    (q) => q.pathId === rawPrimaryPath.id || q.pathId === secondaryPathId
  )
    .sort((a, b) => {
      if (a.difficulty === answers.experienceLevel && b.difficulty !== answers.experienceLevel) {
        return -1;
      }
      if (b.difficulty === answers.experienceLevel && a.difficulty !== answers.experienceLevel) {
        return 1;
      }
      return a.xpReward - b.xpReward;
    })
    .slice(0, 3)
    .map((q) => q.id);

  const weeklyTargetMap: Record<AssessmentAnswers['weeklyHours'], number> = {
    '2-4': 350,
    '5-8': 600,
    '9+': 950,
  };

  const goalNarrative: Record<AssessmentAnswers['careerGoal'], Record<LearningLanguage, string>> = {
    pivot: {
      en: 'transition into a high-leverage digital role with portfolio proof',
      ar: 'الانتقال إلى دور رقمي عالي التأثير مع ملف أعمال موثّق',
      fr: 'évoluer vers un rôle numérique à fort impact avec un portfolio concret',
      es: 'hacer la transición a un rol digital de alto impacto con portafolio comprobable',
      de: 'mit einem überzeugenden Portfolio in eine gefragte digitale Rolle wechseln',
      tr: 'kanıtlanabilir bir portfolyo ile yüksek etkili dijital bir role geçiş yapmak',
    },
    freelance: {
      en: 'package repeatable client deliverables and win higher-value retainers',
      ar: 'تجهيز مخرجات عملية متكررة للعملاء وكسب عقود أعلى قيمة',
      fr: 'structurer des livrables clients rentables et décrocher de meilleurs contrats',
      es: 'empaquetar entregables repetibles y ganar mejores proyectos freelance',
      de: 'wiederholbare Kundenleistungen schnüren und hochwertigere Aufträge gewinnen',
      tr: 'tekrarlanabilir müşteri çıktıları sunmak ve daha yüksek gelirli işler almak',
    },
    advancement: {
      en: 'demonstrate senior operational clarity and systems thinking at work',
      ar: 'إثبات الكفاءة التشغيلية العالية والتفكير المنظومي في عملك',
      fr: 'démontrer une vision opérationnelle et systémique avancée',
      es: 'demostrar claridad operativa y pensamiento sistémico en tu trabajo',
      de: 'strategische Klarheit und Systemdenken im Berufsalltag zeigen',
      tr: 'iş yerinde üst düzey operasyonel netlik ve sistem düşüncesi göstermek',
    },
    startup: {
      en: 'validate demand quickly and ship disciplined product specifications',
      ar: 'التحقق من الطلب بسرعة وإطلاق مواصفات منتج متقنة',
      fr: 'valider la demande rapidement et livrer des spécifications solides',
      es: 'validar la demanda rápidamente y lanzar especificaciones sólidas',
      de: 'Nachfrage schnell validieren und präzise Produktspezifikationen liefern',
      tr: 'talebi hızlıca doğrulamak ve disiplinli ürün planları çıkarmak',
    },
  };

  const levelText = translateDifficulty(answers.experienceLevel, language);
  const domainName = matchingCat?.name ?? primaryPath.title;
  const narrative = goalNarrative[answers.careerGoal][language] ?? goalNarrative[answers.careerGoal].en;

  const readinessSummary = translateTriOrMulti(language, {
    en: `Calibrated for ${levelText.toLowerCase()}-level pacing (${answers.weeklyHours} hrs/week) in ${domainName} to help you ${narrative}. Start with ${primaryPath.title} and ship your first portfolio proof this week.`,
    ar: `تمت المعايرة لمستوى ${levelText} (${answers.weeklyHours} ساعات/أسبوع) في مسار ${domainName} لمساعدتك على ${narrative}. ابدأ بمسار ${primaryPath.title} وأنجز أول مشروع موثق هذا الأسبوع.`,
    fr: `Calibré au rythme ${levelText.toLowerCase()} (${answers.weeklyHours} h/semaine) en ${domainName} pour ${narrative}. Commencez avec ${primaryPath.title} cette semaine.`,
    es: `Calibrado para nivel ${levelText.toLowerCase()} (${answers.weeklyHours} h/sem) en ${domainName} para ayudarte a ${narrative}. Empieza con ${primaryPath.title} esta semana.`,
    de: `Kalibriert für ${levelText}-Tempo (${answers.weeklyHours} Std./Woche) in ${domainName}, um ${narrative}. Starte diese Woche mit ${primaryPath.title}.`,
    tr: `${domainName} alanında ${levelText} temposuna (${answers.weeklyHours} sa/hf) göre ${narrative} için kalibre edildi. Bu hafta ${primaryPath.title} ile başla.`,
  });

  return {
    completedAt: new Date().toISOString().slice(0, 10),
    answers: {
      ...answers,
      focusCategory: normalizedCat,
    },
    recommendedPathId: rawPrimaryPath.id,
    secondaryPathId,
    starterQuestIds: starterQuests,
    weeklyTargetXp: weeklyTargetMap[answers.weeklyHours],
    readinessSummary,
  };
}

export const INITIAL_LEARNER_PROFILE: LearnerProfile = {
  personaId: 'learner',
  displayName: 'SkillQuest Learner',
  handle: 'learner',
  headline: 'SkillQuest Explorer',
  bio: 'Starting from Level 1 to master practical skills, build verified deliverables, and earn SQT through daily learning.',
  xp: 0,
  skillTokens: 0,
  miningStreakDays: 0,
  miningSessionStartedAt: null,
  miningSessionEndsAt: null,
  miningPowerLevel: 1,
  tokenHistory: [],
  testPiBalance: 0,
  piWalletAddress: '',
  walletHistory: [],
  subscription: null,
  streakDays: 0,
  weeklyGoalXp: 350,
  weeklyEarnedXp: 0,
  weeklyDays: [
    { day: 'Mon', minutes: 0, completed: false },
    { day: 'Tue', minutes: 0, completed: false },
    { day: 'Wed', minutes: 0, completed: false },
    { day: 'Thu', minutes: 0, completed: false },
    { day: 'Fri', minutes: 0, completed: false },
    { day: 'Sat', minutes: 0, completed: false },
    { day: 'Sun', minutes: 0, completed: false },
  ],
  enrolledPathIds: [],
  completedQuestIds: [],
  questChecklist: {},
  completedLessonIds: [],
  lessonQuizScores: {},
  lastLessonBySubSkill: {},
  lessonSessionProgress: {},
  unlockedAchievementIds: [],
  portfolioProjects: [],
  skillsProgress: [],
  assessmentResult: null,
};

export function getInitialProfile(): LearnerProfile {
  return structuredClone(INITIAL_LEARNER_PROFILE);
}
