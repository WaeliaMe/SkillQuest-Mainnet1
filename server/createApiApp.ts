import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  deleteCourseFromStore,
  getCourseByIdFromStore,
  listCoursesFromStore,
  listCourseVersionsFromStore,
  publishOrUnpublishCourseInStore,
  readStudentProgressFromStore,
  recordQuizAttemptInStore,
  restoreCourseVersionFromStore,
  saveCourseInStore,
  saveProjectSubmissionInStore,
  upsertLessonProgressInStore,
  writeStudentEnrollmentInStore,
} from './curriculumStore.ts';

const envLocalPath = path.resolve(process.cwd(), '.env.local');
const parsedLocalEnv: Record<string, string> = fs.existsSync(envLocalPath)
  ? dotenv.parse(fs.readFileSync(envLocalPath, 'utf8'))
  : {};

dotenv.config({ path: envLocalPath });
dotenv.config();

const PI_COOKIE_NAME = 'sq_pi_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

function sanitizeEnvSecret(raw: string | undefined): string {
  return (raw || '').trim().replace(/^["']+|["']+$/g, '').trim();
}

function getConfiguredPiApiKey(): string | null {
  const candidates = [
    process.env.PI_API_KEY,
    parsedLocalEnv.PI_API_KEY,
    process.env.PI_SERVER_API_KEY,
    parsedLocalEnv.PI_SERVER_API_KEY,
    process.env.PI_SANDBOX_API_KEY,
    parsedLocalEnv.PI_SANDBOX_API_KEY,
    process.env.PI_NETWORK_API_KEY,
    parsedLocalEnv.PI_NETWORK_API_KEY,
  ];
  for (const candidate of candidates) {
    const trimmed = sanitizeEnvSecret(candidate);
    if (trimmed && trimmed !== 'MY_PI_API_KEY') {
      return trimmed;
    }
  }
  return null;
}

function getConfiguredPiWalletSeed(): string | null {
  const candidates = [
    process.env.PI_WALLET_PRIVATE_SEED,
    parsedLocalEnv.PI_WALLET_PRIVATE_SEED,
    process.env.PI_APP_WALLET_SEED,
    parsedLocalEnv.PI_APP_WALLET_SEED,
  ];
  for (const candidate of candidates) {
    const trimmed = sanitizeEnvSecret(candidate);
    if (trimmed && trimmed.startsWith('S') && trimmed.length >= 40) {
      return trimmed;
    }
  }
  return null;
}

function isSandboxEnvEnabled(): boolean {
  const piVal = sanitizeEnvSecret(process.env.PI_SANDBOX || parsedLocalEnv.PI_SANDBOX);
  return piVal === 'true';
}

const SESSION_SECRET: Buffer = (() => {
  const piKey = getConfiguredPiApiKey();
  const configured =
    sanitizeEnvSecret(process.env.SESSION_SECRET) ||
    sanitizeEnvSecret(process.env.PI_SESSION_SECRET) ||
    (piKey ? `sq-pi-session:${piKey}` : '') ||
    sanitizeEnvSecret(process.env.GEMINI_API_KEY) ||
    sanitizeEnvSecret(process.env.VITE_PI_OAUTH_CLIENT_ID) ||
    'skillquest-mainnet-stable-session-key-v1';
  return crypto.createHash('sha256').update(configured).digest();
})();

interface VerifiedPiUser {
  uid: string;
  username: string;
}

interface SignedPiSessionPayload extends VerifiedPiUser {
  exp: number;
}

function getSupabaseOrigins(): string[] {
  const candidates = [
    parsedLocalEnv.VITE_SUPABASE_URL,
    process.env.VITE_SUPABASE_URL,
  ];
  for (const candidate of candidates) {
    const raw = (candidate || '').trim();
    if (!raw) continue;
    const normalized = /^https?:\/\//i.test(raw)
      ? raw
      : /^[a-z0-9-]+$/i.test(raw)
        ? `https://${raw}.supabase.co`
        : '';
    if (!normalized) continue;
    try {
      const parsed = new URL(normalized);
      const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return [parsed.origin, `${wsProtocol}//${parsed.host}`];
    } catch {
      continue;
    }
  }
  return [];
}

function buildCspHeader(req: Request): string {
  const host = (req.get('x-forwarded-host') || req.hostname || '').toLowerCase();
  const isProxied = Boolean(req.get('x-forwarded-for') || req.get('x-forwarded-host'));
  const isDirectLocalHost = !isProxied && (host === 'localhost' || host === '127.0.0.1');
  const strictSandbox = process.env.PI_SANDBOX_STRICT_CSP === 'true' || isDirectLocalHost;

  const frameAncestors = strictSandbox
    ? "'self' https://sandbox.minepi.com https://minepi.com https://*.pinet.com https://*.minepi.com https://app-cdn.minepi.com http://localhost:* http://127.0.0.1:*"
    : "'self' https://sandbox.minepi.com https://minepi.com https://*.pinet.com https://*.minepi.com https://app-cdn.minepi.com https://aistudio.google.com http://localhost:* http://127.0.0.1:*";

  const connectSources = [
    "'self'",
    'https://socialchain.app',
    'https://api.minepi.com',
    'https://sdk.minepi.com',
    'https://cdn.jsdelivr.net',
    'https://*.googleapis.com',
    'https://identitytoolkit.googleapis.com',
    'https://securetoken.googleapis.com',
    'https://firestore.googleapis.com',
    'https://*.firebaseio.com',
    'wss://*.firebaseio.com',
    'https://accounts.google.com',
    ...getSupabaseOrigins(),
  ].join(' ');

  return `frame-ancestors ${frameAncestors}; connect-src ${connectSources}`;
}

function signPiSession(user: VerifiedPiUser): string {
  const payload: SignedPiSessionPayload = {
    uid: user.uid,
    username: user.username,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyPiSessionCookie(rawCookie: string | undefined): VerifiedPiUser | null {
  if (!rawCookie) return null;
  const parts = rawCookie.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SignedPiSessionPayload;
    if (
      typeof parsed.uid !== 'string' ||
      typeof parsed.username !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return { uid: parsed.uid, username: parsed.username };
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  const forwarded = (req.get('x-forwarded-proto') || '').toLowerCase();
  if (forwarded.includes('https')) return true;
  if (req.secure) return true;
  const origin = (req.get('origin') || '').toLowerCase();
  return origin.startsWith('https://');
}

function setPiSessionCookie(req: Request, res: Response, token: string): void {
  const cookieAttrs = isHttpsRequest(req)
    ? `Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`
    : `Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; SameSite=Lax`;
  res.setHeader('Set-Cookie', `${PI_COOKIE_NAME}=${encodeURIComponent(token)}; ${cookieAttrs}`);
}

function clearPiSessionCookie(req: Request, res: Response): void {
  const cookieAttrs = isHttpsRequest(req)
    ? 'Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned'
    : 'Path=/; Max-Age=0; HttpOnly; SameSite=Lax';
  res.setHeader('Set-Cookie', `${PI_COOKIE_NAME}=; ${cookieAttrs}`);
}

function getVerifiedPiUserFromRequest(req: Request): VerifiedPiUser | null {
  const cookies = parseCookies(req.headers.cookie);
  const fromCookie = verifyPiSessionCookie(cookies[PI_COOKIE_NAME]);
  if (fromCookie) return fromCookie;
  const headerToken = req.get('X-Pi-Session')?.trim();
  if (headerToken) {
    return verifyPiSessionCookie(headerToken);
  }
  return null;
}

const piProfileMemoryCache = new Map<string, { profile: Record<string, unknown>; updatedAt: string }>();

function resolvePiProfileDir(): string {
  const primary = path.resolve(process.cwd(), '.data', 'pi-profiles');
  try {
    fs.mkdirSync(primary, { recursive: true });
    return primary;
  } catch {
    const tmpDir = path.resolve('/tmp', 'skillquest-pi-profiles');
    fs.mkdirSync(tmpDir, { recursive: true });
    return tmpDir;
  }
}

function safePiUidFilename(uid: string): string {
  return uid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'pioneer';
}

function readLocalPiProfile(uid: string): { profile: Record<string, unknown>; updatedAt: string } | null {
  const mem = piProfileMemoryCache.get(uid);
  if (mem) return mem;
  try {
    const dir = resolvePiProfileDir();
    const filePath = path.join(dir, `${safePiUidFilename(uid)}.json`);
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as { profile?: Record<string, unknown>; updatedAt?: string };
    if (parsed && parsed.profile && typeof parsed.profile === 'object') {
      const entry = {
        profile: parsed.profile,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
      piProfileMemoryCache.set(uid, entry);
      return entry;
    }
  } catch {
    // Ignore disk read errors
  }
  return null;
}

function writeLocalPiProfile(uid: string, profile: Record<string, unknown>, updatedAt: string): void {
  const entry = { profile, updatedAt };
  if (piProfileMemoryCache.size >= 500) {
    const oldest = piProfileMemoryCache.keys().next().value;
    if (typeof oldest === 'string') piProfileMemoryCache.delete(oldest);
  }
  piProfileMemoryCache.set(uid, entry);
  try {
    const dir = resolvePiProfileDir();
    const filePath = path.join(dir, `${safePiUidFilename(uid)}.json`);
    fs.writeFileSync(filePath, JSON.stringify(entry), 'utf8');
  } catch {
    // Ignore disk write errors on read-only FS
  }
}

function isSameOriginOrClientHeader(req: Request): boolean {
  if (req.get('X-Requested-With') === 'SkillQuest') {
    return true;
  }
  const origin = req.get('Origin');
  const expectedHost = (req.get('X-Forwarded-Host') || req.get('Host') || '').toLowerCase();
  if (!origin || !expectedHost) return false;
  try {
    return new URL(origin).host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
}

export function getConfiguredGeminiApiKey(): string | null {
  const candidates = [
    process.env.GEMINI_API_KEY,
    parsedLocalEnv.GEMINI_API_KEY,
    process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    parsedLocalEnv.GOOGLE_GENERATIVE_AI_API_KEY,
    process.env.GOOGLE_API_KEY,
    parsedLocalEnv.GOOGLE_API_KEY,
  ];
  for (const candidate of candidates) {
    const trimmed = sanitizeEnvSecret(candidate);
    if (trimmed && trimmed !== 'MY_GEMINI_API_KEY') {
      return trimmed;
    }
  }
  return null;
}

function isWalletTransfersTemporarilyLocked(): boolean {
  return sanitizeEnvSecret(process.env.ENABLE_WALLET_TRANSFERS) !== 'true';
}

function getConfiguredOpenAiApiKey(): string | null {
  const candidates = [process.env.OPENAI_API_KEY, parsedLocalEnv.OPENAI_API_KEY];
  for (const candidate of candidates) {
    const trimmed = sanitizeEnvSecret(candidate);
    if (trimmed && trimmed !== 'MY_OPENAI_API_KEY') {
      return trimmed;
    }
  }
  return null;
}

type SupportedLanguage = 'en' | 'ar' | 'fr' | 'es' | 'de' | 'tr';

function parseLanguage(raw: unknown): SupportedLanguage {
  if (raw === 'ar' || raw === 'fr' || raw === 'es' || raw === 'de' || raw === 'tr' || raw === 'en') {
    return raw;
  }
  return 'en';
}

const DEPRECATED_GEMINI_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

function getConfiguredGeminiModel(): string {
  const raw = (process.env.GEMINI_MODEL || parsedLocalEnv.GEMINI_MODEL || '').trim();
  if (!raw || DEPRECATED_GEMINI_MODELS.has(raw)) {
    return 'gemini-4-hydrogen';
  }
  return raw;
}

function isTransientHighDemandError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  const name = (err instanceof Error ? err.name : '').toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    name.includes('timeout') ||
    name.includes('abort') ||
    msg.includes('timeout')
  );
}

function safeJsonParseObject(rawText: string): Record<string, unknown> {
  const stripped = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    const parsed = JSON.parse(stripped) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const firstBrace = stripped.indexOf('{');
    const lastBrace = stripped.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      const sliced = stripped.slice(firstBrace, lastBrace + 1);
      const parsed = JSON.parse(sliced) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    }
  }
  throw new Error('AI returned malformed JSON response.');
}

async function generateTutorContentWithRetry(
  ai: GoogleGenAI,
  primaryModel: string,
  contents: string,
  systemInstruction: string,
  responseSchema: Record<string, unknown>
): Promise<{ text: string; modelUsed: string }> {
  const modelsToTry =
    primaryModel === 'gemini-4-hydrogen'
      ? [primaryModel, 'gemini-3.5-flash-lite']
      : [primaryModel];

  let lastError: unknown;
  for (let i = 0; i < modelsToTry.length; i += 1) {
    const modelName = modelsToTry[i];
    const isFallback = i > 0;
    const maxAttempts = isFallback ? 2 : 1;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        const config: Record<string, unknown> = {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema,
          maxOutputTokens: 8192,
          abortSignal: AbortSignal.timeout(isFallback ? 40_000 : 35_000),
        };
        if (modelName === 'gemini-4-hydrogen') {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        }
        const response = await ai.models.generateContent({
          model: modelName,
          contents,
          config,
        });
        const rawText = (response.text ?? '').trim();
        if (!rawText) {
          throw new Error('Gemini returned an empty response.');
        }
        return { text: rawText, modelUsed: modelName };
      } catch (err: unknown) {
        lastError = err;
        if (isTransientHighDemandError(err)) {
          if (attempt + 1 < maxAttempts) {
            await new Promise((resolve) => setTimeout(resolve, 900));
            continue;
          }
          break;
        }
        throw err;
      }
    }
  }

  throw lastError;
}

const TUTOR_MODE_INSTRUCTIONS: Record<string, string> = {
  'introduce-lesson':
    'Introduce Lesson mode: Welcome the learner personally by name, reference their current level and completed lessons, explain WHY this skill matters, present the core mental model in 3–4 crisp spoken-friendly sentences (clear punctuation, no awkward markdown symbols in prose), include a structured visual diagram/flowchart/concept_map on the board (`shouldShowVisual: true`), and invite them to explore or ask questions.',
  're-explain-gap':
    'Re-explain Gap mode: The learner just struggled on the exercise. Warmly clarify their exact misconception using a simpler mental model and everyday analogy, update the visual board (`shouldShowVisual: true`) to contrast the right vs wrong approach or show step-by-step flow, and end with encouragement to retry the exercise.',
  'teach-me':
    'Teach Me mode: Deliver a crisp, structured explanation of the concept grounded in the learner’s current lesson, walk through how it works, give a concise real-world example, and end with a guiding question to check comprehension before moving forward.',
  'explain-this':
    'Explain This mode: Break down confusing jargon into plain language using everyday analogies, clear contrast tables or diagrams on the Learning Board, and zero unnecessary complexity.',
  'test-knowledge':
    'Test My Knowledge mode: Ask focused diagnostic questions one at a time. Never give away the answer immediately—when the learner answers, evaluate what is right, explain any misconception constructively, and offer a progressive hint if needed.',
  'practice-with-me':
    'Practice With Me mode: Coach the learner through a short hands-on exercise or deliverable step by step. Review their draft or attempt, point out one concrete improvement at a time, and prompt them to refine it.',
  'coach-me':
    'Coach Me mode: Act as a strategic skill coach. Analyze the learner’s completed lessons, quiz scores, understood topics, and gaps in Learning Memory; recommend the highest-leverage next activity and give a specific motivational plan.',
};

const TUTOR_BOARD_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Short title for the visual teaching whiteboard.',
    },
    type: {
      type: Type.STRING,
      enum: [
        'concept',
        'analogy',
        'flowchart',
        'process',
        'concept_map',
        'comparison',
        'chart',
        'pie',
        'timeline',
        'decision',
        'workflow',
        'architecture',
        'code',
        'instructions',
        'summary',
      ],
      description:
        'Visual board format matching the explanation. Choose analogy, code, pie, chart, flowchart, decision, concept_map, architecture, or comparison whenever applicable.',
    },
    summary: {
      type: Type.STRING,
      description: '1-2 sentence synthesis displayed at the top of the visual card.',
    },
    inShort: {
      type: Type.STRING,
      description:
        'Ultra-crisp 1-sentence "In Short" highlight takeaway displayed in the bottom whiteboard bar.',
    },
    keywords: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3-5 key domain terms or concepts being taught on this slide.',
    },
    steps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          step: { type: Type.STRING },
          title: { type: Type.STRING },
          detail: { type: Type.STRING },
        },
        required: ['step', 'title', 'detail'],
      },
      description: 'Optional 3-5 ordered workflow or practical instruction steps.',
    },
    diagramNodes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          role: { type: Type.STRING },
        },
        required: ['label', 'role'],
      },
      description: 'Optional 3-4 connected flowchart/process nodes showing directional flow.',
    },
    timeline: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          marker: { type: Type.STRING },
          title: { type: Type.STRING },
          detail: { type: Type.STRING },
        },
        required: ['marker', 'title', 'detail'],
      },
      description: 'Optional 3-5 chronological or progressive stage milestones.',
    },
    decisionFlow: {
      type: Type.OBJECT,
      properties: {
        startLabel: { type: Type.STRING },
        conditionLabel: { type: Type.STRING },
        yesLabel: { type: Type.STRING },
        yesOutcome: { type: Type.STRING },
        noLabel: { type: Type.STRING },
        noOutcome: { type: Type.STRING },
        resultLabel: { type: Type.STRING },
      },
      required: [
        'startLabel',
        'conditionLabel',
        'yesLabel',
        'yesOutcome',
        'noLabel',
        'noOutcome',
        'resultLabel',
      ],
      description: 'Optional branching condition flowchart (Start -> Condition -> Yes/No -> Result).',
    },
    conceptMap: {
      type: Type.OBJECT,
      properties: {
        center: { type: Type.STRING },
        branches: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              detail: { type: Type.STRING },
            },
            required: ['label', 'detail'],
          },
        },
      },
      required: ['center', 'branches'],
      description: 'Optional concept map with a central idea and 3-4 connected branches.',
    },
    architectureLayers: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          layer: { type: Type.STRING },
          components: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          role: { type: Type.STRING },
        },
        required: ['layer', 'components', 'role'],
      },
      description: 'Optional 2-4 stacked technical architecture layers with components.',
    },
    chartData: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        unit: { type: Type.STRING },
        showTrendLine: { type: Type.BOOLEAN },
        items: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              value: { type: Type.NUMBER },
              highlight: { type: Type.BOOLEAN },
            },
            required: ['label', 'value'],
          },
        },
      },
      required: ['title', 'items'],
      description: 'Optional quantitative bar + trend-line chart comparing metrics, progression, or trade-offs.',
    },
    pieData: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        slices: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              value: { type: Type.NUMBER },
              detail: { type: Type.STRING },
            },
            required: ['label', 'value'],
          },
        },
      },
      required: ['title', 'slices'],
      description: 'Optional 3-5 slice pie/donut chart breaking down shares, proportions, or budgets.',
    },
    analogyBlocks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          badge: { type: Type.STRING },
          label: { type: Type.STRING },
          sublabel: { type: Type.STRING },
          accent: {
            type: Type.STRING,
            enum: ['cyan', 'amber', 'purple', 'lime'],
          },
        },
        required: ['badge', 'label'],
      },
      description: 'Optional 2-4 visual analogy building blocks (value tag above, core label inside, intuitive sublabel).',
    },
    comparison: {
      type: Type.OBJECT,
      properties: {
        headers: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        rows: {
          type: Type.ARRAY,
          items: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
      },
      required: ['headers', 'rows'],
      description: 'Optional compact comparison table (2-3 columns, 2-4 rows).',
    },
    codeExample: {
      type: Type.OBJECT,
      properties: {
        language: { type: Type.STRING },
        title: { type: Type.STRING },
        code: { type: Type.STRING },
        caption: { type: Type.STRING },
      },
      required: ['language', 'title', 'code'],
      description: 'Optional practical code, SQL, or prompt-template snippet.',
    },
    keyTakeaways: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Optional 2-4 crisp bullet takeaways.',
    },
    scenes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          narration: {
            type: Type.STRING,
            description:
              '1-3 natural spoken sentences dedicated strictly to this single video beat.',
          },
          visualKind: {
            type: Type.STRING,
            enum: ['nano_image', 'diagram', 'chart', 'pie', 'example', 'comparison'],
          },
          imagePrompt: {
            type: Type.STRING,
            description:
              'Clean, descriptive English educational illustration prompt for Gemini/ChatGPT image generation (deep midnight indigo lighting, clear visual metaphor, zero cluttered tiny text).',
          },
          keyword: {
            type: Type.STRING,
            description: '1-2 word core keyword for this scene.',
          },
          takeaway: {
            type: Type.STRING,
            description: 'Crisp single-sentence In Short takeaway for this scene.',
          },
          accentColor: {
            type: Type.STRING,
            enum: ['purple', 'cyan', 'lime', 'amber'],
          },
          highlights: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2-3 concise bullet phrases revealed progressively in this scene.',
          },
          analogyBlocks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                badge: { type: Type.STRING },
                label: { type: Type.STRING },
                sublabel: { type: Type.STRING },
                accent: { type: Type.STRING, enum: ['cyan', 'amber', 'purple', 'lime'] },
              },
              required: ['badge', 'label'],
            },
          },
        },
        required: ['id', 'title', 'narration', 'visualKind', 'keyword', 'takeaway'],
      },
      description:
        'Comprehensive sequential video-style explainer scenes aligned with the lesson session outline (8-16 detailed beats per request, expandable up to 100 total sessions without rushing) that appear one beat at a time in sync with spoken narration.',
    },
  },
  required: ['title', 'type', 'summary', 'inShort', 'keywords', 'scenes'],
};

