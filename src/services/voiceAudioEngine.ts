import {
  getLanguageMeta,
  getPreferredAiVoice,
  translateTriOrMulti,
} from '../lib/languages';
import type { LearningLanguage } from '../types/skillquest';
import { aiTutorService } from './aiTutorService';

export type EnginePlaybackStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'blocked'
  | 'error';

export type VoiceSpeed = 0.85 | 1 | 1.1 | 1.15 | 1.3;

export interface VoiceEngineCallbacks {
  onStatusChange?: (status: EnginePlaybackStatus) => void;
  onProgress?: (currentSec: number, durationSec: number, ratio: number) => void;
  onEnded?: () => void;
  onError?: (message: string) => void;
}

const wavBytesCache = new Map<string, ArrayBuffer>();
const pendingFetches = new Map<string, Promise<ArrayBuffer>>();

function buildTtsCacheKey(
  language: LearningLanguage,
  cleaned: string,
  voiceName = getPreferredAiVoice()
): string {
  return `v2::${voiceName}::${language}::${cleaned}`;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  try {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', () => {
      window.speechSynthesis.getVoices();
    });
  } catch {
    // Ignore early browser speech init quirk
  }
}

let sharedAudioCtx: AudioContext | null = null;
let silentPrimed = false;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctor();
    silentPrimed = false;
  }
  return sharedAudioCtx;
}

/**
 * Call synchronously inside user gestures (click/tap/keydown) to unlock Web Audio output
 * across the entire session, even across long async fetches.
 */
export function unlockAudioEngine(): void {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    if (!silentPrimed && ctx.state === 'running') {
      silentPrimed = true;
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    }
  } catch {
    // Ignore unlock quirk until next user gesture
  }
}

