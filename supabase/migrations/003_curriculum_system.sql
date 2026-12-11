-- ============================================================================
-- SkillQuest Curriculum Management & Student Learning System (003)
-- Supports Supabase SQL storage + automatic fallback sync with SkillQuest API
-- Admin authorization strictly bound to Pi account @waeliame
-- ============================================================================

create or replace function public.set_curriculum_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.is_curriculum_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and lower(trim(both '@' from coalesce(p.handle, ''))) = 'waeliame'
  )
  or lower(trim(both '@' from coalesce((auth.jwt() -> 'user_metadata' ->> 'pi_username'), ''))) = 'waeliame'
  or lower(trim(both '@' from coalesce((auth.jwt() -> 'app_metadata' ->> 'pi_username'), ''))) = 'waeliame';
$$;

-- 1. COURSES
create table if not exists public.courses (
  id text primary key,
  slug text unique not null,
  title text not null,
  subtitle text not null default '',
  description text not null default '',
  category_id text not null default 'programming-software',
  level text not null default 'Beginner' check (level in ('Beginner', 'Intermediate', 'Advanced')),
  duration_weeks integer not null default 6 check (duration_weeks > 0),
  estimated_hours integer not null default 36 check (estimated_hours > 0),
  status text not null default 'draft' check (status in ('draft', 'published')),
  current_version text not null default '1.0.0',
  author_handle text not null default 'waeliame',
  is_free_preview_course boolean not null default false,
  official_reference_url text,
  attribution_notice text,
  certificate_title text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_courses_updated_at on public.courses;
create trigger trg_courses_updated_at
  before update on public.courses
  for each row
  execute function public.set_curriculum_updated_at();

-- 2. CURRICULUM VERSIONS
create table if not exists public.curriculum_versions (
  id text primary key,
  course_id text not null references public.courses(id) on delete cascade,
  version_tag text not null,
  changelog text not null default '',
  published_by text not null default 'waeliame',
  snapshot_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (course_id, version_tag)
);

-- 3. MODULES
create table if not exists public.modules (
  id text primary key,
  course_id text not null references public.courses(id) on delete cascade,
  week_number integer not null default 1 check (week_number > 0),
  order_index integer not null default 1 check (order_index > 0),
  title text not null,
  summary text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_modules_updated_at on public.modules;
create trigger trg_modules_updated_at
  before update on public.modules
  for each row
  execute function public.set_curriculum_updated_at();

-- 4. LESSONS
create table if not exists public.lessons (
  id text primary key,
  module_id text not null references public.modules(id) on delete cascade,
  course_id text not null references public.courses(id) on delete cascade,
  order_index integer not null default 1 check (order_index > 0),
  title text not null,
  estimated_minutes integer not null default 30 check (estimated_minutes > 0),
  xp_reward integer not null default 60 check (xp_reward >= 0),
  prerequisite_lesson_id text references public.lessons(id) on delete set null,
  content_markdown text not null default '',
  code_examples jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_lessons_updated_at on public.lessons;
create trigger trg_lessons_updated_at
  before update on public.lessons
  for each row
  execute function public.set_curriculum_updated_at();

-- 5. LEARNING OBJECTIVES (Module & Lesson Objectives)
create table if not exists public.learning_objectives (
  id text primary key,
  course_id text not null references public.courses(id) on delete cascade,
  module_id text references public.modules(id) on delete cascade,
  lesson_id text references public.lessons(id) on delete cascade,
  order_index integer not null default 1,
  objective_text text not null,
  created_at timestamptz not null default now()
);

-- 6. EXERCISES
create table if not exists public.exercises (
  id text primary key,
  lesson_id text not null references public.lessons(id) on delete cascade,
  title text not null,
  prompt text not null,
  starter_code text not null default '',
  expected_behavior text not null default '',
  hints jsonb not null default '[]'::jsonb,
  rubric jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lesson_id)
);

drop trigger if exists trg_exercises_updated_at on public.exercises;
create trigger trg_exercises_updated_at
  before update on public.exercises
  for each row
  execute function public.set_curriculum_updated_at();

-- 7. QUIZZES (Lesson quizzes + Course final assessment)
create table if not exists public.quizzes (
  id text primary key,
  course_id text not null references public.courses(id) on delete cascade,
  lesson_id text references public.lessons(id) on delete cascade,
  title text not null,
  is_final_assessment boolean not null default false,
  passing_score integer not null default 70 check (passing_score >= 0 and passing_score <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_quizzes_updated_at on public.quizzes;
create trigger trg_quizzes_updated_at
  before update on public.quizzes
  for each row
  execute function public.set_curriculum_updated_at();

-- 8. QUIZ QUESTIONS
create table if not exists public.quiz_questions (
  id text primary key,
  quiz_id text not null references public.quizzes(id) on delete cascade,
  order_index integer not null default 1,
  prompt text not null,
  options jsonb not null default '[]'::jsonb,
  correct_index integer not null default 0 check (correct_index >= 0),
  explanation text not null default '',
  created_at timestamptz not null default now()
);

-- 9. PROJECTS (Weekly Mini-Projects & Final Capstone)
create table if not exists public.projects (
  id text primary key,
  course_id text not null references public.courses(id) on delete cascade,
  module_id text references public.modules(id) on delete cascade,
  title text not null,
  is_capstone boolean not null default false,
  xp_reward integer not null default 120 check (xp_reward >= 0),
  description text not null,
  deliverables jsonb not null default '[]'::jsonb,
  starter_files jsonb not null default '{}'::jsonb,
  rubric jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at
  before update on public.projects
  for each row
  execute function public.set_curriculum_updated_at();

-- 10. LEARNING RESOURCES & LICENSES
create table if not exists public.learning_resources (
  id text primary key,
  course_id text not null references public.courses(id) on delete cascade,
  title text not null,
  url text not null,
  resource_type text not null default 'article',
  license_name text not null default '',
  attribution text not null default '',
  created_at timestamptz not null default now()
);

-- 11. STUDENT COURSE ENROLLMENTS
create table if not exists public.course_enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text not null references public.courses(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  last_accessed_lesson_id text references public.lessons(id) on delete set null,
  progress_percent integer not null default 0 check (progress_percent >= 0 and progress_percent <= 100),
  completed_at timestamptz,
  unique (user_id, course_id)
);

-- 12. STUDENT LESSON PROGRESS
create table if not exists public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text not null references public.courses(id) on delete cascade,
  lesson_id text not null references public.lessons(id) on delete cascade,
  status text not null default 'in_progress' check (status in ('not_started', 'in_progress', 'completed')),
  exercise_submitted_code text,
  exercise_feedback text,
  exercise_score integer check (exercise_score >= 0 and exercise_score <= 100),
  quiz_best_score integer check (quiz_best_score >= 0 and quiz_best_score <= 100),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, lesson_id)
);

drop trigger if exists trg_lesson_progress_updated_at on public.lesson_progress;
create trigger trg_lesson_progress_updated_at
  before update on public.lesson_progress
  for each row
  execute function public.set_curriculum_updated_at();

-- 13. STUDENT QUIZ ATTEMPTS
create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text not null references public.courses(id) on delete cascade,
  quiz_id text not null references public.quizzes(id) on delete cascade,
  lesson_id text references public.lessons(id) on delete set null,
  score_percent integer not null check (score_percent >= 0 and score_percent <= 100),
  passed boolean not null default false,
  answers jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 14. STUDENT PROJECT SUBMISSIONS
create table if not exists public.project_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text not null references public.courses(id) on delete cascade,
  project_id text not null references public.projects(id) on delete cascade,
  submission_code text not null default '',
  reflection text not null default '',
  score_percent integer not null default 0 check (score_percent >= 0 and score_percent <= 100),
  passed boolean not null default false,
  ai_feedback text not null default '',
  strengths jsonb not null default '[]'::jsonb,
  improvements jsonb not null default '[]'::jsonb,
  status text not null default 'submitted' check (status in ('submitted', 'reviewed')),
  submitted_at timestamptz not null default now(),
  unique (user_id, project_id)
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

alter table public.courses enable row level security;
alter table public.curriculum_versions enable row level security;
alter table public.modules enable row level security;
alter table public.lessons enable row level security;
alter table public.learning_objectives enable row level security;
alter table public.exercises enable row level security;
alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.projects enable row level security;
alter table public.learning_resources enable row level security;
alter table public.course_enrollments enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.project_submissions enable row level security;

-- Public read access for published courses & children; @waeliame admin can read & write everything
drop policy if exists "Public can read published courses" on public.courses;
create policy "Public can read published courses"
  on public.courses for select
  using (status = 'published' or public.is_curriculum_admin());

drop policy if exists "Admin @waeliame manages courses" on public.courses;
create policy "Admin @waeliame manages courses"
  on public.courses for all
  using (public.is_curriculum_admin())
  with check (public.is_curriculum_admin());

drop policy if exists "Public can read versions of published courses" on public.curriculum_versions;
create policy "Public can read versions of published courses"
  on public.curriculum_versions for select
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_id and (c.status = 'published' or public.is_curriculum_admin())
    )
  );

drop policy if exists "Admin @waeliame manages versions" on public.curriculum_versions;
create policy "Admin @waeliame manages versions"
  on public.curriculum_versions for all
  using (public.is_curriculum_admin())
  with check (public.is_curriculum_admin());

drop policy if exists "Public can read modules of published courses" on public.modules;
create policy "Public can read modules of published courses"
  on public.modules for select
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_id and (c.status = 'published' or public.is_curriculum_admin())
    )
  );

