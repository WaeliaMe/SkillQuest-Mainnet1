# SkillQuest — Complete Pi Testnet Port & Integration Bundle

This package documents every feature, security fix, subscription rule, AI Tutor repair, and structured Curriculum & LMS module prepared for deploying SkillQuest on **Pi Network Testnet (`Test-π`)** in another project.

---

## 1. Testnet Environment Variables (`.env`)

Configure your Testnet deployment environment with these exact flags:

```env
# Pi Network Testnet Sandbox Mode
PI_SANDBOX=true
VITE_PI_SANDBOX=true
PI_API_KEY=your_pi_developer_portal_testnet_api_key
PI_APP_SECRET=your_random_32byte_hmac_secret

# Wallet Deposit/Withdraw Lock (Developer Wallet Not Ready Yet)
# Keeps Pi SDK checkout active for subscriptions while locking wallet deposits/withdrawals
ENABLE_WALLET_TRANSFERS=false

# Server-Side Gemini AI (Chat, Curriculum Coach, Zephyr TTS)
GEMINI_API_KEY=your_gemini_api_key

# Supabase Postgres + RLS
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
```

---

## 2. Authentication, Pi Browser Sign-In & `@waeliame` Admin Identity

### Pi Sign-In Reliability Fixes
1. **CSP & Frame Embedding (`server/createApiApp.ts`)**: Allow Pi Browser and sandbox SDK scripts cleanly without blocking SDK initialization.
2. **Session Continuity**: Store Pi verification inside an HMAC-signed `HttpOnly` cookie (`sq_pi_session`) **and** pass `X-Pi-Session` via `localStorage` (`sq_pi_session_token_v1`) as a cross-origin/iframe header fallback inside Pi Browser WebViews.
3. **Removed Fake Accounts / Progress Reset**: Only authentic Pi/Firebase/Supabase accounts sync progression; removed demo progress reset buttons from `ProfilePage.tsx`.
4. **Public Handle & Privacy Cleanup**: Removed personal email/Vercel links from Legal pages and set public creator/admin Pi handle to **`@waeliame`**.

### Server-Side Admin Enforcement (`isVerifiedCurriculumAdmin`)
Only Pi users whose verified session resolves to `username.toLowerCase() === 'waeliame'` are authorized to call:
- `POST /api/curriculum/admin/courses`
- `PUT /api/curriculum/admin/courses/:courseId`
- `POST /api/curriculum/admin/courses/:courseId/publish`
- `DELETE /api/curriculum/admin/courses/:courseId`
- `GET /api/curriculum/admin/courses/:courseId/versions`
- `POST /api/curriculum/admin/courses/:courseId/versions/restore`

Unauthenticated or non-`@waeliame` callers receive HTTP `403 ADMIN_ONLY`.

---

## 3. Micro-Pi Testnet Subscriptions & Wallet Policy

| Tier | Testnet Price | Duration | Unlocked Capabilities |
| :--- | :--- | :--- | :--- |
| **Free** | `0 Test-π` | Ongoing | First 2 lessons of starter track + Flagship *Python Foundations* preview course |
| **Starter** | **`0.0569 Test-π`** | 30 days | Unlocks all specialized tracks + AI text tutor memory + `+5%` SQT mining boost |
| **Growth** | **`0.0921 Test-π`** | 30 days | Everything in Starter + extended practice assessments + `+12%` SQT mining boost |
| **Pro Live** | **`0.314 Test-π`** | 30 days | Everything in Growth + **Live Real-Time Voice Tutor** + `+25%` SQT mining boost |

- **Wallet Deposit & Withdrawal Status (`ENABLE_WALLET_TRANSFERS=false`)**:
  - Deposit and withdrawal actions show `"Coming Soon / Locked until developer wallet setup"` while Pi SDK payment (`createPayment` -> server `/approve` -> server `/complete`) stays enabled for real Test-π subscription upgrades.
  - Zero fake Pi or SQT wallet balances can be minted client-side.

---

## 4. AI Tutor Chat & Fluent Voice Settings

- **Voice Model**: Gemini TTS using fluent **`Zephyr`** voice (`src/services/aiTutorService.ts` + `server/createApiApp.ts`).
- **Speech Speed Rules**:
  - Arabic (`language === 'ar'`): **`audio.playbackRate = 1.15`** for natural fluent pacing.
  - English (`en`) and all other languages (`fr`, `es`, `de`, `tr`): **`audio.playbackRate = 1.0`**.
- **AI Chat Fix**: Routed via server-side `/api/tutor/*` endpoints (`POST /api/tutor/curriculum-coach`, `POST /api/tutor/chat`, `POST /api/tutor/tts`) using `GEMINI_API_KEY` on the backend with automatic retry & safe JSON schema validation.

---

## 5. Calendar-Synced Daily Check-In & 24h Sustainable SQT Mining

