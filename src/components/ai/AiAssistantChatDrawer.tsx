import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Crown,
  Loader2,
  Lock,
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
import { stopAllVoiceAudio } from '../../services/voiceAudioEngine';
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
    levelInfo,
    learningMemory,
    preferredLanguage,
    currentView,
    selectedSubSkillId,
    effectiveSubscriptionTier,
    canAccessFullAi,
    freeAiTurnsRemaining,
    consumeFreeAiTurn,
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
  const isAiLocked = !canAccessFullAi && freeAiTurnsRemaining <= 0;

  useEffect(() => {
    if (!isOpen) {
      stopAllVoiceAudio(false);
    }
    return () => {
      stopAllVoiceAudio(false);
    };
  }, [isOpen]);

  const activeSubSkill = useMemo(
    () => (selectedSubSkillId ? getSubSkillById(selectedSubSkillId) : undefined),
    [selectedSubSkillId]
  );

  const contextSummary = useMemo(() => {
    const enrolledList = profile.enrolledPathIds.slice(0, 5).join(', ') || 'none';
    const goalsList = learningMemory.learningGoals.slice(0, 3).join('; ');
    const understood = learningMemory.understoodTopics.slice(0, 4).join(', ');
    const gaps = learningMemory.needsReviewTopics.slice(0, 4).join(', ');
    const parts = [
      `Learner: ${profile.displayName || 'Pioneer'} (Lv.${levelInfo.level}, ${profile.xp} XP, ${profile.streakDays}d streak)`,
      `Subscription Tier: ${effectiveSubscriptionTier}`,
      `Page: ${currentView}`,
      activeSubSkill ? `Active Track: ${activeSubSkill.name} (${activeSubSkill.learningPathTitle})` : '',
      `Structured Courses Available: Python Foundations – Beginner to Practical (6 Weeks: Functions/Variables, Conditionals, Loops, Exceptions, Libraries, OOP & Final Project)`,
      `Enrolled Paths: ${enrolledList}`,
      `Completed Lessons: ${(profile.completedLessonIds ?? []).length}`,
      goalsList ? `Study Goals: ${goalsList}` : '',
      understood ? `Understood Topics: ${understood}` : '',
      gaps ? `Review Focus: ${gaps}` : '',
      `Language: ${preferredLanguage}`,
    ].filter(Boolean);
    return parts.join(' | ');
  }, [
    activeSubSkill,
    currentView,
    effectiveSubscriptionTier,
    learningMemory.learningGoals,
    learningMemory.understoodTopics,
    learningMemory.needsReviewTopics,
    levelInfo.level,
    preferredLanguage,
    profile.completedLessonIds,
    profile.displayName,
    profile.enrolledPathIds,
    profile.streakDays,
    profile.xp,
  ]);

  const starterPrompts = useMemo(
    () =>
      t({
        en: [
          'Organize a study schedule for my lessons',
          'Explain my current lesson simply',
          'Give me a real-world practice example',
        ],
        ar: [
          'نظّم لي جدول دراسة لدروسي الحالية',
          'اشرح لي درسي الحالي ببساطة',
          'أعطني مثالاً عملياً وخطوة قادمة',
        ],
        fr: [
          'Organise un planning pour mes leçons',
          'Explique ma leçon actuelle simplement',
          'Donne-moi un exemple pratique',
        ],
        es: [
          'Organiza un plan de estudio para mis lecciones',
          'Explica mi lección actual de forma simple',
          'Dame un ejemplo práctico real',
        ],
        de: [
          'Erstelle einen Lernplan für meine Lektionen',
          'Erkläre meine aktuelle Lektion einfach',
          'Gib mir ein Praxisbeispiel',
        ],
        tr: [
          'Derslerim için çalışma programı düzenle',
          'Mevcut dersimi basitçe açıkla',
          'Gerçek hayattan pratik bir örnek ver',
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

    if (isAiLocked) {
      setErrorMessage(
        t({
          en: 'You have used your 3 free AI preview messages. Subscribe starting at 0.0569 π in Wallet to unlock unlimited AI Assistant & Study Organizer.',
          ar: 'استنفدت رسائل المعاينة المجانية الثلاث. اشترك من 0.0569 π في المحفظة لفتح المساعد الذكي ومنظّم الدروس بلا حدود.',
          fr: 'Vous avez utilisé vos 3 messages IA gratuits. Abonnez-vous dès 0.0569 π pour l’Assistant IA illimité.',
          es: 'Usaste tus 3 mensajes IA de prueba. Suscríbete desde 0.0569 π en Billetera para acceso ilimitado.',
          de: 'Du hast deine 3 kostenlosen KI-Nachrichten genutzt. Abonniere ab 0.0569 π im Wallet für unbegrenzten Zugriff.',
          tr: '3 ücretsiz YZ deneme mesajını kullandın. Sınırsız erişim için Cüzdan’dan 0.0569 π ile abone ol.',
        })
      );
      return;
    }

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

      if (!canAccessFullAi) {
        consumeFreeAiTurn();
      }

      const assistantTurn: QuickChatTurn = {
        id: `q-a-${Date.now()}`,
        role: 'assistant',
        content: response.reply,
        suggestedPrompts: response.suggestedPrompts,
      };
      setMessages((prev) => [...prev, assistantTurn]);
    } catch (err: unknown) {
      if (err instanceof TutorApiError) {
        if (err.code === 'AI_UNAVAILABLE') {
          setErrorMessage(
            t({
              en: 'Live AI backend requires GEMINI_API_KEY in Settings > Secrets. Add your key and retry.',
              ar: 'لتفعيل المساعد الذكي الحي، أضف مفتاح GEMINI_API_KEY في الإعدادات (Settings > Secrets) ثم أعد المحاولة.',
              fr: 'Le serveur IA nécessite GEMINI_API_KEY dans Paramètres > Secrets.',
              es: 'El asistente IA requiere configurar GEMINI_API_KEY en Configuración > Secretos.',
              de: 'Für das KI-Backend muss GEMINI_API_KEY unter Settings > Secrets hinterlegt sein.',
              tr: 'Canlı YZ sunucusu için Ayarlar > Gizli Anahtarlar içinde GEMINI_API_KEY tanımlanmalıdır.',
            })
          );
        } else {
          setErrorMessage(err.message);
        }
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
              {canAccessFullAi ? (
                <span className="px-2 py-0.5 rounded-lg border border-[#B6F36A]/40 bg-[#B6F36A]/10 text-[10px] font-bold text-[#B6F36A] uppercase">
                  {effectiveSubscriptionTier}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    navigate('wallet');
                  }}
                  className="min-h-[28px] px-2 rounded-lg border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 text-[10px] font-bold text-amber-200 inline-flex items-center gap-1"
                >
                  <Crown className="w-3 h-3" aria-hidden="true" />
                  <span>
                    {freeAiTurnsRemaining > 0
                      ? `${freeAiTurnsRemaining} ${t({ en: 'free', ar: 'متبقي', fr: 'essais', es: 'libres', de: 'frei', tr: 'hak' })}`
                      : t({ en: 'Upgrade', ar: 'ترقية', fr: 'Pass', es: 'Subir', de: 'Upgrade', tr: 'Yükselt' })}
                  </span>
                </button>
              )}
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

            {isAiLocked && (
              <div className="rounded-2xl border border-amber-400/50 bg-[#1B1536] p-3.5 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-[#FDE68A]">
                      {t({
                        en: 'Unlock Unlimited AI Assistant & Study Organizer',
                        ar: 'افتح المساعد الذكي ومنظّم الدروس بلا حدود',
                        fr: 'Débloquez l’Assistant IA illimité',
                        es: 'Desbloquea el Asistente IA ilimitado',
                        de: 'Unbegrenzten KI-Assistenten freischalten',
                        tr: 'Sınırsız YZ Asistanı ve Ders Planlayıcıyı Aç',
                      })}
                    </p>
                    <p className="text-[11px] text-[#CBD5E1] leading-relaxed">
                      {t({
                        en: 'Subscribe starting at 0.0569 π in Wallet to organize lessons, unlock all courses, and get unlimited AI mentoring.',
                        ar: 'اشترك بدءاً من 0.0569 π في المحفظة لتنظيم دروسك وفتح الكورسات والحصول على شروحات ذكية غير محدودة.',
                        fr: 'Abonnez-vous dès 0.0569 π pour organiser vos leçons et accéder à l’IA sans limite.',
                        es: 'Suscríbete desde 0.0569 π para organizar tus lecciones y usar la IA sin límites.',
                        de: 'Abonniere ab 0.0569 π für Lernplanung und unbegrenztes KI-Coaching.',
                        tr: 'Derslerini planlamak ve sınırsız YZ desteği almak için 0.0569 π ile abone ol.',
                      })}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    navigate('wallet');
                  }}
                  className="w-full min-h-[36px] rounded-xl bg-gradient-to-r from-[#FBBF24] to-[#F59E0B] text-[#070B18] text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                >
                  <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {t({
                      en: 'View Pi Plans (from 0.0569 π)',
                      ar: 'عرض باقات Pi (بدءاً من 0.0569 π)',
                      fr: 'Voir les forfaits Pi (dès 0.0569 π)',
                      es: 'Ver planes Pi (desde 0.0569 π)',
                      de: 'Pi-Pläne ansehen (ab 0.0569 π)',
                      tr: 'Pi Paketlerini Gör (0.0569 π’den başlar)',
                    })}
                  </span>
                </button>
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
              disabled={isAiLocked}
              placeholder={
                isAiLocked
                  ? t({
                      en: 'Subscribe in Wallet to continue AI chat…',
                      ar: 'اشترك من المحفظة لمتابعة المحادثة الذكية…',
                      fr: 'Abonnez-vous pour continuer…',
                      es: 'Suscríbete en Billetera para continuar…',
                      de: 'Abonniere im Wallet für weiteren KI-Chat…',
                      tr: 'Devam etmek için Cüzdan’dan abone ol…',
                    })
                  : t({
                      en: 'Ask a question or organize lessons…',
                      ar: 'اكتب سؤالك أو اطلب تنظيم الدروس…',
                      fr: 'Posez une question ou organisez vos leçons…',
                      es: 'Escribe tu pregunta u organiza lecciones…',
                      de: 'Stelle eine Frage oder plane Lektionen…',
                      tr: 'Soru sor veya derslerini planla…',
                    })
              }
              className="flex-1 min-h-[40px] px-3.5 rounded-xl border border-white/15 bg-[#070B18] text-xs text-[#F3F4F6] placeholder:text-[#6B7280] focus:outline-none focus:border-[#8B5CF6] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isSending || isAiLocked || !inputValue.trim()}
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
