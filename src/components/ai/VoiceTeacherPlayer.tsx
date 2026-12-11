import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
} from '@/src/components/ui/lucideIcons';
import {
  EnginePlaybackStatus,
  unlockAudioEngine,
  VoiceAudioEngine,
  VoiceSpeed,
} from '../../services/voiceAudioEngine';
import {
  extractSpokenWordPlan,
  formatAudioClock,
  prepareSpeechSentences,
  resolveSentenceIndexByProgress,
  resolveWordIndexByProgress,
  VoicePlaybackStatus,
} from '../../services/voiceTeacherService';
import {
  AiVoicePreset,
  FLUENT_AI_VOICES,
  getDefaultSpeedForLanguage,
  getLocalizedAiVoiceLabel,
  getPreferredAiVoice,
  setPreferredAiVoice,
  translateTriOrMulti,
} from '../../lib/languages';
import type { LearningLanguage } from '../../types/skillquest';

interface VoiceTeacherPlayerProps {
  text: string;
  prefetchText?: string;
  language?: LearningLanguage;
  autoPlay?: boolean;
  autoPlayNonce?: number;
  compact?: boolean;
  dockMode?: boolean;
  minimalFullscreenMode?: boolean;
  rightActions?: React.ReactNode;
  hideTranscriptBox?: boolean;
  showWaveform?: boolean;
  captionsOpen?: boolean;
  onToggleCaptions?: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  jumpToWordRequest?: { wordIndex: number; nonce: number } | null;
  isActive?: boolean;
  onActiveWordChange?: (wordIndex: number) => void;
  onActiveSentenceChange?: (sentenceIndex: number, sentences: string[]) => void;
  onProgressChange?: (ratio: number) => void;
  onPlaybackFinished?: () => void;
  onPlaybackStatusChange?: (status: VoicePlaybackStatus) => void;
}

const SPEED_OPTIONS: VoiceSpeed[] = [0.85, 1, 1.1, 1.15, 1.3];