const TUTOR_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description:
        'Well-formatted Markdown reply for the learner using clear paragraphs, bullet/numbered lists, bold highlights, and fenced code blocks when helpful.',
    },
    cycleStage: {
      type: Type.STRING,
      description:
        'Current stage of the 7-step SkillQuest teaching cycle: one of understand, explore, practice, evaluate, improve, apply, reflect.',
    },
    shouldShowVisual: {
      type: Type.BOOLEAN,
      description:
        'True ONLY when a structured diagram, flowchart, concept map, chart, architecture, comparison, or code card genuinely helps teach this turn; false for simple greetings or brief conversational replies.',
    },
    hint: {
      type: Type.STRING,
      description:
        'Optional progressive hint if the learner is attempting a question or exercise without spoiling the full solution.',
    },
    suggestedPrompts: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Three concise next prompts (each under 9 words) tailored to the current learning mode and teaching stage.',
    },
    memoryUpdate: {
      type: Type.OBJECT,
      properties: {
        understoodTopic: {
          type: Type.STRING,
          description: 'Optional short topic name the learner just demonstrated understanding of.',
        },
        gapTopic: {
          type: Type.STRING,
          description: 'Optional short topic name where the learner needs more review.',
        },
        recommendedNext: {
          type: Type.STRING,
          description: 'Optional concise recommended next learning action.',
        },
      },
    },
    boardContent: TUTOR_BOARD_SCHEMA,
  },
  required: ['reply', 'cycleStage', 'shouldShowVisual', 'suggestedPrompts', 'boardContent'],
};

