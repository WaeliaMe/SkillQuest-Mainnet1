import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Crown,
  Database,
  ExternalLink,
  Folder,
  GitBranch,
  GraduationCap,
  HelpCircle,
  Layers,
  Link2,
  ListOrdered,
  Loader2,
  Lock,
  Play,
  Plus,
  PlusCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from '@/src/components/ui/lucideIcons';
import { SectionBackdrop } from '../components/ui/SectionBackdrop';
import { useSkillQuest } from '../context/SkillQuestContext';
import { SKILL_CATEGORIES } from '../data/catalog';
import { translateTriOrMulti } from '../lib/languages';
import { PiSignInButton, usePiUser } from '../pi/PiAuth';
import {
  adminCreateCourse,
  adminDeleteCourse,
  adminFetchCourseVersions,
  adminPublishCourse,
  adminRestoreCourseVersion,
  adminSaveCourse,
  fetchCoursesCatalog,
  isCurriculumAdminHandle,
} from '../services/curriculumService';
import type {
  CurriculumCourse,
  CurriculumLearningResource,
  CurriculumLesson,
  CurriculumModule,
  CurriculumProject,
  CurriculumQuiz,
  CurriculumQuizQuestion,
  CurriculumResourceType,
  CurriculumVersionSnapshot,
  DifficultyLevel,
  SkillCategoryId,
} from '../types/skillquest';

type AdminEditorTab = 'overview' | 'modules' | 'final_exam' | 'versions';

function parseLines(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function joinLines(items?: string[]): string {
  return Array.isArray(items) ? items.join('\n') : '';
}

function bumpPatchVersion(version: string): string {
  const parts = version.split('.').map((n) => parseInt(n, 10));
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    return `${parts[0]}.${parts[1]}.${parts[2] + 1}`;
  }
  return '1.0.1';
}

function makeEmptyLesson(moduleId: string, orderIndex: number, prereqId: string | null): CurriculumLesson {
  const uid = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id: `lesson-${uid}`,
    moduleId,
    orderIndex,
    title: `New Lesson ${orderIndex}`,
    estimatedMinutes: 35,
    xpReward: 75,
    prerequisiteLessonId: prereqId,
    learningObjectives: ['Understand the core concept with a clear Python example'],
    contentMarkdown: `### Concept Overview\n\nExplain the key idea clearly for beginners and demonstrate why it matters in real programs.`,
    codeExamples: [
      {
        id: `ex-${uid}`,
        title: 'Starter Example',
        language: 'python',
        code: `def main():\n    print("Hello, SkillQuest!")\n\n\nif __name__ == "__main__":\n    main()`,
        explanation: 'Runs the main function safely when executed directly.',
      },
    ],
    exercise: {
      id: `exercise-${uid}`,
      title: 'Practice Exercise',
      prompt: 'Write a small Python function implementing this lesson concept.',
      starterCode: `def solve():\n    # TODO: write your solution\n    pass\n`,
      expectedBehavior: 'Produces clean expected output for valid inputs.',
      hints: ['Start by breaking the task into input, processing, and output steps.'],
      rubric: ['Uses clear function and variable names', 'Handles valid input cleanly'],
    },
    quiz: {
      id: `quiz-${uid}`,
      title: 'Lesson Check',
      passingScore: 70,
      questions: [
        {
          id: `q-${uid}`,
          prompt: 'Which Python keyword defines a reusable function?',
          options: ['func', 'def', 'fn', 'define'],
          correctIndex: 1,
          explanation: 'Python uses the `def` keyword followed by the function name and parentheses.',
        },
      ],
    },
  };
}