export function cleanTextForTts(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/([^\s])`([^`]+)`/g, '$1, $2')
    .replace(/`([^`]+)`([^\s])/g, '$1, $2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[-*•]\s+/gm, '')
    .replace(/^\d+[.)]\s+/gm, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2800);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

const MAX_WAV_CACHE_ENTRIES = 200;
const MAX_HIGH_CONCURRENT_TTS = 1;
let activeHighTtsCount = 0;
let activeBgTtsCount = 0;
const highTtsWaitQueue: Array<() => void> = [];
const bgTtsWaitQueue: Array<() => void> = [];

function pumpTtsWaitQueues() {
  while (activeHighTtsCount < MAX_HIGH_CONCURRENT_TTS && highTtsWaitQueue.length > 0) {
    const nextHigh = highTtsWaitQueue.shift();
    if (nextHigh) nextHigh();
  }
  if (
    activeHighTtsCount === 0 &&
    highTtsWaitQueue.length === 0 &&
    activeBgTtsCount === 0 &&
    bgTtsWaitQueue.length > 0
  ) {
    const nextBg = bgTtsWaitQueue.shift();
    if (nextBg) nextBg();
  }
}

async function withTtsConcurrencySlot<T>(
  priority: 'high' | 'background',
  task: () => Promise<T>
): Promise<T> {
  if (priority === 'high') {
    if (activeHighTtsCount >= MAX_HIGH_CONCURRENT_TTS) {
      await new Promise<void>((resolve) => highTtsWaitQueue.push(resolve));
    }
    activeHighTtsCount += 1;
    try {
      return await task();
    } finally {
      activeHighTtsCount = Math.max(0, activeHighTtsCount - 1);
      pumpTtsWaitQueues();
    }
  }

  if (activeHighTtsCount > 0 || highTtsWaitQueue.length > 0 || activeBgTtsCount > 0) {
    await new Promise<void>((resolve) => bgTtsWaitQueue.push(resolve));
  }
  activeBgTtsCount += 1;
  try {
    return await task();
  } finally {
    activeBgTtsCount = Math.max(0, activeBgTtsCount - 1);
    pumpTtsWaitQueues();
  }
}

let cloudTtsCooldownUntil = 0;

export async function fetchTtsWavBuffer(
  text: string,
  language: LearningLanguage,
  priority: 'high' | 'background' = 'high'
): Promise<ArrayBuffer> {
  const cleaned = cleanTextForTts(text);
  if (!cleaned) {
    throw new Error('Empty speakable text.');
  }

  const chosenVoice = getPreferredAiVoice();
  const cacheKey = buildTtsCacheKey(language, cleaned, chosenVoice);
  const cached = wavBytesCache.get(cacheKey);
  if (cached) return cached;

  if (Date.now() < cloudTtsCooldownUntil) {
    const quotaErr = new Error('Cloud TTS in cooldown; using consistent local voice.') as Error & {
      code?: string;
      status?: number;
    };
    quotaErr.code = 'TTS_QUOTA_EXCEEDED';
    quotaErr.status = 429;
    throw quotaErr;
  }

  const existing = pendingFetches.get(cacheKey);
  if (existing) return existing;

  const promise = withTtsConcurrencySlot(priority, async () => {
    const cachedAfterWait = wavBytesCache.get(cacheKey);
    if (cachedAfterWait) return cachedAfterWait;

    if (Date.now() < cloudTtsCooldownUntil) {
      const quotaErr = new Error('Cloud TTS in cooldown.') as Error & {
        code?: string;
        status?: number;
      };
      quotaErr.code = 'TTS_QUOTA_EXCEEDED';
      quotaErr.status = 429;
      throw quotaErr;
    }

    const retryDelays = priority === 'high' ? [0, 300] : [0];
    let lastErr: unknown;

    for (let attempt = 0; attempt < retryDelays.length; attempt += 1) {
      if (retryDelays[attempt] > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, retryDelays[attempt]));
      }
      try {
        const res = await aiTutorService.requestSpeechAudio(
          cleaned,
          chosenVoice,
          language,
          priority === 'background' ? 'lite' : 'studio'
        );
        const buf = base64ToArrayBuffer(res.audioBase64);
        if (wavBytesCache.size >= MAX_WAV_CACHE_ENTRIES) {
          const oldest = wavBytesCache.keys().next().value;
          if (oldest) wavBytesCache.delete(oldest);
        }
        wavBytesCache.set(cacheKey, buf);
        return buf;
      } catch (err: unknown) {
        lastErr = err;
        const status = (err as { status?: number })?.status;
        const code = (err as { code?: string })?.code;
        if (code === 'TTS_QUOTA_EXCEEDED' || status === 429) {
          cloudTtsCooldownUntil = Date.now() + 25_000;
          throw err;
        }
        if (code === 'TTS_UNAVAILABLE') {
          throw err;
        }
        const retryable = status === 502 || status === 503 || status === 504 || code === 'TTS_BUSY';
        if (!retryable) {
          throw err;
        }
      }
    }

    throw lastErr;
  }).finally(() => {
    pendingFetches.delete(cacheKey);
  });

  pendingFetches.set(cacheKey, promise);
  return promise;
}

export function prefetchTtsSpeech(text: string, language: LearningLanguage): void {
  const cleaned = cleanTextForTts(text);
  if (!cleaned) return;
  const cacheKey = buildTtsCacheKey(language, cleaned);
  if (wavBytesCache.has(cacheKey) || pendingFetches.has(cacheKey)) return;
  void fetchTtsWavBuffer(cleaned, language, 'background').catch(() => undefined);
}

/**
 * Waits until the active foreground session audio is cached (or quiet window passes),
 * then gently and sequentially preloads up to the next 3 upcoming sessions so scene
 * transitions feel instant without tripping Gemini free-tier RPM limits mid-lesson.
 */