drop policy if exists "Admin @waeliame manages modules" on public.modules;
create policy "Admin @waeliame manages modules"
  on public.modules for all
  using (public.is_curriculum_admin())
  with check (public.is_curriculum_admin());

drop policy if exists "Public can read lessons of published courses" on public.lessons;
create policy "Public can read lessons of published courses"
  on public.lessons for select
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_id and (c.status = 'published' or public.is_curriculum_admin())
    )
  );

drop policy if exists "Admin @waeliame manages lessons" on public.lessons;
create policy "Admin @waeliame manages lessons"
  on public.lessons for all
  using (public.is_curriculum_admin())
  with check (public.is_curriculum_admin());

drop policy if exists "Public can read objectives of published courses" on public.learning_objectives;
create policy "Public can read objectives of published courses"
  on public.learning_objectives for select
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_id and (c.status = 'published' or public.is_curriculum_admin())
    )
  );

drop policy if exists "Admin @waeliame manages objectives" on public.learning_objectives;
create policy "Admin @waeliame manages objectives"
  on public.learning_objectives for all
  using (public.is_curriculum_admin())
  with check (public.is_curriculum_admin());

drop policy if exists "Public can read exercises of published courses" on public.exercises;
create policy "Public can read exercises of published courses"
  on public.exercises for select
  using (
    exists (
      select 1 from public.lessons l
      join public.courses c on c.id = l.course_id
      where l.id = lesson_id and (c.status = 'published' or public.is_curriculum_admin())
    )
  );

