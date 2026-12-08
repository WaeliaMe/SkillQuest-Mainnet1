import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Send,
  Sparkles,
  Volume2,
  X,
} from '@/src/components/ui/lucideIcons';
import { getPreferredAiVoice, translateTriOrMulti } from '../../lib/languages';
import { aiTutorService, buildTutorContextSnapshot } from '../../services/aiTutorService';
import { unlockAudioEngine, VoiceAudioEngine } from '../../services/voiceAudioEngine';
import type {
  LearnerProfile,
  LearningLanguage,
  LearningMemoryState,
  Lesson,
  SubSkill,
} from '../../types/skillquest';

interface LiveTranscriptItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface LiveVoiceTutorModalProps {
  isOpen: boolean;
  onClose: () => void;
  subSkill: SubSkill;
  lesson: Lesson;
  moduleTitle: string;
  language: LearningLanguage;
  learnerLevel: number;
  profile: LearnerProfile;
  learningMemory: LearningMemoryState;
}

type CallStatus = 'connecting' | 'live' | 'turn_fallback' | 'listening' | 'speaking' | 'error';

function float32ToPcm16Base64(input: Float32Array, sourceRate: number, targetRate = 16000): string {
  const ratio = sourceRate / targetRate;
  const newLen = Math.max(1, Math.floor(input.length / ratio));
  const pcm16 = new Int16Array(newLen);
  for (let i = 0; i < newLen; i += 1) {
    const idx = Math.min(input.length - 1, Math.floor(i * ratio));
    const clamped = Math.max(-1, Math.min(1, input[idx]));
    pcm16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function pcm24kBase64ToFloat32(base64: string): Float32Array {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i += 1) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export function LiveVoiceTutorModal({
  isOpen,
  onClose,
  subSkill,
  lesson,
  moduleTitle,
  language,
  learnerLevel,
  profile,
  learningMemory,
}: LiveVoiceTutorModalProps) {
  const t = useCallback(
    <T,>(map: { en: T; ar?: T; fr?: T; es?: T; de?: T; tr?: T }): T =>
      translateTriOrMulti(language, map),
    [language]
  );

  const [status, setStatus] = useState<CallStatus>('connecting');
  const [muted, setMuted] = useState(false);
  const [turnMode, setTurnMode] = useState(false);
  const [isRecordingTurn, setIsRecordingTurn] = useState(false);
  const [isProcessingTurn, setIsProcessingTurn] = useState(false);
  const [textDraft, setTextDraft] = useState('');
  const [errorNote, setErrorNote] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<LiveTranscriptItem[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef(0);
  const activeAudioNodesRef = useRef<AudioBufferSourceNode[]>([]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const voiceEngineRef = useRef<VoiceAudioEngine | null>(null);
  const mutedRef = useRef(false);
  const closedRef = useRef(false);

  mutedRef.current = muted;

  const appendTranscript = useCallback((role: 'user' | 'assistant', text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role && Date.now() - Number(last.id.split('-')[1] || 0) < 3500) {
        return [
          ...prev.slice(0, -1),
          { ...last, text: `${last.text} ${clean}`.trim() },
        ];
      }
      return [...prev.slice(-14), { id: `${role}-${Date.now()}`, role, text: clean }];
    });
  }, []);

  const stopScheduledAudio = useCallback(() => {
    for (const node of activeAudioNodesRef.current) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // ignore stopped audio nodes
      }
    }
    activeAudioNodesRef.current = [];
    if (playCtxRef.current) {
      nextPlayTimeRef.current = playCtxRef.current.currentTime;
    } else {
      nextPlayTimeRef.current = 0;
    }
  }, []);

  const teardownAll = useCallback(() => {
    closedRef.current = true;
    stopScheduledAudio();

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (captureCtxRef.current) {
      try {
        void captureCtxRef.current.close();
      } catch {
        // ignore
      }
      captureCtxRef.current = null;
    }
    if (playCtxRef.current) {
      try {
        void playCtxRef.current.close();
      } catch {
        // ignore
      }
      playCtxRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;

    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) {
        track.stop();
      }
      micStreamRef.current = null;
    }

    if (voiceEngineRef.current) {
      voiceEngineRef.current.destroy();
      voiceEngineRef.current = null;
    }
  }, [stopScheduledAudio]);

  const schedulePcm24kAudio = useCallback(
    (base64Audio: string) => {
      if (closedRef.current) return;
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;

      if (!playCtxRef.current || playCtxRef.current.state === 'closed') {
        playCtxRef.current = new Ctor({ sampleRate: 24000 });
        nextPlayTimeRef.current = playCtxRef.current.currentTime;
      }
      const ctx = playCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }

      const floatSamples = pcm24kBase64ToFloat32(base64Audio);
      if (floatSamples.length === 0) return;

      const audioBuffer = ctx.createBuffer(1, floatSamples.length, 24000);
      audioBuffer.copyToChannel(floatSamples, 0);

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);

      const now = ctx.currentTime;
      const startAt = Math.max(now + 0.02, nextPlayTimeRef.current);
      nextPlayTimeRef.current = startAt + audioBuffer.duration;
      activeAudioNodesRef.current.push(source);
      setStatus('speaking');

      source.onended = () => {
        activeAudioNodesRef.current = activeAudioNodesRef.current.filter((n) => n !== source);
        if (!closedRef.current && activeAudioNodesRef.current.length === 0) {
          setStatus((prev) => (prev === 'speaking' ? 'live' : prev));
        }
      };

      source.start(startAt);
    },
    []
  );

  const runTurnBasedVoiceReply = useCallback(
    async (spokenText: string) => {
      const clean = spokenText.trim();
      if (!clean || closedRef.current) return;
      appendTranscript('user', clean);
      setIsProcessingTurn(true);
      setStatus('speaking');
      setErrorNote(null);

      try {
        const snapshot = buildTutorContextSnapshot({
          profile,
          learnerLevel,
          subSkill,
          lesson,
          moduleTitle,
          language,
        });
        const response = await aiTutorService.requestStudioGuidance({
          mode: 'teach-me',
          message: clean,
          language,
          context: snapshot,
          learningMemory,
        });
        if (closedRef.current) return;
        appendTranscript('assistant', response.reply);

        if (!voiceEngineRef.current) {
          voiceEngineRef.current = new VoiceAudioEngine();
        }
        voiceEngineRef.current.setCallbacks({
          onEnded: () => {
            if (!closedRef.current) setStatus('turn_fallback');
          },
          onError: () => {
            if (!closedRef.current) setStatus('turn_fallback');
          },
        });
        await voiceEngineRef.current.play(response.reply, language, {
          fromUserGesture: true,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unable to complete voice turn.';
        setErrorNote(msg);
        setStatus('turn_fallback');
      } finally {
        if (!closedRef.current) {
          setIsProcessingTurn(false);
        }
      }
    },
    [appendTranscript, language, learnerLevel, learningMemory, lesson, moduleTitle, profile, subSkill]
  );

  const activateTurnFallback = useCallback((reason?: string) => {
    if (closedRef.current) return;
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (captureCtxRef.current) {
      try {
        void captureCtxRef.current.close();
      } catch {
        // ignore
      }
      captureCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setTurnMode(true);
    setStatus('turn_fallback');
    if (reason) setErrorNote(reason);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      teardownAll();
      return;
    }

    closedRef.current = false;
    setErrorNote(null);
    setTranscripts([]);
    setTurnMode(false);
    setStatus('connecting');
    unlockAudioEngine();

    let cancelled = false;

    const initLiveCall = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (cancelled) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        micStreamRef.current = stream;

        const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
        const ws = new WebSocket(`${protocol}://${window.location.host}/api/tutor/live`);
        wsRef.current = ws;

        const contextSummary = `${subSkill.name} — ${moduleTitle} — ${lesson.title}. Objectives: ${lesson.objectives.slice(0, 3).join('; ')}`;
        let receivedReady = false;

        const readyTimeout = window.setTimeout(() => {
          if (!receivedReady && !cancelled) {
            activateTurnFallback();
          }
        }, 7000);

        ws.onopen = () => {
          if (cancelled) return;
          ws.send(
            JSON.stringify({
              type: 'start',
              language,
              voiceName: getPreferredAiVoice(),
              context: contextSummary,
            })
          );
        };

        ws.onmessage = (event) => {
          if (cancelled) return;
          try {
            const payload = JSON.parse(String(event.data)) as {
              type?: string;
              text?: string;
              audio?: string;
              error?: string;
            };
            if (payload.type === 'ready') {
              receivedReady = true;
              window.clearTimeout(readyTimeout);
              setStatus('live');

              // Start 16kHz PCM mic capture
              const Ctor =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext?: typeof AudioContext })
                  .webkitAudioContext;
              if (Ctor && micStreamRef.current) {
                const capCtx = new Ctor();
                captureCtxRef.current = capCtx;
                const src = capCtx.createMediaStreamSource(micStreamRef.current);
                const processor = capCtx.createScriptProcessor(4096, 1, 1);
                processorRef.current = processor;

                processor.onaudioprocess = (ev) => {
                  if (
                    closedRef.current ||
                    mutedRef.current ||
                    ws.readyState !== WebSocket.OPEN
                  ) {
                    return;
                  }
                  const inputData = ev.inputBuffer.getChannelData(0);
                  const b64 = float32ToPcm16Base64(inputData, capCtx.sampleRate, 16000);
                  ws.send(JSON.stringify({ type: 'audio', audio: b64 }));
                };

                src.connect(processor);
                processor.connect(capCtx.destination);
              }

              // Greet the learner promptly in the active language
              ws.send(
                JSON.stringify({
                  type: 'text',
                  text:
                    language === 'ar'
                      ? `مرحباً، أنا جاهز لدرس "${lesson.title}". قدّم لي ترحيباً سريعاً ثم اسألني سؤالاً افتتاحياً قصيراً.`
                      : `Hello! I'm ready to practice "${lesson.title}". Greet me briefly and ask an opening check-in question.`,
                })
              );
              return;
            }

            if (payload.type === 'inputTranscript' && payload.text) {
              appendTranscript('user', payload.text);
              return;
            }

            if (payload.type === 'outputTranscript' && payload.text) {
              appendTranscript('assistant', payload.text);
              return;
            }

            if (payload.type === 'audio' && payload.audio) {
              schedulePcm24kAudio(payload.audio);
              return;
            }

            if (payload.type === 'interrupted') {
              stopScheduledAudio();
              setStatus('live');
              return;
            }

            if (payload.type === 'turnComplete') {
              if (activeAudioNodesRef.current.length === 0) {
                setStatus('live');
              }
              return;
            }

            if (payload.type === 'error') {
              window.clearTimeout(readyTimeout);
              activateTurnFallback(payload.error);
            }
          } catch {
            // ignore non-json frames
          }
        };

        ws.onerror = () => {
          window.clearTimeout(readyTimeout);
          if (!cancelled) {
            activateTurnFallback();
          }
        };

        ws.onclose = () => {
          window.clearTimeout(readyTimeout);
          if (!cancelled && !closedRef.current && !receivedReady) {
            activateTurnFallback();
          }
        };
      } catch (err: unknown) {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : t({
                en: 'Microphone permission is needed for voice calls — you can still type below.',
                ar: 'مطلوب إذن الميكروفون للمكالمة الصوتية — ويمكنك أيضاً الكتابة بالأسفل.',
              });
        setErrorNote(msg);
        setTurnMode(true);
        setStatus('turn_fallback');
      }
    };

    void initLiveCall();

    return () => {
      cancelled = true;
      teardownAll();
    };
  }, [
    activateTurnFallback,
    appendTranscript,
    isOpen,
    language,
    lesson.objectives,
    lesson.title,
    moduleTitle,
    schedulePcm24kAudio,
    stopScheduledAudio,
    subSkill.name,
    t,
    teardownAll,
  ]);

  const handleToggleTurnRecord = async () => {
    if (isRecordingTurn) {
      setIsRecordingTurn(false);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    try {
      unlockAudioEngine();
      let stream = micStreamRef.current;
      if (!stream || stream.getTracks().every((tr) => tr.readyState === 'ended')) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = stream;
      }
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recordedChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        recordedChunksRef.current = [];
        if (blob.size < 250 || closedRef.current) return;
        setIsProcessingTurn(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          const { transcript } = await aiTutorService.transcribeAudio({
            audioBase64,
            mimeType: blob.type || 'audio/webm',
            language,
          });
          if (transcript?.trim()) {
            await runTurnBasedVoiceReply(transcript);
          } else {
            setIsProcessingTurn(false);
          }
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Transcription error.';
          setErrorNote(msg);
          setIsProcessingTurn(false);
        }
      };

      recorder.start();
      setIsRecordingTurn(true);
      setStatus('listening');
    } catch {
      setErrorNote(
        t({
          en: 'Unable to access microphone for voice recording.',
          ar: 'تعذّر الوصول إلى الميكروفون للتسجيل الصوتي.',
        })
      );
    }
  };

  const handleSendTextMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = textDraft.trim();
    if (!clean) return;
    setTextDraft('');

    if (!turnMode && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      appendTranscript('user', clean);
      wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
      return;
    }

    void runTurnBasedVoiceReply(clean);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#03050C]/85 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={t({
        en: 'Live Voice AI Tutor Call',
        ar: 'مكالمة صوتية حية مع المعلّم الذكي',
        fr: 'Appel vocal en direct avec le tuteur IA',
        es: 'Llamada de voz en vivo con tutor IA',
        de: 'Live-Sprachanruf mit KI-Tutor',
        tr: 'Canlı YZ Eğitmen Sesli Görüşmesi',
      })}
      dir={language === 'ar' ? 'rtl' : 'ltr'}
    >
      <div className="w-full max-w-xl rounded-3xl border border-[#8B5CF6]/45 bg-[#0A0F22] shadow-[0_28px_80px_-20px_rgba(124,58,237,0.75)] overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10 bg-[#0D132B]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#8B5CF6] to-[#38BDF8] flex items-center justify-center shrink-0">
              <Phone className="w-5 h-5 text-white" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-bold text-[#F3F4F6] truncate">
                  {t({
                    en: 'Live Voice AI Tutor',
                    ar: 'المعلّم الذكي — صوت حي مباشر',
                    fr: 'Tuteur Vocal IA en Direct',
                    es: 'Tutor de Voz IA en Vivo',
                    de: 'Live-Sprachtutor KI',
                    tr: 'Canlı Sesli YZ Eğitmen',
                  })}
                </h2>
                <span className="font-mono-num text-[10px] px-2 py-0.5 rounded-full border border-[#B6F36A]/45 bg-[#B6F36A]/15 text-[#B6F36A] shrink-0">
                  Pro Live · 0.314 π
                </span>
              </div>
              <p className="text-xs text-[#9CA3AF] truncate">
                {subSkill.name} · {lesson.title}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              teardownAll();
              onClose();
            }}
            aria-label={t({
              en: 'Close live call',
              ar: 'إغلاق المكالمة',
            })}
            className="w-9 h-9 rounded-full border border-white/10 bg-white/5 hover:bg-white/10 flex items-center justify-center text-[#D1D5DB]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Visual Orb + Status */}
        <div className="px-5 py-5 flex flex-col items-center justify-center text-center gap-3 bg-[#080C1B] border-b border-white/10">
          <div
            className={`w-20 h-20 rounded-full flex items-center justify-center border-2 transition-all ${
              status === 'speaking'
                ? 'border-[#B6F36A] bg-[#B6F36A]/15 shadow-[0_0_32px_rgba(182,243,106,0.45)] scale-105'
                : status === 'live' || status === 'listening'
                  ? 'border-[#38BDF8] bg-[#38BDF8]/15 shadow-[0_0_28px_rgba(56,189,248,0.4)]'
                  : 'border-[#8B5CF6]/50 bg-[#8B5CF6]/15'
            }`}
          >
            {status === 'connecting' || isProcessingTurn ? (
              <Loader2 className="w-8 h-8 text-[#C4B5FD] animate-spin" aria-hidden="true" />
            ) : status === 'speaking' ? (
              <Volume2 className="w-8 h-8 text-[#B6F36A]" aria-hidden="true" />
            ) : (
              <Sparkles className="w-8 h-8 text-[#38BDF8]" aria-hidden="true" />
            )}
          </div>

          <div>
            <p className="text-sm font-semibold text-[#F3F4F6]">
              {status === 'connecting'
                ? t({
                    en: 'Connecting live voice studio...',
                    ar: 'جاري الاتصال باستوديو الصوت الحي...',
                    fr: 'Connexion au studio vocal en direct...',
                    es: 'Conectando al estudio de voz en vivo...',
                    de: 'Verbinde mit Live-Sprachstudio...',
                    tr: 'Canlı ses stüdyosuna bağlanılıyor...',
                  })
                : status === 'speaking'
                  ? t({
                      en: 'AI Tutor is speaking...',
                      ar: 'المعلّم الذكي يتحدث الآن...',
                      fr: 'Le tuteur IA parle...',
                      es: 'El tutor IA está hablando...',
                      de: 'KI-Tutor spricht...',
                      tr: 'YZ Eğitmen konuşuyor...',
                    })
                  : status === 'listening'
                    ? t({
                        en: 'Listening to your voice — tap Mic when done',
                        ar: 'أستمع إلى صوتك — اضغط الميكروفون عند الانتهاء',
                        fr: 'Écoute en cours — appuyez pour terminer',
                        es: 'Escuchando tu voz — pulsa Mic al terminar',
                        de: 'Höre zu — zum Beenden Mikrofon tippen',
                        tr: 'Dinleniyor — bitirmek için mikrofona dokunun',
                      })
                    : turnMode
                      ? t({
                          en: 'Turn-Based Voice Mode Active — Tap Mic to Speak',
                          ar: 'وضع المحادثة الصوتية التفاعلية جاهز — اضغط الميكروفون للتحدث',
                          fr: 'Mode vocal tour par tour actif — Appuyez sur le micro',
                          es: 'Modo de voz por turnos activo — Pulsa el micrófono',
                          de: 'Sprachmodus aktiv — Mikrofon antippen zum Sprechen',
                          tr: 'Sesli Sohbet Hazır — Konuşmak İçin Mikrofona Dokunun',
                        })
                      : muted
                        ? t({
                            en: 'Microphone muted — unmute or type below',
                            ar: 'الميكروفون مكتوم — أعد تفعيله أو اكتب بالأسفل',
                            fr: 'Micro coupé — réactivez ou écrivez ci-dessous',
                            es: 'Micrófono silenciado — activa o escribe abajo',
                            de: 'Mikrofon stumm — aktivieren oder unten schreiben',
                            tr: 'Mikrofon sessize alındı — açın veya aşağıya yazın',
                          })
                        : t({
                            en: 'Live Call Active — Speak Naturally Anytime',
                            ar: 'المكالمة الحية متصلة — تحدث بشكل طبيعي في أي وقت',
                            fr: 'Appel en direct actif — Parlez naturellement',
                            es: 'Llamada en vivo activa — Habla con naturalidad',
                            de: 'Live-Anruf aktiv — Sprich einfach los',
                            tr: 'Canlı Görüşme Aktif — Doğalca Konuşun',
                          })}
            </p>
            {errorNote && (
              <p className="text-[11px] text-amber-300 mt-1">{errorNote}</p>
            )}
          </div>
        </div>

        {/* Transcript Feed */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5 min-h-[160px] max-h-[260px]">
          {transcripts.length === 0 ? (
            <p className="text-xs text-[#9CA3AF] text-center py-6">
              {t({
                en: 'Live captions from your voice conversation will appear here.',
                ar: 'ستظهر النصوص المباشرة لمحادثتك الصوتية هنا.',
                fr: 'Les sous-titres en direct apparaîtront ici.',
                es: 'Los subtítulos en vivo aparecerán aquí.',
                de: 'Live-Untertitel erscheinen hier.',
                tr: 'Canlı konuşma dökümü burada görünecektir.',
              })}
            </p>
          ) : (
            transcripts.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  item.role === 'user'
                    ? 'bg-[#7C3AED]/25 border border-[#8B5CF6]/40 text-[#EDE9FE] ms-8'
                    : 'bg-[#101833] border border-white/10 text-[#E5E7EB] me-8'
                }`}
              >
                <span className="font-mono-num text-[10px] font-bold uppercase tracking-wider text-[#B6F36A] block mb-0.5">
                  {item.role === 'user'
                    ? profile.displayName.split(' ')[0] || 'You'
                    : 'SkillQuest AI'}
                </span>
                {item.text}
              </div>
            ))
          )}
        </div>

        {/* Text Prompt Backup + Call Controls */}
        <div className="p-4 border-t border-white/10 bg-[#0D132B] space-y-3">
          <form onSubmit={handleSendTextMessage} className="flex items-center gap-2">
            <input
              type="text"
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              placeholder={t({
                en: 'Type a quick question to the live tutor...',
                ar: 'اكتب سؤالاً سريعاً للمعلّم في المكالمة...',
                fr: 'Écrire une question au tuteur...',
                es: 'Escribe una pregunta rápida al tutor...',
                de: 'Kurze Frage an den Live-Tutor...',
                tr: 'Canlı eğitmene hızlı bir soru yaz...',
              })}
              className="sq-input flex-1 min-h-[40px] px-3.5 rounded-xl text-xs"
            />
            <button
              type="submit"
              disabled={!textDraft.trim() || isProcessingTurn}
              aria-label={t({ en: 'Send message', ar: 'إرسال' })}
              className="sq-btn-primary w-10 h-10 rounded-xl flex items-center justify-center text-white disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          <div className="flex items-center justify-center gap-3">
            {!turnMode ? (
              <button
                type="button"
                onClick={() => setMuted((prev) => !prev)}
                className={`min-h-[44px] px-5 rounded-full text-xs font-semibold inline-flex items-center gap-2 border transition-colors ${
                  muted
                    ? 'border-amber-400/55 bg-amber-500/20 text-amber-200'
                    : 'border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#BAE6FD]'
                }`}
              >
                {muted ? (
                  <>
                    <MicOff className="w-4 h-4" aria-hidden="true" />
                    <span>{t({ en: 'Unmute Mic', ar: 'تشغيل الميكروفون' })}</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" aria-hidden="true" />
                    <span>{t({ en: 'Mute Mic', ar: 'كتم الميكروفون' })}</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled={isProcessingTurn}
                onClick={() => void handleToggleTurnRecord()}
                className={`min-h-[44px] px-5 rounded-full text-xs font-semibold inline-flex items-center gap-2 border transition-colors ${
                  isRecordingTurn
                    ? 'border-rose-400 bg-rose-500/25 text-rose-100 animate-pulse'
                    : 'border-[#B6F36A]/55 bg-[#B6F36A]/20 text-[#D9F99D]'
                }`}
              >
                {isRecordingTurn ? (
                  <>
                    <MicOff className="w-4 h-4" aria-hidden="true" />
                    <span>{t({ en: 'Stop & Send', ar: 'إيقاف وإرسال الصوت' })}</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" aria-hidden="true" />
                    <span>{t({ en: 'Tap to Speak', ar: 'اضغط للتحدث' })}</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                teardownAll();
                onClose();
              }}
              className="min-h-[44px] px-5 rounded-full border border-rose-500/60 bg-rose-600/85 hover:bg-rose-600 text-xs font-bold text-white inline-flex items-center gap-2 transition-colors"
            >
              <PhoneOff className="w-4 h-4" aria-hidden="true" />
              <span>
                {t({
                  en: 'End Call',
                  ar: 'إنهاء المكالمة',
                  fr: 'Raccrocher',
                  es: 'Finalizar llamada',
                  de: 'Auflegen',
                  tr: 'Çağrıyı Bitir',
                })}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
