import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Crown,
  Lock,
  Play,
  Sparkles,
} from '@/src/components/ui/lucideIcons';
import { LessonTheater } from '../components/ai/LessonTheater';
import { GamificationIconContainer } from '../components/gamification/GamificationIcons';
import { QuestCard } from '../components/gamification/QuestCard';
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
import { useSkillQuest } from '../context/SkillQuestContext';
import { QUESTS, SKILL_CATEGORIES } from '../data/catalog';
import {
  getAllLessonsForSubSkill,
  getContinueLessonForSubSkill,
  getLocalizedCategory,
  getModulesForSubSkill,
  getSubSkillById,
  SUB_SKILLS,
} from '../data/taxonomy';
import { getUiCopy } from '../lib/i18n';
import { translateTriOrMulti } from '../lib/languages';
import { aiTutorService, TutorStatusInfo } from '../services/aiTutorService';
import { unlockAudioEngine } from '../services/voiceAudioEngine';

export function SubSkillDetailPage() {
  const {
    selectedSubSkillId,
    selectedLessonId,
    profile,
    preferredLanguage,
    setLessonTheaterActive,
    navigate,
    openSubSkillLesson,
    openAiStudio,
    isLessonAccessible,
    effectiveSubscriptionTier,
    showToast,
  } = useSkillQuest();

  const ui = useMemo(() => getUiCopy(preferredLanguage), [preferredLanguage]);
  const t = <T,>(map: { en: T; ar?: T; fr?: T; es?: T; de?: T; tr?: T }): T =>
    translateTriOrMulti(preferredLanguage, map);

  const subSkill = useMemo(
    () =>
      getSubSkillById(selectedSubSkillId, preferredLanguage) ??
      getSubSkillById(SUB_SKILLS[0].id, preferredLanguage) ??
      SUB_SKILLS[0],
    [preferredLanguage, selectedSubSkillId]
  );

  const category = useMemo(() => {
    const raw = SKILL_CATEGORIES.find((c) => c.id === subSkill.categoryId) ?? SKILL_CATEGORIES[0];
    return getLocalizedCategory(raw, preferredLanguage);
  }, [preferredLanguage, subSkill.categoryId]);

  const modules = useMemo(
    () => getModulesForSubSkill(subSkill.id, preferredLanguage),
    [preferredLanguage, subSkill.id]
  );
  const allLessons = useMemo(
    () => getAllLessonsForSubSkill(subSkill.id, preferredLanguage),
    [preferredLanguage, subSkill.id]
  );

  const continueInfo = useMemo(
    () =>
      getContinueLessonForSubSkill(
        subSkill.id,
        profile.completedLessonIds ?? [],
        profile.lastLessonBySubSkill ?? {},
        preferredLanguage
      ),
    [preferredLanguage, profile.completedLessonIds, profile.lastLessonBySubSkill, subSkill.id]
  );

  const activeLesson = useMemo(() => {
    if (selectedLessonId) {
      const matched = allLessons.find((l) => l.id === selectedLessonId);
      if (matched) return matched;
    }
    return continueInfo.nextLesson;
  }, [allLessons, continueInfo.nextLesson, selectedLessonId]);

  const activeModule = useMemo(
    () => modules.find((m) => m.id === activeLesson.moduleId) ?? modules[0],
    [activeLesson.moduleId, modules]
  );

  const activeIndex = allLessons.findIndex((l) => l.id === activeLesson.id);
  const nextLesson =
    activeIndex >= 0 && activeIndex < allLessons.length - 1 ? allLessons[activeIndex + 1] : null;

  const completedSet = useMemo(
    () => new Set(profile.completedLessonIds ?? []),
    [profile.completedLessonIds]
  );

  const linkedQuests = useMemo(
    () =>
      subSkill.questIds
        .map((qid) => QUESTS.find((q) => q.id === qid))
        .filter((q): q is NonNullable<typeof q> => Boolean(q)),
    [subSkill.questIds]
  );

  const [theaterOpen, setTheaterOpen] = useState(false);
  const [tutorStatus, setTutorStatus] = useState<TutorStatusInfo | null>(null);

  useEffect(() => {
    setTheaterOpen(false);
    setLessonTheaterActive(false);
  }, [setLessonTheaterActive, subSkill.id]);

  useEffect(() => {
    setLessonTheaterActive(theaterOpen);
    return () => setLessonTheaterActive(false);
  }, [setLessonTheaterActive, theaterOpen]);

  useEffect(() => {
    let cancelled = false;
    void aiTutorService.checkStatus().then((info) => {
      if (!cancelled) setTutorStatus(info);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const nextLessonUnlocked = isLessonAccessible(
    subSkill.id,
    subSkill.categoryId,
    continueInfo.nextLesson.order
  );
  const activeLessonUnlocked = isLessonAccessible(
    subSkill.id,
    subSkill.categoryId,
    activeLesson.order
  );

  const promptUpgrade = () => {
    showToast(
      t({
        en: 'Subscription Required',
        ar: 'الترقية مطلوبة',
        fr: 'Abonnement requis',
        es: 'Suscripción requerida',
        de: 'Abo erforderlich',
        tr: 'Abonelik Gerekli',
      }),
      t({
        en: 'Free tier unlocks the first 2 lessons of your starter track. Subscribe from 0.0569 π to continue.',
        ar: 'النسخة المجانية تفتح أول درسين من مسارك الأساسي فقط. اشترك من 0.0569 π لإكمال الكورس وفتح جميع المسارات.',
        fr: 'Le niveau gratuit débloque les 2 premières leçons du parcours initial. Abonnez-vous dès 0.0569 π.',
        es: 'El plan gratis incluye las 2 primeras lecciones de tu ruta inicial. Suscríbete desde 0.0569 π.',
        de: 'Gratis schaltet die ersten 2 Lektionen frei. Abonniere ab 0.0569 π.',
        tr: 'Ücretsiz sürüm başlangıç yolunun ilk 2 dersini açar. Devam etmek için 0.0569 π ile abone olun.',
      }),
      'info'
    );
    navigate('wallet');
  };

  const handleLaunchTheater = (lessonId: string) => {
    const targetLesson = allLessons.find((l) => l.id === lessonId);
    if (
      targetLesson &&
      !isLessonAccessible(subSkill.id, subSkill.categoryId, targetLesson.order)
    ) {
      promptUpgrade();
      return;
    }
    unlockAudioEngine();
    openSubSkillLesson(subSkill.id, lessonId);
    setTheaterOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (theaterOpen && activeLessonUnlocked) {
    return (
      <LessonTheater
        subSkill={subSkill}
        lesson={activeLesson}
        moduleTitle={activeModule.title}
        totalLessonsCount={allLessons.length}
        nextLesson={nextLesson}
        firstLinkedQuestId={linkedQuests[0]?.id}
        onExitToSyllabus={() => {
          setTheaterOpen(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onSelectLesson={(lessonId) => {
          const targetLesson = allLessons.find((l) => l.id === lessonId);
          if (
            targetLesson &&
            !isLessonAccessible(subSkill.id, subSkill.categoryId, targetLesson.order)
          ) {
            setTheaterOpen(false);
            promptUpgrade();
            return;
          }
          openSubSkillLesson(subSkill.id, lessonId);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    );
  }

  const assetName = getCategoryAssetName(subSkill.categoryId);

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 lg:px-8 py-6 md:py-8 space-y-6">
      {/* Top Breadcrumb Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('explore', { categoryFilter: subSkill.categoryId })}
          className="min-h-[40px] inline-flex items-center gap-2 text-sm text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors"
        >
          <ArrowLeft className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
          <span>
            {ui.common.back}: {category.shortName}
          </span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!activeLessonUnlocked) {
                promptUpgrade();
                return;
              }
              openAiStudio({
                subSkillId: subSkill.id,
                lessonId: activeLesson.id,
                mode: 'teach-me',
              });
            }}
            className="sq-glass-btn min-h-[38px] px-4 py-1.5 rounded-full text-xs font-medium text-[#DDD6FE] hover:text-[#B6F36A] inline-flex items-center gap-1.5"
          >
            {activeLessonUnlocked ? (
              <Sparkles className="w-3.5 h-3.5 text-[#B6F36A]" aria-hidden="true" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            )}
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

      {/* Sub-Skill & Learning Path Header Card */}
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
                <KitCategoryBadge categoryId={subSkill.categoryId} label={category.shortName} />
                <KitDifficultyBadge difficulty={subSkill.difficulty} />
                <KitStatChip
                  icon="project-layers"
                  label={`${modules.length} ${t({
                    en: 'modules',
                    ar: 'وحدات',
                    fr: 'modules',
                    es: 'módulos',
                    de: 'Module',
                    tr: 'modül',
                  })}`}
                />
                <KitStatChip
                  icon="learn-books"
                  label={`${continueInfo.completedCount}/${continueInfo.totalCount} ${ui.common.lessons}`}
                  tone="cyan"
                />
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
                {subSkill.name}
              </h1>
              <p className="text-xs sm:text-sm text-[#C4B5FD] font-medium">
                <span className="text-[#F3F4F6]">{subSkill.learningPathTitle}</span> —{' '}
                {subSkill.learningPathSummary}
              </p>
              <p className="text-xs text-[#9CA3AF] leading-relaxed max-w-2xl">
                {t({
                  en: 'Launch the interactive classroom to watch full-screen slides, listen to the AI teacher synchronized with the text, and complete your evaluation charts.',
                  ar: 'اضغط ابدأ الدرس لفتح القاعة التفاعلية الكاملة: شرائح احترافية بملء الشاشة، شرح صوتي متزامن مع المعلم الذكي، وتقييم عملي برسوم بيانية واضحة.',
                  fr: 'Lancez la salle interactive : diapositives plein écran, voix IA synchronisée et évaluation analytique.',
                  es: 'Inicia el aula interactiva: diapositivas a pantalla completa, voz IA sincronizada y evaluación visual.',
                  de: 'Starte das interaktive Klassenzimmer mit Vollbild-Folien, synchroner KI-Stimme und Auswertung.',
                  tr: 'Tam ekran sunumlar, senkronize sesli yapay zeka öğretmen ve grafikli değerlendirme için dersi başlat.',
                })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <KitCircularProgress percent={continueInfo.progressPercent} size={60} strokeWidth={5} />
            <div className="space-y-2">
              {nextLessonUnlocked ? (
                <button
                  type="button"
                  onClick={() => handleLaunchTheater(continueInfo.nextLesson.id)}
                  className="sq-btn-primary min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-bold text-white inline-flex items-center gap-2 whitespace-nowrap shadow-[0_12px_28px_-10px_rgba(139,92,246,0.9)]"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>
                    {continueInfo.completedCount > 0 && continueInfo.progressPercent < 100
                      ? `${ui.common.continueLearning} (${continueInfo.nextLesson.order})`
                      : continueInfo.progressPercent >= 100
                        ? t({
                            en: 'Review Lesson',
                            ar: 'مراجعة الدرس التفاعلي',
                            fr: 'Revoir la leçon',
                            es: 'Repasar lección',
                            de: 'Lektion wiederholen',
                            tr: 'Dersi Tekrarla',
                          })
                        : t({
                            en: 'Start Lesson',
                            ar: 'ابدأ الدرس',
                            fr: 'Commencer la leçon',
                            es: 'Comenzar lección',
                            de: 'Lektion starten',
                            tr: 'Dersi Başlat',
                          })}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={promptUpgrade}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl border border-amber-400/55 bg-amber-500/20 hover:bg-amber-500/30 text-sm font-bold text-amber-100 inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  <Crown className="w-4 h-4 text-amber-300" aria-hidden="true" />
                  <span>
                    {t({
                      en: 'Unlock Full Course (0.0569 π+)',
                      ar: 'افتح كامل الكورس (0.0569 π+)',
                      fr: 'Débloquer le cours (0.0569 π+)',
                      es: 'Desbloquear curso (0.0569 π+)',
                      de: 'Kurs freischalten (0.0569 π+)',
                      tr: 'Kursu Aç (0.0569 π+)',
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
                  {continueInfo.lastCompletedLesson.order} · {continueInfo.lastCompletedLesson.title}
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
              en: 'Path Mastery',
              ar: 'إتقان المسار',
              fr: 'Maîtrise du parcours',
              es: 'Dominio de ruta',
              de: 'Pfad-Beherrschung',
              tr: 'Yol Ustalığı',
            })}
          />
        </div>
      </section>

      {/* Curriculum Modules & Lessons Syllabus Grid */}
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
                en: 'Select any lesson below to open it inside the dedicated AI Classroom.',
                ar: 'اختر أي درس أدناه لفتحه مباشرة في قاعة العرض التفاعلية.',
                fr: 'Sélectionnez une leçon pour ouvrir la salle interactive IA.',
                es: 'Elige cualquier lección para abrir el aula interactiva IA.',
                de: 'Wähle eine Lektion aus, um das KI-Klassenzimmer zu öffnen.',
                tr: 'Yapay zeka sınıfında açmak için aşağıdan bir ders seç.',
              })}
            </p>
          </div>
          <span className="font-mono-num text-xs text-[#B6F36A]">
            {modules.length}{' '}
            {t({
              en: 'modules',
              ar: 'وحدات',
              fr: 'modules',
              es: 'módulos',
              de: 'Module',
              tr: 'modül',
            })}{' '}
            · {allLessons.length} {ui.common.lessons}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {modules.map((mod) => (
            <div key={mod.id} className="sq-kit-card rounded-2xl p-5 space-y-3.5">
              <div className="pb-2.5 border-b border-white/10">
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-wider text-[#B6F36A]">
                  {t({
                    en: `Module 0${mod.order}`,
                    ar: `الوحدة 0${mod.order}`,
                    fr: `Module 0${mod.order}`,
                    es: `Módulo 0${mod.order}`,
                    de: `Modul 0${mod.order}`,
                    tr: `Modül 0${mod.order}`,
                  })}
                </p>
                <h3 className="font-display text-base font-bold text-[#F3F4F6] mt-0.5">
                  {mod.title.replace(/^Module \d+:\s*/i, '')}
                </h3>
                <p className="text-xs text-[#9CA3AF] mt-1 leading-relaxed">{mod.summary}</p>
              </div>

              <div className="space-y-2">
                {mod.lessons.map((lesson) => {
                  const done = completedSet.has(lesson.id);
                  const unlocked = isLessonAccessible(subSkill.id, subSkill.categoryId, lesson.order);
                  const isRecommendedNext = lesson.id === continueInfo.nextLesson.id;
                  const score = profile.lessonQuizScores?.[lesson.id];
                  const savedSessionIdx = profile.lessonSessionProgress?.[lesson.id] ?? 0;

                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => handleLaunchTheater(lesson.id)}
                      className={`w-full text-start rounded-xl border px-3.5 py-3 flex items-center justify-between gap-3 transition-all ${
                        !unlocked
                          ? 'border-white/10 bg-[#0A0E1C]/75 opacity-85 hover:border-amber-400/50'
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
                            {!unlocked && effectiveSubscriptionTier === 'free' && (
                              <span className="font-mono-num text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-200">
                                0.0569+ π
                              </span>
                            )}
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
                            {score !== undefined
                              ? ` · ${ui.classroom.scoreLabel} ${score}%`
                              : ''}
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
                        <ChevronRight className="w-4 h-4 text-[#B6F36A] rtl:rotate-180" aria-hidden="true" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Linked Real-World Quests */}
      {linkedQuests.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#F3F4F6]">
              {t({
                en: `Practical Quests for ${subSkill.name}`,
                ar: `المهام التطبيقية لمسار ${subSkill.name}`,
                fr: `Quêtes pratiques pour ${subSkill.name}`,
                es: `Misiones prácticas para ${subSkill.name}`,
                de: `Praxis-Quests für ${subSkill.name}`,
                tr: `${subSkill.name} Uygulamalı Görevleri`,
              })}
            </h2>
            <span className="font-mono-num text-xs text-[#9CA3AF] tabular-nums">
              {linkedQuests.length} {ui.common.questsLabel}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {linkedQuests.map((quest) => (
              <QuestCard
                key={quest.id}
                quest={quest}
                completed={profile.completedQuestIds.includes(quest.id)}
                checkedCount={(profile.questChecklist[quest.id] ?? []).length}
                onOpen={(questId) => navigate('quest-detail', { questId })}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