export function prewarmSessionAudioQueue(
  texts: string[],
  language: LearningLanguage,
  startIndex = 0
): () => void {
  let cancelled = false;
  if (texts.length === 0) return () => undefined;

  const safeStart = Math.max(0, Math.min(texts.length - 1, startIndex));
  const orderedIndices: number[] = [];
  const horizonEnd = Math.min(texts.length, safeStart + 4);
  for (let i = safeStart + 1; i < horizonEnd; i += 1) orderedIndices.push(i);

  const runQueue = async () => {
    const activeCleaned = texts[safeStart] ? cleanTextForTts(texts[safeStart]) : '';
    const activeKey = activeCleaned ? buildTtsCacheKey(language, activeCleaned) : '';
    const waitStartedAt = Date.now();
    while (!cancelled && activeKey && !wavBytesCache.has(activeKey)) {
      if (Date.now() - waitStartedAt > 5500 && activeHighTtsCount === 0) {
        break;
      }
      await new Promise((resolve) => window.setTimeout(resolve, 200));
    }

    // Small breathing room so Session 1 audio playback settles smoothly first
    if (!cancelled) {
      await new Promise((resolve) => window.setTimeout(resolve, 750));
    }

    for (const idx of orderedIndices) {
      if (cancelled || Date.now() < cloudTtsCooldownUntil) break;
      const raw = texts[idx];
      const cleaned = raw ? cleanTextForTts(raw) : '';
      if (!cleaned) continue;

      const cacheKey = buildTtsCacheKey(language, cleaned);
      if (wavBytesCache.has(cacheKey)) continue;

      try {
        await fetchTtsWavBuffer(cleaned, language, 'background');
        if (!cancelled) {
          await new Promise((resolve) => window.setTimeout(resolve, 1100));
        }
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code === 'TTS_UNAVAILABLE' || code === 'TTS_QUOTA_EXCEEDED') {
          cancelled = true;
          break;
        }
        if (!cancelled) {
          await new Promise((resolve) => window.setTimeout(resolve, 1800));
        }
      }
    }
  };

  void runQueue();
  return () => {
    cancelled = true;
  };
}

const activeVoiceEngines = new Set<VoiceAudioEngine>();
let voiceLifecycleListenersBound = false;

export function stopAllVoiceAudio(resetProgress = true): void {
  for (const engine of activeVoiceEngines) {
    engine.stop(resetProgress);
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speechSynthesis cancel errors
    }
  }
}

function bindVoiceLifecycleListeners(): void {
  if (voiceLifecycleListenersBound || typeof window === 'undefined') return;
  voiceLifecycleListenersBound = true;

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopAllVoiceAudio(false);
      }
    });
  }
  window.addEventListener('pagehide', () => {
    stopAllVoiceAudio(false);
  });
  window.addEventListener('beforeunload', () => {
    stopAllVoiceAudio(false);
  });
}

export class VoiceAudioEngine {
  private callbacks: VoiceEngineCallbacks = {};
  private status: EnginePlaybackStatus = 'idle';
  private runId = 0;
  private speed: VoiceSpeed = 1;
  private volume = 1;

  // Web Audio playback state
  private audioBuffer: AudioBuffer | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private offsetSec = 0;
  private lastTickCtxTime = 0;
  private rafId: number | null = null;

  // HTMLAudio fallback element
  private fallbackAudio: HTMLAudioElement | null = null;
  private fallbackUrl: string | null = null;

  // Browser SpeechSynthesis emergency fallback
  private browserUtteranceMode = false;
  private browserTimerId: number | null = null;
  private browserDelayId: number | null = null;
  private currentText = '';
  private currentLanguage: LearningLanguage = 'en';

  constructor() {
    activeVoiceEngines.add(this);
    bindVoiceLifecycleListeners();
  }

  setCallbacks(callbacks: VoiceEngineCallbacks): void {
    this.callbacks = callbacks;
  }

  getStatus(): EnginePlaybackStatus {
    return this.status;
  }

  private setStatus(next: EnginePlaybackStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.callbacks.onStatusChange?.(next);
  }

