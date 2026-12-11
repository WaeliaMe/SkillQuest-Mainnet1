import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Crown,
  ExternalLink,
  FileText,
  GraduationCap,
  Loader2,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  Trophy,
  XCircle,
} from '@/src/components/ui/lucideIcons';
import { LessonTheater } from '../components/ai/LessonTheater';
import { GamificationIconContainer } from '../components/gamification/GamificationIcons';
import { XpProgressTrack } from '../components/gamification/XpProgressTrack';
import {
  AssetIcon,
  getCategoryAssetName,
  KitCategoryBadge,
  KitCircularProgress,
  KitDifficultyBadge,
  KitStatChip,
} from '../components/ui/AssetKitPrimitives';
import { SectionBackdrop } from '../components/ui/SectionBackdrop';
import { useAuth } from '../context/AuthContext';
import { useSkillQuest } from '../context/SkillQuestContext';
import { SKILL_CATEGORIES } from '../data/catalog';
import { getLocalizedCurriculumCourse } from '../data/pythonCourseTranslations';
import { getLocalizedCategory } from '../data/taxonomy';
import {
  courseToModulesAndLessons,
  courseToSubSkill,
} from '../lib/courseTheaterAdapter';
import { getUiCopy } from '../lib/i18n';
import { translateTriOrMulti } from '../lib/languages';
import { type PythonExecutionResult, runPythonCode } from '../lib/pyodideRunner';
import { usePiUser } from '../pi/PiAuth';
import { aiTutorService, type TutorStatusInfo } from '../services/aiTutorService';
import {
  emptyStudentProgressBundle,
  enrollInStructuredCourse,
  fetchCourseById,
  fetchStudentCurriculumProgress,
  flattenCourseLessons,
  getContinueLessonForCourse,
  isCurriculumAdminHandle,
  isStructuredLessonUnlocked,
  PYTHON_FOUNDATIONS_COURSE_ID,
  requestCurriculumAiCoach,
  saveStructuredLessonProgress,
  submitStructuredProject,
  submitStructuredQuizAttempt,
} from '../services/curriculumService';
import { unlockAudioEngine } from '../services/voiceAudioEngine';
import type {
  CurriculumCourse,
  CurriculumLesson,
  CurriculumModule,
  CurriculumProject,
  CurriculumQuiz,
  StudentCurriculumProgressBundle,
} from '../types/skillquest';

function getSafeHttpUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function CourseDetailPage() {
  const {
    selectedCourseId,
    selectedLessonId,
    autoLaunchCourseTheater,
    setAutoLaunchCourseTheater,
    profile,
    preferredLanguage,
    setLessonTheaterActive,
    navigate,
    grantCurriculumXp,
    showToast,
  } = useSkillQuest();
  const { googleUser, user: authUser } = useAuth();
  const { user: piUser } = usePiUser();

  const ui = useMemo(() => getUiCopy(preferredLanguage), [preferredLanguage]);
  const t = <T,>(map: { en: T; ar?: T; fr?: T; es?: T; de?: T; tr?: T }): T =>
    translateTriOrMulti(preferredLanguage, map);

  const isAdmin = isCurriculumAdminHandle(piUser?.username);
  const studentKey = useMemo(() => {
    if (piUser?.uid) return `pi_${piUser.uid}`;
    if (googleUser?.uid) return `fb_${googleUser.uid}`;
    if (authUser?.id) return `sb_${authUser.id}`;
    return 'guest';
  }, [authUser?.id, googleUser?.uid, piUser?.uid]);

  const [course, setCourse] = useState<CurriculumCourse | null>(null);
  const [progress, setProgress] = useState<StudentCurriculumProgressBundle>(
    emptyStudentProgressBundle
  );
  const [loading, setLoading] = useState(true);
  const [tutorStatus, setTutorStatus] = useState<TutorStatusInfo | null>(null);
  const [adminQaBypass, setAdminQaBypass] = useState(false);

  const [activeLessonId, setActiveLessonId] = useState<string>('');
  const [theaterOpen, setTheaterOpen] = useState<boolean>(false);

  // Project & Final Exam interactive drawers on syllabus page
  const [expandedProjectModId, setExpandedProjectModId] = useState<string | null>(null);
  const [finalExamOpen, setFinalExamOpen] = useState(false);

  const [projectCodeDrafts, setProjectCodeDrafts] = useState<Record<string, string>>({});
  const [projectReflections, setProjectReflections] = useState<Record<string, string>>({});
  const [isEvaluatingProject, setIsEvaluatingProject] = useState(false);
  const [isRunningProject, setIsRunningProject] = useState(false);
  const [projectStdinText, setProjectStdinText] = useState('');
  const [showProjectStdin, setShowProjectStdin] = useState(false);
  const [projectExecResult, setProjectExecResult] = useState<PythonExecutionResult | null>(null);

  const [quizAnswersByQuizId, setQuizAnswersByQuizId] = useState<
    Record<string, Record<number, number>>
  >({});
  const [submittedQuizResult, setSubmittedQuizResult] = useState<
    Record<string, { scorePercent: number; passed: boolean; answers: number[] }>
  >({});

  useEffect(() => {
    let active = true;
    void aiTutorService.checkStatus().then((status) => {
      if (active) setTutorStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const targetCourseId = selectedCourseId || PYTHON_FOUNDATIONS_COURSE_ID;
    setLoading(true);
    setTheaterOpen(false);
    setLessonTheaterActive(false);

    void Promise.all([
      fetchCourseById(targetCourseId, isAdmin),
      fetchStudentCurriculumProgress(studentKey),
    ])
      .then(([loadedCourse, loadedProgress]) => {
        if (!active) return;
        setCourse(loadedCourse);
        setProgress(loadedProgress);

        if (loadedCourse) {
          const orderedLessons = flattenCourseLessons(loadedCourse);
          const continueInfo = getContinueLessonForCourse(loadedCourse, loadedProgress);
          const requestedLesson =
            selectedLessonId && orderedLessons.find((l) => l.id === selectedLessonId)
              ? orderedLessons.find((l) => l.id === selectedLessonId)!
              : continueInfo.nextLesson ?? orderedLessons[0] ?? null;

          if (requestedLesson) {
            setActiveLessonId(requestedLesson.id);
            if (autoLaunchCourseTheater) {
              const unlocked = isStructuredLessonUnlocked(
                loadedCourse,
                requestedLesson,
                loadedProgress,
                isAdmin && adminQaBypass
              );
              if (unlocked) {
                unlockAudioEngine();
                setTheaterOpen(true);
                setLessonTheaterActive(true);
                void enrollInStructuredCourse(
                  studentKey,
                  loadedCourse.id,
                  requestedLesson.id
                ).then((nextBundle) => {
                  if (active) setProgress(nextBundle);
                });
              }
              setAutoLaunchCourseTheater(false);
            }
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    adminQaBypass,
    autoLaunchCourseTheater,
    isAdmin,
    selectedCourseId,
    selectedLessonId,
    setAutoLaunchCourseTheater,
    setLessonTheaterActive,
    studentKey,
  ]);

  useEffect(() => {
    setLessonTheaterActive(theaterOpen);
    return () => setLessonTheaterActive(false);
  }, [setLessonTheaterActive, theaterOpen]);

  const localizedCourse = useMemo(
    () => (course ? getLocalizedCurriculumCourse(course, preferredLanguage) : null),
    [course, preferredLanguage]
  );

  const converted = useMemo(() => {
    if (!localizedCourse) return null;
    const subSkill = courseToSubSkill(localizedCourse, preferredLanguage);
    const mapped = courseToModulesAndLessons(localizedCourse, preferredLanguage);
    return {
      subSkill,
      ...mapped,
    };
  }, [localizedCourse, preferredLanguage]);

  const rawLessons = useMemo<CurriculumLesson[]>(
    () => (localizedCourse ? flattenCourseLessons(localizedCourse) : []),
    [localizedCourse]
  );

  const sortedRawModules = useMemo<CurriculumModule[]>(() => {
    if (!localizedCourse) return [];
    return [...localizedCourse.modules]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((mod) => ({
        ...mod,
        lessons: [...mod.lessons].sort((a, b) => a.orderIndex - b.orderIndex),
      }));
  }, [localizedCourse]);

  const category = useMemo(() => {
    const catId = localizedCourse?.categoryId ?? 'programming-software';
    const raw = SKILL_CATEGORIES.find((c) => c.id === catId) ?? SKILL_CATEGORIES[0];
    return getLocalizedCategory(raw, preferredLanguage);
  }, [localizedCourse?.categoryId, preferredLanguage]);

  const continueInfo = useMemo(() => {
    if (!localizedCourse) {
      return {
        nextLesson: null,
        lastCompletedLesson: null,
        completedCount: 0,
        totalCount: 0,
        progressPercent: 0,
      };
    }
    return getContinueLessonForCourse(localizedCourse, progress);
  }, [localizedCourse, progress]);

  const initialPracticeCodeByLesson = useMemo(() => {
    const map: Record<string, string> = {};
    for (const [lid, lp] of Object.entries(progress.lessonProgress)) {
      if (lp.exerciseSubmittedCode) {
        map[lid] = lp.exerciseSubmittedCode;
      }
    }
    return map;
  }, [progress.lessonProgress]);

  const activeTheaterLesson = useMemo(() => {
    if (!converted || converted.allLessons.length === 0) return null;
    if (activeLessonId) {
      const match = converted.allLessons.find((l) => l.id === activeLessonId);
      if (match) return match;
    }
    if (continueInfo.nextLesson) {
      const match = converted.allLessons.find((l) => l.id === continueInfo.nextLesson!.id);
      if (match) return match;
    }
    return converted.allLessons[0];
  }, [activeLessonId, continueInfo.nextLesson, converted]);

  const activeRawLesson = useMemo(
    () => rawLessons.find((l) => l.id === activeTheaterLesson?.id) ?? rawLessons[0] ?? null,
    [activeTheaterLesson?.id, rawLessons]
  );

  const activeTheaterModule = useMemo(() => {
    if (!converted || !activeTheaterLesson) return null;
    return (
      converted.modules.find((m) => m.id === activeTheaterLesson.moduleId) ??
      converted.modules[0] ??
      null
    );
  }, [activeTheaterLesson, converted]);

  const nextTheaterLesson = useMemo(() => {
    if (!converted || !activeTheaterLesson) return null;
    const idx = converted.allLessons.findIndex((l) => l.id === activeTheaterLesson.id);
    if (idx >= 0 && idx + 1 < converted.allLessons.length) {
      return converted.allLessons[idx + 1];
    }
    return null;
  }, [activeTheaterLesson, converted]);

  const isEnrolled = Boolean(localizedCourse && progress.enrollments[localizedCourse.id]);

  const ensureEnrolled = async (lessonId?: string | null) => {
    if (!localizedCourse || progress.enrollments[localizedCourse.id]) return;
    const nextBundle = await enrollInStructuredCourse(
      studentKey,
      localizedCourse.id,
      lessonId ?? rawLessons[0]?.id ?? null
    );
    setProgress(nextBundle);
  };

  const handleLaunchTheater = async (lessonId: string) => {
    if (!localizedCourse) return;
    const rawTarget = rawLessons.find((l) => l.id === lessonId);
    if (
      rawTarget &&
      !isStructuredLessonUnlocked(localizedCourse, rawTarget, progress, isAdmin && adminQaBypass)
    ) {
      const prereq = rawLessons.find((l) => l.id === rawTarget.prerequisiteLessonId);
      showToast(
        t({
          en: 'Complete Prerequisite First',
          ar: 'أكمل الدرس السابق أولاً',
          fr: 'Terminez d’abord le prérequis',
          es: 'Completa primero el requisito previo',
          de: 'Schließe zuerst die Voraussetzung ab',
          tr: 'Önce ön koşul dersini tamamlayın',
        }),
        prereq
          ? t({
              en: `Finish "${prereq.title}" to unlock this lesson.`,
              ar: `أنهِ درس "${prereq.title}" لفتح هذا الدرس.`,
              fr: `Terminez « ${prereq.title} » pour débloquer cette leçon.`,
              es: `Completa «${prereq.title}» para desbloquear esta lección.`,
              de: `Schließe „${prereq.title}“ ab, um diese Lektion freizuschalten.`,
              tr: `Bu dersi açmak için "${prereq.title}" dersini tamamlayın.`,
            })
          : undefined,
        'warning'
      );
      return;
    }
    unlockAudioEngine();
    setActiveLessonId(lessonId);
    setTheaterOpen(true);
    setLessonTheaterActive(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    await ensureEnrolled(lessonId);
  };

  const handleToggleProjectDrawer = async (mod: CurriculumModule) => {
    if (!localizedCourse || !mod.project) return;
    const isOpening = expandedProjectModId !== mod.id;
    setExpandedProjectModId(isOpening ? mod.id : null);
    setProjectExecResult(null);
    if (!isOpening) return;

    await ensureEnrolled(mod.lessons[0]?.id ?? null);
    const existingSub = progress.projectSubmissions[mod.project.id];
    if (!projectCodeDrafts[mod.project.id]) {
      const starterKeys = Object.keys(mod.project.starterFiles ?? {});
      const initialCode =
        existingSub?.submissionCode ??
        (starterKeys.length > 0 ? mod.project.starterFiles[starterKeys[0]] : '');
      setProjectCodeDrafts((prev) => ({ ...prev, [mod.project!.id]: initialCode }));
    }
    if (!projectReflections[mod.project.id] && existingSub?.reflection) {
      setProjectReflections((prev) => ({ ...prev, [mod.project!.id]: existingSub.reflection }));
    }
  };

  const handleRunProjectCode = async (project: CurriculumProject) => {
    const code = (projectCodeDrafts[project.id] ?? '').trim();
    if (!code || isRunningProject) return;
    setIsRunningProject(true);
    try {
      const stdinLines = projectStdinText
        .split('\n')
        .map((line) => line.replace(/\r$/, ''))
        .filter((line, idx, arr) => idx < arr.length - 1 || line.length > 0);
      const res = await runPythonCode(code, {
        stdinLines,
        runDiscoveredTests: true,
      });
      setProjectExecResult(res);
    } finally {
      setIsRunningProject(false);
    }
  };

  const handleSubmitProject = async (project: CurriculumProject, mod: CurriculumModule) => {
    if (!localizedCourse) return;
    const code = (projectCodeDrafts[project.id] ?? '').trim();
    const reflection = (projectReflections[project.id] ?? '').trim();

    if (!code) {
      showToast(
        t({
          en: 'Add Project Code First',
          ar: 'أضف كود المشروع أولاً',
          fr: 'Ajoutez d’abord le code du projet',
          es: 'Agrega primero el código del proyecto',
          de: 'Füge zuerst den Projektcode hinzu',
          tr: 'Önce proje kodunu ekleyin',
        }),
        undefined,
        'warning'
      );
      return;
    }

    await ensureEnrolled(mod.lessons[0]?.id ?? null);
    setIsEvaluatingProject(true);
    try {
      const stdinLines = projectStdinText
        .split('\n')
        .map((line) => line.replace(/\r$/, ''))
        .filter((line, idx, arr) => idx < arr.length - 1 || line.length > 0);
      const pyResult = await runPythonCode(code, {
        stdinLines,
        runDiscoveredTests: true,
      });
      setProjectExecResult(pyResult);

      let scorePercent = 0;
      let passed = false;
      let aiFeedback = '';
      let strengths: string[] = [];
      let improvements: string[] = [];

      if (!pyResult.syntaxValid || !pyResult.ok) {
        scorePercent = 35;
        passed = false;
        aiFeedback = `${t({
          en: 'Python reported an error while executing your project:',
          ar: 'ظهر خطأ أثناء تشغيل كود المشروع في بايثون:',
          fr: 'Python a signalé une erreur lors de l’exécution de votre projet :',
          es: 'Python informó un error al ejecutar tu proyecto:',
          de: 'Python hat beim Ausführen deines Projekts einen Fehler gemeldet:',
          tr: 'Projeniz çalıştırılırken Python bir hata bildirdi:',
        })}\n${pyResult.error || pyResult.stderr}`;
        improvements = [
          t({
            en: 'Fix the Python syntax or runtime traceback shown above and re-run tests.',
            ar: 'أصلح الخطأ البرمجي الظاهر في شاشة المخرجات ثم أعد التشغيل والتسليم.',
            fr: 'Corrigez l’erreur de syntaxe ou d’exécution ci-dessus puis relancez les tests.',
            es: 'Corrige el error de sintaxis o ejecución anterior y vuelve a ejecutar las pruebas.',
            de: 'Behebe den Syntax- oder Laufzeitfehler oben und starte die Tests erneut.',
            tr: 'Yukarıdaki sözdizimi veya çalışma hatasını düzeltin ve testleri yeniden çalıştırın.',
          }),
        ];
      } else if (pyResult.testResults.length > 0) {
        const passedTests = pyResult.testResults.filter((r) => r.passed).length;
        const pct = Math.round((passedTests / pyResult.testResults.length) * 100);
        scorePercent = pct;
        passed = pct >= 70;
        aiFeedback = `${t({
          en: `Local Python Test Runner: ${passedTests}/${pyResult.testResults.length} test functions passed (${pct}%).`,
          ar: `نتيجة فحص بايثون المحلي: نجح ${passedTests} من ${pyResult.testResults.length} اختبارات (${pct}%).`,
          fr: `Exécuteur de tests Python : ${passedTests}/${pyResult.testResults.length} fonctions de test réussies (${pct} %).`,
          es: `Ejecutor local de pruebas Python: ${passedTests}/${pyResult.testResults.length} funciones aprobadas (${pct}%).`,
          de: `Lokaler Python-Testlauf: ${passedTests}/${pyResult.testResults.length} Testfunktionen bestanden (${pct} %).`,
          tr: `Yerel Python Test Çalıştırıcı: ${passedTests}/${pyResult.testResults.length} test fonksiyonu geçti (%${pct}).`,
        })}\n${pyResult.testResults
          .map((r) => `${r.passed ? '✓' : '✗'} ${r.name}${r.message ? ` — ${r.message}` : ''}`)
          .join('\n')}`;
      } else {
        const hasDefs = /\bdef\s+\w+\s*\(/.test(code);
        const meaningfulLength = code.length >= 60;
        scorePercent = hasDefs && meaningfulLength ? 85 : meaningfulLength ? 75 : 55;
        passed = scorePercent >= 70;
        aiFeedback = t({
          en: 'Python executed your project cleanly with zero errors. Tip: add def test_*() functions using assert to verify edge cases.',
          ar: 'تم تشغيل كود المشروع بنجاح بدون أخطاء. نصيحة: أضف دوال def test_*() مع assert للتحقق من الحالات الاستثنائية.',
          fr: 'Python a exécuté votre projet sans erreur. Astuce : ajoutez des fonctions def test_*() avec assert pour tester les cas limites.',
          es: 'Python ejecutó tu proyecto sin errores. Consejo: agrega funciones def test_*() con assert para verificar casos límite.',
          de: 'Python hat dein Projekt fehlerfrei ausgeführt. Tipp: Ergänze def test_*()-Funktionen mit assert für Randfälle.',
          tr: 'Python projenizi hatasız çalıştırdı. İpucu: uç durumları doğrulamak için assert içeren def test_*() fonksiyonları ekleyin.',
        });
      }

      if (tutorStatus?.available) {
        try {
          const aiRes = await requestCurriculumAiCoach({
            action: 'evaluate_project',
            courseId: localizedCourse.id,
            moduleId: mod.id,
            projectId: project.id,
            studentCode: code,
            message: reflection || project.title,
            language: preferredLanguage,
          });
          if (typeof aiRes.scorePercent === 'number') scorePercent = aiRes.scorePercent;
          if (typeof aiRes.passed === 'boolean') passed = aiRes.passed;
          if (aiRes.reply) aiFeedback = aiRes.reply;
          if (Array.isArray(aiRes.strengths)) strengths = aiRes.strengths;
          if (Array.isArray(aiRes.improvements)) improvements = aiRes.improvements;
        } catch {
          // Keep verified Pyodide runtime score & feedback when cloud AI is offline
        }
      }

      const wasPassedBefore = Boolean(progress.projectSubmissions[project.id]?.passed);
      const nextBundle = await submitStructuredProject(studentKey, {
        courseId: localizedCourse.id,
        projectId: project.id,
        projectTitle: project.title,
        isCapstone: project.isCapstone,
        submissionCode: code,
        reflection,
        scorePercent,
        passed,
        aiFeedback,
        strengths,
        improvements,
        status: 'reviewed',
      });
      setProgress(nextBundle);

      if (passed && !wasPassedBefore) {
        grantCurriculumXp(project.xpReward, project.isCapstone ? 0.08 : 0.04, project.title);
      } else {
        showToast(
          t({
            en: `Project Evaluated: ${scorePercent}%`,
            ar: `تم تقييم المشروع: ${scorePercent}%`,
            fr: `Projet évalué : ${scorePercent} %`,
            es: `Proyecto evaluado: ${scorePercent}%`,
            de: `Projekt bewertet: ${scorePercent} %`,
            tr: `Proje Değerlendirildi: %${scorePercent}`,
          }),
          undefined,
          passed ? 'success' : 'info'
        );
      }
    } finally {
      setIsEvaluatingProject(false);
    }
  };

  const handleSubmitFinalQuiz = async (quiz: CurriculumQuiz) => {
    if (!localizedCourse || quiz.questions.length === 0) return;
    await ensureEnrolled(rawLessons[0]?.id ?? null);

    const selections = quizAnswersByQuizId[quiz.id] ?? {};
    const answers = quiz.questions.map((_, idx) =>
      typeof selections[idx] === 'number' ? selections[idx] : -1
    );
    if (answers.some((a) => a < 0)) {
      showToast(
        t({
          en: 'Answer All Questions',
          ar: 'أجب عن جميع الأسئلة أولاً',
          fr: 'Répondez à toutes les questions',
          es: 'Responde todas las preguntas',
          de: 'Beantworte alle Fragen',
          tr: 'Tüm Soruları Yanıtlayın',
        }),
        t({
          en: 'Select an option for every question before submitting.',
          ar: 'اختر إجابة لكل سؤال قبل إرسال الاختبار.',
          fr: 'Sélectionnez une réponse pour chaque question avant de soumettre.',
          es: 'Selecciona una opción para cada pregunta antes de enviar.',
          de: 'Wähle für jede Frage eine Antwort aus, bevor du absendest.',
          tr: 'Göndermeden önce her soru için bir seçenek belirleyin.',
        }),
        'warning'
      );
      return;
    }

    const correctCount = quiz.questions.reduce(
      (sum, q, idx) => (answers[idx] === q.correctIndex ? sum + 1 : sum),
      0
    );
    const scorePercent = Math.round((correctCount / quiz.questions.length) * 100);
    const passed = scorePercent >= quiz.passingScore;
    const alreadyPassed = progress.quizAttempts.some((a) => a.quizId === quiz.id && a.passed);

    setSubmittedQuizResult((prev) => ({
      ...prev,
      [quiz.id]: { scorePercent, passed, answers },
    }));

    const nextBundle = await submitStructuredQuizAttempt(studentKey, {
      courseId: localizedCourse.id,
      quizId: quiz.id,
      lessonId: null,
      scorePercent,
      passed,
      answers,
    });
    setProgress(nextBundle);

    if (passed) {
      if (!alreadyPassed) {
        grantCurriculumXp(150, 0.1, quiz.title);
      } else {
        showToast(
          t({
            en: `Assessment Passed (${scorePercent}%)`,
            ar: `اجتزت التقييم (${scorePercent}%)`,
            fr: `Évaluation réussie (${scorePercent} %)`,
            es: `Evaluación aprobada (${scorePercent}%)`,
            de: `Abschlussprüfung bestanden (${scorePercent} %)`,
            tr: `Değerlendirme Geçildi (%${scorePercent})`,
          }),
          undefined,
          'success'
        );
      }
    } else {
      showToast(
        t({
          en: `Score: ${scorePercent}% (Need ${quiz.passingScore}%)`,
          ar: `النتيجة: ${scorePercent}% (المطلوب ${quiz.passingScore}%)`,
          fr: `Score : ${scorePercent} % (requis : ${quiz.passingScore} %)`,
          es: `Puntuación: ${scorePercent}% (necesario: ${quiz.passingScore}%)`,
          de: `Ergebnis: ${scorePercent} % (benötigt: ${quiz.passingScore} %)`,
          tr: `Puan: %${scorePercent} (Gerekli: %${quiz.passingScore})`,
        }),
        t({
          en: 'Review the explanations below and try again.',
          ar: 'راجع الشرح أسفل كل سؤال وحاول مجدداً.',
          fr: 'Consultez les explications ci-dessous et réessayez.',
          es: 'Revisa las explicaciones abajo e inténtalo de nuevo.',
          de: 'Lies die Erklärungen unten und versuche es erneut.',
          tr: 'Aşağıdaki açıklamaları inceleyin ve tekrar deneyin.',
        }),
        'info'
      );
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 md:px-6 lg:px-8 py-14 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 text-[#38BDF8] animate-spin" aria-hidden="true" />
        <p className="text-sm text-[#9CA3AF]">
          {t({
            en: 'Loading course curriculum...',
            ar: 'جاري تحميل منهج الدورة...',
            fr: 'Chargement du programme du cours...',
            es: 'Cargando el currículo del curso...',
            de: 'Kurslehrplan wird geladen...',
            tr: 'Kurs müfredatı yükleniyor...',
          })}
        </p>
      </div>
    );
  }

  if (!localizedCourse || !converted || !activeTheaterLesson || !activeTheaterModule) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-14 text-center space-y-4">
        <p className="text-base text-[#D1D5DB]">
          {t({
            en: 'Course not found or unpublished.',
            ar: 'الدورة غير متوفرة حالياً.',
            fr: 'Cours introuvable ou non publié.',
            es: 'Curso no encontrado o no publicado.',
            de: 'Kurs nicht gefunden oder nicht veröffentlicht.',
            tr: 'Kurs bulunamadı veya yayında değil.',
          })}
        </p>
        <button
          type="button"
          onClick={() => navigate('explore')}
          className="sq-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold text-white"
        >
          {t({
            en: 'Back to Explore',
            ar: 'العودة للاستكشاف',
            fr: 'Retour à l’exploration',
            es: 'Volver a explorar',
            de: 'Zurück zum Entdecken',
            tr: 'Keşfet’e Dön',
          })}
        </button>
      </div>
    );
  }

  // Unified AI Classroom Theater Mode (identical presentation stage, AI image generation, and voice teacher)
  if (theaterOpen) {
    return (
      <LessonTheater
        subSkill={converted.subSkill}
        lesson={activeTheaterLesson}
        moduleTitle={activeTheaterModule.title}
        totalLessonsCount={converted.allLessons.length}
        nextLesson={nextTheaterLesson}
        onExitToSyllabus={() => {
          setTheaterOpen(false);
          setAutoLaunchCourseTheater(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onSelectLesson={(lessonId) => {
          const targetRaw = rawLessons.find((l) => l.id === lessonId);
          const isImmediateNext =
            targetRaw && activeRawLesson && targetRaw.prerequisiteLessonId === activeRawLesson.id;
          if (
            targetRaw &&
            !isImmediateNext &&
            !isStructuredLessonUnlocked(localizedCourse, targetRaw, progress, isAdmin && adminQaBypass)
          ) {
            setTheaterOpen(false);
            showToast(
              t({
                en: 'Complete Prerequisite First',
                ar: 'أكمل الدرس السابق أولاً',
                fr: 'Terminez d’abord le prérequis',
                es: 'Completa primero el requisito previo',
                de: 'Schließe zuerst die Voraussetzung ab',
                tr: 'Önce ön koşul dersini tamamlayın',
              }),
              undefined,
              'warning'
            );
            return;
          }
          setActiveLessonId(lessonId);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        curriculumCourseLessons={converted.curriculumLessonMap}
        initialPracticeCodeByLesson={initialPracticeCodeByLesson}
        onStructuredLessonPracticeSave={async (lessonId, score, feedback, code) => {
          await ensureEnrolled(lessonId);
          const prevProg = progress.lessonProgress[lessonId];
          const nextBundle = await saveStructuredLessonProgress(studentKey, {
            lessonId,
            courseId: localizedCourse.id,
            status: prevProg?.status === 'completed' ? 'completed' : 'in_progress',
            exerciseSubmittedCode: code,
            exerciseFeedback: feedback,
            exerciseScore: score,
            quizBestScore: prevProg?.quizBestScore,
            completedAt: prevProg?.completedAt ?? null,
          });
          setProgress(nextBundle);
        }}
        onStructuredLessonCompleted={async (lessonId, score, feedback, code) => {
          await ensureEnrolled(lessonId);
          const prevProg = progress.lessonProgress[lessonId];
          const nextBundle = await saveStructuredLessonProgress(studentKey, {
            lessonId,
            courseId: localizedCourse.id,
            status: 'completed',
            exerciseSubmittedCode: code || prevProg?.exerciseSubmittedCode,
            exerciseFeedback: feedback ?? prevProg?.exerciseFeedback,
            exerciseScore: score ?? prevProg?.exerciseScore,
            quizBestScore: prevProg?.quizBestScore,
            completedAt: new Date().toISOString(),
          });
          setProgress(nextBundle);
        }}
        isCustomNextLessonUnlocked={(targetLessonId) => {
          const targetRaw = rawLessons.find((l) => l.id === targetLessonId);
          if (!targetRaw) return true;
          if (activeRawLesson && targetRaw.prerequisiteLessonId === activeRawLesson.id) {
            return true;
          }
          return isStructuredLessonUnlocked(
            localizedCourse,
            targetRaw,
            progress,
            isAdmin && adminQaBypass
          );
        }}
      />
    );
  }

  const assetName = getCategoryAssetName(localizedCourse.categoryId);
  const nextOrFirstLessonId = continueInfo.nextLesson?.id ?? rawLessons[0]?.id ?? '';
  const nextLessonObj =
    converted.allLessons.find((l) => l.id === nextOrFirstLessonId) ?? converted.allLessons[0];
  const nextLessonUnlocked = nextOrFirstLessonId
    ? (() => {
        const rawTarget = rawLessons.find((l) => l.id === nextOrFirstLessonId);
        return rawTarget
          ? isStructuredLessonUnlocked(localizedCourse, rawTarget, progress, isAdmin && adminQaBypass)
          : true;
      })()
    : true;

  const projectModules = sortedRawModules.filter((m) => Boolean(m.project));
  const finalQuizPassed = localizedCourse.finalAssessmentQuiz
    ? progress.quizAttempts.some(
        (a) => a.quizId === localizedCourse.finalAssessmentQuiz?.id && a.passed
      )
    : false;
  const officialRefUrl = getSafeHttpUrl(localizedCourse.officialReferenceUrl);

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 lg:px-8 py-6 md:py-8 space-y-6">
      {/* Top Breadcrumb Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('explore', { categoryFilter: localizedCourse.categoryId })}
          className="min-h-[40px] inline-flex items-center gap-2 text-sm text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
          <span>
            {ui.common.back}: {category.shortName}
          </span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setAdminQaBypass((v) => !v)}
                className={`sq-glass-btn min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
                  adminQaBypass ? 'text-[#B6F36A] border-[#B6F36A]/55' : 'text-[#DDD6FE]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {adminQaBypass
                    ? t({
                        en: 'Admin QA: All Unlocked',
                        ar: 'وضع الأدمن: الكل مفتوح',
                        fr: 'QA Admin : tout déverrouillé',
                        es: 'QA Admin: todo desbloqueado',
                        de: 'Admin-QA: alles entsperrt',
                        tr: 'Yönetici QA: Tümü Açık',
                      })
                    : t({
                        en: 'Admin QA Lock',
                        ar: 'فتح الكل للأدمن',
                        fr: 'Verrou QA Admin',
                        es: 'Bloqueo QA Admin',
                        de: 'Admin-QA-Sperre',
                        tr: 'Yönetici QA Kilidi',
                      })}
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigate('admin-curriculum')}
                className="sq-glass-btn min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold text-[#FDE68A] hover:text-[#B6F36A] inline-flex items-center gap-1.5"
              >
                <Crown className="w-3.5 h-3.5 text-[#FBBF24]" aria-hidden="true" />
                <span>
                  {t({
                    en: 'Curriculum Manager',
                    ar: 'إدارة المنهج',
                    fr: 'Gestionnaire de cours',
                    es: 'Gestor de currículo',
                    de: 'Lehrplan-Manager',
                    tr: 'Müfredat Yöneticisi',
                  })}
                </span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => void handleLaunchTheater(activeTheaterLesson.id)}
            className="sq-glass-btn min-h-[38px] px-4 py-1.5 rounded-full text-xs font-medium text-[#DDD6FE] hover:text-[#B6F36A] inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#B6F36A]" aria-hidden="true" />
            <span>{ui.nav.aiStudio}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('my-learning')}
            className="sq-glass-btn min-h-[38px] px-4 py-1.5 rounded-full text-xs font-medium text-[#F3F4F6] inline-flex items-center gap-2"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#C4B5FD]" aria-hidden="true" />
            <span>{ui.nav.myLearning}</span>
          </button>
        </div>
      </div>

      {/* Unified Course & Learning Path Header Card */}
      <section className="relative rounded-3xl overflow-hidden border border-[#38BDF8]/25 bg-[#080D1F] p-5 md:p-7 space-y-5 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.85)]">
        <SectionBackdrop section="lesson" variant="banner" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4 min-w-0">
            <GamificationIconContainer
              size="lg"
              tone={continueInfo.progressPercent >= 100 ? 'lime' : 'purple'}
            >
              <AssetIcon
                name={assetName}
                size="lg"
                glow={continueInfo.progressPercent >= 100 ? 'lime' : 'cyan'}
              />
            </GamificationIconContainer>

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <KitCategoryBadge categoryId={localizedCourse.categoryId} label={category.shortName} />
                <KitDifficultyBadge difficulty={localizedCourse.level} />
                <KitStatChip
                  icon="project-layers"
                  label={`${sortedRawModules.length} ${t({
                    en: 'weeks',
                    ar: 'أسابيع',
                    fr: 'semaines',
                    es: 'semanas',
                    de: 'Wochen',
                    tr: 'hafta',
                  })}`}
                />
                <KitStatChip
                  icon="learn-books"
                  label={`${continueInfo.completedCount}/${continueInfo.totalCount} ${ui.common.lessons}`}
                  tone="cyan"
                />
                {localizedCourse.isFreePreviewCourse && (
                  <span className="font-mono-num text-[10px] px-2.5 py-0.5 rounded-full border border-[#B6F36A]/45 bg-[#B6F36A]/15 text-[#B6F36A] font-bold">
                    {t({
                      en: 'Free Full Course',
                      ar: 'دورة مجانية بالكامل',
                      fr: 'Cours complet gratuit',
                      es: 'Curso completo gratis',
                      de: 'Kostenloser Komplettkurs',
                      tr: 'Ücretsiz Tam Kurs',
                    })}
                  </span>
                )}
                {tutorStatus && !tutorStatus.available && (
                  <span className="font-mono-num text-[11px] text-amber-300">
                    ·{' '}
                    {t({
                      en: 'Offline fallback mode',
                      ar: 'وضع العرض الاحتياطي',
                      fr: 'Mode hors ligne',
                      es: 'Modo alternativo',
                      de: 'Offline-Modus',
                      tr: 'Çevrimdışı mod',
                    })}
                  </span>
                )}
              </div>

              <h1 className="font-display text-2xl md:text-3xl font-extrabold tracking-tight text-[#F3F4F6] text-balance">
                {localizedCourse.title}
              </h1>
              <p className="text-xs sm:text-sm text-[#C4B5FD] font-medium">
                <span className="text-[#F3F4F6]">{localizedCourse.subtitle}</span> —{' '}
                {localizedCourse.description}
              </p>
              <p className="text-xs text-[#9CA3AF] leading-relaxed max-w-2xl">
                {t({
                  en: 'Launch the interactive AI classroom for visual explainer slides, generated scene illustrations, synchronized voice teacher, and live Python coding practice.',
                  ar: 'اضغط ابدأ الدرس لفتح قاعة العرض التفاعلية الكاملة: شرائح ورسوم وصور مولدة بالذكاء الاصطناعي، شرح صوتي متزامن مع المعلم الذكي، وتطبيق عملي تفاعلي.',
                  fr: 'Lancez la salle interactive : diapositives illustrées, voix IA synchronisée et pratique en direct.',
                  es: 'Inicia el aula interactiva: diapositivas ilustradas, voz IA sincronizada y práctica real.',
                  de: 'Starte das interaktive KI-Klassenzimmer mit Folien, synchroner Stimme und praktischer Übung.',
                  tr: 'Görsel sunumlar, yapay zeka öğretmen sesi ve canlı uygulama için dersi başlat.',
                })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <KitCircularProgress percent={continueInfo.progressPercent} size={60} strokeWidth={5} />
            <div className="space-y-2">
              {nextLessonUnlocked && nextLessonObj && (
                <button
                  type="button"
                  onClick={() => void handleLaunchTheater(nextLessonObj.id)}
                  className="sq-btn-primary min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-bold text-white inline-flex items-center gap-2 whitespace-nowrap shadow-[0_12px_28px_-10px_rgba(139,92,246,0.9)]"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>
                    {continueInfo.completedCount > 0 && continueInfo.progressPercent < 100
                      ? `${ui.common.continueLearning} (${nextLessonObj.order})`
                      : continueInfo.progressPercent >= 100
                        ? t({
                            en: 'Review Lesson',
                            ar: 'مراجعة الدرس التفاعلي',
                            fr: 'Revoir la leçon',
                            es: 'Repasar lección',
                            de: 'Lektion wiederholen',
                            tr: 'Dersi Tekrarla',
                          })
                        : isEnrolled
                          ? t({
                              en: 'Start Lesson',
                              ar: 'ابدأ الدرس',
                              fr: 'Commencer la leçon',
                              es: 'Comenzar lección',
                              de: 'Lektion starten',
                              tr: 'Dersi Başlat',
                            })
                          : t({
                              en: 'Enroll & Start Lesson',
                              ar: 'التسجيل وبدء الدرس',
                              fr: 'S’inscrire et commencer',
                              es: 'Inscribirse y empezar',
                              de: 'Einschreiben & starten',
                              tr: 'Kaydol ve Başla',
                            })}
                  </span>
                </button>
              )}
              {continueInfo.lastCompletedLesson && (
                <p className="text-[11px] text-[#9CA3AF]">
                  {t({
                    en: 'Last completed:',
                    ar: 'آخر درس مكتمل:',
                    fr: 'Dernière terminée :',
                    es: 'Última completada:',
                    de: 'Zuletzt abgeschlossen:',
                    tr: 'Son tamamlanan:',
                  })}{' '}
                  {continueInfo.lastCompletedLesson.title}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="relative z-10">
          <XpProgressTrack
            variant="xp"
            percent={continueInfo.progressPercent}
            currentValueLabel={`${continueInfo.completedCount}/${continueInfo.totalCount} ${ui.common.lessons}`}
            targetValueLabel={t({
              en: 'Course Mastery',
              ar: 'إتقان الدورة',
              fr: 'Maîtrise du cours',
              es: 'Dominio del curso',
              de: 'Kurs-Beherrschung',
              tr: 'Kurs Ustalığı',
            })}
          />
        </div>
      </section>

      {/* Curriculum Modules & Lessons Syllabus Grid (identical to SubSkillDetailPage) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#F3F4F6]">
              {t({
                en: 'Interactive Curriculum Syllabus',
                ar: 'منهج الدروس التفاعلي',
                fr: 'Programme du cours',
                es: 'Programa de estudios',
                de: 'Interaktiver Lehrplan',
                tr: 'Etkileşimli Ders Müfredatı',
              })}
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              {t({
                en: 'Select any unlocked lesson below to launch it in the AI Classroom with slides, generated visuals, voice narration & Python lab.',
                ar: 'اختر أي درس متاح أدناه لفتحه مباشرة في قاعة العرض التفاعلية مع الشرائح والصور التوضيحية والصوت والتطبيق العملي.',
                fr: 'Sélectionnez une leçon débloquée ci-dessous pour l’ouvrir dans la salle IA avec diapositives, visuels, voix et labo Python.',
                es: 'Selecciona cualquier lección desbloqueada para abrirla en el aula IA con diapositivas, visuales, voz y práctica Python.',
                de: 'Wähle unten eine freigeschaltete Lektion für das KI-Klassenzimmer mit Folien, Visuals, Sprache & Python-Labor.',
                tr: 'Slaytlar, görseller, sesli anlatım ve Python laboratuvarı için kilidi açık bir dersi seçin.',
              })}
            </p>
          </div>
          <span className="font-mono-num text-xs text-[#B6F36A]">
            {converted.modules.length}{' '}
            {t({
              en: 'modules',
              ar: 'وحدات',
              fr: 'modules',
              es: 'módulos',
              de: 'Module',
              tr: 'modül',
            })}{' '}
            · {converted.allLessons.length} {ui.common.lessons}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {converted.modules.map((mod) => (
            <div key={mod.id} className="sq-kit-card rounded-2xl p-5 space-y-3.5">
              <div className="pb-2.5 border-b border-white/10">
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#B6F36A]">
                  {t({
                    en: `Week / Module 0${mod.order}`,
                    ar: `الأسبوع / الوحدة 0${mod.order}`,
                    fr: `Semaine / Module 0${mod.order}`,
                    es: `Semana / Módulo 0${mod.order}`,
                    de: `Woche / Modul 0${mod.order}`,
                    tr: `Hafta / Modül 0${mod.order}`,
                  })}
                </p>
                <h3 className="font-display text-base font-bold text-[#F3F4F6] mt-0.5">
                  {mod.title.replace(/^(Week|Module)\s*\d+\s*:\s*/i, '')}
                </h3>
                <p className="text-xs text-[#9CA3AF] mt-1 leading-relaxed">{mod.summary}</p>
              </div>

              <div className="space-y-2">
                {mod.lessons.map((lesson) => {
                  const rawLesson = rawLessons.find((rl) => rl.id === lesson.id);
                  const prog = progress.lessonProgress[lesson.id];
                  const done =
                    prog?.status === 'completed' ||
                    (profile.completedLessonIds ?? []).includes(lesson.id);
                  const unlocked = rawLesson
                    ? isStructuredLessonUnlocked(
                        localizedCourse,
                        rawLesson,
                        progress,
                        isAdmin && adminQaBypass
                      )
                    : true;
                  const isRecommendedNext = lesson.id === continueInfo.nextLesson?.id;
                  const score =
                    prog?.exerciseScore ??
                    prog?.quizBestScore ??
                    profile.lessonQuizScores?.[lesson.id];
                  const savedSessionIdx = profile.lessonSessionProgress?.[lesson.id] ?? 0;

                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => void handleLaunchTheater(lesson.id)}
                      className={`w-full text-start rounded-xl border px-3.5 py-3 flex items-center justify-between gap-3 transition-all ${
                        !unlocked
                          ? 'border-white/10 bg-[#0A0E1C]/75 opacity-80 hover:border-amber-400/50'
                          : isRecommendedNext
                            ? 'border-[#8B5CF6]/70 bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25'
                            : done
                              ? 'border-[#B6F36A]/35 bg-[#B6F36A]/5 hover:border-[#B6F36A]/65'
                              : 'border-white/10 bg-[#0B1022]/85 hover:border-[#8B5CF6]/55'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {!unlocked ? (
                          <Lock
                            className="w-4 h-4 text-amber-300 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                        ) : done ? (
                          <CheckCircle2
                            className="w-4 h-4 text-[#B6F36A] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                        ) : (
                          <span
                            className={`w-5 h-5 rounded-full border text-[10px] font-mono-num font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                              isRecommendedNext
                                ? 'border-[#8B5CF6] bg-[#8B5CF6] text-white'
                                : 'border-[#9CA3AF]/50 text-[#9CA3AF]'
                            }`}
                          >
                            {lesson.order}
                          </span>
                        )}

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs sm:text-sm font-semibold text-[#F3F4F6] leading-snug">
                              {lesson.title}
                            </p>
                            {unlocked && isRecommendedNext && !done && (
                              <span className="font-mono-num text-[10px] px-2 py-0.5 rounded-full bg-[#B6F36A]/15 border border-[#B6F36A]/45 text-[#B6F36A]">
                                {t({
                                  en: 'Up Next',
                                  ar: 'الدرس التالي',
                                  fr: 'À suivre',
                                  es: 'Siguiente',
                                  de: 'Als Nächstes',
                                  tr: 'Sıradaki',
                                })}
                              </span>
                            )}
                            {unlocked && savedSessionIdx > 0 && !done && (
                              <span className="font-mono-num text-[10px] px-2 py-0.5 rounded-full bg-[#38BDF8]/15 border border-[#38BDF8]/40 text-[#7DD3FC]">
                                {t({
                                  en: `Session ${savedSessionIdx + 1}`,
                                  ar: `الجلسة ${savedSessionIdx + 1}`,
                                  fr: `Session ${savedSessionIdx + 1}`,
                                  es: `Sesión ${savedSessionIdx + 1}`,
                                  de: `Einheit ${savedSessionIdx + 1}`,
                                  tr: `Oturum ${savedSessionIdx + 1}`,
                                })}
                              </span>
                            )}
                          </div>
                          <p className="font-mono-num text-[11px] text-[#9CA3AF] mt-0.5 tabular-nums">
                            {lesson.sessionCount} {ui.common.sessions} · +{lesson.xpReward}{' '}
                            {ui.common.xp} · +0.025 {ui.common.sqt}
                            {score !== undefined ? ` · ${ui.classroom.scoreLabel} ${score}%` : ''}
                          </p>
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C4B5FD] shrink-0">
                        <span className="hidden sm:inline">
                          {!unlocked
                            ? t({
                                en: 'Locked',
                                ar: 'مقفل',
                                fr: 'Verrouillé',
                                es: 'Bloqueado',
                                de: 'Gesperrt',
                                tr: 'Kilitli',
                              })
                            : done
                              ? t({
                                  en: 'Review',
                                  ar: 'مراجعة',
                                  fr: 'Revoir',
                                  es: 'Repasar',
                                  de: 'Wiederholen',
                                  tr: 'Tekrarla',
                                })
                              : t({
                                  en: 'Open',
                                  ar: 'فتح',
                                  fr: 'Ouvrir',
                                  es: 'Abrir',
                                  de: 'Öffnen',
                                  tr: 'Aç',
                                })}
                        </span>
                        <ChevronRight
                          className="w-4 h-4 text-[#B6F36A] rtl:rotate-180"
                          aria-hidden="true"
                        />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Practical Weekly Projects & Capstone */}
      {projectModules.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#F3F4F6]">
              {t({
                en: 'Practical Weekly Projects & Capstone',
                ar: 'المشاريع التطبيقية الأسبوعية ومشروع التخرج',
                fr: 'Projets hebdomadaires et projet final',
                es: 'Proyectos semanales y proyecto final',
                de: 'Wöchentliche Praxisprojekte & Abschlussprojekt',
                tr: 'Haftalık Projeler ve Bitirme Projesi',
              })}
            </h2>
            <span className="font-mono-num text-xs text-[#9CA3AF] tabular-nums">
              {projectModules.length}{' '}
              {t({
                en: 'projects',
                ar: 'مشاريع',
                fr: 'projets',
                es: 'proyectos',
                de: 'Projekte',
                tr: 'proje',
              })}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projectModules.map((mod) => {
              const proj = mod.project!;
              const projSub = progress.projectSubmissions[proj.id];
              const isExpanded = expandedProjectModId === mod.id;

              return (
                <div
                  key={proj.id}
                  className={`sq-kit-card rounded-2xl p-5 space-y-4 ${
                    isExpanded ? 'md:col-span-2 border-[#38BDF8]/55' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-[11px] font-semibold text-[#38BDF8]">
                          {proj.isCapstone
                            ? t({
                                en: 'Week 6 Capstone',
                                ar: 'مشروع التخرج (الأسبوع 6)',
                                fr: 'Projet final (Semaine 6)',
                                es: 'Proyecto final (Semana 6)',
                                de: 'Woche-6-Abschlussprojekt',
                                tr: '6. Hafta Bitirme Projesi',
                              })
                            : t({
                                en: `Week ${mod.weekNumber} Project`,
                                ar: `مشروع الأسبوع ${mod.weekNumber}`,
                                fr: `Projet semaine ${mod.weekNumber}`,
                                es: `Proyecto semana ${mod.weekNumber}`,
                                de: `Woche-${mod.weekNumber}-Projekt`,
                                tr: `${mod.weekNumber}. Hafta Projesi`,
                              })}
                        </span>
                        {projSub?.passed && (
                          <span className="font-mono-num text-[10px] px-2 py-0.5 rounded-full bg-[#B6F36A]/15 border border-[#B6F36A]/45 text-[#B6F36A]">
                            ✓ {projSub.scorePercent}%
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-base font-bold text-[#F3F4F6]">
                        {proj.title}
                      </h3>
                      <p className="text-xs text-[#D1D5DB] leading-relaxed">{proj.description}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleToggleProjectDrawer(mod)}
                      className="sq-glass-btn min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold text-[#DDD6FE] hover:text-[#B6F36A] inline-flex items-center gap-1.5 shrink-0"
                    >
                      <span>
                        {isExpanded
                          ? t({
                              en: 'Collapse',
                              ar: 'إخفاء',
                              fr: 'Réduire',
                              es: 'Ocultar',
                              de: 'Einklappen',
                              tr: 'Daralt',
                            })
                          : t({
                              en: 'Open Project Lab',
                              ar: 'فتح مختبر المشروع',
                              fr: 'Ouvrir le labo',
                              es: 'Abrir laboratorio',
                              de: 'Projektlabor öffnen',
                              tr: 'Proje Laboratuvarını Aç',
                            })}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="pt-4 border-t border-white/10 space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="rounded-xl border border-white/10 bg-[#080D1F] p-3.5 space-y-2">
                          <p className="text-xs font-bold text-[#38BDF8]">
                            {t({
                              en: 'Required Deliverables',
                              ar: 'المخرجات المطلوبة',
                              fr: 'Livrables attendus',
                              es: 'Entregables requeridos',
                              de: 'Erforderliche Ergebnisse',
                              tr: 'Gerekli Çıktılar',
                            })}
                          </p>
                          <ul className="space-y-1.5 text-xs text-[#E5E7EB]">
                            {proj.deliverables.map((d, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <FileText className="w-3.5 h-3.5 text-[#38BDF8] shrink-0 mt-0.5" />
                                <span>{d}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-[#080D1F] p-3.5 space-y-2">
                          <p className="text-xs font-bold text-[#B6F36A]">
                            {t({
                              en: 'Evaluation Rubric',
                              ar: 'معايير التقييم',
                              fr: 'Critères d’évaluation',
                              es: 'Rúbrica de evaluación',
                              de: 'Bewertungsraster',
                              tr: 'Değerlendirme Ölçütleri',
                            })}
                          </p>
                          <ul className="space-y-1.5 text-xs text-[#E5E7EB]">
                            {proj.rubric.map((r, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#B6F36A] shrink-0 mt-0.5" />
                                <span>{r}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      {Object.keys(proj.starterFiles ?? {}).length > 0 && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs text-[#9CA3AF]">
                            {t({
                              en: 'Load starter template:',
                              ar: 'تحميل قالب البداية:',
                              fr: 'Charger le modèle :',
                              es: 'Cargar plantilla inicial:',
                              de: 'Startvorlage laden:',
                              tr: 'Başlangıç şablonunu yükle:',
                            })}
                          </span>
                          {Object.entries(proj.starterFiles).map(([filename, content]) => (
                            <button
                              key={filename}
                              type="button"
                              onClick={() =>
                                setProjectCodeDrafts((prev) => ({
                                  ...prev,
                                  [proj.id]: prev[proj.id]
                                    ? `${prev[proj.id]}\n\n# === ${filename} ===\n${content}`
                                    : `# === ${filename} ===\n${content}`,
                                }))
                              }
                              className="px-3 py-1 rounded-lg border border-white/12 bg-[#0D1326] hover:border-[#38BDF8]/45 font-mono-num text-xs text-[#C4B5FD]"
                            >
                              + {filename}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-xs font-semibold text-[#F3F4F6]">
                            {t({
                              en: 'Your Python Project Solution',
                              ar: 'كود المشروع العملي',
                              fr: 'Votre solution Python',
                              es: 'Tu solución de proyecto Python',
                              de: 'Deine Python-Projektlösung',
                              tr: 'Python Proje Çözümün',
                            })}
                          </label>
                          <button
                            type="button"
                            onClick={() => setShowProjectStdin((prev) => !prev)}
                            className="px-2.5 py-1 rounded-lg border border-white/12 bg-[#0D1326] text-[11px] text-[#38BDF8]"
                          >
                            {t({
                              en: 'input() Lines',
                              ar: 'مدخلات input()',
                              fr: 'Lignes input()',
                              es: 'Líneas input()',
                              de: 'input()-Zeilen',
                              tr: 'input() Satırları',
                            })}
                          </button>
                        </div>

                        {showProjectStdin && (
                          <textarea
                            dir="ltr"
                            rows={2}
                            value={projectStdinText}
                            onChange={(e) => setProjectStdinText(e.target.value)}
                            placeholder={t({
                              en: 'Optional input() values (one per line)...',
                              ar: 'قيم input() الاختيارية (سطر لكل قيمة)...',
                              fr: 'Valeurs input() optionnelles (une par ligne)...',
                              es: 'Valores opcionales de input() (uno por línea)...',
                              de: 'Optionale input()-Werte (eine pro Zeile)...',
                              tr: 'İsteğe bağlı input() değerleri (her satıra bir tane)...',
                            })}
                            className="sq-input w-full rounded-xl p-2.5 font-mono-num text-xs"
                          />
                        )}

                        <textarea
                          dir="ltr"
                          spellCheck={false}
                          rows={10}
                          value={projectCodeDrafts[proj.id] ?? ''}
                          onChange={(e) =>
                            setProjectCodeDrafts((prev) => ({
                              ...prev,
                              [proj.id]: e.target.value,
                            }))
                          }
                          placeholder={t({
                            en: '# Write or paste your complete Python project and test_*() functions...',
                            ar: '# اكتب أو الصق كود المشروع الكامل ودوال الاختبار test_*()...',
                            fr: '# Écrivez ou collez votre projet Python et vos fonctions test_*()...',
                            es: '# Escribe o pega tu proyecto Python completo y funciones test_*()...',
                            de: '# Schreibe oder füge dein komplettes Python-Projekt und test_*() ein...',
                            tr: '# Tam Python projenizi ve test_*() fonksiyonlarınızı yazın veya yapıştırın...',
                          })}
                          className="sq-input w-full rounded-xl p-3.5 font-mono-num text-xs sm:text-sm leading-6 min-h-[200px]"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-[#F3F4F6]">
                          {t({
                            en: 'Implementation Notes & Edge Cases Tested',
                            ar: 'ملاحظات التنفيذ والحالات التي اختبرتها',
                            fr: 'Notes d’implémentation et cas limites testés',
                            es: 'Notas de implementación y casos límite probados',
                            de: 'Hinweise zur Umsetzung & getestete Randfälle',
                            tr: 'Uygulama Notları ve Test Edilen Uç Durumlar',
                          })}
                        </label>
                        <textarea
                          rows={2}
                          value={projectReflections[proj.id] ?? ''}
                          onChange={(e) =>
                            setProjectReflections((prev) => ({
                              ...prev,
                              [proj.id]: e.target.value,
                            }))
                          }
                          placeholder={t({
                            en: 'Briefly explain how your program works and what edge cases you tested...',
                            ar: 'اشرح باختصار آلية عمل برنامجك والحالات الاستثنائية التي عالجتها...',
                            fr: 'Expliquez brièvement le fonctionnement et les cas limites testés...',
                            es: 'Explica brevemente cómo funciona tu programa y qué casos probaste...',
                            de: 'Erkläre kurz die Funktionsweise und getestete Randfälle...',
                            tr: 'Programınızın nasıl çalıştığını ve test ettiğiniz uç durumları özetleyin...',
                          })}
                          className="sq-input w-full rounded-xl p-2.5 text-xs sm:text-sm"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2.5">
                        <button
                          type="button"
                          disabled={isRunningProject || !(projectCodeDrafts[proj.id] ?? '').trim()}
                          onClick={() => void handleRunProjectCode(proj)}
                          className="sq-btn-lime min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 disabled:opacity-60"
                        >
                          {isRunningProject ? (
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                          )}
                          <span>
                            {isRunningProject
                              ? t({
                                  en: 'Running Tests...',
                                  ar: 'جاري تشغيل الاختبارات...',
                                  fr: 'Exécution des tests...',
                                  es: 'Ejecutando pruebas...',
                                  de: 'Tests laufen...',
                                  tr: 'Testler Çalışıyor...',
                                })
                              : t({
                                  en: 'Run Project & test_* Tests',
                                  ar: 'تشغيل المشروع والاختبارات',
                                  fr: 'Exécuter et tester',
                                  es: 'Ejecutar proyecto y pruebas',
                                  de: 'Projekt & Tests ausführen',
                                  tr: 'Projeyi ve Testleri Çalıştır',
                                })}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={isEvaluatingProject}
                          onClick={() => void handleSubmitProject(proj, mod)}
                          className="sq-btn-primary min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2 disabled:opacity-60"
                        >
                          {isEvaluatingProject ? (
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Award className="w-4 h-4" aria-hidden="true" />
                          )}
                          <span>
                            {isEvaluatingProject
                              ? t({
                                  en: 'Evaluating...',
                                  ar: 'جاري التقييم...',
                                  fr: 'Évaluation...',
                                  es: 'Evaluando...',
                                  de: 'Wird bewertet...',
                                  tr: 'Değerlendiriliyor...',
                                })
                              : t({
                                  en: `Submit Project (+${proj.xpReward} XP)`,
                                  ar: `تسليم المشروع (+${proj.xpReward} XP)`,
                                  fr: `Soumettre le projet (+${proj.xpReward} XP)`,
                                  es: `Enviar proyecto (+${proj.xpReward} XP)`,
                                  de: `Projekt einreichen (+${proj.xpReward} XP)`,
                                  tr: `Projeyi Gönder (+${proj.xpReward} XP)`,
                                })}
                          </span>
                        </button>
                      </div>

                      {projectExecResult && (
                        <div
                          className="rounded-xl border border-[#38BDF8]/35 bg-[#050814] p-4 space-y-2.5"
                          dir="ltr"
                        >
                          <div className="flex items-center justify-between text-xs font-mono-num">
                            <span className="font-bold text-[#38BDF8]">
                              {t({
                                en: 'Project Python Console',
                                ar: 'شاشة تنفيذ المشروع',
                                fr: 'Console Python du projet',
                                es: 'Consola Python del proyecto',
                                de: 'Projekt-Python-Konsole',
                                tr: 'Proje Python Konsolu',
                              })}
                            </span>
                            <span className="text-[#9CA3AF]">{projectExecResult.durationMs}ms</span>
                          </div>
                          {projectExecResult.stdout && (
                            <pre className="font-mono-num text-xs text-[#E5E7EB] whitespace-pre-wrap bg-[#080D1F] border border-white/10 rounded-xl p-3">
                              {projectExecResult.stdout}
                            </pre>
                          )}
                          {(projectExecResult.stderr || projectExecResult.error) && (
                            <pre className="font-mono-num text-xs text-rose-300 whitespace-pre-wrap bg-rose-500/10 border border-rose-500/30 rounded-xl p-3">
                              {projectExecResult.stderr || projectExecResult.error}
                            </pre>
                          )}
                          {projectExecResult.testResults.length > 0 && (
                            <div className="space-y-1.5">
                              {projectExecResult.testResults.map((tr, i) => (
                                <div
                                  key={i}
                                  className={`rounded-xl border px-3 py-2 text-xs flex items-start gap-2 ${
                                    tr.passed
                                      ? 'border-[#B6F36A]/40 bg-[#B6F36A]/10 text-[#DCFCE7]'
                                      : 'border-rose-400/40 bg-rose-500/10 text-rose-200'
                                  }`}
                                >
                                  {tr.passed ? (
                                    <CheckCircle2 className="w-4 h-4 text-[#B6F36A] shrink-0 mt-0.5" />
                                  ) : (
                                    <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                                  )}
                                  <div>
                                    <p className="font-semibold">{tr.name}</p>
                                    {tr.message && <p className="text-[11px] opacity-90">{tr.message}</p>}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {projSub && (
                        <div className="rounded-xl border border-[#38BDF8]/35 bg-[#080D1F] p-3.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#38BDF8]">
                              {t({
                                en: 'Recorded Project Evaluation',
                                ar: 'نتيجة تقييم المشروع',
                                fr: 'Évaluation enregistrée',
                                es: 'Evaluación del proyecto registrada',
                                de: 'Gespeicherte Projektbewertung',
                                tr: 'Kayıtlı Proje Değerlendirmesi',
                              })}
                            </span>
                            <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded bg-[#B6F36A]/15 text-[#B6F36A]">
                              {projSub.scorePercent}%
                            </span>
                          </div>
                          <p className="text-xs text-[#E5E7EB] whitespace-pre-wrap leading-relaxed">
                            {projSub.aiFeedback}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Final Course Assessment Card */}
      {localizedCourse.finalAssessmentQuiz && (
        <section className="sq-kit-card rounded-2xl p-5 space-y-4 border border-[#FBBF24]/30">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Trophy className="w-6 h-6 text-[#FBBF24] shrink-0" aria-hidden="true" />
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-[#F3F4F6]">
                  {localizedCourse.finalAssessmentQuiz.title}
                </h2>
                <p className="text-xs text-[#9CA3AF]">
                  {t({
                    en: `${localizedCourse.finalAssessmentQuiz.questions.length} comprehensive questions · Passing score ${localizedCourse.finalAssessmentQuiz.passingScore}% · +150 XP`,
                    ar: `${localizedCourse.finalAssessmentQuiz.questions.length} أسئلة شاملة · درجة النجاح ${localizedCourse.finalAssessmentQuiz.passingScore}% · +150 XP`,
                    fr: `${localizedCourse.finalAssessmentQuiz.questions.length} questions complètes · Seuil ${localizedCourse.finalAssessmentQuiz.passingScore} % · +150 XP`,
                    es: `${localizedCourse.finalAssessmentQuiz.questions.length} preguntas integrales · Aprobado ${localizedCourse.finalAssessmentQuiz.passingScore}% · +150 XP`,
                    de: `${localizedCourse.finalAssessmentQuiz.questions.length} umfassende Fragen · Bestehensgrenze ${localizedCourse.finalAssessmentQuiz.passingScore} % · +150 XP`,
                    tr: `${localizedCourse.finalAssessmentQuiz.questions.length} kapsamlı soru · Geçme puanı %${localizedCourse.finalAssessmentQuiz.passingScore} · +150 XP`,
                  })}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {finalQuizPassed && (
                <span className="font-mono-num text-xs px-2.5 py-1 rounded-full border border-[#B6F36A]/45 bg-[#B6F36A]/15 text-[#B6F36A]">
                  {t({
                    en: 'Passed',
                    ar: 'ناجح',
                    fr: 'Réussi',
                    es: 'Aprobado',
                    de: 'Bestanden',
                    tr: 'Geçti',
                  })}
                </span>
              )}
              <button
                type="button"
                onClick={() => setFinalExamOpen((v) => !v)}
                className="sq-btn-primary min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2"
              >
                <GraduationCap className="w-4 h-4" aria-hidden="true" />
                <span>
                  {finalExamOpen
                    ? t({
                        en: 'Hide Assessment',
                        ar: 'إخفاء الاختبار',
                        fr: 'Masquer l’examen',
                        es: 'Ocultar examen',
                        de: 'Prüfung ausblenden',
                        tr: 'Sınavı Gizle',
                      })
                    : t({
                        en: 'Open Final Assessment',
                        ar: 'فتح الاختبار النهائي',
                        fr: 'Ouvrir l’examen final',
                        es: 'Abrir evaluación final',
                        de: 'Abschlussprüfung öffnen',
                        tr: 'Final Değerlendirmesini Aç',
                      })}
                </span>
              </button>
            </div>
          </div>

          {finalExamOpen && (
            <div className="pt-4 border-t border-white/10 space-y-4">
              {localizedCourse.finalAssessmentQuiz.questions.map((q, qIdx) => {
                const quizId = localizedCourse.finalAssessmentQuiz!.id;
                const selected = quizAnswersByQuizId[quizId]?.[qIdx];
                const submitted = submittedQuizResult[quizId];
                const isCorrectAnswer = submitted && submitted.answers[qIdx] === q.correctIndex;
                return (
                  <div
                    key={q.id}
                    className="rounded-xl border border-white/10 bg-[#080D1F] p-4 space-y-2.5"
                  >
                    <p className="text-sm font-medium text-[#F3F4F6]">
                      {qIdx + 1}. {q.prompt}
                    </p>
                    <div className="space-y-1.5">
                      {q.options.map((opt, optIdx) => {
                        const isSelected = selected === optIdx;
                        const optClass = submitted
                          ? optIdx === q.correctIndex
                            ? 'border-[#B6F36A] bg-[#B6F36A]/15 text-[#F3F4F6]'
                            : isSelected
                              ? 'border-rose-400/70 bg-rose-500/15 text-rose-100'
                              : 'border-white/10 bg-[#121933]/70 text-[#9CA3AF]'
                          : isSelected
                            ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#F3F4F6]'
                            : 'border-white/10 bg-[#121933]/70 hover:border-[#8B5CF6]/50 text-[#D1D5DB]';
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() =>
                              setQuizAnswersByQuizId((prev) => ({
                                ...prev,
                                [quizId]: { ...(prev[quizId] ?? {}), [qIdx]: optIdx },
                              }))
                            }
                            className={`w-full text-start rounded-lg border px-3 py-2 text-xs flex items-center gap-2.5 transition-colors ${optClass}`}
                          >
                            <span className="font-mono-num font-bold px-1.5 py-0.5 rounded bg-[#080C1B] border border-white/10">
                              {String.fromCharCode(65 + optIdx)}
                            </span>
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                    {submitted && (
                      <p className={`text-xs ${isCorrectAnswer ? 'text-[#B6F36A]' : 'text-amber-300'}`}>
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleSubmitFinalQuiz(localizedCourse.finalAssessmentQuiz!)}
                  className="sq-btn-lime min-h-[42px] px-5 py-2 rounded-xl text-xs sm:text-sm font-extrabold"
                >
                  {t({
                    en: 'Submit Final Assessment',
                    ar: 'إرسال الاختبار النهائي',
                    fr: 'Soumettre l’examen final',
                    es: 'Enviar evaluación final',
                    de: 'Abschlussprüfung absenden',
                    tr: 'Final Değerlendirmesini Gönder',
                  })}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Official References & Licensing Strip */}
      {(localizedCourse.resources.length > 0 || officialRefUrl) && (
        <section className="rounded-2xl border border-white/10 bg-[#080D1F]/70 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#9CA3AF]">
          <div className="space-y-0.5">
            <p className="font-semibold text-[#DDD6FE]">
              {t({
                en: 'Curriculum References & Licenses',
                ar: 'المراجع العلمية والتراخيص',
                fr: 'Références et licences',
                es: 'Referencias y licencias',
                de: 'Referenzen & Lizenzen',
                tr: 'Müfredat Kaynakları ve Lisanslar',
              })}
            </p>
            {localizedCourse.attributionNotice && <p>{localizedCourse.attributionNotice}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {localizedCourse.resources.slice(0, 3).map((res) => {
              const safeUrl = getSafeHttpUrl(res.url);
              if (!safeUrl) return null;
              return (
                <a
                  key={res.id}
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl border border-[#38BDF8]/35 bg-[#38BDF8]/10 hover:bg-[#38BDF8]/20 text-[#7DD3FC] inline-flex items-center gap-1.5"
                >
                  <span>{res.title}</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