const TUTOR_EVALUATION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    score: {
      type: Type.INTEGER,
      description: 'Honest rubric score from 0 to 100 based on the learner’s actual submission.',
    },
    passed: {
      type: Type.BOOLEAN,
      description: 'True only if score >= 70 and the learner demonstrated genuine understanding of the core objectives.',
    },
    cycleStage: {
      type: Type.STRING,
      description: 'If passed, apply or reflect; if needs work, improve.',
    },
    summary: {
      type: Type.STRING,
      description: '2-3 sentence honest assessment of what the learner submitted.',
    },
    strengths: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '1-3 specific things the learner got right in their submission.',
    },
    mistakes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '0-3 specific gaps, inaccuracies, or missing pieces in their actual submission.',
    },
    improvementGuidance: {
      type: Type.STRING,
      description: 'Concrete guidance explaining how to fix mistakes or elevate the work.',
    },
    applyChallenge: {
      type: Type.STRING,
      description: 'A practical mini-challenge or quest step to apply this concept in the real world.',
    },
    nextRecommendation: {
      type: Type.STRING,
      description: 'Concise next step recommendation for the learner.',
    },
  },
  required: [
    'score',
    'passed',
    'cycleStage',
    'summary',
    'strengths',
    'mistakes',
    'improvementGuidance',
    'applyChallenge',
    'nextRecommendation',
  ],
};

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((req: Request, _res: Response, next: NextFunction) => {
    const reqWithBodyFlag = req as Request & { _body?: boolean };
    if (typeof req.body === 'string') {
      try {
        req.body = JSON.parse(req.body);
      } catch {
        // Leave string body as-is if not JSON
      }
    }
    if (
      req.body !== undefined &&
      req.body !== null &&
      typeof req.body === 'object' &&
      !Buffer.isBuffer(req.body) &&
      !reqWithBodyFlag._body
    ) {
      reqWithBodyFlag._body = true;
    }
    next();
  });
  app.use(express.json({ limit: '256kb' }));

  app.use((req: Request, res: Response, next: NextFunction) => {
    res.removeHeader('X-Frame-Options');
    res.setHeader('Content-Security-Policy', buildCspHeader(req));
    res.setHeader('Permissions-Policy', 'publickey-credentials-get=*');
    next();
  });

  app.get('/validation-key.txt', (_req: Request, res: Response) => {
    const validationKey =
      sanitizeEnvSecret(process.env.PI_VALIDATION_KEY || parsedLocalEnv.PI_VALIDATION_KEY) ||
      'f0e7b64cb40f283a3e0f349c6ddd80e07fb6beeda336b80c5b70f5f4642d427dbf4c3fd08e1da8e972fb75b625ebcd5c1ad1db727ea2e8187b5e6e6b8786e8b1';
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(validationKey);
  });

  app.get('/api/pi/status', async (req: Request, res: Response) => {
    const verified = getVerifiedPiUserFromRequest(req);
    const piApiKey = getConfiguredPiApiKey();
    const piWalletSeed = getConfiguredPiWalletSeed();
    let piApiLiveReachable: boolean | undefined;
    let piApiStatusCode: number | undefined;

    if (req.query.check === '1' && piApiKey) {
      try {
        const probeRes = await fetch('https://api.minepi.com/v2/payments/incomplete_server_payments', {
          method: 'GET',
          headers: {
            Authorization: `Key ${piApiKey}`,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(8_000),
        });
        piApiStatusCode = probeRes.status;
        piApiLiveReachable = probeRes.ok;
      } catch {
        piApiLiveReachable = false;
      }
    }

    res.json({
      sandbox: isSandboxEnvEnabled(),
      piApiConfigured: Boolean(piApiKey),
      a2uConfigured: Boolean(piApiKey && piWalletSeed),
      walletTransfersLocked: isWalletTransfersTemporarilyLocked(),
      piApiLiveReachable,
      piApiStatusCode,
      user: verified,
    });
  });

  app.get('/api/pi/session', (req: Request, res: Response) => {
    const verified = getVerifiedPiUserFromRequest(req);
    res.json({ user: verified });
  });

  app.get('/api/pi/profile', (req: Request, res: Response) => {
    const verified = getVerifiedPiUserFromRequest(req);
    if (!verified) {
      res.status(401).json({ error: 'Pi Network authentication session required.' });
      return;
    }
    const stored = readLocalPiProfile(verified.uid);
    res.json({
      ok: true,
      uid: verified.uid,
      username: verified.username,
      profile: stored?.profile ?? null,
      updatedAt: stored?.updatedAt ?? null,
    });
  });

  app.put('/api/pi/profile', (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }
    const verified = getVerifiedPiUserFromRequest(req);
    if (!verified) {
      res.status(401).json({ error: 'Pi Network authentication session required.' });
      return;
    }
    const incomingProfile = req.body?.profile;
    if (!incomingProfile || typeof incomingProfile !== 'object' || Array.isArray(incomingProfile)) {
      res.status(400).json({ error: 'Valid learner profile payload is required.' });
      return;
    }
    const updatedAt = new Date().toISOString();
    const recordToSave: Record<string, unknown> = {
      ...(incomingProfile as Record<string, unknown>),
      piUsername: verified.username,
      authProvider: 'pi',
      updatedAt,
    };
    writeLocalPiProfile(verified.uid, recordToSave, updatedAt);
    res.json({ ok: true, uid: verified.uid, updatedAt });
  });

  app.post('/api/pi/wallet/withdraw', async (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }

    if (isWalletTransfersTemporarilyLocked()) {
      res.status(403).json({
        error:
          'Pi wallet deposits and withdrawals are temporarily paused until the developer payout wallet is configured. Direct Pi subscription payments remain active.',
        code: 'WALLET_TRANSFERS_LOCKED',
      });
      return;
    }

    const amountRaw = Number(req.body?.amountPi);
    const verified = getVerifiedPiUserFromRequest(req);
    const rawDest =
      typeof req.body?.destination === 'string' ? req.body.destination.trim().slice(0, 128) : '';
    const resolvedDestination =
      rawDest && rawDest !== 'self'
        ? rawDest
        : verified?.username
          ? `@${verified.username}`
          : '';

    if (!Number.isFinite(amountRaw) || amountRaw <= 0 || amountRaw > 100000) {
      res.status(400).json({ error: 'Valid positive Pi withdrawal amount is required.' });
      return;
    }
    if (!resolvedDestination || resolvedDestination.length < 2) {
      res.status(400).json({
        error: 'Sign in with Pi Network or provide a valid Pi destination.',
      });
      return;
    }

    const amountPi = Math.round(amountRaw * 10000) / 10000;
    const sandbox = isSandboxEnvEnabled();
    const piApiKey = getConfiguredPiApiKey();
    const piWalletSeed = getConfiguredPiWalletSeed();

    // When PI_API_KEY + PI_WALLET_PRIVATE_SEED + verified Pi UID exist, execute genuine Pi A2U payment
    if (piApiKey && piWalletSeed && verified?.uid) {
      try {
        const createRes = await fetch('https://api.minepi.com/v2/payments', {
          method: 'POST',
          headers: {
            Authorization: `Key ${piApiKey}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            payment: {
              amount: amountPi,
              memo: `SkillQuest Pi Withdrawal (@${verified.username})`,
              metadata: {
                purpose: 'wallet_withdrawal',
                uid: verified.uid,
                destination: resolvedDestination,
              },
              uid: verified.uid,
            },
          }),
          signal: AbortSignal.timeout(15_000),
        });

        const paymentData = (await createRes.json().catch(() => ({}))) as {
          identifier?: string;
          transaction?: { _links?: { self?: { href?: string } } } | null;
          from_address?: string;
          to_address?: string;
          amount?: number;
          fee?: number;
          network?: string;
          error?: string;
        };

        if (!createRes.ok || !paymentData.identifier || !paymentData.to_address) {
          res.status(502).json({
            error: paymentData.error || 'Pi A2U payment creation failed on Pi Network.',
          });
          return;
        }

        const stellar = await import('@stellar/stellar-sdk');
        const horizonUrl = sandbox
          ? 'https://api.testnet.minepi.com'
          : 'https://api.mainnet.minepi.com';
        const server = new stellar.Horizon.Server(horizonUrl);
        const sourceKeypair = stellar.Keypair.fromSecret(piWalletSeed);
        const account = await server.loadAccount(sourceKeypair.publicKey());
        const baseFee = await server.fetchBaseFee().catch(() => 100000);
        const networkPassphrase = sandbox ? 'Pi Testnet' : 'Pi Network';

        const tx = new stellar.TransactionBuilder(account, {
          fee: String(baseFee),
          networkPassphrase,
        })
          .addOperation(
            stellar.Operation.payment({
              destination: paymentData.to_address,
              asset: stellar.Asset.native(),
              amount: amountPi.toFixed(7),
            })
          )
          .addMemo(stellar.Memo.text(paymentData.identifier))
          .setTimeout(60)
          .build();

        tx.sign(sourceKeypair);
        const submitResult = await server.submitTransaction(tx);
        const txid = submitResult.hash;

        await fetch(
          `https://api.minepi.com/v2/payments/${encodeURIComponent(paymentData.identifier)}/complete`,
          {
            method: 'POST',
            headers: {
              Authorization: `Key ${piApiKey}`,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({ txid }),
            signal: AbortSignal.timeout(15_000),
          }
        );

        res.json({
          ok: true,
          sandbox,
          a2uOnChain: true,
          receiptId: paymentData.identifier,
          txid,
          amountPi,
          destination: resolvedDestination,
          status: 'completed',
          piUsername: verified.username,
          processedAt: new Date().toISOString(),
        });
        return;
      } catch (err) {
        console.error('Pi A2U withdrawal error:', err);
        res.status(502).json({
          error:
            err instanceof Error
              ? `Pi blockchain payout failed: ${err.message}`
              : 'Pi blockchain payout failed.',
        });
        return;
      }
    }

    const receiptId = `${sandbox ? 'tpi' : 'pi'}_wd_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    res.json({
      ok: true,
      sandbox,
      a2uOnChain: false,
      receiptId,
      amountPi,
      destination: resolvedDestination,
      status: 'completed',
      piUsername: verified?.username ?? null,
      processedAt: new Date().toISOString(),
    });
  });

  app.post('/api/pi/verify', async (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }

    const accessToken =
      typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';

    if (!accessToken || accessToken.length > 4096) {
      res.status(400).json({ error: 'Valid Pi access token is required.' });
      return;
    }

    try {
      const piRes = await fetch('https://api.minepi.com/v2/me', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(10_000),
      });

      if (!piRes.ok) {
        const errPayload = await piRes.json().catch(() => ({}));
        console.error('Pi /v2/me verification failed:', piRes.status, errPayload);
        res.status(401).json({
          error: 'Pi Network token verification failed.',
          status: piRes.status,
          details: errPayload,
        });
        return;
      }

      const piData = (await piRes.json()) as { uid?: unknown; username?: unknown };
      if (typeof piData.uid !== 'string' || !piData.uid.trim()) {
        res.status(502).json({ error: 'Invalid user payload returned by Pi Network.' });
        return;
      }

      const verifiedUser: VerifiedPiUser = {
        uid: piData.uid.trim(),
        username:
          typeof piData.username === 'string' && piData.username.trim()
            ? piData.username.trim()
            : 'pioneer',
      };

      const signed = signPiSession(verifiedUser);
      setPiSessionCookie(req, res, signed);
      res.json({ ...verifiedUser, sessionToken: signed });
    } catch (err) {
      console.error('Pi /v2/me request error:', err);
      res.status(502).json({ error: 'Unable to reach Pi Network verification service.' });
    }
  });

  app.post('/api/pi/logout', (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    clearPiSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/pi/payments/approve', async (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }

    const paymentId = typeof req.body?.paymentId === 'string' ? req.body.paymentId.trim() : '';
    if (!paymentId || paymentId.length > 128) {
      res.status(400).json({ error: 'Valid paymentId is required.', code: 'INVALID_INPUT' });
      return;
    }

    const piApiKey = getConfiguredPiApiKey();
    if (!piApiKey) {
      res.status(503).json({
        error: 'PI_API_KEY not configured on server.',
        code: 'PI_UNAVAILABLE',
      });
      return;
    }

    try {
      const piRes = await fetch(
        `https://api.minepi.com/v2/payments/${encodeURIComponent(paymentId)}/approve`,
        {
          method: 'POST',
          headers: {
            Authorization: `Key ${piApiKey}`,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(12_000),
        }
      );
      const data = await piRes.json().catch(() => ({}));
      if (!piRes.ok) {
        res.status(piRes.status).json({
          error: 'Pi Network payment approval failed.',
          details: data,
        });
        return;
      }
      res.json({ ok: true, paymentId, payment: data });
    } catch {
      res.status(502).json({ error: 'Unable to reach Pi Network payments API.' });
    }
  });

  app.post('/api/pi/payments/complete', async (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }

    const paymentId = typeof req.body?.paymentId === 'string' ? req.body.paymentId.trim() : '';
    const txid = typeof req.body?.txid === 'string' ? req.body.txid.trim() : '';
    if (!paymentId || paymentId.length > 128 || !txid || txid.length > 256) {
      res.status(400).json({
        error: 'Valid paymentId and txid are required.',
        code: 'INVALID_INPUT',
      });
      return;
    }

    const piApiKey = getConfiguredPiApiKey();
    if (!piApiKey) {
      res.status(503).json({
        error: 'PI_API_KEY not configured on server.',
        code: 'PI_UNAVAILABLE',
      });
      return;
    }

    try {
      const piRes = await fetch(
        `https://api.minepi.com/v2/payments/${encodeURIComponent(paymentId)}/complete`,
        {
          method: 'POST',
          headers: {
            Authorization: `Key ${piApiKey}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ txid }),
          signal: AbortSignal.timeout(12_000),
        }
      );
      const data = await piRes.json().catch(() => ({}));
      if (!piRes.ok) {
        res.status(piRes.status).json({
          error: 'Pi Network payment completion failed.',
          details: data,
        });
        return;
      }
      res.json({ ok: true, paymentId, txid, payment: data });
    } catch {
      res.status(502).json({ error: 'Unable to reach Pi Network payments API.' });
    }
  });

  const MAX_REDEEMED_AD_CACHE = 2000;
  const redeemedAdIds = new Set<string>();

  app.post('/api/pi/ads/verify', async (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }

    const adId = typeof req.body?.adId === 'string' ? req.body.adId.trim() : '';
    if (!adId || adId.length > 160) {
      res.status(400).json({ error: 'Valid adId is required.', code: 'INVALID_INPUT' });
      return;
    }

    if (redeemedAdIds.has(adId)) {
      res.status(409).json({
        verified: false,
        alreadyRedeemed: true,
        adId,
        error: 'This rewarded ad session has already been redeemed.',
      });
      return;
    }

    const piApiKey = getConfiguredPiApiKey();
    if (!piApiKey) {
      res.json({
        verified: false,
        unconfigured: true,
        adId,
        error: 'Server PI_API_KEY is required to verify Pi Rewarded Ads.',
      });
      return;
    }

    try {
      const piRes = await fetch(
        `https://api.minepi.com/v2/ads_network/status/${encodeURIComponent(adId)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Key ${piApiKey}`,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(10_000),
        }
      );
      const data = (await piRes.json().catch(() => ({}))) as {
        identifier?: string;
        mediator_ack_status?: 'granted' | 'revoked' | 'failed' | null;
        mediator_granted_at?: string | null;
        mediator_revoked_at?: string | null;
        error?: string;
      };
      const verified = piRes.ok && data?.mediator_ack_status === 'granted';
      if (verified) {
        if (redeemedAdIds.size >= MAX_REDEEMED_AD_CACHE) {
          const oldest = redeemedAdIds.values().next().value;
          if (typeof oldest === 'string') {
            redeemedAdIds.delete(oldest);
          }
        }
        redeemedAdIds.add(adId);
      }
      res.json({
        verified,
        adId,
        status: data?.mediator_ack_status ?? null,
        grantedAt: data?.mediator_granted_at ?? null,
        ...(verified
          ? {}
          : {
              error:
                data?.error ||
                (data?.mediator_ack_status
                  ? `Ad reward status is "${data.mediator_ack_status}" instead of "granted".`
                  : `Pi Ads verification failed (HTTP ${piRes.status}).`),
            }),
      });
    } catch {
      res.status(502).json({ verified: false, error: 'Unable to verify Pi Ad right now.' });
    }
  });

  app.get('/api/tutor/status', (_req: Request, res: Response) => {
    const apiKey = getConfiguredGeminiApiKey();
    const openAiKey = getConfiguredOpenAiApiKey();
    res.json({
      available: Boolean(apiKey),
      liveVoiceAvailable: Boolean(apiKey),
      model: getConfiguredGeminiModel(),
      liveModel: 'gemini-4-live',
      ttsModel: 'gemini-3.8-flash-lite-tts',
      imageProviders: {
        gemini: Boolean(apiKey),
        openai: Boolean(openAiKey),
      },
    });
  });

  app.post('/api/tutor/chat', async (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }

    const apiKey = getConfiguredGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error:
          'Live AI Assistant backend is currently unconfigured. Set GEMINI_API_KEY in Settings > Secrets to enable Gemini chat.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    const language = parseLanguage(req.body?.language);
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const contextSummary =
      typeof req.body?.contextSummary === 'string' ? req.body.contextSummary.trim().slice(0, 1800) : '';
    const rawHistory: unknown[] = Array.isArray(req.body?.history)
      ? (req.body.history as unknown[]).slice(-10)
      : [];

    if (!message || message.length > 4000) {
      res.status(400).json({
        error: 'Please enter a message between 1 and 4000 characters.',
        code: 'INVALID_INPUT',
      });
      return;
    }

    const chatLanguageMap: Record<SupportedLanguage, string> = {
      ar: 'LANGUAGE PURITY RULE: Write 100% of prose, headings, transitions, and explanations in fluent, clear Modern Standard Arabic. NEVER switch mid-sentence into English clauses or English transition phrases. Only when citing an essential code keyword, function, or mode name, place the brief token inside backticks (e.g. `print()`) and immediately explain its meaning educationally in Arabic. Be concise, warm, accurate, and encouraging.',
      fr: 'LANGUAGE PURITY RULE: Write 100% of prose, headings, transitions, and explanations in clear, natural French. NEVER switch mid-sentence into English prose or English transition words. Keep only mandatory code keywords/identifiers concisely inside backticks and explain them educationally in French.',
      es: 'LANGUAGE PURITY RULE: Write 100% of prose, headings, transitions, and explanations in clear, natural Spanish. NEVER switch mid-sentence into English prose or English transition words. Keep only mandatory code keywords/identifiers concisely inside backticks and explain them educationally in Spanish.',
      de: 'LANGUAGE PURITY RULE: Write 100% of prose, headings, transitions, and explanations in clear, natural German. NEVER switch mid-sentence into English prose or English transition words. Keep only mandatory code keywords/identifiers concisely inside backticks and explain them educationally in German.',
      tr: 'LANGUAGE PURITY RULE: Write 100% of prose, headings, transitions, and explanations in clear, natural Turkish. NEVER switch mid-sentence into English prose or English transition words. Keep only mandatory code keywords/identifiers concisely inside backticks and explain them educationally in Turkish.',
      en: 'Respond in clear, fluent, natural English. Be concise, warm, accurate, and practical.',
    };

    const systemInstruction = [
      'You are the SkillQuest AI Assistant, Study Organizer & Personal Learning Coach.',
      chatLanguageMap[language],
      'Help learners understand concepts clearly, answer questions directly, give practical micro-examples, and guide their next step.',
      'STUDY ORGANIZATION & PLANNING RULE: When the learner asks you to organize their lessons, build a study plan, prioritize what to study, or decide what to do next, create a clear, structured, actionable schedule (with Step 1, Step 2, Step 3, daily focus, and recommended order) grounded ONLY in the tracks, active courses (such as Python Foundations or their enrolled sub-skills), XP/level, and goals present in Current Learner Context. Do not invent fake courses or claim actions you cannot execute.',
      contextSummary ? `Current Learner Context: ${contextSummary}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const mappedHistory = rawHistory
      .filter(
        (m): m is { role: string; content: string } =>
          Boolean(m) &&
          typeof (m as { role?: unknown }).role === 'string' &&
          typeof (m as { content?: unknown }).content === 'string' &&
          (m as { content: string }).content.trim().length > 0
      )
      .map((m) => ({
        role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
        parts: [{ text: m.content.trim().slice(0, 1500) }],
      }));

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          timeout: 30_000,
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const primaryModel = getConfiguredGeminiModel();
      const modelsToTry =
        primaryModel === 'gemini-4-hydrogen'
          ? [primaryModel, 'gemini-3.5-flash-lite']
          : [primaryModel];

      let replyText = '';
      let modelUsed = primaryModel;
      let lastErr: unknown;

      for (const modelName of modelsToTry) {
        try {
          const chatConfig: Record<string, unknown> = {
            systemInstruction,
            maxOutputTokens: 2048,
          };
          if (modelName === 'gemini-4-hydrogen') {
            chatConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          }

          const chat = ai.chats.create({
            model: modelName,
            history: mappedHistory,
            config: chatConfig,
          });
          const response = await chat.sendMessage({
            message,
            config: {
              abortSignal: AbortSignal.timeout(25_000),
            },
          });
          const text = (response.text ?? '').trim();
          if (text) {
            replyText = text;
            modelUsed = modelName;
            break;
          }
          throw new Error('Gemini returned an empty chat response.');
        } catch (modelErr: unknown) {
          lastErr = modelErr;
          if (!isTransientHighDemandError(modelErr)) {
            throw modelErr;
          }
        }
      }

      if (!replyText) {
        throw lastErr ?? new Error('Unable to generate AI Assistant reply.');
      }

      const defaultPromptsMap: Record<SupportedLanguage, string[]> = {
        ar: ['بسّط لي الفكرة بمثال عملي', 'اختبر فهمي بسؤال سريع', 'ما الخطوة التالية المناسبة؟'],
        fr: ['Donne-moi un exemple concret', 'Teste ma compréhension', 'Quelle est la prochaine étape ?'],
        es: ['Dame un ejemplo práctico', 'Pon a prueba lo aprendido', '¿Cuál es el siguiente paso?'],
        de: ['Gib mir ein Praxisbeispiel', 'Teste mein Verständnis', 'Was ist der nächste Schritt?'],
        tr: ['Pratik bir örnek ver', 'Anladığımı hızlıca test et', 'Sıradaki adım nedir?'],
        en: ['Give me a practical example', 'Quiz me on this briefly', 'What should I learn next?'],
      };

      res.json({
        reply: replyText,
        suggestedPrompts: defaultPromptsMap[language],
        model: modelUsed,
      });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Unexpected Gemini API error.';
      const errName = err instanceof Error ? err.name : '';
      const lower = errMsg.toLowerCase();
      if (
        errName === 'TimeoutError' ||
        errName === 'AbortError' ||
        lower.includes('timeout') ||
        lower.includes('aborted')
      ) {
        res.status(504).json({
          error: 'AI Assistant timed out waiting for Gemini API. Please try again.',
          code: 'AI_TIMEOUT',
        });
        return;
      }
      if (lower.includes('403') || lower.includes('permission') || lower.includes('api_key')) {
        res.status(502).json({
          error:
            'Unable to authenticate with Gemini API. Please check your GEMINI_API_KEY in Settings > Secrets.',
          code: 'API_KEY_INVALID',
        });
        return;
      }
      if (lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
        res.status(429).json({
          error: 'Gemini API rate limit reached temporarily. Please wait a moment and try again.',
          code: 'RATE_LIMITED',
        });
        return;
      }
      if (isTransientHighDemandError(err)) {
        res.status(503).json({
          error: 'Gemini AI is temporarily experiencing high demand. Please retry in a few seconds.',
          code: 'HIGH_DEMAND',
        });
        return;
      }
      res.status(502).json({
        error: `AI Assistant request failed: ${errMsg}`,
        code: 'UPSTREAM_ERROR',
      });
    }
  });

  app.post('/api/tutor/respond', async (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }

    const apiKey = getConfiguredGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error:
          'Live AI Mentor backend is currently unconfigured. Set GEMINI_API_KEY in Settings > Secrets to enable Gemini responses.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'teach-me';
    const language = parseLanguage(req.body?.language);
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const rawCtx = (req.body?.context && typeof req.body.context === 'object'
      ? req.body.context
      : {}) as Record<string, unknown>;
    const context = {
      learnerName: typeof rawCtx.learnerName === 'string' ? rawCtx.learnerName : undefined,
      learnerLevel: typeof rawCtx.learnerLevel === 'number' ? rawCtx.learnerLevel : 1,
      preferredDifficulty:
        typeof rawCtx.preferredDifficulty === 'string' ? rawCtx.preferredDifficulty : 'beginner',
      categoryId: typeof rawCtx.categoryId === 'string' ? rawCtx.categoryId : 'programming',
      categoryName:
        typeof rawCtx.categoryName === 'string' ? rawCtx.categoryName : 'SkillQuest Track',
      subSkillId: typeof rawCtx.subSkillId === 'string' ? rawCtx.subSkillId : 'general',
      subSkillName:
        typeof rawCtx.subSkillName === 'string' ? rawCtx.subSkillName : 'General Learning',
      learningPathTitle:
        typeof rawCtx.learningPathTitle === 'string' ? rawCtx.learningPathTitle : 'SkillQuest Path',
      moduleTitle: typeof rawCtx.moduleTitle === 'string' ? rawCtx.moduleTitle : 'Core Module',
      lessonTitle:
        typeof rawCtx.lessonTitle === 'string' ? rawCtx.lessonTitle : 'Interactive Session',
      lessonObjectives: Array.isArray(rawCtx.lessonObjectives) ? rawCtx.lessonObjectives : [],
      sessionCount: typeof rawCtx.sessionCount === 'number' ? rawCtx.sessionCount : 10,
      sessionOutline: Array.isArray(rawCtx.sessionOutline) ? rawCtx.sessionOutline : [],
      conceptSummary: typeof rawCtx.conceptSummary === 'string' ? rawCtx.conceptSummary : '',
      practicalExample:
        typeof rawCtx.practicalExample === 'string' ? rawCtx.practicalExample : '',
      exerciseTitle:
        typeof rawCtx.exerciseTitle === 'string' ? rawCtx.exerciseTitle : 'Practice Task',
      exercisePrompt: typeof rawCtx.exercisePrompt === 'string' ? rawCtx.exercisePrompt : '',
      learnerNotes: typeof rawCtx.learnerNotes === 'string' ? rawCtx.learnerNotes : undefined,
      completedLessonIds: Array.isArray(rawCtx.completedLessonIds)
        ? rawCtx.completedLessonIds
        : [],
      completedQuestIds: Array.isArray(rawCtx.completedQuestIds) ? rawCtx.completedQuestIds : [],
      recentQuizScores:
        rawCtx.recentQuizScores && typeof rawCtx.recentQuizScores === 'object'
          ? rawCtx.recentQuizScores
          : {},
    };
    const memory =
      req.body?.learningMemory && typeof req.body.learningMemory === 'object'
        ? req.body.learningMemory
        : null;
    const history: unknown[] = Array.isArray(req.body?.history)
      ? (req.body.history as unknown[]).slice(-8)
      : [];

    if (!message || message.length > 4000) {
      res.status(400).json({
        error: 'Please enter a message between 1 and 4000 characters.',
        code: 'INVALID_INPUT',
      });
      return;
    }

    const modeInstruction =
      TUTOR_MODE_INSTRUCTIONS[mode] ?? TUTOR_MODE_INSTRUCTIONS['teach-me'];

    const LANGUAGE_DIRECTIVES: Record<SupportedLanguage, string> = {
      ar: 'STRICT LANGUAGE SEPARATION & EDUCATIONAL CODE FRAMING: Write 100% of learner-facing fields (`reply`, `hint`, `suggestedPrompts`, `boardContent.title`, `boardContent.summary`, `boardContent.inShort`, `boardContent.keywords`, `boardContent.diagramNodes`, `boardContent.timeline`, `boardContent.decisionFlow`, `boardContent.conceptMap`, `boardContent.steps`, `boardContent.chartData`, `boardContent.comparison`, `boardContent.keyTakeaways`, and every `scenes[i].title`, `scenes[i].narration`, `scenes[i].keyword`, `scenes[i].takeaway`, `scenes[i].highlights`, `scenes[i].analogyBlocks`) in natural, eloquent, fluent Modern Standard Arabic. NEVER shift mid-sentence into English prose, English adjectives, or English fillers. Whenever mentioning an unavoidable English code keyword, Python syntax word, function, or system mode, wrap ONLY that brief identifier in backticks (e.g. `print()`, `if`, `while`) and immediately clarify what it means educationally in clear Arabic (except keep `imagePrompt` in English).',
      fr: 'STRICT LANGUAGE SEPARATION & EDUCATIONAL CODE FRAMING: Write 100% of learner-facing fields (`reply`, `hint`, `suggestedPrompts`, `boardContent.*`, and every `scenes[i].*` except `imagePrompt`) in natural, fluent modern French. NEVER switch mid-sentence into English explanations or fillers. When citing a mandatory English code keyword, function, or mode, wrap ONLY that brief identifier in backticks and immediately explain its role in French.',
      es: 'STRICT LANGUAGE SEPARATION & EDUCATIONAL CODE FRAMING: Write 100% of learner-facing fields (`reply`, `hint`, `suggestedPrompts`, `boardContent.*`, and every `scenes[i].*` except `imagePrompt`) in natural, fluent modern Spanish. NEVER switch mid-sentence into English explanations or fillers. When citing a mandatory English code keyword, function, or mode, wrap ONLY that brief identifier in backticks and immediately explain its role in Spanish.',
      de: 'STRICT LANGUAGE SEPARATION & EDUCATIONAL CODE FRAMING: Write 100% of learner-facing fields (`reply`, `hint`, `suggestedPrompts`, `boardContent.*`, and every `scenes[i].*` except `imagePrompt`) in natural, fluent modern German. NEVER switch mid-sentence into English explanations or fillers. When citing a mandatory English code keyword, function, or mode, wrap ONLY that brief identifier in backticks and immediately explain its role in German.',
      tr: 'STRICT LANGUAGE SEPARATION & EDUCATIONAL CODE FRAMING: Write 100% of learner-facing fields (`reply`, `hint`, `suggestedPrompts`, `boardContent.*`, and every `scenes[i].*` except `imagePrompt`) in natural, fluent modern Turkish. NEVER switch mid-sentence into English explanations or fillers. When citing a mandatory English code keyword, function, or mode, wrap ONLY that brief identifier in backticks and immediately explain its role in Turkish.',
      en: 'Language Requirement: Write all learner-facing text in clear, fluent, natural, encouraging English.',
    };
    const languageDirective = LANGUAGE_DIRECTIVES[language];

    const systemInstruction = [
      'You are SkillQuest AI, a live Hybrid AI Mentor & Voice Teacher for an interactive visual classroom (synchronized spoken narration + progressive dynamic visuals + practical evaluation).',
      'Methodology: Guide learners through the 7-stage cycle: 1. Understand -> 2. Explore -> 3. Practice -> 4. Evaluate -> 5. Improve -> 6. Apply -> 7. Reflect.',
      languageDirective,
      'Core Pedagogy Rules:',
      '- Personalize directly to `learnerName` (if provided), `learnerLevel`, and `preferredDifficulty`.',
      '- Write `reply` as natural, speakable prose arranged cleanly step by step so progressive diagram reveals match the narration order.',
      '- REQUIRED: Populate `boardContent.scenes` with comprehensive, unhurried sequential explainer scenes aligned with `lessonSessionOutline` (generate 10-16 deep scenes for a full lesson, or 8-14 sequential continuation scenes when deepening/continuing a lesson toward 100 sessions — NEVER compress or rush core letters, rules, examples, common mistakes, and drills). Each scene MUST have `id`, `title`, `narration` (5-6 rich, natural, unhurried spoken sentences totaling ~85-130 words or ~25-40 seconds of clear classroom explanation: state the core idea clearly, explain WHY it works mentally, walk through each logical step in sequence, illustrate with a concrete worked example, and highlight one common mistake to avoid — never write short 1-sentence narrations), `visualKind`, `imagePrompt` in English, `keyword`, `takeaway`, `accentColor`, `highlights` (2-3 concise visual points, with at least one concrete practical example such as an actual word/phrase/calculation/code line), and `analogyBlocks` (2-3 connected visual step blocks when helpful). Vary `visualKind` across `nano_image`, `diagram`, `chart`, `pie`, `comparison`, and `example`. In `imagePrompt`, describe rich domain-specific visuals suited to the topic (e.g., friendly illustrated rabbit/apple/cafe objects for language vocabulary, dark IDE syntax-colored code editors for coding, bar/trend charts for analytics/finance).',
      '- Never spoil quiz answers or dump full exercise solutions immediately. Give progressive hints and scaffolded steps.',
      '- Populate `boardContent.keywords` (3-4 crisp key terms) and `boardContent.inShort` (one memorable takeaway sentence) whenever teaching a visual beat.',
      '- CRITICAL VISUAL SELECTION: Never return a bare text-only `concept` board when `shouldShowVisual` is true. Pick the specific `boardContent.type` and populate its structured data: for programming/technical lessons set `type: "analogy"` or `"code"` and populate BOTH `analogyBlocks` (2-3 intuitive blocks) AND `codeExample` (clean runnable snippet); for analytics/metrics/finance lessons set `type: "pie"` or `"chart"` and populate `pieData` or `chartData` (`showTrendLine: true`); for logic/conditionals populate `decisionFlow`; for workflows populate `diagramNodes` (3-4 nodes); for conceptual breakdowns populate `conceptMap`; for trade-offs populate `comparison`.',
      `- Active Mode Guidance: ${modeInstruction}`,
    ].join('\n');

    const safeHistoryText = history
      .filter(
        (m: unknown): m is { role: string; content: string } =>
          Boolean(m) &&
          typeof (m as { role?: unknown }).role === 'string' &&
          typeof (m as { content?: unknown }).content === 'string'
      )
      .map(
        (m: { role: string; content: string }) =>
          `${m.role === 'assistant' ? 'Mentor' : 'Learner'}: ${m.content.slice(0, 900)}`
      )
      .join('\n');

    const promptPayload = [
      '=== LEARNER & LESSON CONTEXT ===',
      JSON.stringify(
        {
          learnerName: context.learnerName,
          learnerLevel: context.learnerLevel,
          preferredDifficulty: context.preferredDifficulty,
          preferredLanguage: language,
          categoryName: context.categoryName ?? context.categoryId,
          subSkillName: context.subSkillName,
          learningPathTitle: context.learningPathTitle,
          moduleTitle: context.moduleTitle,
          lessonTitle: context.lessonTitle,
          lessonObjectives: context.lessonObjectives,
          lessonSessionCount: context.sessionCount,
          lessonSessionOutline: context.sessionOutline,
          conceptSummary: context.conceptSummary,
          practicalExample: context.practicalExample,
          exerciseTitle: context.exerciseTitle,
          exercisePrompt: context.exercisePrompt,
          learnerScratchpadNotes: context.learnerNotes || undefined,
          completedLessonsCount: Array.isArray(context.completedLessonIds)
            ? context.completedLessonIds.length
            : 0,
          completedQuestsCount: Array.isArray(context.completedQuestIds)
            ? context.completedQuestIds.length
            : 0,
          recentQuizScores: context.recentQuizScores,
        },
        null,
        2
      ),
      memory ? `=== LEARNING MEMORY ===\n${JSON.stringify(memory, null, 2)}` : '',
      safeHistoryText ? `=== RECENT CONVERSATION ===\n${safeHistoryText}` : '',
      `=== CURRENT LEARNER MESSAGE ===\n${message}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          timeout: 45_000,
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const configuredModel = getConfiguredGeminiModel();
      const { text: rawText, modelUsed } = await generateTutorContentWithRetry(
        ai,
        configuredModel,
        promptPayload,
        systemInstruction,
        TUTOR_RESPONSE_SCHEMA
      );

      const parsed = safeJsonParseObject(rawText);
      const rawBoard =
        parsed.boardContent && typeof parsed.boardContent === 'object'
          ? { ...(parsed.boardContent as Record<string, unknown>) }
          : {};
      const lessonTitleStr =
        typeof context.lessonTitle === 'string' && context.lessonTitle.trim()
          ? context.lessonTitle.trim()
          : 'Core Concept';
      const keywordsArr = Array.isArray(rawBoard.keywords)
        ? rawBoard.keywords.filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
        : [];
      const existingScenes = Array.isArray(rawBoard.scenes)
        ? rawBoard.scenes.filter((s) => Boolean(s) && typeof s === 'object')
        : [];
      const outlineList = Array.isArray(context.sessionOutline)
        ? context.sessionOutline.filter((o: unknown): o is string => typeof o === 'string' && o.trim().length > 0)
        : [];
      const objectivesArr = Array.isArray(context.lessonObjectives)
        ? context.lessonObjectives.filter((o: unknown): o is string => typeof o === 'string' && o.trim().length > 0)
        : [];

      const pickLang = <T,>(map: Record<SupportedLanguage, T>): T => map[language] ?? map.en;

      const extendedTitles = pickLang<string[]>({
        en: [
          'Deep Worked Example & Guided Breakdown',
          'Error Diagnosis: Pitfalls vs Clean Fixes',
          'Progressive Mastery Drill',
          'Real-World Integration & Synthesis',
        ],
        ar: [
          'مثال تطبيقي معمّق خطوة بخطوة',
          'تشخيص الأخطاء الشائعة وتصحيحها',
          'تدريب إتقان متدرّج وموجّه',
          'الربط التطبيقي الشامل قبل التمرين',
        ],
        fr: [
          'Exemple détaillé et analyse pas à pas',
          'Diagnostic des erreurs : pièges vs solutions',
          'Exercice progressif de maîtrise',
          'Synthèse et application concrète',
        ],
        es: [
          'Ejemplo práctico profundo paso a paso',
          'Diagnóstico de errores y correcciones',
          'Práctica progresiva de dominio',
          'Integración real y síntesis final',
        ],
        de: [
          'Vertieftes Praxisbeispiel Schritt für Schritt',
          'Fehlerdiagnose: Stolperfallen vs. Lösungen',
          'Schrittweises Meisterschaftstraining',
          'Praxis-Integration & Gesamtsynthese',
        ],
        tr: [
          'Derinlemesine Çözümlü Örnek ve Adımlar',
          'Hata Analizi: Yaygın Hatalar ve Doğru Çözümler',
          'Kademeli Ustalık Alıştırması',
          'Gerçek Dünya Entegrasyonu ve Özet',
        ],
      });

      const exampleSnippetStr =
        typeof context.practicalExample === 'string' && context.practicalExample.trim()
          ? context.practicalExample.trim()
          : lessonTitleStr;
      const exampleLabelPrefix = pickLang({
        en: 'Example:',
        ar: 'مثال عملي:',
        fr: 'Exemple :',
        es: 'Ejemplo:',
        de: 'Beispiel:',
        tr: 'Örnek:',
      });
      const summaryText =
        typeof rawBoard.summary === 'string' && rawBoard.summary.trim()
          ? rawBoard.summary.trim()
          : typeof context.conceptSummary === 'string' && context.conceptSummary.trim()
            ? context.conceptSummary.trim()
            : lessonTitleStr;
      const inShortText =
        (typeof rawBoard.inShort === 'string' && rawBoard.inShort.trim()) ||
        objectivesArr[0] ||
        lessonTitleStr;
      const exercisePromptText =
        typeof context.exercisePrompt === 'string' && context.exercisePrompt.trim()
          ? context.exercisePrompt.trim()
          : exampleSnippetStr;
      const exerciseTitleText =
        typeof context.exerciseTitle === 'string' && context.exerciseTitle.trim()
          ? context.exerciseTitle.trim()
          : lessonTitleStr;

      const buildFullNarration = (
        focusTitle: string,
        primaryPoint: string,
        pitfallTip: string,
        practiceNote: string
      ) =>
        pickLang({
          ar: `في هذه الجلسة بعنوان "${focusTitle}" ضمن درس "${lessonTitleStr}"، نأخذ وقتنا الكافي لفهم الفكرة من جذورها دون استعجال. ${primaryPoint} ولماذا يهمنا هذا المفهوم عملياً؟ لأنه يمنحك قاعدة ذهنية واضحة تربط الأسباب بالنتائج بدلاً من الحفظ السطحي. لاحظ المثال التالي خطوة بخطوة: ${exampleSnippetStr}. انتبه أيضاً إلى الخطأ الشائع الذي نريد تجنّبه هنا: ${pitfallTip}. وأخيراً اربط هذا الفهم مباشرة بتطبيقك العملي: ${practiceNote}`,
          fr: `Dans cette séance intitulée « ${focusTitle} » au sein de « ${lessonTitleStr} », prenons le temps d’explorer l’idée en profondeur sans précipitation. ${primaryPoint} Comprendre la logique sous-jacente vous donne un repère solide plutôt qu’une mémorisation mécanique. Observons ensemble l’exemple concret étape par étape : ${exampleSnippetStr}. Restez vigilant face à ce piège courant : ${pitfallTip}. Enfin, reliez directement cette notion à votre pratique : ${practiceNote}`,
          es: `En esta sesión sobre "${focusTitle}" dentro de "${lessonTitleStr}", nos tomamos el tiempo necesario para comprender cada detalle con claridad. ${primaryPoint} Entender por qué funciona así te da un criterio sólido en lugar de memorizar reglas sueltas. Recorramos paso a paso este ejemplo concreto: ${exampleSnippetStr}. Presta especial atención al error habitual que conviene evitar aquí: ${pitfallTip}. Por último, conecta esta idea directamente con tu práctica: ${practiceNote}`,
          de: `In dieser Einheit zu „${focusTitle}“ innerhalb von „${lessonTitleStr}“ nehmen wir uns bewusst Zeit, jedes Detail klar zu durchdringen. ${primaryPoint} Zu verstehen, warum etwas funktioniert, ersetzt reines Auswendiglernen durch echte Sicherheit. Gehen wir dieses konkrete Beispiel Schritt für Schritt durch: ${exampleSnippetStr}. Achte besonders auf diese typische Fehlerquelle: ${pitfallTip}. Übertrage diese Erkenntnis nun direkt in deine Praxis: ${practiceNote}`,
          tr: `"${lessonTitleStr}" dersi içindeki "${focusTitle}" oturumunda konuyu acele etmeden temelden kavrayacağız. ${primaryPoint} Mantığın neden böyle işlediğini görmek ezber yerine kalıcı ustalık kazandırır. Şimdi şu somut örneği adım adım inceleyelim: ${exampleSnippetStr}. Kaçınmamız gereken yaygın hataya da dikkat edelim: ${pitfallTip}. Son olarak bu bilgiyi doğrudan uygulamana taşı: ${practiceNote}`,
          en: `In this session on "${focusTitle}" inside "${lessonTitleStr}", we take the time to unpack every layer clearly without rushing. ${primaryPoint} Understanding why this works gives you a reliable mental model instead of memorizing isolated rules. Let us walk through it step by step with a concrete example: ${exampleSnippetStr}. Watch out for the common pitfall to avoid here: ${pitfallTip}. Finally, carry this insight directly into your practice: ${practiceNote}`,
        });

      const scene2Title =
        outlineList[1] ||
        keywordsArr[1] ||
        pickLang({
          en: 'Core Structure',
          ar: 'البنية والمكونات الأساسية',
          fr: 'Structure fondamentale',
          es: 'Estructura fundamental',
          de: 'Grundstruktur',
          tr: 'Temel Yapı',
        });
      const scene3Title =
        outlineList[2] ||
        pickLang({
          en: 'Step-by-Step Mechanism',
          ar: 'آلية العمل خطوة بخطوة',
          fr: 'Mécanisme étape par étape',
          es: 'Mecanismo paso a paso',
          de: 'Schritt-für-Schritt-Ablauf',
          tr: 'Adım Adım İşleyiş',
        });
      const scene4Title =
        outlineList[3] ||
        pickLang({
          en: 'Real-World Illustrated Example',
          ar: 'مثال واقعي مصوّر',
          fr: 'Exemple concret illustré',
          es: 'Ejemplo práctico ilustrado',
          de: 'Anschauliches Praxisbeispiel',
          tr: 'Gerçek Hayat Örneği',
        });
      const scene5Title =
        outlineList[4] ||
        pickLang({
          en: 'Common Mistakes vs Best Practice',
          ar: 'الأخطاء الشائعة مقابل الأسلوب الصحيح',
          fr: 'Erreurs courantes vs bonnes pratiques',
          es: 'Errores comunes vs buenas prácticas',
          de: 'Typische Fehler vs. Best Practice',
          tr: 'Yaygın Hatalar ve Doğru Yaklaşım',
        });
      const scene6Title =
        outlineList[5] ||
        pickLang({
          en: 'Guided Walkthrough',
          ar: 'تطبيق عملي موجّه',
          fr: 'Application guidée',
          es: 'Práctica guiada',
          de: 'Geführte Umsetzung',
          tr: 'Rehberli Uygulama',
        });

      const kwLabels = pickLang({
        en: ['Concept', 'Structure', 'Process', 'Example', 'Contrast', 'Practice', 'Deepen', 'Verify', 'Drill', 'Mastery'],
        ar: ['المفهوم', 'البنية', 'التسلسل', 'المثال', 'المقارنة', 'التطبيق', 'التعمّق', 'التحقق', 'التدريب', 'الإتقان'],
        fr: ['Concept', 'Structure', 'Processus', 'Exemple', 'Contraste', 'Pratique', 'Approfondir', 'Vérifier', 'Exercice', 'Maîtrise'],
        es: ['Concepto', 'Estructura', 'Proceso', 'Ejemplo', 'Contraste', 'Práctica', 'Profundizar', 'Verificar', 'Ejercicio', 'Dominio'],
        de: ['Konzept', 'Struktur', 'Ablauf', 'Beispiel', 'Vergleich', 'Praxis', 'Vertiefung', 'Prüfung', 'Training', 'Meisterschaft'],
        tr: ['Kavram', 'Yapı', 'Süreç', 'Örnek', 'Karşılaştırma', 'Uygulama', 'Derinleşme', 'Doğrulama', 'Alıştırma', 'Ustalık'],
      });

      const fallbackSceneTemplates = [
        {
          id: 'scene-1',
          title:
            outlineList[0] ||
            (typeof rawBoard.title === 'string' && rawBoard.title.trim()
              ? rawBoard.title
              : lessonTitleStr),
          narration: buildFullNarration(
            outlineList[0] || lessonTitleStr,
            summaryText,
            pickLang({
              ar: 'الانتقال للتطبيق قبل استيعاب الفكرة المحورية التي يرتكز عليها الدرس.',
              fr: 'Passer directement aux exercices sans comprendre le principe central.',
              es: 'Pasar directo a los ejercicios antes de comprender el principio central.',
              de: 'Direkt in Übungen springen, bevor das Grundprinzip verstanden ist.',
              tr: 'Temel kavramı anlamadan doğrudan alıştırmaya geçmek.',
              en: 'Jumping straight into exercises before grasping the underlying core concept.',
            }),
            inShortText
          ),
          visualKind: 'nano_image',
          imagePrompt: `Atmospheric educational illustration introducing "${lessonTitleStr}" in ${String(
            context.subSkillName ?? 'this track'
          )}.`,
          keyword: keywordsArr[0] ?? kwLabels[0],
          takeaway: inShortText,
          accentColor: 'purple',
          highlights: [
            objectivesArr[0] || lessonTitleStr,
            `${exampleLabelPrefix} ${exampleSnippetStr.slice(0, 120)}`,
          ],
        },
        {
          id: 'scene-2',
          title: scene2Title,
          narration: buildFullNarration(
            scene2Title,
            objectivesArr[0] || summaryText,
            pickLang({
              ar: 'الخلط بين أجزاء البنية الأساسية أو إغفال العلاقة بينها.',
              fr: 'Confondre les différents composants ou ignorer leur lien.',
              es: 'Confundir los componentes básicos o pasar por alto cómo se conectan.',
              de: 'Einzelne Bausteine verwechseln oder ihr Zusammenspiel übersehen.',
              tr: 'Temel bileşenleri karıştırmak veya aralarındaki bağlantıyı atlamak.',
              en: 'Confusing the individual building blocks or skipping how they connect together.',
            }),
            objectivesArr[1] || inShortText
          ),
          visualKind: 'diagram',
          imagePrompt: `Structured 3-step visual breakdown of key building blocks in "${lessonTitleStr}".`,
          keyword: keywordsArr[1] ?? kwLabels[1],
          takeaway: objectivesArr[0] || lessonTitleStr,
          accentColor: 'cyan',
          highlights: [
            objectivesArr[0] || lessonTitleStr,
            objectivesArr[1] || `${exampleLabelPrefix} ${exampleSnippetStr.slice(0, 110)}`,
          ],
          analogyBlocks: [
            {
              badge: pickLang({ ar: '١ · الأساس', fr: '1 · Base', es: '1 · Base', de: '1 · Kern', tr: '1 · Öz', en: '1 · Core' }),
              label: keywordsArr[0] ?? lessonTitleStr.slice(0, 24),
              sublabel: (objectivesArr[0] || lessonTitleStr).slice(0, 36),
              accent: 'cyan',
            },
            {
              badge: pickLang({ ar: '٢ · الآلية', fr: '2 · Méthode', es: '2 · Método', de: '2 · Ablauf', tr: '2 · Yöntem', en: '2 · Method' }),
              label: keywordsArr[1] ?? scene2Title.slice(0, 24),
              sublabel: (objectivesArr[1] || exampleSnippetStr).slice(0, 36),
              accent: 'amber',
            },
            {
              badge: pickLang({ ar: '٣ · النتيجة', fr: '3 · Résultat', es: '3 · Resultado', de: '3 · Ergebnis', tr: '3 · Sonuç', en: '3 · Outcome' }),
              label: keywordsArr[2] ?? kwLabels[5],
              sublabel: exampleSnippetStr.slice(0, 36),
              accent: 'lime',
            },
          ],
        },
        {
          id: 'scene-3',
          title: scene3Title,
          narration: buildFullNarration(
            scene3Title,
            objectivesArr[1] || summaryText,
            pickLang({
              ar: 'تنفيذ الخطوات بترتيب عشوائي دون التحقق من مخرجات كل مرحلة.',
              fr: 'Exécuter les étapes dans le désordre sans vérifier les résultats intermédiaires.',
              es: 'Ejecutar los pasos sin orden ni verificar el resultado intermedio.',
              de: 'Schritte ungeordnet ausführen, ohne Zwischenergebnisse zu prüfen.',
              tr: 'Ara çıktıları doğrulamadan adımları rastgele sırayla uygulamak.',
              en: 'Executing steps out of sequence without verifying the intermediate output.',
            }),
            exercisePromptText
          ),
          visualKind: 'diagram',
          imagePrompt: `Clear step-by-step illustrated workflow diagram for "${lessonTitleStr}".`,
          keyword: keywordsArr[2] ?? kwLabels[2],
          takeaway: objectivesArr[1] || lessonTitleStr,
          accentColor: 'amber',
          highlights: [
            objectivesArr[1] || lessonTitleStr,
            `${exampleLabelPrefix} ${exampleSnippetStr.slice(0, 120)}`,
          ],
        },
        {
          id: 'scene-4',
          title: scene4Title,
          narration: buildFullNarration(
            scene4Title,
            `${summaryText} ${objectivesArr[0] || ''}`.trim(),
            pickLang({
              ar: 'حفظ المثال حرفياً دون فهم لماذا صيغ بهذه الطريقة في هذا السياق.',
              fr: 'Copier l’exemple mécaniquement sans comprendre pourquoi chaque élément est choisi.',
              es: 'Copiar el ejemplo mecánicamente sin ver por qué se eligió cada parte.',
              de: 'Das Beispiel mechanisch kopieren, ohne den Grund jedes Details zu verstehen.',
              tr: 'Örneği neden öyle kurulduğunu anlamadan ezberleyip kopyalamak.',
              en: 'Copying the example mechanically without seeing why each part was chosen.',
            }),
            objectivesArr[2] || exercisePromptText
          ),
          visualKind: rawBoard.codeExample ? 'example' : rawBoard.pieData ? 'pie' : 'example',
          imagePrompt: `Concrete visual example depicting "${exampleSnippetStr.slice(0, 140)}".`,
          keyword: keywordsArr[0] ?? kwLabels[3],
          takeaway: exampleSnippetStr.slice(0, 140),
          accentColor: 'lime',
          highlights: [
            `${exampleLabelPrefix} ${exampleSnippetStr.slice(0, 130)}`,
            objectivesArr[1] || objectivesArr[0] || lessonTitleStr,
          ],
        },
        {
          id: 'scene-5',
          title: scene5Title,
          narration: buildFullNarration(
            scene5Title,
            objectivesArr[2] || inShortText,
            pickLang({
              ar: 'التسرع في كتابة الحل أو التطبيق دون مراجعة القاعدة والشروط.',
              fr: 'Se précipiter sans vérifier la structure, la précision ni les cas limites.',
              es: 'Apresurarse sin revisar la precisión, la estructura ni los casos límite.',
              de: 'Überhastet handeln, ohne Struktur und Sonderfälle zu prüfen.',
              tr: 'Yapıyı, doğruluğu ve uç durumları kontrol etmeden acele etmek.',
              en: 'Rushing through details without double-checking precision, edge cases, and structure.',
            }),
            objectivesArr[0] || exerciseTitleText
          ),
          visualKind: rawBoard.chartData ? 'chart' : 'comparison',
          imagePrompt: `Two-column visual contrast illustration for "${lessonTitleStr}".`,
          keyword: keywordsArr[1] ?? kwLabels[4],
          takeaway: objectivesArr[2] || lessonTitleStr,
          accentColor: 'purple',
          highlights: [
            objectivesArr[2] || objectivesArr[0] || lessonTitleStr,
            `${exampleLabelPrefix} ${exampleSnippetStr.slice(0, 110)}`,
          ],
        },
        {
          id: 'scene-6',
          title: scene6Title,
          narration: buildFullNarration(
            scene6Title,
            exercisePromptText,
            pickLang({
              ar: 'محاولة حل التمرين دفعة واحدة بدلاً من تقسيمه إلى خطوات صغيرة واضحة.',
              fr: 'Vouloir tout résoudre d’un bloc au lieu de valider étape par étape.',
              es: 'Intentar resolver toda la tarea de golpe en lugar de validar pasos pequeños.',
              de: 'Alles auf einmal lösen wollen statt kleine Zwischenziele zu prüfen.',
              tr: 'Küçük adımları doğrulamak yerine tüm görevi tek seferde çözmeye çalışmak.',
              en: 'Trying to solve the whole task at once instead of validating small milestones.',
            }),
            exerciseTitleText
          ),
          visualKind: 'diagram',
          imagePrompt: `Guided practical walkthrough diagram showing milestones toward "${exerciseTitleText}".`,
          keyword: keywordsArr[2] ?? kwLabels[5],
          takeaway: exerciseTitleText,
          accentColor: 'cyan',
          highlights: [
            exercisePromptText.slice(0, 120),
            `${exampleLabelPrefix} ${exampleSnippetStr.slice(0, 110)}`,
          ],
        },
        {
          id: 'scene-7',
          title: outlineList[6] || extendedTitles[0],
          narration: buildFullNarration(
            outlineList[6] || extendedTitles[0],
            inShortText,
            pickLang({
              ar: 'تجاهل الترابط بين التفاصيل الفرعية والهدف النهائي للمسار.',
              fr: 'Perdre de vue comment chaque détail soutient l’objectif final.',
              es: 'Perder de vista cómo los detalles refuerzan la meta principal.',
              de: 'Aus dem Blick verlieren, wie Einzelheiten das Gesamtziel stützen.',
              tr: 'Küçük ayrıntıların ana hedefi nasıl desteklediğini gözden kaçırmak.',
              en: 'Losing sight of how minor details reinforce the overarching goal.',
            }),
            objectivesArr[1] || exercisePromptText
          ),
          visualKind: 'example',
          imagePrompt: `Deep practical demonstration visual for "${lessonTitleStr}".`,
          keyword: keywordsArr[0] ?? kwLabels[6],
          takeaway: inShortText,
          accentColor: 'lime',
          highlights: [
            `${exampleLabelPrefix} ${exampleSnippetStr.slice(0, 130)}`,
            objectivesArr[0] || lessonTitleStr,
          ],
        },
        {
          id: 'scene-8',
          title: outlineList[7] || extendedTitles[1],
          narration: buildFullNarration(
            outlineList[7] || extendedTitles[1],
            objectivesArr[1] || exercisePromptText,
            pickLang({
              ar: 'الاكتفاء بأول محاولة دون فحص الحالات الخاصة أو الأخطاء الدقيقة.',
              fr: 'S’arrêter au premier essai sans tester les cas particuliers.',
              es: 'Detenerse tras el primer intento sin comprobar casos límite ni claridad.',
              de: 'Nach dem ersten Versuch aufhören, ohne Grenzfälle zu testen.',
              tr: 'İlk denemede durup sınır durumları veya doğruluğu test etmemek.',
              en: 'Stopping after the first attempt without testing boundary cases or clarity.',
            }),
            inShortText
          ),
          visualKind: 'comparison',
          imagePrompt: `Diagnostic problem-solving visual contrasting pitfalls and clean patterns for "${lessonTitleStr}".`,
          keyword: keywordsArr[1] ?? kwLabels[7],
          takeaway: objectivesArr[1] || lessonTitleStr,
          accentColor: 'amber',
          highlights: [
            objectivesArr[1] || lessonTitleStr,
            `${exampleLabelPrefix} ${exampleSnippetStr.slice(0, 110)}`,
          ],
        },
        {
          id: 'scene-9',
          title: outlineList[8] || extendedTitles[2],
          narration: buildFullNarration(
            outlineList[8] || extendedTitles[2],
            exercisePromptText,
            pickLang({
              ar: 'تجاوز التدريب المتدرج سريعاً دون ترسيخ الخطوات في الذاكرة العملية.',
              fr: 'Sauter la pratique régulière qui forge les automatismes solides.',
              es: 'Omitir la práctica deliberada que consolida la agilidad real.',
              de: 'Gezielte Wiederholung überspringen, die echte Sicherheit aufbaut.',
              tr: 'Kalıcı akıcılık kazandıran kademeli pratiği atlamak.',
              en: 'Skipping deliberate repetition that builds intuitive recall under real conditions.',
            }),
            objectivesArr[2] || exerciseTitleText
          ),
          visualKind: 'chart',
          imagePrompt: `Step-by-step mastery drill diagram for "${lessonTitleStr}".`,
          keyword: keywordsArr[2] ?? kwLabels[8],
          takeaway: exerciseTitleText,
          accentColor: 'purple',
          highlights: [
            exerciseTitleText,
            `${exampleLabelPrefix} ${exampleSnippetStr.slice(0, 110)}`,
          ],
        },
        {
          id: 'scene-10',
          title: outlineList[9] || extendedTitles[3],
          narration: buildFullNarration(
            outlineList[9] || extendedTitles[3],
            `${inShortText} ${summaryText}`.trim(),
            pickLang({
              ar: 'الاكتفاء بالفهم النظري دون تطبيق المهارة على مشروع أو اختبار واقعي.',
              fr: 'Rester dans la théorie sans valider la compétence en situation réelle.',
              es: 'Quedarse en lo teórico sin demostrar dominio en la práctica real.',
              de: 'Im rein Theoretischen bleiben, ohne echte Anwendung zu erproben.',
              tr: 'Kavramları gerçek uygulamada test etmeden yalnızca teoride bırakmak.',
              en: 'Leaving concepts purely theoretical without proving mastery in real practice.',
            }),
            exercisePromptText
          ),
          visualKind: 'nano_image',
          imagePrompt: `Clean executive mastery recap slide summarizing key takeaways for "${lessonTitleStr}".`,
          keyword: keywordsArr[0] ?? kwLabels[9],
          takeaway: inShortText,
          accentColor: 'lime',
          highlights: [
            inShortText,
            `${exampleLabelPrefix} ${exampleSnippetStr.slice(0, 110)}`,
          ],
        },
      ];

      const minStarterScenes = 10;
      const normalizedScenes =
        existingScenes.length >= minStarterScenes
          ? existingScenes.slice(0, 100)
          : existingScenes.length > 0
            ? [
                ...existingScenes,
                ...fallbackSceneTemplates.slice(existingScenes.length, minStarterScenes),
              ]
            : fallbackSceneTemplates;

      rawBoard.scenes = normalizedScenes;

      res.json({
        ...parsed,
        scenes: normalizedScenes,
        boardContent: rawBoard,
        model: modelUsed,
      });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Unexpected Gemini API error.';
      const errName = err instanceof Error ? err.name : '';
      const lower = errMsg.toLowerCase();
      if (
        errName === 'TimeoutError' ||
        errName === 'AbortError' ||
        lower.includes('timeout') ||
        lower.includes('aborted')
      ) {
        res.status(504).json({
          error: 'AI Mentor request timed out waiting for Gemini API. Please try again.',
          code: 'AI_TIMEOUT',
        });
        return;
      }
      if (lower.includes('403') || lower.includes('permission') || lower.includes('api_key')) {
        res.status(502).json({
          error:
            'Unable to authenticate with Gemini API. Please check your GEMINI_API_KEY in Settings > Secrets.',
          code: 'API_KEY_INVALID',
        });
        return;
      }
      if (lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
        res.status(429).json({
          error: 'Gemini API rate limit reached temporarily. Please wait a moment and try again.',
          code: 'RATE_LIMITED',
        });
        return;
      }
      if (isTransientHighDemandError(err)) {
        res.status(503).json({
          error: 'Gemini AI is temporarily experiencing high demand. Please retry in a few seconds.',
          code: 'HIGH_DEMAND',
        });
        return;
      }
      res.status(502).json({
        error: `AI Mentor request failed: ${errMsg}`,
        code: 'UPSTREAM_ERROR',
      });
    }
  });

  app.post('/api/tutor/evaluate', async (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }

    const apiKey = getConfiguredGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error:
          'Live AI Evaluation backend is currently unconfigured. Set GEMINI_API_KEY in Settings > Secrets to evaluate submissions.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    const submission =
      typeof req.body?.submission === 'string' ? req.body.submission.trim() : '';
    const language = parseLanguage(req.body?.language);
    const context =
      req.body?.context && typeof req.body.context === 'object' ? req.body.context : null;
    const completedStepsCount =
      typeof req.body?.completedStepsCount === 'number' ? req.body.completedStepsCount : 0;
    const totalStepsCount =
      typeof req.body?.totalStepsCount === 'number' ? req.body.totalStepsCount : 0;
    const quizAnswered = Boolean(req.body?.quizAnswered);
    const quizCorrect = Boolean(req.body?.quizCorrect);

    if (!submission || submission.length < 10 || submission.length > 4000) {
      const invalidMap: Record<SupportedLanguage, string> = {
        ar: 'اكتب إجابة فعلية للتمرين (10 أحرف على الأقل) قبل إرسالها للتقييم.',
        fr: 'Rédigez une vraie réponse pratique (au moins 10 caractères) avant de l’envoyer pour évaluation.',
        es: 'Escribe una respuesta práctica real (al menos 10 caracteres) antes de enviarla a evaluación.',
        de: 'Schreibe eine echte praktische Antwort (mindestens 10 Zeichen), bevor du sie zur Bewertung sendest.',
        tr: 'Değerlendirmeye göndermeden önce en az 10 karakterlik gerçek bir pratik yanıt yazın.',
        en: 'Write a real exercise response (at least 10 characters) before submitting for AI evaluation.',
      };
      res.status(400).json({
        error: invalidMap[language],
        code: 'INVALID_SUBMISSION',
      });
      return;
    }

    if (!context) {
      res.status(400).json({
        error: 'Lesson context is required to evaluate your submission.',
        code: 'MISSING_CONTEXT',
      });
      return;
    }

    const configuredModel = getConfiguredGeminiModel();
    const evalLangMap: Record<SupportedLanguage, string> = {
      ar: 'STRICT LANGUAGE PURITY: Write 100% of `summary`, `strengths`, `mistakes`, `improvementGuidance`, `applyChallenge`, `nextRecommendation` in clear, fluent Modern Standard Arabic. Keep only brief Python keywords/functions in backticks and immediately clarify them in Arabic.',
      fr: 'STRICT LANGUAGE PURITY: Write 100% of `summary`, `strengths`, `mistakes`, `improvementGuidance`, `applyChallenge`, `nextRecommendation` in clear, fluent French without switching into English prose.',
      es: 'STRICT LANGUAGE PURITY: Write 100% of `summary`, `strengths`, `mistakes`, `improvementGuidance`, `applyChallenge`, `nextRecommendation` in clear, fluent Spanish without switching into English prose.',
      de: 'STRICT LANGUAGE PURITY: Write 100% of `summary`, `strengths`, `mistakes`, `improvementGuidance`, `applyChallenge`, `nextRecommendation` in clear, fluent German without switching into English prose.',
      tr: 'STRICT LANGUAGE PURITY: Write 100% of `summary`, `strengths`, `mistakes`, `improvementGuidance`, `applyChallenge`, `nextRecommendation` in clear, fluent Turkish without switching into English prose.',
      en: 'Language Requirement: Write all evaluation fields in clear, natural English.',
    };
    const systemInstruction = [
      'You are a rigorous yet encouraging SkillQuest AI Mentor & Evaluator.',
      'Assess the learner’s ACTUAL submitted work strictly against the lesson objectives and exercise prompt.',
      evalLangMap[language],
      'Rules:',
      '- Never automatically pass vague, placeholder, off-topic, or one-word answers. Score honestly from 0 to 100.',
      '- Set `passed: true` ONLY when score >= 70 and the learner clearly addressed the exercise requirements.',
      '- List concrete strengths found in their submission, specific mistakes or missing details, and clear guidance to improve.',
      '- Provide a practical `applyChallenge` bridging this lesson to real-world application.',
    ].join('\n');

    const promptPayload = JSON.stringify(
      {
        lesson: {
          subSkillName: context.subSkillName,
          lessonTitle: context.lessonTitle,
          objectives: context.lessonObjectives,
          conceptSummary: context.conceptSummary,
          exerciseTitle: context.exerciseTitle,
          exercisePrompt: context.exercisePrompt,
        },
        learnerStatus: {
          learnerLevel: context.learnerLevel,
          preferredDifficulty: context.preferredDifficulty,
          checklistProgress: `${completedStepsCount}/${totalStepsCount}`,
          quizAnswered,
          quizCorrect,
        },
        actualLearnerSubmission: submission,
      },
      null,
      2
    );

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          timeout: 30_000,
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const { text: rawText, modelUsed } = await generateTutorContentWithRetry(
        ai,
        configuredModel,
        `Evaluate this learner exercise submission:\n\n${promptPayload}`,
        systemInstruction,
        TUTOR_EVALUATION_SCHEMA
      );

      const parsed = safeJsonParseObject(rawText);
      res.json({
        ...parsed,
        model: modelUsed,
        evaluatedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Unexpected evaluation error.';
      const errName = err instanceof Error ? err.name : '';
      const lower = errMsg.toLowerCase();
      if (
        errName === 'TimeoutError' ||
        errName === 'AbortError' ||
        lower.includes('timeout') ||
        lower.includes('aborted')
      ) {
        res.status(504).json({
          error: 'AI evaluation timed out. Please try again.',
          code: 'AI_TIMEOUT',
        });
        return;
      }
      if (lower.includes('429') || lower.includes('quota')) {
        res.status(429).json({
          error: 'Gemini API rate limit reached temporarily. Please wait a moment and try again.',
          code: 'RATE_LIMITED',
        });
        return;
      }
      if (isTransientHighDemandError(err)) {
        res.status(503).json({
          error: 'Gemini AI is temporarily experiencing high demand. Please retry in a few seconds.',
          code: 'HIGH_DEMAND',
        });
        return;
      }
      res.status(502).json({
        error: `AI evaluation failed: ${errMsg}`,
        code: 'UPSTREAM_ERROR',
      });
    }
  });

  function stripTextForSpeech(raw: string): string {
    return raw
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[\r\n]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function ensureWavBase64(base64Audio: string): string {
    const rawBuf = Buffer.from(base64Audio, 'base64');
    if (
      rawBuf.length >= 12 &&
      rawBuf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      rawBuf.subarray(8, 12).toString('ascii') === 'WAVE'
    ) {
      return base64Audio;
    }
    // Wrap raw 24kHz 16-bit mono PCM in a standard 44-byte RIFF/WAVE header
    const sampleRate = 24000;
    const numChannels = 1;
    const bitsPerSample = 16;
    const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
    const blockAlign = (numChannels * bitsPerSample) / 8;
    const dataSize = rawBuf.length;
    const header = Buffer.alloc(44);
    header.write('RIFF', 0);
    header.writeUInt32LE(36 + dataSize, 4);
    header.write('WAVE', 8);
    header.write('fmt ', 12);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(numChannels, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(byteRate, 28);
    header.writeUInt16LE(blockAlign, 32);
    header.writeUInt16LE(bitsPerSample, 34);
    header.write('data', 36);
    header.writeUInt32LE(dataSize, 40);
    return Buffer.concat([header, rawBuf]).toString('base64');
  }

  const ttsAiClientCache = new Map<string, GoogleGenAI>();
  const ttsAudioCache = new Map<string, { audioBase64: string; model: string }>();
  const ttsInFlightRequests = new Map<string, Promise<{ audioBase64: string; model: string }>>();

  function getCachedTtsClient(apiKey: string): GoogleGenAI {
    const existing = ttsAiClientCache.get(apiKey);
    if (existing) return existing;
    const client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        apiVersion: 'v1beta',
        timeout: 25_000,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
    ttsAiClientCache.set(apiKey, client);
    return client;
  }

  const ttsModelCooldownUntil = new Map<string, number>();

  function isQuotaExhaustedError(err: unknown): boolean {
    const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
    return (
      msg.includes('exceeded your current quota') ||
      msg.includes('generaterequestsperday') ||
      msg.includes('free_tier_requests') ||
      msg.includes('limit: 0') ||
      msg.includes('insufficient_quota') ||
      (msg.includes('429') && msg.includes('resource_exhausted'))
    );
  }

  app.post('/api/tutor/tts', async (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }

    const apiKey = getConfiguredGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: 'Gemini Voice TTS is unconfigured.',
        code: 'TTS_UNAVAILABLE',
      });
      return;
    }

    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    const text = stripTextForSpeech(rawText).slice(0, 2800);
    const language = parseLanguage(req.body?.language);
    const voiceTier = req.body?.voiceTier === 'studio' ? 'studio' : 'lite';
    const requestedVoice = req.body?.voiceName;
    const voiceName: 'Zephyr' | 'Kore' | 'Puck' | 'Fenrir' | 'Charon' =
      requestedVoice === 'Zephyr' ||
      requestedVoice === 'Kore' ||
      requestedVoice === 'Puck' ||
      requestedVoice === 'Fenrir' ||
      requestedVoice === 'Charon'
        ? requestedVoice
        : 'Charon';

    if (!text) {
      res.status(400).json({
        error: 'TTS text must be non-empty.',
        code: 'INVALID_INPUT',
      });
      return;
    }

    const ttsCacheKey = `v2::${voiceTier}::${voiceName}::${language}::${text}`;
    const cachedTts = ttsAudioCache.get(ttsCacheKey);
    if (cachedTts) {
      res.json({
        audioBase64: cachedTts.audioBase64,
        mimeType: 'audio/wav',
        model: cachedTts.model,
        cached: true,
      });
      return;
    }

    const existingInFlight = ttsInFlightRequests.get(ttsCacheKey);
    if (existingInFlight) {
      try {
        const result = await existingInFlight;
        res.json({
          audioBase64: result.audioBase64,
          mimeType: 'audio/wav',
          model: result.model,
          cached: true,
        });
        return;
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : 'TTS request failed.';
        const quotaHit = isQuotaExhaustedError(err);
        res.status(quotaHit ? 429 : isTransientHighDemandError(err) ? 503 : 502).json({
          error: `Gemini TTS failed: ${errMsg}`,
          code: quotaHit ? 'TTS_QUOTA_EXCEEDED' : isTransientHighDemandError(err) ? 'TTS_BUSY' : 'TTS_ERROR',
        });
        return;
      }
    }

    const synthesisWork = (async (): Promise<{ audioBase64: string; model: string }> => {
      const ttsAi = getCachedTtsClient(apiKey);
      const stylePromptByLang: Record<SupportedLanguage, string> = {
        ar: 'Expressive, warm, genuinely human Arabic mentor voice with natural breath pacing, clear Classical/Modern Standard Arabic diction, smooth emotional inflection, and effortless clarity when briefly naming a programming keyword before continuing smoothly in Arabic. Never sound mechanical, flat, or robotic.',
        fr: 'Natural, expressive, genuinely human French educator voice with warm conversational prosody, fluid sentence liaison, and effortless educational pacing when mentioning brief code terms. Never sound mechanical or robotic.',
        es: 'Warm, articulate, genuinely human Spanish educator voice with lively conversational cadence, natural intonation, and clear pedagogical delivery. Never sound mechanical or flat.',
        de: 'Warm, expressive, genuinely human German mentor voice with clear natural phrasing, smooth sentence melody, and engaging classroom warmth. Never sound stiff or synthetic.',
        tr: 'Warm, expressive, genuinely human Turkish educator voice with natural vowel harmony, fluid phrasing, and engaging teaching cadence. Never sound stiff or synthetic.',
        en: 'Warm, articulate, genuinely human mentor voice with natural conversational breath, expressive educational cadence, and lively warmth—never flat, hurried, or robotic.',
      };
      const uniformStylePrompt = stylePromptByLang[language] ?? stylePromptByLang.en;

      const candidateModels =
        voiceTier === 'studio'
          ? ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']
          : ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
      let base64Audio: string | undefined;
      let usedTtsModel = candidateModels[0];
      let lastTtsErr: unknown;
      const now = Date.now();

      for (const modelName of candidateModels) {
        const cooledUntil = ttsModelCooldownUntil.get(modelName) ?? 0;
        if (cooledUntil > now) {
          continue;
        }

        const retryDelaysMs = [0, 350];
        for (let attempt = 0; attempt < retryDelaysMs.length; attempt += 1) {
          if (retryDelaysMs[attempt] > 0) {
            await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[attempt]));
          }
          try {
            const response = await ttsAi.models.generateContent({
              model: modelName,
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text,
                      speechMetadata: {
                        style: uniformStylePrompt,
                      },
                    },
                  ],
                },
              ],
              config: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName },
                  },
                },
                abortSignal: AbortSignal.timeout(30_000),
              },
            });

            const candidateAudio =
              response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (candidateAudio) {
              base64Audio = ensureWavBase64(candidateAudio);
              usedTtsModel = modelName;
              break;
            }
          } catch (attemptErr: unknown) {
            lastTtsErr = attemptErr;
            if (isQuotaExhaustedError(attemptErr)) {
              // Brief 25-second cooldown so transient free-tier throttling recovers without silencing the session
              ttsModelCooldownUntil.set(modelName, Date.now() + 25_000);
              break;
            }
            if (!isTransientHighDemandError(attemptErr)) {
              break;
            }
          }
        }
        if (base64Audio) break;
      }

      if (!base64Audio) {
        if (lastTtsErr) {
          throw lastTtsErr;
        }
        const quotaErr = new Error('Gemini TTS quota temporarily exhausted across free-tier models.') as Error & {
          code?: string;
        };
        quotaErr.code = 'TTS_QUOTA_EXCEEDED';
        throw quotaErr;
      }

      if (ttsAudioCache.size >= 200) {
        const oldestTtsKey = ttsAudioCache.keys().next().value;
        if (oldestTtsKey) ttsAudioCache.delete(oldestTtsKey);
      }
      const entry = { audioBase64: base64Audio, model: usedTtsModel };
      ttsAudioCache.set(ttsCacheKey, entry);
      return entry;
    })().finally(() => {
      ttsInFlightRequests.delete(ttsCacheKey);
    });

    ttsInFlightRequests.set(ttsCacheKey, synthesisWork);

    try {
      const result = await synthesisWork;
      res.json({
        audioBase64: result.audioBase64,
        mimeType: 'audio/wav',
        model: result.model,
      });
    } catch (err: unknown) {
      const errCode = (err as { code?: string })?.code;
      if (errCode === 'EMPTY_TTS_AUDIO') {
        res.status(502).json({
          error: 'No audio returned by Gemini TTS model.',
          code: 'EMPTY_TTS_AUDIO',
        });
        return;
      }
      if (errCode === 'TTS_QUOTA_EXCEEDED' || isQuotaExhaustedError(err)) {
        res.status(429).json({
          error: 'Gemini free-tier TTS quota reached; using consistent local voice.',
          code: 'TTS_QUOTA_EXCEEDED',
        });
        return;
      }
      const errMsg = err instanceof Error ? err.message : 'TTS request failed.';
      res.status(isTransientHighDemandError(err) ? 503 : 502).json({
        error: `Gemini TTS failed: ${errMsg}`,
        code: isTransientHighDemandError(err) ? 'TTS_BUSY' : 'TTS_ERROR',
      });
    }
  });

  // In-memory LRU cache for dual-engine (Gemini + ChatGPT/OpenAI) scene visuals (up to 200 slides)
  const sceneImageCache = new Map<
    string,
    { dataUrl: string; model: string; provider: 'gemini' | 'openai'; caption?: string }
  >();

  const sceneImageInFlight = new Map<
    string,
    Promise<{ dataUrl: string; model: string; provider: 'gemini' | 'openai'; caption?: string }>
  >();

  function isPaidKeyOrQuotaLockError(errMsg: string): boolean {
    const lower = errMsg.toLowerCase();
    if (
      lower.includes('limit: 0') ||
      lower.includes('free tier') ||
      lower.includes('free_tier') ||
      lower.includes('freetier') ||
      lower.includes('billing_hard_limit') ||
      lower.includes('insufficient_quota') ||
      lower.includes('api_key_invalid') ||
      lower.includes('api key not valid') ||
      lower.includes('paid') ||
      lower.includes('403') ||
      lower.includes('permission_denied') ||
      lower.includes('permission') ||
      lower.includes('not enabled') ||
      lower.includes('failed_precondition')
    ) {
      return true;
    }
    if (lower.includes('billing') && !lower.includes('retry in')) {
      return true;
    }
    return false;
  }

  function escapeXmlText(input: string): string {
    return input
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function wrapSvgWords(text: string, maxCharsPerLine: number, maxLines: number): string[] {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (candidate.length <= maxCharsPerLine) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = w;
        if (lines.length >= maxLines) break;
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    return lines;
  }

  function sanitizeGeneratedSvg(
    rawInput: string,
    expectedW: number,
    expectedH: number
  ): string | null {
    const cleaned = rawInput
      .replace(/```(?:svg|xml|html)?/gi, '')
      .replace(/```/g, '')
      .trim();

    const startIdx = cleaned.indexOf('<svg');
    const endIdx = cleaned.lastIndexOf('</svg>');
    if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
      return null;
    }

    let svg = cleaned.slice(startIdx, endIdx + 6);

    // Strip unsafe tags/attributes/external URLs AND remove any raw <text> labels
    // because VideoSceneStage composites crisp responsive HTML/Arabic slide typography centered over the artwork
    svg = svg
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
      .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
      .replace(/<text\b[^>]*>[\s\S]*?<\/text>/gi, '')
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript:/gi, '')
      .replace(/(?:xlink:)?href\s*=\s*(?:"https?:[^"]*"|'https?:[^']*')/gi, '');

    if (!/xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(svg)) {
      svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }

    // Ensure normalized crisp viewBox & seamless full-bleed attributes
    if (/viewBox\s*=\s*["'][^"']*["']/i.test(svg)) {
      svg = svg.replace(/viewBox\s*=\s*["'][^"']*["']/i, `viewBox="0 0 ${expectedW} ${expectedH}"`);
    } else {
      svg = svg.replace('<svg', `<svg viewBox="0 0 ${expectedW} ${expectedH}"`);
    }
    if (/preserveAspectRatio\s*=\s*["'][^"']*["']/i.test(svg)) {
      svg = svg.replace(/preserveAspectRatio\s*=\s*["'][^"']*["']/i, 'preserveAspectRatio="xMidYMid slice"');
    } else {
      svg = svg.replace('<svg', '<svg preserveAspectRatio="xMidYMid slice"');
    }
    svg = svg.replace(/\swidth\s*=\s*["'][^"']*["']/i, '').replace(/\sheight\s*=\s*["'][^"']*["']/i, '');

    // Fix background <rect fill="url(...)"> if Gemini omitted width/height
    svg = svg.replace(
      /<rect(?![^>]*\bwidth=)([^>]*\bfill=["']url\([^"']+\)["'][^>]*?)(\/?)>/i,
      `<rect x="0" y="0" width="${expectedW}" height="${expectedH}"$1$2>`
    );

    // Guarantee a solid full-bleed dark backdrop rect immediately inside <svg>
    svg = svg.replace(
      /(<svg\b[^>]*>)/i,
      `$1\n  <rect x="0" y="0" width="${expectedW}" height="${expectedH}" fill="#070B19"/>`
    );

    // Must contain genuine vector illustration primitives (not an empty shell)
    const primitiveMatches = svg.match(/<(path|circle|ellipse|rect|polygon|polyline|line)\b/gi) ?? [];
    if (primitiveMatches.length < 6) {
      return null;
    }

    // Guard against unescaped ampersands inside attributes/nodes
    svg = svg.replace(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/g, '&amp;');

    return svg;
  }

  type VisualMotif =
    | 'vocab_rabbit_animal'
    | 'vocab_object_food'
    | 'coding_ide'
    | 'ecommerce_store'
    | 'finance_growth'
    | 'security_shield'
    | 'architecture_flow';

  function detectVisualMotif(sceneConcept: string, lessonTitle?: string): VisualMotif {
    const text = `${sceneConcept} ${lessonTitle ?? ''}`.toLowerCase();
    if (/rabbit|bunny|conejo|lapin|kaninchen|tavşan|أرنب|cat|dog|animal|pet/.test(text)) {
      return 'vocab_rabbit_animal';
    }
    if (
      /apple|fruit|coffee|cafe|café|bread|restaurant|food|vocabulary|alphabet|vowel|letter|greeting|pronoun|حرف|أبجد|كلمة|تحية|مفردات/.test(
        text
      )
    ) {
      return 'vocab_object_food';
    }
    if (
      /code|coding|typescript|javascript|python|api|react|html|css|function|loop|array|terminal|database|sql|algorithm|كود|برمج|دالة|متغير/.test(
        text
      )
    ) {
      return 'coding_ide';
    }
    if (
      /ecommerce|e-commerce|store|checkout|cart|funnel|shopify|product|order|aov|sourcing|supplier|تجارة|متجر|سلة|مبيعات|تحويل/.test(
        text
      )
    ) {
      return 'ecommerce_store';
    }
    if (
      /finance|profit|margin|roi|revenue|budget|analytics|metric|chart|kpi|dashboard|مالي|ربح|عائد|تحليل|إحصاء/.test(
        text
      )
    ) {
      return 'finance_growth';
    }
    if (/security|cyber|auth|token|encrypt|firewall|shield|أمن|تشفير|حماية/.test(text)) {
      return 'security_shield';
    }
    return 'architecture_flow';
  }

  function renderHeroIllustrationVector(
    motif: VisualMotif,
    hx: number,
    hy: number,
    hw: number,
    hh: number,
    headline: string,
    codeLines: string[],
    chartBars: Array<{ label: string; value: number }>,
    accentLabel: string
  ): string {
    const cx = hx + Math.round(hw / 2);
    const cy = hy + Math.round(hh / 2);

    if (motif === 'vocab_rabbit_animal') {
      return `
  <g>
    <rect x="${hx}" y="${hy}" width="${hw}" height="${hh}" rx="28" fill="#0A122C" stroke="#38BDF8" stroke-opacity="0.35" stroke-width="1.5"/>
    <ellipse cx="${cx}" cy="${cy + 110}" rx="125" ry="20" fill="#040814" opacity="0.65"/>
    <circle cx="${cx}" cy="${cy - 10}" r="145" fill="#8B5CF6" opacity="0.14"/>
    <!-- Left & Right Ears -->
    <ellipse cx="${cx - 38}" cy="${cy - 92}" rx="20" ry="62" transform="rotate(-10 ${cx - 38} ${cy - 92})" fill="#E2E8F0" stroke="#94A3B8" stroke-width="2"/>
    <ellipse cx="${cx - 38}" cy="${cy - 88}" rx="10" ry="44" transform="rotate(-10 ${cx - 38} ${cy - 88})" fill="#F9A8D4"/>
    <ellipse cx="${cx + 38}" cy="${cy - 92}" rx="20" ry="62" transform="rotate(10 ${cx + 38} ${cy - 92})" fill="#F8FAFC" stroke="#94A3B8" stroke-width="2"/>
    <ellipse cx="${cx + 38}" cy="${cy - 88}" rx="10" ry="44" transform="rotate(10 ${cx + 38} ${cy - 88})" fill="#F9A8D4"/>
    <!-- Body & Tail -->
    <ellipse cx="${cx - 46}" cy="${cy + 68}" rx="22" ry="22" fill="#F8FAFC"/>
    <ellipse cx="${cx}" cy="${cy + 46}" rx="64" ry="56" fill="#F1F5F9" stroke="#CBD5E1" stroke-width="2"/>
    <ellipse cx="${cx}" cy="${cy + 52}" rx="38" ry="36" fill="#FFFFFF"/>
    <!-- Head -->
    <circle cx="${cx}" cy="${cy - 18}" r="48" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="2"/>
    <circle cx="${cx - 18}" cy="${cy - 26}" r="6.5" fill="#0F172A"/>
    <circle cx="${cx + 18}" cy="${cy - 26}" r="6.5" fill="#0F172A"/>
    <circle cx="${cx - 16}" cy="${cy - 28}" r="2.2" fill="#FFFFFF"/>
    <circle cx="${cx + 20}" cy="${cy - 28}" r="2.2" fill="#FFFFFF"/>
    <ellipse cx="${cx - 28}" cy="${cy - 10}" rx="8" ry="5" fill="#FDA4AF" opacity="0.7"/>
    <ellipse cx="${cx + 28}" cy="${cy - 10}" rx="8" ry="5" fill="#FDA4AF" opacity="0.7"/>
    <polygon points="${cx - 6},${cy - 14} ${cx + 6},${cy - 14} ${cx},${cy - 7}" fill="#F472B6"/>
    <path d="M ${cx - 8} ${cy - 3} Q ${cx} ${cy + 4} ${cx + 8} ${cy - 3}" fill="none" stroke="#475569" stroke-width="2.5" stroke-linecap="round"/>
    <!-- Whiskers -->
    <line x1="${cx - 26}" y1="${cy - 12}" x2="${cx - 62}" y2="${cy - 18}" stroke="#94A3B8" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="${cx - 26}" y1="${cy - 6}" x2="${cx - 62}" y2="${cy - 5}" stroke="#94A3B8" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="${cx + 26}" y1="${cy - 12}" x2="${cx + 62}" y2="${cy - 18}" stroke="#94A3B8" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="${cx + 26}" y1="${cy - 6}" x2="${cx + 62}" y2="${cy - 5}" stroke="#94A3B8" stroke-width="1.8" stroke-linecap="round"/>
    <!-- Paws & Carrot Accent -->
    <ellipse cx="${cx - 24}" cy="${cy + 94}" rx="18" ry="11" fill="#E2E8F0"/>
    <ellipse cx="${cx + 24}" cy="${cy + 94}" rx="18" ry="11" fill="#E2E8F0"/>
    <polygon points="${cx + 76},${cy + 44} ${cx + 122},${cy + 62} ${cx + 84},${cy + 92}" fill="#FB923C"/>
    <path d="M ${cx + 106} ${cy + 52} Q ${cx + 116} ${cy + 32} ${cx + 128} ${cy + 38}" fill="none" stroke="#4ADE80" stroke-width="4" stroke-linecap="round"/>
    <!-- Word Callout Ribbon -->
    <rect x="${cx - 110}" y="${hy + hh - 56}" width="220" height="38" rx="19" fill="#13224A" stroke="#B6F36A" stroke-opacity="0.7"/>
    <text x="${cx}" y="${hy + hh - 32}" text-anchor="middle" fill="#D9F99D" font-size="16" font-weight="800" font-family="system-ui, -apple-system, sans-serif">${escapeXmlText(accentLabel.slice(0, 28))}</text>
  </g>`;
    }

    if (motif === 'vocab_object_food') {
      return `
  <g>
    <rect x="${hx}" y="${hy}" width="${hw}" height="${hh}" rx="28" fill="#0A122C" stroke="#38BDF8" stroke-opacity="0.35" stroke-width="1.5"/>
    <circle cx="${cx}" cy="${cy - 8}" r="142" fill="#38BDF8" opacity="0.12"/>
    <ellipse cx="${cx}" cy="${cy + 108}" rx="120" ry="18" fill="#040814" opacity="0.6"/>
    <!-- Illustrated Apple & Coffee Cup Study Desk -->
    <path d="M ${cx - 14} ${cy - 72} C ${cx - 58} ${cy - 76}, ${cx - 88} ${cy - 32}, ${cx - 72} ${cy + 26} C ${cx - 58} ${cy + 74}, ${cx - 18} ${cy + 82}, ${cx} ${cy + 68} C ${cx + 18} ${cy + 82}, ${cx + 58} ${cy + 74}, ${cx + 72} ${cy + 26} C ${cx + 88} ${cy - 32}, ${cx + 58} ${cy - 76}, ${cx + 14} ${cy - 72} Z" fill="#EF4444" stroke="#FCA5A5" stroke-width="2"/>
    <ellipse cx="${cx - 34}" cy="${cy - 24}" rx="12" ry="28" transform="rotate(-18 ${cx - 34} ${cy - 24})" fill="#FCA5A5" opacity="0.45"/>
    <path d="M ${cx} ${cy - 68} Q ${cx + 4} ${cy - 106} ${cx + 18} ${cy - 114}" fill="none" stroke="#92400E" stroke-width="6" stroke-linecap="round"/>
    <path d="M ${cx + 4} ${cy - 92} Q ${cx + 46} ${cy - 116} ${cx + 58} ${cy - 82} Q ${cx + 30} ${cy - 68} ${cx + 4} ${cy - 92} Z" fill="#4ADE80"/>
    <!-- Sound Wave Arcs -->
    <path d="M ${cx + 96} ${cy - 44} A 42 42 0 0 1 ${cx + 96} ${cy + 36}" fill="none" stroke="#38BDF8" stroke-width="4" stroke-linecap="round"/>
    <path d="M ${cx + 114} ${cy - 60} A 64 64 0 0 1 ${cx + 114} ${cy + 52}" fill="none" stroke="#B6F36A" stroke-width="3.5" stroke-linecap="round" opacity="0.75"/>
    <rect x="${cx - 120}" y="${hy + hh - 56}" width="240" height="38" rx="19" fill="#13224A" stroke="#38BDF8" stroke-opacity="0.65"/>
    <text x="${cx}" y="${hy + hh - 32}" text-anchor="middle" fill="#E0F2FE" font-size="16" font-weight="800" font-family="system-ui, -apple-system, sans-serif">${escapeXmlText(accentLabel.slice(0, 30))}</text>
  </g>`;
    }

    if (motif === 'coding_ide') {
      const safeLines = codeLines.slice(0, 6);
      const lineStep = Math.min(38, Math.floor((hh - 104) / Math.max(1, safeLines.length)));
      return `
  <g>
    <rect x="${hx}" y="${hy}" width="${hw}" height="${hh}" rx="24" fill="#070C1E" stroke="#8B5CF6" stroke-opacity="0.52" stroke-width="1.5"/>
    <rect x="${hx}" y="${hy}" width="${hw}" height="44" rx="24" fill="#111936"/>
    <circle cx="${hx + 26}" cy="${hy + 22}" r="6" fill="#F87171"/>
    <circle cx="${hx + 46}" cy="${hy + 22}" r="6" fill="#FBBF24"/>
    <circle cx="${hx + 66}" cy="${hy + 22}" r="6" fill="#34D399"/>
    <text x="${cx}" y="${hy + 27}" text-anchor="middle" fill="#C4B5FD" font-size="13" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${escapeXmlText(headline.slice(0, 34))}</text>
    ${safeLines
      .map((line, li) => {
        const ly = hy + 82 + li * lineStep;
        return `<text x="${hx + 24}" y="${ly}" fill="#475569" font-size="14" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${li + 1}</text>
    <text x="${hx + 48}" y="${ly}" text-anchor="start" direction="ltr" fill="${
      li === 0 ? '#94A3B8' : li % 3 === 1 ? '#7DD3FC' : li % 3 === 2 ? '#D9F99D' : '#F472B6'
    }" font-size="16" font-weight="600" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${escapeXmlText(line.slice(0, 48))}</text>`;
      })
      .join('\n    ')}
    <rect x="${hx + 22}" y="${hy + hh - 46}" width="${hw - 44}" height="30" rx="10" fill="#102523" stroke="#B6F36A" stroke-opacity="0.45"/>
    <text x="${hx + 38}" y="${hy + hh - 26}" fill="#B6F36A" font-size="13" font-weight="700" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">&gt; output ready</text>
  </g>`;
    }

    if (motif === 'ecommerce_store') {
      const stages = [
        { label: 'Traffic', w: Math.round(hw * 0.72), color: '#38BDF8', pct: '100%' },
        { label: 'Product', w: Math.round(hw * 0.56), color: '#8B5CF6', pct: '48%' },
        { label: 'Cart', w: Math.round(hw * 0.4), color: '#FBBF24', pct: '18%' },
        { label: 'Order', w: Math.round(hw * 0.28), color: '#B6F36A', pct: '4.5%' },
      ];
      const stepH = Math.floor((hh - 108) / stages.length);
      return `
  <g>
    <rect x="${hx}" y="${hy}" width="${hw}" height="${hh}" rx="28" fill="#0A122C" stroke="#38BDF8" stroke-opacity="0.38" stroke-width="1.5"/>
    <text x="${cx}" y="${hy + 40}" text-anchor="middle" fill="#7DD3FC" font-size="15" font-weight="800" font-family="system-ui, -apple-system, sans-serif">${escapeXmlText(accentLabel.slice(0, 34))}</text>
    ${stages
      .map((st, idx) => {
        const sy = hy + 62 + idx * stepH;
        const sx = cx - Math.round(st.w / 2);
        return `<rect x="${sx}" y="${sy}" width="${st.w}" height="${stepH - 14}" rx="16" fill="${st.color}" fill-opacity="0.22" stroke="${st.color}" stroke-width="2"/>
    <text x="${cx}" y="${sy + Math.round((stepH - 14) / 2) + 5}" text-anchor="middle" fill="#F8FAFC" font-size="15" font-weight="800" font-family="system-ui, -apple-system, sans-serif">${st.label} · ${st.pct}</text>`;
      })
      .join('\n    ')}
  </g>`;
    }

    if (motif === 'finance_growth') {
      const bars = chartBars.slice(0, 4);
      const padX = 44;
      const slotW = Math.floor((hw - padX * 2) / Math.max(1, bars.length));
      const barW = Math.min(64, Math.max(30, slotW - 22));
      const baseY = hy + hh - 56;
      const maxBarH = Math.max(80, hh - 130);
      const pts: string[] = [];
      const barsSvg = bars
        .map((bar, bi) => {
          const val = Math.max(15, Math.min(100, Number(bar.value) || 50));
          const bH = Math.round((val / 100) * maxBarH);
          const bxCenter = hx + padX + slotW * bi + Math.round(slotW / 2);
          const bx = bxCenter - Math.round(barW / 2);
          const by = baseY - bH;
          pts.push(`${bxCenter},${by - 12}`);
          const col = bi === bars.length - 1 ? '#B6F36A' : bi % 2 === 0 ? '#38BDF8' : '#8B5CF6';
          return `<rect x="${bx}" y="${by}" width="${barW}" height="${bH}" rx="12" fill="${col}" fill-opacity="0.88"/>
    <text x="${bxCenter}" y="${by - 14}" text-anchor="middle" fill="#F8FAFC" font-size="14" font-weight="800" font-family="system-ui, -apple-system, sans-serif">${val}%</text>
    <text x="${bxCenter}" y="${baseY + 24}" text-anchor="middle" fill="#CBD5E1" font-size="13" font-weight="600" font-family="system-ui, -apple-system, sans-serif">${escapeXmlText(bar.label.slice(0, 11))}</text>`;
        })
        .join('\n    ');
      return `
  <g>
    <rect x="${hx}" y="${hy}" width="${hw}" height="${hh}" rx="28" fill="#0A122C" stroke="#38BDF8" stroke-opacity="0.38" stroke-width="1.5"/>
    <line x1="${hx + 32}" y1="${baseY}" x2="${hx + hw - 32}" y2="${baseY}" stroke="#334155" stroke-width="2"/>
    ${pts.length >= 2 ? `<polyline points="${pts.join(' ')}" fill="none" stroke="#FBBF24" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
    ${barsSvg}
  </g>`;
    }

    if (motif === 'security_shield') {
      return `
  <g>
    <rect x="${hx}" y="${hy}" width="${hw}" height="${hh}" rx="28" fill="#0A122C" stroke="#38BDF8" stroke-opacity="0.38" stroke-width="1.5"/>
    <circle cx="${cx}" cy="${cy - 8}" r="130" fill="none" stroke="#38BDF8" stroke-opacity="0.22" stroke-width="2" stroke-dasharray="6 6"/>
    <circle cx="${cx}" cy="${cy - 8}" r="94" fill="none" stroke="#8B5CF6" stroke-opacity="0.35" stroke-width="2"/>
    <path d="M ${cx} ${cy - 90} L ${cx + 68} ${cy - 60} L ${cx + 68} ${cy + 4} C ${cx + 68} ${cy + 52}, ${cx + 28} ${cy + 82}, ${cx} ${cy + 94} C ${cx - 28} ${cy + 82}, ${cx - 68} ${cy + 52}, ${cx - 68} ${cy + 4} L ${cx - 68} ${cy - 60} Z" fill="#13224A" stroke="#38BDF8" stroke-width="3"/>
    <path d="M ${cx - 24} ${cy + 2} L ${cx - 6} ${cy + 22} L ${cx + 30} ${cy - 18}" fill="none" stroke="#B6F36A" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="${cx - 110}" y="${hy + hh - 54}" width="220" height="36" rx="18" fill="#102523" stroke="#B6F36A" stroke-opacity="0.6"/>
    <text x="${cx}" y="${hy + hh - 31}" text-anchor="middle" fill="#D9F99D" font-size="14" font-weight="800" font-family="system-ui, -apple-system, sans-serif">${escapeXmlText(accentLabel.slice(0, 28))}</text>
  </g>`;
    }

    // architecture_flow default: visual hub & satellite nodes
    return `
  <g>
    <rect x="${hx}" y="${hy}" width="${hw}" height="${hh}" rx="28" fill="#0A122C" stroke="#38BDF8" stroke-opacity="0.35" stroke-width="1.5"/>
    <circle cx="${cx}" cy="${cy}" r="126" fill="none" stroke="#38BDF8" stroke-opacity="0.24" stroke-width="2" stroke-dasharray="5 5"/>
    <line x1="${cx}" y1="${cy}" x2="${cx - 135}" y2="${cy - 64}" stroke="#38BDF8" stroke-width="2.5" opacity="0.7"/>
    <line x1="${cx}" y1="${cy}" x2="${cx + 135}" y2="${cy - 64}" stroke="#8B5CF6" stroke-width="2.5" opacity="0.7"/>
    <line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy + 106}" stroke="#B6F36A" stroke-width="2.5" opacity="0.75"/>
    <circle cx="${cx}" cy="${cy}" r="54" fill="#171E48" stroke="#8B5CF6" stroke-width="3"/>
    <text x="${cx}" y="${cy + 5}" text-anchor="middle" fill="#F8FAFC" font-size="15" font-weight="800" font-family="system-ui, -apple-system, sans-serif">${escapeXmlText(accentLabel.slice(0, 14))}</text>
    <rect x="${cx - 210}" y="${cy - 96}" width="146" height="54" rx="16" fill="#0E1C3D" stroke="#38BDF8" stroke-width="1.8"/>
    <text x="${cx - 137}" y="${cy - 64}" text-anchor="middle" fill="#7DD3FC" font-size="14" font-weight="700" font-family="system-ui, -apple-system, sans-serif">01 · Core</text>
    <rect x="${cx + 64}" y="${cy - 96}" width="146" height="54" rx="16" fill="#161640" stroke="#8B5CF6" stroke-width="1.8"/>
    <text x="${cx + 137}" y="${cy - 64}" text-anchor="middle" fill="#DDD6FE" font-size="14" font-weight="700" font-family="system-ui, -apple-system, sans-serif">02 · Method</text>
    <rect x="${cx - 88}" y="${cy + 78}" width="176" height="52" rx="16" fill="#102523" stroke="#B6F36A" stroke-width="1.8"/>
    <text x="${cx}" y="${cy + 109}" text-anchor="middle" fill="#D9F99D" font-size="14" font-weight="700" font-family="system-ui, -apple-system, sans-serif">03 · Result</text>
  </g>`;
  }

  function renderArtisticFallbackSlideSvg(
    sceneConcept: string,
    aspectRatio: '16:9' | '4:3' | '1:1' | '9:16',
    slideMeta?: {
      sceneNumber?: number;
      totalScenes?: number;
      lessonTitle?: string;
      language?: SupportedLanguage;
    }
  ): { dataUrl: string; model: string; provider: 'gemini'; caption?: string } {
    const dims =
      aspectRatio === '9:16'
        ? { w: 720, h: 1280 }
        : aspectRatio === '1:1'
          ? { w: 960, h: 960 }
          : aspectRatio === '4:3'
            ? { w: 1120, h: 840 }
            : { w: 1440, h: 810 };

    const motif = detectVisualMotif(sceneConcept, slideMeta?.lessonTitle);
    const cleanedTitle =
      slideMeta?.lessonTitle ||
      sceneConcept
        .replace(/Educational presentation slide.*?:\s*/i, '')
        .replace(/Slide \d+ of \d+:\s*/i, '')
        .split(/[.:|]/)[0]
        ?.trim() ||
      'SkillQuest Concept';

    const marginX = Math.round(dims.w * 0.06);
    const innerW = dims.w - marginX * 2;
    const sampleCode = [
      `// ${cleanedTitle.slice(0, 32)}`,
      `function applyConcept(input: number) {`,
      `  const factor = 1.25;`,
      `  return Math.round(input * factor);`,
      `}`,
      `applyConcept(80);`,
    ];
    const sampleBars = [
      { label: 'Step 1', value: 36 },
      { label: 'Step 2', value: 64 },
      { label: 'Step 3', value: 88 },
      { label: 'Mastery', value: 96 },
    ];

    const rawArtwork = renderHeroIllustrationVector(
      motif,
      Math.round(dims.w * 0.08),
      Math.round(dims.h * 0.14),
      Math.round(innerW * 0.84),
      Math.round(dims.h * 0.72),
      cleanedTitle,
      sampleCode,
      sampleBars,
      cleanedTitle.split(' ')[0] || 'Concept'
    ).replace(/<text\b[^>]*>[\s\S]*?<\/text>/gi, '');

    const svg = `<svg viewBox="0 0 ${dims.w} ${dims.h}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="sqBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#060A18"/>
      <stop offset="52%" stop-color="#0D1533"/>
      <stop offset="100%" stop-color="#141038"/>
    </linearGradient>
    <linearGradient id="sqAccent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#38BDF8"/>
      <stop offset="50%" stop-color="#8B5CF6"/>
      <stop offset="100%" stop-color="#B6F36A"/>
    </linearGradient>
    <pattern id="sqDots" width="36" height="36" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.3" fill="#38BDF8" opacity="0.16"/>
    </pattern>
  </defs>
  <rect x="0" y="0" width="${dims.w}" height="${dims.h}" fill="url(#sqBg)"/>
  <rect x="0" y="0" width="${dims.w}" height="${dims.h}" fill="url(#sqDots)"/>
  <circle cx="${dims.w - 180}" cy="130" r="240" fill="#8B5CF6" opacity="0.16"/>
  <circle cx="160" cy="${dims.h - 130}" r="260" fill="#38BDF8" opacity="0.13"/>
  <circle cx="${Math.round(dims.w / 2)}" cy="${Math.round(dims.h / 2)}" r="290" fill="#B6F36A" opacity="0.09"/>
  <g opacity="0.72">
    ${rawArtwork}
  </g>
  <rect x="${Math.round(dims.w * 0.12)}" y="${dims.h - 24}" width="${Math.round(dims.w * 0.76)}" height="3" rx="1.5" fill="url(#sqAccent)" opacity="0.78"/>
</svg>`;

    return {
      dataUrl: `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`,
      model: 'skillquest-motif-illustrator',
      provider: 'gemini',
      caption: 'Illustrated educational slide',
    };
  }

  async function generateAiArtisticSceneSvg(
    apiKey: string,
    sceneConcept: string,
    aspectRatio: '16:9' | '4:3' | '1:1' | '9:16',
    slideMeta?: {
      sceneNumber?: number;
      totalScenes?: number;
      lessonTitle?: string;
      language?: SupportedLanguage;
    }
  ): Promise<{ dataUrl: string; model: string; provider: 'gemini'; caption?: string }> {
    const dims = { w: 1440, h: 810 };

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: 16_000,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });

    const artPrompt = [
      `Design a rich, vibrant, infographic-grade full-bleed 16:9 SVG visual illustration (viewBox="0 0 ${dims.w} ${dims.h}") for an interactive digital classroom slide.`,
      slideMeta?.lessonTitle ? `Lesson context: ${slideMeta.lessonTitle}` : '',
      `Visual subject to illustrate with expressive icons, diagrams & visual metaphors: ${sceneConcept}`,
      '',
      'STRICT ART DIRECTION RULES:',
      `1. Output ONLY raw valid <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dims.w} ${dims.h}" preserveAspectRatio="xMidYMid slice">...</svg> — NO markdown fences, NO commentary.`,
      `2. First element after <defs> MUST be <rect x="0" y="0" width="${dims.w}" height="${dims.h}" fill="url(#bgGrad)"/> covering the full 1440x810 canvas so there are zero transparent edges.`,
      '3. Palette: deep obsidian midnight (#060A18 -> #0D1533 -> #141038) with glowing accents in sky cyan (#38BDF8), electric violet (#8B5CF6), lime (#B6F36A), and warm amber (#FBBF24).',
      '4. Draw bold, unmistakable visual storytelling motifs around the perimeter & sides (connected flow arrows, mini rising chart bars, geometric frames, animals, fruits, books, storefront silhouettes, IDE brackets, shield emblems, sound waves — 18-40 crisp paths/shapes/gradients) with balanced breathing room in the middle so centered interactive diagrams & Arabic examples pop sharply.',
      '5. CRITICAL: Do NOT emit ANY <text> or <tspan> tags inside the SVG! Our slide engine renders crisp responsive Arabic/multilingual diagrams and examples separately on top, so text inside the SVG would clash or clip.',
      '6. Zero <script>, zero <foreignObject>, zero external URLs, zero event handlers.',
    ]
      .filter(Boolean)
      .join('\n');

    const candidateModels: Array<{ model: string; useLowThinking?: boolean }> = [
      { model: 'gemini-4-hydrogen', useLowThinking: true },
      { model: 'gemini-3.5-flash-lite' },
    ];

    for (const candidate of candidateModels) {
      try {
        const config: Record<string, unknown> = {
          maxOutputTokens: 2600,
          abortSignal: AbortSignal.timeout(13_000),
        };
        if (candidate.useLowThinking) {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        }

        const response = await ai.models.generateContent({
          model: candidate.model,
          contents: artPrompt,
          config,
        });

        const rawText = (response.text ?? '').trim();
        const sanitized = rawText ? sanitizeGeneratedSvg(rawText, dims.w, dims.h) : null;
        if (sanitized) {
          const base64 = Buffer.from(sanitized, 'utf8').toString('base64');
          return {
            dataUrl: `data:image/svg+xml;base64,${base64}`,
            model: `${candidate.model} (Free SVG Art)`,
            provider: 'gemini',
            caption: 'AI-illustrated educational slide',
          };
        }
      } catch (err: unknown) {
        if (!isTransientHighDemandError(err)) break;
      }
    }

    return renderArtisticFallbackSlideSvg(sceneConcept, aspectRatio, slideMeta);
  }

  async function generateWithOpenAiImage(
    apiKey: string,
    styledPrompt: string,
    quality: 'lite' | 'hd',
    aspectRatio: '16:9' | '4:3' | '1:1' | '9:16'
  ): Promise<{ dataUrl: string; model: string; provider: 'openai'; caption?: string }> {
    const gptImageSize =
      aspectRatio === '1:1'
        ? '1024x1024'
        : aspectRatio === '9:16'
          ? '1024x1536'
          : '1536x1024';

    const callOpenAi = async (model: 'gpt-image-1' | 'dall-e-3') => {
      const payload: Record<string, unknown> =
        model === 'gpt-image-1'
          ? {
              model: 'gpt-image-1',
              prompt: styledPrompt,
              size: gptImageSize,
              quality: quality === 'hd' ? 'high' : 'medium',
            }
          : {
              model: 'dall-e-3',
              prompt: styledPrompt,
              size:
                aspectRatio === '1:1'
                  ? '1024x1024'
                  : aspectRatio === '9:16'
                    ? '1024x1792'
                    : '1792x1024',
              quality: quality === 'hd' ? 'hd' : 'standard',
              response_format: 'b64_json',
            };

      const res = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(45_000),
      });

      const body = (await res.json().catch(() => ({}))) as {
        data?: Array<{ b64_json?: string; revised_prompt?: string }>;
        error?: { message?: string; code?: string };
      };

      if (!res.ok) {
        const msg = body?.error?.message || `OpenAI HTTP ${res.status}`;
        const err = new Error(msg) as Error & { status?: number };
        err.status = res.status;
        throw err;
      }

      const b64 = body?.data?.[0]?.b64_json;
      if (!b64) {
        throw new Error('OpenAI did not return base64 image data.');
      }

      return {
        dataUrl: `data:image/png;base64,${b64}`,
        model,
        provider: 'openai' as const,
        caption: body?.data?.[0]?.revised_prompt,
      };
    };

    try {
      return await callOpenAi('gpt-image-1');
    } catch (firstErr) {
      const msg = (firstErr instanceof Error ? firstErr.message : '').toLowerCase();
      if (msg.includes('gpt-image-1') || msg.includes('verified') || msg.includes('model')) {
        return await callOpenAi('dall-e-3');
      }
      throw firstErr;
    }
  }

  app.post('/api/tutor/generate-image', async (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }

    const geminiKey = getConfiguredGeminiApiKey();
    const openAiKey = getConfiguredOpenAiApiKey();
    if (!geminiKey && !openAiKey) {
      res.status(503).json({
        error: 'Configure GEMINI_API_KEY in Secrets to enable AI illustrations.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const quality = req.body?.quality === 'hd' ? 'hd' : 'lite';
    const providerPreference =
      req.body?.providerPreference === 'gemini' ||
      req.body?.providerPreference === 'openai' ||
      req.body?.providerPreference === 'auto'
        ? req.body.providerPreference
        : 'gemini';
    const aspectRatio: '16:9' | '4:3' | '1:1' | '9:16' =
      req.body?.aspectRatio === '1:1' ||
      req.body?.aspectRatio === '4:3' ||
      req.body?.aspectRatio === '9:16' ||
      req.body?.aspectRatio === '16:9'
        ? req.body.aspectRatio
        : '16:9';
    const sceneNumber =
      typeof req.body?.sceneNumber === 'number' && req.body.sceneNumber > 0
        ? Math.floor(req.body.sceneNumber)
        : undefined;
    const totalScenes =
      typeof req.body?.totalScenes === 'number' && req.body.totalScenes > 0
        ? Math.floor(req.body.totalScenes)
        : undefined;
    const lessonTitle =
      typeof req.body?.lessonTitle === 'string' ? req.body.lessonTitle.trim().slice(0, 120) : undefined;
    const slideLanguage = parseLanguage(req.body?.language);

    if (!prompt || prompt.length < 4 || prompt.length > 2000) {
      res.status(400).json({
        error: 'Image prompt must be between 4 and 2000 characters.',
        code: 'INVALID_INPUT',
      });
      return;
    }

    const cacheKey = `${providerPreference}::${aspectRatio}::${slideLanguage}::${sceneNumber ?? 0}/${totalScenes ?? 0}::${prompt.toLowerCase()}`;
    const cached = sceneImageCache.get(cacheKey);
    if (cached) {
      res.json({ ...cached, cached: true });
      return;
    }

    const existingInFlight = sceneImageInFlight.get(cacheKey);
    if (existingInFlight) {
      try {
        const result = await existingInFlight;
        res.json({ ...result, cached: true });
        return;
      } catch {
        // Fall through to regeneration if shared promise failed
      }
    }

    const styledPrompt = [
      'Clean modern educational presentation slide visual for an interactive digital classroom.',
      'Deep midnight navy backdrop (#0A0D1E) with crisp violet (#8B5CF6), sky cyan (#38BDF8), and neon lime (#B6F36A) highlights.',
      sceneNumber && totalScenes ? `Include subtle header tag "Scene ${sceneNumber}/${totalScenes}".` : '',
      `Scene concept: ${prompt}`,
    ]
      .filter(Boolean)
      .join(' ');

    const generationWork = (async (): Promise<{
      dataUrl: string;
      model: string;
      provider: 'gemini' | 'openai';
      caption?: string;
    }> => {
      if (providerPreference === 'openai') {
        if (!openAiKey) {
          throw new Error('OpenAI API key is not configured.');
        }
        return await generateWithOpenAiImage(openAiKey, styledPrompt, quality, aspectRatio);
      }

      // Strictly Free-Tier Gemini Art-Directed SVG Scene Generation (never triggers paid image APIs)
      if (geminiKey) {
        return await generateAiArtisticSceneSvg(geminiKey, prompt, aspectRatio, {
          sceneNumber,
          totalScenes,
          lessonTitle,
          language: slideLanguage,
        });
      }

      if (openAiKey && providerPreference === 'auto') {
        return await generateWithOpenAiImage(openAiKey, styledPrompt, quality, aspectRatio);
      }

      return renderArtisticFallbackSlideSvg(prompt, aspectRatio, {
        sceneNumber,
        totalScenes,
        lessonTitle,
        language: slideLanguage,
      });
    })().finally(() => {
      sceneImageInFlight.delete(cacheKey);
    });

    sceneImageInFlight.set(cacheKey, generationWork);

    try {
      const result = await generationWork;
      if (sceneImageCache.size >= 200) {
        const oldestKey = sceneImageCache.keys().next().value;
        if (oldestKey) sceneImageCache.delete(oldestKey);
      }
      sceneImageCache.set(cacheKey, result);
      res.json({ ...result, cached: false });
    } catch (err: unknown) {
      if (providerPreference !== 'openai') {
        const fallbackSlide = renderArtisticFallbackSlideSvg(prompt, aspectRatio, {
          sceneNumber,
          totalScenes,
          lessonTitle,
          language: slideLanguage,
        });
        if (sceneImageCache.size >= 200) {
          const oldestKey = sceneImageCache.keys().next().value;
          if (oldestKey) sceneImageCache.delete(oldestKey);
        }
        sceneImageCache.set(cacheKey, fallbackSlide);
        res.json({ ...fallbackSlide, cached: false });
        return;
      }

      const errMsg = err instanceof Error ? err.message : 'AI image generation failed.';
      const lower = errMsg.toLowerCase();

      if (isPaidKeyOrQuotaLockError(errMsg)) {
        res.status(402).json({
          error: 'OpenAI image generation requires an active billing balance on your OpenAI API key.',
          code: 'PAID_KEY_REQUIRED',
        });
        return;
      }
      if (lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
        res.status(429).json({
          error: 'Image generation rate limit reached temporarily. Please retry in a moment.',
          code: 'RATE_LIMITED',
        });
        return;
      }
      res.status(502).json({
        error: `Image generation failed: ${errMsg}`,
        code: 'IMAGE_GEN_ERROR',
      });
    }
  });

  app.post(
    '/api/tutor/transcribe',
    express.json({ limit: '4mb' }),
    async (req: Request, res: Response) => {
      if (!isSameOriginOrClientHeader(req)) {
        res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
        return;
      }

      const apiKey = getConfiguredGeminiApiKey();
      if (!apiKey) {
        res.status(503).json({
          error: 'Gemini transcription unavailable.',
          code: 'AI_UNAVAILABLE',
        });
        return;
      }

      const audioBase64 =
        typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
      const mimeType =
        typeof req.body?.mimeType === 'string' && req.body.mimeType.startsWith('audio/')
          ? req.body.mimeType
          : 'audio/webm';
      const language = parseLanguage(req.body?.language);

      if (!audioBase64 || audioBase64.length < 32) {
        res.status(400).json({
          error: 'Recorded audio payload is empty.',
          code: 'INVALID_AUDIO',
        });
        return;
      }

      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            timeout: 25_000,
            headers: { 'User-Agent': 'aistudio-build' },
          },
        });

        const transcribePromptMap: Record<SupportedLanguage, string> = {
          ar: 'Transcribe this learner speech accurately into Arabic text (keep English technical terms as spoken). Return only the transcript.',
          fr: 'Transcribe this learner speech accurately into French text. Return only the transcript.',
          es: 'Transcribe this learner speech accurately into Spanish text. Return only the transcript.',
          de: 'Transcribe this learner speech accurately into German text. Return only the transcript.',
          tr: 'Transcribe this learner speech accurately into Turkish text. Return only the transcript.',
          en: 'Transcribe this learner speech accurately into English text. Return only the transcript.',
        };
        const promptText = transcribePromptMap[language];

        const response = await ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: audioBase64,
                },
              },
              { text: promptText },
            ],
          },
          config: {
            abortSignal: AbortSignal.timeout(25_000),
          },
        });

        const transcript = (response.text ?? '').trim();
        res.json({ transcript, model: 'gemini-3.5-transcribe' });
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : 'Transcription failed.';
        res.status(502).json({
          error: `Audio transcription failed: ${errMsg}`,
          code: 'TRANSCRIBE_ERROR',
        });
      }
    }
  );

  // ============================================================================
  // CURRICULUM MANAGEMENT & STUDENT PROGRESS ROUTES
  // ============================================================================

  function isVerifiedCurriculumAdmin(req: Request): VerifiedPiUser | null {
    const verified = getVerifiedPiUserFromRequest(req);
    if (!verified) return null;
    return verified.username.trim().replace(/^@/, '').toLowerCase() === 'waeliame'
      ? verified
      : null;
  }

  function resolveCurriculumStudentKey(req: Request): string {
    const pi = getVerifiedPiUserFromRequest(req);
    if (pi?.uid) return `pi_${pi.uid}`;
    const headerKey = (req.get('X-Student-Key') || '').trim();
    if (/^[a-zA-Z0-9:._-]{3,80}$/.test(headerKey)) {
      return headerKey;
    }
    return 'guest_learner';
  }

  app.get('/api/curriculum/courses', (req: Request, res: Response) => {
    const admin = isVerifiedCurriculumAdmin(req);
    const includeDrafts = Boolean(admin && req.query.includeDrafts === '1');
    const courses = listCoursesFromStore(includeDrafts);
    res.json({
      courses,
      isAdmin: Boolean(admin),
    });
  });

  app.get('/api/curriculum/courses/:courseId', (req: Request, res: Response) => {
    const admin = isVerifiedCurriculumAdmin(req);
    const includeDrafts = Boolean(admin && req.query.includeDrafts === '1');
    const course = getCourseByIdFromStore(req.params.courseId, includeDrafts || Boolean(admin));
    if (!course) {
      res.status(404).json({ error: 'Course not found.', code: 'COURSE_NOT_FOUND' });
      return;
    }
    res.json({ course, isAdmin: Boolean(admin) });
  });

  app.get('/api/curriculum/my-progress', (req: Request, res: Response) => {
    const studentKey = resolveCurriculumStudentKey(req);
    const progress = readStudentProgressFromStore(studentKey);
    res.json({ progress, studentKey });
  });

  app.post('/api/curriculum/enroll', (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }
    const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
    const lastAccessedLessonId =
      typeof req.body?.lastAccessedLessonId === 'string' ? req.body.lastAccessedLessonId.trim() : null;
    if (!courseId) {
      res.status(400).json({ error: 'courseId is required.', code: 'INVALID_INPUT' });
      return;
    }
    const course = getCourseByIdFromStore(courseId, Boolean(isVerifiedCurriculumAdmin(req)));
    if (!course) {
      res.status(404).json({ error: 'Course not found or not published.', code: 'COURSE_NOT_FOUND' });
      return;
    }
    const studentKey = resolveCurriculumStudentKey(req);
    const progress = writeStudentEnrollmentInStore(studentKey, course.id, lastAccessedLessonId);
    res.json({ progress });
  });

  app.post('/api/curriculum/lesson-progress', (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }
    const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
    const lessonId = typeof req.body?.lessonId === 'string' ? req.body.lessonId.trim() : '';
    const status =
      req.body?.status === 'completed' || req.body?.status === 'in_progress'
        ? req.body.status
        : 'in_progress';
    if (!courseId || !lessonId) {
      res.status(400).json({ error: 'courseId and lessonId are required.', code: 'INVALID_INPUT' });
      return;
    }
    const studentKey = resolveCurriculumStudentKey(req);
    const progress = upsertLessonProgressInStore(studentKey, {
      courseId,
      lessonId,
      status,
      exerciseSubmittedCode:
        typeof req.body?.exerciseSubmittedCode === 'string'
          ? req.body.exerciseSubmittedCode.slice(0, 12000)
          : undefined,
      exerciseFeedback:
        typeof req.body?.exerciseFeedback === 'string'
          ? req.body.exerciseFeedback.slice(0, 4000)
          : undefined,
      exerciseScore:
        typeof req.body?.exerciseScore === 'number' ? req.body.exerciseScore : undefined,
      quizBestScore:
        typeof req.body?.quizBestScore === 'number' ? req.body.quizBestScore : undefined,
      completedAt: typeof req.body?.completedAt === 'string' ? req.body.completedAt : undefined,
    });
    res.json({ progress });
  });

  app.post('/api/curriculum/quiz-attempt', (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }
    const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
    const quizId = typeof req.body?.quizId === 'string' ? req.body.quizId.trim() : '';
    if (!courseId || !quizId) {
      res.status(400).json({ error: 'courseId and quizId are required.', code: 'INVALID_INPUT' });
      return;
    }
    const scorePercent =
      typeof req.body?.scorePercent === 'number' && Number.isFinite(req.body.scorePercent)
        ? Math.max(0, Math.min(100, Math.round(req.body.scorePercent)))
        : 0;
    const studentKey = resolveCurriculumStudentKey(req);
    const progress = recordQuizAttemptInStore(studentKey, {
      id: typeof req.body?.id === 'string' ? req.body.id : `qa-${Date.now()}`,
      courseId,
      quizId,
      lessonId: typeof req.body?.lessonId === 'string' ? req.body.lessonId : null,
      scorePercent,
      passed: Boolean(req.body?.passed),
      answers: Array.isArray(req.body?.answers)
        ? req.body.answers.map((a: unknown) => Number(a) || 0)
        : [],
      createdAt:
        typeof req.body?.createdAt === 'string' ? req.body.createdAt : new Date().toISOString(),
    });
    res.json({ progress });
  });

  app.post('/api/curriculum/project-submit', (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }
    const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
    const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId.trim() : '';
    const projectTitle =
      typeof req.body?.projectTitle === 'string' ? req.body.projectTitle.trim() : 'Course Project';
    if (!courseId || !projectId) {
      res.status(400).json({ error: 'courseId and projectId are required.', code: 'INVALID_INPUT' });
      return;
    }
    const studentKey = resolveCurriculumStudentKey(req);
    const progress = saveProjectSubmissionInStore(studentKey, {
      id: typeof req.body?.id === 'string' ? req.body.id : `sub-${Date.now()}`,
      courseId,
      projectId,
      projectTitle,
      isCapstone: Boolean(req.body?.isCapstone),
      submissionCode:
        typeof req.body?.submissionCode === 'string' ? req.body.submissionCode.slice(0, 24000) : '',
      reflection:
        typeof req.body?.reflection === 'string' ? req.body.reflection.slice(0, 4000) : '',
      scorePercent:
        typeof req.body?.scorePercent === 'number'
          ? Math.max(0, Math.min(100, Math.round(req.body.scorePercent)))
          : 0,
      passed: Boolean(req.body?.passed),
      aiFeedback:
        typeof req.body?.aiFeedback === 'string' ? req.body.aiFeedback.slice(0, 4000) : '',
      strengths: Array.isArray(req.body?.strengths)
        ? req.body.strengths.map((s: unknown) => String(s)).slice(0, 6)
        : [],
      improvements: Array.isArray(req.body?.improvements)
        ? req.body.improvements.map((s: unknown) => String(s)).slice(0, 6)
        : [],
      status: req.body?.status === 'reviewed' ? 'reviewed' : 'submitted',
      submittedAt:
        typeof req.body?.submittedAt === 'string'
          ? req.body.submittedAt
          : new Date().toISOString(),
    });
    res.json({ progress });
  });

  // --- STRICT @WAELIAME ADMIN CURRICULUM ROUTES ---

  app.post('/api/curriculum/admin/courses', (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }
    const admin = isVerifiedCurriculumAdmin(req);
    if (!admin) {
      res.status(403).json({
        error: 'Curriculum Manager write access is restricted strictly to Pi account @waeliame.',
        code: 'ADMIN_ONLY',
      });
      return;
    }
    const course = saveCourseInStore(req.body ?? {}, true);
    res.status(201).json({ course });
  });

  app.put('/api/curriculum/admin/courses/:courseId', (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }
    const admin = isVerifiedCurriculumAdmin(req);
    if (!admin) {
      res.status(403).json({
        error: 'Curriculum Manager write access is restricted strictly to Pi account @waeliame.',
        code: 'ADMIN_ONLY',
      });
      return;
    }
    const payload = { ...(req.body ?? {}), id: req.params.courseId };
    const course = saveCourseInStore(payload, false);
    res.json({ course });
  });

  app.post('/api/curriculum/admin/courses/:courseId/publish', (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }
    const admin = isVerifiedCurriculumAdmin(req);
    if (!admin) {
      res.status(403).json({
        error: 'Only verified @waeliame can publish or version courses.',
        code: 'ADMIN_ONLY',
      });
      return;
    }
    const nextStatus = req.body?.status === 'draft' ? 'draft' : 'published';
    const versionTag = typeof req.body?.versionTag === 'string' ? req.body.versionTag : undefined;
    const changelog = typeof req.body?.changelog === 'string' ? req.body.changelog : undefined;
    const updated = publishOrUnpublishCourseInStore(
      req.params.courseId,
      nextStatus,
      versionTag,
      changelog
    );
    if (!updated) {
      res.status(404).json({ error: 'Course not found.', code: 'COURSE_NOT_FOUND' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/curriculum/admin/courses/:courseId', (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }
    const admin = isVerifiedCurriculumAdmin(req);
    if (!admin) {
      res.status(403).json({
        error: 'Only verified @waeliame can delete courses.',
        code: 'ADMIN_ONLY',
      });
      return;
    }
    const deleted = deleteCourseFromStore(req.params.courseId);
    if (!deleted) {
      res.status(404).json({ error: 'Course not found.', code: 'COURSE_NOT_FOUND' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/curriculum/admin/courses/:courseId/versions', (req: Request, res: Response) => {
    const admin = isVerifiedCurriculumAdmin(req);
    if (!admin) {
      res.status(403).json({
        error: 'Version management is restricted to @waeliame.',
        code: 'ADMIN_ONLY',
      });
      return;
    }
    const versions = listCourseVersionsFromStore(req.params.courseId);
    res.json({ versions });
  });

  app.post(
    '/api/curriculum/admin/courses/:courseId/versions/restore',
    (req: Request, res: Response) => {
      if (!isSameOriginOrClientHeader(req)) {
        res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
        return;
      }
      const admin = isVerifiedCurriculumAdmin(req);
      if (!admin) {
        res.status(403).json({
          error: 'Version restoration is restricted to @waeliame.',
          code: 'ADMIN_ONLY',
        });
        return;
      }
      const versionId = typeof req.body?.versionId === 'string' ? req.body.versionId.trim() : '';
      const restored = restoreCourseVersionFromStore(req.params.courseId, versionId);
      if (!restored) {
        res.status(404).json({ error: 'Version snapshot not found.', code: 'VERSION_NOT_FOUND' });
        return;
      }
      res.json({ course: restored });
    }
  );

  // ============================================================================
  // CURRICULUM-GROUNDED AI TUTOR COACH
  // ============================================================================

  app.post('/api/tutor/curriculum-coach', async (req: Request, res: Response) => {
    if (!isSameOriginOrClientHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.', code: 'INVALID_ORIGIN' });
      return;
    }
    const apiKey = getConfiguredGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: 'Gemini AI Tutor is currently unconfigured. Set GEMINI_API_KEY on the server.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    const action =
      typeof req.body?.action === 'string' ? req.body.action.trim() : 'answer';
    const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
    const moduleId = typeof req.body?.moduleId === 'string' ? req.body.moduleId.trim() : '';
    const lessonId = typeof req.body?.lessonId === 'string' ? req.body.lessonId.trim() : '';
    const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId.trim() : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 3000) : '';
    const studentCode =
      typeof req.body?.studentCode === 'string' ? req.body.studentCode.slice(0, 12000) : '';
    const language = parseLanguage(req.body?.language);
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];

    const includeDrafts = Boolean(isVerifiedCurriculumAdmin(req));
    const course = courseId ? getCourseByIdFromStore(courseId, includeDrafts) : null;
    if (!course) {
      res.status(404).json({ error: 'Active course not found.', code: 'COURSE_NOT_FOUND' });
      return;
    }

    const activeModule =
      course.modules.find((m) => m.id === moduleId) ||
      course.modules.find((m) => m.lessons.some((l) => l.id === lessonId)) ||
      course.modules[0];
    const activeLesson =
      activeModule?.lessons.find((l) => l.id === lessonId) || activeModule?.lessons[0];
    const activeProject =
      activeModule?.project?.id === projectId
        ? activeModule.project
        : course.modules.find((m) => m.project?.id === projectId)?.project ?? null;

    const langDirectiveMap: Record<SupportedLanguage, string> = {
      ar: 'STRICT LANGUAGE SEPARATION & EDUCATIONAL CODE FRAMING: Write 100% of explanations, feedback, practice questions, hints, and follow-ups in clear, fluent Arabic. NEVER switch mid-sentence into English prose or English phrasing. When citing Python syntax, keywords, or code snippets, wrap ONLY the short code token in backticks (e.g. `print()`, `def`) and immediately explain its meaning educationally in Arabic.',
      fr: 'STRICT LANGUAGE SEPARATION & EDUCATIONAL CODE FRAMING: Write 100% of explanations, feedback, practice questions, hints, and follow-ups in clear, fluent French. NEVER mix English prose sentences. Wrap only brief Python syntax tokens in backticks and explain them in French.',
      es: 'STRICT LANGUAGE SEPARATION & EDUCATIONAL CODE FRAMING: Write 100% of explanations, feedback, practice questions, hints, and follow-ups in clear, fluent Spanish. NEVER mix English prose sentences. Wrap only brief Python syntax tokens in backticks and explain them in Spanish.',
      de: 'STRICT LANGUAGE SEPARATION & EDUCATIONAL CODE FRAMING: Write 100% of explanations, feedback, practice questions, hints, and follow-ups in clear, fluent German. NEVER mix English prose sentences. Wrap only brief Python syntax tokens in backticks and explain them in German.',
      tr: 'STRICT LANGUAGE SEPARATION & EDUCATIONAL CODE FRAMING: Write 100% of explanations, feedback, practice questions, hints, and follow-ups in clear, fluent Turkish. NEVER mix English prose sentences. Wrap only brief Python syntax tokens in backticks and explain them in Turkish.',
      en: 'Write explanations in clear, encouraging beginner-friendly English.',
    };

    const actionGuidance: Record<string, string> = {
      simplify:
        'Explain the active lesson in simpler everyday beginner language using one concrete analogy and small steps. Do NOT invent new requirements or skip syllabus points.',
      answer:
        'Answer the student question directly, strictly grounded in the active lesson objectives and content.',
      hint:
        'Give ONLY a helpful, progressive nudge/hint for the active coding exercise WITHOUT revealing the complete working solution.',
      diagnose_code:
        'Inspect the student code carefully against the exercise prompt, expected behavior, and rubric. Identify specific bugs, missing edge cases, or mistakes and explain how to fix them without dumping an unsolicited full solution unless tiny. Give a fair numeric readiness scorePercent (0-100) and passed (>=70) boolean.',
      extra_practice:
        'Generate ONE original extra multiple-choice practice question strictly matching the current lesson learningObjectives inside the `practiceQuestion` JSON object, plus a helpful `hint` and thorough `explanation`.',
      evaluate_project:
        'Evaluate the student practical project submission strictly against the active project deliverables and grading rubric. Provide fair numeric scorePercent (0-100), passed (>=70), specific strengths, and concrete improvements.',
    };

    const systemInstruction = [
      'You are the SkillQuest Curriculum-Grounded AI Programming Tutor.',
      langDirectiveMap[language],
      'CRITICAL GROUNDING RULES:',
      '1. Ground every explanation strictly in the official course syllabus provided below.',
      '2. NEVER invent extra required deliverables, contradicting rules, or replace the structured curriculum.',
      '3. When mode is "hint", never give away the entire complete code answer.',
      `ACTIVE MODE: ${action} -> ${actionGuidance[action] || actionGuidance.answer}`,
      '',
      `COURSE: ${course.title} (${course.level}, ${course.durationWeeks} weeks)`,
      activeModule
        ? `MODULE (Week ${activeModule.weekNumber}): ${activeModule.title}\nModule Objectives: ${activeModule.learningObjectives.join('; ')}`
        : '',
      activeLesson
        ? [
            `LESSON: ${activeLesson.title}`,
            `Objectives: ${activeLesson.learningObjectives.join('; ')}`,
            `Lesson Content Excerpt:\n${activeLesson.contentMarkdown.slice(0, 1800)}`,
            `Exercise Title: ${activeLesson.exercise.title}`,
            `Exercise Prompt: ${activeLesson.exercise.prompt}`,
            `Expected Behavior: ${activeLesson.exercise.expectedBehavior}`,
            `Exercise Rubric: ${activeLesson.exercise.rubric.join(' | ')}`,
          ].join('\n')
        : '',
      activeProject
        ? [
            `PROJECT: ${activeProject.title}`,
            `Description: ${activeProject.description}`,
            `Deliverables: ${activeProject.deliverables.join(' | ')}`,
            `Rubric: ${activeProject.rubric.join(' | ')}`,
          ].join('\n')
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    const conversationContext = rawHistory
      .filter(
        (h): h is { role: string; content: string } =>
          Boolean(h) &&
          typeof (h as { content?: unknown }).content === 'string' &&
          (h as { content: string }).content.trim().length > 0
      )
      .map((h) => `${h.role === 'assistant' ? 'Tutor' : 'Student'}: ${h.content.trim().slice(0, 800)}`)
      .join('\n');

    const userPrompt = [
      conversationContext ? `Recent discussion:\n${conversationContext}` : '',
      message ? `Student message: ${message}` : '',
      studentCode ? `Student code submission:\n\`\`\`python\n${studentCode}\n\`\`\`` : '',
    ]
      .filter(Boolean)
      .join('\n\n') || `Perform action "${action}" for lesson "${activeLesson?.title || course.title}".`;

    const coachSchema = {
      type: Type.OBJECT,
      properties: {
        reply: { type: Type.STRING },
        hint: { type: Type.STRING },
        diagnostics: { type: Type.ARRAY, items: { type: Type.STRING } },
        scorePercent: { type: Type.INTEGER },
        passed: { type: Type.BOOLEAN },
        strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
        improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
        practiceQuestion: {
          type: Type.OBJECT,
          properties: {
            prompt: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctIndex: { type: Type.INTEGER },
            explanation: { type: Type.STRING },
            hint: { type: Type.STRING },
          },
          required: ['prompt', 'options', 'correctIndex', 'explanation', 'hint'],
        },
        suggestedFollowUps: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['reply', 'suggestedFollowUps'],
    };

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          timeout: 35_000,
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });
      const { text, modelUsed } = await generateTutorContentWithRetry(
        ai,
        getConfiguredGeminiModel(),
        userPrompt,
        systemInstruction,
        coachSchema
      );
      const parsed = safeJsonParseObject(text);
      res.json({
        reply: typeof parsed.reply === 'string' ? parsed.reply : 'Here is your curriculum coaching response.',
        hint: typeof parsed.hint === 'string' && parsed.hint.trim() ? parsed.hint : undefined,
        diagnostics: Array.isArray(parsed.diagnostics)
          ? parsed.diagnostics.map((d) => String(d)).slice(0, 6)
          : undefined,
        scorePercent:
          typeof parsed.scorePercent === 'number'
            ? Math.max(0, Math.min(100, Math.round(parsed.scorePercent)))
            : undefined,
        passed: typeof parsed.passed === 'boolean' ? parsed.passed : undefined,
        strengths: Array.isArray(parsed.strengths)
          ? parsed.strengths.map((s) => String(s)).slice(0, 6)
          : undefined,
        improvements: Array.isArray(parsed.improvements)
          ? parsed.improvements.map((s) => String(s)).slice(0, 6)
          : undefined,
        practiceQuestion:
          parsed.practiceQuestion && typeof parsed.practiceQuestion === 'object'
            ? (parsed.practiceQuestion as Record<string, unknown>)
            : undefined,
        suggestedFollowUps: Array.isArray(parsed.suggestedFollowUps)
          ? parsed.suggestedFollowUps.map((f) => String(f)).slice(0, 4)
          : [],
        model: modelUsed,
      });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Curriculum AI Tutor failed.';
      res.status(isTransientHighDemandError(err) ? 503 : 502).json({
        error: `AI Tutor could not complete the request: ${errMsg}`,
        code: isTransientHighDemandError(err) ? 'HIGH_DEMAND' : 'COACH_ERROR',
      });
    }
  });

  return app;
}


