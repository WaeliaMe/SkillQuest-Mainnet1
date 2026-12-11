import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  Code2,
  Compass,
  HelpCircle,
  Languages,
  Layers,
  Lock,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MoreHorizontal,
  Play,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Target,
  Volume2,
  VolumeX,
  X,
} from '@/src/components/ui/lucideIcons';
import { useSkillQuest } from '../../context/SkillQuestContext';
import { usePiUser } from '../../pi/PiAuth';
import {
  aiTutorService,
  buildLessonCurriculumBoard,
  buildLessonDefaultScenes,
  buildTutorContextSnapshot,
  TutorApiError,
} from '../../services/aiTutorService';
import {
  computeProgressiveRevealState,
  extractSpokenSentencePlan,
  getBoardVisualSteps,
  getSpeechLocale,
  isSpeechRecognitionSupported,
  unlockAudioPlayback,
  VoicePlaybackStatus,
} from '../../services/voiceTeacherService';
import type {
  CurriculumLesson,
  LearningBoardData,
  LearningLanguage,
  Lesson,
  LessonEvaluationResult,
  MentorChatMessage,
  StudioLearningMode,
  SubSkill,
  TeachingCycleStage,
  VideoLessonScene,
} from '../../types/skillquest';
import { SUPPORTED_LANGUAGES, translateTriOrMulti } from '../../lib/languages';
import { PythonCodeEditor } from '../curriculum/PythonCodeEditor';
import { XpProgressTrack } from '../gamification/XpProgressTrack';
import { KitCircularProgress } from '../ui/AssetKitPrimitives';
import { LanguageSelector } from '../ui/LanguageSelector';
import { SkillQuestLogo } from '../ui/SkillQuestLogo';
import { AiTeacherCharacter, TeacherCharacterState } from './AiTeacherCharacter';
import { SyncedSubtitleBar } from './SyncedSubtitleBar';
import { UiKitIcon, UiKitStarRating } from './UiKitIcon';
import { VideoSceneStage } from './VideoSceneStage';
import { stopAllVoiceAudio } from '../../services/voiceAudioEngine';
import { VoiceTeacherPlayer } from './VoiceTeacherPlayer';

interface LessonTheaterProps {
  subSkill: SubSkill;
  lesson: Lesson;
  moduleTitle: string;
  totalLessonsCount: number;
  nextLesson: Lesson | null;
  firstLinkedQuestId?: string;
  onExitToSyllabus: () => void;
  onSelectLesson: (lessonId: string) => void;
  curriculumCourseLessons?: Record<string, CurriculumLesson>;
  initialPracticeCodeByLesson?: Record<string, string>;
  onStructuredLessonPracticeSave?: (
    lessonId: string,
    score: number,
    feedback: string,
    code: string
  ) => Promise<void> | void;
  onStructuredLessonCompleted?: (
    lessonId: string,
    score?: number,
    feedback?: string,
    code?: string
  ) => Promise<void> | void;
  isCustomNextLessonUnlocked?: (lessonId: string) => boolean;
}

type TheaterPhase = 'explain' | 'practice';

const LEARNING_STEPS: {
  id: TeachingCycleStage;
  titles: Record<LearningLanguage, string>;
  subs: Record<LearningLanguage, string>;
}[] = [
  {
    id: 'understand',
    titles: {
      en: 'Understand',
      ar: 'الفهم الأساسي',
      fr: 'Comprendre',
      es: 'Comprender',
      de: 'Verstehen',
      tr: 'Anla',
    },
    subs: {
      en: 'Core mental model',
      ar: 'الفكرة الجوهرية للدرس',
      fr: 'Modèle mental clé',
      es: 'Modelo mental clave',
      de: 'Zentrales Denkmodell',
      tr: 'Temel zihinsel model',
    },
  },
  {
    id: 'explore',
    titles: {
      en: 'Explore',
      ar: 'الاستكشاف البصري',
      fr: 'Explorer',
      es: 'Explorar',
      de: 'Erkunden',
      tr: 'Keşfet',
    },
    subs: {
      en: 'Interactive scenes & visuals',
      ar: 'مشاهد ومخططات تفاعلية',
      fr: 'Scènes et schémas visuels',
      es: 'Escenas y diagramas interactivos',
      de: 'Interaktive Szenen & Grafiken',
      tr: 'Etkileşimli sahneler ve görseller',
    },
  },
  {
    id: 'practice',
    titles: {
      en: 'Practice',
      ar: 'التطبيق العملي',
      fr: 'Pratiquer',
      es: 'Practicar',
      de: 'Üben',
      tr: 'Uygula',
    },
    subs: {
      en: 'Hands-on exercise',
      ar: 'تنفيذ التمرين التطبيقي',
      fr: 'Exercice guidé',
      es: 'Ejercicio práctico',
      de: 'Praktische Übung',
      tr: 'Uygulamalı alıştırma',
    },
  },
  {
    id: 'evaluate',
    titles: {
      en: 'Evaluate',
      ar: 'التقييم الذكي',
      fr: 'Évaluer',
      es: 'Evaluar',
      de: 'Bewerten',
      tr: 'Değerlendir',
    },
    subs: {
      en: 'Check your understanding',
      ar: 'مراجعة الإجابة وكشف الفجوات',
      fr: 'Vérifier vos acquis',
      es: 'Comprueba tu comprensión',
      de: 'Verständnis prüfen',
      tr: 'Anlayışını kontrol et',
    },
  },
  {
    id: 'apply',
    titles: {
      en: 'Apply',
      ar: 'التثبيت والتوسع',
      fr: 'Appliquer',
      es: 'Aplicar',
      de: 'Anwenden',
      tr: 'Hayata Geçir',
    },
    subs: {
      en: 'Refine & real-world transfer',
      ar: 'تطبيق عملي متقدم',
      fr: 'Cas concret réel',
      es: 'Aplicación práctica real',
      de: 'Verfeinern & Praxistransfer',
      tr: 'Geliştir ve gerçek hayata aktar',
    },
  },
  {
    id: 'reflect',
    titles: {
      en: 'Reflect',
      ar: 'الإتمام والانتقال',
      fr: 'Réfléchir',
      es: 'Reflexionar',
      de: 'Reflektieren',
      tr: 'Yansıt',
    },
    subs: {
      en: 'Key takeaways & next step',
      ar: 'الخلاصة وفتح الدرس التالي',
      fr: 'Bilan et suite',
      es: 'Conclusiones y siguiente paso',
      de: 'Kernaussagen & nächster Schritt',
      tr: 'Temel çıkarımlar ve sonraki adım',
    },
  },
];

function getStepOrderIndex(stage: TeachingCycleStage): number {
  if (stage === 'improve') return 3;
  const idx = LEARNING_STEPS.findIndex((s) => s.id === stage);
  return idx >= 0 ? idx : 0;
}

