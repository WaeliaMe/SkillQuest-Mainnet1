import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Compass,
  Lock,
  Play,
} from '@/src/components/ui/lucideIcons';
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
import { EmptyState } from '../components/ui/EmptyState';
import { SectionBackdrop } from '../components/ui/SectionBackdrop';
import { useAuth } from '../context/AuthContext';
import { useSkillQuest } from '../context/SkillQuestContext';
import {
  getLocalizedLearningPath,
  getLocalizedQuest,
  LEARNING_PATHS,
  QUESTS,
} from '../data/catalog';
import { getLocalizedCurriculumCourse } from '../data/pythonCourseTranslations';
import { getContinueLessonForSubSkill, getSubSkillById } from '../data/taxonomy';
import { getUiCopy } from '../lib/i18n';
import { translateTriOrMulti } from '../lib/languages';
import { usePiUser } from '../pi/PiAuth';
import {
  emptyStudentProgressBundle,
  fetchCoursesCatalog,
  fetchStudentCurriculumProgress,
  getContinueLessonForCourse,
  isCurriculumAdminHandle,
} from '../services/curriculumService';
import type {
  CurriculumCourse,
  StudentCurriculumProgressBundle,
} from '../types/skillquest';

export function MyLearningPage() {
  const {
    profile,
    preferredLanguage,
    navigate,
    openSubSkillLesson,
    openCourse,
    isLessonAccessible,
    showToast,
  } = useSkillQuest();
  const { googleUser, user: authUser } = useAuth();
  const { user: piUser } = usePiUser();

  const ui = useMemo(() => getUiCopy(preferredLanguage), [preferredLanguage]);
  const t = <T,>(map: { en: T; ar?: T; fr?: T; es?: T; de?: T; tr?: T }): T =>
    translateTriOrMulti(preferredLanguage, map);

  const [structuredCourses, setStructuredCourses] = useState<CurriculumCourse[]>([]);
  const [courseProgress, setCourseProgress] = useState<StudentCurriculumProgressBundle>(
    emptyStudentProgressBundle
  );

  const isAdmin = isCurriculumAdminHandle(piUser?.username);
  const studentKey = useMemo(() => {
    if (piUser?.uid) return `pi_${piUser.uid}`;
    if (googleUser?.uid) return `fb_${googleUser.uid}`;
    if (authUser?.id) return `sb_${authUser.id}`;
    return 'guest';
  }, [authUser?.id, googleUser?.uid, piUser?.uid]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetchCoursesCatalog(isAdmin),
      fetchStudentCurriculumProgress(studentKey),
    ]).then(([catalog, prog]) => {
      if (!active) return;
      setStructuredCourses(catalog.courses);
      setCourseProgress(prog);
    });
    return () => {
      active = false;
    };
  }, [isAdmin, studentKey]);

  const localizedStructuredCourses = useMemo(
    () => structuredCourses.map((c) => getLocalizedCurriculumCourse(c, preferredLanguage)),
    [preferredLanguage, structuredCourses]
  );

  const enrolledStructuredCourses = useMemo(
    () =>
      localizedStructuredCourses.filter(
        (c) =>
          Boolean(courseProgress.enrollments[c.id]) ||
          Object.values(courseProgress.lessonProgress).some((lp) => lp.courseId === c.id)
      ),
    [courseProgress.enrollments, courseProgress.lessonProgress, localizedStructuredCourses]
  );

  const enrolledPaths = useMemo(
    () =>
      LEARNING_PATHS.filter((p) => profile.enrolledPathIds.includes(p.id)).map((p) =>
        getLocalizedLearningPath(p, preferredLanguage)
      ),
    [preferredLanguage, profile.enrolledPathIds]
  );

  const startedSubSkills = useMemo(() => {
    const ids = new Set<string>(Object.keys(profile.lastLessonBySubSkill ?? {}));
    if (profile.activeSubSkillId) {
      ids.add(profile.activeSubSkillId);
    }
    return Array.from(ids)
      .map((id) => getSubSkillById(id, preferredLanguage))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }, [preferredLanguage, profile.activeSubSkillId, profile.lastLessonBySubSkill]);

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 lg:px-8 py-6 md:py-8 space-y-8">
      <section className="relative rounded-3xl overflow-hidden border border-[#38BDF8]/25 bg-[#080D1F] p-5 sm:p-7 shadow-[0_20px_50px_-24px_rgba(56,189,248,0.28)]">
        <SectionBackdrop section="lesson" variant="banner" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <GamificationIconContainer size="md" tone="cyan">
              <AssetIcon name="learn-books" size="md" glow="cyan" />
            </GamificationIconContainer>
            <div>
              <p className="text-xs font-semibold text-[#B6F36A] mb-1">
                {t({
                  en: 'Personal Curriculum',
                  ar: 'منهجك الشخصي',
                  fr: 'Programme personnel',
                  es: 'Currículo personal',
                  de: 'Persönlicher Lehrplan',
                  tr: 'Kişisel Müfredat',
                })}
              </p>
              <h1 className="font-display text-2xl md:text-3xl font-extrabold tracking-tight text-[#F3F4F6] text-balance">
                {ui.nav.myLearning}
              </h1>
              <p className="text-sm text-[#D1D5DB] mt-1 max-w-2xl">
                {t({
                  en: 'Continue from your last completed lesson, follow your enrolled roadmaps step by step, and unlock verified portfolio proof.',
                  ar: 'واصل من آخر درس أنهيته، وتابع مساراتك المسجلة خطوة بخطوة لبناء أعمال موثقة.',
                  fr: 'Reprenez à votre dernière leçon et suivez vos parcours étape par étape.',
                  es: 'Continúa desde tu última lección y avanza paso a paso en tus rutas inscritas.',
                  de: 'Mache bei deiner letzten Lektion weiter und verfolge deine Lernpfade Schritt für Schritt.',
                  tr: 'Son kaldığın dersten devam et ve kayıtlı öğrenme yollarını adım adım tamamla.',
                })}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('explore')}
            className="sq-glass-btn min-h-[44px] px-4 py-2 rounded-full text-sm font-medium text-[#F3F4F6] inline-flex items-center gap-2 self-start md:self-auto whitespace-nowrap shrink-0"
          >
            <Compass className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
            <span>{ui.nav.exploreSkills}</span>
          </button>
        </div>
      </section>

      {(startedSubSkills.length > 0 || enrolledStructuredCourses.length > 0) && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#F3F4F6]">
              {ui.common.continueLearning}
            </h2>
            <span className="font-mono-num text-xs text-[#B6F36A]">
              {startedSubSkills.length + enrolledStructuredCourses.length}{' '}
              {t({
                en: 'active tracks',
                ar: 'مسارات نشطة',
                fr: 'parcours actifs',
                es: 'rutas activas',
                de: 'aktive Pfade',
                tr: 'aktif yol',
              })}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {enrolledStructuredCourses.map((course) => {
              const info = getContinueLessonForCourse(course, courseProgress);
              const assetName = getCategoryAssetName(course.categoryId);

              return (
                <div
                  key={course.id}
                  className="sq-card-cyan rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <GamificationIconContainer size="md" tone="lime">
                        <AssetIcon name={assetName} size="md" glow="lime" />
                      </GamificationIconContainer>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <KitCategoryBadge categoryId={course.categoryId} />
                          <KitDifficultyBadge difficulty={course.level} />
                        </div>
                        <h3 className="font-display text-base font-bold text-[#F3F4F6]">
                          {course.title}
                        </h3>
                        <p className="text-xs text-[#9CA3AF]">
                          {info.lastCompletedLesson
                            ? `${t({
                                en: 'Last completed:',
                                ar: 'آخر درس مكتمل:',
                                fr: 'Dernière terminée :',
                                es: 'Última completada:',
                                de: 'Zuletzt abgeschlossen:',
                                tr: 'Son tamamlanan:',
                              })} ${info.lastCompletedLesson.title}`
                            : t({
                                en: 'Ready to begin Module 1',
                                ar: 'جاهز للبدء بالوحدة الأولى',
                                fr: 'Prêt pour le module 1',
                                es: 'Listo para el módulo 1',
                                de: 'Bereit für Modul 1',
                                tr: 'Modül 1 için hazır',
                              })}
                        </p>
                      </div>
                    </div>

                    <KitCircularProgress percent={info.progressPercent} size={44} strokeWidth={4} />
                  </div>

                  <XpProgressTrack
                    variant="compact"
                    percent={info.progressPercent}
                    currentValueLabel={`${info.completedCount}/${info.totalCount} ${ui.common.lessons}`}
                    targetValueLabel={
                      info.nextLesson
                        ? `${t({
                            en: 'Next',
                            ar: 'التالي',
                            fr: 'Suiv.',
                            es: 'Sig.',
                            de: 'Weiter',
                            tr: 'Sonraki',
                          })}: ${info.nextLesson.orderIndex}`
                        : t({
                            en: 'Done',
                            ar: 'مكتمل',
                            fr: 'Terminé',
                            es: 'Listo',
                            de: 'Fertig',
                            tr: 'Tamam',
                          })
                    }
                  />

                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
                    <span className="text-xs text-[#D1D5DB] truncate">
                      {t({
                        en: 'Up next:',
                        ar: 'التالي:',
                        fr: 'À suivre :',
                        es: 'Siguiente:',
                        de: 'Als Nächstes:',
                        tr: 'Sıradaki:',
                      })}{' '}
                      <span className="text-[#F3F4F6] font-medium">
                        {info.nextLesson
                          ? info.nextLesson.title
                          : t({
                              en: 'Course Complete',
                              ar: 'اكتملت الدورة',
                              fr: 'Cours terminé',
                              es: 'Curso completado',
                              de: 'Kurs abgeschlossen',
                              tr: 'Kurs Tamamlandı',
                            })}
                      </span>
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openCourse(course.id)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium text-[#DDD6FE] hover:text-[#B6F36A] transition-colors"
                      >
                        {t({
                          en: 'Syllabus',
                          ar: 'الدروس',
                          fr: 'Programme',
                          es: 'Temario',
                          de: 'Lehrplan',
                          tr: 'Müfredat',
                        })}
                      </button>
                      <button
                        type="button"
                        onClick={() => openCourse(course.id, info.nextLesson?.id, true)}
                        className="sq-btn-primary min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                      >
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{ui.common.continueLearning}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {startedSubSkills.map((sub) => {
              const info = getContinueLessonForSubSkill(
                sub.id,
                profile.completedLessonIds ?? [],
                profile.lastLessonBySubSkill ?? {},
                preferredLanguage
              );
              const assetName = getCategoryAssetName(sub.categoryId);

              return (
                <div
                  key={sub.id}
                  className="sq-card-cyan rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <GamificationIconContainer size="md" tone="lime">
                        <AssetIcon name={assetName} size="md" glow="lime" />
                      </GamificationIconContainer>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <KitCategoryBadge categoryId={sub.categoryId} />
                          <KitDifficultyBadge difficulty={sub.difficulty} />
                        </div>
                        <h3 className="font-display text-base font-bold text-[#F3F4F6]">
                          {sub.name}
                        </h3>
                        <p className="text-xs text-[#9CA3AF]">
                          {info.lastCompletedLesson
                            ? `${t({
                                en: 'Last completed:',
                                ar: 'آخر درس مكتمل:',
                                fr: 'Dernière terminée :',
                                es: 'Última completada:',
                                de: 'Zuletzt:',
                                tr: 'Son tamamlanan:',
                              })} ${info.lastCompletedLesson.order} · ${info.lastCompletedLesson.title}`
                            : t({
                                en: 'Ready to begin Module 1',
                                ar: 'جاهز للبدء بالوحدة الأولى',
                                fr: 'Prêt pour le module 1',
                                es: 'Listo para el módulo 1',
                                de: 'Bereit für Modul 1',
                                tr: 'Modül 1 için hazır',
                              })}
                        </p>
                      </div>
                    </div>

                    <KitCircularProgress percent={info.progressPercent} size={44} strokeWidth={4} />
                  </div>

                  <XpProgressTrack
                    variant="compact"
                    percent={info.progressPercent}
                    currentValueLabel={`${info.completedCount}/${info.totalCount} ${ui.common.lessons}`}
                    targetValueLabel={`${t({
                      en: 'Next',
                      ar: 'التالي',
                      fr: 'Suiv.',
                      es: 'Sig.',
                      de: 'Weiter',
                      tr: 'Sonraki',
                    })}: ${info.nextLesson.order}`}
                  />

                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
                    <span className="text-xs text-[#D1D5DB] truncate">
                      {t({
                        en: 'Up next:',
                        ar: 'التالي:',
                        fr: 'À suivre :',
                        es: 'Siguiente:',
                        de: 'Als Nächstes:',
                        tr: 'Sıradaki:',
                      })}{' '}
                      <span className="text-[#F3F4F6] font-medium">{info.nextLesson.title}</span>
                    </span>
                    {isLessonAccessible(sub.id, sub.categoryId, info.nextLesson.order) ? (
                      <button
                        type="button"
                        onClick={() => openSubSkillLesson(sub.id, info.nextLesson.id)}
                        className="sq-btn-primary min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                      >
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{ui.common.continueLearning}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          showToast(
                            t({
                              en: 'Upgrade Required',
                              ar: 'الترقية مطلوبة',
                              fr: 'Mise à niveau requise',
                              es: 'Actualización requerida',
                              de: 'Upgrade erforderlich',
                              tr: 'Yükseltme Gerekli',
                            }),
                            t({
                              en: 'Free tier unlocks L1–L2 of your starter track. Unlock plans from 0.0569 π.',
                              ar: 'النسخة المجانية تفتح الدرسين الأولين فقط. افتح الباقات من 0.0569 π.',
                              fr: 'Le forfait gratuit inclut L1–L2. Débloquez dès 0.0569 π.',
                              es: 'El nivel gratis incluye L1–L2. Desbloquea desde 0.0569 π.',
                              de: 'Gratis enthält L1–L2. Ab 0.0569 π freischalten.',
                              tr: 'Ücretsiz sürüm ilk 2 dersi içerir. 0.0569 π ile devam et.',
                            }),
                            'info'
                          );
                          navigate('wallet');
                        }}
                        className="min-h-[38px] px-4 py-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                      >
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {t({
                            en: 'Upgrade (0.0569 π+)',
                            ar: 'ترقية (0.0569 π+)',
                            fr: 'Améliorer (0.0569 π+)',
                            es: 'Mejorar (0.0569 π+)',
                            de: 'Upgrade (0.0569 π+)',
                            tr: 'Yükselt (0.0569 π+)',
                          })}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {enrolledPaths.length === 0 && enrolledStructuredCourses.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={t({
            en: 'Your learning roadmap is empty',
            ar: 'خارطة التعلّم الخاصة بك فارغة حالياً',
            fr: 'Votre feuille de route est vide',
            es: 'Tu ruta de aprendizaje está vacía',
            de: 'Dein Lernplan ist noch leer',
            tr: 'Öğrenme yolun henüz boş',
          })}
          description={t({
            en: 'Take the Skill Assessment for a tailored recommendation, or enroll directly in any curriculum.',
            ar: 'أجرِ تقييم المهارات للحصول على توصية مخصصة، أو التحق مباشرة بأي منهج تعليمي.',
            fr: 'Passez l’évaluation ou inscrivez-vous directement dans un programme.',
            es: 'Realiza la evaluación o inscríbete directamente en cualquier currículo.',
            de: 'Mache den Einstufungstest oder wähle direkt einen Lehrplan.',
            tr: 'Önerilen yol için değerlendirmeye katıl veya bir müfredata kaydol.',
          })}
          actionLabel={ui.nav.assessment}
          onAction={() => navigate('assessment')}
          secondaryLabel={ui.nav.exploreSkills}
          onSecondaryAction={() => navigate('explore')}
        />
      ) : (
        <div className="space-y-6">
          {enrolledPaths.map((path) => {
            const assetName = getCategoryAssetName(path.categoryId);
            const pathQuests = path.questIds
              .map((qid) => QUESTS.find((q) => q.id === qid))
              .filter((q): q is NonNullable<typeof q> => Boolean(q))
              .map((q) => getLocalizedQuest(q, preferredLanguage));
            const completedCount = pathQuests.filter((q) =>
              profile.completedQuestIds.includes(q.id)
            ).length;
            const pct = Math.round((completedCount / Math.max(1, pathQuests.length)) * 100);

            return (
              <section key={path.id} className="sq-card rounded-2xl p-6 space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/10">
                  <div className="flex items-start gap-4">
                    <GamificationIconContainer size="lg" tone={pct >= 100 ? 'lime' : 'purple'}>
                      <AssetIcon name={assetName} size="lg" glow={pct >= 100 ? 'lime' : 'purple'} />
                    </GamificationIconContainer>
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <KitCategoryBadge categoryId={path.categoryId} />
                        <KitDifficultyBadge difficulty={path.difficulty} />
                        <KitStatChip
                          icon="target"
                          label={`${pathQuests.length} ${ui.common.questsLabel}`}
                        />
                      </div>
                      <h2 className="font-display text-xl font-bold text-[#F3F4F6]">
                        {path.title}
                      </h2>
                      <p className="text-sm text-[#D1D5DB] mt-1">{path.description}</p>
                    </div>
                  </div>

                  <div className="md:w-72 shrink-0 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <XpProgressTrack
                        variant="compact"
                        percent={pct}
                        currentValueLabel={t({
                          en: 'Path Completion',
                          ar: 'نسبة الإنجاز',
                          fr: 'Progression',
                          es: 'Progreso',
                          de: 'Fortschritt',
                          tr: 'Tamamlama',
                        })}
                        targetValueLabel={`${completedCount}/${pathQuests.length} ${ui.common.questsLabel}`}
                      />
                    </div>
                    <KitCircularProgress percent={pct} size={46} strokeWidth={4.5} />
                  </div>
                </div>

                <div className="space-y-3">
                  {pathQuests.map((quest, idx) => {
                    const isDone = profile.completedQuestIds.includes(quest.id);
                    const checkedCount = (profile.questChecklist[quest.id] ?? []).length;
                    const inProgress = !isDone && checkedCount > 0;
                    const statusText = isDone
                      ? ui.common.completed
                      : inProgress
                        ? `${ui.common.inProgress} (${checkedCount}/${quest.requirements.length})`
                        : t({
                            en: 'Not Started',
                            ar: 'لم يبدأ',
                            fr: 'Non commencé',
                            es: 'Sin empezar',
                            de: 'Nicht begonnen',
                            tr: 'Başlanmadı',
                          });

                    return (
                      <button
                        key={quest.id}
                        type="button"
                        onClick={() => navigate('quest-detail', { questId: quest.id })}
                        className="w-full text-start rounded-xl border border-white/10 bg-[#0D1322]/75 hover:border-[#8B5CF6]/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors group"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          {isDone ? (
                            <CheckCircle2
                              className="w-5 h-5 text-[#B6F36A] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                          ) : (
                            <Circle
                              className={`w-5 h-5 shrink-0 mt-0.5 ${
                                inProgress ? 'text-[#8B5CF6]' : 'text-[#9CA3AF]'
                              }`}
                              aria-hidden="true"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs text-[#9CA3AF] tabular-nums">
                              {t({
                                en: `Step 0${idx + 1}`,
                                ar: `الخطوة 0${idx + 1}`,
                                fr: `Étape 0${idx + 1}`,
                                es: `Paso 0${idx + 1}`,
                                de: `Schritt 0${idx + 1}`,
                                tr: `Adım 0${idx + 1}`,
                              })}{' '}
                              · {quest.requirements.length} {ui.classroom.stepsLabel} ·{' '}
                              <span className="text-[#B6F36A] font-mono-num">
                                +{quest.xpReward} {ui.common.xp}
                              </span>
                            </p>
                            <h3 className="font-display text-base font-bold text-[#F3F4F6] group-hover:text-[#B6F36A] transition-colors">
                              {quest.title}
                            </h3>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                          <span
                            className={`text-xs font-semibold ${
                              isDone
                                ? 'text-[#B6F36A]'
                                : inProgress
                                  ? 'text-[#A78BFA]'
                                  : 'text-[#9CA3AF]'
                            }`}
                          >
                            {statusText}
                          </span>
                          <ArrowRight
                            className="w-4 h-4 text-[#9CA3AF] group-hover:text-[#F3F4F6] rtl:rotate-180"
                            aria-hidden="true"
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