export function VoiceTeacherPlayer({
  text,
  prefetchText,
  language = 'en',
  autoPlay = false,
  autoPlayNonce = 0,
  compact = false,
  dockMode = false,
  minimalFullscreenMode = false,
  rightActions,
  captionsOpen = false,
  onToggleCaptions,
  isFullscreen = false,
  onToggleFullscreen,
  jumpToWordRequest = null,
  isActive = true,
  onActiveWordChange,
  onActiveSentenceChange,
  onProgressChange,
  onPlaybackFinished,
  onPlaybackStatusChange,
}: VoiceTeacherPlayerProps) {
  const sentences = useMemo(() => prepareSpeechSentences(text, language), [text, language]);
  const wordPlan = useMemo(() => extractSpokenWordPlan(text), [text]);

  const [status, setStatus] = useState<EnginePlaybackStatus>('idle');
  const [speed, setSpeed] = useState<VoiceSpeed>(() => getDefaultSpeedForLanguage(language));
  const [voicePreset, setVoicePreset] = useState<AiVoicePreset>(() => getPreferredAiVoice());
  const speedRef = useRef<VoiceSpeed>(speed);
  speedRef.current = speed;
  const [volume, setVolume] = useState<number>(1);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [progressRatio, setProgressRatio] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const effectiveVolume = isMuted ? 0 : volume;
  const estimatedDurationSec = useMemo(() => {
    const wordsPerSec = 2.5 * speed;
    return Math.max(3, Math.round(wordPlan.words.length / wordsPerSec));
  }, [speed, wordPlan.words.length]);

  // Ref-stabilized callbacks so parent re-renders NEVER cancel or restart audio
  const cbRef = useRef({
    wordPlan,
    sentences,
    onActiveWordChange,
    onActiveSentenceChange,
    onProgressChange,
    onPlaybackFinished,
    onPlaybackStatusChange,
  });
  cbRef.current = {
    wordPlan,
    sentences,
    onActiveWordChange,
    onActiveSentenceChange,
    onProgressChange,
    onPlaybackFinished,
    onPlaybackStatusChange,
  };

  const engineRef = useRef<VoiceAudioEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new VoiceAudioEngine();
  }

  // Bind callbacks once and destroy ONLY on actual component unmount
  useEffect(() => {
    const engine = engineRef.current!;
    engine.setCallbacks({
      onStatusChange: (nextStatus) => {
        setStatus(nextStatus);
        cbRef.current.onPlaybackStatusChange?.(nextStatus);
      },
      onProgress: (curSec, durSec, ratio) => {
        setCurrentTimeSec(curSec);
        if (durSec > 0) setDurationSec(durSec);
        setProgressRatio(ratio);
        cbRef.current.onProgressChange?.(ratio);

        const { wordPlan: wp, sentences: sents } = cbRef.current;
        if (wp.words.length > 0 && ratio > 0) {
          const wIdx = resolveWordIndexByProgress(wp.words, ratio);
          cbRef.current.onActiveWordChange?.(wIdx);
        }
        if (sents.length > 0 && ratio > 0) {
          const sIdx = resolveSentenceIndexByProgress(sents, ratio);
          cbRef.current.onActiveSentenceChange?.(sIdx, sents);
        }
      },
      onEnded: () => {
        setProgressRatio(0);
        setCurrentTimeSec(0);
        cbRef.current.onProgressChange?.(1);
        cbRef.current.onActiveWordChange?.(-1);
        cbRef.current.onActiveSentenceChange?.(-1, cbRef.current.sentences);
        cbRef.current.onPlaybackFinished?.();
      },
      onError: (msg) => {
        setErrorMsg(msg);
      },
    });

    const unlockListener = () => unlockAudioEngine();
    window.addEventListener('pointerdown', unlockListener, { passive: true });
    window.addEventListener('keydown', unlockListener, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', unlockListener);
      window.removeEventListener('keydown', unlockListener);
      engine.destroy();
    };
  }, []);

  // Apply per-language default speed (Arabic 1.15x, English 1x, others 1.1x)
  useEffect(() => {
    const nextDefault = getDefaultSpeedForLanguage(language);
    speedRef.current = nextDefault;
    setSpeed(nextDefault);
    engineRef.current?.setSpeed(nextDefault);
  }, [language]);

  useEffect(() => {
    if (!isActive) {
      lastPlayKeyRef.current = null;
      engineRef.current?.stop(true);
    }
  }, [isActive]);

  // Stop & auto-play when scene narration text or language changes
  const lastPlayKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const engine = engineRef.current!;
    setErrorMsg(null);
    setProgressRatio(0);
    setCurrentTimeSec(0);
    setDurationSec(0);

    if (!isActive || !autoPlay || wordPlan.words.length === 0) {
      lastPlayKeyRef.current = null;
      engine.stop(true);
      return;
    }

    const key = `${text}::${language}::${autoPlayNonce}`;
    if (lastPlayKeyRef.current === key) return;

    const effectiveSpeed = speedRef.current;
    lastPlayKeyRef.current = key;
    void engine.play(text, language, {
      speed: effectiveSpeed,
      volume: effectiveVolume,
      prefetchNextText: prefetchText,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, language, autoPlay, autoPlayNonce, isActive]);

  // If browser blocked initial autoplay before first gesture, unlock on next tap
  useEffect(() => {
    if (status !== 'blocked') return;
    const onTap = () => {
      unlockAudioEngine();
      void engineRef.current?.resume();
    };
    window.addEventListener('pointerdown', onTap, { once: true });
    return () => window.removeEventListener('pointerdown', onTap);
  }, [status]);

  // Seek from clicked word in captions
  useEffect(() => {
    if (!jumpToWordRequest || wordPlan.words.length === 0) return;
    unlockAudioEngine();
    const ratio = Math.max(
      0,
      Math.min(0.98, jumpToWordRequest.wordIndex / Math.max(1, wordPlan.words.length))
    );
    void engineRef.current?.seek(ratio);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpToWordRequest?.nonce]);

  if (wordPlan.words.length === 0) return null;

  const displayedTotal = durationSec > 0 ? durationSec : estimatedDurationSec;

  const handlePlayPause = () => {
    setErrorMsg(null);
    unlockAudioEngine();
    const engine = engineRef.current!;

    if (status === 'playing') {
      engine.pause();
      return;
    }
    if (status === 'paused' || status === 'blocked') {
      void engine.resume();
      return;
    }
    void engine.play(text, language, {
      speed,
      volume: effectiveVolume,
      fromUserGesture: true,
      prefetchNextText: prefetchText,
    });
  };

  const handleReplay = () => {
    setErrorMsg(null);
    unlockAudioEngine();
    void engineRef.current?.play(text, language, {
      speed,
      volume: effectiveVolume,
      startRatio: 0,
      fromUserGesture: true,
      prefetchNextText: prefetchText,
    });
  };

  const handleStop = () => {
    engineRef.current?.stop(true);
    cbRef.current.onActiveWordChange?.(-1);
    cbRef.current.onActiveSentenceChange?.(-1, sentences);
  };

  const handleSpeedCycle = () => {
    const idx = SPEED_OPTIONS.indexOf(speed);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setSpeed(next);
    engineRef.current?.setSpeed(next);
  };

  const handleVoiceCycle = () => {
    const idx = FLUENT_AI_VOICES.findIndex((v) => v.id === voicePreset);
    const next = FLUENT_AI_VOICES[(idx + 1) % FLUENT_AI_VOICES.length] ?? FLUENT_AI_VOICES[0];
    setVoicePreset(next.id);
    setPreferredAiVoice(next.id);
    if (status === 'playing' || status === 'paused' || status === 'loading') {
      unlockAudioEngine();
      void engineRef.current?.play(text, language, {
        speed,
        volume: effectiveVolume,
        startRatio: 0,
        fromUserGesture: true,
        prefetchNextText: prefetchText,
      });
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    engineRef.current?.setVolume(nextMuted ? 0 : volume);
  };

  const handleVolumeChange = (val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    setVolume(clamped);
    if (clamped > 0 && isMuted) setIsMuted(false);
    engineRef.current?.setVolume(clamped);
  };

  const handleScrub = (ratio: number) => {
    unlockAudioEngine();
    setProgressRatio(ratio);
    void engineRef.current?.seek(ratio);
  };

  if (minimalFullscreenMode) {
    return (
      <div className="w-full max-w-full min-w-0 inline-flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 rounded-2xl border border-white/15 bg-[#0A0F24]/95 px-3 py-2 shadow-[0_12px_36px_rgba(0,0,0,0.45)]">
        <button
          type="button"
          disabled={status === 'loading'}
          onClick={handlePlayPause}
          aria-label={
            status === 'playing'
              ? translateTriOrMulti(language, {
                  en: 'Pause voice',
                  ar: 'إيقاف الصوت مؤقتاً',
                  fr: 'Mettre la voix en pause',
                  es: 'Pausar voz',
                  de: 'Stimme pausieren',
                  tr: 'Sesi duraklat',
                })
              : translateTriOrMulti(language, {
                  en: 'Play voice',
                  ar: 'تشغيل الصوت',
                  fr: 'Lire la voix',
                  es: 'Reproducir voz',
                  de: 'Stimme abspielen',
                  tr: 'Sesi oynat',
                })
          }
          className={`h-8 min-w-[34px] px-2.5 rounded-full sq-btn-primary text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-55 shrink-0 ${
            status === 'blocked' ? 'ring-2 ring-[#B6F36A]' : ''
          }`}
        >
          {status === 'loading' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : status === 'playing' ? (
            <Pause className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
          )}
          {status === 'blocked' && (
            <span>
              {translateTriOrMulti(language, {
                en: 'Enable',
                ar: 'تشغيل',
                fr: 'Activer',
                es: 'Activar',
                de: 'Ton an',
                tr: 'Sesi Aç',
              })}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={handleVoiceCycle}
          aria-label={translateTriOrMulti(language, {
            en: 'Switch AI teacher voice',
            ar: 'تبديل صوت المعلم الذكي',
            fr: 'Changer la voix du mentor',
            es: 'Cambiar voz del mentor',
            de: 'Lehrerstimme wechseln',
            tr: 'Eğitmen sesini değiştir',
          })}
          className="h-8 px-2.5 rounded-full border border-[#8B5CF6]/40 bg-[#121936] hover:border-[#B6F36A]/60 text-[11px] font-semibold text-[#C4B5FD] inline-flex items-center shrink-0"
        >
          <span>{getLocalizedAiVoiceLabel(voicePreset, language)}</span>
        </button>

        <button
          type="button"
          onClick={handleReplay}
          aria-label={translateTriOrMulti(language, {
            en: 'Replay',
            ar: 'إعادة التشغيل',
            fr: 'Rejouer',
            es: 'Repetir',
            de: 'Wiederholen',
            tr: 'Tekrarla',
          })}
          className="h-8 w-8 rounded-full border border-white/15 bg-white/5 hover:border-[#8B5CF6]/60 text-[#E5E7EB] inline-flex items-center justify-center shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={
            isMuted || volume === 0
              ? translateTriOrMulti(language, {
                  en: 'Unmute voice',
                  ar: 'إلغاء كتم الصوت',
                  fr: 'Réactiver le son',
                  es: 'Activar sonido',
                  de: 'Ton einschalten',
                  tr: 'Sesi aç',
                })
              : translateTriOrMulti(language, {
                  en: 'Mute voice',
                  ar: 'كتم الصوت',
                  fr: 'Couper le son',
                  es: 'Silenciar voz',
                  de: 'Ton stummschalten',
                  tr: 'Sesi kapat',
                })
          }
          className="h-8 w-8 rounded-full border border-white/15 bg-white/5 text-[#C4B5FD] hover:text-[#B6F36A] inline-flex items-center justify-center shrink-0"
        >
          {isMuted || volume === 0 ? (
            <VolumeX className="w-3.5 h-3.5 text-rose-300" aria-hidden="true" />
          ) : (
            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>

        {rightActions}

        {onToggleFullscreen && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={translateTriOrMulti(language, {
              en: 'Exit fullscreen',
              ar: 'إنهاء ملء الشاشة',
              fr: 'Quitter le plein écran',
              es: 'Salir de pantalla completa',
              de: 'Vollbild beenden',
              tr: 'Tam ekrandan çık',
            })}
            className="h-8 w-8 rounded-full border border-white/15 bg-white/5 hover:border-[#B6F36A]/60 text-[#DDD6FE] inline-flex items-center justify-center shrink-0"
          >
            <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className={
        dockMode
          ? 'w-full max-w-full min-w-0 space-y-2'
          : 'w-full max-w-full min-w-0 rounded-2xl border border-[#8B5CF6]/35 bg-[#0A0F24]/95 px-3 py-2.5 space-y-2'
      }
    >
      {/* Row 1: Primary Transport + Full-Width Scrubber + Clock + Mute (never overflows horizontally) */}
      <div className="w-full min-w-0 flex items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          disabled={status === 'loading'}
          onClick={handlePlayPause}
          aria-label={status === 'playing' ? 'Pause voice' : 'Play voice'}
          className={`h-8 sm:h-9 min-w-[34px] px-2.5 sm:px-3.5 rounded-full sq-btn-primary text-white text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-55 whitespace-nowrap shrink-0 shadow-[0_0_18px_-4px_rgba(139,92,246,0.8)] ${
            status === 'blocked' ? 'ring-2 ring-[#B6F36A]' : ''
          }`}
        >
          {status === 'loading' ? (
            <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" aria-hidden="true" />
          ) : status === 'playing' ? (
            <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" aria-hidden="true" />
          ) : (
            <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" aria-hidden="true" />
          )}
          {(status === 'blocked' || status === 'loading' || !compact) && (
            <span className={status === 'blocked' ? 'inline' : 'hidden sm:inline'}>
              {status === 'loading'
                ? translateTriOrMulti(language, {
                    en: 'Loading...',
                    ar: 'جاري...',
                    fr: 'Chargement...',
                    es: 'Cargando...',
                    de: 'Lädt...',
                    tr: 'Yükleniyor...',
                  })
                : status === 'blocked'
                  ? translateTriOrMulti(language, {
                      en: 'Enable Voice',
                      ar: 'اضغط لتشغيل الصوت',
                      fr: 'Activer le son',
                      es: 'Activar voz',
                      de: 'Ton aktivieren',
                      tr: 'Sesi Etkinleştir',
                    })
                  : status === 'playing'
                    ? translateTriOrMulti(language, {
                        en: 'Pause',
                        ar: 'إيقاف مؤقت',
                        fr: 'Pause',
                        es: 'Pausa',
                        de: 'Pause',
                        tr: 'Duraklat',
                      })
                    : status === 'paused'
                      ? translateTriOrMulti(language, {
                          en: 'Resume',
                          ar: 'متابعة',
                          fr: 'Reprendre',
                          es: 'Reanudar',
                          de: 'Fortsetzen',
                          tr: 'Devam Et',
                        })
                      : translateTriOrMulti(language, {
                          en: 'Listen',
                          ar: 'استماع',
                          fr: 'Écouter',
                          es: 'Escuchar',
                          de: 'Anhören',
                          tr: 'Dinle',
                        })}
            </span>
          )}
        </button>

        <span className="font-mono-num text-[10px] sm:text-[11px] text-[#E5E7EB] whitespace-nowrap shrink-0 tabular-nums">
          {formatAudioClock(currentTimeSec)} / {formatAudioClock(displayedTotal)}
        </span>

        <div className="flex-1 min-w-[60px] flex items-center">
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(progressRatio * 100)}
            aria-label="Audio playback progress"
            onChange={(e) => handleScrub(Number(e.target.value) / 100)}
            className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-[#1E2646] accent-[#A855F7]"
          />
        </div>

        {!compact && (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0D1328] px-2 py-1 h-8 shrink-0">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={
                isMuted || volume === 0
                  ? translateTriOrMulti(language, {
                      en: 'Unmute voice',
                      ar: 'إلغاء كتم الصوت',
                      fr: 'Réactiver le son',
                      es: 'Activar sonido',
                      de: 'Ton einschalten',
                      tr: 'Sesi aç',
                    })
                  : translateTriOrMulti(language, {
                      en: 'Mute voice',
                      ar: 'كتم الصوت',
                      fr: 'Couper le son',
                      es: 'Silenciar voz',
                      de: 'Ton stummschalten',
                      tr: 'Sesi kapat',
                    })
              }
              className="text-[#C4B5FD] hover:text-[#B6F36A] transition-colors inline-flex items-center justify-center"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-3.5 h-3.5 text-rose-300" aria-hidden="true" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round((isMuted ? 0 : volume) * 100)}
              aria-label={translateTriOrMulti(language, {
                en: 'Voice volume',
                ar: 'مستوى الصوت',
                fr: 'Volume vocal',
                es: 'Volumen de voz',
                de: 'Lautstärke',
                tr: 'Ses düzeyi',
              })}
              onChange={(e) => handleVolumeChange(Number(e.target.value) / 100)}
              className="hidden sm:block w-14 h-1 rounded-full appearance-none cursor-pointer bg-[#1E2646] accent-[#B6F36A]"
            />
          </div>
        )}
      </div>

      {/* Row 2: Secondary Audio Controls + Classroom Navigation Actions (cleanly wrapped inside 100% width) */}
      <div className="w-full min-w-0 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 pt-1 border-t border-white/10">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
          <button
            type="button"
            onClick={handleSpeedCycle}
            aria-label="Speaking speed"
            className="h-8 px-2.5 rounded-xl border border-white/10 bg-[#121936] hover:border-[#B6F36A]/60 font-mono-num text-[11px] font-bold text-[#DDD6FE] whitespace-nowrap shrink-0 tabular-nums"
          >
            {speed}x
          </button>

          <button
            type="button"
            onClick={handleVoiceCycle}
            aria-label={translateTriOrMulti(language, {
              en: 'Switch AI teacher voice',
              ar: 'تبديل نبرة المعلم الذكي',
              fr: 'Changer la voix du mentor',
              es: 'Cambiar voz del mentor',
              de: 'Lehrerstimme wechseln',
              tr: 'Eğitmen sesini değiştir',
            })}
            title={translateTriOrMulti(language, {
              en: 'Switch AI teacher voice',
              ar: 'تبديل نبرة المعلم الذكي',
              fr: 'Changer la voix du mentor',
              es: 'Cambiar voz del mentor',
              de: 'Lehrerstimme wechseln',
              tr: 'Eğitmen sesini değiştir',
            })}
            className="inline-flex h-8 px-2.5 rounded-xl border border-[#8B5CF6]/35 bg-[#121936] hover:border-[#B6F36A]/60 text-[11px] font-semibold text-[#C4B5FD] whitespace-nowrap shrink-0 items-center gap-1"
          >
            <span>{getLocalizedAiVoiceLabel(voicePreset, language)}</span>
          </button>

          <button
            type="button"
            onClick={handleReplay}
            aria-label={translateTriOrMulti(language, {
              en: 'Replay',
              ar: 'إعادة التشغيل',
              fr: 'Rejouer',
              es: 'Repetir',
              de: 'Wiederholen',
              tr: 'Tekrarla',
            })}
            title={translateTriOrMulti(language, {
              en: 'Replay',
              ar: 'إعادة',
              fr: 'Rejouer',
              es: 'Repetir',
              de: 'Wiederholen',
              tr: 'Tekrarla',
            })}
            className="h-8 px-2 rounded-xl border border-white/10 bg-[#121933] hover:border-[#8B5CF6]/60 text-[11px] font-semibold text-[#D1D5DB] inline-flex items-center justify-center gap-1 shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">
              {translateTriOrMulti(language, {
                en: 'Replay',
                ar: 'إعادة',
                fr: 'Rejouer',
                es: 'Repetir',
                de: 'Neu',
                tr: 'Tekrar',
              })}
            </span>
          </button>

          {(status === 'playing' || status === 'paused' || status === 'loading') && (
            <button
              type="button"
              onClick={handleStop}
              aria-label={translateTriOrMulti(language, {
                en: 'Stop',
                ar: 'إيقاف',
                fr: 'Arrêter',
                es: 'Detener',
                de: 'Stoppen',
                tr: 'Durdur',
              })}
              title={translateTriOrMulti(language, {
                en: 'Stop',
                ar: 'إيقاف',
                fr: 'Arrêter',
                es: 'Detener',
                de: 'Stoppen',
                tr: 'Durdur',
              })}
              className="h-8 px-2 rounded-xl border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 text-[11px] font-semibold text-rose-200 inline-flex items-center justify-center gap-1 shrink-0"
            >
              <Square className="w-3 h-3 fill-current" aria-hidden="true" />
              <span className="hidden md:inline">
                {translateTriOrMulti(language, {
                  en: 'Stop',
                  ar: 'إيقاف',
                  fr: 'Stop',
                  es: 'Parar',
                  de: 'Stopp',
                  tr: 'Dur',
                })}
              </span>
            </button>
          )}

          {compact && (
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={
                isMuted || volume === 0
                  ? translateTriOrMulti(language, {
                      en: 'Unmute voice',
                      ar: 'إلغاء كتم الصوت',
                      fr: 'Réactiver le son',
                      es: 'Activar sonido',
                      de: 'Ton einschalten',
                      tr: 'Sesi aç',
                    })
                  : translateTriOrMulti(language, {
                      en: 'Mute voice',
                      ar: 'كتم الصوت',
                      fr: 'Couper le son',
                      es: 'Silenciar voz',
                      de: 'Ton stummschalten',
                      tr: 'Sesi kapat',
                    })
              }
              className="h-8 w-8 rounded-xl border border-white/10 bg-[#121933] text-[#C4B5FD] hover:text-[#B6F36A] inline-flex items-center justify-center shrink-0"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-3.5 h-3.5 text-rose-300" aria-hidden="true" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          )}

          {onToggleCaptions && (
            <button
              type="button"
              onClick={onToggleCaptions}
              aria-expanded={captionsOpen}
              className={`h-8 px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                captionsOpen
                  ? 'border-[#B6F36A]/60 bg-[#B6F36A]/15 text-[#B6F36A]'
                  : 'border-white/10 bg-[#121933] text-[#DDD6FE] hover:border-[#8B5CF6]/60'
              }`}
            >
              <Captions className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {translateTriOrMulti(language, {
                  en: 'CC',
                  ar: 'الترجمة',
                  fr: 'Sous-titres',
                  es: 'Subtítulos',
                  de: 'Untertitel',
                  tr: 'Altyazı',
                })}
              </span>
            </button>
          )}

          {onToggleFullscreen && !dockMode && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={
                isFullscreen
                  ? translateTriOrMulti(language, {
                      en: 'Exit fullscreen',
                      ar: 'إنهاء ملء الشاشة',
                      fr: 'Quitter le plein écran',
                      es: 'Salir de pantalla completa',
                      de: 'Vollbild beenden',
                      tr: 'Tam ekrandan çık',
                    })
                  : translateTriOrMulti(language, {
                      en: 'Fullscreen',
                      ar: 'ملء الشاشة',
                      fr: 'Plein écran',
                      es: 'Pantalla completa',
                      de: 'Vollbild',
                      tr: 'Tam ekran',
                    })
              }
              className="h-8 w-8 rounded-xl border border-white/10 bg-[#121933] text-[#DDD6FE] inline-flex items-center justify-center shrink-0"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        {rightActions && (
          <div className="w-full sm:w-auto max-w-full min-w-0 flex flex-wrap items-center justify-between sm:justify-end gap-1.5">
            {rightActions}
          </div>
        )}
      </div>

      {errorMsg && <p className="text-[11px] text-amber-300 leading-snug">{errorMsg}</p>}
    </div>
  );
}