- **Calendar-Locked Daily Check-In**:
  - Uses local Monday–Sunday ISO date keys (`reconcileWeeklyCalendar`).
  - Users can only claim **today's** date slot once per calendar day (preventing claiming multiple days of the week in one day).
  - **Missed Past Days**: Can be repaired only by completing a Pi Rewarded Ad (`repairMissedDay`).
- **24-Hour Sustainable SQT Mining**:
  - Starting mining records `miningSessionStartedAt` (`24h` cycle = `86,400,000 ms`).
  - Rewards small sustainable yields per completed 24h cycle (`base + levelBonus + streakBonus + lessonsBonus + subscriptionTierBonus`), persisted to Firebase/cloud account per user.

---

## 6. Structured Curriculum & LMS Architecture

### Files Included in This Architecture
1. `supabase/migrations/003_curriculum_system.sql` — 14 normalized PostgreSQL tables + `is_curriculum_admin()` RLS policy enforcing `@waeliame` write access:
   - `courses`, `curriculum_versions`, `modules`, `lessons`, `learning_objectives`, `exercises`, `quizzes`, `quiz_questions`, `projects`, `learning_resources`, `course_enrollments`, `lesson_progress`, `quiz_attempts`, `project_submissions`.
2. `src/types/skillquest.ts` — Complete TypeScript contracts (`CurriculumCourse`, `CurriculumModule`, `CurriculumLesson`, `CurriculumExercise`, `CurriculumQuiz`, `CurriculumProject`, `StudentCurriculumProgressBundle`).
3. `src/data/pythonPilotCourse.ts` — Complete 6-week pilot course:
   - **Title**: *Python Foundations – Beginner to Practical*
   - **Structure**: 6 Weekly Modules, 12 Ordered Lessons, 12 Coding Exercises, 12 Lesson Quizzes, 5 Weekly Mini-Projects, Week 6 Capstone (`project.py` + `test_project.py`), and an 8-Question Final Course Assessment.
   - **Copyright & Attribution**: 100% original beginner explanations, examples, exercises, and rubrics referencing Harvard CS50P syllabus progression (`https://cs50.harvard.edu/python/`).
4. `server/curriculumStore.ts` + `server/createApiApp.ts` — Dual persistence JSON store + optional Supabase `SUPABASE_SERVICE_ROLE_KEY` mirroring + version snapshot & restore + `/api/tutor/curriculum-coach`.
5. `src/services/curriculumService.ts` — API + Supabase + `localStorage` automatic sync layer (`isStructuredLessonUnlocked`, `getContinueLessonForCourse`, admin CRUD).
6. Student & Admin UI Components:
   - `src/pages/ExploreSkillsPage.tsx` (Course Discovery + Enroll)
   - `src/pages/MyLearningPage.tsx` (Continue from Last Completed Lesson)
   - `src/pages/DashboardPage.tsx` & `src/pages/SubSkillDetailPage.tsx` (1-click Flagship Python Course launcher)
   - `src/pages/CourseDetailPage.tsx` (3-column interactive syllabus, prerequisite locking, lesson markdown + "Try in Editor", code editor, quiz grader, project live `test_*()` runner & evaluator, final assessment)
   - `src/lib/pyodideRunner.ts` + `src/data/pythonExerciseTests.ts` (Real in-browser Python 3 WebAssembly runtime via Pyodide v0.27.4 + deterministic unit checks for all 12 exercises + `https://cdn.jsdelivr.net` allowed in `connect-src` CSP)
   - `src/components/curriculum/PythonCodeEditor.tsx` (Line-numbered Python editor + `input()` stdin queue + Run & Test Python + hints + rubric + optional AI review)
   - `src/components/curriculum/CurriculumAiTutorPanel.tsx` (Simplify, No-Spoiler Hint, Run/Debug Code, Extra Practice MCQ, `Zephyr` voice — works both with `GEMINI_API_KEY` online and offline Local Curriculum Study Mode when unset)
   - `src/pages/CurriculumAdminPage.tsx` (`@waeliame`-only CMS for courses, modules, prerequisites, quizzes, projects, references, publishing, and version restore)

---

## 7. Quick Checklist for Deploying to a New Testnet Project

1. Copy the modified source directories (`src/`, `server/`, `supabase/migrations/003_curriculum_system.sql`).
2. Apply `supabase/migrations/001_initial_schema.sql` through `003_curriculum_system.sql` inside your Supabase SQL Editor.
3. Verify `.env` has `PI_SANDBOX=true`, `VITE_PI_SANDBOX=true`, `ENABLE_WALLET_TRANSFERS=false`, and your Testnet `PI_API_KEY` + `GEMINI_API_KEY`.
4. Run `npm install && npm run build`.
5. Sign in inside Pi Browser Sandbox with `@waeliame` to unlock **Curriculum Admin** and verify Test-π checkout flows.
