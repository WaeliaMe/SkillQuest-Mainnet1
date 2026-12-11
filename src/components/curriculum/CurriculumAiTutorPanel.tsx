import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  Loader2,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  Wrench,
  XCircle,
} from '@/src/components/ui/lucideIcons';
import { PYTHON_EXERCISE_TEST_HARNESSES } from '../../data/pythonExerciseTests';
import { translateTriOrMulti } from '../../lib/languages';
import { runPythonCode } from '../../lib/pyodideRunner';
import { aiTutorService } from '../../services/aiTutorService';
import { requestCurriculumAiCoach } from '../../services/curriculumService';
import type {
  CurriculumAiCoachAction,
  CurriculumAiCoachResponse,
  CurriculumCourse,
  CurriculumLesson,
  CurriculumModule,
  CurriculumPracticeQuestion,
  CurriculumProject,
  LearningLanguage,
} from '../../types/skillquest';

interface ChatItem {
  id: string;
  role: 'user' | 'assistant';
  action?: CurriculumAiCoachAction;
  text: string;
  hint?: string;
  diagnostics?: string[];
  scorePercent?: number;
  practiceQuestion?: CurriculumPracticeQuestion;
}

interface CurriculumAiTutorPanelProps {
  course: CurriculumCourse;
  module: CurriculumModule;
  lesson: CurriculumLesson;
  project?: CurriculumProject | null;
  studentCode: string;
  language: LearningLanguage;
  onCodeReviewScored?: (score: number, feedback: string) => void;
}