  private clearRaf(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private clearBrowserTimers(): void {
    if (this.browserTimerId !== null) {
      window.clearInterval(this.browserTimerId);
      this.browserTimerId = null;
    }
    if (this.browserDelayId !== null) {
      window.clearTimeout(this.browserDelayId);
      this.browserDelayId = null;
    }
  }

  private teardownSourceNode(): void {
    this.clearRaf();
    if (this.sourceNode) {
      this.sourceNode.onended = null;
      try {
        this.sourceNode.stop();
      } catch {
        // Ignore already-stopped node
      }
      try {
        this.sourceNode.disconnect();
      } catch {
        // Ignore
      }
      this.sourceNode = null;
    }
    if (this.gainNode) {
      try {
        this.gainNode.disconnect();
      } catch {
        // Ignore
      }
      this.gainNode = null;
    }
  }

  private teardownFallbackAudio(): void {
    this.clearRaf();
    if (this.fallbackAudio) {
      this.fallbackAudio.onended = null;
      this.fallbackAudio.onerror = null;
      this.fallbackAudio.onplay = null;
      try {
        this.fallbackAudio.pause();
        this.fallbackAudio.removeAttribute('src');
        this.fallbackAudio.load();
      } catch {
        // Ignore
      }
      this.fallbackAudio = null;
    }
    if (this.fallbackUrl) {
      URL.revokeObjectURL(this.fallbackUrl);
      this.fallbackUrl = null;
    }
  }

  private teardownBrowserSpeech(): void {
    this.clearBrowserTimers();
    this.browserUtteranceMode = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  stop(resetProgress = true): void {
    this.runId += 1;
    this.teardownSourceNode();
    this.teardownFallbackAudio();
    this.teardownBrowserSpeech();
    this.offsetSec = 0;
    this.setStatus('idle');
    if (resetProgress) {
      const dur = this.audioBuffer?.duration ?? 0;
      this.callbacks.onProgress?.(0, dur, 0);
    }
  }

  destroy(): void {
    activeVoiceEngines.delete(this);
    this.stop(false);
    this.audioBuffer = null;
    this.callbacks = {};
  }

  setSpeed(nextSpeed: VoiceSpeed): void {
    this.speed = nextSpeed;
    if (this.sourceNode) {
      this.sourceNode.playbackRate.value = nextSpeed;
    }
    if (this.fallbackAudio) {
      this.fallbackAudio.playbackRate = nextSpeed;
    }
    if (this.browserUtteranceMode && this.status === 'playing' && this.currentText) {
      const ratio = this.offsetSec / Math.max(1, this.estimateSpeechDuration(this.currentText));
      void this.play(this.currentText, this.currentLanguage, {
        speed: nextSpeed,
        volume: this.volume,
        startRatio: ratio,
        fromUserGesture: true,
      });
    }
  }

  setVolume(nextVolume: number): void {
    const clamped = Math.max(0, Math.min(1, nextVolume));
    this.volume = clamped;
    if (this.gainNode) {
      this.gainNode.gain.value = clamped;
    }
    if (this.fallbackAudio) {
      this.fallbackAudio.volume = clamped;
    }
  }

  pause(): void {
    if (this.status !== 'playing') return;

    if (this.sourceNode && sharedAudioCtx) {
      const elapsed = Math.max(0, (sharedAudioCtx.currentTime - this.lastTickCtxTime) * this.speed);
      this.offsetSec = Math.min(this.audioBuffer?.duration ?? 0, this.offsetSec + elapsed);
      this.teardownSourceNode();
      this.setStatus('paused');
      return;
    }

    if (this.fallbackAudio) {
      this.clearRaf();
      this.offsetSec = this.fallbackAudio.currentTime || 0;
      this.fallbackAudio.pause();
      this.setStatus('paused');
      return;
    }

    if (this.browserUtteranceMode && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.clearBrowserTimers();
      window.speechSynthesis.pause();
      this.setStatus('paused');
    }
  }

  async resume(): Promise<void> {
    if (this.status !== 'paused' && this.status !== 'blocked') return;

    const ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        this.setStatus('blocked');
        return;
      }
    }

    if (this.audioBuffer) {
      this.startBufferFromOffset(this.runId, this.offsetSec);
      return;
    }

    if (this.fallbackAudio) {
      this.fallbackAudio.playbackRate = this.speed;
      this.fallbackAudio.volume = this.volume;
      try {
        await this.fallbackAudio.play();
        this.setStatus('playing');
      } catch {
        this.setStatus('blocked');
      }
      return;
    }

    if (this.browserUtteranceMode && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.setStatus('playing');
      window.speechSynthesis.resume();
      return;
    }

    if (this.currentText) {
      await this.play(this.currentText, this.currentLanguage, {
        speed: this.speed,
        volume: this.volume,
        fromUserGesture: true,
      });
    }
  }