function makeEmptyModule(courseId: string, weekNumber: number, orderIndex: number): CurriculumModule {
  const modId = `mod-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  const firstLesson = makeEmptyLesson(modId, 1, null);
  return {
    id: modId,
    courseId,
    weekNumber,
    orderIndex,
    title: `Week ${weekNumber} — New Module`,
    summary: 'Structured module outcomes, lessons, coding practice, and project work.',
    learningObjectives: ['Apply this module concept to solve practical beginner problems'],
    lessons: [firstLesson],
    project: {
      id: `proj-${modId}`,
      title: `Week ${weekNumber} Mini-Project`,
      isCapstone: false,
      xpReward: 150,
      description: 'Apply the weekly concepts in a real command-line Python script.',
      deliverables: ['script.py with main() entry point'],
      starterFiles: {
        'script.py': `def main():\n    pass\n\nif __name__ == "__main__":\n    main()\n`,
      },
      rubric: ['Clean structure', 'Validates user input'],
    },
  };
}

export function CurriculumAdminPage() {
  const { preferredLanguage, navigate, openCourse, showToast } = useSkillQuest();
  const { user: piUser } = usePiUser();

  const isAdmin = isCurriculumAdminHandle(piUser?.username);
  const t = <T,>(map: { en: T; ar?: T; fr?: T; es?: T; de?: T; tr?: T }): T =>
    translateTriOrMulti(preferredLanguage, map);

  const [courses, setCourses] = useState<CurriculumCourse[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [draftCourse, setDraftCourse] = useState<CurriculumCourse | null>(null);
  const [versions, setVersions] = useState<CurriculumVersionSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminEditorTab>('modules');
  const [selectedModuleId, setSelectedModuleId] = useState<string>('');
  const [selectedLessonId, setSelectedLessonId] = useState<string>('');

  // Create new course modal
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newCategoryId, setNewCategoryId] = useState<SkillCategoryId>('programming-software');
  const [newLevel, setNewLevel] = useState<DifficultyLevel>('Beginner');
  const [newDurationWeeks, setNewDurationWeeks] = useState(4);
  const [newEstimatedHours, setNewEstimatedHours] = useState(24);
  const [newDescription, setNewDescription] = useState('');
  const [creating, setCreating] = useState(false);

  // Publish version dialog bar
  const [publishVersionTag, setPublishVersionTag] = useState('1.0.1');
  const [publishChangelog, setPublishChangelog] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const selectCourseForEdit = useCallback((course: CurriculumCourse) => {
    const cloned = JSON.parse(JSON.stringify(course)) as CurriculumCourse;
    setSelectedCourseId(cloned.id);
    setDraftCourse(cloned);
    setDirty(false);
    setPublishVersionTag(bumpPatchVersion(cloned.currentVersion));

    const firstMod = [...cloned.modules].sort((a, b) => a.orderIndex - b.orderIndex)[0];
    setSelectedModuleId(firstMod?.id ?? '');
    const firstLesson = firstMod
      ? [...firstMod.lessons].sort((a, b) => a.orderIndex - b.orderIndex)[0]
      : undefined;
    setSelectedLessonId(firstLesson?.id ?? '');
  }, []);

  const loadCourses = useCallback(
    async (preferCourseId?: string) => {
      setLoading(true);
      try {
        const res = await fetchCoursesCatalog(true);
        setCourses(res.courses);
        const picked =
          (preferCourseId && res.courses.find((c) => c.id === preferCourseId)) ??
          res.courses[0] ??
          null;
        if (picked) {
          selectCourseForEdit(picked);
        } else {
          setDraftCourse(null);
        }
      } finally {
        setLoading(false);
      }
    },
    [selectCourseForEdit]
  );

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    void loadCourses();
  }, [isAdmin, loadCourses]);

  useEffect(() => {
    if (!isAdmin || !draftCourse?.id) return;
    void adminFetchCourseVersions(draftCourse.id).then(setVersions);
  }, [draftCourse?.id, isAdmin]);

  const sortedModules = useMemo(() => {
    if (!draftCourse) return [];
    return [...draftCourse.modules].sort((a, b) => a.orderIndex - b.orderIndex);
  }, [draftCourse]);

  const activeModule = useMemo(() => {
    return sortedModules.find((m) => m.id === selectedModuleId) ?? sortedModules[0] ?? null;
  }, [selectedModuleId, sortedModules]);

  const sortedLessonsInModule = useMemo(() => {
    if (!activeModule) return [];
    return [...activeModule.lessons].sort((a, b) => a.orderIndex - b.orderIndex);
  }, [activeModule]);

  const activeLesson = useMemo(() => {
    return (
      sortedLessonsInModule.find((l) => l.id === selectedLessonId) ??
      sortedLessonsInModule[0] ??
      null
    );
  }, [selectedLessonId, sortedLessonsInModule]);

  const allLessonsInCourse = useMemo(() => {
    return sortedModules.flatMap((m) =>
      [...m.lessons]
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((l) => ({ ...l, weekNumber: m.weekNumber }))
    );
  }, [sortedModules]);

  const updateDraftCourse = (updater: (prev: CurriculumCourse) => CurriculumCourse) => {
    setDraftCourse((prev) => {
      if (!prev) return prev;
      setDirty(true);
      return updater(prev);
    });
  };

  const updateActiveModule = (updater: (mod: CurriculumModule) => CurriculumModule) => {
    if (!activeModule) return;
    updateDraftCourse((course) => ({
      ...course,
      modules: course.modules.map((m) => (m.id === activeModule.id ? updater(m) : m)),
    }));
  };

  const updateActiveLesson = (updater: (lesson: CurriculumLesson) => CurriculumLesson) => {
    if (!activeLesson) return;
    updateActiveModule((mod) => ({
      ...mod,
      lessons: mod.lessons.map((l) => (l.id === activeLesson.id ? updater(l) : l)),
    }));
  };

  const handleSaveChanges = async () => {
    if (!draftCourse) return;
    setSaving(true);
    try {
      const { course: saved } = await adminSaveCourse(draftCourse);
      setCourses((prev) => prev.map((c) => (c.id === saved.id ? saved : c)));
      setDraftCourse(JSON.parse(JSON.stringify(saved)) as CurriculumCourse);
      setDirty(false);
      showToast(
        t({ en: 'Curriculum Saved', ar: 'تم حفظ تعديلات المنهج' }),
        saved.title,
        'success'
      );
    } catch (err) {
      showToast(
        t({ en: 'Save Failed', ar: 'تعذّر الحفظ' }),
        err instanceof Error ? err.message : undefined,
        'warning'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      const { course: created } = await adminCreateCourse({
        title: newTitle.trim(),
        subtitle:
          newSubtitle.trim() ||
          'Structured beginner-to-practical SkillQuest course with exercises and projects.',
        description:
          newDescription.trim() ||
          'Original hands-on curriculum structured into weekly modules, lessons, exercises, quizzes, and practical projects.',
        categoryId: newCategoryId,
        level: newLevel,
        durationWeeks: Math.max(1, Number(newDurationWeeks) || 4),
        estimatedHours: Math.max(1, Number(newEstimatedHours) || 20),
        status: 'draft',
      });
      setCourses((prev) => [created, ...prev]);
      selectCourseForEdit(created);
      setShowCreateForm(false);
      setNewTitle('');
      setNewSubtitle('');
      setNewDescription('');
      showToast(
        t({ en: 'New Course Created', ar: 'تم إنشاء دورة جديدة' }),
        created.title,
        'success'
      );
    } catch (err) {
      showToast(
        t({ en: 'Creation Failed', ar: 'تعذّر إنشاء الدورة' }),
        err instanceof Error ? err.message : undefined,
        'warning'
      );
    } finally {
      setCreating(false);
    }
  };

  const handlePublishToggle = async (targetStatus: 'published' | 'draft') => {
    if (!draftCourse) return;
    setPublishing(true);
    try {
      if (dirty) {
        await adminSaveCourse(draftCourse);
      }
      const { course: updated, version } = await adminPublishCourse(
        draftCourse.id,
        targetStatus,
        targetStatus === 'published' ? publishVersionTag.trim() || draftCourse.currentVersion : undefined,
        publishChangelog.trim() ||
          (targetStatus === 'published'
            ? `Published version ${publishVersionTag} by @waeliame`
            : 'Unpublished to draft')
      );
      setCourses((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setDraftCourse(JSON.parse(JSON.stringify(updated)) as CurriculumCourse);
      setDirty(false);
      setPublishVersionTag(bumpPatchVersion(updated.currentVersion));
      setPublishChangelog('');
      if (version) {
        setVersions((prev) => [version, ...prev]);
      } else {
        const refreshed = await adminFetchCourseVersions(updated.id);
        setVersions(refreshed);
      }
      showToast(
        targetStatus === 'published'
          ? t({ en: 'Course Published Live', ar: 'تم نشر الدورة للطلاب' })
          : t({ en: 'Moved to Draft', ar: 'تم تحويل الدورة إلى مسودة' }),
        `v${updated.currentVersion}`,
        'success'
      );
    } catch (err) {
      showToast(
        t({ en: 'Publish Action Failed', ar: 'فشلت عملية النشر' }),
        err instanceof Error ? err.message : undefined,
        'warning'
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (!draftCourse) return;
    try {
      const restored = await adminRestoreCourseVersion(draftCourse.id, versionId);
      setCourses((prev) => prev.map((c) => (c.id === restored.id ? restored : c)));
      selectCourseForEdit(restored);
      const refreshed = await adminFetchCourseVersions(restored.id);
      setVersions(refreshed);
      showToast(
        t({ en: 'Curriculum Version Restored', ar: 'تم استرجاع النسخة السابقة' }),
        `v${restored.currentVersion}`,
        'success'
      );
    } catch (err) {
      showToast(
        t({ en: 'Restore Failed', ar: 'تعذّر الاسترجاع' }),
        err instanceof Error ? err.message : undefined,
        'warning'
      );
    }
  };

  const handleDeleteCourse = async (courseId: string) => {
    try {
      await adminDeleteCourse(courseId);
      const remaining = courses.filter((c) => c.id !== courseId);
      setCourses(remaining);
      setConfirmDeleteId(null);
      if (remaining[0]) {
        selectCourseForEdit(remaining[0]);
      } else {
        setDraftCourse(null);
      }
      showToast(t({ en: 'Course Deleted', ar: 'تم حذف الدورة' }), undefined, 'info');
    } catch (err) {
      showToast(
        t({ en: 'Delete Failed', ar: 'تعذّر الحذف' }),
        err instanceof Error ? err.message : undefined,
        'warning'
      );
    }
  };

  // Strict @waeliame admin gate
  if (!isAdmin) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <div className="sq-card rounded-3xl p-7 sm:p-9 border border-amber-400/35 bg-[#080D1F] text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#8B5CF6]/20 border border-[#8B5CF6]/45 flex items-center justify-center">
            <Lock className="w-7 h-7 text-[#FBBF24]" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <p className="font-mono-num text-xs uppercase tracking-wider text-[#FBBF24]">
              @waeliame Admin-Only Access
            </p>
            <h1 className="font-display text-2xl font-bold text-[#F3F4F6]">
              {t({
                en: 'Curriculum Manager Restricted',
                ar: 'إدارة المناهج مخصصة للمشرف فقط',
              })}
            </h1>
            <p className="text-sm text-[#D1D5DB] leading-relaxed">
              {piUser
                ? t({
                    en: `Signed in as @${piUser.username}. Only the verified Pi account @waeliame can create, edit, publish, or manage course curricula.`,
                    ar: `أنت مسجّل بالحساب @${piUser.username}. صلاحية إدارة المناهج وتعديل الدورات محصورة في حساب Pi الموثق @waeliame فقط.`,
                  })
                : t({
                    en: 'Sign in with your verified Pi account (@waeliame) inside Pi Browser or SkillQuest Pi Auth to open the Curriculum Manager.',
                    ar: 'سجّل الدخول بحساب Pi الموثق (@waeliame) لفتح لوحة إدارة المناهج وإنشاء الدورات.',
                  })}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {!piUser && <PiSignInButton />}
            <button
              type="button"
              onClick={() => navigate('explore')}
              className="sq-glass-btn min-h-[42px] px-5 py-2 rounded-xl text-xs font-semibold text-[#F3F4F6] inline-flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
              <span>{t({ en: 'Back to Courses', ar: 'العودة إلى الدورات' })}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 text-[#B6F36A] animate-spin" aria-hidden="true" />
        <p className="text-sm text-[#9CA3AF]">
          {t({ en: 'Loading Curriculum Manager...', ar: 'جاري تحميل لوحة إدارة المناهج...' })}
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 lg:px-8 py-6 md:py-8 space-y-6">
      {/* Admin Header */}
      <section className="relative rounded-3xl overflow-hidden border border-[#8B5CF6]/35 bg-[#080D1F] p-5 sm:p-7 shadow-[0_20px_50px_-24px_rgba(139,92,246,0.35)]">
        <SectionBackdrop section="skill-map" variant="banner" />
        <div className="relative z-10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#B6F36A]/45 bg-[#B6F36A]/15 px-3 py-1 font-mono-num text-xs font-bold text-[#B6F36A]">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Admin Verified · @{piUser?.username}</span>
              </span>
              {dirty && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 py-1 font-mono-num text-[11px] font-semibold text-amber-200">
                  {t({ en: 'Unsaved edits', ar: 'تعديلات غير محفوظة' })}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm((prev) => !prev)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[#38BDF8]/45 bg-[#38BDF8]/15 hover:bg-[#38BDF8]/25 text-xs font-semibold text-[#38BDF8] inline-flex items-center gap-1.5"
              >
                <PlusCircle className="w-4 h-4" aria-hidden="true" />
                <span>{t({ en: 'New Course', ar: 'إنشاء دورة جديدة' })}</span>
              </button>

              {draftCourse && (
                <>
                  <button
                    type="button"
                    onClick={() => openCourse(draftCourse.id)}
                    className="sq-glass-btn min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold text-[#E5E7EB] inline-flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
                    <span>{t({ en: 'Student Preview', ar: 'معاينة الطالب' })}</span>
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveChanges()}
                    className="sq-btn-primary min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {saving ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Database className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{t({ en: 'Save Curriculum', ar: 'حفظ التغييرات' })}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F3F4F6]">
              {t({ en: 'Curriculum Manager', ar: 'نظام إدارة المناهج والدورات' })}
            </h1>
            <p className="text-sm text-[#D1D5DB] mt-1 max-w-3xl">
              {t({
                en: 'Create courses, organize weeks/modules, configure prerequisite rules, author coding exercises, quizzes, projects, references, and publish versioned updates without touching code.',
                ar: 'أنشئ وعدّل الدورات والأسابيع والدروس، واضبط شروط التسلسل والأهداف والتمارين والاختبارات والمشاريع والمراجع، وانشر الإصدارات الجديدة مباشرة بدون تعديل الكود.',
              })}
            </p>
          </div>

          {/* Course Switcher Pills */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {courses.map((c) => {
              const selected = c.id === selectedCourseId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => selectCourseForEdit(c)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                    selected
                      ? 'border-[#B6F36A]/65 bg-[#B6F36A]/15 text-[#B6F36A]'
                      : 'border-white/12 bg-[#0D1326] text-[#D1D5DB] hover:border-[#8B5CF6]/45'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{c.title}</span>
                  <span className="font-mono-num text-[10px] opacity-80">
                    ({c.status} · v{c.currentVersion})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Create Course Form */}
      {showCreateForm && (
        <form
          onSubmit={(e) => void handleCreateCourse(e)}
          className="sq-card rounded-2xl p-5 sm:p-6 border border-[#38BDF8]/40 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[#F3F4F6]">
              {t({ en: 'Create New Course', ar: 'إنشاء دورة تعليمية جديدة' })}
            </h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-xs text-[#9CA3AF] hover:text-[#F3F4F6]"
            >
              {t({ en: 'Cancel', ar: 'إلغاء' })}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#D1D5DB]">Course Title</label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Web APIs with Python & FastAPI"
                className="sq-input w-full min-h-[40px] px-3 rounded-xl text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#D1D5DB]">Subtitle</label>
              <input
                type="text"
                value={newSubtitle}
                onChange={(e) => setNewSubtitle(e.target.value)}
                placeholder="Short practical promise for learners"
                className="sq-input w-full min-h-[40px] px-3 rounded-xl text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#D1D5DB]">Category</label>
              <select
                value={newCategoryId}
                onChange={(e) => setNewCategoryId(e.target.value as SkillCategoryId)}
                className="sq-input w-full min-h-[40px] px-3 rounded-xl text-sm"
              >
                {SKILL_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#D1D5DB]">Level</label>
                <select
                  value={newLevel}
                  onChange={(e) => setNewLevel(e.target.value as DifficultyLevel)}
                  className="sq-input w-full min-h-[40px] px-2.5 rounded-xl text-xs"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#D1D5DB]">Weeks</label>
                <input
                  type="number"
                  min={1}
                  max={52}
                  value={newDurationWeeks}
                  onChange={(e) => setNewDurationWeeks(Number(e.target.value))}
                  className="sq-input w-full min-h-[40px] px-2.5 rounded-xl text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#D1D5DB]">Hours</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={newEstimatedHours}
                  onChange={(e) => setNewEstimatedHours(Number(e.target.value))}
                  className="sq-input w-full min-h-[40px] px-2.5 rounded-xl text-xs"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#D1D5DB]">Course Description</label>
            <textarea
              rows={2}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Explain what learners build and achieve across all modules..."
              className="sq-input w-full p-3 rounded-xl text-sm"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="sq-btn-primary min-h-[40px] px-5 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>{t({ en: 'Create Draft Course', ar: 'إنشاء مسودة الدورة' })}</span>
            </button>
          </div>
        </form>
      )}

      {/* Main Editor Body */}
      {draftCourse && (
        <>
          {/* Publish / Unpublish & Version Control Bar */}
          <div className="sq-card rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-white/12">
            <div className="flex flex-wrap items-center gap-3">
              <div className="sq-tab-group">
                {(
                  [
                    {
                      id: 'modules',
                      label: t({ en: 'Modules & Lessons', ar: 'الوحدات والدروس' }),
                      Icon: Layers,
                    },
                    {
                      id: 'overview',
                      label: t({ en: 'Overview & Resources', ar: 'البيانات والمصادر' }),
                      Icon: BookOpen,
                    },
                    {
                      id: 'final_exam',
                      label: t({ en: 'Final Assessment', ar: 'الاختبار النهائي' }),
                      Icon: HelpCircle,
                    },
                    {
                      id: 'versions',
                      label: t({ en: 'Version History', ar: 'سجل الإصدارات' }),
                      Icon: GitBranch,
                    },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      activeTab === id
                        ? 'sq-btn-primary text-white'
                        : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={publishVersionTag}
                onChange={(e) => setPublishVersionTag(e.target.value)}
                aria-label="Version tag"
                className="sq-input w-24 min-h-[36px] px-2.5 rounded-xl font-mono-num text-xs"
                placeholder="1.0.1"
              />
              <input
                type="text"
                value={publishChangelog}
                onChange={(e) => setPublishChangelog(e.target.value)}
                aria-label="Version changelog"
                className="sq-input w-48 sm:w-56 min-h-[36px] px-2.5 rounded-xl text-xs"
                placeholder={t({ en: 'Changelog note...', ar: 'ملاحظة التحديث...' })}
              />

              <button
                type="button"
                disabled={publishing}
                onClick={() => void handlePublishToggle('published')}
                className="min-h-[36px] px-3.5 py-1.5 rounded-xl border border-[#B6F36A]/55 bg-[#B6F36A]/15 hover:bg-[#B6F36A]/25 text-xs font-semibold text-[#B6F36A] inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {draftCourse.status === 'published'
                    ? t({ en: 'Publish Update', ar: 'نشر إصدار جديد' })
                    : t({ en: 'Publish Course', ar: 'نشر الدورة' })}
                </span>
              </button>

              {draftCourse.status === 'published' && (
                <button
                  type="button"
                  disabled={publishing}
                  onClick={() => void handlePublishToggle('draft')}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl border border-amber-400/45 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-semibold text-amber-200"
                >
                  {t({ en: 'Unpublish', ar: 'إيقاف النشر' })}
                </button>
              )}

              {confirmDeleteId === draftCourse.id ? (
                <button
                  type="button"
                  onClick={() => void handleDeleteCourse(draftCourse.id)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl border border-rose-500 bg-rose-500/25 text-xs font-bold text-rose-200"
                >
                  {t({ en: 'Confirm Delete', ar: 'تأكيد الحذف' })}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(draftCourse.id)}
                  aria-label="Delete course"
                  className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-white/12 bg-[#0D1326] hover:border-rose-400/50 text-rose-300"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Tab 1: Overview & External Resources */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="sq-card rounded-2xl p-5 sm:p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-[#F3F4F6]">
                  {t({ en: 'Course Metadata & Structure', ar: 'البيانات الأساسية للدورة' })}
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#D1D5DB]">Title</label>
                    <input
                      type="text"
                      value={draftCourse.title}
                      onChange={(e) =>
                        updateDraftCourse((c) => ({ ...c, title: e.target.value }))
                      }
                      className="sq-input w-full min-h-[40px] px-3 rounded-xl text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#D1D5DB]">Subtitle</label>
                    <input
                      type="text"
                      value={draftCourse.subtitle}
                      onChange={(e) =>
                        updateDraftCourse((c) => ({ ...c, subtitle: e.target.value }))
                      }
                      className="sq-input w-full min-h-[40px] px-3 rounded-xl text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#D1D5DB]">Category</label>
                    <select
                      value={draftCourse.categoryId}
                      onChange={(e) =>
                        updateDraftCourse((c) => ({
                          ...c,
                          categoryId: e.target.value as SkillCategoryId,
                        }))
                      }
                      className="sq-input w-full min-h-[40px] px-3 rounded-xl text-sm"
                    >
                      {SKILL_CATEGORIES.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#D1D5DB]">Level</label>
                      <select
                        value={draftCourse.level}
                        onChange={(e) =>
                          updateDraftCourse((c) => ({
                            ...c,
                            level: e.target.value as DifficultyLevel,
                          }))
                        }
                        className="sq-input w-full min-h-[40px] px-2.5 rounded-xl text-xs"
                      >
                        <option value="Beginner">Beginner</option>
                        <option value="Intermediate">Intermediate</option>
                        <option value="Advanced">Advanced</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#D1D5DB]">Weeks</label>
                      <input
                        type="number"
                        min={1}
                        value={draftCourse.durationWeeks}
                        onChange={(e) =>
                          updateDraftCourse((c) => ({
                            ...c,
                            durationWeeks: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="sq-input w-full min-h-[40px] px-2.5 rounded-xl text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#D1D5DB]">Est. Hours</label>
                      <input
                        type="number"
                        min={1}
                        value={draftCourse.estimatedHours}
                        onChange={(e) =>
                          updateDraftCourse((c) => ({
                            ...c,
                            estimatedHours: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="sq-input w-full min-h-[40px] px-2.5 rounded-xl text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#D1D5DB]">Description</label>
                  <textarea
                    rows={3}
                    value={draftCourse.description}
                    onChange={(e) =>
                      updateDraftCourse((c) => ({ ...c, description: e.target.value }))
                    }
                    className="sq-input w-full p-3 rounded-xl text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#D1D5DB]">
                      Official Reference URL (https://)
                    </label>
                    <input
                      type="url"
                      value={draftCourse.officialReferenceUrl ?? ''}
                      onChange={(e) =>
                        updateDraftCourse((c) => ({
                          ...c,
                          officialReferenceUrl: e.target.value,
                        }))
                      }
                      className="sq-input w-full min-h-[40px] px-3 rounded-xl text-xs font-mono-num"
                      placeholder="https://cs50.harvard.edu/python/"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#D1D5DB]">
                      Certificate / Credential Title
                    </label>
                    <input
                      type="text"
                      value={draftCourse.certificateTitle ?? ''}
                      onChange={(e) =>
                        updateDraftCourse((c) => ({
                          ...c,
                          certificateTitle: e.target.value,
                        }))
                      }
                      className="sq-input w-full min-h-[40px] px-3 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#D1D5DB]">Attribution Notice</label>
                  <input
                    type="text"
                    value={draftCourse.attributionNotice ?? ''}
                    onChange={(e) =>
                      updateDraftCourse((c) => ({ ...c, attributionNotice: e.target.value }))
                    }
                    className="sq-input w-full min-h-[40px] px-3 rounded-xl text-xs"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#B6F36A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(draftCourse.isFreePreviewCourse)}
                    onChange={(e) =>
                      updateDraftCourse((c) => ({
                        ...c,
                        isFreePreviewCourse: e.target.checked,
                      }))
                    }
                    className="accent-[#B6F36A]"
                  />
                  <span>
                    {t({
                      en: 'Allow free pioneer access to this course (no subscription paywall)',
                      ar: 'إتاحة هذه الدورة مجاناً لجميع الرواد (بدون قفل اشتراك)',
                    })}
                  </span>
                </label>
              </div>

              {/* External Learning Resources & Licenses */}
              <div className="sq-card rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-[#F3F4F6] inline-flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
                    <span>
                      {t({
                        en: 'External Learning Resources & Source Licenses',
                        ar: 'المصادر الخارجية وتراخيص المراجع',
                      })}
                    </span>
                  </h2>

                  <button
                    type="button"
                    onClick={() =>
                      updateDraftCourse((c) => ({
                        ...c,
                        resources: [
                          ...c.resources,
                          {
                            id: `res-${Date.now().toString(36)}`,
                            title: 'Official Reference',
                            url: 'https://docs.python.org/3/',
                            resourceType: 'official_docs',
                            licenseName: 'PSF License',
                            attribution: 'Official documentation link',
                          },
                        ],
                      }))
                    }
                    className="min-h-[34px] px-3 py-1 rounded-xl border border-[#38BDF8]/45 bg-[#38BDF8]/10 text-xs font-semibold text-[#38BDF8] inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t({ en: 'Add Resource', ar: 'إضافة مصدر' })}</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {draftCourse.resources.map((res: CurriculumLearningResource, idx) => (
                    <div
                      key={res.id}
                      className="rounded-2xl border border-white/10 bg-[#080D1F] p-4 grid grid-cols-1 md:grid-cols-2 gap-3"
                    >
                      <input
                        type="text"
                        value={res.title}
                        onChange={(e) =>
                          updateDraftCourse((c) => ({
                            ...c,
                            resources: c.resources.map((r, i) =>
                              i === idx ? { ...r, title: e.target.value } : r
                            ),
                          }))
                        }
                        placeholder="Resource Title"
                        className="sq-input min-h-[38px] px-3 rounded-xl text-xs"
                      />
                      <input
                        type="url"
                        value={res.url}
                        onChange={(e) =>
                          updateDraftCourse((c) => ({
                            ...c,
                            resources: c.resources.map((r, i) =>
                              i === idx ? { ...r, url: e.target.value } : r
                            ),
                          }))
                        }
                        placeholder="https://..."
                        className="sq-input min-h-[38px] px-3 rounded-xl text-xs font-mono-num"
                      />
                      <select
                        value={res.resourceType}
                        onChange={(e) =>
                          updateDraftCourse((c) => ({
                            ...c,
                            resources: c.resources.map((r, i) =>
                              i === idx
                                ? { ...r, resourceType: e.target.value as CurriculumResourceType }
                                : r
                            ),
                          }))
                        }
                        className="sq-input min-h-[38px] px-3 rounded-xl text-xs"
                      >
                        <option value="official_docs">Official Docs</option>
                        <option value="syllabus_reference">Syllabus Reference</option>
                        <option value="article">Article</option>
                        <option value="video">Video</option>
                        <option value="tool">Tool</option>
                      </select>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={res.licenseName}
                          onChange={(e) =>
                            updateDraftCourse((c) => ({
                              ...c,
                              resources: c.resources.map((r, i) =>
                                i === idx ? { ...r, licenseName: e.target.value } : r
                              ),
                            }))
                          }
                          placeholder="License (e.g. PSF / CC BY-NC-SA)"
                          className="sq-input flex-1 min-h-[38px] px-3 rounded-xl text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateDraftCourse((c) => ({
                              ...c,
                              resources: c.resources.filter((_, i) => i !== idx),
                            }))
                          }
                          className="p-2 rounded-xl border border-white/10 text-rose-300 hover:border-rose-400/50"
                          aria-label="Remove resource"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={res.attribution}
                        onChange={(e) =>
                          updateDraftCourse((c) => ({
                            ...c,
                            resources: c.resources.map((r, i) =>
                              i === idx ? { ...r, attribution: e.target.value } : r
                            ),
                          }))
                        }
                        placeholder="Attribution note..."
                        className="sq-input md:col-span-2 min-h-[38px] px-3 rounded-xl text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Modules, Lessons, Exercises, Quizzes, Weekly Projects */}
          {activeTab === 'modules' && (
            <div className="grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] gap-6 items-start">
              {/* Left Sidebar: Modules & Lessons Navigator */}
              <aside className="sq-card rounded-2xl p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-bold text-[#F3F4F6]">
                    {t({ en: 'Modules & Lessons', ar: 'الأسابيع والدروس' })}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      const nextWeek = sortedModules.length + 1;
                      const created = makeEmptyModule(draftCourse.id, nextWeek, nextWeek);
                      updateDraftCourse((c) => ({
                        ...c,
                        modules: [...c.modules, created],
                      }));
                      setSelectedModuleId(created.id);
                      setSelectedLessonId(created.lessons[0].id);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-[#38BDF8]/45 bg-[#38BDF8]/10 text-[11px] font-semibold text-[#38BDF8] inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                    <span>{t({ en: 'Week', ar: 'أسبوع' })}</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {sortedModules.map((mod) => {
                    const isModActive = activeModule?.id === mod.id;
                    const modLessons = [...mod.lessons].sort((a, b) => a.orderIndex - b.orderIndex);
                    return (
                      <div
                        key={mod.id}
                        className={`rounded-2xl border p-2.5 space-y-1.5 ${
                          isModActive
                            ? 'border-[#8B5CF6]/55 bg-[#8B5CF6]/10'
                            : 'border-white/10 bg-[#080D1F]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedModuleId(mod.id);
                            if (modLessons[0]) setSelectedLessonId(modLessons[0].id);
                          }}
                          className="w-full text-start px-1.5 py-1"
                        >
                          <p className="font-mono-num text-[10px] font-bold text-[#38BDF8]">
                            Week {mod.weekNumber}
                          </p>
                          <p className="text-xs font-bold text-[#F3F4F6] line-clamp-1">
                            {mod.title}
                          </p>
                        </button>

                        <div className="space-y-1 ps-1">
                          {modLessons.map((les) => {
                            const isLesActive = activeLesson?.id === les.id;
                            return (
                              <button
                                key={les.id}
                                type="button"
                                onClick={() => {
                                  setSelectedModuleId(mod.id);
                                  setSelectedLessonId(les.id);
                                }}
                                className={`w-full text-start px-2.5 py-1.5 rounded-xl text-xs transition-colors ${
                                  isLesActive
                                    ? 'bg-[#B6F36A]/18 border border-[#B6F36A]/45 text-[#B6F36A] font-semibold'
                                    : 'text-[#D1D5DB] hover:bg-white/5'
                                }`}
                              >
                                {les.orderIndex}. {les.title}
                              </button>
                            );
                          })}

                          <button
                            type="button"
                            onClick={() => {
                              const nextOrder = modLessons.length + 1;
                              const prevLesson = modLessons[modLessons.length - 1] ?? null;
                              const created = makeEmptyLesson(
                                mod.id,
                                nextOrder,
                                prevLesson?.id ?? null
                              );
                              updateDraftCourse((c) => ({
                                ...c,
                                modules: c.modules.map((m) =>
                                  m.id === mod.id
                                    ? { ...m, lessons: [...m.lessons, created] }
                                    : m
                                ),
                              }));
                              setSelectedModuleId(mod.id);
                              setSelectedLessonId(created.id);
                            }}
                            className="w-full text-start px-2.5 py-1.5 rounded-xl text-[11px] font-medium text-[#38BDF8] hover:bg-white/5 inline-flex items-center gap-1"
                          >
                            <Plus className="w-3 h-3" aria-hidden="true" />
                            <span>{t({ en: 'Add Lesson', ar: 'إضافة درس' })}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </aside>

              {/* Right Panel: Active Module & Active Lesson Editors */}
              <div className="space-y-6 min-w-0">
                {activeModule && (
                  <div className="sq-card rounded-2xl p-5 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                      <h2 className="font-display text-base font-bold text-[#F3F4F6]">
                        {t({
                          en: `Week ${activeModule.weekNumber} Module Settings & Weekly Project`,
                          ar: `إعدادات الأسبوع ${activeModule.weekNumber} والمشروع العملي`,
                        })}
                      </h2>
                      {sortedModules.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            updateDraftCourse((c) => ({
                              ...c,
                              modules: c.modules.filter((m) => m.id !== activeModule.id),
                            }));
                            setSelectedModuleId('');
                          }}
                          className="text-xs text-rose-300 hover:text-rose-200 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t({ en: 'Remove Module', ar: 'حذف الوحدة' })}</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs text-[#9CA3AF]">Week #</label>
                        <input
                          type="number"
                          min={1}
                          value={activeModule.weekNumber}
                          onChange={(e) =>
                            updateActiveModule((m) => ({
                              ...m,
                              weekNumber: Math.max(1, Number(e.target.value) || 1),
                              orderIndex: Math.max(1, Number(e.target.value) || 1),
                            }))
                          }
                          className="sq-input w-full min-h-[38px] px-3 rounded-xl text-xs"
                        />
                      </div>
                      <div className="md:col-span-2 space-y-1">
                        <label className="text-xs text-[#9CA3AF]">Module Title</label>
                        <input
                          type="text"
                          value={activeModule.title}
                          onChange={(e) =>
                            updateActiveModule((m) => ({ ...m, title: e.target.value }))
                          }
                          className="sq-input w-full min-h-[38px] px-3 rounded-xl text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs text-[#9CA3AF]">Module Summary</label>
                        <textarea
                          rows={2}
                          value={activeModule.summary}
                          onChange={(e) =>
                            updateActiveModule((m) => ({ ...m, summary: e.target.value }))
                          }
                          className="sq-input w-full p-2.5 rounded-xl text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-[#9CA3AF]">
                          Weekly Objectives (one per line)
                        </label>
                        <textarea
                          rows={2}
                          value={joinLines(activeModule.learningObjectives)}
                          onChange={(e) =>
                            updateActiveModule((m) => ({
                              ...m,
                              learningObjectives: parseLines(e.target.value),
                            }))
                          }
                          className="sq-input w-full p-2.5 rounded-xl text-xs"
                        />
                      </div>
                    </div>

                    {/* Weekly Project Editor */}
                    <div className="rounded-2xl border border-white/10 bg-[#080D1F] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#B6F36A] inline-flex items-center gap-1.5">
                          <Folder className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Weekly / Capstone Project</span>
                        </span>
                        {!activeModule.project && (
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveModule((m) => ({
                                ...m,
                                project: {
                                  id: `proj-${m.id}`,
                                  title: `Week ${m.weekNumber} Project`,
                                  isCapstone: false,
                                  xpReward: 150,
                                  description: 'Practical implementation project.',
                                  deliverables: ['main.py'],
                                  starterFiles: { 'main.py': 'def main():\n    pass\n' },
                                  rubric: ['Working solution'],
                                },
                              }))
                            }
                            className="text-xs text-[#38BDF8] font-semibold"
                          >
                            + Enable Project
                          </button>
                        )}
                      </div>

                      {activeModule.project && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <input
                            type="text"
                            value={activeModule.project.title}
                            onChange={(e) =>
                              updateActiveModule((m) =>
                                m.project
                                  ? { ...m, project: { ...m.project, title: e.target.value } }
                                  : m
                              )
                            }
                            placeholder="Project Title"
                            className="sq-input md:col-span-2 min-h-[36px] px-3 rounded-xl text-xs"
                          />
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={10}
                              value={activeModule.project.xpReward}
                              onChange={(e) =>
                                updateActiveModule((m) =>
                                  m.project
                                    ? {
                                        ...m,
                                        project: {
                                          ...m.project,
                                          xpReward: Number(e.target.value) || 100,
                                        },
                                      }
                                    : m
                                )
                              }
                              className="sq-input w-20 min-h-[36px] px-2.5 rounded-xl text-xs"
                            />
                            <label className="text-[11px] text-[#FBBF24] inline-flex items-center gap-1">
                              <input
                                type="checkbox"
                                checked={activeModule.project.isCapstone}
                                onChange={(e) =>
                                  updateActiveModule((m) =>
                                    m.project
                                      ? {
                                          ...m,
                                          project: { ...m.project, isCapstone: e.target.checked },
                                        }
                                      : m
                                  )
                                }
                              />
                              <span>Capstone</span>
                            </label>
                          </div>
                          <textarea
                            rows={2}
                            value={activeModule.project.description}
                            onChange={(e) =>
                              updateActiveModule((m) =>
                                m.project
                                  ? {
                                      ...m,
                                      project: { ...m.project, description: e.target.value },
                                    }
                                  : m
                              )
                            }
                            placeholder="Project specification..."
                            className="sq-input md:col-span-3 p-2.5 rounded-xl text-xs"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Active Lesson Full Authoring Form */}
                {activeLesson && (
                  <div className="sq-card rounded-2xl p-5 sm:p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                      <h2 className="font-display text-lg font-bold text-[#F3F4F6] inline-flex items-center gap-2">
                        <Code2 className="w-5 h-5 text-[#38BDF8]" aria-hidden="true" />
                        <span>
                          Lesson Editor · #{activeLesson.orderIndex} {activeLesson.title}
                        </span>
                      </h2>

                      {sortedLessonsInModule.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            updateActiveModule((m) => ({
                              ...m,
                              lessons: m.lessons.filter((l) => l.id !== activeLesson.id),
                            }));
                            setSelectedLessonId('');
                          }}
                          className="text-xs text-rose-300 hover:text-rose-200 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t({ en: 'Delete Lesson', ar: 'حذف الدرس' })}</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div className="md:col-span-2 space-y-1">
                        <label className="text-xs text-[#9CA3AF]">Lesson Title</label>
                        <input
                          type="text"
                          value={activeLesson.title}
                          onChange={(e) =>
                            updateActiveLesson((l) => ({ ...l, title: e.target.value }))
                          }
                          className="sq-input w-full min-h-[38px] px-3 rounded-xl text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-[#9CA3AF]">Order Index</label>
                        <input
                          type="number"
                          min={1}
                          value={activeLesson.orderIndex}
                          onChange={(e) =>
                            updateActiveLesson((l) => ({
                              ...l,
                              orderIndex: Math.max(1, Number(e.target.value) || 1),
                            }))
                          }
                          className="sq-input w-full min-h-[38px] px-3 rounded-xl text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-[#9CA3AF]">XP Reward</label>
                        <input
                          type="number"
                          min={10}
                          value={activeLesson.xpReward}
                          onChange={(e) =>
                            updateActiveLesson((l) => ({
                              ...l,
                              xpReward: Math.max(10, Number(e.target.value) || 50),
                            }))
                          }
                          className="sq-input w-full min-h-[38px] px-3 rounded-xl text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs text-[#9CA3AF]">Prerequisite Lesson</label>
                        <select
                          value={activeLesson.prerequisiteLessonId ?? ''}
                          onChange={(e) =>
                            updateActiveLesson((l) => ({
                              ...l,
                              prerequisiteLessonId: e.target.value || null,
                            }))
                          }
                          className="sq-input w-full min-h-[38px] px-3 rounded-xl text-xs"
                        >
                          <option value="">None (Unlocked Immediately)</option>
                          {allLessonsInCourse
                            .filter((other) => other.id !== activeLesson.id)
                            .map((other) => (
                              <option key={other.id} value={other.id}>
                                W{other.weekNumber} · #{other.orderIndex} {other.title}
                              </option>
                            ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs text-[#9CA3AF]">Estimated Minutes</label>
                        <input
                          type="number"
                          min={5}
                          value={activeLesson.estimatedMinutes}
                          onChange={(e) =>
                            updateActiveLesson((l) => ({
                              ...l,
                              estimatedMinutes: Math.max(5, Number(e.target.value) || 30),
                            }))
                          }
                          className="sq-input w-full min-h-[38px] px-3 rounded-xl text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs text-[#9CA3AF]">
                        Lesson Learning Objectives (one per line)
                      </label>
                      <textarea
                        rows={3}
                        value={joinLines(activeLesson.learningObjectives)}
                        onChange={(e) =>
                          updateActiveLesson((l) => ({
                            ...l,
                            learningObjectives: parseLines(e.target.value),
                          }))
                        }
                        className="sq-input w-full p-3 rounded-xl text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs text-[#9CA3AF]">
                        Lesson Explanation Content (Markdown)
                      </label>
                      <textarea
                        rows={8}
                        value={activeLesson.contentMarkdown}
                        onChange={(e) =>
                          updateActiveLesson((l) => ({ ...l, contentMarkdown: e.target.value }))
                        }
                        className="sq-input w-full p-3 rounded-xl font-mono-num text-xs leading-6"
                      />
                    </div>

                    {/* Code Examples Editor */}
                    <div className="rounded-2xl border border-white/10 bg-[#080D1F] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#38BDF8]">Code Examples</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveLesson((l) => ({
                              ...l,
                              codeExamples: [
                                ...l.codeExamples,
                                {
                                  id: `ex-${Date.now().toString(36)}`,
                                  title: 'Example',
                                  language: 'python',
                                  code: 'print("Example")',
                                  explanation: 'Demonstrates the concept cleanly.',
                                },
                              ],
                            }))
                          }
                          className="text-xs text-[#38BDF8] font-semibold"
                        >
                          + Add Example
                        </button>
                      </div>

                      {activeLesson.codeExamples.map((ex, idx) => (
                        <div
                          key={ex.id}
                          className="rounded-xl border border-white/10 bg-[#050814] p-3 space-y-2"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={ex.title}
                              onChange={(e) =>
                                updateActiveLesson((l) => ({
                                  ...l,
                                  codeExamples: l.codeExamples.map((item, i) =>
                                    i === idx ? { ...item, title: e.target.value } : item
                                  ),
                                }))
                              }
                              className="sq-input flex-1 min-h-[34px] px-2.5 rounded-lg text-xs"
                              placeholder="Example Title"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateActiveLesson((l) => ({
                                  ...l,
                                  codeExamples: l.codeExamples.filter((_, i) => i !== idx),
                                }))
                              }
                              className="p-1.5 text-rose-300"
                              aria-label="Remove example"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                          <textarea
                            dir="ltr"
                            rows={4}
                            value={ex.code}
                            onChange={(e) =>
                              updateActiveLesson((l) => ({
                                ...l,
                                codeExamples: l.codeExamples.map((item, i) =>
                                  i === idx ? { ...item, code: e.target.value } : item
                                ),
                              }))
                            }
                            className="sq-input w-full p-2.5 rounded-lg font-mono-num text-xs"
                          />
                          <input
                            type="text"
                            value={ex.explanation}
                            onChange={(e) =>
                              updateActiveLesson((l) => ({
                                ...l,
                                codeExamples: l.codeExamples.map((item, i) =>
                                  i === idx ? { ...item, explanation: e.target.value } : item
                                ),
                              }))
                            }
                            className="sq-input w-full min-h-[34px] px-2.5 rounded-lg text-xs"
                            placeholder="Explanation..."
                          />
                        </div>
                      ))}
                    </div>

                    {/* Coding Exercise Editor */}
                    <div className="rounded-2xl border border-white/10 bg-[#080D1F] p-4 space-y-3">
                      <span className="text-xs font-bold text-[#B6F36A]">
                        Coding Exercise & Starter Code
                      </span>
                      <input
                        type="text"
                        value={activeLesson.exercise.title}
                        onChange={(e) =>
                          updateActiveLesson((l) => ({
                            ...l,
                            exercise: { ...l.exercise, title: e.target.value },
                          }))
                        }
                        placeholder="Exercise Title"
                        className="sq-input w-full min-h-[36px] px-3 rounded-xl text-xs"
                      />
                      <textarea
                        rows={2}
                        value={activeLesson.exercise.prompt}
                        onChange={(e) =>
                          updateActiveLesson((l) => ({
                            ...l,
                            exercise: { ...l.exercise, prompt: e.target.value },
                          }))
                        }
                        placeholder="Exercise Prompt"
                        className="sq-input w-full p-2.5 rounded-xl text-xs"
                      />
                      <textarea
                        dir="ltr"
                        rows={5}
                        value={activeLesson.exercise.starterCode}
                        onChange={(e) =>
                          updateActiveLesson((l) => ({
                            ...l,
                            exercise: { ...l.exercise, starterCode: e.target.value },
                          }))
                        }
                        placeholder="Starter Code..."
                        className="sq-input w-full p-2.5 rounded-xl font-mono-num text-xs"
                      />
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <textarea
                          rows={3}
                          value={joinLines(activeLesson.exercise.hints)}
                          onChange={(e) =>
                            updateActiveLesson((l) => ({
                              ...l,
                              exercise: { ...l.exercise, hints: parseLines(e.target.value) },
                            }))
                          }
                          placeholder="Hints (one per line)"
                          className="sq-input w-full p-2.5 rounded-xl text-xs"
                        />
                        <textarea
                          rows={3}
                          value={joinLines(activeLesson.exercise.rubric)}
                          onChange={(e) =>
                            updateActiveLesson((l) => ({
                              ...l,
                              exercise: { ...l.exercise, rubric: parseLines(e.target.value) },
                            }))
                          }
                          placeholder="Rubric criteria (one per line)"
                          className="sq-input w-full p-2.5 rounded-xl text-xs"
                        />
                      </div>
                    </div>

                    {/* Lesson Quiz Editor */}
                    <div className="rounded-2xl border border-white/10 bg-[#080D1F] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#C4B5FD]">
                          Lesson Quiz Questions ({activeLesson.quiz.questions.length})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveLesson((l) => ({
                              ...l,
                              quiz: {
                                ...l.quiz,
                                questions: [
                                  ...l.quiz.questions,
                                  {
                                    id: `q-${Date.now().toString(36)}`,
                                    prompt: 'New quiz question?',
                                    options: ['Option A', 'Option B', 'Option C', 'Option D'],
                                    correctIndex: 0,
                                    explanation: 'Explain why Option A is right.',
                                  },
                                ],
                              },
                            }))
                          }
                          className="text-xs text-[#38BDF8] font-semibold"
                        >
                          + Add Question
                        </button>
                      </div>

                      {activeLesson.quiz.questions.map((q: CurriculumQuizQuestion, qIdx) => (
                        <div
                          key={q.id}
                          className="rounded-xl border border-white/10 bg-[#050814] p-3 space-y-2"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={q.prompt}
                              onChange={(e) =>
                                updateActiveLesson((l) => ({
                                  ...l,
                                  quiz: {
                                    ...l.quiz,
                                    questions: l.quiz.questions.map((item, i) =>
                                      i === qIdx ? { ...item, prompt: e.target.value } : item
                                    ),
                                  },
                                }))
                              }
                              className="sq-input flex-1 min-h-[34px] px-2.5 rounded-lg text-xs"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateActiveLesson((l) => ({
                                  ...l,
                                  quiz: {
                                    ...l.quiz,
                                    questions: l.quiz.questions.filter((_, i) => i !== qIdx),
                                  },
                                }))
                              }
                              className="p-1.5 text-rose-300"
                              aria-label="Delete question"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt, oIdx) => (
                              <div key={oIdx} className="flex items-center gap-1.5">
                                <input
                                  type="radio"
                                  name={`correct-${q.id}`}
                                  checked={q.correctIndex === oIdx}
                                  onChange={() =>
                                    updateActiveLesson((l) => ({
                                      ...l,
                                      quiz: {
                                        ...l.quiz,
                                        questions: l.quiz.questions.map((item, i) =>
                                          i === qIdx ? { ...item, correctIndex: oIdx } : item
                                        ),
                                      },
                                    }))
                                  }
                                  aria-label={`Correct option ${oIdx + 1}`}
                                />
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={(e) =>
                                    updateActiveLesson((l) => ({
                                      ...l,
                                      quiz: {
                                        ...l.quiz,
                                        questions: l.quiz.questions.map((item, i) =>
                                          i === qIdx
                                            ? {
                                                ...item,
                                                options: item.options.map((o, oi) =>
                                                  oi === oIdx ? e.target.value : o
                                                ),
                                              }
                                            : item
                                        ),
                                      },
                                    }))
                                  }
                                  className="sq-input flex-1 min-h-[32px] px-2 rounded-lg text-xs"
                                />
                              </div>
                            ))}
                          </div>

                          <input
                            type="text"
                            value={q.explanation}
                            onChange={(e) =>
                              updateActiveLesson((l) => ({
                                ...l,
                                quiz: {
                                  ...l.quiz,
                                  questions: l.quiz.questions.map((item, i) =>
                                    i === qIdx ? { ...item, explanation: e.target.value } : item
                                  ),
                                },
                              }))
                            }
                            placeholder="Explanation shown after answering..."
                            className="sq-input w-full min-h-[32px] px-2.5 rounded-lg text-xs"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 3: Final Assessment Quiz */}
          {activeTab === 'final_exam' && (
            <div className="sq-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-[#F3F4F6]">
                  {t({ en: 'Final Course Assessment', ar: 'الاختبار النهائي للدورة' })}
                </h2>

                {!draftCourse.finalAssessmentQuiz && (
                  <button
                    type="button"
                    onClick={() =>
                      updateDraftCourse((c) => ({
                        ...c,
                        finalAssessmentQuiz: {
                          id: `final-${c.id}`,
                          title: `${c.title} Final Exam`,
                          passingScore: 70,
                          questions: [],
                        },
                      }))
                    }
                    className="sq-btn-primary px-4 py-2 rounded-xl text-xs font-semibold text-white"
                  >
                    + Initialize Final Assessment
                  </button>
                )}
              </div>

              {draftCourse.finalAssessmentQuiz && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={draftCourse.finalAssessmentQuiz.title}
                      onChange={(e) =>
                        updateDraftCourse((c) =>
                          c.finalAssessmentQuiz
                            ? {
                                ...c,
                                finalAssessmentQuiz: {
                                  ...c.finalAssessmentQuiz,
                                  title: e.target.value,
                                },
                              }
                            : c
                        )
                      }
                      className="sq-input sm:col-span-2 min-h-[38px] px-3 rounded-xl text-xs"
                    />
                    <input
                      type="number"
                      min={50}
                      max={100}
                      value={draftCourse.finalAssessmentQuiz.passingScore}
                      onChange={(e) =>
                        updateDraftCourse((c) =>
                          c.finalAssessmentQuiz
                            ? {
                                ...c,
                                finalAssessmentQuiz: {
                                  ...c.finalAssessmentQuiz,
                                  passingScore: Number(e.target.value) || 70,
                                },
                              }
                            : c
                        )
                      }
                      className="sq-input min-h-[38px] px-3 rounded-xl text-xs"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      updateDraftCourse((c) =>
                        c.finalAssessmentQuiz
                          ? {
                              ...c,
                              finalAssessmentQuiz: {
                                ...c.finalAssessmentQuiz,
                                questions: [
                                  ...c.finalAssessmentQuiz.questions,
                                  {
                                    id: `fq-${Date.now().toString(36)}`,
                                    prompt: 'Final assessment question?',
                                    options: ['Option A', 'Option B', 'Option C', 'Option D'],
                                    correctIndex: 0,
                                    explanation: 'Explanation for correct option.',
                                  },
                                ],
                              },
                            }
                          : c
                      )
                    }
                    className="px-3.5 py-1.5 rounded-xl border border-[#38BDF8]/45 bg-[#38BDF8]/10 text-xs font-semibold text-[#38BDF8]"
                  >
                    + Add Final Exam Question
                  </button>

                  {draftCourse.finalAssessmentQuiz.questions.map((fq, qIdx) => (
                    <div
                      key={fq.id}
                      className="rounded-xl border border-white/10 bg-[#080D1F] p-3.5 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={fq.prompt}
                          onChange={(e) =>
                            updateDraftCourse((c) =>
                              c.finalAssessmentQuiz
                                ? {
                                    ...c,
                                    finalAssessmentQuiz: {
                                      ...c.finalAssessmentQuiz,
                                      questions: c.finalAssessmentQuiz.questions.map((q, i) =>
                                        i === qIdx ? { ...q, prompt: e.target.value } : q
                                      ),
                                    },
                                  }
                                : c
                            )
                          }
                          className="sq-input flex-1 min-h-[34px] px-2.5 rounded-lg text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateDraftCourse((c) =>
                              c.finalAssessmentQuiz
                                ? {
                                    ...c,
                                    finalAssessmentQuiz: {
                                      ...c.finalAssessmentQuiz,
                                      questions: c.finalAssessmentQuiz.questions.filter(
                                        (_, i) => i !== qIdx
                                      ),
                                    },
                                  }
                                : c
                            )
                          }
                          className="p-1.5 text-rose-300"
                          aria-label="Delete final question"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {fq.options.map((opt, oIdx) => (
                          <div key={oIdx} className="flex items-center gap-1.5">
                            <input
                              type="radio"
                              name={`final-q-${fq.id}`}
                              checked={fq.correctIndex === oIdx}
                              onChange={() =>
                                updateDraftCourse((c) =>
                                  c.finalAssessmentQuiz
                                    ? {
                                        ...c,
                                        finalAssessmentQuiz: {
                                          ...c.finalAssessmentQuiz,
                                          questions: c.finalAssessmentQuiz.questions.map(
                                            (q, i) =>
                                              i === qIdx ? { ...q, correctIndex: oIdx } : q
                                          ),
                                        },
                                      }
                                    : c
                                )
                              }
                            />
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) =>
                                updateDraftCourse((c) =>
                                  c.finalAssessmentQuiz
                                    ? {
                                        ...c,
                                        finalAssessmentQuiz: {
                                          ...c.finalAssessmentQuiz,
                                          questions: c.finalAssessmentQuiz.questions.map(
                                            (q, i) =>
                                              i === qIdx
                                                ? {
                                                    ...q,
                                                    options: q.options.map((o, oi) =>
                                                      oi === oIdx ? e.target.value : o
                                                    ),
                                                  }
                                                : q
                                          ),
                                        },
                                      }
                                    : c
                                )
                              }
                              className="sq-input flex-1 min-h-[32px] px-2 rounded-lg text-xs"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 4: Version History */}
          {activeTab === 'versions' && (
            <div className="sq-card rounded-2xl p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#F3F4F6]">
                {t({ en: 'Published Curriculum Versions', ar: 'سجل إصدارات المنهج المنشورة' })}
              </h2>

              {versions.length === 0 ? (
                <p className="text-xs text-[#9CA3AF]">
                  {t({
                    en: 'Publish an update above to capture your first version snapshot.',
                    ar: 'انشر تحديثاً لإصدار أول نسخة محفوظة في السجل.',
                  })}
                </p>
              ) : (
                <div className="space-y-3">
                  {versions.map((ver) => (
                    <div
                      key={ver.id}
                      className="rounded-2xl border border-white/10 bg-[#080D1F] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num text-xs font-bold px-2.5 py-0.5 rounded bg-[#B6F36A]/15 text-[#B6F36A]">
                            v{ver.versionTag}
                          </span>
                          <span className="text-xs text-[#9CA3AF]">
                            by {ver.publishedBy} · {new Date(ver.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-[#E5E7EB]">{ver.changelog}</p>
                      </div>

                      {ver.snapshotJson && (
                        <button
                          type="button"
                          onClick={() => void handleRestoreVersion(ver.id)}
                          className="min-h-[36px] px-3.5 py-1.5 rounded-xl border border-[#38BDF8]/45 bg-[#38BDF8]/10 hover:bg-[#38BDF8]/20 text-xs font-semibold text-[#38BDF8] inline-flex items-center gap-1.5 shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t({ en: 'Restore Snapshot', ar: 'استرجاع هذه النسخة' })}</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