export function CurriculumAiTutorPanel({
  course,
  module,
  lesson,
  project,
  studentCode,
  language,
  onCodeReviewScored,
}: CurriculumAiTutorPanelProps) {
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [draft, setDraft] = useState('');
  const [loadingAction, setLoadingAction] = useState<CurriculumAiCoachAction | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [aiAvailable, setAiAvailable] = useState<boolean>(true);
  const [hintStep, setHintStep] = useState(0);
  const [practiceStep, setPracticeStep] = useState(0);
  const [practiceSelections, setPracticeSelections] = useState<Record<string, number>>({});
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const t = <T,>(map: { en: T; ar?: T; fr?: T; es?: T; de?: T; tr?: T }): T =>
    translateTriOrMulti(language, map);

  useEffect(() => {
    let active = true;
    void aiTutorService.checkStatus().then((status) => {
      if (active) setAiAvailable(status.available);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setHintStep(0);
    setPracticeStep(0);
    setErrorMsg(null);
  }, [lesson.id]);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMessageId(null);
  };

  const handleSpeak = async (msgId: string, text: string) => {
    if (speakingMessageId === msgId) {
      stopAudio();
      return;
    }
    stopAudio();
    setSpeakingMessageId(msgId);
    try {
      const result = await aiTutorService.requestSpeechAudio(text, 'Zephyr', language, 'lite');
      const audio = new Audio(`data:${result.mimeType};base64,${result.audioBase64}`);
      audio.playbackRate = language === 'ar' ? 1.15 : 1.0;
      audioRef.current = audio;
      audio.onended = () => setSpeakingMessageId(null);
      audio.onerror = () => setSpeakingMessageId(null);
      await audio.play();
    } catch {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = language === 'ar' ? 'ar-SA' : language;
        utter.rate = language === 'ar' ? 1.15 : 1.0;
        utter.onend = () => setSpeakingMessageId(null);
        utter.onerror = () => setSpeakingMessageId(null);
        window.speechSynthesis.speak(utter);
      } else {
        setSpeakingMessageId(null);
      }
    }
  };

  const buildLocalCurriculumResponse = async (
    action: CurriculumAiCoachAction
  ): Promise<Omit<ChatItem, 'id' | 'role'>> => {
    if (action === 'simplify') {
      const objectivesList = lesson.learningObjectives
        .map((obj, idx) => `${idx + 1}. ${obj}`)
        .join('\n');
      const summaryExcerpt = lesson.contentMarkdown
        .replace(/```[\s\S]*?```/g, '')
        .replace(/#+/g, '')
        .trim()
        .slice(0, 420);
      return {
        action,
        text: [
          t({
            en: `Lesson Guide · ${lesson.title}`,
            ar: `ملخص الدرس المبسط · ${lesson.title}`,
          }),
          summaryExcerpt,
          objectivesList
            ? `\n${t({ en: 'Key Takeaways:', ar: 'أهم ما ستتعلمه:' })}\n${objectivesList}`
            : '',
        ]
          .filter(Boolean)
          .join('\n\n'),
      };
    }

    if (action === 'hint') {
      const hints = lesson.exercise.hints;
      const hintText =
        hints.length > 0
          ? hints[hintStep % hints.length]
          : lesson.exercise.rubric[0] || lesson.exercise.expectedBehavior;
      setHintStep((prev) => prev + 1);
      return {
        action,
        text: t({
          en: `Progressive exercise hint (${Math.min(hintStep + 1, Math.max(1, hints.length))}/${Math.max(1, hints.length)}):`,
          ar: `تلميح متدرج للتمرين (${Math.min(hintStep + 1, Math.max(1, hints.length))}/${Math.max(1, hints.length)}):`,
        }),
        hint: hintText,
      };
    }

    if (action === 'diagnose_code') {
      const code = studentCode.trim();
      if (!code) {
        return {
          action,
          text: t({
            en: 'Write your Python solution in the Code Exercise tab first, then run diagnostics.',
            ar: 'اكتب كود بايثون في تبويب التمرين البرمجي أولاً ثم اضغط للفحص.',
          }),
        };
      }
      const verificationScript = PYTHON_EXERCISE_TEST_HARNESSES[lesson.exercise.id];
      const exec = await runPythonCode(code, {
        verificationScript,
        runDiscoveredTests: true,
      });

      if (!exec.syntaxValid || !exec.ok) {
        const msg = exec.error || exec.stderr || 'Python execution error';
        if (onCodeReviewScored) onCodeReviewScored(25, msg);
        return {
          action,
          text: t({
            en: 'Local Python Check found a syntax or runtime issue:',
            ar: 'اكتشف فاحص بايثون خطأ برمجياً أو نحوياً في الكود:',
          }),
          diagnostics: [msg],
          scorePercent: 25,
        };
      }

      if (exec.testResults.length > 0) {
        const passed = exec.testResults.filter((r) => r.passed).length;
        const pct = Math.round((passed / exec.testResults.length) * 100);
        const diagnostics = exec.testResults.map(
          (r) => `${r.passed ? 'PASS' : 'FAIL'}: ${r.name}${r.message ? ` — ${r.message}` : ''}`
        );
        const replyText =
          pct === 100
            ? t({
                en: `All ${passed}/${exec.testResults.length} automated Python unit tests passed!`,
                ar: `ممتاز! نجحت جميع الاختبارات البرمجية (${passed}/${exec.testResults.length}).`,
              })
            : t({
                en: `${passed}/${exec.testResults.length} automated checks passed (${pct}%). Fix the failing cases below:`,
                ar: `نجح ${passed} من ${exec.testResults.length} اختبارات (${pct}%). راجع الحالات المتبقية أدناه:`,
              });
        if (onCodeReviewScored) onCodeReviewScored(pct, `${replyText}\n${diagnostics.join('\n')}`);
        return {
          action,
          text: replyText,
          diagnostics,
          scorePercent: pct,
        };
      }

      return {
        action,
        text: exec.stdout
          ? t({
              en: `Your code ran cleanly without errors! Console output:\n${exec.stdout.trim()}`,
              ar: `تم تشغيل كودك بنجاح بدون أخطاء! المخرجات:\n${exec.stdout.trim()}`,
            })
          : t({
              en: 'Your Python syntax is valid and executed without errors.',
              ar: 'بنية كود بايثون سليمة وتم التنفيذ بدون أخطاء.',
            }),
        scorePercent: 85,
      };
    }

    if (action === 'extra_practice') {
      const pool = lesson.quiz.questions;
      if (pool.length > 0) {
        const q = pool[practiceStep % pool.length];
        setPracticeStep((prev) => prev + 1);
        return {
          action,
          text: t({
            en: 'Built-in curriculum drill question for this topic:',
            ar: 'سؤال تدريبي من بنك المنهج لهذا الموضوع:',
          }),
          practiceQuestion: {
            prompt: q.prompt,
            options: q.options,
            correctIndex: q.correctIndex,
            explanation: q.explanation,
            hint: lesson.exercise.hints[0] || '',
          },
        };
      }
    }

    return {
      action,
      text: t({
        en: 'Live Gemini AI Q&A requires GEMINI_API_KEY in Server Secrets. Meanwhile, you can use "Explain Lesson", "Give Hint", "Debug & Check My Code" (real Python 3 runner), and the Lesson Quiz right here.',
        ar: 'الدردشة المفتوحة مع المعلم الذكي السحابي تتطلب ضبط GEMINI_API_KEY في إعدادات الخادم. يمكنك حالياً استخدام التلخيص المبسط، التلميحات، وفاحص بايثون الفعلي أعلاه.',
      }),
    };
  };

  const triggerCoach = async (action: CurriculumAiCoachAction, customMessage?: string) => {
    setErrorMsg(null);
    setLoadingAction(action);

    const actionLabels: Record<CurriculumAiCoachAction, string> = {
      simplify: t({
        en: 'Explain this lesson in simpler terms',
        ar: 'بسّط شرح هذا الدرس بلغة سهلة',
      }),
      hint: t({
        en: 'Give me a hint without spoiling the answer',
        ar: 'أعطني تلميحاً دون كشف الحل الكامل',
      }),
      diagnose_code: t({
        en: 'Inspect my Python code & explain any mistakes',
        ar: 'افحص كود بايثون الخاص بي واشرح الأخطاء',
      }),
      extra_practice: t({
        en: 'Generate an extra practice question on this topic',
        ar: 'ولّد لي سؤال تدريب إضافي على هذا الموضوع',
      }),
      evaluate_project: t({
        en: 'Review my practical project progress',
        ar: 'قيّم مشروعي العملي',
      }),
      answer: customMessage || draft.trim(),
    };

    const userText = action === 'answer' ? (customMessage || draft.trim()) : actionLabels[action];
    if (!userText) {
      setLoadingAction(null);
      return;
    }

    const userItem: ChatItem = {
      id: `u-${Date.now()}`,
      role: 'user',
      action,
      text: userText,
    };
    const nextHistory = [...messages, userItem];
    setMessages(nextHistory);
    if (action === 'answer') setDraft('');

    try {
      if (!aiAvailable) {
        const localItem = await buildLocalCurriculumResponse(action);
        setMessages((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, role: 'assistant', ...localItem },
        ]);
        return;
      }

      const response: CurriculumAiCoachResponse = await requestCurriculumAiCoach({
        action,
        courseId: course.id,
        moduleId: module.id,
        lessonId: lesson.id,
        projectId: project?.id,
        message: userText,
        studentCode:
          action === 'diagnose_code' || action === 'hint' || action === 'answer'
            ? studentCode
            : undefined,
        language,
        history: nextHistory.slice(-6).map((m) => ({ role: m.role, content: m.text })),
      });

      const assistantItem: ChatItem = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        action,
        text: response.reply,
        hint: response.hint,
        diagnostics: response.diagnostics,
        scorePercent: response.scorePercent,
        practiceQuestion: response.practiceQuestion,
      };
      setMessages((prev) => [...prev, assistantItem]);

      if (action === 'diagnose_code' && typeof response.scorePercent === 'number' && onCodeReviewScored) {
        onCodeReviewScored(response.scorePercent, response.reply);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('unconfigured') || msg.toLowerCase().includes('gemini_api_key')) {
        setAiAvailable(false);
        const localItem = await buildLocalCurriculumResponse(action);
        setMessages((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, role: 'assistant', ...localItem },
        ]);
      } else {
        setErrorMsg(
          msg ||
            t({
              en: 'Unable to reach AI Tutor right now.',
              ar: 'تعذّر الاتصال بالمعلم الذكي حالياً.',
            })
        );
      }
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <aside className="sq-card rounded-2xl p-4 sm:p-5 flex flex-col gap-4 border border-[#8B5CF6]/30">
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#38BDF8] flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-[#F3F4F6]">
              {t({
                en: 'Curriculum AI Tutor',
                ar: 'المعلم الذكي الملتزم بالمنهج',
                fr: 'Tuteur IA du Programme',
                es: 'Tutor IA del Currículo',
                de: 'Lehrplan-KI-Tutor',
                tr: 'Müfredat YZ Öğretmeni',
              })}
            </h3>
            <p className="text-[11px] text-[#9CA3AF] line-clamp-1">
              {t({
                en: `Anchored to: ${lesson.title}`,
                ar: `مرتبط بالدرس: ${lesson.title}`,
              })}
            </p>
          </div>
        </div>
      </div>

      {!aiAvailable && (
        <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-100 leading-relaxed">
          {t({
            en: 'Local Study Guide + Python 3 Test Checker active (set GEMINI_API_KEY on server to enable live Gemini chat).',
            ar: 'الوضع المدمج فعّال: ملخص الدرس + فحص بايثون الحقيقي يعملان فوراً (لتفعيل الدردشة السحابية أضف GEMINI_API_KEY في الخادم).',
          })}
        </div>
      )}

      {/* Grounded Quick Coaching Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
        <button
          type="button"
          disabled={Boolean(loadingAction)}
          onClick={() => void triggerCoach('simplify')}
          className="min-h-[38px] px-3 py-2 rounded-xl border border-white/12 bg-[#0D1326] hover:border-[#38BDF8]/50 text-xs font-medium text-[#E5E7EB] flex items-center gap-2 text-start transition-colors disabled:opacity-60"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" aria-hidden="true" />
          <span>
            {t({
              en: 'Explain Lesson Simply',
              ar: 'اشرح لي الدرس بأسلوب أبسط',
              fr: 'Expliquer plus simplement',
              es: 'Explicar de forma más simple',
              de: 'Einfacher erklären',
              tr: 'Dersi Basitçe Açıkla',
            })}
          </span>
        </button>

        <button
          type="button"
          disabled={Boolean(loadingAction)}
          onClick={() => void triggerCoach('hint')}
          className="min-h-[38px] px-3 py-2 rounded-xl border border-white/12 bg-[#0D1326] hover:border-amber-400/50 text-xs font-medium text-[#E5E7EB] flex items-center gap-2 text-start transition-colors disabled:opacity-60"
        >
          <Lightbulb className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
          <span>
            {t({
              en: 'Give Hint (No Spoilers)',
              ar: 'تلميح للتمرين دون كشف الحل',
              fr: 'Donner un indice sans révéler',
              es: 'Dar pista sin revelar solución',
              de: 'Tipp ohne Lösung',
              tr: 'Çözümü Vermeden İpucu',
            })}
          </span>
        </button>

        <button
          type="button"
          disabled={Boolean(loadingAction)}
          onClick={() => void triggerCoach('diagnose_code')}
          className="min-h-[38px] px-3 py-2 rounded-xl border border-white/12 bg-[#0D1326] hover:border-[#B6F36A]/50 text-xs font-medium text-[#E5E7EB] flex items-center gap-2 text-start transition-colors disabled:opacity-60"
        >
          <Wrench className="w-3.5 h-3.5 text-[#B6F36A] shrink-0" aria-hidden="true" />
          <span>
            {t({
              en: 'Debug & Check My Code',
              ar: 'فحص كودي واكتشاف الأخطاء',
              fr: 'Analyser & déboguer mon code',
              es: 'Detectar errores en mi código',
              de: 'Code-Fehler erklären',
              tr: 'Kodumdaki Hataları Açıkla',
            })}
          </span>
        </button>

        <button
          type="button"
          disabled={Boolean(loadingAction)}
          onClick={() => void triggerCoach('extra_practice')}
          className="min-h-[38px] px-3 py-2 rounded-xl border border-white/12 bg-[#0D1326] hover:border-[#8B5CF6]/50 text-xs font-medium text-[#E5E7EB] flex items-center gap-2 text-start transition-colors disabled:opacity-60"
        >
          <HelpCircle className="w-3.5 h-3.5 text-[#C4B5FD] shrink-0" aria-hidden="true" />
          <span>
            {t({
              en: 'Practice Question',
              ar: 'سؤال تدريب إضافي',
              fr: 'Question pratique bonus',
              es: 'Pregunta extra de práctica',
              de: 'Zusätzliche Übungsfrage',
              tr: 'Ekstra Pratik Sorusu Üret',
            })}
          </span>
        </button>
      </div>

      {/* Coaching Thread */}
      <div className="space-y-3 max-h-[380px] overflow-y-auto pe-1">
        {messages.length === 0 && (
          <div className="rounded-xl border border-white/10 bg-[#080D1F] p-3.5 text-xs text-[#9CA3AF] leading-relaxed">
            {t({
              en: 'Request a simplified summary, get progressive exercise hints, run Python diagnostics on your code, or practice extra questions aligned with this lesson.',
              ar: 'اطلب شرحاً مبسطاً للدرس، أو تلميحاً للتمرين دون حرق الحل، أو افحص كودك بايثون فعلياً، أو تدرّب على سؤال إضافي.',
            })}
          </div>
        )}

        {messages.map((item) => {
          const pq = item.practiceQuestion;
          const chosen = practiceSelections[item.id];
          const isSpeaking = speakingMessageId === item.id;

          return (
            <div
              key={item.id}
              className={`rounded-xl p-3.5 text-xs leading-relaxed space-y-2 ${
                item.role === 'user'
                  ? 'border border-[#8B5CF6]/35 bg-[#8B5CF6]/15 text-[#F3F4F6]'
                  : 'border border-white/12 bg-[#080D1F] text-[#E5E7EB]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-num text-[10px] uppercase tracking-wider text-[#9CA3AF]">
                  {item.role === 'user'
                    ? t({ en: 'You', ar: 'أنت' })
                    : aiAvailable
                      ? t({ en: 'AI Tutor', ar: 'المعلم الذكي' })
                      : t({ en: 'Curriculum Guide', ar: 'مرشد المنهج' })}
                </span>
                {item.role === 'assistant' && (
                  <button
                    type="button"
                    onClick={() => void handleSpeak(item.id, item.text)}
                    aria-label={isSpeaking ? 'Stop audio' : 'Listen to explanation'}
                    className="p-1 rounded-lg text-[#38BDF8] hover:bg-white/5 transition-colors"
                  >
                    {isSpeaking ? (
                      <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>

              <p className="whitespace-pre-wrap">{item.text}</p>

              {item.hint && (
                <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 p-2.5 text-amber-100">
                  <span className="font-semibold">Hint: </span>
                  {item.hint}
                </div>
              )}

              {item.diagnostics && item.diagnostics.length > 0 && (
                <ul className="space-y-1 border-t border-white/10 pt-2 text-[#D1D5DB] list-disc ps-4">
                  {item.diagnostics.map((d, idx) => (
                    <li key={idx}>{d}</li>
                  ))}
                </ul>
              )}

              {pq && Array.isArray(pq.options) && (
                <div className="rounded-xl border border-[#38BDF8]/30 bg-[#0D1326] p-3 space-y-2 mt-2">
                  <p className="font-semibold text-[#F3F4F6]">{pq.prompt}</p>
                  <div className="space-y-1.5">
                    {pq.options.map((opt, idx) => {
                      const answered = typeof chosen === 'number';
                      const isCorrect = idx === pq.correctIndex;
                      const isSelected = chosen === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            setPracticeSelections((prev) => ({ ...prev, [item.id]: idx }))
                          }
                          className={`w-full text-start px-2.5 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 transition-colors ${
                            !answered
                              ? 'border-white/10 bg-[#080D1F] hover:border-[#38BDF8]/50 text-[#E5E7EB]'
                              : isCorrect
                                ? 'border-[#B6F36A]/60 bg-[#B6F36A]/15 text-[#B6F36A]'
                                : isSelected
                                  ? 'border-rose-400/60 bg-rose-500/15 text-rose-200'
                                  : 'border-white/10 bg-[#080D1F] text-[#9CA3AF]'
                          }`}
                        >
                          <span>{opt}</span>
                          {answered && isCorrect && (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          )}
                          {answered && isSelected && !isCorrect && (
                            <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {typeof chosen === 'number' && pq.explanation && (
                    <p className="text-[11px] text-[#B6F36A] pt-1 border-t border-white/10">
                      {pq.explanation}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {loadingAction && (
          <div className="rounded-xl border border-[#38BDF8]/25 bg-[#080D1F] p-3 flex items-center gap-2 text-xs text-[#38BDF8]">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>
              {t({
                en: 'Analyzing lesson & Python code...',
                ar: 'جاري تحليل الدرس والكود...',
              })}
            </span>
          </div>
        )}
      </div>

      {errorMsg && (
        <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
          {errorMsg}
        </p>
      )}

      {/* Ask Question Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim() && !loadingAction) {
            void triggerCoach('answer', draft.trim());
          }
        }}
        className="flex items-center gap-2 pt-2 border-t border-white/10"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t({
            en: 'Ask about this lesson...',
            ar: 'اسأل عن هذا الدرس...',
            fr: 'Question sur cette leçon...',
            es: 'Pregunta sobre esta lección...',
            de: 'Frage zu dieser Lektion...',
            tr: 'Bu ders hakkında sor...',
          })}
          className="sq-input flex-1 min-h-[40px] px-3 rounded-xl text-xs"
        />
        <button
          type="submit"
          disabled={!draft.trim() || Boolean(loadingAction)}
          aria-label="Send tutor question"
          className="sq-btn-primary w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 disabled:opacity-50"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>
    </aside>
  );
}