drop policy if exists "Admin @waeliame manages exercises" on public.exercises;
create policy "Admin @waeliame manages exercises"
  on public.exercises for all
  using (public.is_curriculum_admin())
  with check (public.is_curriculum_admin());

drop policy if exists "Public can read quizzes of published courses" on public.quizzes;
create policy "Public can read quizzes of published courses"
  on public.quizzes for select
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_id and (c.status = 'published' or public.is_curriculum_admin())
    )
  );

drop policy if exists "Admin @waeliame manages quizzes" on public.quizzes;
create policy "Admin @waeliame manages quizzes"
  on public.quizzes for all
  using (public.is_curriculum_admin())
  with check (public.is_curriculum_admin());

drop policy if exists "Public can read quiz_questions of published courses" on public.quiz_questions;
create policy "Public can read quiz_questions of published courses"
  on public.quiz_questions for select
  using (
    exists (
      select 1 from public.quizzes q
      join public.courses c on c.id = q.course_id
      where q.id = quiz_id and (c.status = 'published' or public.is_curriculum_admin())
    )
  );

drop policy if exists "Admin @waeliame manages quiz_questions" on public.quiz_questions;
create policy "Admin @waeliame manages quiz_questions"
  on public.quiz_questions for all
  using (public.is_curriculum_admin())
  with check (public.is_curriculum_admin());

drop policy if exists "Public can read projects of published courses" on public.projects;
create policy "Public can read projects of published courses"
  on public.projects for select
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_id and (c.status = 'published' or public.is_curriculum_admin())
    )
  );

drop policy if exists "Admin @waeliame manages projects" on public.projects;
create policy "Admin @waeliame manages projects"
  on public.projects for all
  using (public.is_curriculum_admin())
  with check (public.is_curriculum_admin());

drop policy if exists "Public can read learning_resources of published courses" on public.learning_resources;
create policy "Public can read learning_resources of published courses"
  on public.learning_resources for select
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_id and (c.status = 'published' or public.is_curriculum_admin())
    )
  );

drop policy if exists "Admin @waeliame manages learning_resources" on public.learning_resources;
create policy "Admin @waeliame manages learning_resources"
  on public.learning_resources for all
  using (public.is_curriculum_admin())
  with check (public.is_curriculum_admin());

-- Student self-service RLS policies (plus admin read access for support/QA)
drop policy if exists "Students manage own course_enrollments" on public.course_enrollments;
create policy "Students manage own course_enrollments"
  on public.course_enrollments for all
  to authenticated
  using (auth.uid() = user_id or public.is_curriculum_admin())
  with check (auth.uid() = user_id);

drop policy if exists "Students manage own lesson_progress" on public.lesson_progress;
create policy "Students manage own lesson_progress"
  on public.lesson_progress for all
  to authenticated
  using (auth.uid() = user_id or public.is_curriculum_admin())
  with check (auth.uid() = user_id);

drop policy if exists "Students manage own quiz_attempts" on public.quiz_attempts;
create policy "Students manage own quiz_attempts"
  on public.quiz_attempts for all
  to authenticated
  using (auth.uid() = user_id or public.is_curriculum_admin())
  with check (auth.uid() = user_id);

drop policy if exists "Students manage own project_submissions" on public.project_submissions;
create policy "Students manage own project_submissions"
  on public.project_submissions for all
  to authenticated
  using (auth.uid() = user_id or public.is_curriculum_admin())
  with check (auth.uid() = user_id);
