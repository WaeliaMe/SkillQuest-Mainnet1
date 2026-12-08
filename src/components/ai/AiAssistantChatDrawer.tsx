import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
  Trash2,
  X,
} from '@/src/components/ui/lucideIcons';
import { useSkillQuest } from '../../context/SkillQuestContext';
import { getSubSkillById } from '../../data/taxonomy';
import { translateTriOrMulti } from '../../lib/languages';
import { aiTutorService, TutorApiError } from '../../services/aiTutorService';
import type { LearningLanguage } from '../../types/skillquest';
import { MentorRichContent } from './MentorRichContent';
import { VoiceTeacherPlayer } from './VoiceTeacherPlayer';

interface QuickChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  suggestedPrompts?: string[];
}

export function AiAssistantChatDrawer() {
  const {
    profile,
    preferredLanguage,
    currentView,
    selectedSubSkillId,
    navigate,
  } = useSkillQuest();

  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [messages, setMessages] = useState<QuickChatTurn[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const t = <T,>(map: Record<LearningLanguage, T>): T =>
    translateTriOrMulti(preferredLanguage, map);
  const isRtl = preferredLanguage === 'ar';

  const activeSubSkill = useMemo(
    () => (selectedSubSkillId ? getSubSkillById(selectedSubSkillId) : undefined),
    [selectedSubSkillId]
  );

  const contextSummary = useMemo(() => {
    const parts = [
      `Learner: ${profile.displayName || 'Pioneer'}`,
      `Page: ${currentView}`,
      activeSubSkill ? `Active Track: ${activeSubSkill.name}` : '',
      `Language: ${preferredLanguage}`,
    ].filter(Boolean);
    return parts.join(' | ');
  }, [activeSubSkill, currentView, preferredLanguage, profile.displayName]);

  const starterPrompts = useMemo(
    () =>
      t({
        en: [
          'Explain my current lesson simply',
          'Give me a real-world practice example',
          'Recommend what to study next',
        ],
        ar: [
          'اشرح لي درسي الحالي ببساطة',
          'أعطني مثالاً عملياً من الواقع',
          'اقترح لي خطوتي القادمة في التعلّم',
        ],
        fr: [
          'Explique ma leçon actuelle simplement',
          'Donne-moi un exemple pratique',
          'Suggère ma prochaine étape',
        ],
        es: [
          'Explica mi lección actual de forma simple',
          'Dame un ejemplo práctico real',
          'Recomiéndame qué estudiar ahora',
        ],
        de: [
          'Erkläre meine aktuelle Lektion einfach',
          'Gib mir ein Praxisbeispiel',
          'Was sollte ich als Nächstes lernen?',
        ],
        tr: [
          'Mevcut dersimi basitçe açıkla',
          'Gerçek hayattan pratik bir örnek ver',
          'Sırada ne çalışmalıyım?',
        ],
      }),
    [preferredLanguage]
  );

  useEffect(() => {
    if (isOpen && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [isOpen, messages, isSending]);

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isSending) return;

    setErrorMessage(null);
    const userTurn: QuickChatTurn = {
      id: `q-u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    const nextHistory = [...messages, userTurn];
    setMessages(nextHistory);
    setInputValue('');
    setIsSending(true);

    try {
      const response = await aiTutorService.sendAssistantChat({
        message: trimmed,
        language: preferredLanguage,
        contextSummary,
        history: nextHistory.slice(-10).map((m) => ({
          role: m.role,
          content: m.content,
        })),
      });

      const assistantTurn: QuickChatTurn = {
        id: `q-a-${Date.now()}`,
        role: 'assistant',
        content: response.reply,
        suggestedPrompts: response.suggestedPrompts,
      };
      setMessages((prev) => [...prev, assistantTurn]);
    } catch (err: unknown) {
      if (err instanceof TutorApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          t({
            en: 'Unable to reach AI Assistant right now. Please try again.',
            ar: 'تعذر الاتصال بالمساعد الذكي حالياً. يرجى المحاولة مجدداً.',
            fr: 'Impossible de joindre l’assistant IA pour le moment.',
            es: 'No se pudo conectar con el asistente de IA en este momento.',
            de: 'KI-Assistent ist derzeit nicht erreichbar.',
            tr: 'Yapay Zeka Asistanına şu anda ulaşılamıyor.',
          })
        );
      }
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="fixed bottom-24 md:bottom-6 end-4 md:end-6 z-40">
      {!isOpen ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label={t({
            en: 'Open AI Assistant Chat',
            ar: 'فتح محادثة المساعد الذكي',
            fr: 'Ouvrir le chat assistant IA',
            es: 'Abrir chat del asistente IA',
            de: 'KI-Assistenten-Chat öffnen',
            tr: 'YZ Asistan Sohbetini Aç',
          })}
          className="group min-h-[48px] px-4 py-2.5 rounded-full sq-btn-primary text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-[0_12px_32px_rgba(139,92,246,0.55)] border border-[#C4B5FD]/40 hover:scale-[1.03] transition-transform"
        >
          <Bot className="w-4 h-4 sm:w-5 sm:h-5 text-[#B6F36A] shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">
            {t({
              en: 'AI Assistant',
              ar: 'المساعد الذكي',
              fr: 'Assistant IA',
              es: 'Asistente IA',
              de: 'KI-Assistent',
              tr: 'YZ Asistan',
            })}
          </span>
          <MessageSquare className="w-3.5 h-3.5 sm:hidden" aria-hidden="true" />
        </button>
      ) : (
        <section
          role="dialog"
          aria-label={t({
            en: 'SkillQuest AI Assistant',
            ar: 'مساعد SkillQuest الذكي',
            fr: 'Assistant IA SkillQuest',
            es: 'Asistente IA SkillQuest',
            de: 'SkillQuest KI-Assistent',
            tr: 'SkillQuest YZ Asistanı',
          })}
          className="w-[min(92vw,410px)] h-[min(76vh,570px)] rounded-3xl border border-[#8B5CF6]/55 bg-[#0A0F24]/98 backdrop-blur-xl shadow-[0_24px_64px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden"
        >
          {/* Header */}
          <header className="px-4 py-3 border-b border-white/10 bg-[#101633]/95 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#8B5CF6]/25 border border-[#8B5CF6]/50 flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5 text-[#B6F36A]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-[#F8FAFC] truncate">
                  {t({
                    en: 'SkillQuest AI Assistant',
                    ar: 'المساعد الذكي الفوري',
                    fr: 'Assistant IA Rapide',
                    es: 'Asistente IA Rápido',
                    de: 'KI-Schnellassistent',
                    tr: 'Hızlı YZ Asistanı',
                  })}
                </h2>
                <p className="text-[11px] text-[#9CA3AF] truncate">
                  {activeSubSkill
                    ? activeSubSkill.name
                    : t({
                        en: 'Ask anything about your learning path',
                        ar: 'اسألني عن أي درس أو مهارة في أي وقت',
                        fr: 'Posez vos questions sur votre parcours',
                        es: 'Pregunta lo que necesites sobre tu ruta',
                        de: 'Frage jederzeit zu deinem Lernpfad',
                        tr: 'Öğrenme yolun hakkında istediğini sor',
                      })}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  navigate('ai-studio');
                }}
                className="min-h-[30px] px-2.5 rounded-lg border border-white/12 bg-white/5 hover:border-[#B6F36A]/55 text-[11px] font-semibold text-[#C4B5FD] transition-colors"
              >
                {t({
                  en: 'Studio',
                  ar: 'الاستوديو',
                  fr: 'Studio',
                  es: 'Estudio',
                  de: 'Studio',
                  tr: 'Stüdyo',
                })}
              </button>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setErrorMessage(null);
                  }}
                  aria-label="Clear chat"
                  className="w-8 h-8 rounded-lg border border-white/10 bg-white/5 hover:border-rose-400/50 text-[#9CA3AF] hover:text-rose-300 inline-flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close assistant"
                className="w-8 h-8 rounded-lg border border-white/10 bg-white/5 hover:border-white/30 text-[#E5E7EB] inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Messages */}
          <div ref={listRef} className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {messages.length === 0 && (
              <div className="rounded-2xl border border-[#8B5CF6]/30 bg-[#101736]/80 p-3.5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#E9D5FF]">
                  <Sparkles className="w-4 h-4 text-[#B6F36A] shrink-0" aria-hidden="true" />
                  <span>
                    {t({
                      en: 'How can I help you learn right now?',
                      ar: 'كيف أستطيع مساعدتك في التعلّم الآن؟',
                      fr: 'Comment puis-je vous aider maintenant ?',
                      es: '¿Cómo puedo ayudarte a aprender hoy?',
                      de: 'Wie kann ich dir jetzt beim Lernen helfen?',
                      tr: 'Şu an öğrenmene nasıl yardımcı olabilirim?',
                    })}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={isSending}
                      onClick={() => void sendMessage(prompt)}
                      className="text-[11px] px-2.5 py-1.5 rounded-xl border border-white/15 bg-[#080C1B] hover:border-[#B6F36A]/55 text-[#DDD6FE] text-start transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs ${
                    msg.role === 'user'
                      ? 'bg-[#8B5CF6] text-white font-medium'
                      : 'border border-white/12 bg-[#111834] text-[#E5E7EB] space-y-2.5'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                  ) : (
                    <>
                      <MentorRichContent
                        content={msg.content}
                        uiLanguage={preferredLanguage}
                        dir={isRtl ? 'rtl' : 'ltr'}
                      />
                      <VoiceTeacherPlayer
                        text={msg.content}
                        language={preferredLanguage}
                        compact
                        hideTranscriptBox
                      />
                      {msg.suggestedPrompts && msg.suggestedPrompts.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {msg.suggestedPrompts.map((sp) => (
                            <button
                              key={sp}
                              type="button"
                              disabled={isSending}
                              onClick={() => void sendMessage(sp)}
                              className="text-[10px] px-2 py-1 rounded-lg border border-white/12 bg-[#080C1B] hover:border-[#8B5CF6]/60 text-[#C4B5FD] text-start transition-colors"
                            >
                              {sp}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}

            {isSending && (
              <div className="rounded-2xl border border-[#8B5CF6]/30 bg-[#101736]/80 px-3.5 py-2.5 flex items-center gap-2 text-xs text-[#CBD5E1]">
                <Loader2 className="w-3.5 h-3.5 text-[#B6F36A] animate-spin" aria-hidden="true" />
                <span>
                  {t({
                    en: 'Thinking…',
                    ar: 'جارٍ إعداد الإجابة…',
                    fr: 'Réflexion…',
                    es: 'Pensando…',
                    de: 'Denkt nach…',
                    tr: 'Düşünüyor…',
                  })}
                </span>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-400/45 bg-amber-500/10 p-3 flex items-start gap-2.5 text-xs text-amber-100"
              >
                <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="leading-relaxed">{errorMessage}</p>
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(inputValue);
            }}
            className="p-3 border-t border-white/10 bg-[#0B1022]/95 flex items-center gap-2"
          >
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={t({
                en: 'Ask a question…',
                ar: 'اكتب سؤالك للمساعد الذكي…',
                fr: 'Posez votre question…',
                es: 'Escribe tu pregunta…',
                de: 'Stelle eine Frage…',
                tr: 'Bir soru yaz…',
              })}
              className="flex-1 min-h-[40px] px-3.5 rounded-xl border border-white/15 bg-[#070B18] text-xs text-[#F3F4F6] placeholder:text-[#6B7280] focus:outline-none focus:border-[#8B5CF6]"
            />
            <button
              type="submit"
              disabled={isSending || !inputValue.trim()}
              aria-label="Send message"
              className="min-h-[40px] px-3.5 rounded-xl sq-btn-lime text-xs font-extrabold inline-flex items-center justify-center disabled:opacity-50"
            >
              <Send className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
