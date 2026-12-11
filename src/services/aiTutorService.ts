import { SKILL_CATEGORIES } from '../data/catalog';
import {
  getAllLessonsForSubSkill,
  getLocalizedCategory,
  getLocalizedSubSkill,
  getModulesForSubSkill,
} from '../data/taxonomy';
import { translateTriOrMulti } from '../lib/languages';
import type {
  DifficultyLevel,
  ImageProviderChoice,
  ImageQualityMode,
  LearnerProfile,
  LearningBoardAnalogyBlock,
  LearningBoardData,
  LearningLanguage,
  LearningMemoryState,
  Lesson,
  LessonEvaluationResult,
  SkillCategoryId,
  StudioLearningMode,
  SubSkill,
  TeachingCycleStage,
  VideoLessonScene,
} from '../types/skillquest';

export type TutorMode =
  | 'teach-concept'
  | 'step-by-step'
  | 'generate-example'
  | 'evaluate-answer'
  | 'recommend-next';

export interface TutorStatusInfo {
  available: boolean;
  model: string;
  ttsModel?: string;
  imageProviders?: {
    gemini: boolean;
    openai: boolean;
  };
}

export interface TutorContextSnapshot {
  learnerName?: string;
  learnerLevel: number;
  preferredDifficulty: DifficultyLevel;
  categoryId: SkillCategoryId;
  categoryName: string;
  subSkillId: string;
  subSkillName: string;
  learningPathTitle: string;
  moduleTitle: string;
  lessonId: string;
  lessonTitle: string;
  lessonObjectives: string[];
  sessionCount: number;
  sessionOutline?: string[];
  conceptSummary: string;
  practicalExample: string;
  exerciseTitle: string;
  exercisePrompt: string;
  learnerNotes?: string;
  completedLessonIds: string[];
  completedQuestIds: string[];
  recentQuizScores: Record<string, number>;
}

export interface TutorHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface TutorStudioRequest {
  mode: StudioLearningMode;
  message: string;
  language?: LearningLanguage;
  context: TutorContextSnapshot;
  learningMemory?: LearningMemoryState;
  history?: TutorHistoryTurn[];
}

export interface TutorMemoryUpdate {
  understoodTopic?: string;
  gapTopic?: string;
  recommendedNext?: string;
}

export interface TutorStudioResponse {
  reply: string;
  cycleStage: TeachingCycleStage;
  shouldShowVisual: boolean;
  hint?: string;
  suggestedPrompts: string[];
  memoryUpdate?: TutorMemoryUpdate;
  boardContent: LearningBoardData;
  scenes: VideoLessonScene[];
  model: string;
}

export interface TutorSubmissionEvaluationRequest {
  submission: string;
  language?: LearningLanguage;
  context: TutorContextSnapshot;
  completedStepsCount: number;
  totalStepsCount: number;
  quizAnswered: boolean;
  quizCorrect: boolean;
}

export class TutorApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code = 'TUTOR_ERROR', status = 500) {
    super(message);
    this.name = 'TutorApiError';
    this.code = code;
    this.status = status;
  }
}

export interface TutorEvaluationRequest {
  context: TutorContextSnapshot;
  mode: TutorMode;
  learnerResponse?: string;
  questionPrompt?: string;
}

export interface TutorEvaluationResponse {
  feedback: string;
  isCorrect?: boolean;
  mistakeExplanation?: string;
  followUpExercise?: string;
  recommendedNextLessonId?: string;
}

export interface TutorAssistantChatRequest {
  message: string;
  language?: LearningLanguage;
  history?: TutorHistoryTurn[];
  contextSummary?: string;
}

export interface TutorAssistantChatResponse {
  reply: string;
  suggestedPrompts: string[];
  model: string;
}

export interface AiTutorServiceAdapter {
  readonly endpointBase: string;
  buildContextSnapshot: (args: {
    profile: LearnerProfile;
    learnerLevel: number;
    subSkill: SubSkill;
    lesson: Lesson;
    moduleTitle?: string;
    learnerNotes?: string;
    language?: LearningLanguage;
  }) => TutorContextSnapshot;
  checkStatus: () => Promise<TutorStatusInfo>;
  requestStudioGuidance: (request: TutorStudioRequest) => Promise<TutorStudioResponse>;
  sendAssistantChat: (
    request: TutorAssistantChatRequest
  ) => Promise<TutorAssistantChatResponse>;
  evaluateSubmission: (
    request: TutorSubmissionEvaluationRequest
  ) => Promise<LessonEvaluationResult>;
  requestSpeechAudio: (
    text: string,
    voiceName?: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr',
    language?: LearningLanguage,
    voiceTier?: 'lite' | 'studio'
  ) => Promise<{ audioBase64: string; mimeType: string; model: string }>;
  requestSceneImage: (params: {
    prompt: string;
    quality?: ImageQualityMode;
    providerPreference?: ImageProviderChoice;
    aspectRatio?: '16:9' | '4:3' | '1:1' | '9:16';
    useSearchGrounding?: boolean;
    sceneNumber?: number;
    totalScenes?: number;
    lessonTitle?: string;
    language?: LearningLanguage;
  }) => Promise<{
    dataUrl: string;
    model: string;
    provider?: 'gemini' | 'openai';
    caption?: string;
    cached?: boolean;
  }>;
  transcribeAudio: (params: {
    audioBase64: string;
    mimeType: string;
    language?: LearningLanguage;
  }) => Promise<{ transcript: string; model: string }>;
  requestTutorGuidance: (
    request: TutorEvaluationRequest
  ) => Promise<TutorEvaluationResponse>;
}

export const STUDIO_MODE_META: Record<
  StudioLearningMode,
  {
    label: string;
    shortDesc: string;
    suggestedPrompts: string[];
  }
> = {
  'introduce-lesson': {
    label: 'Lesson Guide',
    shortDesc: 'Personalized lesson introduction, mental model & first checkpoint',
    suggestedPrompts: [
      'Explain why this concept matters in real projects',
      'Show me a quick visual diagram of this idea',
      'Help me get started on the practice exercise',
    ],
  },
  're-explain-gap': {
    label: 'Clarify Gap',
    shortDesc: 'Targeted re-explanation addressing missed exercise concepts',
    suggestedPrompts: [
      'Give me a simpler everyday analogy',
      'Show side-by-side right vs wrong example',
      'Let me try the exercise again now',
    ],
  },
  'teach-me': {
    label: 'Teach Me',
    shortDesc: 'Structured lesson walkthrough with examples & comprehension check',
    suggestedPrompts: [
      'Walk me through this lesson step by step',
      'What mental model should I use first?',
      'Show how the core concept works in practice',
    ],
  },
  'explain-this': {
    label: 'Explain This',
    shortDesc: 'Plain-language analogies, visual diagrams & jargon breakdown',
    suggestedPrompts: [
      'Explain this concept in simple everyday words',
      'Give me a real-world analogy and visual diagram',
      'Compare common mistakes vs best practices',
    ],
  },
  'test-knowledge': {
    label: 'Test My Knowledge',
    shortDesc: 'Diagnostic questions one at a time with progressive hints',
    suggestedPrompts: [
      'Quiz me with one practical scenario question',
      'Ask a harder diagnostic question on this topic',
      'Give me a hint before I answer the lesson quiz',
    ],
  },
  'practice-with-me': {
    label: 'Practice With Me',
    shortDesc: 'Guided hands-on exercise coaching & draft review',
    suggestedPrompts: [
      'Guide me through Step 1 of this exercise',
      'Review my exercise draft and suggest one improvement',
      'Break the practical deliverable into small steps',
    ],
  },
  'coach-me': {
    label: 'Coach Me',
    shortDesc: 'Progress audit, knowledge-gap detection & next-step roadmap',
    suggestedPrompts: [
      'Audit my learning memory and suggest next steps',
      'Which weak areas should I review before the quest?',
      'Build a 20-minute study plan from my progress',
    ],
  },
};

export const TEACHING_CYCLE_STAGES: {
  id: TeachingCycleStage;
  step: number;
  label: string;
  detail: string;
}[] = [
  { id: 'understand', step: 1, label: 'Understand', detail: 'Grasp core concept clearly' },
  { id: 'explore', step: 2, label: 'Explore', detail: 'Study examples & diagrams' },
  { id: 'practice', step: 3, label: 'Practice', detail: 'Draft real exercise work' },
  { id: 'evaluate', step: 4, label: 'Evaluate', detail: 'Assess actual submission' },
  { id: 'improve', step: 5, label: 'Improve', detail: 'Fix gaps with guidance' },
  { id: 'apply', step: 6, label: 'Apply', detail: 'Ship practical challenge' },
  { id: 'reflect', step: 7, label: 'Reflect', detail: 'Summarize & plan next step' },
];

const VALID_CYCLE_STAGES = new Set<TeachingCycleStage>([
  'understand',
  'explore',
  'practice',
  'evaluate',
  'improve',
  'apply',
  'reflect',
]);

export function normalizeCycleStage(stage: unknown): TeachingCycleStage {
  if (stage === 'try') return 'practice';
  if (typeof stage === 'string' && VALID_CYCLE_STAGES.has(stage as TeachingCycleStage)) {
    return stage as TeachingCycleStage;
  }
  return 'understand';
}

export function buildTutorContextSnapshot({
  profile,
  learnerLevel,
  subSkill,
  lesson,
  moduleTitle,
  learnerNotes,
  language,
}: {
  profile: LearnerProfile;
  learnerLevel: number;
  subSkill: SubSkill;
  lesson: Lesson;
  moduleTitle?: string;
  learnerNotes?: string;
  language?: LearningLanguage;
}): TutorContextSnapshot {
  const lang = language ?? profile.preferredLanguage ?? 'en';
  const localizedSub = getLocalizedSubSkill(subSkill, lang);
  const preferredDifficulty: DifficultyLevel =
    profile.assessmentResult?.answers.experienceLevel ?? localizedSub.difficulty;
  const rawCategory = SKILL_CATEGORIES.find((c) => c.id === localizedSub.categoryId);
  const category = rawCategory ? getLocalizedCategory(rawCategory, lang) : undefined;
  const resolvedModuleTitle =
    moduleTitle ??
    getModulesForSubSkill(localizedSub.id, lang).find((m) => m.id === lesson.moduleId)?.title ??
    translateTriOrMulti(lang, {
      en: 'Active Module',
      ar: 'الوحدة الحالية',
      fr: 'Module Actif',
      es: 'Módulo Activo',
      de: 'Aktives Modul',
      tr: 'Aktif Modül',
    });

  return {
    learnerName: profile.displayName,
    learnerLevel,
    preferredDifficulty,
    categoryId: localizedSub.categoryId,
    categoryName: category?.name ?? localizedSub.categoryId,
    subSkillId: localizedSub.id,
    subSkillName: localizedSub.name,
    learningPathTitle: localizedSub.learningPathTitle,
    moduleTitle: resolvedModuleTitle,
    lessonId: lesson.id,
    lessonTitle: lesson.title,
    lessonObjectives: lesson.objectives,
    sessionCount: lesson.sessionCount,
    sessionOutline: lesson.sessionOutline,
    conceptSummary: lesson.conceptSummary,
    practicalExample: lesson.practicalExample,
    exerciseTitle: lesson.exercise.title,
    exercisePrompt: lesson.exercise.prompt,
    learnerNotes: learnerNotes?.trim() ? learnerNotes.trim().slice(0, 1500) : undefined,
    completedLessonIds: profile.completedLessonIds ?? [],
    completedQuestIds: profile.completedQuestIds,
    recentQuizScores: profile.lessonQuizScores ?? {},
  };
}