const DEFAULT_MIC_LEVELS = [0.28, 0.55, 0.85, 0.48, 0.92, 0.64, 0.78, 0.42, 0.68, 0.34];

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export function LessonTheater({
  subSkill,
  lesson,
  moduleTitle,
  totalLessonsCount,
  nextLesson,
  firstLinkedQuestId,
  onExitToSyllabus,
  onSelectLesson,
  curriculumCourseLessons,
  initialPracticeCodeByLesson,
  onStructuredLessonPracticeSave,
  onStructuredLessonCompleted,
  isCustomNextLessonUnlocked,
}: LessonTheaterProps) {
  const {
    profile,
    levelInfo,
    learningMemory,
    preferredLanguage,
    setPreferredLanguage,
    isSubscribed,
    isProSubscribed,
    isLessonAccessible,
    applyTutorMemoryUpdate,
    completeLesson,
    saveLessonSessionProgress,
    saveLessonEvaluationScore,
    navigate,
    openAiStudio,
    showToast,
  } = useSkillQuest();
  const { adsSupported, showInterstitialAd } = usePiUser();

  const isAr = preferredLanguage === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  const t = useCallback(
    <T,>(map: { en: T; ar: T; fr: T; es: T; de: T; tr: T }) =>
      translateTriOrMulti(preferredLanguage, map),
    [preferredLanguage]
  );

  const completedSet = useMemo(
    () => new Set(profile.completedLessonIds ?? []),
    [profile.completedLessonIds]
  );
  const isLessonCompleted = completedSet.has(lesson.id);

  const [phase, setPhase] = useState<TheaterPhase>('explain');
  const [cycleStage, setCycleStage] = useState<TeachingCycleStage>('understand');
  const [messages, setMessages] = useState<MentorChatMessage[]>([]);
  const [activeBeatIndex, setActiveBeatIndex] = useState(0);
  const [activeSceneIndex, setActiveSceneIndex] = useState<number>(() =>
    Math.max(0, profile.lessonSessionProgress?.[lesson.id] ?? 0)
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [inputValue, setInputValue] = useState('');

  // Floating Drawers (keeps main stage clean & full-width)
  const [askDrawerOpen, setAskDrawerOpen] = useState(false);
  const [toolsDrawerOpen, setToolsDrawerOpen] = useState(false);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const [introResolved, setIntroResolved] = useState(false);
  const [isSlideReady, setIsSlideReady] = useState(false);
  const [extraContinuationScenes, setExtraContinuationScenes] = useState<VideoLessonScene[]>([]);
  const [isAppendingScenes, setIsAppendingScenes] = useState(false);

  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const askInputRef = useRef<HTMLInputElement | null>(null);
  const autoAdvanceTimerRef = useRef<number | null>(null);

  const clearAutoAdvanceTimer = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, []);

  // Voice, Subtitle, Progressive Reveal & Character sync state
  const [autoVoice, setAutoVoice] = useState(true);
  const [autoPlayNonce, setAutoPlayNonce] = useState(1);
  const [voiceStatus, setVoiceStatus] = useState<VoicePlaybackStatus>('idle');
  const [activeWordIndex, setActiveWordIndex] = useState(-1);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState(-1);
  const [spokenSentenceCount, setSpokenSentenceCount] = useState(0);
  const [spokenSentencesList, setSpokenSentencesList] = useState<string[]>([]);
  const [playbackRatio, setPlaybackRatio] = useState(0);
  const [hasFinishedPlayback, setHasFinishedPlayback] = useState(false);
  const [revealAllOverride, setRevealAllOverride] = useState(false);
  const [fullScriptOpen, setFullScriptOpen] = useState(false);
  const [jumpWordReq, setJumpWordReq] = useState<{ wordIndex: number; nonce: number } | null>(
    null
  );
  const [activeInspectLabel, setActiveInspectLabel] = useState<string | null>(null);
  const [diagramCycleIdx, setDiagramCycleIdx] = useState(0);

  // Viewport theater fullscreen state (zero browser dark bottom overlay bars)
  const visualStageRef = useRef<HTMLElement | null>(null);
  const [isCssFullscreen, setIsCssFullscreen] = useState(false);
  const isFullscreenActive = isCssFullscreen;

  // Voice Microphone Question (SpeechRecognition + MediaRecorder -> Gemini Transcribe fallback)
  const [isMicListening, setIsMicListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [micWaveLevels, setMicWaveLevels] = useState<number[]>(DEFAULT_MIC_LEVELS);
  const recognitionRef = useRef<{ stop?: () => void; abort?: () => void } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<BlobPart[]>([]);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micAudioCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number | null>(null);
  const speechRecSupported = isSpeechRecognitionSupported();

  // Practice, Quiz & Evaluation Gate state
  const activeCurriculumLesson = curriculumCourseLessons?.[lesson.id] ?? null;
  const [checkedSteps, setCheckedSteps] = useState<number[]>([]);
  const [showExerciseHint, setShowExerciseHint] = useState(false);
  const [practiceNotes, setPracticeNotes] = useState('');
  const [pythonCode, setPythonCode] = useState('');
  const [selectedQuizOption, setSelectedQuizOption] = useState<number | null>(null);
  const [quizChecked, setQuizChecked] = useState(false);
  const [multiQuizAnswers, setMultiQuizAnswers] = useState<Record<number, number>>({});
  const [multiQuizChecked, setMultiQuizChecked] = useState(false);
  const [tutorAvailable, setTutorAvailable] = useState(false);
  const [evalLoading, setEvalLoading] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [evalResult, setEvalResult] = useState<LessonEvaluationResult | null>(null);

  const initKeyRef = useRef<string | null>(null);

  const curriculumBoard = useMemo(
    () => buildLessonCurriculumBoard(subSkill, lesson, preferredLanguage),
    [lesson, preferredLanguage, subSkill]
  );

  const defaultScenes = useMemo(
    () => buildLessonDefaultScenes(subSkill, lesson, preferredLanguage),
    [lesson, preferredLanguage, subSkill]
  );

  const assistantMessages = useMemo(
    () => messages.filter((m) => m.role === 'assistant'),
    [messages]
  );

  const activeAssistantMsg =
    assistantMessages[Math.min(activeBeatIndex, Math.max(0, assistantMessages.length - 1))] ??
    null;

  const activeVisualBoard: LearningBoardData = useMemo(() => {
    if (activeAssistantMsg?.shouldShowVisual !== false && activeAssistantMsg?.boardContent) {
      return activeAssistantMsg.boardContent;
    }
    for (let i = Math.min(activeBeatIndex, assistantMessages.length - 1); i >= 0; i -= 1) {
      const m = assistantMessages[i];
      if (m.shouldShowVisual !== false && m.boardContent) {
        return m.boardContent;
      }
    }
    return curriculumBoard;
  }, [activeAssistantMsg, activeBeatIndex, assistantMessages, curriculumBoard]);

  const baseScenes: VideoLessonScene[] = useMemo(() => {
    const msgScenes = activeAssistantMsg?.scenes ?? activeVisualBoard.scenes;
    if (msgScenes && msgScenes.length > 0) return msgScenes;
    return defaultScenes;
  }, [activeAssistantMsg?.scenes, activeVisualBoard.scenes, defaultScenes]);

  const activeScenes: VideoLessonScene[] = useMemo(() => {
    if (extraContinuationScenes.length === 0) return baseScenes.slice(0, 100);
    return [...baseScenes, ...extraContinuationScenes].slice(0, 100);
  }, [baseScenes, extraContinuationScenes]);

  const activeScene =
    activeScenes[Math.max(0, Math.min(activeScenes.length - 1, activeSceneIndex))] ??
    activeScenes[0];
  const nextScene = activeScenes[activeSceneIndex + 1] ?? null;

  const spokenSceneText = activeScene?.narration || activeAssistantMsg?.content || lesson.conceptSummary;
  const fullScriptMarkdown = activeAssistantMsg?.content || lesson.conceptSummary;
  const isLiveVisual = activeVisualBoard !== curriculumBoard;

  const prevBeatRef = useRef<{ msgId: string | null; beatIdx: number }>({
    msgId: null,
    beatIdx: 0,
  });

  useEffect(() => {
    const prev = prevBeatRef.current;
    const nextMsgId = activeAssistantMsg?.id ?? null;
    const isInitialIntroHydration = prev.msgId === null && nextMsgId !== null && activeBeatIndex === 0;
    prevBeatRef.current = { msgId: nextMsgId, beatIdx: activeBeatIndex };

    if (isInitialIntroHydration) {
      // Clamp resumed session index smoothly without wiping it back to Session 1
      setActiveSceneIndex((cur) => Math.max(0, Math.min(cur, Math.max(0, baseScenes.length - 1))));
    } else if (prev.msgId !== nextMsgId || prev.beatIdx !== activeBeatIndex) {
      setActiveSceneIndex(0);
      setExtraContinuationScenes([]);
    }

    setIsSlideReady(false);
    setPlaybackRatio(0);
    setActiveSentenceIdx(-1);
    setActiveWordIndex(-1);
    setHasFinishedPlayback(false);
    setRevealAllOverride(false);
    setActiveInspectLabel(null);
  }, [activeAssistantMsg?.id, activeBeatIndex, baseScenes.length]);

  useEffect(() => {
    setPlaybackRatio(0);
    setActiveSentenceIdx(-1);
    setActiveWordIndex(-1);
    setHasFinishedPlayback(false);
    setRevealAllOverride(false);
  }, [activeSceneIndex]);

  useEffect(() => {
    saveLessonSessionProgress(subSkill.id, lesson.id, activeSceneIndex);
  }, [activeSceneIndex, lesson.id, saveLessonSessionProgress, subSkill.id]);

  const visualSteps = useMemo(
    () => getBoardVisualSteps(activeVisualBoard, preferredLanguage),
    [activeVisualBoard, preferredLanguage]
  );

  const sceneSentencePlan = useMemo(
    () => extractSpokenSentencePlan(spokenSceneText),
    [spokenSceneText]
  );

  const totalSentencesForScene = sceneSentencePlan.length;

  const activeSentenceText = useMemo(() => {
    if (activeSentenceIdx >= 0 && spokenSentencesList[activeSentenceIdx]) {
      return spokenSentencesList[activeSentenceIdx];
    }
    if (activeSentenceIdx >= 0 && sceneSentencePlan[activeSentenceIdx]?.text) {
      return sceneSentencePlan[activeSentenceIdx].text;
    }
    return sceneSentencePlan[0]?.text || activeScene?.narration || '';
  }, [activeScene?.narration, activeSentenceIdx, sceneSentencePlan, spokenSentencesList]);

  const effectiveRevealAll =
    revealAllOverride ||
    (!autoVoice && voiceStatus === 'idle' && playbackRatio <= 0 && !hasFinishedPlayback);

  const progressiveState = useMemo(
    () =>
      computeProgressiveRevealState({
        totalItems: visualSteps.length,
        activeSentenceIndex: activeSentenceIdx,
        totalSentences: spokenSentenceCount > 0 ? spokenSentenceCount : totalSentencesForScene,
        playbackProgressRatio: playbackRatio,
        playbackStatus: voiceStatus,
        hasFinishedPlayback,
        revealAllOverride: effectiveRevealAll,
      }),
    [
      activeSentenceIdx,
      effectiveRevealAll,
      hasFinishedPlayback,
      playbackRatio,
      spokenSentenceCount,
      totalSentencesForScene,
      visualSteps.length,
      voiceStatus,
    ]
  );

  const pointingTarget = useMemo(() => {
    if (activeInspectLabel) return activeInspectLabel;
    if (progressiveState.activeIndex >= 0 && visualSteps[progressiveState.activeIndex]) {
      return visualSteps[progressiveState.activeIndex].label;
    }
    return activeScene?.keyword || null;
  }, [activeInspectLabel, activeScene?.keyword, progressiveState.activeIndex, visualSteps]);

  const characterCalloutText = useMemo(() => {
    if (isMicListening) {
      return t({
        en: "I'm listening to your question...",
        ar: 'أنا أستمع لسؤالك الآن...',
        fr: 'Je vous écoute attentivement...',
        es: 'Estoy escuchando tu pregunta...',
        de: 'Ich höre deiner Frage zu...',
        tr: 'Sorunu dinliyorum...',
      });
    }
    if (isTranscribing) {
      return t({
        en: 'Understanding your voice...',
        ar: 'جاري فهم رسالتك الصوتية...',
        fr: 'Analyse de votre message vocal...',
        es: 'Procesando tu voz...',
        de: 'Deine Sprache wird verarbeitet...',
        tr: 'Sesin çözümleniyor...',
      });
    }
    if (isLoading || evalLoading) {
      return t({
        en: 'Preparing next visual scenes...',
        ar: 'أجهّز المشاهد والشرح التفاعلي...',
        fr: 'Préparation des scènes visuelles...',
        es: 'Preparando las próximas escenas visuales...',
        de: 'Nächste visuelle Szenen werden vorbereitet...',
        tr: 'Sonraki görsel sahneler hazırlanıyor...',
      });
    }
    if (evalResult?.passed) {
      return t({
        en: 'Awesome mastery! Ready for the next lesson.',
        ar: 'أحسنت! يمكنك الآن الانتقال للدرس التالي.',
        fr: 'Bravo ! Votre maîtrise est validée.',
        es: '¡Excelente dominio! Listo para la siguiente lección.',
        de: 'Hervorragend gemeistert! Bereit für die nächste Lektion.',
        tr: 'Harika hakimiyet! Sonraki derse hazırsın.',
      });
    }
    if (evalResult && !evalResult.passed) {
      return t({
        en: "Let's clarify that step together and retry.",
        ar: 'لنراجع هذه النقطة معاً ثم نعيد المحاولة.',
        fr: 'Revoyons ce point ensemble.',
        es: 'Aclaremos ese paso juntos e intentemos de nuevo.',
        de: 'Lass uns diesen Schritt gemeinsam klären und es erneut versuchen.',
        tr: 'Bu adımı birlikte netleştirip tekrar deneyelim.',
      });
    }
    if (activeScene?.title) {
      return activeScene.title;
    }
    return lesson.title;
  }, [
    activeScene?.title,
    evalLoading,
    evalResult,
    isLoading,
    isMicListening,
    isTranscribing,
    lesson.title,
    t,
  ]);

  const teacherState: TeacherCharacterState = useMemo(() => {
    if (isMicListening) return 'listening';
    if (isLoading || evalLoading || isTranscribing) return 'thinking';
    if (evalResult?.passed || cycleStage === 'reflect') return 'celebrating';
    if (evalResult && !evalResult.passed) return 'correcting';
    if (voiceStatus === 'playing') {
      return pointingTarget ? 'pointing' : 'speaking';
    }
    if (activeInspectLabel) return 'explaining';
    if (isLiveVisual && phase === 'explain') return 'pointing';
    return 'idle';
  }, [
    activeInspectLabel,
    cycleStage,
    evalLoading,
    evalResult,
    isLiveVisual,
    isLoading,
    isMicListening,
    isTranscribing,
    phase,
    pointingTarget,
    voiceStatus,
  ]);

  const lessonProgressPct = Math.round((lesson.order / Math.max(1, totalLessonsCount)) * 100);

  // Escape & outside-click dismissal for menus/drawers/CSS theater fullscreen
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (moreActionsOpen) {
        setMoreActionsOpen(false);
        return;
      }
      if (askDrawerOpen) {
        setAskDrawerOpen(false);
        return;
      }
      if (toolsDrawerOpen) {
        setToolsDrawerOpen(false);
        return;
      }
      if (isCssFullscreen) {
        setIsCssFullscreen(false);
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (
        moreActionsOpen &&
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target as Node)
      ) {
        setMoreActionsOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [askDrawerOpen, isCssFullscreen, moreActionsOpen, toolsDrawerOpen]);

  useEffect(() => {
    if (!askDrawerOpen) return;
    const timer = window.setTimeout(() => {
      askInputRef.current?.focus();
    }, 50);
    return () => window.clearTimeout(timer);
  }, [askDrawerOpen]);

  const handleToggleFullscreen = useCallback(() => {
    setIsCssFullscreen((prev) => !prev);
  }, []);

  const stopMicAnalyser = useCallback(() => {
    if (micRafRef.current !== null) {
      window.cancelAnimationFrame(micRafRef.current);
      micRafRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }
    if (micAudioCtxRef.current) {
      void micAudioCtxRef.current.close().catch(() => undefined);
      micAudioCtxRef.current = null;
    }
    setMicWaveLevels(DEFAULT_MIC_LEVELS);
  }, []);

  const stopMicIfActive = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop?.();
      } catch {
        // Ignore cleanup errors
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    stopMicAnalyser();
    setIsMicListening(false);
  }, [stopMicAnalyser]);

  useEffect(() => {
    return () => {
      clearAutoAdvanceTimer();
      stopMicIfActive();
      stopAllVoiceAudio(false);
    };
  }, [clearAutoAdvanceTimer, stopMicIfActive]);

  useEffect(() => {
    return () => {
      stopAllVoiceAudio(false);
    };
  }, [lesson.id]);

  const handleExitToSyllabus = useCallback(() => {
    clearAutoAdvanceTimer();
    stopMicIfActive();
    stopAllVoiceAudio(true);
    onExitToSyllabus();
  }, [clearAutoAdvanceTimer, onExitToSyllabus, stopMicIfActive]);

  useEffect(() => {
    if (phase !== 'explain') {
      stopAllVoiceAudio(false);
    }
    if (!autoVoice || phase !== 'explain') {
      clearAutoAdvanceTimer();
    }
  }, [autoVoice, clearAutoAdvanceTimer, phase]);

  const startLiveMicWaveformFromStream = useCallback((stream: MediaStream) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      micAudioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 32;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!micAudioCtxRef.current) return;
        analyser.getByteFrequencyData(dataArray);
        const bars = Array.from({ length: 10 }, (_, idx) => {
          const val = dataArray[idx % dataArray.length] ?? 40;
          return Math.max(0.22, Math.min(1, val / 180));
        });
        setMicWaveLevels(bars);
        micRafRef.current = window.requestAnimationFrame(tick);
      };
      micRafRef.current = window.requestAnimationFrame(tick);
    } catch {
      // Animated waveform fallback
    }
  }, []);

  const sendToTeacher = useCallback(
    async (
      promptText: string,
      mode: StudioLearningMode,
      options?: { isAutoIntro?: boolean; langOverride?: LearningLanguage }
    ) => {
      const trimmed = promptText.trim();
      if (!trimmed) return;

      const lang = options?.langOverride ?? preferredLanguage;
      clearAutoAdvanceTimer();
      setErrorBanner(null);
      setActiveWordIndex(-1);
      setMicNotice(null);

      const userMsg: MentorChatMessage | null = options?.isAutoIntro
        ? null
        : {
            id: `u-${Date.now()}`,
            role: 'user',
            content: trimmed,
            mode,
            timestamp: new Date().toISOString(),
          };

      const historySnapshot = userMsg ? [...messages, userMsg] : [...messages];
      if (userMsg) {
        setMessages(historySnapshot);
        setInputValue('');
      }
      setIsLoading(true);

      try {
        const snapshot = buildTutorContextSnapshot({
          profile,
          learnerLevel: levelInfo.level,
          subSkill,
          lesson,
          moduleTitle,
          learnerNotes: practiceNotes,
          language: lang,
        });

        const response = await aiTutorService.requestStudioGuidance({
          mode,
          message: trimmed,
          language: lang,
          context: snapshot,
          learningMemory,
          history: historySnapshot.slice(-6).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        });

        setCycleStage(response.cycleStage);

        if (response.memoryUpdate) {
          applyTutorMemoryUpdate({
            understoodTopic: response.memoryUpdate.understoodTopic,
            gapTopic: response.memoryUpdate.gapTopic,
            recommendedNext: response.memoryUpdate.recommendedNext,
          });
        }

        const assistantMsg: MentorChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: response.reply,
          mode,
          cycleStage: response.cycleStage,
          hint: response.hint,
          boardContent: response.boardContent,
          scenes: response.scenes,
          shouldShowVisual: response.shouldShowVisual,
          suggestedPrompts: response.suggestedPrompts,
          timestamp: new Date().toISOString(),
        };

        setMessages((prev) => {
          const next = [...prev, assistantMsg];
          const nextAssistantsCount = next.filter((m) => m.role === 'assistant').length;
          setActiveBeatIndex(Math.max(0, nextAssistantsCount - 1));
          return next;
        });
        if (!options?.isAutoIntro) {
          setActiveSceneIndex(0);
        } else {
          const maxIdx = Math.max(0, (response.scenes?.length ?? 1) - 1);
          setActiveSceneIndex((prev) => Math.max(0, Math.min(prev, maxIdx)));
        }
        setAutoPlayNonce((n) => n + 1);
      } catch (err: unknown) {
        if (err instanceof TutorApiError) {
          setErrorBanner(err.message);
        } else {
          setErrorBanner(
            translateTriOrMulti(lang, {
              en: 'Unable to reach the AI Mentor service right now.',
              ar: 'تعذّر الاتصال بالمدرّس الذكي حالياً.',
              fr: 'Impossible de joindre le Professeur IA pour le moment.',
              es: 'No se pudo conectar con el Profesor IA en este momento.',
              de: 'Der KI-Lehrer ist momentan nicht erreichbar.',
              tr: 'Şu anda Yapay Zeka Öğretmenine ulaşılamıyor.',
            })
          );
        }
      } finally {
        setIsLoading(false);
        if (options?.isAutoIntro) {
          setIntroResolved(true);
        }
      }
    },
    [
      applyTutorMemoryUpdate,
      clearAutoAdvanceTimer,
      learningMemory,
      lesson,
      levelInfo.level,
      messages,
      moduleTitle,
      practiceNotes,
      preferredLanguage,
      profile,
      subSkill,
    ]
  );

  const prevLessonIdRef = useRef<string | null>(null);

  // Automatically greet and start video-style teaching when entering a lesson or switching language
  useEffect(() => {
    const key = `${lesson.id}::${preferredLanguage}`;
    if (initKeyRef.current === key) return;
    initKeyRef.current = key;

    const switchedLesson = prevLessonIdRef.current !== lesson.id;
    prevLessonIdRef.current = lesson.id;

    stopMicIfActive();
    setPhase('explain');
    setCycleStage('understand');
    setMessages([]);
    prevBeatRef.current = { msgId: null, beatIdx: 0 };
    setExtraContinuationScenes([]);
    setIntroResolved(false);
    setIsSlideReady(false);
    setAskDrawerOpen(false);
    setMoreActionsOpen(false);
    setActiveBeatIndex(0);
    if (switchedLesson) {
      const savedIdx = Math.max(0, profile.lessonSessionProgress?.[lesson.id] ?? 0);
      setActiveSceneIndex(savedIdx);
    }
    setErrorBanner(null);
    setActiveWordIndex(-1);
    setActiveSentenceIdx(-1);
    setPlaybackRatio(0);
    setHasFinishedPlayback(false);
    setRevealAllOverride(false);
    setFullScriptOpen(false);
    setActiveInspectLabel(null);
    setCheckedSteps([]);
    setShowExerciseHint(false);
    const initialCode =
      initialPracticeCodeByLesson?.[lesson.id] ??
      curriculumCourseLessons?.[lesson.id]?.exercise.starterCode ??
      '';
    setPythonCode(initialCode);
    setPracticeNotes(initialCode);
    setSelectedQuizOption(null);
    setQuizChecked(false);
    setMultiQuizAnswers({});
    setMultiQuizChecked(false);
    setEvalResult(null);
    setEvalError(null);

    let cancelled = false;
    void aiTutorService
      .checkStatus()
      .then((info) => {
        if (cancelled) return;
        setTutorAvailable(Boolean(info.available));
        if (info.available) {
          const firstName = profile.displayName.split(' ')[0] || 'Learner';
          const introPrompt = translateTriOrMulti(preferredLanguage, {
            en: `Welcome ${firstName} to Lesson ${lesson.order}: "${lesson.title}" in ${subSkill.name} (${moduleTitle}), structured into progressive explainer video scenes with clear visual diagrams.`,
            ar: `رحّب بالمتعلم ${firstName} في الدرس ${lesson.order}: "${lesson.title}" ضمن مهارة ${subSkill.name} (${moduleTitle})، وقسّم الشرح إلى مشاهد فيديو تعليمية متسلسلة مع رسوم ومخطط بصري واضح.`,
            fr: `Souhaite la bienvenue à ${firstName} dans la leçon ${lesson.order} : « ${lesson.title} » (${subSkill.name}), et structure l’explication en scènes vidéo progressives avec schéma visuel.`,
            es: `Da la bienvenida a ${firstName} a la lección ${lesson.order}: "${lesson.title}" en ${subSkill.name} (${moduleTitle}), estructurada en escenas explicativas progresivas con diagramas visuales claros.`,
            de: `Begrüße ${firstName} zu Lektion ${lesson.order}: "${lesson.title}" in ${subSkill.name} (${moduleTitle}), gegliedert in fortschreitende Erklärszenen mit klaren visuellen Diagrammen.`,
            tr: `${firstName} kullanıcısını ${subSkill.name} (${moduleTitle}) içindeki Ders ${lesson.order}: "${lesson.title}" dersine karşıla ve açıklamayı net görsel diyagramlarla aşamalı sahnelere böl.`,
          });
          void sendToTeacher(introPrompt, 'introduce-lesson', {
            isAutoIntro: true,
            langOverride: preferredLanguage,
          });
        } else {
          setIntroResolved(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIntroResolved(true);
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id, preferredLanguage]);

  const handleToggleMic = async () => {
    setMicNotice(null);
    unlockAudioPlayback();

    if (isMicListening) {
      stopMicIfActive();
      return;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }

    // Prefer native live SpeechRecognition when available, with MediaRecorder + Gemini Transcribe fallback
    if (speechRecSupported) {
      const win = window as unknown as {
        SpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          maxAlternatives: number;
          onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
          onerror: ((ev: { error?: string }) => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
        webkitSpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          maxAlternatives: number;
          onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
          onerror: ((ev: { error?: string }) => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
      };

      const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (RecognitionCtor) {
        try {
          const recognition = new RecognitionCtor();
          recognition.lang = getSpeechLocale(preferredLanguage);
          recognition.interimResults = true;
          recognition.maxAlternatives = 1;

          let latestTranscript = '';
          recognition.onresult = (ev) => {
            const parts: string[] = [];
            for (let i = 0; i < ev.results.length; i += 1) {
              parts.push(ev.results[i][0]?.transcript || '');
            }
            latestTranscript = parts.join(' ').trim();
            if (latestTranscript) {
              setInputValue(latestTranscript);
            }
          };

          recognition.onerror = (ev) => {
            stopMicAnalyser();
            setIsMicListening(false);
            recognitionRef.current = null;
            if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
              setMicNotice(
                t({
                  en: 'Microphone permission denied. Allow mic access or type your question.',
                  ar: 'يرجى السماح بصلاحية الميكروفون للتحدث مع المدرس.',
                  fr: 'Accès au microphone refusé.',
                  es: 'Permiso de micrófono denegado. Permite el acceso o escribe tu pregunta.',
                  de: 'Mikrofonzugriff verweigert. Bitte erlauben oder Frage eintippen.',
                  tr: 'Mikrofon izni reddedildi. Erişime izin verin veya sorunuzu yazın.',
                })
              );
            } else if (ev.error && ev.error !== 'aborted') {
              setMicNotice(
                t({
                  en: 'Could not hear clearly. Try speaking again or type your question.',
                  ar: 'لم يتم التقاط صوت واضح. جرّب مجدداً أو اكتب سؤالك.',
                  fr: 'Audio peu clair. Réessayez ou tapez votre question.',
                  es: 'No se escuchó con claridad. Habla de nuevo o escribe tu pregunta.',
                  de: 'Audio unklar. Bitte erneut sprechen oder Frage eintippen.',
                  tr: 'Net duyulamadı. Tekrar konuşun veya sorunuzu yazın.',
                })
              );
            }
          };

          recognition.onend = () => {
            stopMicAnalyser();
            setIsMicListening(false);
            recognitionRef.current = null;
            const spoken = latestTranscript.trim();
            if (spoken.length >= 2) {
              void sendToTeacher(spoken, 'teach-me');
            }
          };

          recognitionRef.current = recognition;
          setIsMicListening(true);
          recognition.start();

          if (navigator.mediaDevices?.getUserMedia) {
            void navigator.mediaDevices
              .getUserMedia({ audio: true })
              .then((stream) => {
                micStreamRef.current = stream;
                startLiveMicWaveformFromStream(stream);
              })
              .catch(() => undefined);
          }
          return;
        } catch {
          // Fall through to MediaRecorder + Gemini Transcribe
        }
      }
    }

    // MediaRecorder + server-side gemini-3.5-transcribe fallback
    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== 'undefined'
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = stream;
        startLiveMicWaveformFromStream(stream);
        mediaChunksRef.current = [];

        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            mediaChunksRef.current.push(ev.data);
          }
        };
        recorder.onstop = async () => {
          const blob = new Blob(mediaChunksRef.current, {
            type: recorder.mimeType || 'audio/webm',
          });
          mediaChunksRef.current = [];
          stopMicAnalyser();
          setIsMicListening(false);

          if (blob.size < 400) return;
          setIsTranscribing(true);
          try {
            const base64 = await blobToBase64(blob);
            const res = await aiTutorService.transcribeAudio({
              audioBase64: base64,
              mimeType: blob.type || 'audio/webm',
              language: preferredLanguage,
            });
            if (res.transcript.trim()) {
              setInputValue(res.transcript.trim());
              void sendToTeacher(res.transcript.trim(), 'teach-me');
            }
          } catch {
            setMicNotice(
              t({
                en: 'Could not transcribe voice clip. Try typing your question.',
                ar: 'تعذّر تحويل الصوت إلى نص. يمكنك كتابة سؤالك أدناه.',
                fr: 'Transcription impossible. Saisissez votre question ci-dessous.',
                es: 'No se pudo transcribir el audio. Escribe tu pregunta abajo.',
                de: 'Sprachaufnahme konnte nicht transkribiert werden. Frage unten eintippen.',
                tr: 'Ses kaydı yazıya dökülemedi. Sorunuzu aşağıya yazın.',
              })
            );
          } finally {
            setIsTranscribing(false);
          }
        };

        setIsMicListening(true);
        recorder.start();
        return;
      } catch {
        stopMicAnalyser();
      }
    }

    setMicNotice(
      t({
        en: 'Microphone is unavailable in this browser — type your question below.',
        ar: 'الميكروفون غير متاح في هذا المتصفح — يمكنك كتابة سؤالك أدناه.',
        fr: 'Le microphone n’est pas disponible — saisissez votre question ci-dessous.',
        es: 'El micrófono no está disponible en este navegador — escribe tu pregunta abajo.',
        de: 'Mikrofon in diesem Browser nicht verfügbar — Frage unten eintippen.',
        tr: 'Bu tarayıcıda mikrofon kullanılamıyor — sorunuzu aşağıya yazın.',
      })
    );
  };

  const handleSelectScene = useCallback(
    (idx: number) => {
      clearAutoAdvanceTimer();
      unlockAudioPlayback();
      setIsSlideReady(false);
      setActiveSceneIndex(idx);
      setAutoPlayNonce((n) => n + 1);
    },
    [clearAutoAdvanceTimer]
  );

  const handleLoadMoreSessions = useCallback(async () => {
    if (isAppendingScenes || isLoading || activeScenes.length >= 100) return;
    const remainingCapacity = 100 - activeScenes.length;
    if (remainingCapacity <= 0) return;

    setIsAppendingScenes(true);
    setErrorBanner(null);
    const startNumber = activeScenes.length + 1;
    const coveredTitles = activeScenes
      .slice(-8)
      .map((s) => s.title)
      .join(' | ');

    try {
      const snapshot = buildTutorContextSnapshot({
        profile,
        learnerLevel: levelInfo.level,
        subSkill,
        lesson,
        moduleTitle,
        learnerNotes: practiceNotes,
        language: preferredLanguage,
      });

      const continuationPrompt = t({
        en: `Continue teaching "${lesson.title}" with deeper sequential interactive sessions starting at Session ${startNumber} (generate 8-12 thorough new explainer scenes, NOT repeating earlier steps: ${coveredTitles}). Go deeper into practical patterns, subtle rules, examples, edge cases, and mastery drills.`,
        ar: `أكمل شرح درس "${lesson.title}" بجلسات تعليمية جديدة متعمقة تبدأ من الجلسة رقم ${startNumber} (أنشئ من 8 إلى 12 مشهداً تعليمياً مفصلاً دون تكرار ما سبق: ${coveredTitles}). تعمّق في القواعد الدقيقة والأمثلة التطبيقية والأخطاء الشائعة والتدريب التدريجي.`,
        fr: `Poursuis la leçon « ${lesson.title} » avec 8 à 12 nouvelles scènes approfondies à partir de la session ${startNumber} sans répéter (${coveredTitles}).`,
        es: `Continúa la lección "${lesson.title}" con 8 a 12 nuevas sesiones detalladas desde la sesión ${startNumber} sin repetir (${coveredTitles}).`,
        de: `Setze Lektion „${lesson.title}“ mit 8–12 neuen tiefgehenden Einheiten ab Einheit ${startNumber} fort ohne Wiederholung (${coveredTitles}).`,
        tr: `"${lesson.title}" dersini ${startNumber}. oturumdan itibaren tekrar etmeden 8-12 derinleştirici oturumla sürdür (${coveredTitles}).`,
      });

      const response = await aiTutorService.requestStudioGuidance({
        mode: 'teach-me',
        message: continuationPrompt,
        language: preferredLanguage,
        context: snapshot,
        learningMemory,
        history: messages.slice(-4).map((m) => ({ role: m.role, content: m.content })),
      });

      const newScenes = (response.scenes ?? [])
        .slice(0, remainingCapacity)
        .map((sc, idx) => ({
          ...sc,
          id: `${lesson.id}-cont-${startNumber + idx}-${Date.now()}`,
        }));

      if (newScenes.length > 0) {
        setExtraContinuationScenes((prev) => [...prev, ...newScenes].slice(0, 100));
        setActiveSceneIndex(activeScenes.length);
        setAutoPlayNonce((n) => n + 1);
      }
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof TutorApiError
          ? err.message
          : t({
              en: 'Could not load extra sessions right now.',
              ar: 'تعذّر إضافة جلسات إضافية حالياً.',
              fr: 'Impossible de charger plus de sessions.',
              es: 'No se pudieron cargar más sesiones ahora.',
              de: 'Weitere Einheiten konnten nicht geladen werden.',
              tr: 'Ek oturumlar şu anda yüklenemedi.',
            })
      );
    } finally {
      setIsAppendingScenes(false);
    }
  }, [
    activeScenes,
    isAppendingScenes,
    isLoading,
    learningMemory,
    lesson,
    levelInfo.level,
    messages,
    moduleTitle,
    practiceNotes,
    preferredLanguage,
    profile,
    subSkill,
    t,
  ]);

  const handleUnderstoodNextScene = useCallback(() => {
    clearAutoAdvanceTimer();
    unlockAudioPlayback();
    if (activeSceneIndex + 1 < activeScenes.length) {
      setCycleStage('explore');
      setIsSlideReady(false);
      setActiveSceneIndex((prev) => prev + 1);
      setAutoPlayNonce((n) => n + 1);
    } else {
      setCycleStage('practice');
      setPhase('practice');
    }
  }, [activeSceneIndex, activeScenes.length, clearAutoAdvanceTimer]);

  const handleSceneAudioFinished = useCallback(() => {
    setPlaybackRatio(1);
    setHasFinishedPlayback(true);
    clearAutoAdvanceTimer();
    // Auto-advance strictly after current scene narration finishes cleanly in explain mode
    if (autoVoice && phase === 'explain' && activeSceneIndex + 1 < activeScenes.length) {
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        autoAdvanceTimerRef.current = null;
        setCycleStage('explore');
        setIsSlideReady(false);
        setActiveSceneIndex((prev) =>
          prev + 1 < activeScenes.length ? prev + 1 : prev
        );
        setAutoPlayNonce((n) => n + 1);
      }, 650);
    }
  }, [activeSceneIndex, activeScenes.length, autoVoice, clearAutoAdvanceTimer, phase]);

  const handleInspectVisualElement = (label: string, detail?: string) => {
    setActiveInspectLabel(label);
    const prompt = t({
      en: `Zoom in and explain "${label}"${detail ? ` (${detail})` : ''} from this diagram with a clear practical example.`,
      ar: `اشرح لي العنصر "${label}"${detail ? ` (${detail})` : ''} في هذا المخطط بمثال عملي مبسط.`,
      fr: `Zoome sur « ${label} »${detail ? ` (${detail})` : ''} dans ce schéma et explique-le avec un exemple concret.`,
      es: `Profundiza y explica "${label}"${detail ? ` (${detail})` : ''} de este diagrama con un ejemplo práctico claro.`,
      de: `Erkläre „${label}“${detail ? ` (${detail})` : ''} aus diesem Diagramm anhand eines klaren Praxisbeispiels.`,
      tr: `Bu şemadaki "${label}"${detail ? ` (${detail})` : ''} öğesini net bir pratik örnekle açıkla.`,
    });
    void sendToTeacher(prompt, 'explain-this');
  };

  const handleCycleAnotherDiagram = () => {
    const cycleOrder: Array<'flowchart' | 'decision' | 'concept_map' | 'timeline' | 'chart'> = [
      'flowchart',
      'decision',
      'concept_map',
      'timeline',
      'chart',
    ];
    const nextKind = cycleOrder[diagramCycleIdx % cycleOrder.length];
    setDiagramCycleIdx((prev) => prev + 1);
    const kindPrompts: Record<typeof nextKind, Record<LearningLanguage, string>> = {
      flowchart: {
        en: `Draw a clear step-by-step flowchart showing how "${lesson.title}" works.`,
        ar: `أنشئ مخططاً انسيابياً واضحاً يوضح آلية عمل "${lesson.title}" خطوة بخطوة.`,
        fr: `Trace un organigramme illustrant « ${lesson.title} ».`,
        es: `Dibuja un diagrama de flujo paso a paso que muestre cómo funciona "${lesson.title}".`,
        de: `Zeichne ein klares Schritt-für-Schritt-Flussdiagramm für „${lesson.title}“.`,
        tr: `"${lesson.title}" konusunun nasıl çalıştığını gösteren adım adım bir akış şeması çiz.`,
      },
      decision: {
        en: `Build a branching decision tree (Start -> Condition? -> Yes/No -> Result) for "${lesson.title}".`,
        ar: `أنشئ شجرة قرار منطقية توضح أهم القرارات في "${lesson.title}".`,
        fr: `Construis un arbre de décision pour « ${lesson.title} ».`,
        es: `Crea un árbol de decisiones para "${lesson.title}".`,
        de: `Erstelle einen Entscheidungsbaum für „${lesson.title}“.`,
        tr: `"${lesson.title}" için dallanan bir karar ağacı oluştur.`,
      },
      concept_map: {
        en: `Build a visual concept map connecting the key ideas in "${lesson.title}".`,
        ar: `أنشئ خريطة مفاهيم تربط الأفكار الأساسية في "${lesson.title}".`,
        fr: `Crée une carte conceptuelle pour « ${lesson.title} ».`,
        es: `Construye un mapa conceptual conectando las ideas clave de "${lesson.title}".`,
        de: `Erstelle eine Konzeptkarte der wichtigsten Ideen in „${lesson.title}“.`,
        tr: `"${lesson.title}" içindeki temel fikirleri bağlayan bir kavram haritası oluştur.`,
      },
      timeline: {
        en: `Show a milestone timeline of stages for "${lesson.title}".`,
        ar: `اعرض خطاً زمنياً لمراحل وتطور "${lesson.title}".`,
        fr: `Affiche une chronologie pour « ${lesson.title} ».`,
        es: `Muestra una línea temporal con las etapas de "${lesson.title}".`,
        de: `Zeige eine Meilenstein-Zeitachse für „${lesson.title}“.`,
        tr: `"${lesson.title}" için aşamalı bir zaman çizelgesi göster.`,
      },
      chart: {
        en: `Create a quantitative bar and trend chart visualizing "${lesson.title}".`,
        ar: `أنشئ رسماً بيانياً مقارناً مع خط اتجاه يوضح "${lesson.title}".`,
        fr: `Génère un graphique en barres avec courbe de tendance pour « ${lesson.title} ».`,
        es: `Crea un gráfico de barras y tendencia visualizando "${lesson.title}".`,
        de: `Erstelle ein Balken- und Trenddiagramm zur Visualisierung von „${lesson.title}“.`,
        tr: `"${lesson.title}" konusunu görselleştiren nicel bir çubuk ve trend grafiği oluştur.`,
      },
    };
    void sendToTeacher(translateTriOrMulti(preferredLanguage, kindPrompts[nextKind]), 'explain-this');
  };

  const isQuizCorrect = quizChecked && selectedQuizOption === lesson.quiz.correctIndex;

  const handleEvaluateExercise = async () => {
    const trimmed = practiceNotes.trim();
    if (trimmed.length < 10) {
      setEvalError(
        t({
          en: 'Write a real exercise response (at least 10 characters) before submitting for AI evaluation.',
          ar: 'اكتب إجابتك الفعلية للتمرين (10 أحرف على الأقل) قبل إرسالها للمراجعة.',
          fr: 'Rédigez une vraie réponse pratique (au moins 10 caractères) avant l’évaluation IA.',
          es: 'Escribe una respuesta práctica real (al menos 10 caracteres) antes de enviarla a evaluación.',
          de: 'Schreibe eine echte Übungsantwort (mindestens 10 Zeichen) vor dem Absenden.',
          tr: 'YZ değerlendirmesine göndermeden önce gerçek bir yanıt yaz (en az 10 karakter).',
        })
      );
      return;
    }

    setEvalError(null);
    setEvalLoading(true);
    setCycleStage('evaluate');

    try {
      const snapshot = buildTutorContextSnapshot({
        profile,
        learnerLevel: levelInfo.level,
        subSkill,
        lesson,
        moduleTitle,
        learnerNotes: trimmed,
        language: preferredLanguage,
      });

      const result = await aiTutorService.evaluateSubmission({
        submission: trimmed,
        language: preferredLanguage,
        context: snapshot,
        completedStepsCount: checkedSteps.length,
        totalStepsCount: lesson.exercise.deliverableSteps.length,
        quizAnswered: quizChecked,
        quizCorrect: Boolean(isQuizCorrect),
      });

      setEvalResult(result);
      saveLessonEvaluationScore(subSkill.id, lesson.id, result.score);
      setCycleStage(result.passed ? 'apply' : 'improve');

      if (result.passed) {
        applyTutorMemoryUpdate({
          understoodTopic: lesson.title,
          recommendedNext: result.nextRecommendation,
        });
      } else {
        applyTutorMemoryUpdate({
          gapTopic: lesson.title,
          recommendedNext: result.improvementGuidance,
        });
      }
    } catch (err: unknown) {
      if (err instanceof TutorApiError) {
        setEvalError(err.message);
      } else {
        setEvalError(
          t({
            en: 'Unable to evaluate your submission right now.',
            ar: 'تعذّر تقييم الإجابة الآن. حاول مجدداً.',
            fr: 'Impossible d’évaluer votre réponse pour le moment.',
            es: 'No se pudo evaluar tu entrega en este momento.',
            de: 'Deine Einreichung konnte gerade nicht bewertet werden.',
            tr: 'Gönderiniz şu anda değerlendirilemiyor.',
          })
        );
      }
    } finally {
      setEvalLoading(false);
    }
  };

  const handleReExplainMistakes = () => {
    const gapContext = evalResult
      ? `${evalResult.mistakes.join(' | ')} — ${evalResult.improvementGuidance}`
      : lesson.conceptSummary;

    const prompt = t({
      en: `I struggled with this exercise (${gapContext}). Re-explain the concept simply with a visual comparison showing how to fix it.`,
      ar: `واجهت صعوبة في التمرين (${gapContext}). أعد شرح المفهوم بأسلوب أبسط مع مخطط يوضح التصحيح.`,
      fr: `J’ai eu des difficultés sur cet exercice (${gapContext}). Réexplique le concept simplement avec un schéma comparatif.`,
      es: `Tuve dificultades con este ejercicio (${gapContext}). Reexplica el concepto de forma sencilla con una comparación visual.`,
      de: `Ich hatte Schwierigkeiten bei dieser Übung (${gapContext}). Erkläre das Konzept einfacher mit einem visuellen Vergleich.`,
      tr: `Bu alıştırmada zorlandım (${gapContext}). Kavramı nasıl düzelteceğimi gösteren görsel bir karşılaştırmayla yeniden açıkla.`,
    });

    setPhase('explain');
    void sendToTeacher(prompt, 're-explain-gap');
  };

  const isNextUnlocked = isLessonCompleted || Boolean(evalResult?.passed);

  const handleCompleteAndAdvance = async () => {
    if (!isNextUnlocked) {
      showToast(
        t({
          en: 'Pass the practice evaluation first',
          ar: 'أكمل التقييم أولاً',
          fr: 'Validez d’abord l’évaluation pratique',
          es: 'Aprueba primero la evaluación práctica',
          de: 'Bestehe zuerst die Praxisbewertung',
          tr: 'Önce uygulama değerlendirmesini geç',
        }),
        t({
          en: 'Submit your exercise response for AI review to unlock the next lesson.',
          ar: 'أرسل إجابتك للمدرس الذكي للحصول على التقييم وفتح الدرس التالي.',
          fr: 'Soumettez votre réponse à l’IA pour débloquer la leçon suivante.',
          es: 'Envía tu respuesta para revisión con IA y desbloquea la siguiente lección.',
          de: 'Reiche deine Übungsantwort zur KI-Prüfung ein, um die nächste Lektion freizuschalten.',
          tr: 'Sonraki dersin kilidini açmak için yanıtını YZ incelemesine gönder.',
        }),
        'warning'
      );
      return;
    }

    const nextCompletedCount = (profile.completedLessonIds?.length ?? 0) + (isLessonCompleted ? 0 : 1);
    setCycleStage('reflect');
    completeLesson(subSkill.id, lesson.id, lesson.xpReward, evalResult?.score);
    if (onStructuredLessonCompleted) {
      await onStructuredLessonCompleted(
        lesson.id,
        evalResult?.score,
        evalResult?.summary,
        pythonCode
      );
    }

    if (!isLessonCompleted && !isSubscribed && adsSupported && nextCompletedCount % 2 === 0) {
      await showInterstitialAd().catch(() => {});
    }

    if (nextLesson) {
      if (isCustomNextLessonUnlocked) {
        if (!isCustomNextLessonUnlocked(nextLesson.id)) {
          onSelectLesson(nextLesson.id);
          return;
        }
        onSelectLesson(nextLesson.id);
        return;
      }

      if (!isLessonAccessible(subSkill.id, subSkill.categoryId, nextLesson.order)) {
        showToast(
          t({
            en: 'Lesson Complete — Upgrade to Continue',
            ar: 'أتممت الدروس المجانية — اشترك للمتابعة',
            fr: 'Leçon terminée — Passez au forfait',
            es: 'Lección completada — Suscríbete para continuar',
            de: 'Lektion fertig — Für weitere Lektionen upgraden',
            tr: 'Ders Tamamlandı — Devam Etmek İçin Yükselt',
          }),
          t({
            en: 'Subscribe starting at 0.0569 π to unlock the rest of this course and all domains.',
            ar: 'اشترك بدءاً من 0.0569 π لفتح باقي دروس الكورس وجميع التخصصات.',
            fr: 'Abonnez-vous dès 0.0569 π pour débloquer la suite du cours et tous les domaines.',
            es: 'Suscríbete desde 0.0569 π para desbloquear el resto del curso y todos los dominios.',
            de: 'Abonniere ab 0.0569 π, um den gesamten Kurs und alle Bereiche freizuschalten.',
            tr: 'Kursun geri kalanını ve tüm alanları açmak için 0.0569 π ile abone olun.',
          }),
          'info'
        );
        navigate('wallet');
        return;
      }
      onSelectLesson(nextLesson.id);
    } else if (firstLinkedQuestId) {
      stopAllVoiceAudio(true);
      navigate('quest-detail', { questId: firstLinkedQuestId });
    } else {
      handleExitToSyllabus();
    }
  };

  const currentStepIdx = getStepOrderIndex(cycleStage);
  const isFinalScene = activeSceneIndex >= activeScenes.length - 1;

  const renderFullscreenPillActions = () => (
    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
      <button
        type="button"
        onClick={() => setAskDrawerOpen((prev) => !prev)}
        aria-label={t({
          en: 'Ask AI Teacher',
          ar: 'اسأل المدرس',
          fr: 'Demander au prof',
          es: 'Preguntar al profesor',
          de: 'KI-Lehrer fragen',
          tr: 'Öğretmene Sor',
        })}
        className={`h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${
          askDrawerOpen || isMicListening
            ? 'border-[#38BDF8] bg-[#38BDF8]/25 text-[#E0F2FE]'
            : 'border-white/15 bg-[#121936] text-[#DDD6FE] hover:border-[#B6F36A]/60'
        }`}
      >
        <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">
          {t({
            en: 'Ask',
            ar: 'اسأل',
            fr: 'Question',
            es: 'Preguntar',
            de: 'Fragen',
            tr: 'Sor',
          })}
        </span>
      </button>

      <button
        type="button"
        disabled={activeSceneIndex <= 0}
        onClick={() => handleSelectScene(Math.max(0, activeSceneIndex - 1))}
        aria-label={t({
          en: 'Previous scene',
          ar: 'المشهد السابق',
          fr: 'Scène précédente',
          es: 'Escena anterior',
          de: 'Vorherige Szene',
          tr: 'Önceki sahne',
        })}
        className="h-8 sm:h-9 w-8 sm:w-9 rounded-xl border border-white/15 bg-[#121936] text-[#E5E7EB] disabled:opacity-35 inline-flex items-center justify-center hover:border-[#8B5CF6]/60 transition-colors"
      >
        <ChevronLeft className={`w-4 h-4 ${isAr ? 'rotate-180' : ''}`} />
      </button>

      <button
        type="button"
        onClick={handleUnderstoodNextScene}
        aria-label={
          isFinalScene
            ? t({
                en: 'Practice',
                ar: 'ابدأ التمرين',
                fr: 'Pratique',
                es: 'Practicar',
                de: 'Üben',
                tr: 'Alıştırma',
              })
            : t({
                en: 'Next',
                ar: 'التالي',
                fr: 'Suivant',
                es: 'Siguiente',
                de: 'Weiter',
                tr: 'İleri',
              })
        }
        className="h-8 sm:h-9 px-3 sm:px-3.5 rounded-xl bg-[#B6F36A] hover:bg-[#a6e755] text-[#0B0F1E] text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1.5 shadow-[0_0_16px_-4px_rgba(182,243,106,0.75)] transition-colors"
      >
        <span className="hidden sm:inline">
          {isFinalScene
            ? t({
                en: 'Practice',
                ar: 'ابدأ التمرين',
                fr: 'Pratique',
                es: 'Practicar',
                de: 'Üben',
                tr: 'Alıştırma',
              })
            : t({
                en: 'Next',
                ar: 'التالي',
                fr: 'Suivant',
                es: 'Siguiente',
                de: 'Weiter',
                tr: 'İleri',
              })}
        </span>
        <ArrowRight className={`w-3.5 h-3.5 ${isAr ? 'rotate-180' : ''}`} />
      </button>
    </div>
  );

  const renderBottomDockActions = () => (
    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1 sm:gap-2 w-full lg:w-auto">
      {/* Quick Teacher Action Buttons — compact mobile fit so zero controls clip */}
      <button
        type="button"
        onClick={() => setAskDrawerOpen((prev) => !prev)}
        title={t({
          en: 'Ask AI Teacher',
          ar: 'اسأل المدرس',
          fr: 'Demander au prof',
          es: 'Preguntar al profesor',
          de: 'KI-Lehrer fragen',
          tr: 'Öğretmene Sor',
        })}
        className={`min-h-[34px] sm:min-h-[38px] px-2 sm:px-3 py-1 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
          askDrawerOpen || isMicListening
            ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#E0F2FE]'
            : 'border-[#8B5CF6]/40 bg-[#121936] hover:border-[#B6F36A]/60 text-[#E5E7EB] hover:text-[#B6F36A]'
        }`}
      >
        <MessageSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#C4B5FD] shrink-0" aria-hidden="true" />
        <span>
          {t({
            en: 'Ask',
            ar: 'اسأل',
            fr: 'Question',
            es: 'Preguntar',
            de: 'Fragen',
            tr: 'Sor',
          })}
        </span>
      </button>

      <button
        type="button"
        disabled={isLoading}
        onClick={() => {
          unlockAudioPlayback();
          void sendToTeacher(
            t({
              en: `Give me a concrete real-world example demonstrating "${lesson.title}".`,
              ar: `أعطني مثالاً عملياً واقعياً يوضح "${lesson.title}".`,
              fr: `Donne-moi un exemple concret illustrant « ${lesson.title} ».`,
              es: `Dame un ejemplo concreto del mundo real que demuestre "${lesson.title}".`,
              de: `Gib mir ein konkretes Praxisbeispiel für „${lesson.title}“.`,
              tr: `"${lesson.title}" konusunu gösteren somut bir gerçek dünya örneği ver.`,
            }),
            'teach-me'
          );
        }}
        title={t({
          en: 'Real Example',
          ar: 'أعطني مثالاً',
          fr: 'Exemple concret',
          es: 'Ejemplo real',
          de: 'Praxisbeispiel',
          tr: 'Gerçek Örnek',
        })}
        className="min-h-[34px] sm:min-h-[36px] px-2 sm:px-3 py-1 rounded-xl border border-[#8B5CF6]/40 bg-[#121936] hover:border-[#B6F36A]/60 text-[11px] font-semibold text-[#E5E7EB] hover:text-[#B6F36A] inline-flex items-center gap-1 whitespace-nowrap transition-colors disabled:opacity-50"
      >
        <Code2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#38BDF8] shrink-0" aria-hidden="true" />
        <span>
          {t({
            en: 'Example',
            ar: 'مثال',
            fr: 'Exemple',
            es: 'Ejemplo',
            de: 'Beispiel',
            tr: 'Örnek',
          })}
        </span>
      </button>

      <button
        type="button"
        disabled={isLoading}
        onClick={() => {
          unlockAudioPlayback();
          void sendToTeacher(
            t({
              en: `Explain "${lesson.title}" much more simply using an everyday analogy.`,
              ar: `اشرح "${lesson.title}" بأسلوب أبسط وتشبيه يومي واضح.`,
              fr: `Explique « ${lesson.title} » plus simplement avec une analogie.`,
              es: `Explica "${lesson.title}" de forma más sencilla con una analogía cotidiana.`,
              de: `Erkläre „${lesson.title}“ viel einfacher mit einer Alltagsanalogie.`,
              tr: `"${lesson.title}" konusunu günlük bir benzetmeyle çok daha basit açıkla.`,
            }),
            'explain-this'
          );
        }}
        title={t({
          en: 'Explain Simpler',
          ar: 'اشرح أبسط',
          fr: 'Plus simple',
          es: 'Explicar sencillo',
          de: 'Einfacher erklären',
          tr: 'Basitçe Açıkla',
        })}
        className="min-h-[34px] sm:min-h-[36px] px-2 sm:px-3 py-1 rounded-xl border border-[#8B5CF6]/40 bg-[#121936] hover:border-[#B6F36A]/60 text-[11px] font-semibold text-[#E5E7EB] hover:text-[#B6F36A] inline-flex items-center gap-1 whitespace-nowrap transition-colors disabled:opacity-50"
      >
        <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#E879F9] shrink-0" aria-hidden="true" />
        <span>
          {t({
            en: 'Simpler',
            ar: 'تبسيط',
            fr: 'Simple',
            es: 'Sencillo',
            de: 'Einfacher',
            tr: 'Basitçe',
          })}
        </span>
      </button>

      {/* Overflow Menu for Test Me, New Diagram & Deepen (+Sessions up to 100) */}
      <div ref={moreMenuRef} className="relative">
        <button
          type="button"
          onClick={() => setMoreActionsOpen((prev) => !prev)}
          aria-expanded={moreActionsOpen}
          aria-label={t({
            en: 'More learning actions',
            ar: 'أدوات إضافية',
            fr: 'Plus d’actions',
            es: 'Más acciones de estudio',
            de: 'Weitere Lernaktionen',
            tr: 'Diğer öğrenme işlemleri',
          })}
          className="min-h-[34px] sm:min-h-[38px] min-w-[34px] sm:min-w-[38px] px-1.5 sm:px-2 py-1 rounded-xl border border-white/10 bg-[#121936] hover:border-[#8B5CF6]/60 text-[#DDD6FE] inline-flex items-center justify-center transition-colors"
        >
          <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
        </button>

        {moreActionsOpen && (
          <div
            className={`absolute bottom-11 ${
              isAr ? 'left-0' : 'right-0'
            } z-40 w-52 rounded-2xl border border-[#8B5CF6]/50 bg-[#0B1026]/98 p-1.5 shadow-[0_20px_48px_-12px_rgba(0,0,0,0.9)] backdrop-blur-xl space-y-1`}
          >
            {activeScenes.length < 100 && (
              <button
                type="button"
                disabled={isLoading || isAppendingScenes}
                onClick={() => {
                  setMoreActionsOpen(false);
                  void handleLoadMoreSessions();
                }}
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl text-start text-xs font-semibold text-[#7DD3FC] hover:bg-[#38BDF8]/15 flex items-center gap-2 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>
                  {t({
                    en: 'Deepen (+More Sessions)',
                    ar: 'تعمّق (+جلسات إضافية)',
                    fr: 'Approfondir (+Sessions)',
                    es: 'Profundizar (+Sesiones)',
                    de: 'Vertiefen (+Einheiten)',
                    tr: 'Derinleş (+Oturum)',
                  })}
                </span>
              </button>
            )}
            <button
              type="button"
              disabled={isLoading}
              onClick={() => {
                setMoreActionsOpen(false);
                handleCycleAnotherDiagram();
              }}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl text-start text-xs font-semibold text-[#E5E7EB] hover:bg-[#8B5CF6]/20 hover:text-[#B6F36A] flex items-center gap-2"
            >
              <Layers className="w-3.5 h-3.5 text-[#C4B5FD]" />
              <span>
                {t({
                  en: 'New Diagram',
                  ar: 'مخطط آخر',
                  fr: 'Autre schéma',
                  es: 'Nuevo diagrama',
                  de: 'Neues Diagramm',
                  tr: 'Yeni Şema',
                })}
              </span>
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => {
                setMoreActionsOpen(false);
                void sendToTeacher(
                  t({
                    en: `Test my understanding of "${lesson.title}" with one short question.`,
                    ar: `اختبر فهمي بسؤال قصير حول "${lesson.title}".`,
                    fr: `Teste ma compréhension de « ${lesson.title} » avec une question.`,
                    es: `Evalúa mi comprensión de "${lesson.title}" con una pregunta corta.`,
                    de: `Teste mein Verständnis von „${lesson.title}“ mit einer kurzen Frage.`,
                    tr: `"${lesson.title}" konusunu kısa bir soruyla test et.`,
                  }),
                  'test-knowledge'
                );
              }}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl text-start text-xs font-semibold text-[#D9F99D] hover:bg-[#B6F36A]/15 flex items-center gap-2"
            >
              <Target className="w-3.5 h-3.5 text-[#B6F36A]" />
              <span>
                {t({
                  en: 'Test Me',
                  ar: 'اختبر فهمي',
                  fr: 'Tester',
                  es: 'Evalúame',
                  de: 'Teste mich',
                  tr: 'Beni Test Et',
                })}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Previous Scene Pill */}
      <button
        type="button"
        disabled={activeSceneIndex <= 0}
        onClick={() => handleSelectScene(Math.max(0, activeSceneIndex - 1))}
        aria-label={t({
          en: 'Previous scene',
          ar: 'المشهد السابق',
          fr: 'Scène précédente',
          es: 'Escena anterior',
          de: 'Vorherige Szene',
          tr: 'Önceki sahne',
        })}
        className="min-h-[34px] sm:min-h-[38px] min-w-[34px] sm:min-w-[40px] px-2 py-1 rounded-full border border-white/15 bg-[#121936] hover:border-[#8B5CF6]/60 text-[#E5E7EB] disabled:opacity-35 inline-flex items-center justify-center transition-colors"
      >
        <ChevronLeft className={`w-4 h-4 ${isAr ? 'rotate-180' : ''}`} />
      </button>

      {activeScenes.length < 100 && (
        <button
          type="button"
          disabled={isAppendingScenes || isLoading}
          onClick={() => void handleLoadMoreSessions()}
          className="min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3 py-1 rounded-full border border-[#38BDF8]/55 bg-[#0D1E3A] hover:bg-[#13294D] text-[#7DD3FC] text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <Sparkles className={`w-3.5 h-3.5 ${isAppendingScenes ? 'animate-spin' : ''}`} />
          <span>
            {isAppendingScenes
              ? t({
                  en: 'Adding...',
                  ar: 'جاري الإضافة...',
                  fr: 'Ajout...',
                  es: 'Añadiendo...',
                  de: 'Lädt...',
                  tr: 'Ekleniyor...',
                })
              : t({
                  en: '+Sessions',
                  ar: '+جلسات أعمق',
                  fr: '+Sessions',
                  es: '+Sesiones',
                  de: '+Einheiten',
                  tr: '+Oturumlar',
                })}
          </span>
        </button>
      )}

      {/* Primary Neon-Lime Next / Start Practice CTA */}
      <button
        type="button"
        onClick={handleUnderstoodNextScene}
        className="min-h-[36px] sm:min-h-[40px] px-3 sm:px-4 py-1 sm:py-1.5 rounded-full bg-[#B6F36A] hover:bg-[#a6e755] text-[#0B0F1E] text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1 shadow-[0_0_22px_-4px_rgba(182,243,106,0.85)] transition-all whitespace-nowrap shrink-0"
      >
        <span>
          {isFinalScene
            ? t({
                en: 'Practice',
                ar: 'ابدأ التمرين',
                fr: 'Pratique',
                es: 'Practicar',
                de: 'Üben',
                tr: 'Alıştırma',
              })
            : t({
                en: 'Next',
                ar: 'التالي',
                fr: 'Suivant',
                es: 'Siguiente',
                de: 'Weiter',
                tr: 'İleri',
              })}
        </span>
        <ArrowRight className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isAr ? 'rotate-180' : ''}`} />
      </button>
    </div>
  );

  return (
    <div
      dir={dir}
      className={
        phase === 'explain'
          ? 'relative w-full min-h-[100dvh] lg:h-[100dvh] flex flex-col lg:overflow-hidden bg-[#060916]'
          : 'relative w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-5 space-y-4'
      }
    >
      {/* A. Minimal Slim Classroom Header */}
      <header
        className={
          phase === 'explain'
            ? 'h-12 shrink-0 px-2.5 sm:px-5 flex items-center justify-between gap-2 border-b border-white/10 bg-[#070B19]/95'
            : 'pb-2 border-b border-white/10 flex items-center justify-between gap-2'
        }
      >
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <button
            type="button"
            onClick={handleExitToSyllabus}
            aria-label={t({
              en: 'Back to syllabus',
              ar: 'العودة للمنهج',
              fr: 'Retour au programme',
              es: 'Volver al temario',
              de: 'Zurück zum Lehrplan',
              tr: 'Müfredata dön',
            })}
            className="sq-glass-btn min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-semibold text-[#E5E7EB] hover:text-[#B6F36A] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className={`w-4 h-4 ${isAr ? 'rotate-180' : ''}`} aria-hidden="true" />
            <span className="hidden md:inline">
              {t({
                en: 'Syllabus',
                ar: 'المنهج',
                fr: 'Programme',
                es: 'Temario',
                de: 'Lehrplan',
                tr: 'Müfredat',
              })}
            </span>
          </button>

          <span className="hidden lg:inline-flex items-center shrink-0">
            <SkillQuestLogo variant="horizontal" size="sm" />
          </span>
          <span className="inline-flex lg:hidden items-center shrink-0">
            <SkillQuestLogo variant="icon-only" size="sm" />
          </span>

          <div className="min-w-0 flex items-center gap-1.5 text-xs sm:text-sm">
            <span className="truncate font-bold text-[#F3F4F6] max-w-[130px] sm:max-w-[280px] lg:max-w-[420px]">
              {lesson.title}
            </span>
            <span className="font-mono-num text-[11px] font-bold text-[#B6F36A] whitespace-nowrap shrink-0">
              ·{' '}
              {t({
                en: `L${lesson.order}`,
                ar: `د${lesson.order}`,
                fr: `L${lesson.order}`,
                es: `L${lesson.order}`,
                de: `L${lesson.order}`,
                tr: `D${lesson.order}`,
              })}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Compact Stage Switcher: Lesson | Practice */}
          <div
            role="tablist"
            aria-label={t({
              en: 'Lesson Theater Stage',
              ar: 'مرحلة قاعة الدرس',
              fr: 'Phase de la classe',
              es: 'Etapa de la lección',
              de: 'Unterrichtsphase',
              tr: 'Ders Aşaması',
            })}
            className="inline-flex items-center rounded-full border border-white/10 bg-[#080C1B] p-0.5 gap-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={phase === 'explain'}
              onClick={() => setPhase('explain')}
              className={`min-h-[32px] px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                phase === 'explain'
                  ? 'sq-btn-primary text-white'
                  : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {t({
                  en: 'Lesson',
                  ar: 'الدرس',
                  fr: 'Cours',
                  es: 'Lección',
                  de: 'Lektion',
                  tr: 'Ders',
                })}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={phase === 'practice'}
              onClick={() => {
                setCycleStage('practice');
                setPhase('practice');
              }}
              className={`min-h-[32px] px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                phase === 'practice'
                  ? 'sq-btn-primary text-white'
                  : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
              }`}
            >
              <Target className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {t({
                  en: 'Practice',
                  ar: 'التمرين',
                  fr: 'Pratique',
                  es: 'Práctica',
                  de: 'Praxis',
                  tr: 'Alıştırma',
                })}
              </span>
            </button>
          </div>

          <LanguageSelector compact />

          {/* Tools & Progress Drawer Trigger */}
          <button
            type="button"
            onClick={() => setToolsDrawerOpen((prev) => !prev)}
            aria-expanded={toolsDrawerOpen}
            title={t({
              en: 'Lesson steps & settings',
              ar: 'المراحل والإعدادات',
              fr: 'Étapes & outils',
              es: 'Pasos y ajustes',
              de: 'Schritte & Einstellungen',
              tr: 'Adımlar ve ayarlar',
            })}
            className={`min-h-[34px] px-2.5 py-1 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              toolsDrawerOpen
                ? 'border-[#B6F36A]/65 bg-[#B6F36A]/15 text-[#B6F36A]'
                : 'border-white/15 bg-[#0E142D] text-[#DDD6FE] hover:border-[#8B5CF6]/60'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">
              {t({
                en: 'Steps & Tools',
                ar: 'المراحل والأدوات',
                fr: 'Outils',
                es: 'Pasos y Herramientas',
                de: 'Schritte & Tools',
                tr: 'Adımlar ve Araçlar',
              })}
            </span>
          </button>

          {/* Fullscreen Button */}
          {phase === 'explain' && (
            <button
              type="button"
              onClick={() => void handleToggleFullscreen()}
              aria-label={
                isFullscreenActive
                  ? t({
                      en: 'Exit fullscreen classroom',
                      ar: 'الخروج من ملء الشاشة',
                      fr: 'Quitter le plein écran',
                      es: 'Salir de pantalla completa',
                      de: 'Vollbild beenden',
                      tr: 'Tam ekrandan çık',
                    })
                  : t({
                      en: 'Fullscreen classroom',
                      ar: 'ملء شاشة الفصل',
                      fr: 'Plein écran',
                      es: 'Pantalla completa',
                      de: 'Vollbildmodus',
                      tr: 'Tam ekran sınıf',
                    })
              }
              title={t({
                en: 'Fullscreen',
                ar: 'ملء الشاشة',
                fr: 'Plein écran',
                es: 'Pantalla completa',
                de: 'Vollbild',
                tr: 'Tam Ekran',
              })}
              className={`min-h-[34px] min-w-[34px] rounded-full border inline-flex items-center justify-center transition-colors ${
                isFullscreenActive
                  ? 'border-[#B6F36A]/60 bg-[#B6F36A]/15 text-[#B6F36A]'
                  : 'border-white/15 bg-[#0E142D] text-[#DDD6FE] hover:border-[#8B5CF6]/60'
              }`}
            >
              {isFullscreenActive ? (
                <Minimize2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </header>

      {/* B. FULL-SCREEN NATIVE PRESENTATION CLASSROOM */}
      <main
        className={
          phase === 'explain'
            ? 'flex-1 min-h-0 w-full flex flex-col lg:overflow-hidden'
            : 'w-full space-y-4 min-w-0'
        }
      >
        {phase === 'explain' ? (
          (() => {
            const explainStageNode = (
              <section
                ref={visualStageRef}
                dir={dir}
                aria-label={t({
                  en: 'Full-Screen AI Presentation Stage',
                  ar: 'منصة العرض التعليمي الكاملة',
                  fr: 'Scène de présentation IA plein écran',
                  es: 'Escenario de presentación IA',
                  de: 'Vollbild-KI-Präsentationsbühne',
                  tr: 'Tam Ekran YZ Sunum Sahnesi',
                })}
                className={
                  isFullscreenActive
                    ? 'fixed inset-0 z-[140] bg-[#060916] pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] px-2 sm:px-4 flex flex-col gap-2 overflow-hidden'
                    : 'flex-1 min-h-0 w-full p-2 sm:p-3 flex flex-col gap-2 lg:overflow-hidden'
                }
              >
                {isFullscreenActive && (
                  <div className="shrink-0 h-11 px-3.5 rounded-xl border border-white/12 bg-[#080C1B]/95 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-[#F3F4F6] truncate">{lesson.title}</span>
                      <span className="text-[#94A3B8]" aria-hidden="true">·</span>
                      <span className="font-mono-num text-[11px] font-bold text-[#7DD3FC] whitespace-nowrap shrink-0 tabular-nums">
                        {t({
                          en: `Session ${activeSceneIndex + 1} / ${activeScenes.length}`,
                          ar: `الجلسة ${activeSceneIndex + 1} من ${activeScenes.length}`,
                          fr: `Session ${activeSceneIndex + 1} / ${activeScenes.length}`,
                          es: `Sesión ${activeSceneIndex + 1} / ${activeScenes.length}`,
                          de: `Einheit ${activeSceneIndex + 1} / ${activeScenes.length}`,
                          tr: `Oturum ${activeSceneIndex + 1} / ${activeScenes.length}`,
                        })}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleFullscreen()}
                      aria-label={t({
                        en: 'Exit fullscreen',
                        ar: 'إنهاء ملء الشاشة',
                        fr: 'Quitter plein écran',
                        es: 'Salir de pantalla completa',
                        de: 'Vollbild beenden',
                        tr: 'Tam ekrandan çık',
                      })}
                      className="min-h-[32px] px-3 rounded-lg border border-white/15 bg-white/5 hover:border-[#B6F36A]/60 text-[#E5E7EB] hover:text-[#B6F36A] text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">
                        {t({
                          en: 'Exit',
                          ar: 'خروج',
                          fr: 'Quitter',
                          es: 'Salir',
                          de: 'Beenden',
                          tr: 'Çık',
                        })}
                      </span>
                    </button>
                  </div>
                )}
                {errorBanner && !isFullscreenActive && (
                  <div
                    role="alert"
                    className="shrink-0 rounded-xl border border-amber-400/45 bg-amber-500/10 px-3 py-2 flex items-start justify-between gap-3 text-xs text-amber-100"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                      <span>{errorBanner}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void sendToTeacher(
                          t({
                            en: `Introduce Lesson "${lesson.title}" clearly.`,
                            ar: `اشرح لي الدرس "${lesson.title}" بوضوح.`,
                            fr: `Présente clairement la leçon « ${lesson.title} ».`,
                            es: `Presenta la lección "${lesson.title}" con claridad.`,
                            de: `Stelle die Lektion „${lesson.title}“ klar vor.`,
                            tr: `"${lesson.title}" dersini net bir şekilde tanıt.`,
                          }),
                          'introduce-lesson',
                          { isAutoIntro: assistantMessages.length === 0 }
                        )
                      }
                      className="text-[11px] font-semibold text-[#B6F36A] hover:underline shrink-0"
                    >
                      {t({
                        en: 'Retry',
                        ar: 'إعادة المحاولة',
                        fr: 'Réessayer',
                        es: 'Reintentar',
                        de: 'Erneut',
                        tr: 'Tekrar Dene',
                      })}
                    </button>
                  </div>
                )}

                {isLoading && assistantMessages.length === 0 && !isFullscreenActive && (
                  <div
                    aria-live="polite"
                    className="shrink-0 rounded-xl border border-[#8B5CF6]/45 bg-[#12183A]/90 px-3 py-1.5 flex items-center gap-2 text-xs text-[#DDD6FE]"
                  >
                    <Compass className="w-3.5 h-3.5 animate-spin text-[#B6F36A] shrink-0" aria-hidden="true" />
                    <span>
                      {t({
                        en: 'Preparing live AI presentation & voice narration...',
                        ar: 'جاري تحضير شرائح العرض التفاعلية وصوت المدرس الذكي...',
                        fr: 'Préparation des diapositives IA et de la narration vocale...',
                        es: 'Preparando la presentación interactiva y narración por voz...',
                        de: 'Interaktive KI-Präsentation & Sprachausgabe werden vorbereitet...',
                        tr: 'Canlı YZ sunumu ve sesli anlatım hazırlanıyor...',
                      })}
                    </span>
                  </div>
                )}

                {/* 1. Full-Viewport Presentation Slide Canvas */}
                <VideoSceneStage
                  scenes={activeScenes}
                  activeSceneIndex={activeSceneIndex}
                  lessonTitle={lesson.title}
                  onSelectScene={handleSelectScene}
                  board={activeVisualBoard}
                  isLiveAiBoard={isLiveVisual}
                  language={preferredLanguage}
                  categoryId={subSkill.categoryId}
                  playbackRatio={playbackRatio}
                  isPlaying={voiceStatus === 'playing'}
                  revealedCount={progressiveState.revealedCount}
                  activeElementIndex={progressiveState.activeIndex}
                  totalVisualSteps={visualSteps.length}
                  revealAll={effectiveRevealAll}
                  onToggleRevealAll={() => setRevealAllOverride((prev) => !prev)}
                  activeInspectLabel={activeInspectLabel}
                  onInspectElement={handleInspectVisualElement}
                  onPracticePrompt={(p) => void sendToTeacher(p, 'test-knowledge')}
                  onSlideReadyChange={setIsSlideReady}
                />

                {/* 2. Expandable Live Captions & Full Script Drawer (always available when toggled, including fullscreen) */}
                {fullScriptOpen && (
                  <div
                    className={`shrink-0 overflow-y-auto space-y-2 rounded-2xl border border-[#8B5CF6]/45 bg-[#080C1B]/98 p-2.5 ${
                      isFullscreenActive ? 'max-h-36 sm:max-h-40' : 'max-h-44'
                    }`}
                  >
                    <SyncedSubtitleBar
                      markdown={spokenSceneText}
                      activeWordIndex={activeWordIndex}
                      language={preferredLanguage}
                      fullScriptOpen={fullScriptOpen}
                      hideInlineCcButton={true}
                      onToggleFullScript={() => setFullScriptOpen((prev) => !prev)}
                      onWordClick={(wIdx) => {
                        setHasFinishedPlayback(false);
                        setJumpWordReq({ wordIndex: wIdx, nonce: Date.now() });
                      }}
                      hint={activeAssistantMsg?.hint}
                    />
                    {fullScriptMarkdown !== spokenSceneText && (
                      <div className="rounded-xl border border-white/10 bg-[#0A0F24]/90 p-3 text-xs text-[#E5E7EB] leading-relaxed whitespace-pre-line">
                        {fullScriptMarkdown}
                      </div>
                    )}
                  </div>
                )}

                {/* 3. Dedicated Non-Overlapping Presenter Bar + Unified Audio Dock */}
                <div
                  className={`shrink-0 space-y-1.5 ${
                    isFullscreenActive
                      ? 'rounded-2xl border border-[#8B5CF6]/35 bg-[#080D1F]/95 px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.85)]'
                      : ''
                  }`}
                >
                  {!isFullscreenActive && (
                    <AiTeacherCharacter
                      scaleMode="hud"
                      state={teacherState}
                      language={preferredLanguage}
                      calloutText={activeSentenceText || characterCalloutText}
                      pointingTarget={pointingTarget}
                      onClick={() => setAskDrawerOpen((prev) => !prev)}
                    />
                  )}
                  <div className="w-full">
                    <VoiceTeacherPlayer
                      text={spokenSceneText}
                      language={preferredLanguage}
                      isActive={phase === 'explain'}
                      autoPlay={autoVoice && introResolved && isSlideReady && phase === 'explain'}
                      autoPlayNonce={autoPlayNonce}
                      dockMode={true}
                      compact={isFullscreenActive}
                      minimalFullscreenMode={false}
                      hideTranscriptBox={true}
                      showWaveform={true}
                      captionsOpen={fullScriptOpen}
                      onToggleCaptions={() => setFullScriptOpen((prev) => !prev)}
                      isFullscreen={isFullscreenActive}
                      onToggleFullscreen={() => handleToggleFullscreen()}
                      jumpToWordRequest={jumpWordReq}
                      onActiveWordChange={setActiveWordIndex}
                      onActiveSentenceChange={(sIdx, sList) => {
                        setActiveSentenceIdx(sIdx);
                        setSpokenSentenceCount(sList.length);
                        setSpokenSentencesList(sList);
                      }}
                      onProgressChange={(ratio) => {
                        setPlaybackRatio(ratio);
                        if (ratio < 0.99) {
                          setHasFinishedPlayback(false);
                        }
                      }}
                      onPlaybackFinished={handleSceneAudioFinished}
                      onPlaybackStatusChange={(nextStatus) => {
                        setVoiceStatus(nextStatus);
                        if (nextStatus === 'paused' || nextStatus === 'loading' || nextStatus === 'blocked') {
                          clearAutoAdvanceTimer();
                        }
                      }}
                      rightActions={
                        isFullscreenActive ? renderFullscreenPillActions() : renderBottomDockActions()
                      }
                    />
                  </div>
                </div>

                {/* Ask AI Teacher Floating Sheet — mounted inside visualStageRef above fullscreen dock */}
                {askDrawerOpen && (
                  <div
                    role="dialog"
                    aria-label={t({
                      en: 'Ask AI Teacher',
                      ar: 'اسأل المدرس الذكي',
                      fr: 'Demander au Professeur IA',
                      es: 'Preguntar al Profesor IA',
                      de: 'KI-Lehrer fragen',
                      tr: 'YZ Öğretmene Sor',
                    })}
                    className="fixed inset-x-3 bottom-16 sm:bottom-20 sm:inset-x-auto sm:end-6 sm:w-[460px] z-[160] rounded-3xl border border-[#8B5CF6]/55 bg-[#0B1026]/98 p-4 shadow-[0_24px_64px_-12px_rgba(139,92,246,0.75)] backdrop-blur-xl space-y-3"
                  >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <UiKitIcon name="icon-brain" size="sm" glow="purple" />
                    <h3 className="font-display text-sm font-bold text-[#F3F4F6]">
                      {t({
                        en: 'Ask Your AI Teacher',
                        ar: 'اسأل مدرسك الذكي',
                        fr: 'Posez votre question',
                        es: 'Pregunta a tu Profesor IA',
                        de: 'Frage deinen KI-Lehrer',
                        tr: 'YZ Öğretmenine Sor',
                      })}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAskDrawerOpen(false)}
                    aria-label={t({
                      en: 'Close',
                      ar: 'إغلاق',
                      fr: 'Fermer',
                      es: 'Cerrar',
                      de: 'Schließen',
                      tr: 'Kapat',
                    })}
                    className="w-8 h-8 rounded-full border border-white/10 bg-[#121936] text-[#9CA3AF] hover:text-white flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {messages.length > 1 && (
                  <div className="max-h-48 overflow-y-auto space-y-2 pe-1">
                    {messages.slice(-4).map((msg) => (
                      <div
                        key={msg.id}
                        className={`rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                          msg.role === 'user'
                            ? 'ms-6 border border-[#38BDF8]/35 bg-[#0E1E3A] text-[#E0F2FE]'
                            : 'me-4 border border-[#8B5CF6]/35 bg-[#12183A]/90 text-[#E5E7EB]'
                        }`}
                      >
                        <p className="text-[10px] font-semibold mb-0.5 text-[#C4B5FD]">
                          {msg.role === 'user'
                            ? t({
                                en: 'You',
                                ar: 'أنت',
                                fr: 'Vous',
                                es: 'Tú',
                                de: 'Du',
                                tr: 'Sen',
                              })
                            : t({
                                en: 'AI Teacher',
                                ar: 'المدرس الذكي',
                                fr: 'Professeur IA',
                                es: 'Profesor IA',
                                de: 'KI-Lehrer',
                                tr: 'YZ Öğretmen',
                              })}
                        </p>
                        <p className="line-clamp-4 whitespace-pre-line">{msg.content}</p>
                      </div>
                    ))}
                    {isLoading && (
                      <div className="rounded-2xl px-3 py-2 text-xs border border-[#8B5CF6]/35 bg-[#12183A]/80 text-[#DDD6FE] inline-flex items-center gap-2">
                        <Compass className="w-3.5 h-3.5 animate-spin text-[#B6F36A]" aria-hidden="true" />
                        <span>
                          {t({
                            en: 'Thinking & updating stage...',
                            ar: 'جاري التحضير وتحديث الشرح...',
                            fr: 'Réflexion en cours...',
                            es: 'Pensando y actualizando el escenario...',
                            de: 'Denke nach & aktualisiere Bühne...',
                            tr: 'Düşünülüyor ve sahne güncelleniyor...',
                          })}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!inputValue.trim() || isLoading || isTranscribing) return;
                    unlockAudioPlayback();
                    void sendToTeacher(inputValue, 'teach-me');
                  }}
                  className="flex flex-wrap sm:flex-nowrap items-center gap-2"
                >
                  <button
                    type="button"
                    onClick={() => void handleToggleMic()}
                    aria-label={
                      isMicListening
                        ? t({
                            en: 'Stop microphone',
                            ar: 'إيقاف الميكروفون',
                            fr: 'Arrêter le micro',
                            es: 'Detener micrófono',
                            de: 'Mikrofon stoppen',
                            tr: 'Mikrofonu durdur',
                          })
                        : t({
                            en: 'Ask AI Teacher by voice',
                            ar: 'اسأل المدرس بالصوت',
                            fr: 'Poser une question à l’oral',
                            es: 'Preguntar por voz al Profesor IA',
                            de: 'KI-Lehrer per Sprache fragen',
                            tr: 'YZ Öğretmene sesle sor',
                          })
                    }
                    className={`min-h-[44px] min-w-[44px] px-3 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                      isMicListening
                        ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#38BDF8] shadow-[0_0_18px_-4px_rgba(56,189,248,0.8)]'
                        : 'border-[#8B5CF6]/35 bg-[#121933] hover:border-[#38BDF8]/60 text-[#DDD6FE]'
                    }`}
                  >
                    {isMicListening ? (
                      <MicOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Mic className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>

                  {isMicListening && (
                    <div
                      aria-live="polite"
                      className="min-h-[44px] px-3 rounded-full border border-[#38BDF8]/55 bg-[#0A1633] flex items-center gap-2 shrink-0"
                    >
                      <div aria-hidden="true" className="flex items-center gap-[2.5px] h-6">
                        {micWaveLevels.map((lvl, idx) => (
                          <span
                            key={idx}
                            style={{ height: `${Math.max(5, Math.round(lvl * 22))}px` }}
                            className={`w-[2.5px] rounded-full transition-all duration-75 ${
                              idx % 2 === 0 ? 'bg-[#38BDF8]' : 'bg-[#B6F36A]'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] font-semibold text-[#7DD3FC] whitespace-nowrap">
                        {t({
                          en: 'Listening...',
                          ar: 'يستمع...',
                          fr: 'Écoute...',
                          es: 'Escuchando...',
                          de: 'Hört zu...',
                          tr: 'Dinleniyor...',
                        })}
                      </span>
                    </div>
                  )}

                  <input
                    ref={askInputRef}
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder={
                      isMicListening
                        ? t({
                            en: 'Listening... speak your question',
                            ar: 'جاري الاستماع إلى صوتك...',
                            fr: 'Écoute...',
                            es: 'Escuchando... di tu pregunta',
                            de: 'Höre zu... sprich deine Frage',
                            tr: 'Dinleniyor... sorunu söyle',
                          })
                        : isTranscribing
                          ? t({
                              en: 'Transcribing voice...',
                              ar: 'جاري تحويل صوتك...',
                              fr: 'Transcription...',
                              es: 'Transcribiendo voz...',
                              de: 'Sprache wird transkribiert...',
                              tr: 'Ses yazıya dökülüyor...',
                            })
                          : t({
                              en: `Ask about "${lesson.title}"...`,
                              ar: `اسأل عن أي جزء من "${lesson.title}"...`,
                              fr: `Question sur « ${lesson.title} »...`,
                              es: `Pregunta sobre "${lesson.title}"...`,
                              de: `Frage zu „${lesson.title}“...`,
                              tr: `"${lesson.title}" hakkında sor...`,
                            })
                    }
                    aria-label={t({
                      en: 'Ask your AI Teacher',
                      ar: 'اسأل مدرسك الذكي',
                      fr: 'Posez votre question',
                      es: 'Pregunta a tu Profesor IA',
                      de: 'Frage deinen KI-Lehrer',
                      tr: 'YZ Öğretmenine sor',
                    })}
                    className="flex-1 min-w-[160px] min-h-[44px] px-4 rounded-full border border-[#8B5CF6]/30 bg-[#070A16] text-sm text-[#F3F4F6] placeholder:text-[#9CA3AF]/65 focus:outline-none focus:border-[#8B5CF6]"
                  />

                  <button
                    type="submit"
                    disabled={!inputValue.trim() || isLoading || isTranscribing}
                    aria-label={t({
                      en: 'Send question',
                      ar: 'إرسال السؤال',
                      fr: 'Envoyer la question',
                      es: 'Enviar pregunta',
                      de: 'Frage senden',
                      tr: 'Soruyu gönder',
                    })}
                    className="sq-btn-primary min-h-[44px] min-w-[44px] px-4 rounded-full text-white flex items-center justify-center disabled:opacity-45 shrink-0"
                  >
                    <Send className={`w-4 h-4 ${isAr ? 'rotate-180' : ''}`} />
                  </button>
                </form>

                {micNotice && <p className="text-xs text-amber-300 leading-snug">{micNotice}</p>}
                  </div>
                )}
              </section>
            );

            return isFullscreenActive && typeof document !== 'undefined'
              ? createPortal(explainStageNode, document.body)
              : explainStageNode;
          })()
        ) : (
          /* PRACTICE, HONEST AI EVALUATION & GAMIFIED REWARD CARD */
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <section className="xl:col-span-7 sq-kit-card rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                <div className="flex items-center gap-3 min-w-0">
                  <UiKitIcon name="icon-dumbbell" size="lg" glow="lime" />
                  <div className="min-w-0">
                    <p className="font-mono-num text-[11px] font-semibold text-[#B6F36A]">
                      {t({
                        en: 'Stage 2 · Practical Application',
                        ar: 'المرحلة الثانية · التطبيق والتقييم',
                        fr: 'Étape 2 · Application pratique',
                        es: 'Etapa 2 · Aplicación práctica',
                        de: 'Phase 2 · Praktische Anwendung',
                        tr: '2. Aşama · Pratik Uygulama',
                      })}
                    </p>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-[#F3F4F6]">
                      {lesson.exercise.title}
                    </h2>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowExerciseHint((prev) => !prev)}
                  className="sq-glass-btn min-h-[36px] px-3 py-1 rounded-xl text-xs font-semibold text-[#C4B5FD] hover:text-[#B6F36A] inline-flex items-center gap-1.5"
                >
                  <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {showExerciseHint
                      ? t({
                          en: 'Hide Hint',
                          ar: 'إخفاء التلميح',
                          fr: 'Masquer l’indice',
                          es: 'Ocultar pista',
                          de: 'Hinweis ausblenden',
                          tr: 'İpucunu Gizle',
                        })
                      : t({
                          en: 'Show Hint',
                          ar: 'عرض تلميح',
                          fr: 'Afficher un indice',
                          es: 'Mostrar pista',
                          de: 'Hinweis zeigen',
                          tr: 'İpucu Göster',
                        })}
                  </span>
                </button>
              </div>

              <p className="text-sm text-[#D1D5DB] leading-relaxed">{lesson.exercise.prompt}</p>

              {showExerciseHint && (
                <div className="rounded-xl border border-[#8B5CF6]/35 bg-[#8B5CF6]/10 px-3.5 py-2.5 text-xs text-[#DDD6FE]">
                  <span className="font-semibold text-[#B6F36A]">
                    {t({
                      en: 'Hint: ',
                      ar: 'تلميح: ',
                      fr: 'Indice : ',
                      es: 'Pista: ',
                      de: 'Hinweis: ',
                      tr: 'İpucu: ',
                    })}
                  </span>
                  {lesson.exercise.hint}
                </div>
              )}

              <div className="space-y-2">
                {lesson.exercise.deliverableSteps.map((stepText, idx) => {
                  const checked = checkedSteps.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() =>
                        setCheckedSteps((prev) =>
                          prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
                        )
                      }
                      className={`w-full text-start rounded-xl border px-3.5 py-2.5 flex items-start gap-3 transition-colors ${
                        checked
                          ? 'border-[#B6F36A]/45 bg-[#B6F36A]/10 text-[#F3F4F6]'
                          : 'border-white/10 bg-[#121933]/70 hover:border-[#8B5CF6]/45 text-[#D1D5DB]'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-[#B6F36A] shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-[#9CA3AF] shrink-0 mt-0.5" />
                      )}
                      <span className="text-xs sm:text-sm">{stepText}</span>
                    </button>
                  );
                })}
              </div>

              {activeCurriculumLesson && activeCurriculumLesson.quiz.questions.length > 1 ? (
                <div className="rounded-xl border border-white/10 bg-[#080C1B]/90 p-4 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#C4B5FD]">
                      {t({
                        en: 'Lesson Mastery Check:',
                        ar: 'اختبار التحقق من الفهم:',
                        fr: 'Vérification de compréhension :',
                        es: 'Comprobación de comprensión:',
                        de: 'Verständnisprüfung:',
                        tr: 'Anlama Kontrolü:',
                      })}
                    </p>
                    <button
                      type="button"
                      onClick={() => setMultiQuizChecked(true)}
                      className="min-h-[30px] px-3 py-1 rounded-lg border border-[#8B5CF6]/45 bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 text-[11px] font-semibold text-[#DDD6FE]"
                    >
                      {t({
                        en: 'Check Answers',
                        ar: 'تحقق من الإجابات',
                        fr: 'Vérifier',
                        es: 'Comprobar',
                        de: 'Prüfen',
                        tr: 'Kontrol Et',
                      })}
                    </button>
                  </div>

                  {activeCurriculumLesson.quiz.questions.map((qItem, qIdx) => {
                    const picked = multiQuizAnswers[qIdx];
                    const isQCorrect = picked === qItem.correctIndex;
                    return (
                      <div key={qItem.id} className="space-y-2 pt-2 border-t border-white/10 first:border-t-0 first:pt-0">
                        <p className="text-sm font-medium text-[#F3F4F6]">
                          {qIdx + 1}. {qItem.prompt}
                        </p>
                        <div className="space-y-1.5">
                          {qItem.options.map((opt, idx) => {
                            const selected = picked === idx;
                            const isCorrectOpt = idx === qItem.correctIndex;
                            let optClass =
                              'border-white/10 bg-[#121933]/70 hover:border-[#8B5CF6]/50 text-[#D1D5DB]';
                            if (multiQuizChecked && selected && isCorrectOpt) {
                              optClass = 'border-[#B6F36A] bg-[#B6F36A]/15 text-[#F3F4F6]';
                            } else if (multiQuizChecked && selected && !isCorrectOpt) {
                              optClass = 'border-amber-400/70 bg-amber-500/10 text-amber-100';
                            } else if (selected) {
                              optClass = 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#F3F4F6]';
                            }
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() =>
                                  setMultiQuizAnswers((prev) => ({ ...prev, [qIdx]: idx }))
                                }
                                className={`w-full text-start rounded-lg border px-3 py-2 text-xs flex items-center gap-2.5 transition-colors ${optClass}`}
                              >
                                <span className="font-mono-num font-bold px-1.5 py-0.5 rounded bg-[#080C1B] border border-white/10">
                                  {String.fromCharCode(65 + idx)}
                                </span>
                                <span>{opt}</span>
                              </button>
                            );
                          })}
                        </div>
                        {multiQuizChecked && typeof picked === 'number' && (
                          <p className={`text-xs ${isQCorrect ? 'text-[#B6F36A]' : 'text-amber-300'}`}>
                            {qItem.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-white/10 bg-[#080C1B]/90 p-4 space-y-3">
                  <p className="text-xs font-semibold text-[#C4B5FD]">
                    {t({
                      en: 'Quick Comprehension Check:',
                      ar: 'تحقق سريع من الفهم:',
                      fr: 'Vérification rapide :',
                      es: 'Comprobación rápida de comprensión:',
                      de: 'Kurze Verständnisprüfung:',
                      tr: 'Hızlı Anlama Kontrolü:',
                    })}
                  </p>
                  <p className="text-sm font-medium text-[#F3F4F6]">{lesson.quiz.question}</p>
                  <div className="space-y-1.5">
                    {lesson.quiz.options.map((opt, idx) => {
                      const selected = selectedQuizOption === idx;
                      const isCorrectOpt = idx === lesson.quiz.correctIndex;
                      let optClass =
                        'border-white/10 bg-[#121933]/70 hover:border-[#8B5CF6]/50 text-[#D1D5DB]';
                      if (quizChecked && selected && isCorrectOpt) {
                        optClass = 'border-[#B6F36A] bg-[#B6F36A]/15 text-[#F3F4F6]';
                      } else if (quizChecked && selected && !isCorrectOpt) {
                        optClass = 'border-amber-400/70 bg-amber-500/10 text-amber-100';
                      } else if (selected) {
                        optClass = 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#F3F4F6]';
                      }
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setSelectedQuizOption(idx);
                            setQuizChecked(true);
                          }}
                          className={`w-full text-start rounded-lg border px-3 py-2 text-xs flex items-center gap-2.5 transition-colors ${optClass}`}
                        >
                          <span className="font-mono-num font-bold px-1.5 py-0.5 rounded bg-[#080C1B] border border-white/10">
                            {String.fromCharCode(65 + idx)}
                          </span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                  {quizChecked && (
                    <p className={`text-xs ${isQuizCorrect ? 'text-[#B6F36A]' : 'text-amber-300'}`}>
                      {lesson.quiz.explanation}
                    </p>
                  )}
                </div>
              )}

              {activeCurriculumLesson ? (
                <div className="space-y-3">
                  <PythonCodeEditor
                    exercise={activeCurriculumLesson.exercise}
                    code={pythonCode}
                    onChange={(nextCode) => {
                      setPythonCode(nextCode);
                      setPracticeNotes(nextCode);
                    }}
                    onReviewCode={handleEvaluateExercise}
                    onRequestHint={async () => {
                      setShowExerciseHint(true);
                    }}
                    onLocalTestScored={(score, feedback) => {
                      const passed = score >= 70;
                      const localResult: LessonEvaluationResult = {
                        score,
                        passed,
                        summary: feedback,
                        strengths: passed
                          ? [
                              t({
                                en: 'Python code compiled cleanly and passed automated unit verification checks.',
                                ar: 'تم تشغيل كود بايثون بنجاح واجتياز اختبارات التحقق التلقائية.',
                                fr: 'Code Python exécuté et validé par les tests unitaires.',
                                es: 'Código Python ejecutado y validado con pruebas unitarias.',
                                de: 'Python-Code fehlerfrei ausgeführt und alle Tests bestanden.',
                                tr: 'Python kodu çalıştırıldı ve birim testlerini geçti.',
                              }),
                            ]
                          : [],
                        mistakes: passed ? [] : [feedback],
                        improvementGuidance: passed
                          ? t({
                              en: 'Great work! You can now mark this lesson completed and unlock the next one.',
                              ar: 'عمل ممتاز! يمكنك الآن اعتماد الدرس والانتقال مباشرة للدرس التالي.',
                              fr: 'Excellent travail ! Vous pouvez passer à la leçon suivante.',
                              es: '¡Excelente! Ahora puedes completar esta lección y avanzar.',
                              de: 'Super! Du kannst jetzt zur nächsten Lektion wechseln.',
                              tr: 'Harika iş! Bu dersi tamamlayıp sonraki derse geçebilirsin.',
                            })
                          : t({
                              en: 'Inspect the console traceback or assertion output above, refine your Python code, and click Run & Test Python again.',
                              ar: 'راجع مخرجات الخطأ في شاشة بايثون أعلاه وعدّل الكود ثم أعد التشغيل.',
                              fr: 'Inspectez la console ci-dessus, corrigez votre code et relancez les tests.',
                              es: 'Revisa la salida en consola, ajusta tu código y vuelve a probar.',
                              de: 'Prüfe die Konsolenausgabe oben, korrigiere deinen Code und teste erneut.',
                              tr: 'Yukarıdaki konsol çıktısını incele, kodunu düzelt ve tekrar test et.',
                            }),
                        nextRecommendation: nextLesson
                          ? nextLesson.title
                          : lesson.title,
                        cycleStage: passed ? 'apply' : 'improve',
                        applyChallenge:
                          activeCurriculumLesson.exercise.expectedBehavior ||
                          lesson.exercise.prompt,
                        evaluatedAt: new Date().toISOString(),
                      };
                      setEvalError(null);
                      setEvalResult(localResult);
                      saveLessonEvaluationScore(subSkill.id, lesson.id, score);
                      setCycleStage(passed ? 'apply' : 'improve');
                      if (onStructuredLessonPracticeSave) {
                        void onStructuredLessonPracticeSave(lesson.id, score, feedback, pythonCode);
                      }
                    }}
                    isReviewing={evalLoading}
                    aiAvailable={tutorAvailable}
                    lastFeedback={evalResult?.summary}
                    lastScore={evalResult?.score}
                    language={preferredLanguage}
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <label
                    htmlFor="theater-exercise-answer"
                    className="block text-xs font-semibold text-[#DDD6FE]"
                  >
                    {t({
                      en: 'Write your practical solution here for AI Teacher review:',
                      ar: 'اكتب إجابتك العملية هنا ليراجعها المعلّم الذكي:',
                      fr: 'Rédigez votre réponse pratique ici pour l’évaluation du Professeur IA :',
                      es: 'Escribe tu solución práctica aquí para revisión del Profesor IA:',
                      de: 'Schreibe deine Praxislösung hier für die KI-Lehrerprüfung:',
                      tr: 'YZ Öğretmen incelemesi için pratik çözümünü buraya yaz:',
                    })}
                  </label>
                  <textarea
                    id="theater-exercise-answer"
                    rows={5}
                    value={practiceNotes}
                    onChange={(e) => setPracticeNotes(e.target.value)}
                    placeholder={t({
                      en: 'Write your problem breakdown, solution steps, or code...',
                      ar: 'اكتب خطوات الحل، المثال، أو الكود الخاص بك...',
                      fr: 'Décrivez votre raisonnement, vos étapes ou votre code...',
                      es: 'Escribe tu desglose del problema, pasos de solución o código...',
                      de: 'Schreibe deine Problemanalyse, Lösungsschritte oder Code...',
                      tr: 'Problem analizini, çözüm adımlarını veya kodunu yaz...',
                    })}
                    className="w-full p-3.5 rounded-xl border border-[#8B5CF6]/30 bg-[#070A16] text-sm text-[#F3F4F6] placeholder:text-[#9CA3AF]/60 focus:outline-none focus:border-[#8B5CF6]"
                  />
                </div>
              )}

              {evalError && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-400/45 bg-amber-500/10 p-3 flex items-start gap-2 text-xs text-amber-100"
                >
                  <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <span>{evalError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setPhase('explain')}
                  className="sq-glass-btn min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold text-[#D1D5DB] hover:text-[#F3F4F6] inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className={`w-3.5 h-3.5 ${isAr ? 'rotate-180' : ''}`} />
                  <span>
                    {t({
                      en: 'Back to Visual Stage',
                      ar: 'رجوع لعرض الدرس',
                      fr: 'Retour à la classe visuelle',
                      es: 'Volver al escenario visual',
                      de: 'Zurück zur visuellen Bühne',
                      tr: 'Görsel Sahneye Dön',
                    })}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={evalLoading}
                  onClick={() => void handleEvaluateExercise()}
                  className="sq-btn-primary min-h-[44px] px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 disabled:opacity-55"
                >
                  {evalLoading ? (
                    <Compass className="w-4 h-4 animate-spin text-[#B6F36A]" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-[#B6F36A]" />
                  )}
                  <span>
                    {evalLoading
                      ? t({
                          en: 'Reviewing Your Answer...',
                          ar: 'جاري مراجعة إجابتك...',
                          fr: 'Analyse de votre réponse...',
                          es: 'Revisando tu respuesta...',
                          de: 'Deine Antwort wird geprüft...',
                          tr: 'Yanıtın İnceleniyor...',
                        })
                      : t({
                          en: 'Submit for AI Review',
                          ar: 'أرسل الإجابة للتقييم',
                          fr: 'Soumettre à l’évaluation IA',
                          es: 'Enviar para revisión IA',
                          de: 'Zur KI-Prüfung absenden',
                          tr: 'YZ İncelemesine Gönder',
                        })}
                  </span>
                </button>
              </div>
            </section>

            {/* Evaluation Verdict & Gamified Medal + Stars Reward Card */}
            <aside className="xl:col-span-5 sq-kit-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex items-center gap-3 min-w-0">
                  <AiTeacherCharacter
                    state={
                      evalLoading
                        ? 'thinking'
                        : evalResult?.passed
                          ? 'celebrating'
                          : evalResult
                            ? 'correcting'
                            : 'idle'
                    }
                    language={preferredLanguage}
                    compact
                  />
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-bold text-[#F3F4F6]">
                      {t({
                        en: 'AI Teacher Verdict',
                        ar: 'قرار المعلّم الذكي',
                        fr: 'Verdict du Professeur IA',
                        es: 'Veredicto del Profesor IA',
                        de: 'KI-Lehrer-Urteil',
                        tr: 'YZ Öğretmen Değerlendirmesi',
                      })}
                    </h3>
                    <p className="text-[11px] text-[#9CA3AF]">
                      {t({
                        en: 'Honest answer check before advancing',
                        ar: 'تقييم حقيقي لإجابتك قبل الانتقال',
                        fr: 'Vérification réelle avant de continuer',
                        es: 'Comprobación honesta antes de avanzar',
                        de: 'Echte Antwortprüfung vor dem Weitergehen',
                        tr: 'İlerlemeden önce gerçek yanıt kontrolü',
                      })}
                    </p>
                  </div>
                </div>
                {evalResult && (
                  <span
                    className={`font-mono-num text-sm font-bold px-2.5 py-0.5 rounded-full border shrink-0 tabular-nums ${
                      evalResult.passed
                        ? 'border-[#B6F36A]/55 bg-[#B6F36A]/15 text-[#B6F36A]'
                        : 'border-amber-400/55 bg-amber-500/15 text-amber-200'
                    }`}
                  >
                    {evalResult.score}%
                  </span>
                )}
              </div>

              {(evalResult?.passed || isLessonCompleted) && (
                <div className="rounded-2xl border border-[#FBBF24]/45 bg-gradient-to-br from-[#23194D]/95 via-[#17183B]/95 to-[#102624]/95 p-4 flex items-center justify-between gap-3 shadow-[0_12px_30px_-12px_rgba(251,191,36,0.4)]">
                  <div className="flex items-center gap-3 min-w-0">
                    <UiKitIcon
                      name="medal-gold"
                      size="xl"
                      glow="gold"
                      alt={t({
                        en: 'Gold mastery medal',
                        ar: 'وسام الإتقان الذهبي',
                        fr: 'Médaille d’or',
                        es: 'Medalla de oro al dominio',
                        de: 'Goldene Meistermedaille',
                        tr: 'Altın ustalık madalyası',
                      })}
                    />
                    <div className="space-y-1.5 min-w-0">
                      <p className="font-display text-xs sm:text-sm font-extrabold text-[#FEF3C7]">
                        {t({
                          en: 'Mastery Reward Unlocked!',
                          ar: 'تم فتح مكافأة الإتقان!',
                          fr: 'Récompense de maîtrise débloquée !',
                          es: '¡Recompensa de dominio desbloqueada!',
                          de: 'Meisterschafts-Belohnung freigeschaltet!',
                          tr: 'Ustalık Ödülü Açıldı!',
                        })}
                      </p>
                      <UiKitStarRating
                        score={evalResult?.score ?? profile.lessonQuizScores?.[lesson.id] ?? 100}
                        size="xs"
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#B6F36A]/55 bg-[#B6F36A]/20 text-[11px] font-mono-num font-extrabold text-[#D9F99D] tabular-nums">
                          <span>⚡ +{lesson.xpReward} XP</span>
                        </div>
                        <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[#38BDF8]/55 bg-[#38BDF8]/15 text-[11px] font-mono-num font-extrabold text-[#BAE6FD] tabular-nums">
                          <span>⛏️ +0.025 SQT</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <KitCircularProgress
                    percent={evalResult?.score ?? profile.lessonQuizScores?.[lesson.id] ?? 100}
                    size={56}
                    strokeWidth={5}
                  />
                </div>
              )}

              {!evalResult && !evalLoading && (
                <p className="text-xs text-[#9CA3AF] leading-relaxed">
                  {t({
                    en: 'Write your exercise solution and click Submit for AI Review. Your AI Teacher analyzes your real answer, explains mistakes, and unlocks the next lesson upon passing.',
                    ar: 'اكتب حل التمرين في المساحة المجاورة ثم أرسله. سيحلل المعلّم الذكي إجابتك، يوضح الأخطاء إن وجدت، ويفتح الدرس التالي عند النجاح.',
                    fr: 'Rédigez votre solution et cliquez sur Soumettre. Votre Professeur IA analyse votre vraie réponse, explique les erreurs et débloque la suite.',
                    es: 'Escribe tu solución y haz clic en Enviar. Tu Profesor IA analizará tu respuesta real, explicará errores y desbloqueará la siguiente lección al aprobar.',
                    de: 'Schreibe deine Lösung und klicke auf Absenden. Dein KI-Lehrer analysiert deine echte Antwort, erklärt Fehler und schaltet die nächste Lektion frei.',
                    tr: 'Alıştırma çözümünü yaz ve İncelemeye Gönder’e tıkla. YZ Öğretmenin yanıtını analiz eder, hataları açıklar ve geçince sonraki dersi açar.',
                  })}
                </p>
              )}

              {evalResult && (
                <div className="space-y-3 text-xs">
                  <div
                    className={`rounded-xl border p-3.5 space-y-1.5 ${
                      evalResult.passed
                        ? 'border-[#B6F36A]/45 bg-[#0F1E28]'
                        : 'border-amber-400/45 bg-[#1D1627]'
                    }`}
                  >
                    <p className="font-display text-sm font-bold text-[#F3F4F6] inline-flex items-center gap-2">
                      {evalResult.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-[#B6F36A]" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-amber-300" />
                      )}
                      <span>
                        {evalResult.passed
                          ? t({
                              en: 'Ready to Advance!',
                              ar: 'مستعد للانتقال للدرس التالي!',
                              fr: 'Prêt pour la suite !',
                              es: '¡Listo para avanzar!',
                              de: 'Bereit für den nächsten Schritt!',
                              tr: 'İlerlemeye Hazırsın!',
                            })
                          : t({
                              en: 'Needs Clarification Before Advancing',
                              ar: 'تحتاج إلى توضيح وتحسين قبل الانتقال',
                              fr: 'À clarifier avant de continuer',
                              es: 'Requiere aclaración antes de avanzar',
                              de: 'Vor dem Weitergehen noch klären',
                              tr: 'İlerlemeden Önce Netleştirme Gerekli',
                            })}
                      </span>
                    </p>
                    <p className="text-[#E5E7EB] leading-relaxed">{evalResult.summary}</p>
                  </div>

                  <VoiceTeacherPlayer
                    text={`${evalResult.summary} ${evalResult.improvementGuidance}`}
                    language={preferredLanguage}
                    isActive={phase === 'practice'}
                    compact
                    hideTranscriptBox
                    showWaveform={false}
                  />

                  {evalResult.strengths.length > 0 && (
                    <div className="rounded-xl border border-white/10 bg-[#0B1022] p-3 space-y-1">
                      <p className="font-semibold text-[#B6F36A]">
                        {t({
                          en: 'What You Got Right:',
                          ar: 'نقاط القوة:',
                          fr: 'Points forts :',
                          es: 'Lo que acertaste:',
                          de: 'Das war richtig:',
                          tr: 'Doğru Yaptıkların:',
                        })}
                      </p>
                      <ul className="space-y-1 text-[#E5E7EB]">
                        {evalResult.strengths.map((s, idx) => (
                          <li key={idx}>• {s}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {evalResult.mistakes.length > 0 && (
                    <div className="rounded-xl border border-amber-400/30 bg-[#181426] p-3 space-y-1">
                      <p className="font-semibold text-amber-300">
                        {t({
                          en: 'Mistakes & Gaps Found:',
                          ar: 'الأخطاء أو النقاط الناقصة:',
                          fr: 'Points à corriger :',
                          es: 'Errores y brechas detectadas:',
                          de: 'Gefundene Fehler & Lücken:',
                          tr: 'Bulunan Hatalar ve Eksikler:',
                        })}
                      </p>
                      <ul className="space-y-1 text-amber-100/90">
                        {evalResult.mistakes.map((m, idx) => (
                          <li key={idx}>• {m}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="rounded-xl border border-white/10 bg-[#0B1022] p-3 space-y-1">
                    <p className="font-semibold text-[#C4B5FD]">
                      {t({
                        en: 'Guidance to Improve:',
                        ar: 'كيف تحسّن إجابتك:',
                        fr: 'Conseils d’amélioration :',
                        es: 'Guía para mejorar:',
                        de: 'Tipps zur Verbesserung:',
                        tr: 'Gelişim Rehberi:',
                      })}
                    </p>
                    <p className="text-[#D1D5DB] leading-relaxed">
                      {evalResult.improvementGuidance}
                    </p>
                  </div>

                  {!evalResult.passed && (
                    <button
                      type="button"
                      onClick={handleReExplainMistakes}
                      className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#8B5CF6]/55 bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/30 text-xs font-semibold text-[#F3F4F6] inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-[#B6F36A]" />
                      <span>
                        {t({
                          en: 'Re-explain Missed Concept (Visual + Voice)',
                          ar: 'أعد شرح النقطة الغامضة بالصوت والرسم',
                          fr: 'Réexpliquer le point manqué (Visuel + Voix)',
                          es: 'Reexplicar concepto (Visual + Voz)',
                          de: 'Konzept erneut erklären (Visuell + Sprache)',
                          tr: 'Kaçırılan Kavramı Yeniden Anlat (Görsel + Ses)',
                        })}
                      </span>
                    </button>
                  )}
                </div>
              )}

              <div className="pt-3 border-t border-white/10 space-y-2">
                <button
                  type="button"
                  onClick={() => void handleCompleteAndAdvance()}
                  className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                    isNextUnlocked
                      ? 'bg-[#B6F36A] hover:bg-[#a6e755] text-[#0B0F1E]'
                      : 'border border-white/15 bg-[#121933] text-[#9CA3AF]'
                  }`}
                >
                  {isNextUnlocked ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                  <span>
                    {nextLesson
                      ? isLessonCompleted
                        ? t({
                            en: `Next: Lesson ${nextLesson.order}`,
                            ar: `الانتقال للدرس ${nextLesson.order}`,
                            fr: `Suivant : Leçon ${nextLesson.order}`,
                            es: `Siguiente: Lección ${nextLesson.order}`,
                            de: `Weiter: Lektion ${nextLesson.order}`,
                            tr: `Sonraki: Ders ${nextLesson.order}`,
                          })
                        : t({
                            en: `Complete (+${lesson.xpReward} XP) & Next Lesson`,
                            ar: `اعتماد الدرس (+${lesson.xpReward} XP) والانتقال للتالي`,
                            fr: `Valider (+${lesson.xpReward} XP) & Leçon suivante`,
                            es: `Completar (+${lesson.xpReward} XP) y Siguiente`,
                            de: `Abschließen (+${lesson.xpReward} XP) & Nächste`,
                            tr: `Tamamla (+${lesson.xpReward} XP) & Sonraki Ders`,
                          })
                      : t({
                          en: `Complete Lesson (+${lesson.xpReward} XP)`,
                          ar: `إتمام المسار (+${lesson.xpReward} XP)`,
                          fr: `Terminer la leçon (+${lesson.xpReward} XP)`,
                          es: `Completar lección (+${lesson.xpReward} XP)`,
                          de: `Lektion abschließen (+${lesson.xpReward} XP)`,
                          tr: `Dersi Tamamla (+${lesson.xpReward} XP)`,
                        })}
                  </span>
                  <ArrowRight className={`w-4 h-4 ${isAr ? 'rotate-180' : ''}`} />
                </button>
              </div>
            </aside>
          </div>
        )}
      </main>

      {/* C. Ask AI Teacher Sheet (when triggered outside explain stage) */}
      {askDrawerOpen && phase !== 'explain' && (
        <div
          role="dialog"
          aria-label={t({
            en: 'Ask AI Teacher',
            ar: 'اسأل المدرس الذكي',
            fr: 'Demander au Professeur IA',
            es: 'Preguntar al Profesor IA',
            de: 'KI-Lehrer fragen',
            tr: 'YZ Öğretmene Sor',
          })}
          className="fixed inset-x-3 bottom-4 sm:bottom-6 sm:inset-x-auto sm:end-6 sm:w-[460px] z-[90] rounded-3xl border border-[#8B5CF6]/55 bg-[#0B1026]/98 p-4 shadow-[0_24px_64px_-12px_rgba(139,92,246,0.75)] backdrop-blur-xl space-y-3"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
            <div className="flex items-center gap-2">
              <UiKitIcon name="icon-brain" size="sm" glow="purple" />
              <h3 className="font-display text-sm font-bold text-[#F3F4F6]">
                {t({
                  en: 'Ask Your AI Teacher',
                  ar: 'اسأل مدرسك الذكي',
                  fr: 'Posez votre question',
                  es: 'Pregunta a tu Profesor IA',
                  de: 'Frage deinen KI-Lehrer',
                  tr: 'YZ Öğretmenine Sor',
                })}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setAskDrawerOpen(false)}
              aria-label={t({
                en: 'Close',
                ar: 'إغلاق',
                fr: 'Fermer',
                es: 'Cerrar',
                de: 'Schließen',
                tr: 'Kapat',
              })}
              className="w-8 h-8 rounded-full border border-white/10 bg-[#121936] text-[#9CA3AF] hover:text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!inputValue.trim() || isLoading || isTranscribing) return;
              unlockAudioPlayback();
              void sendToTeacher(inputValue, 'teach-me');
            }}
            className="flex flex-wrap sm:flex-nowrap items-center gap-2"
          >
            <input
              ref={askInputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={t({
                en: `Ask about "${lesson.title}"...`,
                ar: `اسأل عن أي جزء من "${lesson.title}"...`,
                fr: `Question sur « ${lesson.title} »...`,
                es: `Pregunta sobre "${lesson.title}"...`,
                de: `Frage zu „${lesson.title}“...`,
                tr: `"${lesson.title}" hakkında sor...`,
              })}
              aria-label={t({
                en: 'Ask your AI Teacher',
                ar: 'اسأل مدرسك الذكي',
                fr: 'Posez votre question',
                es: 'Pregunta a tu Profesor IA',
                de: 'Frage deinen KI-Lehrer',
                tr: 'YZ Öğretmenine sor',
              })}
              className="flex-1 min-w-[160px] min-h-[44px] px-4 rounded-full border border-[#8B5CF6]/30 bg-[#070A16] text-sm text-[#F3F4F6] placeholder:text-[#9CA3AF]/65 focus:outline-none focus:border-[#8B5CF6]"
            />

            <button
              type="submit"
              disabled={!inputValue.trim() || isLoading || isTranscribing}
              aria-label={t({
                en: 'Send question',
                ar: 'إرسال السؤال',
                fr: 'Envoyer la question',
                es: 'Enviar pregunta',
                de: 'Frage senden',
                tr: 'Soruyu gönder',
              })}
              className="sq-btn-primary min-h-[44px] min-w-[44px] px-4 rounded-full text-white flex items-center justify-center disabled:opacity-45 shrink-0"
            >
              <Send className={`w-4 h-4 ${isAr ? 'rotate-180' : ''}`} />
            </button>
          </form>
        </div>
      )}

      {/* D. Floating Tools, Language & 6-Stage Learning Steps Drawer */}
      {toolsDrawerOpen && (
        <div
          role="dialog"
          aria-label={t({
            en: 'Lesson steps and tools',
            ar: 'مراحل الدرس والأدوات',
            fr: 'Étapes et outils',
            es: 'Pasos y herramientas',
            de: 'Schritte und Werkzeuge',
            tr: 'Ders adımları ve araçlar',
          })}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex justify-end"
          onClick={() => setToolsDrawerOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] h-full overflow-y-auto border-s border-[#8B5CF6]/40 bg-[#0A0F24]/98 p-5 space-y-5 shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#B6F36A]" />
                <h2 className="font-display text-base font-bold text-[#F3F4F6]">
                  {t({
                    en: 'Steps & Classroom Tools',
                    ar: 'مراحل التعلّم والأدوات',
                    fr: 'Étapes & Outils',
                    es: 'Pasos y Herramientas',
                    de: 'Schritte & Werkzeuge',
                    tr: 'Adımlar ve Araçlar',
                  })}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setToolsDrawerOpen(false)}
                aria-label={t({
                  en: 'Close drawer',
                  ar: 'إغلاق',
                  fr: 'Fermer',
                  es: 'Cerrar panel',
                  de: 'Schließen',
                  tr: 'Paneli kapat',
                })}
                className="w-8 h-8 rounded-full border border-white/10 bg-[#121936] text-[#9CA3AF] hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Language + Auto-Voice Controls */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-[#C4B5FD]">
                {t({
                  en: 'Language & Voice',
                  ar: 'اللغة والصوت التلقائي',
                  fr: 'Langue & Voix',
                  es: 'Idioma y Voz',
                  de: 'Sprache & Stimme',
                  tr: 'Dil ve Ses',
                })}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="group"
                  aria-label={t({
                    en: 'Lesson language',
                    ar: 'لغة الدرس',
                    fr: 'Langue de la leçon',
                    es: 'Idioma de la lección',
                    de: 'Unterrichtssprache',
                    tr: 'Ders dili',
                  })}
                  className="inline-flex flex-wrap items-center rounded-2xl border border-[#8B5CF6]/35 bg-[#080C1B] p-1 gap-1"
                >
                  <Languages className="w-3.5 h-3.5 text-[#C4B5FD] mx-1 shrink-0" aria-hidden="true" />
                  {SUPPORTED_LANGUAGES.map((langOpt) => (
                    <button
                      key={langOpt.code}
                      type="button"
                      onClick={() => setPreferredLanguage(langOpt.code)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all whitespace-nowrap ${
                        preferredLanguage === langOpt.code
                          ? 'bg-[#B6F36A] text-[#0B0F1E]'
                          : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                      }`}
                    >
                      {langOpt.nativeLabel}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    unlockAudioPlayback();
                    setAutoVoice((prev) => !prev);
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    autoVoice
                      ? 'border-[#B6F36A]/45 bg-[#B6F36A]/10 text-[#B6F36A]'
                      : 'border-white/10 bg-[#121933] text-[#9CA3AF]'
                  }`}
                >
                  {autoVoice ? (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {autoVoice
                      ? t({
                          en: 'Auto Voice On',
                          ar: 'صوت تلقائي',
                          fr: 'Voix auto',
                          es: 'Voz automática',
                          de: 'Sprache an',
                          tr: 'Otomatik Ses',
                        })
                      : t({
                          en: 'Muted',
                          ar: 'صامت',
                          fr: 'Muet',
                          es: 'Silenciado',
                          de: 'Stumm',
                          tr: 'Sessiz',
                        })}
                  </span>
                </button>
              </div>
            </div>

            {/* Lesson Progress, Streak & XP */}
            <section className="rounded-2xl border border-white/10 bg-[#0E1530]/90 p-4 space-y-3">
              <div className="flex items-center gap-3.5">
                <KitCircularProgress percent={lessonProgressPct} size={52} strokeWidth={5} />
                <div className="min-w-0 space-y-1">
                  <p className="font-mono-num text-xs text-[#C4B5FD]">
                    {t({
                      en: `Lesson ${lesson.order} of ${totalLessonsCount}`,
                      ar: `الدرس ${lesson.order} من ${totalLessonsCount}`,
                      fr: `Leçon ${lesson.order} sur ${totalLessonsCount}`,
                      es: `Lección ${lesson.order} de ${totalLessonsCount}`,
                      de: `Lektion ${lesson.order} von ${totalLessonsCount}`,
                      tr: `Ders ${lesson.order} / ${totalLessonsCount}`,
                    })}
                    {' · '}
                    {Math.max(lesson.sessionCount, activeScenes.length)}{' '}
                    {t({
                      en: 'sessions',
                      ar: 'جلسات',
                      fr: 'sessions',
                      es: 'sesiones',
                      de: 'Einheiten',
                      tr: 'oturum',
                    })}
                  </p>
                  <p className="text-xs font-semibold text-[#F3F4F6] truncate">{lesson.title}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="rounded-xl border border-white/10 bg-[#080C1B]/80 px-2.5 py-2 flex items-center gap-1.5">
                  <UiKitIcon name="badge-flame" size="sm" glow="gold" />
                  <div className="min-w-0">
                    <p className="font-mono-num text-xs font-bold text-[#FDE68A] tabular-nums">
                      {profile.streakDays}
                    </p>
                    <p className="text-[10px] text-[#9CA3AF] truncate">
                      {t({
                        en: 'Streak',
                        ar: 'سلسلة',
                        fr: 'Série',
                        es: 'Racha',
                        de: 'Serie',
                        tr: 'Seri',
                      })}
                    </p>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#080C1B]/80 px-2.5 py-2 flex items-center gap-1.5">
                  <UiKitIcon name="badge-xp" size="sm" glow="lime" />
                  <div className="min-w-0">
                    <p className="font-mono-num text-xs font-bold text-[#B6F36A] tabular-nums">
                      {profile.xp}
                    </p>
                    <p className="text-[10px] text-[#9CA3AF] truncate">XP</p>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#080C1B]/80 px-2.5 py-2 flex items-center gap-1.5">
                  <UiKitIcon name="badge-trophy" size="sm" glow="purple" />
                  <div className="min-w-0">
                    <p className="font-mono-num text-xs font-bold text-[#DDD6FE] tabular-nums">
                      Lv.{levelInfo.level}
                    </p>
                    <p className="text-[10px] text-[#9CA3AF] truncate">
                      {t({
                        en: 'Rank',
                        ar: 'المستوى',
                        fr: 'Niveau',
                        es: 'Rango',
                        de: 'Rang',
                        tr: 'Rütbe',
                      })}
                    </p>
                  </div>
                </div>
              </div>

              <XpProgressTrack
                variant="xp"
                percent={lessonProgressPct}
                currentValueLabel={`${(profile.completedLessonIds ?? []).length} ${t({
                  en: 'completed',
                  ar: 'مكتمل',
                  fr: 'terminées',
                  es: 'completadas',
                  de: 'abgeschlossen',
                  tr: 'tamamlandı',
                })}`}
                targetValueLabel={`+${lesson.xpReward} XP`}
              />
            </section>

            {/* 6-Stage Learning Steps */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[#F3F4F6]">
                  {t({
                    en: 'Learning Steps',
                    ar: 'مراحل التعلّم',
                    fr: 'Étapes d’apprentissage',
                    es: 'Pasos de aprendizaje',
                    de: 'Lernschritte',
                    tr: 'Öğrenme Adımları',
                  })}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setToolsDrawerOpen(false);
                    openAiStudio({ subSkillId: subSkill.id, lessonId: lesson.id, mode: 'teach-me' });
                  }}
                  className="text-[11px] font-semibold text-[#C4B5FD] hover:text-[#B6F36A] whitespace-nowrap"
                >
                  {t({
                    en: 'AI Studio ↗',
                    ar: 'الاستوديو ↗',
                    fr: 'Studio IA ↗',
                    es: 'Estudio IA ↗',
                    de: 'KI-Studio ↗',
                    tr: 'YZ Stüdyo ↗',
                  })}
                </button>
              </div>

              <div className="space-y-1.5">
                {LEARNING_STEPS.map((step, idx) => {
                  const isDone = idx < currentStepIdx || isLessonCompleted;
                  const isActive = idx === currentStepIdx && !isLessonCompleted;
                  const isPracticeStep = idx >= 2;

                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => {
                        setCycleStage(step.id);
                        setPhase(isPracticeStep ? 'practice' : 'explain');
                        setToolsDrawerOpen(false);
                      }}
                      className={`w-full text-start rounded-xl border px-3 py-2.5 flex items-center gap-3 transition-colors ${
                        isActive
                          ? 'border-[#8B5CF6]/70 bg-[#8B5CF6]/20'
                          : isDone
                            ? 'border-[#B6F36A]/35 bg-[#B6F36A]/5 hover:border-[#B6F36A]/55'
                            : 'border-white/5 bg-[#080C1B]/70 hover:border-white/15'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                          isDone
                            ? 'bg-[#B6F36A] text-[#0B0F1E]'
                            : isActive
                              ? 'bg-[#8B5CF6] text-white'
                              : 'bg-[#151D38] text-[#9CA3AF]'
                        }`}
                      >
                        {isDone ? (
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        ) : isActive ? (
                          <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </span>

                      <div className="min-w-0">
                        <p
                          className={`text-xs font-semibold truncate ${
                            isActive || isDone ? 'text-[#F3F4F6]' : 'text-[#9CA3AF]'
                          }`}
                        >
                          {step.titles[preferredLanguage] ?? step.titles.en}
                        </p>
                        <p className="text-[11px] text-[#9CA3AF] truncate">
                          {step.subs[preferredLanguage] ?? step.subs.en}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Teacher Memory */}
            {(learningMemory.needsReviewTopics.length > 0 ||
              learningMemory.understoodTopics.length > 0) && (
              <section className="rounded-2xl border border-white/10 bg-[#0E1530]/85 p-3.5 space-y-2 text-xs">
                <p className="font-semibold text-[#DDD6FE]">
                  {t({
                    en: 'Teacher Memory',
                    ar: 'ذاكرة المعلّم',
                    fr: 'Mémoire du tuteur',
                    es: 'Memoria del profesor',
                    de: 'Lehrer-Speicher',
                    tr: 'Öğretmen Hafızası',
                  })}
                </p>
                {learningMemory.needsReviewTopics[0] && (
                  <p className="text-[#FDE68A] leading-snug">
                    {t({
                      en: 'Needs review: ',
                      ar: 'يحتاج مراجعة: ',
                      fr: 'À revoir : ',
                      es: 'Por repasar: ',
                      de: 'Wiederholen: ',
                      tr: 'Tekrar gerekli: ',
                    })}
                    {learningMemory.needsReviewTopics[0]}
                  </p>
                )}
                {learningMemory.understoodTopics[0] && (
                  <p className="text-[#B6F36A] leading-snug">
                    {t({
                      en: 'Understood: ',
                      ar: 'مفهوم متقن: ',
                      fr: 'Acquis : ',
                      es: 'Comprendido: ',
                      de: 'Verstanden: ',
                      tr: 'Kavrandı: ',
                    })}
                    {learningMemory.understoodTopics[0]}
                  </p>
                )}
              </section>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
