import {
  INITIAL_CURRICULUM_VERSIONS,
  PYTHON_FOUNDATIONS_COURSE,
  PYTHON_FOUNDATIONS_COURSE_ID,
} from '../data/pythonPilotCourse';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import type {
  CurriculumAiCoachAction,
  CurriculumAiCoachResponse,
  CurriculumCourse,
  CurriculumLesson,
  CurriculumVersionSnapshot,
  LearningLanguage,
  StudentCurriculumProgressBundle,
  StudentLessonProgress,
  StudentProjectSubmission,
  StudentQuizAttempt,
} from '../types/skillquest';

const COURSES_CACHE_KEY = 'sq_curriculum_courses_v1';
const PROGRESS_CACHE_PREFIX = 'sq_curriculum_progress_v1_';
const PI_SESSION_TOKEN_KEY = 'sq_pi_session_token_v1';

export function isCurriculumAdminHandle(username?: string | null): boolean {
  if (!username) return false;
  return username.trim().replace(/^@/, '').toLowerCase() === 'waeliame';
}

function getClientHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-SkillQuest-Client': '1',
    ...(extra ?? {}),
  };
  if (typeof window !== 'undefined') {
    try {
      const piSession = window.localStorage.getItem(PI_SESSION_TOKEN_KEY);
      if (piSession) {
        headers['X-Pi-Session'] = piSession;
      }
    } catch {
      // Ignore storage failures
    }
  }
  return headers;
}

function readCachedCourses(): CurriculumCourse[] {
  if (typeof window === 'undefined') return [PYTHON_FOUNDATIONS_COURSE];
  try {
    const raw = window.localStorage.getItem(COURSES_CACHE_KEY);
    if (!raw) return [PYTHON_FOUNDATIONS_COURSE];
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as CurriculumCourse[];
    }
  } catch {
    // Fallback below
  }
  return [PYTHON_FOUNDATIONS_COURSE];
}

function writeCachedCourses(courses: CurriculumCourse[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COURSES_CACHE_KEY, JSON.stringify(courses));
  } catch {
    // Ignore storage quota errors
  }
}

export function emptyStudentProgressBundle(): StudentCurriculumProgressBundle {
  return {
    enrollments: {},
    lessonProgress: {},
    quizAttempts: [],
    projectSubmissions: {},
  };
}

function readCachedProgress(studentKey: string): StudentCurriculumProgressBundle {
  if (typeof window === 'undefined') return emptyStudentProgressBundle();
  try {
    const raw = window.localStorage.getItem(`${PROGRESS_CACHE_PREFIX}${studentKey}`);
    if (!raw) return emptyStudentProgressBundle();
    const parsed = JSON.parse(raw) as Partial<StudentCurriculumProgressBundle>;
    return {
      enrollments: parsed.enrollments ?? {},
      lessonProgress: parsed.lessonProgress ?? {},
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
      projectSubmissions: parsed.projectSubmissions ?? {},
    };
  } catch {
    return emptyStudentProgressBundle();
  }
}