  async seek(ratio: number): Promise<void> {
    const clamped = Math.max(0, Math.min(0.99, ratio));
    if (this.audioBuffer) {
      const targetSec = clamped * this.audioBuffer.duration;
      this.offsetSec = targetSec;
      this.callbacks.onProgress?.(targetSec, this.audioBuffer.duration, clamped);
      if (this.status === 'playing' || this.status === 'paused') {
        this.runId += 1;
        this.startBufferFromOffset(this.runId, targetSec);
      }
      return;
    }

    if (this.fallbackAudio && Number.isFinite(this.fallbackAudio.duration)) {
      this.fallbackAudio.currentTime = clamped * this.fallbackAudio.duration;
      return;
    }

    if (this.currentText) {
      await this.play(this.currentText, this.currentLanguage, {
        speed: this.speed,
        volume: this.volume,
        startRatio: clamped,
        fromUserGesture: true,
      });
    }
  }

  private estimateSpeechDuration(text: string): number {
    const words = cleanTextForTts(text).split(/\s+/).filter(Boolean).length;
    return Math.max(2.5, words / (2.5 * this.speed));
  }

  private startBufferFromOffset(expectedRunId: number, startSec: number): boolean {
    if (this.runId !== expectedRunId || !this.audioBuffer) return false;
    const ctx = getOrCreateAudioContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      this.setStatus('blocked');
      return false;
    }

    this.teardownSourceNode();

    const duration = Math.max(0.1, this.audioBuffer.duration);
    const clampedStart = Math.max(0, Math.min(duration - 0.02, startSec));
    this.offsetSec = clampedStart;

    const gain = ctx.createGain();
    gain.gain.value = this.volume;
    gain.connect(ctx.destination);

    const src = ctx.createBufferSource();
    src.buffer = this.audioBuffer;
    src.playbackRate.value = this.speed;
    src.connect(gain);

    this.gainNode = gain;
    this.sourceNode = src;
    this.lastTickCtxTime = ctx.currentTime;

    src.onended = () => {
      if (this.runId !== expectedRunId || this.sourceNode !== src || this.status !== 'playing') {
        return;
      }
      this.teardownSourceNode();
      this.offsetSec = 0;
      this.setStatus('idle');
      this.callbacks.onProgress?.(duration, duration, 1);
      this.callbacks.onEnded?.();
    };

    this.setStatus('playing');
    src.start(0, clampedStart);

    const tick = () => {
      if (this.runId !== expectedRunId || this.status !== 'playing' || !this.sourceNode) return;
      const now = ctx.currentTime;
      const delta = Math.max(0, (now - this.lastTickCtxTime) * this.speed);
      this.lastTickCtxTime = now;
      this.offsetSec = Math.min(duration, this.offsetSec + delta);
      const ratio = Math.min(0.9999, this.offsetSec / duration);
      this.callbacks.onProgress?.(this.offsetSec, duration, ratio);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
    return true;
  }