export function buildLessonCurriculumBoard(
  subSkill: SubSkill,
  lesson: Lesson,
  language: LearningLanguage = 'en'
): LearningBoardData {
  const localizedSub = getLocalizedSubSkill(subSkill, language);
  const cat = localizedSub.categoryId;
  const tag0 = localizedSub.tags[0] ?? localizedSub.name;
  const tag1 =
    localizedSub.tags[1] ??
    translateTriOrMulti(language, {
      en: 'Practice',
      ar: 'التطبيق',
      fr: 'Pratique',
      es: 'Práctica',
      de: 'Praxis',
      tr: 'Uygulama',
    });
  const tag2 =
    localizedSub.tags[2] ??
    translateTriOrMulti(language, {
      en: 'Verification',
      ar: 'التحقق',
      fr: 'Vérification',
      es: 'Verificación',
      de: 'Prüfung',
      tr: 'Doğrulama',
    });

  const lblInput = translateTriOrMulti(language, {
    en: 'Input / Label',
    ar: 'المدخلات / التعريف',
    fr: 'Entrée / Libellé',
    es: 'Entrada / Etiqueta',
    de: 'Eingabe / Label',
    tr: 'Girdi / Etiket',
  });
  const lblData = translateTriOrMulti(language, {
    en: 'Structured Data',
    ar: 'بيانات منظمة',
    fr: 'Données structurées',
    es: 'Datos estructurados',
    de: 'Strukturierte Daten',
    tr: 'Yapısal Veri',
  });
  const lblLogic = translateTriOrMulti(language, {
    en: 'Logic / State',
    ar: 'المنطق / الحالة',
    fr: 'Logique / État',
    es: 'Lógica / Estado',
    de: 'Logik / Zustand',
    tr: 'Mantık / Durum',
  });
  const lblCore = translateTriOrMulti(language, {
    en: 'Core Principle',
    ar: 'المبدأ الأساسي',
    fr: 'Principe clé',
    es: 'Principio clave',
    de: 'Kernprinzip',
    tr: 'Temel İlke',
  });
  const lblMech = translateTriOrMulti(language, {
    en: 'Live Mechanism',
    ar: 'آلية التطبيق',
    fr: 'Mécanisme concret',
    es: 'Mecanismo real',
    de: 'Praxis-Mechanismus',
    tr: 'Uygulama Mekanizması',
  });
  const lblVerified = translateTriOrMulti(language, {
    en: 'Verified Output',
    ar: 'المخرج المعتمد',
    fr: 'Résultat vérifié',
    es: 'Resultado verificado',
    de: 'Geprüftes Ergebnis',
    tr: 'Doğrulanmış Çıktı',
  });
  const lblExamplePrefix = translateTriOrMulti(language, {
    en: 'Practical Example:',
    ar: 'مثال عملي:',
    fr: 'Exemple pratique :',
    es: 'Ejemplo práctico:',
    de: 'Praxisbeispiel:',
    tr: 'Uygulamalı Örnek:',
  });

  const baseAnalogy: LearningBoardAnalogyBlock[] =
    cat === 'programming-software'
      ? [
          { badge: '"Text"', label: tag0, sublabel: lblInput, accent: 'cyan' },
          { badge: '42', label: tag1, sublabel: lblData, accent: 'amber' },
          { badge: 'true', label: tag2, sublabel: lblLogic, accent: 'purple' },
        ]
      : [
          {
            badge: '01',
            label: lesson.objectives[0]?.split(' ').slice(0, 3).join(' ') || tag0,
            sublabel: lblCore,
            accent: 'cyan',
          },
          { badge: '02', label: tag1, sublabel: lblMech, accent: 'amber' },
          {
            badge: '03',
            label: lesson.exercise.title.split(' ').slice(0, 3).join(' ') || tag2,
            sublabel: lblVerified,
            accent: 'purple',
          },
        ];

  if (cat === 'data-analytics' || cat === 'finance-business') {
    const chartTitleSuffix = translateTriOrMulti(language, {
      en: 'Progression Impact',
      ar: 'أثر التدرّج في الإتقان',
      fr: 'Impact de progression',
      es: 'Impacto de progreso',
      de: 'Fortschrittswirkung',
      tr: 'İlerleme Etkisi',
    });
    const pieTitleSuffix = translateTriOrMulti(language, {
      en: 'Focus Allocation',
      ar: 'توزيع محاور التركيز',
      fr: 'Répartition du focus',
      es: 'Distribución del enfoque',
      de: 'Fokusverteilung',
      tr: 'Odak Dağılımı',
    });
    return {
      title: lesson.title,
      type: 'chart',
      summary: lesson.conceptSummary,
      inShort: lesson.objectives[0] ?? lesson.conceptSummary,
      keywords: localizedSub.tags.slice(0, 4),
      shouldShowVisual: true,
      analogyBlocks: baseAnalogy,
      chartData: {
        title: `${lesson.title} · ${chartTitleSuffix}`,
        unit: '%',
        showTrendLine: true,
        items: [
          {
            label: translateTriOrMulti(language, {
              en: 'Baseline',
              ar: 'البداية',
              fr: 'Base',
              es: 'Base',
              de: 'Basis',
              tr: 'Başlangıç',
            }),
            value: 32,
          },
          { label: tag0, value: 58 },
          { label: tag1, value: 79 },
          {
            label: translateTriOrMulti(language, {
              en: 'Mastery',
              ar: 'الإتقان',
              fr: 'Maîtrise',
              es: 'Dominio',
              de: 'Meisterschaft',
              tr: 'Ustalık',
            }),
            value: 94,
            highlight: true,
          },
        ],
      },
      pieData: {
        title: `${localizedSub.name} · ${pieTitleSuffix}`,
        slices: [
          { label: tag0, value: 40, detail: lesson.objectives[0] },
          { label: tag1, value: 35, detail: lesson.practicalExample },
          { label: tag2, value: 25, detail: lesson.exercise.title },
        ],
      },
      keyTakeaways: [...lesson.objectives, `${lblExamplePrefix} ${lesson.practicalExample}`],
    };
  }

  if (cat === 'programming-software' || cat === 'cybersecurity') {
    const isPythonTrack =
      subSkill.id.toLowerCase().includes('python') ||
      lesson.id.startsWith('les-py-') ||
      subSkill.tags.some((tg) => tg.toLowerCase().includes('python'));

    const extractedPythonCode = (() => {
      if (!isPythonTrack) return '';
      const raw = lesson.practicalExample || '';
      const colonIdx = raw.indexOf(':\n');
      if (colonIdx !== -1) {
        return raw.slice(colonIdx + 2).trim();
      }
      if (/(\bdef\s|\bprint\s*\(|\bfor\s|\bwhile\s|\bimport\s|\binput\s*\(|=\s*)/.test(raw)) {
        return raw;
      }
      return '';
    })();

    const starterCode =
      cat === 'cybersecurity'
        ? [
            `// ${lesson.title}`,
            `const policy = {`,
            `  focus: "${tag0}",`,
            `  verify: "${tag1}",`,
            `  enforceLeastPrivilege: true,`,
            `};`,
          ].join('\n')
        : isPythonTrack
          ? extractedPythonCode ||
            [
              `# ${lesson.title}`,
              `topic = "${tag0}"`,
              `step = ${lesson.order}`,
              ``,
              `def main():`,
              `    print(f"SkillQuest Python - Lesson {step}: {topic}")`,
              ``,
              `main()`,
            ].join('\n')
          : [
              `// ${lesson.title}`,
              `let topic: string = "${tag0}";`,
              `let step: number = ${lesson.order};`,
              `let isReady: boolean = true;`,
            ].join('\n');

    return {
      title: lesson.title,
      type: 'analogy',
      summary: lesson.conceptSummary,
      inShort: lesson.objectives[0] ?? lesson.conceptSummary,
      keywords: localizedSub.tags.slice(0, 4),
      shouldShowVisual: true,
      analogyBlocks: baseAnalogy,
      codeExample: {
        language: isPythonTrack ? 'python' : 'typescript',
        title: isPythonTrack ? 'main.py' : 'index.ts',
        code: starterCode,
        caption: lesson.objectives[0],
      },
      diagramNodes: [
        { label: lblInput, role: lesson.objectives[0] ?? lblCore },
        { label: lblLogic, role: lesson.practicalExample },
        { label: lblMech, role: lesson.exercise.title },
        { label: lblVerified, role: tag2 },
      ],
      keyTakeaways: [...lesson.objectives, `${lblExamplePrefix} ${lesson.practicalExample}`],
    };
  }

  return {
    title: lesson.title,
    type: 'concept_map',
    summary: lesson.conceptSummary,
    inShort: lesson.objectives[0] ?? lesson.conceptSummary,
    keywords: localizedSub.tags.slice(0, 4),
    shouldShowVisual: true,
    analogyBlocks: baseAnalogy,
    conceptMap: {
      center: lesson.title,
      branches: [
        { label: tag0, detail: lesson.objectives[0] ?? lesson.conceptSummary },
        { label: tag1, detail: lesson.practicalExample },
        { label: tag2, detail: lesson.exercise.deliverableSteps[0] ?? lesson.exercise.title },
        {
          label: lblVerified,
          detail: lesson.objectives[lesson.objectives.length - 1] ?? lesson.exercise.prompt,
        },
      ],
    },
    diagramNodes: [
      {
        label: translateTriOrMulti(language, {
          en: 'Understand',
          ar: 'الفهم',
          fr: 'Comprendre',
          es: 'Comprender',
          de: 'Verstehen',
          tr: 'Anla',
        }),
        role: lesson.objectives[0] ?? lblCore,
      },
      {
        label: translateTriOrMulti(language, {
          en: 'Explore',
          ar: 'الاستكشاف',
          fr: 'Explorer',
          es: 'Explorar',
          de: 'Erkunden',
          tr: 'Keşfet',
        }),
        role: lesson.practicalExample,
      },
      {
        label: translateTriOrMulti(language, {
          en: 'Practice',
          ar: 'التطبيق',
          fr: 'Pratiquer',
          es: 'Practicar',
          de: 'Üben',
          tr: 'Uygula',
        }),
        role: lesson.exercise.title,
      },
      {
        label: translateTriOrMulti(language, {
          en: 'Evaluate',
          ar: 'التقييم',
          fr: 'Évaluer',
          es: 'Evaluar',
          de: 'Bewerten',
          tr: 'Değerlendir',
        }),
        role: lblVerified,
      },
    ],
    keyTakeaways: [...lesson.objectives, `${lblExamplePrefix} ${lesson.practicalExample}`],
  };
}

export function buildLessonDefaultScenes(
  subSkill: SubSkill,
  lesson: Lesson,
  language: LearningLanguage = 'en'
): VideoLessonScene[] {
  const localizedSub = getLocalizedSubSkill(subSkill, language);
  const cat = localizedSub.categoryId;
  const tag0 = localizedSub.tags[0] ?? localizedSub.name;
  const tag1 =
    localizedSub.tags[1] ??
    translateTriOrMulti(language, {
      en: 'Structure',
      ar: 'البنية',
      fr: 'Structure',
      es: 'Estructura',
      de: 'Struktur',
      tr: 'Yapı',
    });
  const tag2 =
    localizedSub.tags[2] ??
    translateTriOrMulti(language, {
      en: 'Practice',
      ar: 'التطبيق',
      fr: 'Pratique',
      es: 'Práctica',
      de: 'Praxis',
      tr: 'Uygulama',
    });

  const extraSystematicSteps = [
    translateTriOrMulti(language, {
      en: 'Deep Worked Example & Guided Breakdown',
      ar: 'مثال تطبيقي معمّق خطوة بخطوة',
      fr: 'Exemple détaillé étape par étape',
      es: 'Ejemplo profundo paso a paso',
      de: 'Vertieftes Praxisbeispiel',
      tr: 'Derinlemesine Çözümlü Örnek',
    }),
    translateTriOrMulti(language, {
      en: 'Error Diagnosis & Edge Cases',
      ar: 'تشخيص الأخطاء الدقيقة والحالات الخاصة',
      fr: 'Diagnostic des erreurs et cas limites',
      es: 'Diagnóstico de errores y casos límite',
      de: 'Fehlerdiagnose & Sonderfälle',
      tr: 'Hata Analizi ve Özel Durumlar',
    }),
    translateTriOrMulti(language, {
      en: 'Progressive Guided Mastery Drill',
      ar: 'تدريب إتقان متدرّج وموجّه',
      fr: 'Exercice guidé progressif',
      es: 'Práctica guiada progresiva',
      de: 'Schrittweises Meisterschaftstraining',
      tr: 'Kademeli Rehberli Alıştırma',
    }),
    translateTriOrMulti(language, {
      en: 'Comprehensive Synthesis & Pre-Practice Check',
      ar: 'الربط التطبيقي الشامل والاستعداد للتمرين',
      fr: 'Synthèse complète et préparation',
      es: 'Síntesis integral y preparación práctica',
      de: 'Gesamtsynthese & Praxis-Check',
      tr: 'Kapsamlı Özet ve Alıştırmaya Hazırlık',
    }),
  ];

  const baseOutline =
    lesson.sessionOutline && lesson.sessionOutline.length >= 6
      ? lesson.sessionOutline.slice(0, 100)
      : [
          translateTriOrMulti(language, {
            en: 'Core Concept & Mental Model',
            ar: 'الفكرة الأساسية والنموذج الذهني',
            fr: 'Concept clé et modèle mental',
            es: 'Concepto clave y modelo mental',
            de: 'Kernkonzept & Denkmodell',
            tr: 'Temel Kavram ve Zihinsel Model',
          }),
          translateTriOrMulti(language, {
            en: 'Building Blocks & Terminology',
            ar: 'المكونات والمصطلحات الأساسية',
            fr: 'Éléments et terminologie',
            es: 'Componentes y terminología',
            de: 'Bausteine & Begriffe',
            tr: 'Yapı Taşları ve Terimler',
          }),
          translateTriOrMulti(language, {
            en: 'Step-by-Step Mechanism',
            ar: 'آلية العمل خطوة بخطوة',
            fr: 'Mécanisme étape par étape',
            es: 'Mecanismo paso a paso',
            de: 'Schritt-für-Schritt-Ablauf',
            tr: 'Adım Adım İşleyiş',
          }),
          translateTriOrMulti(language, {
            en: 'Real-World Illustrated Example',
            ar: 'مثال واقعي مصوّر وواضح',
            fr: 'Exemple concret illustré',
            es: 'Ejemplo práctico ilustrado',
            de: 'Anschauliches Praxisbeispiel',
            tr: 'Gerçek Hayat Örneği',
          }),
          translateTriOrMulti(language, {
            en: 'Common Mistakes vs Best Practice',
            ar: 'الأخطاء الشائعة مقابل الأسلوب الصحيح',
            fr: 'Erreurs courantes vs bonnes pratiques',
            es: 'Errores comunes vs buenas prácticas',
            de: 'Typische Fehler vs. Best Practice',
            tr: 'Yaygın Hatalar ve Doğru Yaklaşım',
          }),
          translateTriOrMulti(language, {
            en: 'Guided Walkthrough & Application',
            ar: 'تطبيق عملي موجّه خطوة بخطوة',
            fr: 'Mise en pratique guidée',
            es: 'Práctica guiada paso a paso',
            de: 'Geführte Anwendung',
            tr: 'Rehberli Uygulama',
          }),
        ];

  const outline = [...baseOutline];
  for (const extraStep of extraSystematicSteps) {
    if (outline.length >= 10) break;
    outline.push(extraStep);
  }

  const badgeInput = translateTriOrMulti(language, {
    en: 'Input',
    ar: 'المدخل',
    fr: 'Entrée',
    es: 'Entrada',
    de: 'Eingabe',
    tr: 'Girdi',
  });
  const badgeCore = translateTriOrMulti(language, {
    en: 'Core',
    ar: 'الأساس',
    fr: 'Cœur',
    es: 'Núcleo',
    de: 'Kern',
    tr: 'Öz',
  });
  const badgeResult = translateTriOrMulti(language, {
    en: 'Result',
    ar: 'النتيجة',
    fr: 'Résultat',
    es: 'Resultado',
    de: 'Ergebnis',
    tr: 'Sonuç',
  });

  const isLangTrack = cat === 'languages-communication' || subSkill.id.startsWith('sub-lang-');
  const isEcomTrack = cat === 'ecommerce';
  const isCodeTrack =
    cat === 'programming-software' || cat === 'artificial-intelligence' || cat === 'cybersecurity';
  const isQuantTrack =
    cat === 'finance-business' || cat === 'data-analytics' || cat === 'digital-marketing';

  const domainVisualPrompt = (idx: number, stepTitle: string): string => {
    if (isLangTrack) {
      const langPrompts = [
        `Friendly illustrated alphabet flashcards with a playful orange fox, red apple, and open storybook next to big clear letter forms explaining "${stepTitle}" in "${lesson.title}".`,
        `Warm illustrated vocabulary board featuring real-world objects — a cute white rabbit, steaming coffee cup, wristwatch, and train ticket — paired cleanly with "${stepTitle}".`,
        `Vibrant dialogue scene between two friendly travelers greeting each other at a sunny café table with clean speech callouts illustrating "${stepTitle}".`,
        `Clear pronunciation and syllable wave visual showing mouth rhythm cues, phonetic blocks, and an illustrated bird singing notes for "${stepTitle}".`,
        `Side-by-side comparison poster contrasting common phrase mistakes vs natural daily phrasing for "${stepTitle}" in ${localizedSub.name}.`,
        `Everyday street sign, menu card, and train timetable scene teaching real-life reading comprehension for "${stepTitle}".`,
        `Structured summary cards connecting sound, meaning, and usage for "${lesson.title}" before guided speaking & writing practice.`,
        `Interactive mini-challenge card recapping target words and grammar patterns for "${lesson.title}".`,
      ];
      return langPrompts[idx % langPrompts.length];
    }
    if (isEcomTrack) {
      const ecomPrompts = [
        `Clean online storefront hero card on dark obsidian backdrop showing a crisp illustrated product bottle, 4.9 star trust badge, price anchor, and Add-to-Cart funnel for "${stepTitle}".`,
        `Online shopping cart and package fulfillment diagram illustrating shipping thresholds, bundle savings, and net profit breakdown for "${stepTitle}".`,
        `E-commerce conversion funnel chart from storefront visit -> add-to-cart -> checkout completion with clear growth callouts for "${stepTitle}".`,
        `Concrete retail unit-economics board displaying "${lesson.practicalExample.slice(0, 140)}" with clear margin and order value callouts.`,
        `Side-by-side storefront comparison contrasting cluttered untrusted checkout vs streamlined verified checkout for "${stepTitle}".`,
        `Supplier sourcing, landed-cost, and reorder-point flow chart guiding "${lesson.exercise.title}".`,
        `Repeat buyer retention loop connecting post-purchase delivery care, cart recovery, and curated bundles for "${lesson.title}".`,
        `Profitability & contribution margin summary chart for "${lesson.title}".`,
      ];
      return ecomPrompts[idx % ecomPrompts.length];
    }
    if (isCodeTrack) {
      const codePrompts = [
        `Crisp dark-mode IDE code editor panel alongside conceptual architecture blocks introducing "${stepTitle}" in "${lesson.title}".`,
        `Syntax-highlighted code block inside a sleek developer terminal showing clean variable types, functions, and input-to-output data trace for "${stepTitle}".`,
        `Step-by-step execution pipeline diagram with glowing cyan arrows tracing how state transforms across steps in "${stepTitle}".`,
        `Practical real-world code snippet walkthrough for "${lesson.practicalExample.slice(0, 140)}" showing clean output values.`,
        `Side-by-side code comparison showing buggy pattern on left (amber warning) vs clean production-grade pattern on right (neon lime) for "${stepTitle}".`,
        `Modular component breakdown diagram linking inputs, core logic handlers, and verified results for "${lesson.exercise.title}".`,
        `Developer mastery checklist and execution summary preparing the learner to write real code for "${lesson.title}".`,
        `Debugging and edge-case verification flow for "${lesson.title}".`,
      ];
      return codePrompts[idx % codePrompts.length];
    }
    if (isQuantTrack) {
      const quantPrompts = [
        `Executive presentation slide with sleek financial/analytics bar chart and rising neon-lime trend line explaining "${stepTitle}" in "${lesson.title}".`,
        `Clean segmented donut chart and KPI metric tiles highlighting proportional breakdown of drivers for "${stepTitle}".`,
        `Step-by-step conversion and performance funnel flow showing baseline, optimization lever, and verified growth outcome for "${stepTitle}".`,
        `Real-world business metrics dashboard illustrating "${lesson.practicalExample.slice(0, 140)}" with crisp numeric callouts.`,
        `Two-column benchmark comparison chart contrasting underperforming vs top-decile KPI execution in "${stepTitle}".`,
        `Decision tree guiding how analysts allocate budget or debug anomalies during "${stepTitle}".`,
        `Executive takeaway slide summarizing core formulas, metrics, and action levers for "${lesson.exercise.title}".`,
        `Forecasting and sensitivity summary chart for "${lesson.title}".`,
      ];
      return quantPrompts[idx % quantPrompts.length];
    }
    const generalPrompts = [
      `Museum-grade educational presentation slide introducing "${stepTitle}" inside "${lesson.title}" with concrete everyday icons and clean visual hierarchy.`,
      `Connected 3-part mental model diagram showing how ${tag0}, ${tag1}, and ${tag2} interact in "${stepTitle}".`,
      `Clear directional workflow illustration tracing inputs through active transformation steps into measurable outputs for "${stepTitle}".`,
      `Concrete real-world scenario illustration bringing "${lesson.practicalExample.slice(0, 140)}" to life with clear visual callouts.`,
      `High-contrast comparison cards contrasting common beginner pitfalls vs expert execution in "${stepTitle}".`,
      `Guided execution blueprint breaking "${lesson.exercise.title}" into actionable visual milestones.`,
      `Clean mastery summary slide highlighting the key principles of "${lesson.title}" before starting practice.`,
      `Real-world transfer checklist showing how to apply "${lesson.title}" immediately.`,
    ];
    return generalPrompts[idx % generalPrompts.length];
  };

  const visualKinds: VideoLessonScene['visualKind'][] =
    isQuantTrack || isEcomTrack
      ? ['nano_image', 'pie', 'chart', 'example', 'comparison', 'diagram', 'nano_image', 'chart']
      : isCodeTrack
        ? ['nano_image', 'example', 'diagram', 'example', 'comparison', 'diagram', 'nano_image', 'example']
        : ['nano_image', 'diagram', 'nano_image', 'example', 'comparison', 'diagram', 'nano_image', 'example'];

  const accents: Array<'purple' | 'cyan' | 'lime' | 'amber'> = [
    'purple',
    'cyan',
    'amber',
    'lime',
    'purple',
    'cyan',
    'lime',
    'amber',
  ];

  const deliverables = lesson.exercise.deliverableSteps;
  const objectives = lesson.objectives;

  const examplePrefix = translateTriOrMulti(language, {
    en: 'Example:',
    ar: 'مثال عملي:',
    fr: 'Exemple :',
    es: 'Ejemplo:',
    de: 'Beispiel:',
    tr: 'Örnek:',
  });
  const formattedExample = `${examplePrefix} ${lesson.practicalExample}`;

  return outline.map((stepTitle, idx): VideoLessonScene => {
    const obj = objectives[idx % Math.max(1, objectives.length)] ?? lesson.conceptSummary;
    const deliv =
      deliverables[idx % Math.max(1, deliverables.length)] ?? lesson.exercise.prompt;

    const narrations: string[] = [
      translateTriOrMulti(language, {
        en: `Welcome to ${lesson.title}, where we start steadily with ${stepTitle}. ${lesson.conceptSummary} Think of ${tag0} as the core anchor behind everything in this module, because once you see how the underlying logic fits together, memorizing details stops feeling difficult. Let us look closely at a concrete example right away: ${lesson.practicalExample}. Keep this mental picture in mind as we break the idea down piece by piece without skipping any foundational step. Next, pay attention to how ${obj} turns this principle into something you can apply with confidence.`,
        ar: `مرحباً بك في درس "${lesson.title}"، وفي هذه الجلسة الافتتاحية نأخذ وقتنا الكافي لفهم محور "${stepTitle}" بعمق ووضوح. ${lesson.conceptSummary} تذكّر دائماً أن فهم مفهوم ${tag0} من جذوره هو الأساس الذي يسهّل عليك بقية الدروس لأنك تفهم المنطق بدلاً من الحفظ العشوائي. لاحظ هذا المثال العملي المباشر أمامك: ${lesson.practicalExample}. عندما تراقب كيف يعمل هذا المثال خطوة بخطوة، تتضح لك الصورة الكاملة لما ستتدرّب عليه لاحقاً. ومن المهم منذ البداية الانتباه إلى أن ${obj} يربط القاعدة النظرية بالاستخدام الحقيقي.`,
        fr: `Bienvenue dans « ${lesson.title} », où nous prenons le temps d’explorer calmement ${stepTitle}. ${lesson.conceptSummary} Considérez ${tag0} comme le point d’ancrage qui rend toute la suite logique plutôt que purement mémorisée. Observons immédiatement un exemple concret : ${lesson.practicalExample}. En analysant son fonctionnement pas à pas, vous voyez exactement comment chaque élément interagit. Gardez aussi à l’esprit que ${obj} relie cette notion à la pratique réelle.`,
        es: `Bienvenido a "${lesson.title}", donde comenzamos paso a paso con ${stepTitle}. ${lesson.conceptSummary} Piensa en ${tag0} como la base lógica que da sentido a todo el tema sin tener que memorizar a ciegas. Analicemos de inmediato este ejemplo concreto: ${lesson.practicalExample}. Al ver cómo encaja cada parte en secuencia, construirás una comprensión sólida desde el primer minuto. Ten presente además cómo ${obj} conecta la teoría con la práctica real.`,
        de: `Willkommen zu „${lesson.title}“, wo wir uns gründlich und ohne Hektik mit ${stepTitle} befassen. ${lesson.conceptSummary} Betrachte ${tag0} als den logischen Anker dieses Themas, damit du Zusammenhänge wirklich verstehst statt nur auswendig zu lernen. Schau dir dazu direkt dieses konkrete Beispiel an: ${lesson.practicalExample}. Wenn du jeden einzelnen Bestandteil sauber nachvollziehst, entsteht sofort ein klares Gesamtbild. Achte dabei auch darauf, wie ${obj} den Brückenschlag zur Praxis herstellt.`,
        tr: `"${lesson.title}" dersine hoş geldin; bu açılış oturumunda ${stepTitle} konusunu acele etmeden, adım adım ele alıyoruz. ${lesson.conceptSummary} ${tag0} kavramını tüm modülün temel dayanağı gibi düşün; mantığını kavradığında ezber yapmana gerek kalmaz. Şimdi doğrudan şu somut örneği inceleyelim: ${lesson.practicalExample}. Her parçanın nasıl işlediğini gördüğünde sonraki adımlar kendiliğinden netleşecektir. Ayrıca ${obj} hedefinin bu bilgiyi nasıl uygulamaya dönüştürdüğüne dikkat et.`,
      }),
      translateTriOrMulti(language, {
        en: `Now let us unpack ${stepTitle} and inspect every building block in detail. Specifically, focus on this core principle: ${obj}. When learners struggle with ${lesson.title}, it is usually because ${tag0} and ${tag1} get blended together instead of treated as two distinct layers. By separating them mentally, look at how clearly ${lesson.practicalExample} starts to make sense. Notice what role each piece plays before you try combining them under pressure. This clear structural habit prevents confusion when scenarios become more complex.`,
        ar: `دعنا الآن نفكّك عناصر "${stepTitle}" ونتعرّف على كل مكوّن من مكوناتها بدقة. ركّز أولاً على هذا الأساس الجوهري: ${obj}. كثيراً ما يواجه المتعلمون صعوبة في درس "${lesson.title}" عندما يخلطون بين دور ${tag0} ودور ${tag1} بدلاً من فصل وظيفة كل منهما بوضوح. أما عندما تفصل بينهما وتنظر إلى هذا المثال: ${lesson.practicalExample}، فستدرك فوراً لماذا جاءت كل خطوة في مكانها الصحيح. تأمّل دور كل عنصر على حدة قبل أن تجمع بينها في التمرين العملي. هذه العادة الذهنية المنظّمة تحميك من الأخطاء عندما تزداد التحديات تعقيداً.`,
        fr: `Décomposons maintenant ${stepTitle} pour examiner chaque brique fondamentale en détail. Concentrez-vous sur ce principe clé : ${obj}. Les difficultés dans « ${lesson.title} » viennent souvent d’une confusion entre le rôle de ${tag0} et celui de ${tag1}. Dès que vous les séparez clairement, cet exemple prend tout son sens : ${lesson.practicalExample}. Prenez un instant pour identifier la fonction précise de chaque composant avant de les combiner. Cette rigueur structurelle vous évitera bien des erreurs par la suite.`,
        es: `Desglosemos ahora ${stepTitle} y observemos cada pieza fundamental con detalle. Enfócate en este punto clave: ${obj}. Muchos problemas al estudiar "${lesson.title}" aparecen cuando se mezcla el papel de ${tag0} con el de ${tag1} sin distinguir sus límites. Cuando los separas con claridad y miras este ejemplo: ${lesson.practicalExample}, entiendes al instante por qué funciona así. Identifica qué aporta cada parte antes de combinarlas en un ejercicio completo. Este hábito ordenado evita confusiones en problemas más avanzados.`,
        de: `Zerlegen wir nun ${stepTitle} sauber in seine einzelnen Bausteine. Richte deinen Blick besonders auf diesen Kernpunkt: ${obj}. Schwierigkeiten entstehen in „${lesson.title}“ meist dann, wenn die Aufgaben von ${tag0} und ${tag1} miteinander vermischt werden. Sobald du beide Ebenen bewusst trennst, erschließt sich auch das Beispiel sofort: ${lesson.practicalExample}. Prüfe genau, welche Funktion jeder Baustein erfüllt, bevor du alles zusammenfügst. Diese strukturierte Sichtweise gibt dir Sicherheit bei komplexeren Aufgaben.`,
        tr: `Şimdi ${stepTitle} başlığını tüm yapı taşlarıyla ayrıntılı biçimde inceleyelim. Özellikle şu temel noktaya odaklan: ${obj}. Öğrenciler genellikle ${tag0} ile ${tag1} rollerini birbirine karıştırdıkları için zorlanır; oysa her birinin görevini net ayırmak gerekir. Bu ayrımı yaptığında şu örnek hemen anlam kazanır: ${lesson.practicalExample}. Parçaları birleştirmeden önce her birinin ne iş yaptığını tek tek gör. Bu düzenli yaklaşım, ileri seviye problemlerde hata yapmanı önler.`,
      }),
      translateTriOrMulti(language, {
        en: `Next inside ${stepTitle}, let us trace the exact step-by-step sequence from start to finish. Start by identifying your initial input clearly, because skipping this check causes downstream errors in ${tag1}. Then apply the core transformation behind ${obj} steadily while watching how the intermediate state updates. You can see that exact flow reflected in ${lesson.practicalExample}, where every stage prepares the next one cleanly. Before advancing to the final output, pause to verify that nothing was assumed or skipped. Practicing this sequential discipline builds real, repeatable mastery.`,
        ar: `في هذه المرحلة من "${stepTitle}"، دعنا نتتبّع تسلسل العمل خطوة بخطوة من البداية حتى النتيجة النهائية. ابدأ دائماً بتحديد المعطى الأساسي أو نقطة الانطلاق بوضوح، لأن تجاهل هذه الخطوة يسبّب ارتباكاً في تطبيق ${tag1} لاحقاً. بعد ذلك طبّق الآلية المرتبطة بـ ${obj} بهدوء وراقب كيف تتغيّر الحالة من مرحلة إلى أخرى. هذا التسلسل المنطقي هو ما نراه بوضوح في المثال: ${lesson.practicalExample}، حيث يمهّد كل جزء لما بعده دون قفز. وقبل اعتماد النتيجة النهائية، توقف لحظة للتحقق من سلامة كل خطوة وسيطة. الالتزام بهذا الترتيب يحوّل المعرفة النظرية إلى مهارة ثابتة يمكن تكرارها بثقة.`,
        fr: `Dans cette étape sur ${stepTitle}, suivons maintenant l’enchaînement exact du début à la fin. Commencez toujours par identifier clairement les données de départ, car négliger ce contrôle fausse l’usage de ${tag1}. Appliquez ensuite la logique de ${obj} étape par étape en observant chaque état intermédiaire. On retrouve exactement ce cheminement dans l’exemple : ${lesson.practicalExample}, où chaque phase prépare la suivante. Avant de valider le résultat final, vérifiez qu’aucune transition n’a été sautée. Cette discipline séquentielle transforme la théorie en maîtrise fiable.`,
        es: `En esta etapa de ${stepTitle}, sigamos ahora el flujo exacto paso a paso de principio a fin. Empieza identificando con claridad el punto de partida, porque omitir esa comprobación genera errores al aplicar ${tag1}. Después ejecuta la transformación central de ${obj} observando cómo evoluciona cada paso intermedio. Ese mismo recorrido se refleja en nuestro ejemplo: ${lesson.practicalExample}, donde cada fase prepara la siguiente con orden. Antes de dar por terminado el resultado, verifica que ningún detalle haya quedado suelto. Esta disciplina secuencial consolida un dominio duradero.`,
        de: `Verfolgen wir nun in ${stepTitle} den genauen Ablauf Schritt für Schritt von Anfang bis Ende. Bestimme zuerst sauber die Ausgangsbasis, denn ein flüchtiger Start führt später bei ${tag1} oft zu Folgefehlern. Wende dann die Logik von ${obj} ruhig und gezielt an und beobachte jeden Zwischenschritt. Genau diesen Ablauf zeigt das Beispiel: ${lesson.practicalExample}, in dem ein Schritt logisch auf den nächsten aufbaut. Prüfe am Ende bewusst jedes Zwischenergebnis, bevor du abschließt. Diese schrittweise Disziplin sorgt für verlässliche Sicherheit.`,
        tr: `Şimdi ${stepTitle} içinde baştan sona adım adım işleyiş sırasını izleyelim. İlk olarak başlangıç verisini netleştir; bu kontrolü atlamak ileride ${tag1} aşamasında hataya yol açar. Ardından ${obj} mantığını sakin ve düzenli biçimde uygulayarak ara çıktıyı gözlemle. Bu akışı şu örnekte net şekilde görebilirsin: ${lesson.practicalExample}; burada her aşama bir sonrakini hazırlar. Sonuca geçmeden önce hiçbir ara adımı varsayımla atlamadığından emin ol. Bu sıralı çalışma disiplini gerçek ustalık kazandırır.`,
      }),
      translateTriOrMulti(language, {
        en: `Here is a full walkthrough of a practical example for ${stepTitle}: ${lesson.practicalExample}. Instead of glancing at it quickly, notice why each detail is structured the way it is. First, see how ${tag0} establishes the context so there is zero ambiguity for the learner or user. Second, look at how ${obj} guides the core decision inside the example without adding unnecessary complexity. Finally, connect that outcome directly to your own upcoming milestone: ${deliv}. Studying worked examples this carefully makes independent problem-solving feel natural.`,
        ar: `الآن نقف بتأنٍّ مع هذا المثال التطبيقي الكامل لمحور "${stepTitle}": ${lesson.practicalExample}. لا تمرّ على المثال مرور الكرام، بل تأمّل سبب صياغة كل تفصيل فيه بهذه الطريقة بالذات. أولاً، لاحظ كيف يحدّد عنصر ${tag0} السياق الصحيح منذ اللحظة الأولى حتى لا يقع أي التباس في المعنى أو التنفيذ. ثانياً، انتبه إلى كيف يوجّه المبدأ الأساسي "${obj}" القرار الصحيح داخل المثال دون تعقيد غير ضروري. وأخيراً، اربط هذه النتيجة مباشرة بمهمتك القادمة: ${deliv}. التدرّب على قراءة الأمثلة بهذه الطريقة العميقة يجعل حل التمارين بمفردك أمراً طبيعياً وسلساً.`,
        fr: `Examinons maintenant en détail un exemple concret complet pour ${stepTitle} : ${lesson.practicalExample}. Au lieu de le lire rapidement, observez pourquoi chaque détail a été choisi avec soin. D’abord, ${tag0} pose un contexte limpide afin d’éviter toute ambiguïté. Ensuite, le principe « ${obj} » oriente la décision centrale de façon directe et épurée. Enfin, reliez ce résultat à votre prochain jalon pratique : ${deliv}. Prendre le temps de décortiquer ainsi un exemple vous prépare à résoudre des cas réels seul.`,
        es: `Veamos ahora un análisis completo de un ejemplo práctico para ${stepTitle}: ${lesson.practicalExample}. En lugar de mirarlo por encima, observa por qué cada detalle está construido justo así. Primero, nota cómo ${tag0} fija el contexto para evitar ambigüedades desde el inicio. Segundo, observa cómo el principio "${obj}" guía la decisión principal con claridad y sin rodeos. Por último, conecta ese resultado con tu próximo reto práctico: ${deliv}. Estudiar ejemplos resueltos con esta calma hace que resolver problemas por tu cuenta resulte natural.`,
        de: `Gehen wir nun ein vollständiges Praxisbeispiel zu ${stepTitle} im Detail durch: ${lesson.practicalExample}. Überfliege es nicht nur kurz, sondern schau genau hin, warum jedes Detail so aufgebaut ist. Erstens schafft ${tag0} einen eindeutigen Kontext ohne Missverständnisse. Zweitens lenkt das Prinzip „${obj}“ die zentrale Entscheidung direkt und verständlich. Verbinde dieses Ergebnis nun unmittelbar mit deinem nächsten Praxisschritt: ${deliv}. Wer Beispiele so gründlich durchdringt, löst eigene Aufgaben später deutlich souveräner.`,
        tr: `Şimdi ${stepTitle} için tam bir pratik örneği adım adım inceleyelim: ${lesson.practicalExample}. Örneğe yalnızca göz atıp geçmek yerine her ayrıntının neden bu şekilde kurulduğuna dikkat et. İlk olarak ${tag0}, belirsizliği ortadan kaldıran net bir bağlam oluşturur. İkinci olarak "${obj}" ilkesi gereksiz karmaşıklık eklemeden temel kararı yönlendirir. Son olarak bu sonucu kendi uygulama hedefinle birleştir: ${deliv}. Çözümlü örnekleri bu kadar dikkatli incelemek kendi başına problem çözmeyi çok kolaylaştırır.`,
      }),
      translateTriOrMulti(language, {
        en: `In ${stepTitle}, one of the best ways to sharpen mastery is comparing clean execution against common beginner mistakes. Many learners rush past ${tag1}, assume ${obj} works automatically, or forget to check edge cases in real contexts. When that happens, small inaccuracies accumulate even if the starting idea sounded right. Look back at ${lesson.practicalExample} and notice how disciplined structure eliminates those fragile spots cleanly. Whenever you review your own work, pause to ask whether ${tag0} and ${tag2} both stay clear, accurate, and verifiable.`,
        ar: `في جلسة "${stepTitle}"، من أقوى طرق ترسيخ الفهم مقارنة التنفيذ المتقن بالأخطاء المتكررة التي يقع فيها المبتدئون. كثيرون يتعجّلون عند التعامل مع ${tag1}، أو يفترضون أن تطبيق ${obj} سيتم تلقائياً دون مراجعة الحالات الدقيقة في الواقع. وعندما يحدث ذلك تتراكم أخطاء صغيرة تقلّل من جودة النتيجة رغم أن الفكرة الأولى كانت صحيحة. عُد بنظرك إلى المثال: ${lesson.practicalExample}، ولاحظ كيف يقضي الانضباط في الترتيب على تلك الثغرات من البداية. لذلك قبل إنهاء أي تمرين، اسأل نفسك دائماً: هل بقي دور ${tag0} و${tag2} واضحاً ودقيقاً وقابلاً للتحقق؟`,
        fr: `Dans ${stepTitle}, l’un des moyens les plus sûrs de progresser consiste à comparer la bonne pratique aux erreurs classiques des débutants. On a souvent tendance à aller trop vite sur ${tag1} et à négliger le contrôle de ${obj} dans des cas concrets. De petites imprécisions s’accumulent alors même si l’intention de départ était juste. Relisez l’exemple ${lesson.practicalExample} pour voir comment une structure claire évite ces pièges. Avant de valider votre propre travail, vérifiez toujours que ${tag0} et ${tag2} restent précis et cohérents.`,
        es: `En ${stepTitle}, una de las formas más efectivas de dominar el tema es comparar la ejecución limpia con los errores frecuentes. Muchos principiantes pasan rápido por ${tag1} y dan por sentado que ${obj} funcionará sin revisar los detalles del contexto. Así se acumulan fallos pequeños aunque la idea inicial fuera buena. Vuelve a mirar el ejemplo ${lesson.practicalExample} y comprueba cómo el orden evita esos puntos débiles. Cada vez que revises tu trabajo, asegúrate de que ${tag0} y ${tag2} sean claros, exactos y comprobables.`,
        de: `In ${stepTitle} lernst du besonders nachhaltig, wenn du saubere Umsetzung direkt mit typischen Anfängerfehlern vergleichst. Häufig wird ${tag1} überhastet behandelt, während man annimmt, ${obj} funktioniere ohne genaue Prüfung im Kontext. Dadurch schleichen sich kleine Ungenauigkeiten ein, obwohl der Grundgedanke eigentlich stimmte. Im Beispiel ${lesson.practicalExample} erkennst du, wie eine klare Struktur genau diese Fehlerquellen verhindert. Prüfe bei deiner eigenen Arbeit immer kurz, ob ${tag0} und ${tag2} wirklich eindeutig und stimmig bleiben.`,
        tr: `${stepTitle} bölümünde ustalığı artırmanın en etkili yollarından biri doğru uygulamayı yaygın hatalarla karşılaştırmaktır. Çoğu öğrenci ${tag1} adımını acele geçer ve gerçek bağlamda ${obj} ayrıntılarını kontrol etmeyi unutur. Başlangıç fikri doğru olsa bile küçük hatalar birikerek sonucu zayıflatır. Tekrar ${lesson.practicalExample} örneğine baktığında, düzenli yapının bu zayıf noktaları nasıl ortadan kaldırdığını göreceksin. Kendi çalışmanı gözden geçirirken ${tag0} ile ${tag2} kavramlarının açık ve doğrulanabilir kalıp kalmadığını mutlaka kontrol et.`,
      }),
      translateTriOrMulti(language, {
        en: `Now let us bridge straight into guided practice for ${stepTitle}. Your active milestone here is: ${deliv}. Break that goal into small, verifiable actions instead of trying to produce the whole result in one leap. First outline how ${tag0} shapes your approach, then test one step at a time using ${lesson.practicalExample} as a reference check. When you hit any uncertainty, trace which part of ${obj} is responsible rather than guessing blindly. Steady, thoughtful execution will build lasting fluency across ${tag2}.`,
        ar: `والآن دعنا ننتقل معاً من الشرح إلى التطبيق العملي الموجّه في "${stepTitle}". مهمتك الأساسية في هذه المرحلة هي: ${deliv}. بدلاً من محاولة إنجاز كل شيء دفعة واحدة، قسّم هذا الهدف إلى خطوات صغيرة واضحة يمكنك التحقق من صحة كل واحدة منها. ابدأ بتحديد كيف يوجّه ${tag0} خطتك، ثم جرّب تنفيذ جزء واحد في كل مرة بالاستعانة بالمثال المرجعي: ${lesson.practicalExample}. وإذا واجهت أي تردّد أثناء التطبيق، ارجع إلى القاعدة المرتبطة بـ ${obj} لتعرف السبب بدلاً من التخمين العشوائي. هذا التدرّج الهادئ يبني لديك ثقة حقيقية ومهارة راسخة في ${tag2}.`,
        fr: `Passons maintenant à la pratique guidée pour ${stepTitle}. Votre objectif concret ici est : ${deliv}. Découpez ce travail en petites étapes vérifiables plutôt que de tout rédiger d’un seul bloc. Déterminez d’abord comment ${tag0} structure votre approche, puis testez progressivement en prenant appui sur ${lesson.practicalExample}. En cas de doute, identifiez la règle liée à ${obj} au lieu de deviner au hasard. Cette méthode progressive ancre durablement votre maîtrise de ${tag2}.`,
        es: `Pasemos ahora directamente a la práctica guiada de ${stepTitle}. Tu hito principal en este punto es: ${deliv}. Divide esa meta en pasos pequeños y comprobables en lugar de intentar resolver todo de golpe. Define primero cómo orienta ${tag0} tu estrategia y avanza por partes usando ${lesson.practicalExample} como referencia. Si aparece alguna duda, revisa qué parte de ${obj} aplica en ese paso en vez de adivinar. Avanzar con método consolida una soltura real en ${tag2}.`,
        de: `Schlagen wir jetzt in ${stepTitle} die Brücke zur geführten Praxis. Dein konkreter Meilenstein lautet hier: ${deliv}. Zerlege dieses Ziel in kleine, überprüfbare Arbeitsschritte statt alles auf einmal lösen zu wollen. Lege zuerst fest, wie ${tag0} deinen Ansatz prägt, und teste dann Schritt für Schritt mithilfe von ${lesson.practicalExample}. Falls Unsicherheit entsteht, prüfe gezielt den passenden Aspekt von ${obj}, statt zu raten. Dieses ruhige Vorgehen schafft echte Sicherheit in ${tag2}.`,
        tr: `Şimdi ${stepTitle} için doğrudan rehberli uygulamaya geçelim. Buradaki temel hedefin şu: ${deliv}. Her şeyi tek seferde tamamlamaya çalışmak yerine hedefi küçük ve doğrulanabilir adımlara böl. Önce ${tag0} kavramının yaklaşımını nasıl şekillendirdiğini belirle, ardından ${lesson.practicalExample} örneğini referans alarak tek tek ilerle. Kararsız kaldığın noktada tahmin yürütmek yerine ${obj} ilkesinin hangi bölümünün devrede olduğunu kontrol et. Bu sistemli ilerleyiş ${tag2} alanında kalıcı akıcılık kazandırır.`,
      }),
      translateTriOrMulti(language, {
        en: `As we deepen ${lesson.title} inside ${stepTitle}, step back and connect all three pillars together: ${tag0}, ${tag1}, and ${tag2}. Understanding each concept in isolation is helpful, yet real fluency comes from seeing how they cooperate inside live situations. Notice how ${obj} ties back to ${lesson.conceptSummary} in a unified system. Look again at ${lesson.practicalExample} with fresh eyes and observe all three pillars working simultaneously. You are building strong readiness for the guided exercise: ${lesson.exercise.title}.`,
        ar: `مع تعمّقنا في درس "${lesson.title}" ضمن جلسة "${stepTitle}"، توقف قليلاً لتربط الأركان الثلاثة معاً في صورة واحدة: ${tag0} و${tag1} و${tag2}. فهم كل فكرة بمفردها خطوة جيدة، لكن الإتقان الحقيقي يظهر عندما تدرك كيف تتعاون هذه العناصر معاً في المواقف العملية. لاحظ كيف يرتبط هدف "${obj}" مباشرة بجوهر الدرس: ${lesson.conceptSummary}. انظر الآن مرة أخرى إلى المثال: ${lesson.practicalExample}، وستلاحظ أن الأركان الثلاثة تعمل فيه بتناغم كامل. بهذه الرؤية الشاملة تصبح جاهزاً تماماً لخوض التمرين التفاعلي: ${lesson.exercise.title}.`,
        fr: `En approfondissant « ${lesson.title} » dans ${stepTitle}, prenez un instant pour relier nos trois piliers : ${tag0}, ${tag1} et ${tag2}. Comprendre chaque notion isolément est utile, mais la vraie fluidité naît quand on voit comment elles coopèrent en situation réelle. Remarquez comment ${obj} rejoint directement ${lesson.conceptSummary} dans un ensemble cohérent. Relisez ${lesson.practicalExample} avec ce regard d’ensemble : les trois piliers y travaillent en harmonie. Vous êtes maintenant prêt pour l’exercice guidé : ${lesson.exercise.title}.`,
        es: `Al profundizar en "${lesson.title}" dentro de ${stepTitle}, conecta los tres pilares en una sola visión: ${tag0}, ${tag1} y ${tag2}. Entender cada concepto por separado ayuda, pero el dominio real llega cuando ves cómo trabajan juntos en escenarios reales. Observa cómo ${obj} se une con ${lesson.conceptSummary} formando un sistema coherente. Vuelve a revisar ${lesson.practicalExample} con esa mirada integral para ver los tres pilares en acción. Así quedas listo para abordar el ejercicio guiado: ${lesson.exercise.title}.`,
        de: `Wenn wir „${lesson.title}“ in ${stepTitle} weiter vertiefen, verbinde nun die drei Säulen miteinander: ${tag0}, ${tag1} und ${tag2}. Jedes Konzept einzeln zu kennen ist gut, doch echte Souveränität entsteht erst im Zusammenspiel. Beachte, wie ${obj} direkt an ${lesson.conceptSummary} anknüpft und ein geschlossenes Ganzes bildet. Betrachte ${lesson.practicalExample} noch einmal mit diesem Überblick, wie alle drei Elemente zusammenwirken. Damit bist du bestens vorbereitet auf die Übung: ${lesson.exercise.title}.`,
        tr: `"${lesson.title}" dersini ${stepTitle} içinde derinleştirirken üç temel direği bir arada gör: ${tag0}, ${tag1} ve ${tag2}. Her kavramı tek başına bilmek yararlıdır ancak gerçek ustalık, bunların gerçek senaryolarda nasıl birlikte çalıştığını görmekle gelir. ${obj} ilkesinin ${lesson.conceptSummary} ile nasıl bütünleştiğine dikkat et. Şimdi ${lesson.practicalExample} örneğine bu bütünsel gözle tekrar bak. Böylece rehberli alıştırmaya tamamen hazırsın: ${lesson.exercise.title}.`,
      }),
      translateTriOrMulti(language, {
        en: `Let us run a focused readiness check during ${stepTitle} before you tackle the exercise independently. Ask yourself whether you can explain ${obj} in your own words without peeking at the notes. Next, walk mentally through the prompt for ${lesson.exercise.title}: ${lesson.exercise.prompt}. Identify which part uses ${tag0}, where ${tag1} prevents errors, and how ${lesson.practicalExample} gives you a structural template. Once those answers feel clear, you are genuinely ready to practice.`,
        ar: `دعنا نجري الآن فحص جاهزية مركّزاً ضمن "${stepTitle}" قبل أن تبدأ التطبيق المستقل. اسأل نفسك أولاً: هل أستطيع شرح فكرة "${obj}" بأسلوبي الخاص دون قراءة النص أمامي؟ ثم تأمّل معي مطلوب التمرين في "${lesson.exercise.title}": ${lesson.exercise.prompt}. حدّد في ذهنك أي جزء يعتمد على ${tag0}، وأين يساعدك ${tag1} على تجنّب الخطأ، وكيف يلهمك المثال (${lesson.practicalExample}) بنية الحل الصحيح. متى اتضحت لك هذه الإجابات، فاعلم أنك مستعد فعلاً للانتقال إلى التطبيق بثقة.`,
        fr: `Faisons maintenant un bilan de préparation ciblé dans ${stepTitle} avant votre pratique autonome. Demandez-vous d’abord si vous savez expliquer ${obj} avec vos propres mots sans relire les notes. Ensuite, parcourez mentalement la consigne de « ${lesson.exercise.title} » : ${lesson.exercise.prompt}. Repérez où intervient ${tag0}, comment ${tag1} sécurise le résultat et de quelle manière ${lesson.practicalExample} sert de modèle. Dès que cela devient limpide, vous êtes prêt à passer à l’action.`,
        es: `Hagamos una revisión de preparación en ${stepTitle} antes de pasar a la práctica autónoma. Pregúntate primero si puedes explicar ${obj} con tus propias palabras sin mirar las notas. Luego repasa mentalmente el reto de "${lesson.exercise.title}": ${lesson.exercise.prompt}. Identifica dónde entra ${tag0}, cómo evita fallos ${tag1} y de qué forma te sirve ${lesson.practicalExample} como guía estructural. Cuando tengas claras esas respuestas, estarás listo para practicar con confianza.`,
        de: `Machen wir in ${stepTitle} noch einen gezielten Bereitschafts-Check vor der eigenständigen Übung. Frage dich zuerst, ob du ${obj} in eigenen Worten erklären kannst, ohne abzulesen. Geh danach gedanklich die Aufgabe zu „${lesson.exercise.title}“ durch: ${lesson.exercise.prompt}. Erkenne, wo ${tag0} greift, wie ${tag1} Fehler verhindert und inwiefern dir ${lesson.practicalExample} als Vorlage dient. Sobald diese Punkte klar sind, kannst du sicher in die Praxis starten.`,
        tr: `Bağımsız uygulamaya geçmeden önce ${stepTitle} oturumunda odaklanmış bir hazırlık kontrolü yapalım. Önce notlara bakmadan ${obj} ilkesini kendi cümlelerinle anlatıp anlatamadığını test et. Ardından "${lesson.exercise.title}" görevini zihninde canlandır: ${lesson.exercise.prompt}. Hangi adımda ${tag0} gerektiğini, ${tag1} ilkesinin hatayı nasıl önlediğini ve ${lesson.practicalExample} örneğinin nasıl yol gösterdiğini belirle. Bunlar netleştiğinde pratik aşamasına gerçekten hazırsın.`,
      }),
      translateTriOrMulti(language, {
        en: `Now let us go deeper into real-world pattern recognition inside ${stepTitle}. Outside of structured lessons, problems rarely come with labels telling you to apply ${tag0} or ${tag2}. Instead, you learn to notice clues in the situation itself, just as ${lesson.practicalExample} demonstrates clear context cues. Connecting ${obj} to real diagnostic habits ensures you respond quickly and accurately under real-world conditions. Keep reinforcing the link between cause, mechanism, and outcome across every new scenario.`,
        ar: `الآن نرتقي خطوة أعمق نحو مهارة التعرّف على الأنماط الواقعية ضمن "${stepTitle}". ففي الحياة العملية والمشاريع الحقيقية، لا تأتيك المشكلات وعليها لافتة تخبرك أين تستخدم ${tag0} أو ${tag2}. بل تتعلّم أنت التقاط الإشارات السياقية من الموقف نفسه، تماماً كما يُظهر المثال: ${lesson.practicalExample}. ربط مبدأ "${obj}" بعادات التفكير التشخيصي يضمن لك استجابة دقيقة وسريعة في المواقف الحقيقية دون تردّد. حافظ دائماً على ربط السبب بالآلية وبالنتيجة النهائية في كل حالة جديدة.`,
        fr: `Allons maintenant plus loin avec la reconnaissance de schémas réels dans ${stepTitle}. Hors du cadre guidé d’un cours, aucun indice ne vous indique d’avance où appliquer ${tag0} ou ${tag2}. C’est en repérant les signaux du contexte, comme le montre ${lesson.practicalExample}, que vous choisissez la bonne approche. Relier ${obj} à ce réflexe d’analyse garantit des décisions rapides et fiables en situation réelle. Gardez toujours ce fil conducteur entre cause, mécanisme et résultat.`,
        es: `Profundicemos ahora en el reconocimiento de patrones reales dentro de ${stepTitle}. Fuera de una lección guiada, los retos no traen etiquetas que indiquen cuándo usar ${tag0} o ${tag2}. En cambio, aprendes a leer las pistas del contexto real, tal como refleja ${lesson.practicalExample}. Conectar ${obj} con este hábito de análisis asegura respuestas rápidas y precisas en situaciones auténticas. Mantén siempre visible el vínculo entre causa, mecanismo y resultado.`,
        de: `Gehen wir nun in ${stepTitle} tiefer auf Mustererkennung in realen Situationen ein. Außerhalb eines Kurses steht nirgends angeschrieben, wann du ${tag0} oder ${tag2} anwenden musst. Stattdessen erkennst du die passenden Hinweise direkt am Kontext, genau wie es ${lesson.practicalExample} veranschaulicht. Wenn du ${obj} mit dieser Analyse-Routine verknüpfst, reagierst du auch in der Praxis schnell und treffsicher. Achte dabei stets auf die Kette aus Ursache, Mechanismus und Wirkung.`,
        tr: `Şimdi ${stepTitle} içinde gerçek dünya kalıplarını tanıma becerisini derinleştirelim. Ders dışında gerçek problemlerde sana nerede ${tag0} veya ${tag2} kullanacağını söyleyen etiketler olmaz. Bunun yerine ${lesson.practicalExample} örneğindeki gibi bağlamsal ipuçlarını okumayı öğrenirsin. ${obj} bilgisini bu analiz alışkanlığıyla birleştirdiğinde gerçek koşullarda hızlı ve doğru kararlar verirsin. Her yeni senaryoda neden, mekanizma ve sonuç bağını canlı tut.`,
      }),
      translateTriOrMulti(language, {
        en: `In this consolidating session for ${stepTitle}, focus on edge cases and long-term retention around ${tag1}. Asking yourself "what changes if the inputs or constraints shift?" turns surface knowledge into resilient skill mastery. Compare your answer against ${lesson.conceptSummary} and double-check how ${deliv} holds up under different conditions. Remember that mastery grows through thoughtful cycles of understanding, practicing, evaluating, and refining. Review your key takeaways once more, then jump confidently into your next lesson or project challenge.`,
        ar: `في هذه الجلسة التثبيتية لمحور "${stepTitle}"، نركّز على الحالات الخاصة واستبقاء المهارة على المدى الطويل حول ${tag1}. طرح سؤال "ماذا يتغيّر لو اختلفت المعطيات أو الظروف؟" هو ما يحوّل الفهم السطحي إلى احتراف حقيقي ثابت. اختبر فهمك دائماً بمقارنته مع جوهر الدرس (${lesson.conceptSummary}) وتحقّق من صمود مهمتك (${deliv}) أمام الحالات المتنوعة. تذكّر أن الإتقان يُبنى عبر حلقات متواصلة من الفهم ثم التطبيق ثم التقييم والتحسين. راجع خلاصتك الأساسية الآن وانطلق بثقة كاملة إلى التحدي أو الدرس التالي.`,
        fr: `Pour consolider ${stepTitle}, examinons les cas particuliers et l’ancrage durable autour de ${tag1}. Se demander « que se passe-t-il si les paramètres changent ? » transforme une connaissance fragile en maîtrise solide. Confrontez vos réponses à ${lesson.conceptSummary} et vérifiez la robustesse de votre livrable : ${deliv}. La maîtrise progresse par cycles réguliers de compréhension, pratique, évaluation et amélioration. Gardez ces repères en tête et avancez sereinement vers la suite.`,
        es: `En esta sesión de cierre para ${stepTitle}, enfocémonos en los casos especiales y la retención duradera en torno a ${tag1}. Preguntarte "¿qué cambia si varían los datos o el contexto?" convierte el conocimiento superficial en dominio real. Contrasta tu criterio con ${lesson.conceptSummary} y comprueba cómo responde ${deliv} ante distintos escenarios. Recuerda que la maestría crece al entender, practicar, evaluar y mejorar de forma constante. Repasa tus conclusiones clave y avanza con seguridad al siguiente reto.`,
        de: `In dieser abschließenden Einheit zu ${stepTitle} richten wir den Blick auf Sonderfälle und langfristige Beherrschung von ${tag1}. Die Frage „Was ändert sich bei anderen Rahmenbedingungen?“ macht aus bloßem Wissen belastbare Kompetenz. Gleiche deine Lösung mit ${lesson.conceptSummary} ab und prüfe, wie stabil ${deliv} in verschiedenen Fällen bleibt. Wahre Meisterschaft wächst durch Verstehen, Üben, Bewerten und Verfeinern. Nimm diese Kernpunkte mit und starte sicher in die nächste Aufgabe.`,
        tr: `${stepTitle} için bu pekiştirme oturumunda ${tag1} etrafındaki özel durumlara ve kalıcı öğrenmeye odaklanalım. "Girdiler veya koşullar değişirse ne olur?" sorusunu sormak, yüzeysel bilgiyi sağlam ustalığa dönüştürür. Yaklaşımını ${lesson.conceptSummary} özetiyle karşılaştır ve ${deliv} adımının farklı senaryolarda nasıl işlediğini test et. Ustalığın anlama, uygulama, değerlendirme ve geliştirme döngüsüyle güçlendiğini unutma. Ana çıkarımlarını gözden geçir ve bir sonraki adıma güvenle geç.`,
      }),
    ];

    const sceneKind = visualKinds[idx % visualKinds.length];
    const sceneHighlights = [obj, formattedExample, deliv].filter(Boolean).slice(0, 3);
    const shouldIncludeAnalogyBlocks =
      sceneKind === 'diagram' || idx === 0 || idx === outline.length - 1;

    return {
      id: `${lesson.id}-scene-${idx + 1}`,
      title: `${idx + 1}. ${stepTitle}`,
      narration: narrations[idx % narrations.length],
      visualKind: sceneKind,
      imagePrompt: domainVisualPrompt(idx, stepTitle),
      keyword: [tag0, tag1, tag2, stepTitle][idx % 4] ?? tag0,
      takeaway: idx === 3 ? lesson.practicalExample : obj,
      accentColor: accents[idx % accents.length],
      highlights: sceneHighlights,
      analogyBlocks: shouldIncludeAnalogyBlocks
        ? [
            { badge: badgeInput, label: tag0, sublabel: obj.slice(0, 38), accent: 'cyan' },
            { badge: badgeCore, label: tag1, sublabel: stepTitle.slice(0, 38), accent: 'amber' },
            {
              badge: badgeResult,
              label: tag2,
              sublabel: (idx % 2 === 0 ? lesson.practicalExample : lesson.exercise.title).slice(0, 38),
              accent: 'lime',
            },
          ]
        : undefined,
    };
  });
}

export function deriveLearningMemorySummary(
  profile: LearnerProfile,
  subSkill: SubSkill,
  language?: LearningLanguage
): LearningMemoryState {
  const lang = language ?? profile.preferredLanguage ?? 'en';
  const localizedSub = getLocalizedSubSkill(subSkill, lang);
  const stored = profile.learningMemory;
  const lessons = getAllLessonsForSubSkill(localizedSub.id, lang);
  const completedSet = new Set(profile.completedLessonIds ?? []);
  const quizScores = profile.lessonQuizScores ?? {};

  const inferredUnderstood = lessons
    .filter((l) => completedSet.has(l.id) && (quizScores[l.id] === undefined || quizScores[l.id] >= 80))
    .map((l) => l.title);

  const inferredReview = lessons
    .filter((l) => quizScores[l.id] !== undefined && quizScores[l.id] < 80)
    .map((l) => l.title);

  const nextIncomplete = lessons.find((l) => !completedSet.has(l.id));
  const defaultGoal =
    profile.assessmentResult?.answers.careerGoal === 'freelance'
      ? translateTriOrMulti(lang, {
          en: `Ship verifiable ${localizedSub.name} client deliverables`,
          ar: `إنجاز مشاريع عملية قابلة للتوثيق في ${localizedSub.name}`,
          fr: `Livrer des projets concrets en ${localizedSub.name}`,
          es: `Entregar proyectos verificables en ${localizedSub.name}`,
          de: `Nachweisbare Praxisprojekte in ${localizedSub.name} umsetzen`,
          tr: `${localizedSub.name} alanında doğrulanabilir çıktılar üret`,
        })
      : profile.assessmentResult?.answers.careerGoal === 'startup'
        ? translateTriOrMulti(lang, {
            en: `Apply ${localizedSub.name} in an MVP sprint`,
            ar: `تطبيق ${localizedSub.name} في بناء منتج عملي سريع`,
            fr: `Appliquer ${localizedSub.name} dans un sprint MVP`,
            es: `Aplicar ${localizedSub.name} en un proyecto MVP`,
            de: `${localizedSub.name} in einem MVP-Sprint anwenden`,
            tr: `${localizedSub.name} becerisini bir MVP projesinde uygula`,
          })
        : translateTriOrMulti(lang, {
            en: `Master ${localizedSub.learningPathTitle}`,
            ar: `إتقان مسار ${localizedSub.learningPathTitle}`,
            fr: `Maîtriser ${localizedSub.learningPathTitle}`,
            es: `Dominar ${localizedSub.learningPathTitle}`,
            de: `${localizedSub.learningPathTitle} meistern`,
            tr: `${localizedSub.learningPathTitle} yolunda ustalaş`,
          });

  const understoodTopics = Array.from(
    new Set([...(stored?.understoodTopics ?? []), ...inferredUnderstood])
  ).slice(0, 10);

  const needsReviewTopics = Array.from(
    new Set(
      [...(stored?.needsReviewTopics ?? []), ...inferredReview].filter(
        (t) => !stored?.understoodTopics?.includes(t)
      )
    )
  ).slice(0, 10);

  const learningGoals =
    stored?.learningGoals && stored.learningGoals.length > 0
      ? stored.learningGoals
      : [defaultGoal];

  const recommendedNextStep =
    stored?.recommendedNextStep ??
    (nextIncomplete
      ? translateTriOrMulti(lang, {
          en: `Complete Lesson ${nextIncomplete.order}: ${nextIncomplete.title}`,
          ar: `أكمل الدرس ${nextIncomplete.order}: ${nextIncomplete.title}`,
          fr: `Terminer la leçon ${nextIncomplete.order} : ${nextIncomplete.title}`,
          es: `Completar lección ${nextIncomplete.order}: ${nextIncomplete.title}`,
          de: `Lektion ${nextIncomplete.order} abschließen: ${nextIncomplete.title}`,
          tr: `Ders ${nextIncomplete.order}'i tamamla: ${nextIncomplete.title}`,
        })
      : translateTriOrMulti(lang, {
          en: `Launch a real-world ${localizedSub.name} quest in Portfolio`,
          ar: `ابدأ مهمة تطبيقية في ${localizedSub.name} وأضفها لمعرض أعمالك`,
          fr: `Lancer une quête pratique en ${localizedSub.name}`,
          es: `Inicia una misión práctica de ${localizedSub.name}`,
          de: `Starte eine Praxis-Quest für ${localizedSub.name}`,
          tr: `${localizedSub.name} için uygulamalı bir görev başlat`,
        }));

  return {
    understoodTopics,
    needsReviewTopics,
    learningGoals,
    recommendedNextStep,
    lastCoachSummary: stored?.lastCoachSummary,
    updatedAt: stored?.updatedAt,
  };
}

const LEGACY_MODE_MAP: Record<TutorMode, StudioLearningMode> = {
  'teach-concept': 'teach-me',
  'step-by-step': 'practice-with-me',
  'generate-example': 'explain-this',
  'evaluate-answer': 'test-knowledge',
  'recommend-next': 'coach-me',
};

export const aiTutorService: AiTutorServiceAdapter = {
  endpointBase: '/api/tutor',
  buildContextSnapshot: buildTutorContextSnapshot,

  async checkStatus(): Promise<TutorStatusInfo> {
    const res = await fetch('/api/tutor/status', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return { available: false, model: 'gemini-4-hydrogen' };
    }
    const data = (await res.json()) as Partial<TutorStatusInfo>;
    return {
      available: Boolean(data.available),
      model: typeof data.model === 'string' ? data.model : 'gemini-4-hydrogen',
      ttsModel: typeof data.ttsModel === 'string' ? data.ttsModel : undefined,
      imageProviders:
        data.imageProviders && typeof data.imageProviders === 'object'
          ? {
              gemini: Boolean((data.imageProviders as { gemini?: boolean }).gemini),
              openai: Boolean((data.imageProviders as { openai?: boolean }).openai),
            }
          : undefined,
    };
  },

  async requestStudioGuidance(request: TutorStudioRequest): Promise<TutorStudioResponse> {
    const res = await fetch('/api/tutor/respond', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'SkillQuest',
      },
      body: JSON.stringify(request),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const errorMsg =
        typeof data.error === 'string'
          ? data.error
          : 'Unable to reach AI Mentor backend right now.';
      const errorCode = typeof data.code === 'string' ? data.code : 'UPSTREAM_ERROR';
      throw new TutorApiError(errorMsg, errorCode, res.status);
    }

    const boardRaw = (data.boardContent ?? {}) as Partial<LearningBoardData>;
    const shouldShowVisual =
      typeof data.shouldShowVisual === 'boolean' ? data.shouldShowVisual : true;

    const rawScenes =
      Array.isArray(data.scenes) && data.scenes.length > 0
        ? data.scenes
        : Array.isArray(boardRaw.scenes)
          ? boardRaw.scenes
          : [];
    const reqLang: LearningLanguage = request.language ?? 'en';
    const fallbackSceneWord = translateTriOrMulti(reqLang, {
      en: 'Scene',
      ar: 'المشهد',
      fr: 'Scène',
      es: 'Escena',
      de: 'Szene',
      tr: 'Sahne',
    });
    const parsedScenes: VideoLessonScene[] = rawScenes
      .filter((s): s is VideoLessonScene => Boolean(s) && typeof s === 'object')
      .map((s, idx) => ({
        id: typeof s.id === 'string' && s.id.trim() ? s.id : `scene-${idx + 1}`,
        title: typeof s.title === 'string' ? s.title : `${fallbackSceneWord} ${idx + 1}`,
        narration: typeof s.narration === 'string' ? s.narration : '',
        visualKind:
          s.visualKind === 'nano_image' ||
          s.visualKind === 'diagram' ||
          s.visualKind === 'chart' ||
          s.visualKind === 'pie' ||
          s.visualKind === 'example' ||
          s.visualKind === 'comparison'
            ? s.visualKind
            : idx === 0
              ? 'nano_image'
              : 'diagram',
        imagePrompt: typeof s.imagePrompt === 'string' ? s.imagePrompt : undefined,
        keyword: typeof s.keyword === 'string' ? s.keyword : '',
        takeaway: typeof s.takeaway === 'string' ? s.takeaway : '',
        accentColor:
          s.accentColor === 'purple' ||
          s.accentColor === 'cyan' ||
          s.accentColor === 'lime' ||
          s.accentColor === 'amber'
            ? s.accentColor
            : 'purple',
        highlights: Array.isArray(s.highlights)
          ? s.highlights.filter((h): h is string => typeof h === 'string').slice(0, 4)
          : undefined,
        analogyBlocks: Array.isArray(s.analogyBlocks) ? s.analogyBlocks.slice(0, 4) : undefined,
      }))
      .filter((s) => s.narration.trim().length > 0);

    const localizedFallbackPrompts = translateTriOrMulti(reqLang, {
      en: STUDIO_MODE_META[request.mode].suggestedPrompts,
      ar: [
        'اشرح لي الفكرة بأسلوب أبسط ومثال عملي',
        'اعرض لي مخططاً بصرياً يوضح التسلسل',
        'اختبر فهمي بسؤال تطبيقي سريع',
      ],
      fr: [
        'Explique-moi cette notion avec un exemple concret',
        'Montre-moi un schéma visuel clair',
        'Teste ma compréhension avec une question rapide',
      ],
      es: [
        'Explícamelo con un ejemplo práctico sencillo',
        'Muéstrame un diagrama visual paso a paso',
        'Pon a prueba lo aprendido con una pregunta rápida',
      ],
      de: [
        'Erkläre es mir mit einem einfachen Praxisbeispiel',
        'Zeige mir ein klares Ablaufdiagramm',
        'Teste mein Verständnis mit einer kurzen Frage',
      ],
      tr: [
        'Bunu günlük bir örnekle daha sade anlat',
        'Adım adım görsel bir şema göster',
        'Kısa bir soruyla anladığımı test et',
      ],
    });

    return {
      reply: typeof data.reply === 'string' ? data.reply : '',
      cycleStage: normalizeCycleStage(data.cycleStage),
      shouldShowVisual,
      hint: typeof data.hint === 'string' && data.hint.trim() ? data.hint.trim() : undefined,
      suggestedPrompts: Array.isArray(data.suggestedPrompts)
        ? data.suggestedPrompts.filter((p): p is string => typeof p === 'string').slice(0, 4)
        : localizedFallbackPrompts,
      memoryUpdate:
        data.memoryUpdate && typeof data.memoryUpdate === 'object'
          ? (data.memoryUpdate as TutorMemoryUpdate)
          : undefined,
      scenes: parsedScenes,
      boardContent: {
        title: typeof boardRaw.title === 'string' ? boardRaw.title : request.context.lessonTitle,
        type: typeof boardRaw.type === 'string' ? boardRaw.type : 'concept',
        summary: typeof boardRaw.summary === 'string' ? boardRaw.summary : '',
        inShort: typeof boardRaw.inShort === 'string' ? boardRaw.inShort : undefined,
        keywords: Array.isArray(boardRaw.keywords)
          ? boardRaw.keywords.filter((k): k is string => typeof k === 'string').slice(0, 6)
          : undefined,
        shouldShowVisual,
        scenes: parsedScenes,
        steps: Array.isArray(boardRaw.steps) ? boardRaw.steps : undefined,
        diagramNodes: Array.isArray(boardRaw.diagramNodes) ? boardRaw.diagramNodes : undefined,
        timeline: Array.isArray(boardRaw.timeline) ? boardRaw.timeline : undefined,
        decisionFlow: boardRaw.decisionFlow,
        conceptMap: boardRaw.conceptMap,
        architectureLayers: Array.isArray(boardRaw.architectureLayers)
          ? boardRaw.architectureLayers
          : undefined,
        chartData: boardRaw.chartData,
        pieData: boardRaw.pieData,
        analogyBlocks: Array.isArray(boardRaw.analogyBlocks) ? boardRaw.analogyBlocks : undefined,
        comparison: boardRaw.comparison,
        codeExample: boardRaw.codeExample,
        keyTakeaways: Array.isArray(boardRaw.keyTakeaways) ? boardRaw.keyTakeaways : undefined,
      },
      model: typeof data.model === 'string' ? data.model : 'gemini-4-hydrogen',
    };
  },

  async evaluateSubmission(
    request: TutorSubmissionEvaluationRequest
  ): Promise<LessonEvaluationResult> {
    const res = await fetch('/api/tutor/evaluate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'SkillQuest',
      },
      body: JSON.stringify(request),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const errorMsg =
        typeof data.error === 'string'
          ? data.error
          : 'Unable to evaluate your exercise submission right now.';
      const errorCode = typeof data.code === 'string' ? data.code : 'EVALUATION_ERROR';
      throw new TutorApiError(errorMsg, errorCode, res.status);
    }

    return {
      score: typeof data.score === 'number' ? Math.max(0, Math.min(100, data.score)) : 0,
      passed: Boolean(data.passed),
      cycleStage: normalizeCycleStage(data.cycleStage),
      summary: typeof data.summary === 'string' ? data.summary : '',
      strengths: Array.isArray(data.strengths)
        ? data.strengths.filter((s): s is string => typeof s === 'string')
        : [],
      mistakes: Array.isArray(data.mistakes)
        ? data.mistakes.filter((m): m is string => typeof m === 'string')
        : [],
      improvementGuidance:
        typeof data.improvementGuidance === 'string' ? data.improvementGuidance : '',
      applyChallenge: typeof data.applyChallenge === 'string' ? data.applyChallenge : '',
      nextRecommendation:
        typeof data.nextRecommendation === 'string' ? data.nextRecommendation : '',
      model: typeof data.model === 'string' ? data.model : undefined,
      evaluatedAt:
        typeof data.evaluatedAt === 'string' ? data.evaluatedAt : new Date().toISOString(),
    };
  },

  async sendAssistantChat(
    request: TutorAssistantChatRequest
  ): Promise<TutorAssistantChatResponse> {
    const res = await fetch('/api/tutor/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'SkillQuest',
      },
      body: JSON.stringify(request),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const errorMsg =
        typeof data.error === 'string'
          ? data.error
          : 'Unable to reach AI Assistant backend right now.';
      const errorCode = typeof data.code === 'string' ? data.code : 'UPSTREAM_ERROR';
      throw new TutorApiError(errorMsg, errorCode, res.status);
    }

    return {
      reply: typeof data.reply === 'string' ? data.reply : '',
      suggestedPrompts: Array.isArray(data.suggestedPrompts)
        ? data.suggestedPrompts.filter((p): p is string => typeof p === 'string').slice(0, 3)
        : [],
      model: typeof data.model === 'string' ? data.model : 'gemini-4-hydrogen',
    };
  },

  async requestSpeechAudio(
    text: string,
    voiceName: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr' = 'Charon',
    language: LearningLanguage = 'en',
    voiceTier: 'lite' | 'studio' = 'lite'
  ) {
    const res = await fetch('/api/tutor/tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'SkillQuest',
      },
      body: JSON.stringify({
        text: text.slice(0, 1800),
        voiceName,
        language,
        voiceTier,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || typeof data.audioBase64 !== 'string') {
      const errorMsg =
        typeof data.error === 'string' ? data.error : 'Voice synthesis unavailable.';
      const errorCode = typeof data.code === 'string' ? data.code : 'TTS_ERROR';
      throw new TutorApiError(errorMsg, errorCode, res.status);
    }

    return {
      audioBase64: data.audioBase64,
      mimeType: typeof data.mimeType === 'string' ? data.mimeType : 'audio/wav',
      model: typeof data.model === 'string' ? data.model : 'gemini-3.8-flash-lite-tts',
    };
  },

  async requestSceneImage({
    prompt,
    quality = 'lite',
    providerPreference = 'auto',
    aspectRatio = '16:9',
    useSearchGrounding = false,
    sceneNumber,
    totalScenes,
    lessonTitle,
    language,
  }) {
    const res = await fetch('/api/tutor/generate-image', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'SkillQuest',
      },
      body: JSON.stringify({
        prompt,
        quality,
        providerPreference,
        aspectRatio,
        useSearchGrounding,
        sceneNumber,
        totalScenes,
        lessonTitle,
        language,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || typeof data.dataUrl !== 'string') {
      const errorMsg =
        typeof data.error === 'string' ? data.error : 'AI illustration unavailable.';
      const errorCode = typeof data.code === 'string' ? data.code : 'IMAGE_GEN_ERROR';
      throw new TutorApiError(errorMsg, errorCode, res.status);
    }

    return {
      dataUrl: data.dataUrl,
      model: typeof data.model === 'string' ? data.model : 'gemini-3.5-flash-lite',
      provider: data.provider === 'openai' ? 'openai' : 'gemini',
      caption: typeof data.caption === 'string' ? data.caption : undefined,
      cached: Boolean(data.cached),
    };
  },

  async transcribeAudio({ audioBase64, mimeType, language = 'en' }) {
    const res = await fetch('/api/tutor/transcribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'SkillQuest',
      },
      body: JSON.stringify({ audioBase64, mimeType, language }),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || typeof data.transcript !== 'string') {
      const errorMsg =
        typeof data.error === 'string' ? data.error : 'Unable to transcribe audio.';
      const errorCode = typeof data.code === 'string' ? data.code : 'TRANSCRIBE_ERROR';
      throw new TutorApiError(errorMsg, errorCode, res.status);
    }

    return {
      transcript: data.transcript,
      model: typeof data.model === 'string' ? data.model : 'gemini-3.5-transcribe',
    };
  },

  async requestTutorGuidance(
    request: TutorEvaluationRequest
  ): Promise<TutorEvaluationResponse> {
    const prompt = [
      request.questionPrompt ? `Question/Prompt: ${request.questionPrompt}` : '',
      request.learnerResponse ? `Learner response: ${request.learnerResponse}` : '',
      !request.questionPrompt && !request.learnerResponse
        ? `Guide me on ${request.context.lessonTitle}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    const studioRes = await this.requestStudioGuidance({
      mode: LEGACY_MODE_MAP[request.mode] ?? 'teach-me',
      message: prompt,
      context: request.context,
    });

    return {
      feedback: studioRes.reply,
      followUpExercise: studioRes.hint,
    };
  },
};