function writeCachedProgress(studentKey: string, bundle: StudentCurriculumProgressBundle): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${PROGRESS_CACHE_PREFIX}${studentKey}`, JSON.stringify(bundle));
  } catch {
    // Ignore storage errors
  }
}

export function flattenCourseLessons(course: CurriculumCourse): CurriculumLesson[] {
  return [...course.modules]
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .flatMap((mod) => [...mod.lessons].sort((a, b) => a.orderIndex - b.orderIndex));
}

export function isStructuredLessonUnlocked(
  course: CurriculumCourse,
  lesson: CurriculumLesson,
  bundle: StudentCurriculumProgressBundle,
  adminBypass = false
): boolean {
  if (adminBypass) return true;
  if (!lesson.prerequisiteLessonId) return true;
  if (bundle.lessonProgress[lesson.id]?.status === 'completed') return true;
  return bundle.lessonProgress[lesson.prerequisiteLessonId]?.status === 'completed';
}

export function getContinueLessonForCourse(
  course: CurriculumCourse,
  bundle: StudentCurriculumProgressBundle
): {
  nextLesson: CurriculumLesson | null;
  lastCompletedLesson: CurriculumLesson | null;
  completedCount: number;
  totalCount: number;
  progressPercent: number;
} {
  const ordered = flattenCourseLessons(course);
  const completedLessons = ordered.filter(
    (l) => bundle.lessonProgress[l.id]?.status === 'completed'
  );
  const lastCompletedLesson =
    completedLessons.length > 0 ? completedLessons[completedLessons.length - 1] : null;
  const firstUncompleted = ordered.find(
    (l) => bundle.lessonProgress[l.id]?.status !== 'completed'
  );
  const lastAccessedId = bundle.enrollments[course.id]?.lastAccessedLessonId;
  const lastAccessed = lastAccessedId ? ordered.find((l) => l.id === lastAccessedId) ?? null : null;

  const nextLesson =
    firstUncompleted ??
    lastAccessed ??
    (ordered.length > 0 ? ordered[0] : null);

  const progressPercent =
    ordered.length > 0 ? Math.round((completedLessons.length / ordered.length) * 100) : 0;

  return {
    nextLesson,
    lastCompletedLesson,
    completedCount: completedLessons.length,
    totalCount: ordered.length,
    progressPercent,
  };
}

export async function fetchCoursesCatalog(includeDrafts = false): Promise<{
  courses: CurriculumCourse[];
  source: 'api' | 'supabase' | 'cache';
}> {
  try {
    const query = includeDrafts ? '?includeDrafts=1' : '';
    const res = await fetch(`/api/curriculum/courses${query}`, {
      headers: getClientHeaders(),
      credentials: 'include',
    });
    if (res.ok) {
      const payload = (await res.json()) as { courses?: CurriculumCourse[] };
      if (Array.isArray(payload.courses) && payload.courses.length > 0) {
        writeCachedCourses(payload.courses);
        return { courses: payload.courses, source: 'api' };
      }
    }
  } catch {
    // Fall through to Supabase / local cache
  }

  // Automatic fallback check: Supabase published courses table metadata merge if configured
  if (isSupabaseConfigured && supabase) {
    try {
      const { data } = await supabase
        .from('courses')
        .select('id, status, title, subtitle, description, current_version, published_at')
        .eq('status', 'published');
      if (Array.isArray(data) && data.length > 0) {
        const cached = readCachedCourses();
        const merged = cached.map((c) => {
          const sbMatch = data.find((row) => row.id === c.id);
          return sbMatch
            ? {
                ...c,
                title: sbMatch.title || c.title,
                subtitle: sbMatch.subtitle || c.subtitle,
                description: sbMatch.description || c.description,
                currentVersion: sbMatch.current_version || c.currentVersion,
              }
            : c;
        });
        return { courses: merged, source: 'supabase' };
      }
    } catch {
      // Ignore if migration 003 hasn't been applied in Supabase yet
    }
  }

  const cached = readCachedCourses();
  return {
    courses: includeDrafts ? cached : cached.filter((c) => c.status === 'published'),
    source: 'cache',
  };
}

export async function fetchCourseById(
  courseId: string,
  includeDrafts = false
): Promise<CurriculumCourse | null> {
  try {
    const query = includeDrafts ? '?includeDrafts=1' : '';
    const res = await fetch(`/api/curriculum/courses/${encodeURIComponent(courseId)}${query}`, {
      headers: getClientHeaders(),
      credentials: 'include',
    });
    if (res.ok) {
      const payload = (await res.json()) as { course?: CurriculumCourse };
      if (payload.course) return payload.course;
    }
  } catch {
    // Fallback below
  }
  const cached = readCachedCourses();
  return cached.find((c) => c.id === courseId || c.slug === courseId) ?? null;
}

export async function fetchStudentCurriculumProgress(
  studentKey: string
): Promise<StudentCurriculumProgressBundle> {
  const local = readCachedProgress(studentKey);
  try {
    const res = await fetch('/api/curriculum/my-progress', {
      headers: getClientHeaders({ 'X-Student-Key': studentKey }),
      credentials: 'include',
    });
    if (res.ok) {
      const payload = (await res.json()) as { progress?: StudentCurriculumProgressBundle };
      if (payload.progress) {
        const merged: StudentCurriculumProgressBundle = {
          enrollments: { ...local.enrollments, ...payload.progress.enrollments },
          lessonProgress: { ...local.lessonProgress, ...payload.progress.lessonProgress },
          quizAttempts:
            payload.progress.quizAttempts.length >= local.quizAttempts.length
              ? payload.progress.quizAttempts
              : local.quizAttempts,
          projectSubmissions: {
            ...local.projectSubmissions,
            ...payload.progress.projectSubmissions,
          },
        };
        writeCachedProgress(studentKey, merged);
        return merged;
      }
    }
  } catch {
    // Offline fallback
  }
  return local;
}

export async function enrollInStructuredCourse(
  studentKey: string,
  courseId: string,
  firstLessonId?: string | null
): Promise<StudentCurriculumProgressBundle> {
  const local = readCachedProgress(studentKey);
  const now = new Date().toISOString();
  if (!local.enrollments[courseId]) {
    local.enrollments[courseId] = {
      courseId,
      enrolledAt: now,
      lastAccessedLessonId: firstLessonId ?? null,
      completedAt: null,
      progressPercent: 0,
    };
  }
  writeCachedProgress(studentKey, local);

  // Optional Supabase direct user table sync if authenticated via Supabase Auth
  if (isSupabaseConfigured && supabase) {
    void (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (data?.user?.id) {
          await supabase.from('course_enrollments').upsert(
            {
              user_id: data.user.id,
              course_id: courseId,
              last_accessed_lesson_id: firstLessonId ?? null,
            },
            { onConflict: 'user_id,course_id' }
          );
        }
      } catch {
        // Ignore if Supabase migration not run
      }
    })();
  }

  try {
    const res = await fetch('/api/curriculum/enroll', {
      method: 'POST',
      headers: getClientHeaders({ 'X-Student-Key': studentKey }),
      credentials: 'include',
      body: JSON.stringify({ courseId, lastAccessedLessonId: firstLessonId ?? null }),
    });
    if (res.ok) {
      const payload = (await res.json()) as { progress?: StudentCurriculumProgressBundle };
      if (payload.progress) {
        writeCachedProgress(studentKey, payload.progress);
        return payload.progress;
      }
    }
  } catch {
    // Local fallback already saved
  }
  return local;
}

export async function saveStructuredLessonProgress(
  studentKey: string,
  input: StudentLessonProgress
): Promise<StudentCurriculumProgressBundle> {
  const local = readCachedProgress(studentKey);
  local.lessonProgress[input.lessonId] = {
    ...(local.lessonProgress[input.lessonId] ?? {}),
    ...input,
  };
  writeCachedProgress(studentKey, local);

  if (isSupabaseConfigured && supabase) {
    void (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (data?.user?.id) {
          await supabase.from('lesson_progress').upsert(
            {
              user_id: data.user.id,
              course_id: input.courseId,
              lesson_id: input.lessonId,
              status: input.status,
              exercise_submitted_code: input.exerciseSubmittedCode ?? null,
              exercise_feedback: input.exerciseFeedback ?? null,
              exercise_score: input.exerciseScore ?? null,
              quiz_best_score: input.quizBestScore ?? null,
              completed_at: input.completedAt ?? null,
            },
            { onConflict: 'user_id,lesson_id' }
          );
        }
      } catch {
        // Ignore if table not migrated
      }
    })();
  }

  try {
    const res = await fetch('/api/curriculum/lesson-progress', {
      method: 'POST',
      headers: getClientHeaders({ 'X-Student-Key': studentKey }),
      credentials: 'include',
      body: JSON.stringify(input),
    });
    if (res.ok) {
      const payload = (await res.json()) as { progress?: StudentCurriculumProgressBundle };
      if (payload.progress) {
        writeCachedProgress(studentKey, payload.progress);
        return payload.progress;
      }
    }
  } catch {
    // Fallback saved
  }
  return local;
}

export async function submitStructuredQuizAttempt(
  studentKey: string,
  attempt: Omit<StudentQuizAttempt, 'id' | 'createdAt'>
): Promise<StudentCurriculumProgressBundle> {
  const fullAttempt: StudentQuizAttempt = {
    ...attempt,
    id: `qa-${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  const local = readCachedProgress(studentKey);
  local.quizAttempts = [fullAttempt, ...local.quizAttempts].slice(0, 100);
  if (fullAttempt.lessonId) {
    const prev = local.lessonProgress[fullAttempt.lessonId];
    local.lessonProgress[fullAttempt.lessonId] = {
      lessonId: fullAttempt.lessonId,
      courseId: fullAttempt.courseId,
      status: prev?.status || 'in_progress',
      exerciseSubmittedCode: prev?.exerciseSubmittedCode,
      exerciseFeedback: prev?.exerciseFeedback,
      exerciseScore: prev?.exerciseScore,
      quizBestScore: Math.max(prev?.quizBestScore ?? 0, fullAttempt.scorePercent),
      completedAt: prev?.completedAt ?? null,
    };
  }
  writeCachedProgress(studentKey, local);

  try {
    const res = await fetch('/api/curriculum/quiz-attempt', {
      method: 'POST',
      headers: getClientHeaders({ 'X-Student-Key': studentKey }),
      credentials: 'include',
      body: JSON.stringify(fullAttempt),
    });
    if (res.ok) {
      const payload = (await res.json()) as { progress?: StudentCurriculumProgressBundle };
      if (payload.progress) {
        writeCachedProgress(studentKey, payload.progress);
        return payload.progress;
      }
    }
  } catch {
    // Fallback saved
  }
  return local;
}

