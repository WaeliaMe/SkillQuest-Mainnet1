import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  INITIAL_CURRICULUM_VERSIONS,
  PYTHON_FOUNDATIONS_COURSE,
} from '../src/data/pythonPilotCourse.ts';
import type {
  CurriculumCourse,
  CurriculumLearningResource,
  CurriculumLesson,
  CurriculumModule,
  CurriculumQuiz,
  CurriculumVersionSnapshot,
  StudentCurriculumProgressBundle,
  StudentLessonProgress,
  StudentProjectSubmission,
  StudentQuizAttempt,
} from '../src/types/skillquest.ts';

function resolveCurriculumDir(): string {
  const primary = path.resolve(process.cwd(), '.data', 'curriculum');
  try {
    fs.mkdirSync(primary, { recursive: true });
    return primary;
  } catch {
    const tmpDir = path.resolve('/tmp', 'skillquest-curriculum');
    fs.mkdirSync(tmpDir, { recursive: true });
    return tmpDir;
  }
}

function resolveProgressDir(): string {
  const dir = path.join(resolveCurriculumDir(), 'progress');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function atomicWriteJson(filePath: string, data: unknown): void {
  const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function sanitizeExternalHttpUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function slugifyTitle(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return slug || `course-${Date.now()}`;
}

function normalizeQuiz(raw: CurriculumQuiz | null | undefined, fallbackId: string): CurriculumQuiz {
  const qList = Array.isArray(raw?.questions) ? raw!.questions : [];
  return {
    id: typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : fallbackId,
    title: typeof raw?.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Lesson Quick Check',
    passingScore:
      typeof raw?.passingScore === 'number' && Number.isFinite(raw.passingScore)
        ? Math.max(0, Math.min(100, Math.round(raw.passingScore)))
        : 70,
    questions: qList
      .filter((q) => q && typeof q.prompt === 'string' && q.prompt.trim().length > 0)
      .map((q, idx) => {
        const opts = Array.isArray(q.options)
          ? q.options.map((o) => String(o ?? '').trim()).filter(Boolean)
          : [];
        const safeOpts = opts.length >= 2 ? opts : ['Option A', 'Option B'];
        const rawIdx = typeof q.correctIndex === 'number' ? Math.round(q.correctIndex) : 0;
        const safeIdx = Math.max(0, Math.min(safeOpts.length - 1, rawIdx));
        return {
          id: typeof q.id === 'string' && q.id.trim() ? q.id.trim() : `${fallbackId}-q-${idx + 1}`,
          prompt: q.prompt.trim(),
          options: safeOpts,
          correctIndex: safeIdx,
          explanation: typeof q.explanation === 'string' ? q.explanation.trim() : '',
        };
      }),
  };
}

export function sanitizeCourseInput(
  input: Partial<CurriculumCourse>,
  existingCourse?: CurriculumCourse
): CurriculumCourse {
  const now = new Date().toISOString();
  const id =
    typeof input.id === 'string' && input.id.trim()
      ? input.id.trim().replace(/[^a-zA-Z0-9_-]/g, '-')
      : existingCourse?.id || `course-${crypto.randomUUID().slice(0, 8)}`;

  const title =
    typeof input.title === 'string' && input.title.trim()
      ? input.title.trim().slice(0, 160)
      : existingCourse?.title || 'Untitled Course';

  const status = input.status === 'published' ? 'published' : 'draft';
  const level =
    input.level === 'Intermediate' || input.level === 'Advanced' ? input.level : 'Beginner';

  const rawModules = Array.isArray(input.modules)
    ? input.modules
    : existingCourse?.modules ?? [];

  const modules: CurriculumModule[] = rawModules.map((mod, mIdx) => {
    const modId =
      typeof mod.id === 'string' && mod.id.trim()
        ? mod.id.trim()
        : `${id}-mod-${mIdx + 1}`;
    const rawLessons = Array.isArray(mod.lessons) ? mod.lessons : [];
    const lessons: CurriculumLesson[] = rawLessons.map((les, lIdx) => {
      const lesId =
        typeof les.id === 'string' && les.id.trim()
          ? les.id.trim()
          : `${modId}-les-${lIdx + 1}`;
      return {
        id: lesId,
        moduleId: modId,
        orderIndex:
          typeof les.orderIndex === 'number' && Number.isFinite(les.orderIndex) && les.orderIndex > 0
            ? Math.round(les.orderIndex)
            : lIdx + 1,
        title: typeof les.title === 'string' && les.title.trim() ? les.title.trim() : `Lesson ${lIdx + 1}`,
        estimatedMinutes:
          typeof les.estimatedMinutes === 'number' && les.estimatedMinutes > 0
            ? Math.round(les.estimatedMinutes)
            : 25,
        xpReward:
          typeof les.xpReward === 'number' && les.xpReward >= 0
            ? Math.round(les.xpReward)
            : 60,
        prerequisiteLessonId:
          typeof les.prerequisiteLessonId === 'string' && les.prerequisiteLessonId.trim()
            ? les.prerequisiteLessonId.trim()
            : null,
        learningObjectives: Array.isArray(les.learningObjectives)
          ? les.learningObjectives.map((o) => String(o).trim()).filter(Boolean)
          : [],
        contentMarkdown: typeof les.contentMarkdown === 'string' ? les.contentMarkdown : '',
        codeExamples: Array.isArray(les.codeExamples)
          ? les.codeExamples.map((ex, exIdx) => ({
              id: typeof ex.id === 'string' && ex.id.trim() ? ex.id.trim() : `${lesId}-ex-${exIdx + 1}`,
              title: typeof ex.title === 'string' ? ex.title.trim() : `Example ${exIdx + 1}`,
              language: typeof ex.language === 'string' && ex.language.trim() ? ex.language.trim() : 'python',
              code: typeof ex.code === 'string' ? ex.code : '',
              explanation: typeof ex.explanation === 'string' ? ex.explanation.trim() : '',
            }))
          : [],
        exercise: {
          id:
            typeof les.exercise?.id === 'string' && les.exercise.id.trim()
              ? les.exercise.id.trim()
              : `${lesId}-exe`,
          title:
            typeof les.exercise?.title === 'string' && les.exercise.title.trim()
              ? les.exercise.title.trim()
              : 'Practical Coding Exercise',
          prompt: typeof les.exercise?.prompt === 'string' ? les.exercise.prompt.trim() : '',
          starterCode: typeof les.exercise?.starterCode === 'string' ? les.exercise.starterCode : '',
          expectedBehavior:
            typeof les.exercise?.expectedBehavior === 'string'
              ? les.exercise.expectedBehavior.trim()
              : '',
          hints: Array.isArray(les.exercise?.hints)
            ? les.exercise.hints.map((h) => String(h).trim()).filter(Boolean)
            : [],
          rubric: Array.isArray(les.exercise?.rubric)
            ? les.exercise.rubric.map((r) => String(r).trim()).filter(Boolean)
            : [],
        },
        quiz: normalizeQuiz(les.quiz, `${lesId}-quiz`),
      };
    });

    lessons.sort((a, b) => a.orderIndex - b.orderIndex);

    return {
      id: modId,
      courseId: id,
      weekNumber:
        typeof mod.weekNumber === 'number' && mod.weekNumber > 0
          ? Math.round(mod.weekNumber)
          : mIdx + 1,
      orderIndex:
        typeof mod.orderIndex === 'number' && mod.orderIndex > 0
          ? Math.round(mod.orderIndex)
          : mIdx + 1,
      title: typeof mod.title === 'string' && mod.title.trim() ? mod.title.trim() : `Week ${mIdx + 1}`,
      summary: typeof mod.summary === 'string' ? mod.summary.trim() : '',
      learningObjectives: Array.isArray(mod.learningObjectives)
        ? mod.learningObjectives.map((o) => String(o).trim()).filter(Boolean)
        : [],
      lessons,
      project: mod.project
        ? {
            id:
              typeof mod.project.id === 'string' && mod.project.id.trim()
                ? mod.project.id.trim()
                : `${modId}-proj`,
            title:
              typeof mod.project.title === 'string' && mod.project.title.trim()
                ? mod.project.title.trim()
                : `Week ${mIdx + 1} Project`,
            isCapstone: Boolean(mod.project.isCapstone),
            xpReward:
              typeof mod.project.xpReward === 'number' && mod.project.xpReward >= 0
                ? Math.round(mod.project.xpReward)
                : 120,
            description: typeof mod.project.description === 'string' ? mod.project.description.trim() : '',
            deliverables: Array.isArray(mod.project.deliverables)
              ? mod.project.deliverables.map((d) => String(d).trim()).filter(Boolean)
              : [],
            starterFiles:
              mod.project.starterFiles && typeof mod.project.starterFiles === 'object'
                ? mod.project.starterFiles
                : {},
            rubric: Array.isArray(mod.project.rubric)
              ? mod.project.rubric.map((r) => String(r).trim()).filter(Boolean)
              : [],
          }
        : null,
    };
  });

  modules.sort((a, b) => a.orderIndex - b.orderIndex);

  const rawResources = Array.isArray(input.resources)
    ? input.resources
    : existingCourse?.resources ?? [];

  const resources: CurriculumLearningResource[] = rawResources
    .map((res, rIdx) => {
      const safeUrl = sanitizeExternalHttpUrl(res.url);
      if (!safeUrl || typeof res.title !== 'string' || !res.title.trim()) return null;
      return {
        id: typeof res.id === 'string' && res.id.trim() ? res.id.trim() : `${id}-res-${rIdx + 1}`,
        title: res.title.trim(),
        url: safeUrl,
        resourceType:
          res.resourceType === 'official_docs' ||
          res.resourceType === 'syllabus_reference' ||
          res.resourceType === 'video' ||
          res.resourceType === 'tool'
            ? res.resourceType
            : 'article',
        licenseName: typeof res.licenseName === 'string' ? res.licenseName.trim() : '',
        attribution: typeof res.attribution === 'string' ? res.attribution.trim() : '',
      };
    })
    .filter((r): r is CurriculumLearningResource => Boolean(r));

  const officialRef = sanitizeExternalHttpUrl(
    input.officialReferenceUrl ?? existingCourse?.officialReferenceUrl
  );

  return {
    id,
    slug:
      typeof input.slug === 'string' && input.slug.trim()
        ? slugifyTitle(input.slug)
        : existingCourse?.slug || slugifyTitle(title),
    title,
    subtitle:
      typeof input.subtitle === 'string'
        ? input.subtitle.trim().slice(0, 280)
        : existingCourse?.subtitle || '',
    description:
      typeof input.description === 'string'
        ? input.description.trim()
        : existingCourse?.description || '',
    categoryId: input.categoryId || existingCourse?.categoryId || 'programming-software',
    level,
    durationWeeks:
      typeof input.durationWeeks === 'number' && input.durationWeeks > 0
        ? Math.round(input.durationWeeks)
        : Math.max(1, modules.length || existingCourse?.durationWeeks || 1),
    estimatedHours:
      typeof input.estimatedHours === 'number' && input.estimatedHours > 0
        ? Math.round(input.estimatedHours)
        : existingCourse?.estimatedHours || 12,
    status,
    currentVersion:
      typeof input.currentVersion === 'string' && input.currentVersion.trim()
        ? input.currentVersion.trim()
        : existingCourse?.currentVersion || '1.0.0',
    authorHandle: 'waeliame',
    isFreePreviewCourse:
      typeof input.isFreePreviewCourse === 'boolean'
        ? input.isFreePreviewCourse
        : Boolean(existingCourse?.isFreePreviewCourse),
    officialReferenceUrl: officialRef || undefined,
    attributionNotice:
      typeof input.attributionNotice === 'string'
        ? input.attributionNotice.trim()
        : existingCourse?.attributionNotice,
    certificateTitle:
      typeof input.certificateTitle === 'string'
        ? input.certificateTitle.trim()
        : existingCourse?.certificateTitle,
    modules,
    finalAssessmentQuiz: input.finalAssessmentQuiz
      ? normalizeQuiz(input.finalAssessmentQuiz, `${id}-final-quiz`)
      : existingCourse?.finalAssessmentQuiz ?? null,
    resources,
    createdAt: existingCourse?.createdAt || now,
    updatedAt: now,
    publishedAt:
      status === 'published'
        ? existingCourse?.publishedAt || now
        : existingCourse?.publishedAt ?? null,
  };
}

interface CurriculumDbFile {
  courses: CurriculumCourse[];
  versions: Record<string, CurriculumVersionSnapshot[]>;
}

function readCurriculumDb(): CurriculumDbFile {
  const filePath = path.join(resolveCurriculumDir(), 'courses.json');
  if (!fs.existsSync(filePath)) {
    const initial: CurriculumDbFile = {
      courses: [PYTHON_FOUNDATIONS_COURSE],
      versions: INITIAL_CURRICULUM_VERSIONS,
    };
    atomicWriteJson(filePath, initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<CurriculumDbFile>;
    const courses = Array.isArray(parsed.courses) && parsed.courses.length > 0
      ? parsed.courses
      : [PYTHON_FOUNDATIONS_COURSE];
    const versions =
      parsed.versions && typeof parsed.versions === 'object'
        ? parsed.versions
        : INITIAL_CURRICULUM_VERSIONS;
    return { courses, versions };
  } catch {
    return {
      courses: [PYTHON_FOUNDATIONS_COURSE],
      versions: INITIAL_CURRICULUM_VERSIONS,
    };
  }
}

function writeCurriculumDb(db: CurriculumDbFile): void {
  const filePath = path.join(resolveCurriculumDir(), 'courses.json');
  atomicWriteJson(filePath, db);
}

export function listCoursesFromStore(includeDrafts: boolean): CurriculumCourse[] {
  const db = readCurriculumDb();
  if (includeDrafts) return db.courses;
  return db.courses.filter((c) => c.status === 'published');
}

export function getCourseByIdFromStore(
  courseId: string,
  includeDrafts: boolean
): CurriculumCourse | null {
  const db = readCurriculumDb();
  const found = db.courses.find((c) => c.id === courseId || c.slug === courseId) ?? null;
  if (!found) return null;
  if (!includeDrafts && found.status !== 'published') return null;
  return found;
}

export function saveCourseInStore(
  input: Partial<CurriculumCourse>,
  isNew = false
): CurriculumCourse {
  const db = readCurriculumDb();
  const existingIdx = isNew
    ? -1
    : db.courses.findIndex((c) => c.id === input.id);
  const existing = existingIdx >= 0 ? db.courses[existingIdx] : undefined;
  const sanitized = sanitizeCourseInput(input, existing);

  if (existingIdx >= 0) {
    db.courses[existingIdx] = sanitized;
  } else {
    db.courses.unshift(sanitized);
  }
  if (!db.versions[sanitized.id]) {
    db.versions[sanitized.id] = [
      {
        id: `ver-${crypto.randomUUID().slice(0, 8)}`,
        courseId: sanitized.id,
        versionTag: sanitized.currentVersion,
        changelog: isNew ? 'Initial curriculum creation by @waeliame' : 'Course snapshot initialized',
        publishedBy: 'waeliame',
        snapshotJson: sanitized,
        createdAt: new Date().toISOString(),
      },
    ];
  }
  writeCurriculumDb(db);
  void mirrorCourseSummaryToSupabase(sanitized);
  return sanitized;
}

export function publishOrUnpublishCourseInStore(
  courseId: string,
  nextStatus: 'published' | 'draft',
  versionTag?: string,
  changelog?: string
): { course: CurriculumCourse; version?: CurriculumVersionSnapshot } | null {
  const db = readCurriculumDb();
  const idx = db.courses.findIndex((c) => c.id === courseId);
  if (idx < 0) return null;

  const existing = db.courses[idx];
  const now = new Date().toISOString();
  const nextVersion =
    typeof versionTag === 'string' && versionTag.trim()
      ? versionTag.trim()
      : existing.currentVersion;

  const updated: CurriculumCourse = {
    ...existing,
    status: nextStatus,
    currentVersion: nextVersion,
    updatedAt: now,
    publishedAt: nextStatus === 'published' ? now : existing.publishedAt ?? null,
  };
  db.courses[idx] = updated;

  let versionRecord: CurriculumVersionSnapshot | undefined;
  if (nextStatus === 'published' || (changelog && changelog.trim())) {
    versionRecord = {
      id: `ver-${crypto.randomUUID().slice(0, 8)}`,
      courseId,
      versionTag: nextVersion,
      changelog:
        (changelog && changelog.trim()) ||
        (nextStatus === 'published'
          ? `Published v${nextVersion} by @waeliame`
          : `Saved draft snapshot v${nextVersion}`),
      publishedBy: 'waeliame',
      snapshotJson: updated,
      createdAt: now,
    };
    const list = db.versions[courseId] || [];
    db.versions[courseId] = [versionRecord, ...list].slice(0, 30);
  }

  writeCurriculumDb(db);
  void mirrorCourseSummaryToSupabase(updated);
  return { course: updated, version: versionRecord };
}

export function deleteCourseFromStore(courseId: string): boolean {
  const db = readCurriculumDb();
  const prevLen = db.courses.length;
  db.courses = db.courses.filter((c) => c.id !== courseId);
  if (db.courses.length === prevLen) return false;
  delete db.versions[courseId];
  writeCurriculumDb(db);
  return true;
}

export function listCourseVersionsFromStore(courseId: string): CurriculumVersionSnapshot[] {
  const db = readCurriculumDb();
  return db.versions[courseId] || [];
}

export function restoreCourseVersionFromStore(
  courseId: string,
  versionId: string
): CurriculumCourse | null {
  const db = readCurriculumDb();
  const versions = db.versions[courseId] || [];
  const target = versions.find((v) => v.id === versionId);
  if (!target?.snapshotJson) return null;

  const idx = db.courses.findIndex((c) => c.id === courseId);
  const restored: CurriculumCourse = {
    ...target.snapshotJson,
    currentVersion: target.versionTag,
    updatedAt: new Date().toISOString(),
  };
  if (idx >= 0) {
    db.courses[idx] = restored;
  } else {
    db.courses.unshift(restored);
  }
  writeCurriculumDb(db);
  void mirrorCourseSummaryToSupabase(restored);
  return restored;
}

// ============================================================================
// STUDENT CURRICULUM PROGRESS PERSISTENCE
// ============================================================================

function safeStudentFilename(studentKey: string): string {
  return studentKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'guest';
}

function emptyProgressBundle(): StudentCurriculumProgressBundle {
  return {
    enrollments: {},
    lessonProgress: {},
    quizAttempts: [],
    projectSubmissions: {},
  };
}

export function readStudentProgressFromStore(
  studentKey: string
): StudentCurriculumProgressBundle {
  const filePath = path.join(resolveProgressDir(), `${safeStudentFilename(studentKey)}.json`);
  if (!fs.existsSync(filePath)) {
    return emptyProgressBundle();
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<StudentCurriculumProgressBundle>;
    return {
      enrollments: parsed.enrollments && typeof parsed.enrollments === 'object' ? parsed.enrollments : {},
      lessonProgress:
        parsed.lessonProgress && typeof parsed.lessonProgress === 'object' ? parsed.lessonProgress : {},
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
      projectSubmissions:
        parsed.projectSubmissions && typeof parsed.projectSubmissions === 'object'
          ? parsed.projectSubmissions
          : {},
    };
  } catch {
    return emptyProgressBundle();
  }
}

function recomputeEnrollmentProgress(
  bundle: StudentCurriculumProgressBundle,
  courseId: string
): void {
  const course = getCourseByIdFromStore(courseId, true);
  if (!course) return;
  const allLessonIds = course.modules.flatMap((m) => m.lessons.map((l) => l.id));
  if (allLessonIds.length === 0) return;

  const doneCount = allLessonIds.filter(
    (lid) => bundle.lessonProgress[lid]?.status === 'completed'
  ).length;
  const progressPercent = Math.round((doneCount / allLessonIds.length) * 100);
  const existing = bundle.enrollments[courseId] || {
    courseId,
    enrolledAt: new Date().toISOString(),
    lastAccessedLessonId: allLessonIds[0] || null,
    completedAt: null,
    progressPercent: 0,
  };
  bundle.enrollments[courseId] = {
    ...existing,
    progressPercent,
    completedAt: progressPercent >= 100 ? existing.completedAt || new Date().toISOString() : null,
  };
}

export function writeStudentEnrollmentInStore(
  studentKey: string,
  courseId: string,
  lastAccessedLessonId?: string | null
): StudentCurriculumProgressBundle {
  const bundle = readStudentProgressFromStore(studentKey);
  const now = new Date().toISOString();
  const existing = bundle.enrollments[courseId];
  bundle.enrollments[courseId] = {
    courseId,
    enrolledAt: existing?.enrolledAt || now,
    lastAccessedLessonId:
      lastAccessedLessonId !== undefined
        ? lastAccessedLessonId
        : existing?.lastAccessedLessonId ?? null,
    completedAt: existing?.completedAt ?? null,
    progressPercent: existing?.progressPercent ?? 0,
  };
  recomputeEnrollmentProgress(bundle, courseId);
  const filePath = path.join(resolveProgressDir(), `${safeStudentFilename(studentKey)}.json`);
  atomicWriteJson(filePath, bundle);
  return bundle;
}

export function upsertLessonProgressInStore(
  studentKey: string,
  input: StudentLessonProgress
): StudentCurriculumProgressBundle {
  const bundle = readStudentProgressFromStore(studentKey);
  const prev = bundle.lessonProgress[input.lessonId];
  const merged: StudentLessonProgress = {
    lessonId: input.lessonId,
    courseId: input.courseId,
    status:
      prev?.status === 'completed' || input.status === 'completed'
        ? 'completed'
        : input.status,
    exerciseSubmittedCode:
      input.exerciseSubmittedCode !== undefined
        ? input.exerciseSubmittedCode
        : prev?.exerciseSubmittedCode,
    exerciseFeedback:
      input.exerciseFeedback !== undefined ? input.exerciseFeedback : prev?.exerciseFeedback,
    exerciseScore:
      typeof input.exerciseScore === 'number'
        ? Math.max(prev?.exerciseScore ?? 0, input.exerciseScore)
        : prev?.exerciseScore,
    quizBestScore:
      typeof input.quizBestScore === 'number'
        ? Math.max(prev?.quizBestScore ?? 0, input.quizBestScore)
        : prev?.quizBestScore,
    completedAt:
      input.status === 'completed'
        ? prev?.completedAt || input.completedAt || new Date().toISOString()
        : prev?.completedAt ?? null,
  };
  bundle.lessonProgress[input.lessonId] = merged;

  if (!bundle.enrollments[input.courseId]) {
    bundle.enrollments[input.courseId] = {
      courseId: input.courseId,
      enrolledAt: new Date().toISOString(),
      lastAccessedLessonId: input.lessonId,
      completedAt: null,
      progressPercent: 0,
    };
  } else {
    bundle.enrollments[input.courseId].lastAccessedLessonId = input.lessonId;
  }

  recomputeEnrollmentProgress(bundle, input.courseId);
  const filePath = path.join(resolveProgressDir(), `${safeStudentFilename(studentKey)}.json`);
  atomicWriteJson(filePath, bundle);
  return bundle;
}

export function recordQuizAttemptInStore(
  studentKey: string,
  attempt: StudentQuizAttempt
): StudentCurriculumProgressBundle {
  const bundle = readStudentProgressFromStore(studentKey);
  bundle.quizAttempts = [attempt, ...bundle.quizAttempts].slice(0, 100);
  if (attempt.lessonId) {
    const prev = bundle.lessonProgress[attempt.lessonId];
    bundle.lessonProgress[attempt.lessonId] = {
      lessonId: attempt.lessonId,
      courseId: attempt.courseId,
      status: prev?.status || 'in_progress',
      exerciseSubmittedCode: prev?.exerciseSubmittedCode,
      exerciseFeedback: prev?.exerciseFeedback,
      exerciseScore: prev?.exerciseScore,
      quizBestScore: Math.max(prev?.quizBestScore ?? 0, attempt.scorePercent),
      completedAt: prev?.completedAt ?? null,
    };
  }
  recomputeEnrollmentProgress(bundle, attempt.courseId);
  const filePath = path.join(resolveProgressDir(), `${safeStudentFilename(studentKey)}.json`);
  atomicWriteJson(filePath, bundle);
  return bundle;
}

export function saveProjectSubmissionInStore(
  studentKey: string,
  submission: StudentProjectSubmission
): StudentCurriculumProgressBundle {
  const bundle = readStudentProgressFromStore(studentKey);
  bundle.projectSubmissions[submission.projectId] = submission;
  if (!bundle.enrollments[submission.courseId]) {
    bundle.enrollments[submission.courseId] = {
      courseId: submission.courseId,
      enrolledAt: new Date().toISOString(),
      lastAccessedLessonId: null,
      completedAt: null,
      progressPercent: 0,
    };
  }
  const filePath = path.join(resolveProgressDir(), `${safeStudentFilename(studentKey)}.json`);
  atomicWriteJson(filePath, bundle);
  return bundle;
}

// ============================================================================
// OPTIONAL SUPABASE REST MIRROR (When SUPABASE_SERVICE_ROLE_KEY is set)
// ============================================================================

function getSupabaseServerConfig(): { url: string; serviceKey: string } | null {
  const rawUrl = (process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!rawUrl || !serviceKey) return null;
  const normalizedUrl = /^https?:\/\//i.test(rawUrl)
    ? rawUrl.replace(/\/+$/, '')
    : `https://${rawUrl}.supabase.co`;
  return { url: normalizedUrl, serviceKey };
}

async function mirrorCourseSummaryToSupabase(course: CurriculumCourse): Promise<void> {
  const cfg = getSupabaseServerConfig();
  if (!cfg) return;
  try {
    await fetch(`${cfg.url}/rest/v1/courses`, {
      method: 'POST',
      headers: {
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        id: course.id,
        slug: course.slug,
        title: course.title,
        subtitle: course.subtitle,
        description: course.description,
        category_id: course.categoryId,
        level: course.level,
        duration_weeks: course.durationWeeks,
        estimated_hours: course.estimatedHours,
        status: course.status,
        current_version: course.currentVersion,
        author_handle: course.authorHandle,
        is_free_preview_course: Boolean(course.isFreePreviewCourse),
        official_reference_url: course.officialReferenceUrl ?? null,
        attribution_notice: course.attributionNotice ?? null,
        certificate_title: course.certificateTitle ?? null,
        published_at: course.publishedAt ?? null,
      }),
    });
  } catch {
    // Non-fatal fallback: JSON server store remains authoritative if Supabase tables are pending migration
  }
}
