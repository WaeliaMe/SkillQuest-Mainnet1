import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Brain,
  CheckCircle2,
  Code2,
  Compass,
  Crown,
  LayoutPanelTop,
  Lock,
  MessageSquareText,
  Phone,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Target,
  Trash2,
} from '@/src/components/ui/lucideIcons';
import { AiTeacherCharacter } from '../components/ai/AiTeacherCharacter';
import { InteractiveLearningBoard } from '../components/ai/InteractiveLearningBoard';
import { LiveVoiceTutorModal } from '../components/ai/LiveVoiceTutorModal';
import { MentorRichContent } from '../components/ai/MentorRichContent';
import { VoiceTeacherPlayer } from '../components/ai/VoiceTeacherPlayer';
import { XpProgressTrack } from '../components/gamification/XpProgressTrack';
import { AssetIcon, getCategoryAssetName } from '../components/ui/AssetKitPrimitives';
import { LanguageSelector } from '../components/ui/LanguageSelector';
import { SectionBackdrop } from '../components/ui/SectionBackdrop';
import { useSkillQuest } from '../context/SkillQuestContext';
import { SKILL_CATEGORIES } from '../data/catalog';
import {
  getAllLessonsForSubSkill,
  getContinueLessonForSubSkill,
  getLocalizedCategory,
  getLocalizedSubSkill,
  getModulesForSubSkill,
  getSubSkillById,
  SUB_SKILLS,
} from '../data/taxonomy';
import {
  getLocalizedCycleStage,
  getLocalizedStudioModeLabel,
  getUiCopy,
  translateDifficulty,
} from '../lib/i18n';
import { translateTriOrMulti } from '../lib/languages';
import {
  aiTutorService,
  buildLessonCurriculumBoard,
  buildTutorContextSnapshot,
  TEACHING_CYCLE_STAGES,
  TutorApiError,
  TutorStatusInfo,
} from '../services/aiTutorService';
import type {
  LearningBoardData,
  LearningLanguage,
  MentorChatMessage,
  StudioLearningMode,
  TeachingCycleStage,
} from '../types/skillquest';

const MODE_BUTTONS: {
  id: StudioLearningMode;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'teach-me', Icon: BookOpen },
  { id: 'explain-this', Icon: MessageSquareText },
  { id: 'test-knowledge', Icon: Target },
  { id: 'practice-with-me', Icon: Code2 },
  { id: 'coach-me', Icon: BarChart3 },
];

function getLocalizedModePrompts(
  mode: StudioLearningMode,
  language: LearningLanguage
): string[] {
  const prompts: Record<StudioLearningMode, Record<LearningLanguage, string[]>> = {
    'introduce-lesson': {
      en: [
        'Explain why this concept matters in real projects',
        'Show me a quick visual diagram of this idea',
        'Help me get started on the practice exercise',
      ],
      ar: [
        'اشرح أهمية هذا المفهوم في المشاريع الواقعية',
        'اعرض لي رسماً توضيحياً سريعاً لهذه الفكرة',
        'ساعدني على بدء التمرين التطبيقي الأول',
      ],
      fr: [
        'Explique pourquoi ce concept compte dans les projets réels',
        'Montre-moi un schéma visuel rapide de cette idée',
        'Aide-moi à démarrer l’exercice pratique',
      ],
      es: [
        'Explica por qué este concepto importa en proyectos reales',
        'Muéstrame un diagrama visual rápido de esta idea',
        'Ayúdame a empezar el ejercicio práctico',
      ],
      de: [
        'Erkläre, warum dieses Konzept in echten Projekten wichtig ist',
        'Zeige mir ein schnelles visuelles Diagramm dazu',
        'Hilf mir beim Start der Praxisübung',
      ],
      tr: [
        'Bu kavramın gerçek projelerde neden önemli olduğunu açıkla',
        'Bu fikrin hızlı bir görsel şemasını göster',
        'Uygulama alıştırmasına başlamama yardım et',
      ],
    },
    're-explain-gap': {
      en: [
        'Give me a simpler everyday analogy',
        'Show side-by-side right vs wrong example',
        'Let me try the exercise again now',
      ],
      ar: [
        'أعطني تشبيهاً أبسط من الحياة اليومية',
        'اعرض لي مقارنة بين المثال الصحيح والخاطئ',
        'دعني أجرّب التمرين مجدداً الآن',
      ],
      fr: [
        'Donne-moi une analogie plus simple du quotidien',
        'Montre côte à côte un bon et un mauvais exemple',
        'Laisse-moi réessayer l’exercice maintenant',
      ],
      es: [
        'Dame una analogía cotidiana más sencilla',
        'Muestra lado a lado un ejemplo correcto vs incorrecto',
        'Déjame intentar el ejercicio de nuevo ahora',
      ],
      de: [
        'Gib mir eine einfachere Alltagsanalogie',
        'Zeige richtig vs. falsch im direkten Vergleich',
        'Lass mich die Übung jetzt noch einmal versuchen',
      ],
      tr: [
        'Bana günlük hayattan daha basit bir benzetme ver',
        'Doğru ve yanlış örneği yan yana göster',
        'Alıştırmayı şimdi tekrar denememe izin ver',
      ],
    },
    'teach-me': {
      en: [
        'Walk me through this lesson step by step',
        'What mental model should I use first?',
        'Show how the core concept works in practice',
      ],
      ar: [
        'اشرح لي هذا الدرس خطوة بخطوة',
        'ما النموذج الذهني الأفضل لفهمه أولاً؟',
        'وضّح كيف يعمل المفهوم الأساسي عملياً',
      ],
      fr: [
        'Guide-moi à travers cette leçon étape par étape',
        'Quel modèle mental dois-je adopter d’abord ?',
        'Montre comment le concept clé fonctionne en pratique',
      ],
      es: [
        'Guíame paso a paso por esta lección',
        '¿Qué modelo mental debo usar primero?',
        'Muestra cómo funciona el concepto clave en la práctica',
      ],
      de: [
        'Führe mich Schritt für Schritt durch diese Lektion',
        'Welches Denkmodell sollte ich zuerst nutzen?',
        'Zeige, wie das Kernkonzept in der Praxis funktioniert',
      ],
      tr: [
        'Bu dersi bana adım adım anlat',
        'Önce hangi zihinsel modeli kullanmalıyım?',
        'Temel kavramın pratikte nasıl çalıştığını göster',
      ],
    },
    'explain-this': {
      en: [
        'Explain this concept in simple everyday words',
        'Give me a real-world analogy and visual diagram',
        'Compare common mistakes vs best practices',
      ],
      ar: [
        'اشرح هذا المفهوم بكلمات بسيطة وواضحة',
        'أعطني تشبيهاً واقعياً مع رسم بياني توضيحي',
        'قارن بين الأخطاء الشائعة وأفضل الممارسات',
      ],
      fr: [
        'Explique ce concept avec des mots simples',
        'Donne-moi une analogie réelle et un schéma visuel',
        'Compare les erreurs courantes et les bonnes pratiques',
      ],
      es: [
        'Explica este concepto con palabras sencillas',
        'Dame una analogía real y un diagrama visual',
        'Compara errores comunes frente a buenas prácticas',
      ],
      de: [
        'Erkläre dieses Konzept in einfachen Alltagsworten',
        'Gib mir eine reale Analogie und ein Diagramm',
        'Vergleiche typische Fehler mit Best Practices',
      ],
      tr: [
        'Bu kavramı günlük sade kelimelerle açıkla',
        'Gerçek hayattan bir benzetme ve görsel şema ver',
        'Yaygın hatalar ile en iyi uygulamaları karşılaştır',
      ],
    },
    'test-knowledge': {
      en: [
        'Quiz me with one practical scenario question',
        'Ask a harder diagnostic question on this topic',
        'Give me a hint before I answer the lesson quiz',
      ],
      ar: [
        'اختبرني بسؤال عملي واحد من سيناريو واقعي',
        'اطرح عليّ سؤالاً تشخيصياً أعمق في هذا الموضوع',
        'أعطني تلميحاً قبل أن أجيب على اختبار الدرس',
      ],
      fr: [
        'Pose-moi une question de scénario pratique',
        'Pose une question diagnostique plus avancée',
        'Donne-moi un indice avant de répondre au quiz',
      ],
      es: [
        'Evalúame con una pregunta de escenario práctico',
        'Hazme una pregunta diagnóstica más exigente',
        'Dame una pista antes de responder el cuestionario',
      ],
      de: [
        'Prüfe mich mit einer praktischen Szenariofrage',
        'Stelle mir eine anspruchsvollere Diagnosefrage',
        'Gib mir vor dem Quiz einen Hinweis',
      ],
      tr: [
        'Beni pratik bir senaryo sorusuyla sına',
        'Bu konuda daha zorlu bir tanı sorusu sor',
        'Ders testini yanıtlamadan önce bana bir ipucu ver',
      ],
    },
    'practice-with-me': {
      en: [
        'Guide me through Step 1 of this exercise',
        'Review my exercise draft and suggest one improvement',
        'Break the practical deliverable into small steps',
      ],
      ar: [
        'وجّهني في الخطوة الأولى من هذا التمرين',
        'راجع مسودة حلي واقترح تحسيناً واحداً محدداً',
        'قسّم المهمة العملية إلى خطوات صغيرة واضحة',
      ],
      fr: [
        'Guide-moi dans l’étape 1 de cet exercice',
        'Relis mon brouillon et propose une amélioration',
        'Découpe le livrable pratique en petites étapes',
      ],
      es: [
        'Guíame en el paso 1 de este ejercicio',
        'Revisa mi borrador y sugiere una mejora',
        'Divide el entregable práctico en pasos pequeños',
      ],
      de: [
        'Begleite mich durch Schritt 1 dieser Übung',
        'Prüfe meinen Entwurf und schlage eine Verbesserung vor',
        'Zerlege die Aufgabe in kleine Schritte',
      ],
      tr: [
        'Bu alıştırmanın 1. adımında bana rehberlik et',
        'Taslağımı incele ve bir iyileştirme öner',
        'Uygulamalı görevi küçük adımlara böl',
      ],
    },
    'coach-me': {
      en: [
        'Audit my learning memory and suggest next steps',
        'Which weak areas should I review before the quest?',
        'Build a 20-minute study plan from my progress',
      ],
      ar: [
        'حلّل سجل تعلمي واقترح الخطوات التالية',
        'ما نقاط الضعف التي يجب مراجعتها قبل المهمة؟',
        'ابنِ لي خطة مذاكرة لـ 20 دقيقة حسب تقدمي',
      ],
      fr: [
        'Analyse ma mémoire d’apprentissage et propose la suite',
        'Quels points faibles dois-je revoir avant la quête ?',
        'Crée un plan d’étude de 20 minutes selon mes progrès',
      ],
      es: [
        'Audita mi memoria de estudio y sugiere los siguientes pasos',
        '¿Qué áreas débiles debo repasar antes de la misión?',
        'Crea un plan de estudio de 20 minutos según mi avance',
      ],
      de: [
        'Analysiere mein Lernprofil und empfiehl nächste Schritte',
        'Welche Schwachstellen sollte ich vor der Quest wiederholen?',
        'Erstelle einen 20-Minuten-Lernplan aus meinem Fortschritt',
      ],
      tr: [
        'Öğrenme hafızamı analiz et ve sonraki adımları öner',
        'Görevden önce hangi zayıf noktaları gözden geçirmeliyim?',
        'İlerlememe göre 20 dakikalık çalışma planı oluştur',
      ],
    },
  };
  return prompts[mode]?.[language] ?? prompts[mode].en;
}