  private async playWithHtmlAudioFallback(
    expectedRunId: number,
    wavBuffer: ArrayBuffer,
    startRatio: number
  ): Promise<boolean> {
    if (typeof Audio === 'undefined' || this.runId !== expectedRunId) return false;
    this.teardownFallbackAudio();

    const blob = new Blob([wavBuffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    this.fallbackUrl = url;

    const el = new Audio(url);
    el.preload = 'auto';
    (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
    el.setAttribute('playsinline', '');
    el.playbackRate = this.speed;
    el.volume = this.volume;
    this.fallbackAudio = el;

    return new Promise<boolean>((resolve) => {
      let settled = false;
      let startWatchdog: number | null = window.setTimeout(() => {
        if (!settled) {
          this.teardownFallbackAudio();
          finish(false);
        }
      }, 2800);
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (startWatchdog !== null) {
          window.clearTimeout(startWatchdog);
          startWatchdog = null;
        }
        resolve(ok);
      };

      el.onloadedmetadata = () => {
        if (startRatio > 0 && Number.isFinite(el.duration)) {
          el.currentTime = startRatio * el.duration;
        }
      };

      el.onplay = () => {
        if (startWatchdog !== null) {
          window.clearTimeout(startWatchdog);
          startWatchdog = null;
        }
        if (this.runId !== expectedRunId) return;
        this.setStatus('playing');
        const tick = () => {
          if (this.runId !== expectedRunId || this.status !== 'playing' || !this.fallbackAudio) return;
          const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 10;
          const cur = el.currentTime || 0;
          this.callbacks.onProgress?.(cur, dur, Math.min(0.9999, cur / dur));
          this.rafId = window.requestAnimationFrame(tick);
        };
        this.rafId = window.requestAnimationFrame(tick);
      };

      el.onended = () => {
        if (this.runId !== expectedRunId || this.status !== 'playing') return;
        const dur = Number.isFinite(el.duration) ? el.duration : 0;
        this.teardownFallbackAudio();
        this.setStatus('idle');
        this.callbacks.onProgress?.(dur, dur, 1);
        this.callbacks.onEnded?.();
      };

      el.onerror = () => {
        if (this.runId !== expectedRunId) return;
        this.teardownFallbackAudio();
        finish(false);
      };

      void el
        .play()
        .then(() => finish(true))
        .catch((err: unknown) => {
          const name = err instanceof Error ? err.name : '';
          if (name === 'NotAllowedError') {
            this.setStatus('blocked');
            finish(true);
          } else {
            this.teardownFallbackAudio();
            finish(false);
          }
        });
    });
  }

  private static lockedVoiceURIByLang = new Map<string, string>();

  private async ensureBrowserVoicesLoaded(timeoutMs = 350): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (window.speechSynthesis.getVoices().length > 0) return;

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        try {
          window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
        } catch {
          // Ignore listener cleanup errors
        }
        resolve();
      };
      const onVoices = () => {
        if (window.speechSynthesis.getVoices().length > 0) done();
      };
      try {
        window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
      } catch {
        // Ignore if addEventListener unsupported
      }
      window.setTimeout(done, timeoutMs);
    });
  }

  private pickConsistentBrowserVoice(language: LearningLanguage): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;

    const chosenPreset = getPreferredAiVoice();
    const lockKey = `${language}::${chosenPreset}`;
    const cachedUri = VoiceAudioEngine.lockedVoiceURIByLang.get(lockKey);
    if (cachedUri) {
      const exact = voices.find((v) => v.voiceURI === cachedUri);
      if (exact) return exact;
    }

    const prefix = language.toLowerCase();
    const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
    const pool = matching.length > 0 ? matching : voices;
    const preferFemale = chosenPreset === 'Kore';

    // Prefer genuine modern neural/online human voices and match feminine/masculine preset tone
    const neuralQualityKeywords = [
      'online (natural)',
      'natural',
      'neural',
      'wavenet',
      'studio',
      'enhanced',
      'chirp',
    ];
    const clearFemaleKeywords = [
      'salma',
      'zariyah',
      'layla',
      'laila',
      'rana',
      'amira',
      'denise',
      'eloise',
      'elvira',
      'katja',
      'emel',
      'jenny',
      'aria',
      'samantha',
    ];
    const clearMaleKeywords = [
      'hamed',
      'shakir',
      'bassel',
      'omar',
      'tariq',
      'tarik',
      'maged',
      'majed',
      'henri',
      'alvaro',
      'conrad',
      'ahmet',
      'andrew',
      'brian',
      'daniel',
      'guy',
      'ryan',
    ];
    const roboticDeprioritizedKeywords = [
      'naayf',
      'espeak',
      'festival',
      'eloquence',
      'pico',
      'compact',
      'sapi4',
    ];

    const ranked = [...pool].sort((a, b) => {
      const score = (v: SpeechSynthesisVoice) => {
        const n = v.name.toLowerCase();
        let s = 0;
        if (v.lang.toLowerCase().startsWith(prefix)) s += 120;
        if (neuralQualityKeywords.some((kw) => n.includes(kw))) {
          s += 130;
        }
        if (n.includes('google')) {
          s += 95;
        }
        if (!v.localService) s += 30;
        if (preferFemale) {
          if (clearFemaleKeywords.some((kw) => n.includes(kw))) s += 40;
        } else {
          if (clearMaleKeywords.some((kw) => n.includes(kw))) s += 40;
        }
        if (roboticDeprioritizedKeywords.some((kw) => n.includes(kw))) {
          s -= 90;
        }
        return s;
      };
      return score(b) - score(a);
    });

    const chosen = ranked[0] ?? null;
    if (chosen) {
      VoiceAudioEngine.lockedVoiceURIByLang.set(lockKey, chosen.voiceURI);
    }
    return chosen;
  }

  private playWithBrowserSpeechFallback(
    expectedRunId: number,
    text: string,
    language: LearningLanguage,
    startRatio: number
  ): boolean {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined'
    ) {
      return false;
    }

    const cleaned = cleanTextForTts(text);
    if (!cleaned) return false;

    this.teardownBrowserSpeech();
    this.browserUtteranceMode = true;

    const rawSentences = cleaned
      .match(/[^.!?؟]+[.!?؟]+(?:\s|$)|[^.!?؟]+$/g)
      ?.map((s) => s.trim())
      .filter(Boolean) ?? [cleaned];

    const startIdx = Math.min(
      rawSentences.length - 1,
      Math.max(0, Math.floor(startRatio * rawSentences.length))
    );
    const queue = rawSentences.slice(startIdx);
    const approxTotal = this.estimateSpeechDuration(cleaned);
    const locale = getLanguageMeta(language).speechLocale;

    const speakIdx = (idx: number) => {
      if (this.runId !== expectedRunId) return;
      const chunk = queue[idx];
      if (!chunk) {
        this.teardownBrowserSpeech();
        this.setStatus('idle');
        this.callbacks.onProgress?.(approxTotal, approxTotal, 1);
        this.callbacks.onEnded?.();
        return;
      }

      const pickedVoice = this.pickConsistentBrowserVoice(language);
      const naturalChunk = chunk
        .replace(/،/g, ', ')
        .replace(/؛/g, ', ')
        .replace(/\s+/g, ' ')
        .trim();
      const utt = new SpeechSynthesisUtterance(naturalChunk);
      utt.lang = locale;
      if (pickedVoice) utt.voice = pickedVoice;
      utt.rate = Math.min(1.25, Math.max(0.85, this.speed));
      utt.pitch = 1.0;
      utt.volume = this.volume;

      const globalChunkIdx = startIdx + idx;
      const chunkBaseRatio = globalChunkIdx / Math.max(1, rawSentences.length);
      const chunkSpanRatio = 1 / Math.max(1, rawSentences.length);
      const startedAt = Date.now();
      const estChunkMs = Math.max(800, (chunk.split(/\s+/).length / (2.5 * this.speed)) * 1000);
      let chunkDone = false;

      const finishChunk = () => {
        if (chunkDone || this.runId !== expectedRunId || this.status === 'paused') return;
        chunkDone = true;
        this.clearBrowserTimers();
        speakIdx(idx + 1);
      };

      const startTimer = window.setInterval(() => {
        if (this.runId !== expectedRunId || this.status !== 'playing') return;
        const elapsed = Date.now() - startedAt;
        const localRatio = Math.min(0.95, elapsed / estChunkMs);
        const ratio = Math.min(0.999, chunkBaseRatio + localRatio * chunkSpanRatio);
        this.offsetSec = ratio * approxTotal;
        this.callbacks.onProgress?.(this.offsetSec, approxTotal, ratio);
        // Keep Chromium/Android SpeechSynthesis alive on long utterances
        if (elapsed > 3000 && Math.floor(elapsed / 120) % 25 === 0) {
          try {
            window.speechSynthesis.resume();
          } catch {
            // Ignore resume quirk
          }
        }
      }, 120);
      this.browserTimerId = startTimer;

      // Safety fallback in case mobile WebView omits SpeechSynthesis onend
      const endWatchdogMs = Math.max(3500, estChunkMs + 2800);
      const watchdogId = window.setTimeout(() => {
        if (!chunkDone && this.runId === expectedRunId && this.status === 'playing') {
          finishChunk();
        }
      }, endWatchdogMs);

      utt.onstart = () => {
        if (this.runId !== expectedRunId) return;
        this.setStatus('playing');
      };

      utt.onend = () => {
        window.clearTimeout(watchdogId);
        finishChunk();
      };

      utt.onerror = (ev) => {
        window.clearTimeout(watchdogId);
        if (this.runId !== expectedRunId) return;
        if (ev.error === 'canceled' || ev.error === 'interrupted') return;
        this.teardownBrowserSpeech();
        this.setStatus(ev.error === 'not-allowed' ? 'blocked' : 'error');
      };

      try {
        window.speechSynthesis.speak(utt);
      } catch {
        window.clearTimeout(watchdogId);
        this.teardownBrowserSpeech();
        this.setStatus('error');
      }
    };

    this.setStatus('playing');
    this.browserDelayId = window.setTimeout(() => {
      if (this.runId !== expectedRunId) return;
      speakIdx(0);
    }, 50);

    return true;
  }

  async play(
    text: string,
    language: LearningLanguage,
    options?: {
      speed?: VoiceSpeed;
      volume?: number;
      startRatio?: number;
      fromUserGesture?: boolean;
      prefetchNextText?: string;
    }
  ): Promise<void> {
    const cleaned = cleanTextForTts(text);
    if (!cleaned) return;
    if (typeof document !== 'undefined' && document.hidden) {
      this.stop(false);
      return;
    }

    this.runId += 1;
    const myRunId = this.runId;

    this.teardownSourceNode();
    this.teardownFallbackAudio();
    this.teardownBrowserSpeech();

    this.currentText = text;
    this.currentLanguage = language;
    if (options?.speed) this.speed = options.speed;
    if (typeof options?.volume === 'number') this.volume = Math.max(0, Math.min(1, options.volume));

    if (options?.fromUserGesture) {
      unlockAudioEngine();
    }

    this.setStatus('loading');

    try {
      const wavBuffer = await fetchTtsWavBuffer(cleaned, language);
      if (this.runId !== myRunId) return;
      if (typeof document !== 'undefined' && document.hidden) {
        this.stop(false);
        return;
      }

      if (options?.prefetchNextText && Date.now() >= cloudTtsCooldownUntil) {
        prefetchTtsSpeech(options.prefetchNextText, language);
      }

      const ctx = getOrCreateAudioContext();
      if (ctx) {
        if (ctx.state === 'suspended') {
          try {
            await ctx.resume();
          } catch {
            // Will check state below
          }
        }

        if (this.runId !== myRunId) return;
        if (typeof document !== 'undefined' && document.hidden) {
          this.stop(false);
          return;
        }

        try {
          const decoded = await ctx.decodeAudioData(wavBuffer.slice(0));
          if (this.runId !== myRunId) return;
          if (typeof document !== 'undefined' && document.hidden) {
            this.stop(false);
            return;
          }
          this.audioBuffer = decoded;
          const startSec = (options?.startRatio ?? 0) * decoded.duration;
          this.callbacks.onProgress?.(startSec, decoded.duration, options?.startRatio ?? 0);

          if (ctx.state === 'running') {
            this.startBufferFromOffset(myRunId, startSec);
            return;
          }

          // AudioContext is suspended — try HTML5 Audio before prompting user
          this.offsetSec = startSec;
        } catch {
          // Fall through to HTMLAudioElement if decodeAudioData fails
        }
      }

      const playedHtml = await this.playWithHtmlAudioFallback(
        myRunId,
        wavBuffer,
        options?.startRatio ?? 0
      );
      if (playedHtml || this.runId !== myRunId) return;
    } catch {
      if (this.runId !== myRunId) return;
    }

    if (typeof document !== 'undefined' && document.hidden) {
      this.stop(false);
      return;
    }

    // Seamless fallback to one deterministically locked local speech voice per language
    // so audio ALWAYS plays reliably and never switches speaker across sessions
    await this.ensureBrowserVoicesLoaded(350);
    if (this.runId !== myRunId) return;
    if (typeof document !== 'undefined' && document.hidden) {
      this.stop(false);
      return;
    }

    const startedBrowser = this.playWithBrowserSpeechFallback(
      myRunId,
      cleaned,
      language,
      options?.startRatio ?? 0
    );
    if (startedBrowser) return;

    this.setStatus('error');
    this.callbacks.onError?.(
      translateTriOrMulti(language, {
        en: 'Voice playback unavailable in this browser — press Listen to retry.',
        ar: 'تعذّر تشغيل الصوت في هذا المتصفح — اضغط استماع للمحاولة.',
        fr: 'Lecture vocale indisponible dans ce navigateur.',
        es: 'Audio no disponible en este navegador — pulsa Escuchar.',
        de: 'Sprachausgabe in diesem Browser nicht verfügbar.',
        tr: 'Bu tarayıcıda ses çalma kullanılamıyor.',
      })
    );
  }
}
