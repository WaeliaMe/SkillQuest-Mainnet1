import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Crown,
  Layers,
  Lock,
  Play,
  Search,
  X,
} from '@/src/components/ui/lucideIcons';
import { GamificationIconContainer } from '../components/gamification/GamificationIcons';
import { QuestCard } from '../components/gamification/QuestCard';
import { XpProgressTrack } from '../components/gamification/XpProgressTrack';
import {
  AssetIcon,
  CategoryTileVisual,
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
import {
  getContinueLessonForSubSkill,
  getLocalizedCategories,
  getLocalizedSubSkill,
  getSubSkillsByCategory,
  SUB_SKILLS,
} from '../data/taxonomy';
import { getUiCopy, translateDifficulty } from '../lib/i18n';
import { translateTriOrMulti } from '../lib/languages';
import { usePiUser } from '../pi/PiAuth';
import {
  emptyStudentProgressBundle,
  enrollInStructuredCourse,
  fetchCoursesCatalog,
  fetchStudentCurriculumProgress,
  getContinueLessonForCourse,
  isCurriculumAdminHandle,
} from '../services/curriculumService';
import {
  CurriculumCourse,
  DifficultyLevel,
  StudentCurriculumProgressBundle,
} from '../types/skillquest';

export function ExploreSkillsPage() {
  const {
    exploreCategoryFilter,
    setExploreCategoryFilter,
    profile,
    preferredLanguage,
    enrollInPath,
    navigate,
    openSubSkillLesson,
    openCourse,
    effectiveSubscriptionTier,
    starterSubSkillId,
    isSubSkillAccessible,
    showToast,
  } = useSkillQuest();
  const { googleUser, user: authUser } = useAuth();
  const { user: piUser } = usePiUser();

  const [searchQuery, setSearchQuery] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyLevel | 'All'>('All');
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

  const ui = useMemo(() => getUiCopy(preferredLanguage), [preferredLanguage]);
  const t = <T,>(map: { en: T; ar?: T; fr?: T; es?: T; de?: T; tr?: T }): T =>
    translateTriOrMulti(preferredLanguage, map);

  const localizedCategories = useMemo(
    () => getLocalizedCategories(preferredLanguage),
    [preferredLanguage]
  );

  const localizedAllSubSkills = useMemo(
    () => SUB_SKILLS.map((sub) => getLocalizedSubSkill(sub, preferredLanguage)),
    [preferredLanguage]
  );

  const selectedCategory = useMemo(
    () =>
      exploreCategoryFilter === 'all'
        ? null
        : localizedCategories.find((c) => c.id === exploreCategoryFilter) ?? null,
    [exploreCategoryFilter, localizedCategories]
  );

  const visibleCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return localizedCategories;
    return localizedCategories.filter((cat) => {
      if (
        cat.name.toLowerCase().includes(q) ||
        cat.shortName.toLowerCase().includes(q) ||
        cat.description.toLowerCase().includes(q)
      ) {
        return true;
      }
      const catSubs = getSubSkillsByCategory(cat.id, preferredLanguage);
      return catSubs.some(
        (sub) =>
          sub.name.toLowerCase().includes(q) ||
          sub.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [localizedCategories, preferredLanguage, searchQuery]);

  const visibleSubSkills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base =
      exploreCategoryFilter !== 'all'
        ? getSubSkillsByCategory(exploreCategoryFilter, preferredLanguage)
        : q
          ? localizedAllSubSkills
          : [];

    return base.filter((sub) => {
      if (difficultyFilter !== 'All' && sub.difficulty !== difficultyFilter) {
        return false;
      }
      if (!q) return true;
      return (
        sub.name.toLowerCase().includes(q) ||
        sub.shortDescription.toLowerCase().includes(q) ||
        sub.learningPathTitle.toLowerCase().includes(q) ||
        sub.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [
    difficultyFilter,
    exploreCategoryFilter,
    localizedAllSubSkills,
    preferredLanguage,
    searchQuery,
  ]);

  const filteredPaths = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return LEARNING_PATHS.map((p) => getLocalizedLearningPath(p, preferredLanguage)).filter(
      (path) => {
        if (exploreCategoryFilter !== 'all' && path.categoryId !== exploreCategoryFilter) {
          return false;
        }
        if (difficultyFilter !== 'All' && path.difficulty !== difficultyFilter) {
          return false;
        }
        if (!q) return true;
        return (
          path.title.toLowerCase().includes(q) ||
          path.description.toLowerCase().includes(q) ||
          path.skillsFocused.some((s) => s.toLowerCase().includes(q))
        );
      }
    );
  }, [difficultyFilter, exploreCategoryFilter, preferredLanguage, searchQuery]);

  const filteredQuests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return QUESTS.map((quest) => getLocalizedQuest(quest, preferredLanguage)).filter((quest) => {
      if (exploreCategoryFilter !== 'all' && quest.categoryId !== exploreCategoryFilter) {
        return false;
      }
      if (difficultyFilter !== 'All' && quest.difficulty !== difficultyFilter) {
        return false;
      }
      if (!q) return true;
      return (
        quest.title.toLowerCase().includes(q) ||
        quest.summary.toLowerCase().includes(q)
      );
    });
  }, [difficultyFilter, exploreCategoryFilter, preferredLanguage, searchQuery]);

  const localizedStructuredCourses = useMemo(
    () => structuredCourses.map((c) => getLocalizedCurriculumCourse(c, preferredLanguage)),
    [preferredLanguage, structuredCourses]
  );

  const filteredStructuredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return localizedStructuredCourses.filter((c) => {
      if (exploreCategoryFilter !== 'all' && c.categoryId !== exploreCategoryFilter) {
        return false;
      }
      if (difficultyFilter !== 'All' && c.level !== difficultyFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
      );
    });
  }, [difficultyFilter, exploreCategoryFilter, localizedStructuredCourses, searchQuery]);

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 lg:px-8 py-6 md:py-8 space-y-8">
      {/* Header */}
      <section className="relative rounded-3xl overflow-hidden border border-[#38BDF8]/25 bg-[#080D1F] p-5 sm:p-7 shadow-[0_20px_50px_-24px_rgba(56,189,248,0.28)]">
        <SectionBackdrop section="skill-map" variant="banner" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#38BDF8] mb-1 tabular-nums">
              {localizedCategories.length}{' '}
              {t({
                en: 'Curated Curricula',
                ar: 'مناهج معتمدة',
                fr: 'Programmes ciblés',
                es: 'Currículos seleccionados',
                de: 'Kuratierte Lehrpläne',
                tr: 'Seçilmiş Müfredat',
              })}{' '}
              · {localizedAllSubSkills.length}{' '}
              {t({
                en: 'Specialized Tracks',
                ar: 'مسار تخصصي',
                fr: 'spécialisations',
                es: 'especializaciones',
                de: 'Spezialisierungen',
                tr: 'uzmanlık dalı',
              })}
            </p>
            <h1 className="font-display text-2xl md:text-3xl font-extrabold tracking-tight text-[#F3F4F6] text-balance">
              {ui.nav.exploreSkills}
            </h1>
            <p className="text-sm text-[#D1D5DB] mt-1 max-w-2xl">
              {t({
                en: 'Choose any curriculum—from leveled Languages (A1–C1) to Business Management and Programming—to browse modules, lessons, and quests.',
                ar: 'اختر أي منهج — بدءاً من اللغات المتدرجة (A1–C1) وإدارة الأعمال والبرمجة — لتصفّح الوحدات والدروس والمهام التطبيقية.',
                fr: 'Choisissez un programme — langues (A1–C1), gestion ou code — pour explorer modules, leçons et quêtes.',
                es: 'Elige cualquier currículo — idiomas (A1–C1), gestión o programación — para explorar lecciones y misiones.',
                de: 'Wähle einen Lehrplan — von Sprachen (A1–C1) bis Management & Programmierung — für Lektionen und Quests.',
                tr: 'Diller (A1–C1), İşletme veya Programlama müfredatlarından birini seçerek ders ve görevlere ulaş.',
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-auto shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('admin-curriculum')}
                className="sq-glass-btn min-h-[44px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold text-[#FDE68A] hover:text-[#B6F36A] inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Crown className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />
                <span>
                  {t({
                    en: 'Curriculum Manager',
                    ar: 'إدارة المناهج',
                    fr: 'Gestionnaire de cours',
                    es: 'Gestor de currículo',
                    de: 'Lehrplan-Manager',
                    tr: 'Müfredat Yöneticisi',
                  })}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('my-learning')}
              className="sq-glass-btn min-h-[44px] px-4 py-2 rounded-full text-sm font-medium text-[#F3F4F6] inline-flex items-center gap-2 whitespace-nowrap"
            >
              <AssetIcon name="learn-books" size="xs" glow="cyan" />
              <span>
                {ui.nav.myLearning} ({profile.enrolledPathIds.length})
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Search & Filter Controls */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-[#9CA3AF] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={ui.common.searchPlaceholder}
            aria-label={ui.common.searchPlaceholder}
            className="sq-input w-full min-h-[44px] ps-10 pe-4 rounded-xl text-sm"
          />
        </div>

        <div
          role="group"
          aria-label={t({
            en: 'Filter by difficulty',
            ar: 'التصفية حسب المستوى',
            fr: 'Filtrer par niveau',
            es: 'Filtrar por nivel',
            de: 'Nach Niveau filtern',
            tr: 'Zorluğa göre filtrele',
          })}
          className="sq-tab-group self-start overflow-x-auto max-w-full"
        >
          {(['All', 'Beginner', 'Intermediate', 'Advanced'] as const).map((diff) => (
            <button
              key={diff}
              type="button"
              onClick={() => setDifficultyFilter(diff)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                difficultyFilter === diff
                  ? 'sq-btn-primary text-white'
                  : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
              }`}
            >
              {diff === 'All' ? ui.common.all : translateDifficulty(diff, preferredLanguage)}
            </button>
          ))}
        </div>
      </div>

      {/* Main Skill Categories Grid (<= 10) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-xl font-bold text-[#F3F4F6]">
              {ui.common.curriculaCountBadge}
            </h2>
            <span className="font-mono-num text-xs text-[#B6F36A] tabular-nums">
              ({visibleCategories.length} / {localizedCategories.length})
            </span>
          </div>

          {exploreCategoryFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setExploreCategoryFilter('all')}
              className="min-h-[34px] px-3 py-1 rounded-full border border-[#8B5CF6]/35 bg-[#151C32] hover:border-[#B6F36A]/55 text-xs font-medium text-[#DDD6FE] inline-flex items-center gap-1.5 transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {t({
                  en: `Show All (${localizedCategories.length})`,
                  ar: `عرض الكل (${localizedCategories.length})`,
                  fr: `Tout afficher (${localizedCategories.length})`,
                  es: `Ver todos (${localizedCategories.length})`,
                  de: `Alle zeigen (${localizedCategories.length})`,
                  tr: `Tümünü Göster (${localizedCategories.length})`,
                })}
              </span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {visibleCategories.map((cat) => {
            const active = exploreCategoryFilter === cat.id;
            const subCount = getSubSkillsByCategory(cat.id, preferredLanguage).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setExploreCategoryFilter(active ? 'all' : cat.id)}
                className={`sq-kit-card-interactive text-start rounded-2xl p-4 flex items-center justify-between gap-3 group ${
                  active ? 'border-[#B6F36A]/70 ring-1 ring-[#B6F36A]/45' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CategoryTileVisual
                    categoryId={cat.id}
                    size="md"
                    active={active}
                    className="group-hover:scale-105"
                  />
                  <div className="min-w-0">
                    <p className="font-mono-num text-[10px] font-semibold text-[#C4B5FD]">
                      #{String(cat.order).padStart(2, '0')}
                    </p>
                    <h3 className="font-display text-sm font-bold text-[#F3F4F6] group-hover:text-[#B6F36A] transition-colors leading-snug line-clamp-2">
                      {cat.name}
                    </h3>
                    <p className="text-[11px] text-[#9CA3AF] mt-0.5 tabular-nums">
                      {subCount}{' '}
                      {t({
                        en: 'tracks',
                        ar: 'مسارات',
                        fr: 'modules',
                        es: 'rutas',
                        de: 'Themen',
                        tr: 'dal',
                      })}{' '}
                      · {cat.questCount} {ui.common.questsLabel}
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className={`w-4 h-4 shrink-0 transition-transform rtl:rotate-180 ${
                    active
                      ? 'text-[#B6F36A] translate-x-0.5 rtl:-translate-x-0.5'
                      : 'text-[#C4B5FD] group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5'
                  }`}
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </section>

      {/* Specialized Sub-Skills & Unified Courses Section */}
      {(selectedCategory || searchQuery.trim().length > 0 || filteredStructuredCourses.length > 0) && (
        <section className="space-y-4 pt-2 border-t border-white/10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#B6F36A] mb-1 inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {selectedCategory
                    ? `#${String(selectedCategory.order).padStart(2, '0')} · ${selectedCategory.outcomeSummary}`
                    : t({
                        en: 'Courses & Interactive Tracks',
                        ar: 'الدورات والمسارات التفاعلية',
                        fr: 'Cours et parcours interactifs',
                        es: 'Cursos y rutas interactivas',
                        de: 'Kurse & Interaktive Lernpfade',
                        tr: 'Kurslar ve Etkileşimli Yollar',
                      })}
                </span>
              </p>
              <h2 className="font-display text-xl font-bold text-[#F3F4F6]">
                {selectedCategory
                  ? selectedCategory.name
                  : searchQuery.trim().length > 0
                    ? t({
                        en: 'Matching Curriculum Tracks',
                        ar: 'المسارات المتخصصة المطابقة',
                        fr: 'Spécialisations correspondantes',
                        es: 'Especializaciones coincidentes',
                        de: 'Passende Lehrplan-Module',
                        tr: 'Eşleşen Uzmanlık Dalları',
                      })
                    : t({
                        en: 'Featured Interactive Courses',
                        ar: 'الدورات المنهجية المتاحة مع قاعة الذكاء الاصطناعي',
                        fr: 'Cours interactifs en vedette',
                        es: 'Cursos interactivos destacados',
                        de: 'Ausgewählte interaktive Kurse',
                        tr: 'Öne Çıkan Etkileşimli Kurslar',
                      })}
              </h2>
            </div>

            <span className="font-mono-num text-xs text-[#9CA3AF] tabular-nums">
              {visibleSubSkills.length + filteredStructuredCourses.length}{' '}
              {t({
                en: 'tracks',
                ar: 'مسار',
                fr: 'parcours',
                es: 'temas',
                de: 'Bereiche',
                tr: 'konu',
              })}
            </span>
          </div>

          {visibleSubSkills.length === 0 && filteredStructuredCourses.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              illustration="/assets/illustrations/ill-learner-workspace.webp"
              title={ui.common.noResults}
              description={t({
                en: 'Try adjusting your difficulty filter or search term to browse all tracks.',
                ar: 'جرّب تغيير مستوى الصعوبة أو عبارة البحث لعرض جميع المسارات.',
                fr: 'Essayez d’ajuster le filtre de niveau ou votre recherche.',
                es: 'Prueba ajustando el filtro de dificultad o tu búsqueda.',
                de: 'Passe den Schwierigkeitsfilter oder Suchbegriff an.',
                tr: 'Farklı bir zorluk filtresi veya arama terimi deneyin.',
              })}
              actionLabel={t({
                en: 'Reset Filters',
                ar: 'إعادة ضبط الفلاتر',
                fr: 'Réinitialiser',
                es: 'Restablecer filtros',
                de: 'Zurücksetzen',
                tr: 'Filtreleri Sıfırla',
              })}
              onAction={() => {
                setSearchQuery('');
                setDifficultyFilter('All');
              }}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredStructuredCourses.map((course) => {
                const assetName = getCategoryAssetName(course.categoryId);
                const cProgress = getContinueLessonForCourse(course, courseProgress);
                const isEnrolled = Boolean(courseProgress.enrollments[course.id]);
                const hasStarted = cProgress.completedCount > 0 || isEnrolled;

                return (
                  <div
                    key={course.id}
                    className="sq-kit-card-interactive rounded-2xl p-5 flex flex-col justify-between gap-4 group"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <GamificationIconContainer
                            size="md"
                            tone={hasStarted ? 'lime' : 'purple'}
                            className="group-hover:scale-105 transition-transform"
                          >
                            <AssetIcon
                              name={assetName}
                              size="md"
                              glow={hasStarted ? 'lime' : 'purple'}
                            />
                          </GamificationIconContainer>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              <KitCategoryBadge categoryId={course.categoryId} />
                              <KitDifficultyBadge difficulty={course.level} />
                              {course.isFreePreviewCourse && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-[#B6F36A]/45 bg-[#B6F36A]/15 px-2 py-0.5 text-[10px] font-mono-num font-bold text-[#B6F36A]">
                                  {t({
                                    en: 'Free Full Course',
                                    ar: 'دورة مجانية',
                                    fr: 'Cours complet gratuit',
                                    es: 'Curso completo gratis',
                                    de: 'Kostenloser Komplettkurs',
                                    tr: 'Ücretsiz Tam Kurs',
                                  })}
                                </span>
                              )}
                              {course.status === 'draft' && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-mono-num font-bold text-amber-200">
                                  {t({
                                    en: 'Draft',
                                    ar: 'مسودة',
                                    fr: 'Brouillon',
                                    es: 'Borrador',
                                    de: 'Entwurf',
                                    tr: 'Taslak',
                                  })}
                                </span>
                              )}
                            </div>
                            <h3 className="font-display text-base font-bold text-[#F3F4F6] group-hover:text-[#B6F36A] transition-colors leading-snug">
                              {course.title}
                            </h3>
                          </div>
                        </div>

                        <KitStatChip
                          icon="learn-books"
                          label={`${cProgress.totalCount} ${ui.common.lessons}`}
                        />
                      </div>

                      <p className="text-xs sm:text-sm text-[#D1D5DB] leading-relaxed">
                        {course.description}
                      </p>

                      <div className="rounded-xl border border-white/10 bg-[#0B1022]/80 px-3.5 py-2.5">
                        <p className="text-[11px] font-semibold text-[#C4B5FD]">
                          {course.subtitle}
                        </p>
                        <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                          {course.durationWeeks}{' '}
                          {t({
                            en: 'Weeks',
                            ar: 'أسابيع',
                            fr: 'semaines',
                            es: 'semanas',
                            de: 'Wochen',
                            tr: 'Hafta',
                          })}{' '}
                          · ~{course.estimatedHours}h · {course.modules.length}{' '}
                          {t({
                            en: 'Modules',
                            ar: 'وحدات',
                            fr: 'modules',
                            es: 'módulos',
                            de: 'Module',
                            tr: 'Modül',
                          })}{' '}
                          · v{course.currentVersion}
                        </p>
                      </div>

                      <XpProgressTrack
                        variant="compact"
                        percent={cProgress.progressPercent}
                        currentValueLabel={
                          cProgress.lastCompletedLesson
                            ? `${t({
                                en: 'Last',
                                ar: 'آخر درس',
                                fr: 'Dernière',
                                es: 'Última',
                                de: 'Zuletzt',
                                tr: 'Son',
                              })}: ${cProgress.lastCompletedLesson.title}`
                            : `${cProgress.totalCount} ${ui.common.lessons}`
                        }
                        targetValueLabel={`${cProgress.completedCount}/${cProgress.totalCount} ${ui.common.lessons}`}
                      />
                    </div>

                    <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          openCourse(course.id, cProgress.nextLesson?.id, true);
                          void enrollInStructuredCourse(
                            studentKey,
                            course.id,
                            cProgress.nextLesson?.id ?? null
                          ).then((nextBundle) => {
                            setCourseProgress(nextBundle);
                          });
                        }}
                        className="sq-btn-primary min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {cProgress.completedCount > 0 && cProgress.progressPercent < 100
                            ? ui.common.continueLearning
                            : cProgress.progressPercent >= 100
                              ? t({
                                  en: 'Review Curriculum',
                                  ar: 'مراجعة الدورة',
                                  fr: 'Revoir le programme',
                                  es: 'Repasar curso',
                                  de: 'Lehrplan wiederholen',
                                  tr: 'Müfredatı Tekrarla',
                                })
                              : ui.common.startNow}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openCourse(course.id)}
                        className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium text-[#DDD6FE] hover:text-[#B6F36A] inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                      >
                        <span>
                          {t({
                            en: 'View Syllabus',
                            ar: 'عرض الدروس',
                            fr: 'Voir le programme',
                            es: 'Ver temario',
                            de: 'Lehrplan ansehen',
                            tr: 'İçeriği Gör',
                          })}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {visibleSubSkills.map((sub) => {
                const assetName = getCategoryAssetName(sub.categoryId);
                const progress = getContinueLessonForSubSkill(
                  sub.id,
                  profile.completedLessonIds ?? [],
                  profile.lastLessonBySubSkill ?? {},
                  preferredLanguage
                );
                const hasStarted = progress.completedCount > 0;
                const unlocked = isSubSkillAccessible(sub.id, sub.categoryId);
                const isFreeStarter =
                  effectiveSubscriptionTier === 'free' && sub.id === starterSubSkillId;

                return (
                  <div
                    key={sub.id}
                    className="sq-kit-card-interactive rounded-2xl p-5 flex flex-col justify-between gap-4 group"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <GamificationIconContainer
                            size="md"
                            tone={hasStarted ? 'lime' : 'purple'}
                            className="group-hover:scale-105 transition-transform"
                          >
                            <AssetIcon
                              name={assetName}
                              size="md"
                              glow={hasStarted ? 'lime' : 'purple'}
                            />
                          </GamificationIconContainer>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              <KitCategoryBadge categoryId={sub.categoryId} />
                              <KitDifficultyBadge difficulty={sub.difficulty} />
                              {isFreeStarter && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-[#B6F36A]/45 bg-[#B6F36A]/15 px-2 py-0.5 text-[10px] font-mono-num font-bold text-[#B6F36A]">
                                  {t({
                                    en: 'Free L1–L2',
                                    ar: 'مجاني (الدرس 1–2)',
                                    fr: 'Gratuit L1–L2',
                                    es: 'Gratis L1–L2',
                                    de: 'Gratis L1–L2',
                                    tr: 'Ücretsiz D1–D2',
                                  })}
                                </span>
                              )}
                              {!unlocked && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-mono-num font-bold text-amber-200">
                                  <Lock className="w-3 h-3" aria-hidden="true" />
                                  <span>
                                    {t({
                                      en: '0.0569 π+ Plan',
                                      ar: 'باقة 0.0569+ π',
                                      fr: 'Forfait 0.0569+ π',
                                      es: 'Plan 0.0569+ π',
                                      de: 'Abo 0.0569+ π',
                                      tr: '0.0569+ π Paket',
                                    })}
                                  </span>
                                </span>
                              )}
                            </div>
                            <h3 className="font-display text-base font-bold text-[#F3F4F6] group-hover:text-[#B6F36A] transition-colors leading-snug">
                              {sub.name}
                            </h3>
                          </div>
                        </div>

                        <KitStatChip
                          icon="learn-books"
                          label={`${progress.totalCount} ${ui.common.lessons}`}
                        />
                      </div>

                      <p className="text-xs sm:text-sm text-[#D1D5DB] leading-relaxed">
                        {sub.shortDescription}
                      </p>

                      <div className="rounded-xl border border-white/10 bg-[#0B1022]/80 px-3.5 py-2.5">
                        <p className="text-[11px] font-semibold text-[#C4B5FD]">
                          {sub.learningPathTitle}
                        </p>
                        <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                          {sub.tags.join(' · ')}
                        </p>
                      </div>

                      <XpProgressTrack
                        variant="compact"
                        percent={progress.progressPercent}
                        currentValueLabel={
                          hasStarted
                            ? `${t({
                                en: 'Last',
                                ar: 'آخر درس',
                                fr: 'Dernière',
                                es: 'Última',
                                de: 'Zuletzt',
                                tr: 'Son',
                              })}: ${progress.lastCompletedLesson?.order ?? progress.completedCount}`
                            : `${progress.totalCount} ${ui.common.lessons}`
                        }
                        targetValueLabel={`${progress.completedCount}/${progress.totalCount} ${ui.common.lessons}`}
                      />
                    </div>

                    <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                      {unlocked ? (
                        <button
                          type="button"
                          onClick={() => openSubSkillLesson(sub.id, progress.nextLesson.id)}
                          className="sq-btn-primary min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {hasStarted && progress.progressPercent < 100
                              ? `${ui.common.continueLearning} (${progress.nextLesson.order})`
                              : progress.progressPercent >= 100
                                ? t({
                                    en: 'Review Curriculum',
                                    ar: 'مراجعة المنهج',
                                    fr: 'Revoir le parcours',
                                    es: 'Repasar curso',
                                    de: 'Lehrplan wiederholen',
                                    tr: 'Müfredatı Tekrarla',
                                  })
                                : ui.common.startNow}
                          </span>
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
                                en: 'Free tier includes Lessons 1–2 of your starter track. Unlock plans starting at 0.0569 π.',
                                ar: 'الباقة المجانية تتيح أول درسين من مسارك الأساسي. افتح باقي المسارات بدءاً من 0.0569 π.',
                                fr: 'Le forfait gratuit inclut les leçons 1–2 du parcours de départ. Débloquez dès 0.0569 π.',
                                es: 'El nivel gratis incluye lecciones 1–2 de tu ruta inicial. Desbloquea desde 0.0569 π.',
                                de: 'Gratis enthält Lektionen 1–2 des Startpfads. Abos ab 0.0569 π.',
                                tr: 'Ücretsiz sürüm başlangıç yolunun ilk 2 dersini içerir. 0.0569 π ile kilidi açın.',
                              }),
                              'info'
                            );
                            navigate('wallet');
                          }}
                          className="min-h-[40px] px-4 py-2 rounded-xl border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-xs font-semibold text-amber-200 inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                        >
                          <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {t({
                              en: 'Unlock Plan (0.0569 π+)',
                              ar: 'فتح الباقة (0.0569 π+)',
                              fr: 'Débloquer (0.0569 π+)',
                              es: 'Desbloquear (0.0569 π+)',
                              de: 'Freischalten (0.0569 π+)',
                              tr: 'Kilidi Aç (0.0569 π+)',
                            })}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openSubSkillLesson(sub.id)}
                        className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium text-[#DDD6FE] hover:text-[#B6F36A] inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                      >
                        <span>
                          {t({
                            en: 'View Syllabus',
                            ar: 'عرض الدروس',
                            fr: 'Voir le programme',
                            es: 'Ver temario',
                            de: 'Lehrplan ansehen',
                            tr: 'İçeriği Gör',
                          })}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Learning Paths Grid */}
      <section className="space-y-4 pt-2 border-t border-white/10">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-[#F3F4F6]">
            {t({
              en: 'Career Learning Paths',
              ar: 'مسارات التعلّم المهنية',
              fr: 'Parcours professionnels',
              es: 'Rutas de aprendizaje',
              de: 'Karriere-Lernpfade',
              tr: 'Kariyer Öğrenme Yolları',
            })}
          </h2>
          <span className="font-mono-num text-xs text-[#9CA3AF] tabular-nums">
            {filteredPaths.length}{' '}
            {t({
              en: 'available',
              ar: 'متاح',
              fr: 'disponibles',
              es: 'disponibles',
              de: 'verfügbar',
              tr: 'mevcut',
            })}
          </span>
        </div>

        {filteredPaths.length === 0 ? (
          <EmptyState
            icon={Search}
            illustration="/assets/illustrations/ill-rocket-launch.webp"
            title={ui.common.noResults}
            description={t({
              en: 'Try clearing your keyword search or switching back to all difficulty levels.',
              ar: 'جرّب مسح عبارة البحث أو العودة لعرض جميع المستويات.',
              fr: 'Effacez la recherche ou affichez tous les niveaux.',
              es: 'Limpia tu búsqueda o vuelve a mostrar todos los niveles.',
              de: 'Lösche deine Suche oder wähle alle Niveaus.',
              tr: 'Aramayı temizleyin veya tüm zorluk seviyelerini seçin.',
            })}
            actionLabel={t({
              en: 'Reset Filters',
              ar: 'إعادة ضبط الفلاتر',
              fr: 'Réinitialiser',
              es: 'Restablecer',
              de: 'Zurücksetzen',
              tr: 'Sıfırla',
            })}
            onAction={() => {
              setSearchQuery('');
              setDifficultyFilter('All');
              setExploreCategoryFilter('all');
            }}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredPaths.map((path) => {
              const assetName = getCategoryAssetName(path.categoryId);
              const isEnrolled = profile.enrolledPathIds.includes(path.id);
              const doneCount = path.questIds.filter((qid) =>
                profile.completedQuestIds.includes(qid)
              ).length;
              const pct = Math.round((doneCount / Math.max(1, path.questIds.length)) * 100);

              return (
                <div
                  key={path.id}
                  className="sq-kit-card-interactive rounded-2xl p-6 flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-4">
                      <GamificationIconContainer
                        size="md"
                        tone={isEnrolled ? 'lime' : 'purple'}
                        className="group-hover:scale-105 transition-transform"
                      >
                        <AssetIcon name={assetName} size="md" glow={isEnrolled ? 'lime' : 'purple'} />
                      </GamificationIconContainer>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <KitDifficultyBadge difficulty={path.difficulty} />
                        <KitStatChip
                          icon="target"
                          label={`${path.questIds.length} ${ui.common.questsLabel}`}
                        />
                      </div>
                    </div>

                    <div className="mb-2">
                      <KitCategoryBadge categoryId={path.categoryId} />
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#F3F4F6] mb-2">
                      {path.title}
                    </h3>
                    <p className="text-sm text-[#D1D5DB] leading-relaxed mb-4">
                      {path.description}
                    </p>
                    <p className="text-xs text-[#9CA3AF] mb-4">
                      {path.skillsFocused.join(' · ')}
                    </p>

                    {isEnrolled && (
                      <div className="mb-4 flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <XpProgressTrack
                            variant="compact"
                            percent={pct}
                            currentValueLabel={t({
                              en: 'Track Progress',
                              ar: 'تقدّم المسار',
                              fr: 'Progression',
                              es: 'Progreso',
                              de: 'Fortschritt',
                              tr: 'İlerleme',
                            })}
                            targetValueLabel={`${doneCount}/${path.questIds.length} ${ui.common.questsLabel}`}
                          />
                        </div>
                        <KitCircularProgress percent={pct} size={40} strokeWidth={4} />
                      </div>
                    )}
                  </div>

                  <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => enrollInPath(path.id)}
                      className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                        isEnrolled
                          ? 'border border-[#B6F36A]/45 bg-[#B6F36A]/10 text-[#B6F36A]'
                          : 'sq-btn-primary text-white'
                      }`}
                    >
                      {isEnrolled ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {t({
                              en: 'Enrolled',
                              ar: 'مسجّل بالمسار',
                              fr: 'Inscrit',
                              es: 'Inscrito',
                              de: 'Eingeschrieben',
                              tr: 'Kayıtlı',
                            })}
                          </span>
                        </>
                      ) : (
                        <span>
                          {t({
                            en: 'Enroll in Path',
                            ar: 'التحاق بالمسار',
                            fr: 'S’inscrire',
                            es: 'Inscribirse',
                            de: 'Einschreiben',
                            tr: 'Yola Katıl',
                          })}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate('quest-detail', { questId: path.questIds[0] })}
                      className="min-h-[42px] px-3 py-2 rounded-xl text-xs font-medium text-[#F3F4F6] hover:text-[#B6F36A] inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                    >
                      <span>
                        {t({
                          en: 'First Quest',
                          ar: 'المهمة الأولى',
                          fr: '1re quête',
                          es: 'Primera misión',
                          de: 'Erste Quest',
                          tr: 'İlk Görev',
                        })}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Matching Quests Section */}
      <section className="space-y-4 pt-4 border-t border-white/10">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-[#F3F4F6]">
            {t({
              en: 'Practical Quests',
              ar: 'المهام التطبيقية',
              fr: 'Quêtes pratiques',
              es: 'Misiones prácticas',
              de: 'Praxis-Quests',
              tr: 'Uygulamalı Görevler',
            })}
          </h2>
          <span className="font-mono-num text-xs text-[#9CA3AF] tabular-nums">
            {filteredQuests.length} {ui.common.questsLabel}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredQuests.map((quest) => {
            const completed = profile.completedQuestIds.includes(quest.id);
            const checkedCount = (profile.questChecklist[quest.id] ?? []).length;
            return (
              <QuestCard
                key={quest.id}
                quest={quest}
                completed={completed}
                checkedCount={checkedCount}
                onOpen={(questId) => navigate('quest-detail', { questId })}
              />
            );
          })}
        </div>
      </section>
    </div>
  );
}