export function AiLearningStudioPage() {
  const {
    profile,
    levelInfo,
    selectedSubSkillId,
    selectedLessonId,
    learningMemory,
    preferredLanguage,
    aiStudioLaunchIntent,
    clearAiStudioLaunchIntent,
    openSubSkillLesson,
    navigate,
    canAccessLiveVoice,
    canAccessFullAi,
    freeAiTurnsRemaining,
    consumeFreeAiTurn,
    effectiveSubscriptionTier,
    isLessonAccessible,
    showToast,
    applyTutorMemoryUpdate,
    markTopicUnderstood,
    flagTopicForReview,
    addLearningGoal,
    removeLearningGoal,
  } = useSkillQuest();

  const isStudioAiLocked = !canAccessFullAi && freeAiTurnsRemaining <= 0;

  const ui = getUiCopy(preferredLanguage);
  const t = <T,>(map: { en: T; ar: T; fr: T; es: T; de: T; tr: T }) =>
    translateTriOrMulti(preferredLanguage, map);

  const [studioSubSkillId, setStudioSubSkillId] = useState<string>(selectedSubSkillId);
  const [studioLessonId, setStudioLessonId] = useState<string | null>(selectedLessonId);

  useEffect(() => {
    setStudioSubSkillId(selectedSubSkillId);
  }, [selectedSubSkillId]);

  useEffect(() => {
    if (selectedLessonId) {
      setStudioLessonId(selectedLessonId);
    }
  }, [selectedLessonId]);

  const localizedSubSkills = useMemo(
    () => SUB_SKILLS.map((s) => getLocalizedSubSkill(s, preferredLanguage)),
    [preferredLanguage]
  );

  const subSkill = useMemo(
    () => getSubSkillById(studioSubSkillId, preferredLanguage) ?? localizedSubSkills[0],
    [studioSubSkillId, preferredLanguage, localizedSubSkills]
  );
  const category = useMemo(() => {
    const rawCat =
      SKILL_CATEGORIES.find((c) => c.id === subSkill.categoryId) ?? SKILL_CATEGORIES[0];
    return getLocalizedCategory(rawCat, preferredLanguage);
  }, [subSkill.categoryId, preferredLanguage]);
  const modules = useMemo(
    () => getModulesForSubSkill(subSkill.id, preferredLanguage),
    [subSkill.id, preferredLanguage]
  );
  const allLessons = useMemo(
    () => getAllLessonsForSubSkill(subSkill.id, preferredLanguage),
    [subSkill.id, preferredLanguage]
  );

  const continueInfo = useMemo(
    () =>
      getContinueLessonForSubSkill(
        subSkill.id,
        profile.completedLessonIds ?? [],
        profile.lastLessonBySubSkill ?? {},
        preferredLanguage
      ),
    [subSkill.id, profile.completedLessonIds, profile.lastLessonBySubSkill, preferredLanguage]
  );

  const activeLesson = useMemo(() => {
    if (studioLessonId) {
      const matched = allLessons.find((l) => l.id === studioLessonId);
      if (matched) return matched;
    }
    return continueInfo.nextLesson;
  }, [allLessons, continueInfo.nextLesson, studioLessonId]);

  const activeModule = useMemo(
    () => modules.find((m) => m.id === activeLesson.moduleId) ?? modules[0],
    [activeLesson.moduleId, modules]
  );

  const [activeMode, setActiveMode] = useState<StudioLearningMode>('teach-me');
  const [cycleStage, setCycleStage] = useState<TeachingCycleStage>('understand');
  const [messages, setMessages] = useState<MentorChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [newGoalInput, setNewGoalInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [statusInfo, setStatusInfo] = useState<TutorStatusInfo | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const [centerView, setCenterView] = useState<'split' | 'chat' | 'board'>('split');
  const [liveBoard, setLiveBoard] = useState<{
    data: LearningBoardData;
    isAiGenerated: boolean;
  } | null>(null);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    void aiTutorService.checkStatus().then((info) => {
      if (!cancelled) setStatusInfo(info);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!aiStudioLaunchIntent) return;
    if (aiStudioLaunchIntent.mode) {
      setActiveMode(aiStudioLaunchIntent.mode);
    }
    if (aiStudioLaunchIntent.subSkillId) {
      setStudioSubSkillId(aiStudioLaunchIntent.subSkillId);
    }
    if (aiStudioLaunchIntent.lessonId) {
      setStudioLessonId(aiStudioLaunchIntent.lessonId);
    }
    if (aiStudioLaunchIntent.initialPrompt) {
      setInputValue(aiStudioLaunchIntent.initialPrompt);
    }
    clearAiStudioLaunchIntent();
  }, [aiStudioLaunchIntent, clearAiStudioLaunchIntent]);

  useEffect(() => {
    setLiveBoard(null);
    setCycleStage('understand');
  }, [activeLesson.id, subSkill.id, preferredLanguage]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const curriculumBoard = useMemo(
    () => buildLessonCurriculumBoard(subSkill, activeLesson, preferredLanguage),
    [activeLesson, subSkill, preferredLanguage]
  );

  const displayedBoard = liveBoard?.data ?? curriculumBoard;
  const isLiveAiBoard = Boolean(liveBoard?.isAiGenerated);

  const sendStudioMessage = async (
    promptText: string,
    modeOverride?: StudioLearningMode
  ) => {
    const trimmed = promptText.trim();
    if (!trimmed || isLoading) return;

    if (isStudioAiLocked) {
      showToast(
        t({
          en: 'AI Studio Subscription Required',
          ar: 'الاشتراك مطلوب لاستوديو الذكاء الاصطناعي',
          fr: 'Abonnement requis pour Studio IA',
          es: 'Suscripción requerida para Estudio IA',
          de: 'Abo für KI-Studio erforderlich',
          tr: 'YZ Stüdyosu için Abonelik Gerekli',
        }),
        t({
          en: 'Subscribe starting at 0.0569 π to unlock unlimited AI Study Organization and Mentoring.',
          ar: 'اشترك بدءاً من 0.0569 π لفتح الاستوديو الذكي وتنظيم الدروس بلا حدود.',
          fr: 'Abonnez-vous dès 0.0569 π pour le Studio IA illimité.',
          es: 'Suscríbete desde 0.0569 π para Estudio IA ilimitado.',
          de: 'Abonniere ab 0.0569 π für unbegrenztes KI-Lernen.',
          tr: 'Sınırsız YZ eğitimi için 0.0569 π ile abone ol.',
        }),
        'info'
      );
      navigate('wallet');
      return;
    }

    const chosenMode = modeOverride ?? activeMode;
    setActiveMode(chosenMode);
    setErrorBanner(null);

    const userMsg: MentorChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      mode: chosenMode,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInputValue('');
    setIsLoading(true);

    try {
      const snapshot = buildTutorContextSnapshot({
        profile,
        learnerLevel: levelInfo.level,
        subSkill,
        lesson: activeLesson,
        moduleTitle: activeModule.title,
        language: preferredLanguage,
      });

      const historySlice = nextHistory.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      try {
        const response = await aiTutorService.requestStudioGuidance({
          mode: chosenMode,
          message: trimmed,
          language: preferredLanguage,
          context: snapshot,
          learningMemory,
          history: historySlice,
        });

        if (!canAccessFullAi) {
          consumeFreeAiTurn();
        }

        setCycleStage(response.cycleStage);
        if (response.shouldShowVisual !== false) {
          setLiveBoard({ data: response.boardContent, isAiGenerated: true });
        }

        if (response.memoryUpdate) {
          applyTutorMemoryUpdate({
            understoodTopic: response.memoryUpdate.understoodTopic,
            gapTopic: response.memoryUpdate.gapTopic,
            recommendedNext: response.memoryUpdate.recommendedNext,
            coachSummary:
              chosenMode === 'coach-me' ? response.boardContent.summary : undefined,
          });
        }

        const assistantMsg: MentorChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: response.reply,
          mode: chosenMode,
          cycleStage: response.cycleStage,
          hint: response.hint,
          boardContent: response.boardContent,
          shouldShowVisual: response.shouldShowVisual,
          suggestedPrompts: response.suggestedPrompts,
          timestamp: new Date().toISOString(),
        };

        setMessages((prev) => [...prev, assistantMsg]);
      } catch (studioErr: unknown) {
        const errCode = studioErr instanceof TutorApiError ? studioErr.code : '';
        const shouldStopImmediately =
          errCode === 'AI_UNAVAILABLE' ||
          errCode === 'API_KEY_INVALID' ||
          errCode === 'RATE_LIMITED' ||
          errCode === 'INVALID_INPUT';

        if (shouldStopImmediately) {
          throw studioErr;
        }

        const chatFallback = await aiTutorService.sendAssistantChat({
          message: trimmed,
          language: preferredLanguage,
          history: historySlice,
          contextSummary: `${subSkill.name} · ${activeModule.title} · ${activeLesson.title} | Tier: ${effectiveSubscriptionTier} | Goals: ${learningMemory.learningGoals.join('; ')}`,
        });

        if (!canAccessFullAi) {
          consumeFreeAiTurn();
        }

        const assistantMsg: MentorChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: chatFallback.reply,
          mode: chosenMode,
          suggestedPrompts: chatFallback.suggestedPrompts,
          timestamp: new Date().toISOString(),
        };

        setMessages((prev) => [...prev, assistantMsg]);
      }
    } catch (err: unknown) {
      if (err instanceof TutorApiError) {
        if (err.code === 'AI_UNAVAILABLE') {
          setErrorBanner(
            t({
              en: 'Live Gemini AI requires GEMINI_API_KEY in Settings > Secrets. Add your key and retry.',
              ar: 'لتشغيل المعلم الذكي الحي، أضف مفتاح GEMINI_API_KEY في الإعدادات (Settings > Secrets) ثم أعد المحاولة.',
              fr: 'L’IA en direct nécessite GEMINI_API_KEY dans Paramètres > Secrets.',
              es: 'La IA en vivo requiere GEMINI_API_KEY en Configuración > Secretos.',
              de: 'Live-KI erfordert GEMINI_API_KEY unter Settings > Secrets.',
              tr: 'Canlı YZ için Ayarlar > Gizli Anahtarlar bölümüne GEMINI_API_KEY ekleyin.',
            })
          );
        } else {
          setErrorBanner(err.message);
        }
      } else {
        setErrorBanner(
          t({
            en: 'Unable to reach the AI Mentor backend right now.',
            ar: 'تعذر الاتصال بخادم المعلم الذكي في الوقت الحالي.',
            fr: 'Impossible de joindre le serveur du mentor IA pour le moment.',
            es: 'No se pudo conectar con el mentor de IA en este momento.',
            de: 'Der KI-Mentor-Server ist derzeit nicht erreichbar.',
            tr: 'Yapay Zeka Eğitmen sunucusuna şu anda ulaşılamıyor.',
          })
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const firstName =
    profile.displayName.split(' ')[0] ||
    t({
      en: 'Learner',
      ar: 'المتعلّم',
      fr: 'Apprenant',
      es: 'Estudiante',
      de: 'Lernende',
      tr: 'Öğrenci',
    });
  const modeInfo = getLocalizedStudioModeLabel(activeMode, preferredLanguage);
  const modePrompts = getLocalizedModePrompts(activeMode, preferredLanguage);
  const recentQuizEntries = Object.entries(profile.lessonQuizScores ?? {}).slice(-3);

  const mentorCoachBadge = t({
    en: 'Mentor + Coach',
    ar: 'مرشد + مدرّب',
    fr: 'Mentor + Coach',
    es: 'Mentor + Coach',
    de: 'Mentor + Coach',
    tr: 'Eğitmen + Koç',
  });

  const experienceLevelValue = profile.assessmentResult?.answers.experienceLevel;
  const localizedExperienceOrDiff = experienceLevelValue
    ? translateDifficulty(experienceLevelValue, preferredLanguage)
    : translateDifficulty(subSkill.difficulty, preferredLanguage);

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-6 lg:px-8 py-5 md:py-7 space-y-5">
      {/* Top Studio Header */}
      <header className="relative rounded-3xl border border-[#38BDF8]/25 bg-[#080D1F] p-5 sm:p-6 shadow-[0_20px_50px_-24px_rgba(56,189,248,0.28)]">
        <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none">
          <SectionBackdrop section="ai-studio" variant="banner" />
        </div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl md:text-3xl font-extrabold tracking-tight text-[#F3F4F6] text-balance">
                {ui.views['ai-studio']}
              </h1>
              <span className="font-mono-num text-[11px] font-semibold px-2.5 py-0.5 rounded-md border border-[#38BDF8]/40 bg-[#0A1D36]/85 text-[#BAE6FD]">
                {mentorCoachBadge}
              </span>
              {canAccessFullAi ? (
                <span className="font-mono-num text-[11px] font-bold px-2.5 py-0.5 rounded-md border border-[#B6F36A]/45 bg-[#B6F36A]/10 text-[#B6F36A] uppercase">
                  {effectiveSubscriptionTier} AI
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('wallet')}
                  className="font-mono-num text-[11px] font-semibold px-2.5 py-0.5 rounded-md border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 inline-flex items-center gap-1"
                >
                  <Crown className="w-3 h-3" aria-hidden="true" />
                  <span>
                    {freeAiTurnsRemaining > 0
                      ? t({
                          en: `Preview: ${freeAiTurnsRemaining} left`,
                          ar: `معاينة مجانية: متبقي ${freeAiTurnsRemaining}`,
                          fr: `Aperçu : ${freeAiTurnsRemaining} restants`,
                          es: `Prueba: ${freeAiTurnsRemaining} libres`,
                          de: `Vorschau: ${freeAiTurnsRemaining} frei`,
                          tr: `Önizleme: ${freeAiTurnsRemaining} hak`,
                        })
                      : t({
                          en: 'Unlock Unlimited AI · 0.0569 π',
                          ar: 'فتح الذكاء الاصطناعي بلا حدود · 0.0569 π',
                          fr: 'Débloquer IA illimitée · 0.0569 π',
                          es: 'Desbloquear IA ilimitada · 0.0569 π',
                          de: 'Unbegrenzte KI freischalten · 0.0569 π',
                          tr: 'Sınırsız YZ Aç · 0.0569 π',
                        })}
                  </span>
                </button>
              )}
              {statusInfo && !statusInfo.available && (
                <span className="font-mono-num text-[11px] px-2.5 py-0.5 rounded-md border border-amber-400/45 bg-amber-500/15 text-amber-200">
                  {t({
                    en: 'GEMINI_API_KEY Required',
                    ar: 'مفتاح GEMINI_API_KEY مطلوب',
                    fr: 'Clé GEMINI_API_KEY requise',
                    es: 'Se requiere GEMINI_API_KEY',
                    de: 'GEMINI_API_KEY erforderlich',
                    tr: 'GEMINI_API_KEY Gerekli',
                  })}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-[#D1D5DB]">
              {t({
                en: 'Interactive text-and-visual learning with your hybrid AI Mentor and Coach — tailored directly to your current SkillQuest path.',
                ar: 'تعلّم تفاعلي بالشرح والرسوم البيانية مع المرشد والمدرّب الذكي — مخصّص مباشرة لمسارك الحالي.',
                fr: 'Apprentissage interactif texte et visuel avec votre Mentor & Coach IA — adapté directement à votre parcours actuel.',
                es: 'Aprendizaje interactivo visual y guiado con tu Mentor y Coach IA — adaptado a tu ruta actual.',
                de: 'Interaktives Text- und Grafik-Lernen mit deinem KI-Mentor & Coach — passgenau für deinen aktuellen Lernpfad.',
                tr: 'Hibrit YZ Eğitmen ve Koçunuzla metin ve görsel odaklı etkileşimli öğrenme — mevcut öğrenme yolunuza özel.',
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <LanguageSelector />

            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setLiveBoard(null);
                  setErrorBanner(null);
                  setCycleStage('understand');
                }}
                className="sq-glass-btn min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium text-[#D1D5DB] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
                <span>
                  {t({
                    en: 'New Session',
                    ar: 'جلسة جديدة',
                    fr: 'Nouvelle session',
                    es: 'Nueva sesión',
                    de: 'Neue Sitzung',
                    tr: 'Yeni Oturum',
                  })}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (canAccessLiveVoice) {
                  setLiveVoiceOpen(true);
                  return;
                }
                showToast(
                  t({
                    en: 'Pro Live Feature (0.314 π)',
                    ar: 'ميزة باقة برو لايف (0.314 π)',
                    fr: 'Fonctionnalité Pro Live (0.314 π)',
                    es: 'Función Pro Live (0.314 π)',
                    de: 'Pro Live-Funktion (0.314 π)',
                    tr: 'Pro Canlı Özellik (0.314 π)',
                  }),
                  t({
                    en: 'Real-time Live Voice AI calls are included with the 0.314 π Pro Live plan.',
                    ar: 'المحادثة الصوتية الحية المباشرة مع المعلّم الذكي متاحة في باقة برو لايف (0.314 π/شهر).',
                    fr: 'Les appels vocaux IA en direct sont inclus dans le forfait Pro Live 0.314 π.',
                    es: 'Las llamadas de voz IA en vivo están incluidas en el plan Pro Live 0.314 π.',
                    de: 'Live-Sprachanrufe mit KI sind im 0.314 π Pro Live-Plan enthalten.',
                    tr: 'Gerçek zamanlı canlı sesli YZ görüşmeleri 0.314 π Pro Canlı pakete dahildir.',
                  }),
                  'info'
                );
                navigate('wallet');
              }}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 border transition-colors ${
                canAccessLiveVoice
                  ? 'border-[#B6F36A]/55 bg-[#B6F36A]/15 hover:bg-[#B6F36A]/25 text-[#D9F99D]'
                  : 'border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200'
              }`}
            >
              {canAccessLiveVoice ? (
                <Phone className="w-3.5 h-3.5 text-[#B6F36A]" aria-hidden="true" />
              ) : (
                <Crown className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
              )}
              <span>
                {canAccessLiveVoice
                  ? t({
                      en: 'Live Voice Call',
                      ar: 'مكالمة صوتية حية',
                      fr: 'Appel vocal direct',
                      es: 'Llamada de voz en vivo',
                      de: 'Live-Sprachanruf',
                      tr: 'Canlı Sesli Arama',
                    })
                  : t({
                      en: 'Live Voice · 0.314 π',
                      ar: 'صوت حي · 0.314 π',
                      fr: 'Voix en direct · 0.314 π',
                      es: 'Voz en vivo · 0.314 π',
                      de: 'Live-Stimme · 0.314 π',
                      tr: 'Canlı Ses · 0.314 π',
                    })}
              </span>
              {!canAccessLiveVoice && <Lock className="w-3 h-3 opacity-80" aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={() => {
                if (!isLessonAccessible(subSkill.id, subSkill.categoryId, activeLesson.order)) {
                  navigate('wallet');
                  return;
                }
                openSubSkillLesson(subSkill.id, activeLesson.id);
              }}
              className="sq-btn-primary min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <span>
                {t({
                  en: 'Continue Current Lesson',
                  ar: 'متابعة الدرس الحالي',
                  fr: 'Continuer la leçon actuelle',
                  es: 'Continuar lección actual',
                  de: 'Aktuelle Lektion fortsetzen',
                  tr: 'Mevcut Derse Devam Et',
                })}
              </span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* 3-Column Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: AI Mascot, 5 Learning Modes, 7-Stage Cycle */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="sq-kit-card rounded-2xl p-4 sm:p-5 space-y-4">
            {/* Animated AI Teacher Character */}
            <div className="flex flex-col items-center text-center gap-2 pb-3 border-b border-white/10">
              <AiTeacherCharacter
                state={isLoading ? 'thinking' : messages.length > 0 ? 'explaining' : 'idle'}
                language={preferredLanguage}
                compact
              />
              <div>
                <h2 className="font-display text-base font-bold text-[#F3F4F6]">
                  SkillQuest AI
                </h2>
                <p className="text-xs text-[#C4B5FD]">{mentorCoachBadge}</p>
              </div>
            </div>

            {/* 5 Learning Modes */}
            <div
              className="space-y-2"
              role="radiogroup"
              aria-label={t({
                en: 'Learning modes',
                ar: 'أوضاع التعلّم',
                fr: 'Modes d’apprentissage',
                es: 'Modos de aprendizaje',
                de: 'Lernmodi',
                tr: 'Öğrenme modları',
              })}
            >
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                {t({
                  en: 'Learning Modes',
                  ar: 'أوضاع التعلّم',
                  fr: 'Modes d’apprentissage',
                  es: 'Modos de aprendizaje',
                  de: 'Lernmodi',
                  tr: 'Öğrenme Modları',
                })}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-2">
                {MODE_BUTTONS.map((mode) => {
                  const Icon = mode.Icon;
                  const active = activeMode === mode.id;
                  const localizedMode = getLocalizedStudioModeLabel(
                    mode.id,
                    preferredLanguage
                  );
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setActiveMode(mode.id)}
                      className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-start flex items-center gap-2.5 text-xs sm:text-sm font-semibold transition-all ${
                        active
                          ? 'sq-btn-primary border-[#A78BFA]/70 text-white shadow-[0_8px_22px_-8px_rgba(139,92,246,0.8)]'
                          : 'border-[#8B5CF6]/25 bg-[#0D1328]/80 text-[#D1D5DB] hover:border-[#8B5CF6]/55 hover:text-[#F3F4F6]'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-[#B6F36A]' : 'text-[#C4B5FD]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{localizedMode.label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#9CA3AF] leading-relaxed pt-1">
                {modeInfo.shortDesc}
              </p>
            </div>
          </div>

          {/* 7-Stage Teaching Methodology Cycle */}
          <div className="sq-kit-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#C4B5FD]">
                {t({
                  en: 'Teaching Cycle',
                  ar: 'دورة التدريس الذكية',
                  fr: 'Cycle pédagogique',
                  es: 'Ciclo de enseñanza',
                  de: 'Lernzyklus',
                  tr: 'Öğretim Döngüsü',
                })}
              </h3>
              <span className="font-mono-num text-[10px] text-[#B6F36A]">
                {t({
                  en: '7 Stages',
                  ar: '7 مراحل',
                  fr: '7 Étapes',
                  es: '7 Etapas',
                  de: '7 Phasen',
                  tr: '7 Aşama',
                })}
              </span>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
              {TEACHING_CYCLE_STAGES.map((stage) => {
                const isActive = stage.id === cycleStage;
                const localizedStage = getLocalizedCycleStage(
                  stage.id,
                  preferredLanguage
                );
                return (
                  <div
                    key={stage.id}
                    className={`rounded-xl border px-2.5 py-2 flex items-center gap-2.5 transition-colors ${
                      isActive
                        ? 'border-[#B6F36A]/55 bg-[#B6F36A]/10'
                        : 'border-white/5 bg-[#0B1022]/70'
                    }`}
                  >
                    <span
                      className={`font-mono-num text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-[#B6F36A] text-[#0B0F1E]'
                          : 'bg-[#171E3B] text-[#9CA3AF]'
                      }`}
                    >
                      {stage.step}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-semibold truncate ${
                          isActive ? 'text-[#F3F4F6]' : 'text-[#D1D5DB]'
                        }`}
                      >
                        {localizedStage.label}
                      </p>
                      <p className="text-[10px] text-[#9CA3AF] truncate">
                        {localizedStage.detail}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* CENTER COLUMN: Mentor Conversation Area + Interactive Learning Board */}
        <main className="lg:col-span-6 space-y-4 min-w-0">
          {/* View Mode Bar for Conversation / Learning Board */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#8B5CF6]/25 bg-[#0D1224]/90 px-3.5 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <LayoutPanelTop className="w-4 h-4 text-[#B6F36A] shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold text-[#F3F4F6] truncate">
                {subSkill.name} · L{activeLesson.order}
              </span>
            </div>

            <div className="flex items-center gap-1 rounded-xl bg-[#070A14] p-1 border border-white/10">
              {(
                [
                  {
                    id: 'split',
                    label: t({
                      en: 'Split View',
                      ar: 'عرض مزدوج',
                      fr: 'Vue partagée',
                      es: 'Vista dividida',
                      de: 'Geteilte Ansicht',
                      tr: 'Bölünmüş Görünüm',
                    }),
                  },
                  {
                    id: 'chat',
                    label: t({
                      en: 'Mentor Chat',
                      ar: 'محادثة المدرس',
                      fr: 'Chat Mentor',
                      es: 'Chat Mentor',
                      de: 'Mentor-Chat',
                      tr: 'Eğitmen Sohbeti',
                    }),
                  },
                  {
                    id: 'board',
                    label: t({
                      en: 'Learning Board',
                      ar: 'لوحة التعلّم',
                      fr: 'Tableau visuel',
                      es: 'Tablero visual',
                      de: 'Lerntafel',
                      tr: 'Öğrenme Panosu',
                    }),
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCenterView(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    centerView === tab.id
                      ? 'bg-[#8B5CF6] text-white'
                      : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* A. Mentor Conversation Area */}
          {centerView !== 'board' && (
            <section
              aria-label={t({
                en: 'Mentor Conversation',
                ar: 'محادثة المرشد الذكي',
                fr: 'Conversation avec le mentor',
                es: 'Conversación con el mentor',
                de: 'Mentor-Unterhaltung',
                tr: 'Eğitmen Sohbeti',
              })}
              className="sq-kit-card rounded-2xl flex flex-col overflow-hidden"
            >
              <div
                ref={chatScrollRef}
                className="p-4 sm:p-5 space-y-4 max-h-[500px] min-h-[290px] overflow-y-auto"
              >
                {/* Personalized Studio Greeting + Mode-Driven Prompt Chips */}
                <div className="rounded-2xl border border-[#8B5CF6]/30 bg-[#0D1328]/90 p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <img
                      src="/assets/illustrations/ill-ai-tutor-bot.webp"
                      alt=""
                      aria-hidden="true"
                      className="w-9 h-9 rounded-xl object-cover border border-[#8B5CF6]/45 shrink-0"
                    />
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-semibold text-[#F3F4F6]">
                        {t({
                          en: `Hi ${firstName}! Ready for ${modeInfo.label} on `,
                          ar: `أهلاً ${firstName}! جاهز لوضع «${modeInfo.label}» في درس `,
                          fr: `Salut ${firstName} ! Prêt pour « ${modeInfo.label} » sur `,
                          es: `¡Hola ${firstName}! Listo para «${modeInfo.label}» en `,
                          de: `Hallo ${firstName}! Bereit für „${modeInfo.label}“ zu `,
                          tr: `Merhaba ${firstName}! «${modeInfo.label}» modu için hazır mısın: `,
                        })}
                        <span className="text-[#C4B5FD]">{activeLesson.title}</span>
                      </p>
                      <p className="text-xs text-[#9CA3AF] leading-relaxed">
                        {t({
                          en: 'Every answer updates the Interactive Learning Board below with visual flows, examples, or diagnostic feedback.',
                          ar: 'كل إجابة تحدّث لوحة التعلّم التفاعلية أدناه برسوم بيانية وأمثلة وتقييم مباشر.',
                          fr: 'Chaque réponse met à jour le tableau d’apprentissage interactif ci-dessous avec des schémas, exemples ou bilans.',
                          es: 'Cada respuesta actualiza el tablero interactivo inferior con diagramas, ejemplos o diagnóstico.',
                          de: 'Jede Antwort aktualisiert die interaktive Lerntafel darunter mit Diagrammen, Beispielen oder Feedback.',
                          tr: 'Her yanıt aşağıdaki Etkileşimli Öğrenme Panosunu görsel akışlar, örnekler veya geri bildirimle günceller.',
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {modePrompts.map((prompt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        disabled={isLoading}
                        onClick={() => void sendStudioMessage(prompt, activeMode)}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#8B5CF6]/35 bg-[#141C38] hover:border-[#B6F36A]/60 hover:text-[#B6F36A] text-xs font-medium text-[#E5E7EB] text-start transition-colors disabled:opacity-50"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Message Feed */}
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col gap-1.5 ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[92%] rounded-2xl px-4 py-3 ${
                        msg.role === 'user'
                          ? 'bg-gradient-to-br from-[#7C3AED] to-[#6366F1] text-white shadow-[0_10px_28px_-12px_rgba(124,58,237,0.85)]'
                          : 'border border-[#8B5CF6]/30 bg-[#0D1328]/95 text-[#E5E7EB]'
                      }`}
                    >
                      {msg.role === 'user' ? (
                        <p className="text-sm leading-relaxed">{msg.content}</p>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                            <span className="text-[11px] font-semibold text-[#C4B5FD] inline-flex items-center gap-1.5">
                              <Sparkles className="w-3.5 h-3.5 text-[#B6F36A]" />
                              <span>
                                {getLocalizedStudioModeLabel(msg.mode, preferredLanguage).label} ·{' '}
                                {msg.cycleStage
                                  ? getLocalizedCycleStage(msg.cycleStage, preferredLanguage).label
                                  : t({
                                      en: 'Guidance',
                                      ar: 'إرشاد',
                                      fr: 'Conseil',
                                      es: 'Guía',
                                      de: 'Anleitung',
                                      tr: 'Rehberlik',
                                    })}
                              </span>
                            </span>
                            {msg.boardContent && (
                              <button
                                type="button"
                                onClick={() =>
                                  setLiveBoard({
                                    data: msg.boardContent!,
                                    isAiGenerated: true,
                                  })
                                }
                                className="text-[10px] font-mono-num text-[#B6F36A] hover:underline"
                              >
                                {t({
                                  en: 'Show on Board',
                                  ar: 'عرض على اللوحة',
                                  fr: 'Afficher au tableau',
                                  es: 'Mostrar en tablero',
                                  de: 'Auf Tafel zeigen',
                                  tr: 'Panoda Göster',
                                })}
                              </button>
                            )}
                          </div>

                          <MentorRichContent
                            content={msg.content}
                            uiLanguage={preferredLanguage}
                            dir={preferredLanguage === 'ar' ? 'rtl' : 'ltr'}
                          />
                          <VoiceTeacherPlayer
                            text={msg.content}
                            language={preferredLanguage}
                            compact
                            hideTranscriptBox
                          />

                          {msg.hint && (
                            <div className="rounded-xl border border-[#B6F36A]/35 bg-[#101D26] px-3 py-2 text-xs text-[#D9F99D]">
                              <span className="font-semibold text-[#B6F36A]">
                                {t({
                                  en: 'Progressive Hint: ',
                                  ar: 'تلميح تدريجي: ',
                                  fr: 'Indice progressif : ',
                                  es: 'Pista progresiva: ',
                                  de: 'Hinweis: ',
                                  tr: 'Aşamalı İpucu: ',
                                })}
                              </span>
                              {msg.hint}
                            </div>
                          )}

                          {msg.suggestedPrompts && msg.suggestedPrompts.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {msg.suggestedPrompts.map((sp, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  disabled={isLoading}
                                  onClick={() => void sendStudioMessage(sp)}
                                  className="text-[11px] px-2.5 py-1 rounded-lg border border-white/15 bg-[#080C1B] hover:border-[#8B5CF6]/60 text-[#DDD6FE] text-start transition-colors"
                                >
                                  {sp}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {isLoading && (
                  <div className="rounded-2xl border border-[#8B5CF6]/30 bg-[#0D1328]/90 px-4 py-3 flex items-center gap-3">
                    <Compass className="w-4 h-4 text-[#B6F36A] animate-spin" aria-hidden="true" />
                    <span className="text-xs text-[#D1D5DB]">
                      {t({
                        en: 'SkillQuest AI is preparing structured mentor guidance & visual board...',
                        ar: 'يقوم المعلّم الذكي بإعداد الشرح المنظّم واللوحة المرئية...',
                        fr: 'SkillQuest IA prépare vos explications structurées et votre tableau visuel...',
                        es: 'SkillQuest IA está preparando la guía estructurada y el tablero visual...',
                        de: 'SkillQuest KI bereitet deine strukturierte Anleitung und Lerntafel vor...',
                        tr: 'SkillQuest YZ yapılandırılmış rehberlik ve görsel panoyu hazırlıyor...',
                      })}
                    </span>
                  </div>
                )}

                {errorBanner && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-amber-400/45 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-100"
                  >
                    <AlertCircle
                      className="w-4 h-4 text-amber-300 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <p className="font-semibold text-amber-200">
                        {t({
                          en: 'Live AI Mentor Unavailable',
                          ar: 'المعلّم الذكي المباشر غير متاح حالياً',
                          fr: 'Mentor IA en direct indisponible',
                          es: 'Mentor IA en vivo no disponible',
                          de: 'Live-KI-Mentor nicht verfügbar',
                          tr: 'Canlı YZ Eğitmen Şu Anda Kullanılamıyor',
                        })}
                      </p>
                      <p className="leading-relaxed text-amber-100/90">{errorBanner}</p>
                    </div>
                  </div>
                )}
                {isStudioAiLocked && (
                  <div className="rounded-2xl border border-amber-400/50 bg-[#181334] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <Lock className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="space-y-1 text-xs">
                        <p className="font-bold text-[#FDE68A]">
                          {t({
                            en: 'Subscribe to Unlock Unlimited AI Studio & Lesson Organizer',
                            ar: 'اشترك لفتح استوديو الذكاء الاصطناعي ومنظّم الدروس بلا حدود',
                            fr: 'Abonnez-vous pour Studio IA illimité',
                            es: 'Suscríbete para Estudio IA ilimitado',
                            de: 'Abonniere für unbegrenztes KI-Studio',
                            tr: 'Sınırsız YZ Stüdyosu için Abone Ol',
                          })}
                        </p>
                        <p className="text-[#CBD5E1]">
                          {t({
                            en: 'Plans start at 0.0569 π/month with Pi Network and unlock personalized roadmaps, coaching memory, and all lessons.',
                            ar: 'تبدأ الباقات من 0.0569 π شهرياً عبر Pi وتفتح الخرائط التعليمية والذاكرة الذكية وجميع الدروس.',
                            fr: 'Forfaits dès 0.0569 π/mois via Pi Network.',
                            es: 'Planes desde 0.0569 π/mes con Pi Network.',
                            de: 'Pläne ab 0.0569 π/Monat mit Pi Network.',
                            tr: 'Pi Network ile ayda 0.0569 π’den başlayan paketler.',
                          })}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('wallet')}
                      className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-[#FBBF24] to-[#F59E0B] text-[#070B18] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {t({
                          en: 'Upgrade via Pi',
                          ar: 'ترقية عبر Pi',
                          fr: 'Passer à Pi',
                          es: 'Mejorar con Pi',
                          de: 'Mit Pi upgraden',
                          tr: 'Pi ile Yükselt',
                        })}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendStudioMessage(inputValue);
                }}
                className="p-3.5 sm:p-4 border-t border-white/10 bg-[#0B1022]/95"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder={t({
                      en: `Ask your AI Mentor in ${modeInfo.label} mode...`,
                      ar: `اسأل المعلّم الذكي في وضع «${modeInfo.label}»...`,
                      fr: `Interrogez votre Mentor IA en mode « ${modeInfo.label} »...`,
                      es: `Pregunta a tu Mentor IA en modo «${modeInfo.label}»...`,
                      de: `Frage deinen KI-Mentor im Modus „${modeInfo.label}“...`,
                      tr: `Eğitmeninize «${modeInfo.label}» modunda sorun...`,
                    })}
                    aria-label={ui.classroom.askTeacher}
                    className="flex-1 min-h-[44px] px-4 rounded-xl border border-[#8B5CF6]/30 bg-[#070A16] text-sm text-[#F3F4F6] placeholder:text-[#9CA3AF]/65 focus:outline-none focus:border-[#8B5CF6]"
                  />
                  <button
                    type="submit"
                    disabled={!inputValue.trim() || isLoading}
                    aria-label={ui.classroom.sendQuestion}
                    className="sq-btn-primary min-h-[44px] min-w-[44px] px-4 rounded-xl text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-45 shrink-0"
                  >
                    <Send className="w-4 h-4 rtl:rotate-180" />
                    <span className="hidden sm:inline">{ui.classroom.sendQuestion}</span>
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* C. Interactive Learning Board */}
          {centerView !== 'chat' && (
            <InteractiveLearningBoard
              board={displayedBoard}
              isLiveAiBoard={isLiveAiBoard}
              language={preferredLanguage}
              onInspectElement={(label, detail) =>
                void sendStudioMessage(
                  t({
                    en: `Zoom in and explain "${label}"${detail ? ` (${detail})` : ''} with a practical example.`,
                    ar: `اشرح لي العنصر "${label}"${detail ? ` (${detail})` : ''} بمثال عملي واضح.`,
                    fr: `Explique-moi l’élément « ${label} »${detail ? ` (${detail})` : ''} avec un exemple pratique.`,
                    es: `Detalla y explica "${label}"${detail ? ` (${detail})` : ''} con un ejemplo práctico.`,
                    de: `Erkläre „${label}“${detail ? ` (${detail})` : ''} genauer mit einem Praxisbeispiel.`,
                    tr: `"${label}" öğesini${detail ? ` (${detail})` : ''} pratik bir örnekle ayrıntılı açıkla.`,
                  }),
                  'explain-this'
                )
              }
              onPracticePrompt={(p) => void sendStudioMessage(p, 'test-knowledge')}
            />
          )}
        </main>

        {/* RIGHT COLUMN: Learning Context Panel + Learning Memory Panel */}
        <aside className="lg:col-span-3 space-y-4">
          {/* B. Learning Context Panel */}
          <section className="sq-kit-card rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[#F3F4F6] inline-flex items-center gap-2">
                <Target className="w-4 h-4 text-[#B6F36A]" aria-hidden="true" />
                <span>
                  {t({
                    en: 'Learning Context',
                    ar: 'سياق التعلّم الحالي',
                    fr: 'Contexte d’apprentissage',
                    es: 'Contexto de estudio',
                    de: 'Lernkontext',
                    tr: 'Öğrenme Bağlamı',
                  })}
                </span>
              </h2>
              <span className="font-mono-num text-[11px] text-[#B6F36A]">
                {continueInfo.progressPercent}%
              </span>
            </div>

            {/* Active Specialization & Path Card */}
            <div className="rounded-xl border border-[#8B5CF6]/30 bg-[#0B1022]/90 p-3.5 space-y-3">
              <div className="flex items-center gap-3">
                <AssetIcon
                  name={getCategoryAssetName(subSkill.categoryId)}
                  size="md"
                  glow="purple"
                />
                <div className="min-w-0">
                  <p className="text-[10px] font-mono-num uppercase tracking-wider text-[#C4B5FD]">
                    {category.shortName}
                  </p>
                  <p className="font-display text-sm font-bold text-[#F3F4F6] truncate">
                    {subSkill.name}
                  </p>
                  <p className="text-[11px] text-[#9CA3AF] truncate">
                    {subSkill.learningPathTitle}
                  </p>
                </div>
              </div>

              <XpProgressTrack
                variant="xp"
                percent={continueInfo.progressPercent}
                currentValueLabel={`${continueInfo.completedCount}/${continueInfo.totalCount} ${ui.common.lessons}`}
                targetValueLabel={t({
                  en: 'Path',
                  ar: 'المسار',
                  fr: 'Parcours',
                  es: 'Ruta',
                  de: 'Pfad',
                  tr: 'Yol',
                })}
              />
            </div>

            {/* Switch Track / Lesson Selectors */}
            <div className="space-y-2.5 text-xs">
              <div>
                <label
                  htmlFor="studio-subskill-select"
                  className="block text-[10px] font-mono-num uppercase tracking-wider text-[#9CA3AF] mb-1"
                >
                  {t({
                    en: 'Specialization',
                    ar: 'التخصص والمنهج',
                    fr: 'Spécialisation',
                    es: 'Especialización',
                    de: 'Spezialisierung',
                    tr: 'Uzmanlık Alanı',
                  })}
                </label>
                <select
                  id="studio-subskill-select"
                  value={subSkill.id}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setStudioSubSkillId(nextId);
                    const nextContinue = getContinueLessonForSubSkill(
                      nextId,
                      profile.completedLessonIds ?? [],
                      profile.lastLessonBySubSkill ?? {},
                      preferredLanguage
                    );
                    setStudioLessonId(nextContinue.nextLesson.id);
                  }}
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#8B5CF6]/30 bg-[#080C1B] text-xs text-[#F3F4F6] focus:outline-none focus:border-[#8B5CF6]"
                >
                  {localizedSubSkills.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="studio-lesson-select"
                  className="block text-[10px] font-mono-num uppercase tracking-wider text-[#9CA3AF] mb-1"
                >
                  {t({
                    en: 'Active Module & Lesson',
                    ar: 'الوحدة والدرس النشط',
                    fr: 'Module et leçon actifs',
                    es: 'Módulo y lección activos',
                    de: 'Aktives Modul & Lektion',
                    tr: 'Aktif Modül ve Ders',
                  })}
                </label>
                <select
                  id="studio-lesson-select"
                  value={activeLesson.id}
                  onChange={(e) => setStudioLessonId(e.target.value)}
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#8B5CF6]/30 bg-[#080C1B] text-xs text-[#F3F4F6] focus:outline-none focus:border-[#8B5CF6]"
                >
                  {modules.map((m) => (
                    <optgroup key={m.id} label={m.title}>
                      {m.lessons.map((l) => (
                        <option key={l.id} value={l.id}>
                          L{l.order}: {l.title}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              {/* Compact Context Metadata Rows */}
              <div className="rounded-xl border border-white/10 bg-[#0B1022]/75 divide-y divide-white/5">
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-[#9CA3AF]">
                    {t({
                      en: 'Your Level',
                      ar: 'مستواك',
                      fr: 'Votre niveau',
                      es: 'Tu nivel',
                      de: 'Dein Level',
                      tr: 'Seviyen',
                    })}
                  </span>
                  <span className="font-mono-num font-semibold text-[#B6F36A]">
                    Lv.{levelInfo.level} · {localizedExperienceOrDiff}
                  </span>
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-[#9CA3AF]">{ui.common.completed}</span>
                  <span className="font-mono-num font-semibold text-[#F3F4F6]">
                    {(profile.completedLessonIds ?? []).length} {ui.common.lessons} ·{' '}
                    {profile.completedQuestIds.length} {ui.common.questsLabel}
                  </span>
                </div>
              </div>
            </div>

            {/* Editable Learning Goals */}
            <div className="space-y-2 pt-1 border-t border-white/10">
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                {t({
                  en: 'Current Learning Goals',
                  ar: 'أهداف التعلّم الحالية',
                  fr: 'Objectifs d’apprentissage',
                  es: 'Metas actuales de estudio',
                  de: 'Aktuelle Lernziele',
                  tr: 'Mevcut Öğrenme Hedefleri',
                })}
              </p>
              <div className="space-y-1.5">
                {learningMemory.learningGoals.map((goal) => (
                  <div
                    key={goal}
                    className="rounded-lg border border-white/10 bg-[#0B1022]/85 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs text-[#E5E7EB]"
                  >
                    <span className="truncate">{goal}</span>
                    {learningMemory.learningGoals.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeLearningGoal(goal)}
                        aria-label={`${t({
                          en: 'Remove goal',
                          ar: 'حذف الهدف',
                          fr: 'Supprimer l’objectif',
                          es: 'Eliminar meta',
                          de: 'Ziel entfernen',
                          tr: 'Hedefi kaldır',
                        })} ${goal}`}
                        className="text-[#9CA3AF] hover:text-amber-300 shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newGoalInput.trim()) return;
                  addLearningGoal(newGoalInput);
                  setNewGoalInput('');
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={newGoalInput}
                  onChange={(e) => setNewGoalInput(e.target.value)}
                  placeholder={t({
                    en: 'Add a learning goal...',
                    ar: 'أضف هدف تعلّم جديد...',
                    fr: 'Ajouter un objectif...',
                    es: 'Añadir una meta de estudio...',
                    de: 'Lernziel hinzufügen...',
                    tr: 'Bir öğrenme hedefi ekle...',
                  })}
                  aria-label={t({
                    en: 'Add a learning goal',
                    ar: 'إضافة هدف تعلّم',
                    fr: 'Ajouter un objectif d’apprentissage',
                    es: 'Añadir meta de aprendizaje',
                    de: 'Lernziel hinzufügen',
                    tr: 'Öğrenme hedefi ekle',
                  })}
                  className="flex-1 min-h-[34px] px-2.5 rounded-lg border border-white/15 bg-[#070A16] text-xs text-[#F3F4F6] placeholder:text-[#9CA3AF]/60 focus:outline-none focus:border-[#8B5CF6]"
                />
                <button
                  type="submit"
                  disabled={!newGoalInput.trim()}
                  aria-label={t({
                    en: 'Add learning goal',
                    ar: 'إضافة هدف التعلّم',
                    fr: 'Valider l’objectif',
                    es: 'Agregar meta',
                    de: 'Lernziel speichern',
                    tr: 'Hedefi ekle',
                  })}
                  className="min-h-[34px] min-w-[34px] rounded-lg border border-[#8B5CF6]/40 bg-[#151C36] hover:border-[#B6F36A]/60 text-[#B6F36A] flex items-center justify-center disabled:opacity-45"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </section>

          {/* E. Learning Memory Panel */}
          <section className="sq-kit-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[#F3F4F6] inline-flex items-center gap-2">
                <Brain className="w-4 h-4 text-[#C4B5FD]" aria-hidden="true" />
                <span>
                  {t({
                    en: 'Learning Memory',
                    ar: 'ذاكرة التعلّم الذكية',
                    fr: 'Mémoire d’apprentissage',
                    es: 'Memoria de aprendizaje',
                    de: 'Lernspeicher',
                    tr: 'Öğrenme Hafızası',
                  })}
                </span>
              </h2>
              <button
                type="button"
                onClick={() =>
                  void sendStudioMessage(
                    t({
                      en: 'Audit my Learning Memory and give me prioritized coaching next steps.',
                      ar: 'حلّل سجل تعلّمي وأعطني أهم خطوات التدريب التالية.',
                      fr: 'Analyse ma mémoire d’apprentissage et propose mes prochaines étapes prioritaires.',
                      es: 'Audita mi memoria de estudio y dame los próximos pasos prioritarios.',
                      de: 'Prüfe meinen Lernspeicher und gib mir priorisierte nächste Schritte.',
                      tr: 'Öğrenme hafızamı analiz et ve öncelikli sonraki adımları öner.',
                    }),
                    'coach-me'
                  )
                }
                disabled={isLoading}
                className="text-[11px] font-semibold text-[#B6F36A] hover:underline disabled:opacity-50"
              >
                {t({
                  en: 'Ask Coach',
                  ar: 'اسأل المدرّب',
                  fr: 'Demander au Coach',
                  es: 'Consultar Coach',
                  de: 'Coach fragen',
                  tr: 'Koça Sor',
                })}
              </button>
            </div>

            {/* Understood Topics */}
            <div className="rounded-xl border border-[#B6F36A]/25 bg-[#0D1724]/80 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#B6F36A] inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {t({
                      en: 'Understood',
                      ar: 'مفاهيم متقَنة',
                      fr: 'Maîtrisés',
                      es: 'Dominados',
                      de: 'Verstanden',
                      tr: 'Kavrandı',
                    })}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => markTopicUnderstood(activeLesson.title)}
                  className="text-[10px] text-[#9CA3AF] hover:text-[#B6F36A]"
                >
                  {t({
                    en: '+ Mark current',
                    ar: '+ تثبيت الحالي',
                    fr: '+ Marquer actuel',
                    es: '+ Marcar actual',
                    de: '+ Aktuelle markieren',
                    tr: '+ Mevcut olanı işaretle',
                  })}
                </button>
              </div>
              {learningMemory.understoodTopics.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {learningMemory.understoodTopics.slice(0, 5).map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => flagTopicForReview(topic)}
                      title={t({
                        en: 'Click to move to Needs Review',
                        ar: 'اضغط للنقل إلى قائمة المراجعة',
                        fr: 'Cliquer pour déplacer vers À revoir',
                        es: 'Clic para mover a Por repasar',
                        de: 'Klicken zum Verschieben in Wiederholung',
                        tr: 'Tekrar Listesine taşımak için tıkla',
                      })}
                      className="text-[11px] px-2 py-0.5 rounded-md border border-[#B6F36A]/35 bg-[#B6F36A]/10 text-[#E5E7EB] hover:border-amber-400/50 text-start"
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[#9CA3AF]">
                  {t({
                    en: 'Complete lessons or master concepts with your AI Mentor to build mastery memory.',
                    ar: 'أكمل الدروس أو ثبّت المفاهيم مع المعلّم الذكي لبناء سجل إتقانك.',
                    fr: 'Terminez des leçons ou validez des concepts avec le mentor IA pour remplir votre mémoire.',
                    es: 'Completa lecciones o domina conceptos con tu mentor IA para construir tu memoria.',
                    de: 'Schließe Lektionen ab oder festige Konzepte mit dem KI-Mentor.',
                    tr: 'Hakimiyet hafızanı oluşturmak için dersleri tamamla veya kavramları pekiştir.',
                  })}
                </p>
              )}
            </div>

            {/* Needs Review / Knowledge Gaps */}
            <div className="rounded-xl border border-amber-400/25 bg-[#171628]/80 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-300 inline-flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {t({
                      en: 'Needs Review',
                      ar: 'يحتاج مراجعة',
                      fr: 'À revoir',
                      es: 'Por repasar',
                      de: 'Wiederholen',
                      tr: 'Tekrar Gerekli',
                    })}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => flagTopicForReview(activeLesson.title)}
                  className="text-[10px] text-[#9CA3AF] hover:text-amber-200"
                >
                  {t({
                    en: '+ Flag current',
                    ar: '+ تمييز الحالي',
                    fr: '+ Signaler actuel',
                    es: '+ Marcar para repaso',
                    de: '+ Aktuelle vormerken',
                    tr: '+ Mevcut olanı işaretle',
                  })}
                </button>
              </div>
              {learningMemory.needsReviewTopics.length > 0 ? (
                <div className="space-y-1.5">
                  {learningMemory.needsReviewTopics.slice(0, 4).map((topic) => (
                    <div
                      key={topic}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0B1022]/80 px-2.5 py-1.5"
                    >
                      <span className="text-[11px] text-[#E5E7EB] truncate">{topic}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() =>
                            void sendStudioMessage(
                              t({
                                en: `Help me close my knowledge gap on "${topic}".`,
                                ar: `ساعدني على سد فجوتي المعرفية في موضوع "${topic}".`,
                                fr: `Aide-moi à combler mes lacunes sur « ${topic} ».`,
                                es: `Ayúdame a reforzar mis dudas sobre "${topic}".`,
                                de: `Hilf mir, meine Wissenslücke zu „${topic}“ zu schließen.`,
                                tr: `"${topic}" konusundaki bilgi eksiğimi kapatmama yardım et.`,
                              }),
                              'coach-me'
                            )
                          }
                          className="text-[10px] font-semibold text-[#C4B5FD] hover:text-[#B6F36A]"
                        >
                          {t({
                            en: 'Coach',
                            ar: 'درّبني',
                            fr: 'Coacher',
                            es: 'Guiar',
                            de: 'Coach',
                            tr: 'Koç',
                          })}
                        </button>
                        <button
                          type="button"
                          onClick={() => markTopicUnderstood(topic)}
                          title={t({
                            en: 'Mark understood',
                            ar: 'تحديد كمتقَن',
                            fr: 'Marquer comme maîtrisé',
                            es: 'Marcar como dominado',
                            de: 'Als verstanden markieren',
                            tr: 'Kavrandı olarak işaretle',
                          })}
                          className="text-[10px] text-[#9CA3AF] hover:text-[#B6F36A]"
                        >
                          ✓
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[#9CA3AF]">
                  {t({
                    en: 'No flagged knowledge gaps right now. Ask Coach Me anytime for a diagnostic review.',
                    ar: 'لا توجد فجوات مسجّلة حالياً. اطلب تقييماً تشخيصياً من المدرّب في أي وقت.',
                    fr: 'Aucune lacune signalée pour le moment. Demandez un bilan à tout instant.',
                    es: 'No hay brechas marcadas por ahora. Pide una revisión cuando quieras.',
                    de: 'Aktuell keine offenen Lücken. Frage jederzeit deinen Coach.',
                    tr: 'Şu an işaretli bilgi eksiği yok. İstediğin zaman koçtan analiz iste.',
                  })}
                </p>
              )}
            </div>

            {/* Assessment & Quiz Snapshot */}
            <div className="rounded-xl border border-white/10 bg-[#0B1022]/80 p-3 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#DDD6FE]">
                  {t({
                    en: 'Assessment & Quizzes',
                    ar: 'التقييم والاختبارات',
                    fr: 'Évaluation & Quiz',
                    es: 'Evaluación y Cuestionarios',
                    de: 'Einstufung & Quizze',
                    tr: 'Değerlendirme & Testler',
                  })}
                </span>
                {!profile.assessmentResult && (
                  <button
                    type="button"
                    onClick={() => navigate('assessment')}
                    className="text-[10px] text-[#B6F36A] hover:underline"
                  >
                    {t({
                      en: 'Take Assessment',
                      ar: 'بدء التقييم',
                      fr: 'Passer le test',
                      es: 'Hacer evaluación',
                      de: 'Test starten',
                      tr: 'Teste Başla',
                    })}
                  </button>
                )}
              </div>
              {profile.assessmentResult ? (
                <p className="text-[#9CA3AF] leading-relaxed">
                  {profile.assessmentResult.readinessSummary}
                </p>
              ) : (
                <p className="text-[#9CA3AF]">
                  {t({
                    en: 'Calibrate your career goal via Skill Assessment to sharpen AI recommendations.',
                    ar: 'حدّد هدفك عبر تقييم المهارات لتوجيه توصيات الذكاء الاصطناعي بدقة.',
                    fr: 'Précisez votre objectif via l’évaluation pour affiner les conseils IA.',
                    es: 'Calibra tu meta en la evaluación para afinar las recomendaciones.',
                    de: 'Kalibriere dein Ziel per Einstufungstest für präzisere KI-Tipps.',
                    tr: 'Yapay zeka önerilerini keskinleştirmek için seviye testini tamamla.',
                  })}
                </p>
              )}
              {recentQuizEntries.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {recentQuizEntries.map(([lid, score]) => (
                    <span
                      key={lid}
                      className="font-mono-num text-[10px] px-2 py-0.5 rounded bg-[#141C36] border border-white/10 text-[#B6F36A]"
                    >
                      {lid.slice(-5)}: {score}%
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Recommended Next Step */}
            <div className="rounded-xl border border-[#8B5CF6]/35 bg-[#121936]/90 p-3 space-y-2">
              <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#C4B5FD]">
                {t({
                  en: 'Next Recommendation',
                  ar: 'التوصية التالية',
                  fr: 'Prochaine étape conseillée',
                  es: 'Siguiente recomendación',
                  de: 'Nächste Empfehlung',
                  tr: 'Sonraki Öneri',
                })}
              </p>
              <p className="text-xs text-[#F3F4F6] leading-relaxed">
                {learningMemory.recommendedNextStep}
              </p>
              <button
                type="button"
                onClick={() => openSubSkillLesson(subSkill.id, activeLesson.id)}
                className="text-[11px] font-semibold text-[#B6F36A] hover:underline inline-flex items-center gap-1"
              >
                <span>
                  {t({
                    en: 'Open active lesson',
                    ar: 'فتح الدرس النشط',
                    fr: 'Ouvrir la leçon active',
                    es: 'Abrir lección activa',
                    de: 'Aktive Lektion öffnen',
                    tr: 'Aktif dersi aç',
                  })}
                </span>
                <ArrowRight className="w-3 h-3 rtl:rotate-180" aria-hidden="true" />
              </button>
            </div>
          </section>
        </aside>
      </div>

      <LiveVoiceTutorModal
        isOpen={liveVoiceOpen}
        onClose={() => setLiveVoiceOpen(false)}
        subSkill={subSkill}
        lesson={activeLesson}
        moduleTitle={activeModule.title}
        language={preferredLanguage}
        learnerLevel={levelInfo.level}
        profile={profile}
        learningMemory={learningMemory}
      />
    </div>
  );
}