export async function submitStructuredProject(
  studentKey: string,
  submission: Omit<StudentProjectSubmission, 'id' | 'submittedAt'>
): Promise<StudentCurriculumProgressBundle> {
  const fullSub: StudentProjectSubmission = {
    ...submission,
    id: `proj-${Date.now()}`,
    submittedAt: new Date().toISOString(),
  };
  const local = readCachedProgress(studentKey);
  local.projectSubmissions[fullSub.projectId] = fullSub;
  writeCachedProgress(studentKey, local);

  try {
    const res = await fetch('/api/curriculum/project-submit', {
      method: 'POST',
      headers: getClientHeaders({ 'X-Student-Key': studentKey }),
      credentials: 'include',
      body: JSON.stringify(fullSub),
    });
    if (res.ok) {
      const payload = (await res.json()) as { progress?: StudentCurriculumProgressBundle };
      if (payload.progress) {
        writeCachedProgress(studentKey, payload.progress);
        return payload.progress;
      }
    }
  } catch {
    // Fallback saved
  }
  return local;
}

// ============================================================================
// @WAELIAME ADMIN CURRICULUM API CLIENT
// ============================================================================

export async function adminCreateCourse(
  input: Partial<CurriculumCourse>
): Promise<{ course: CurriculumCourse; error?: string }> {
  const res = await fetch('/api/curriculum/admin/courses', {
    method: 'POST',
    headers: getClientHeaders(),
    credentials: 'include',
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    course?: CurriculumCourse;
    error?: string;
  };
  if (!res.ok || !data.course) {
    throw new Error(data.error || 'Only verified @waeliame admin can create courses.');
  }
  const cached = readCachedCourses().filter((c) => c.id !== data.course!.id);
  writeCachedCourses([data.course, ...cached]);
  return { course: data.course };
}

export async function adminSaveCourse(
  course: CurriculumCourse
): Promise<{ course: CurriculumCourse }> {
  const res = await fetch(`/api/curriculum/admin/courses/${encodeURIComponent(course.id)}`, {
    method: 'PUT',
    headers: getClientHeaders(),
    credentials: 'include',
    body: JSON.stringify(course),
  });
  const data = (await res.json().catch(() => ({}))) as {
    course?: CurriculumCourse;
    error?: string;
  };
  if (!res.ok || !data.course) {
    throw new Error(data.error || 'Failed to save curriculum changes.');
  }
  const cached = readCachedCourses().map((c) => (c.id === data.course!.id ? data.course! : c));
  writeCachedCourses(cached);
  return { course: data.course };
}

export async function adminPublishCourse(
  courseId: string,
  status: 'published' | 'draft',
  versionTag?: string,
  changelog?: string
): Promise<{ course: CurriculumCourse; version?: CurriculumVersionSnapshot }> {
  const res = await fetch(
    `/api/curriculum/admin/courses/${encodeURIComponent(courseId)}/publish`,
    {
      method: 'POST',
      headers: getClientHeaders(),
      credentials: 'include',
      body: JSON.stringify({ status, versionTag, changelog }),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    course?: CurriculumCourse;
    version?: CurriculumVersionSnapshot;
    error?: string;
  };
  if (!res.ok || !data.course) {
    throw new Error(data.error || 'Failed to update course publication status.');
  }
  const cached = readCachedCourses().map((c) => (c.id === data.course!.id ? data.course! : c));
  writeCachedCourses(cached);
  return { course: data.course, version: data.version };
}

export async function adminDeleteCourse(courseId: string): Promise<void> {
  const res = await fetch(`/api/curriculum/admin/courses/${encodeURIComponent(courseId)}`, {
    method: 'DELETE',
    headers: getClientHeaders(),
    credentials: 'include',
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to delete course.');
  }
  writeCachedCourses(readCachedCourses().filter((c) => c.id !== courseId));
}

export async function adminFetchCourseVersions(
  courseId: string
): Promise<CurriculumVersionSnapshot[]> {
  try {
    const res = await fetch(
      `/api/curriculum/admin/courses/${encodeURIComponent(courseId)}/versions`,
      {
        headers: getClientHeaders(),
        credentials: 'include',
      }
    );
    if (res.ok) {
      const data = (await res.json()) as { versions?: CurriculumVersionSnapshot[] };
      if (Array.isArray(data.versions)) return data.versions;
    }
  } catch {
    // Fallback below
  }
  return INITIAL_CURRICULUM_VERSIONS[courseId] ?? [];
}

export async function adminRestoreCourseVersion(
  courseId: string,
  versionId: string
): Promise<CurriculumCourse> {
  const res = await fetch(
    `/api/curriculum/admin/courses/${encodeURIComponent(courseId)}/versions/restore`,
    {
      method: 'POST',
      headers: getClientHeaders(),
      credentials: 'include',
      body: JSON.stringify({ versionId }),
    }
  );
  const data = (await res.json().catch(() => ({}))) as {
    course?: CurriculumCourse;
    error?: string;
  };
  if (!res.ok || !data.course) {
    throw new Error(data.error || 'Unable to restore curriculum version.');
  }
  return data.course;
}

// ============================================================================
// CURRICULUM-GROUNDED AI TUTOR CLIENT
// ============================================================================

export async function requestCurriculumAiCoach(params: {
  action: CurriculumAiCoachAction;
  courseId: string;
  moduleId?: string;
  lessonId?: string;
  projectId?: string;
  message?: string;
  studentCode?: string;
  language?: LearningLanguage;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<CurriculumAiCoachResponse> {
  const res = await fetch('/api/tutor/curriculum-coach', {
    method: 'POST',
    headers: getClientHeaders(),
    credentials: 'include',
    body: JSON.stringify(params),
  });
  const payload = (await res.json().catch(() => ({}))) as CurriculumAiCoachResponse & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(payload.error || 'AI Tutor could not process your request right now.');
  }
  return payload;
}

export { PYTHON_FOUNDATIONS_COURSE_ID };
