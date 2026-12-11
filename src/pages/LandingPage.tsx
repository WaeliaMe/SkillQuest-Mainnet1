import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Check,
  CheckCircle2,
  Loader2,
  Play,
  Rocket,
  X,
} from '@/src/components/ui/lucideIcons';
import {
  FeaturePillarsBlueprintSection,
  HowSkillQuestWorksBlueprintSection,
} from '../components/gamification/LandingFeatureAndStages';
import { QuestCard } from '../components/gamification/QuestCard';
import { SkillUniverseSection } from '../components/gamification/SkillUniverseSection';
import {
  AssetIcon,
  AssetIconName,
  MountainBackdrop,
  PlatformStage,
} from '../components/ui/AssetKitPrimitives';
import { GoogleBadgeIcon, PiBadgeIcon } from '../components/ui/AuthModal';
import { SkillQuestLogo } from '../components/ui/SkillQuestLogo';
import { useAuth } from '../context/AuthContext';
import { useSkillQuest } from '../context/SkillQuestContext';
import { QUESTS } from '../data/catalog';
import { getUiCopy } from '../lib/i18n';
import { translateTriOrMulti } from '../lib/languages';
import { usePiUser } from '../pi/PiAuth';

const FEATURED_QUESTS = [
  QUESTS.find((q) => q.id === 'quest-prompt-sop') ?? QUESTS[0],
  QUESTS.find((q) => q.id === 'quest-landing-teardown') ?? QUESTS[1],
  QUESTS.find((q) => q.id === 'quest-validation-canvas') ?? QUESTS[2],
].filter(Boolean);

interface LandingPageProps {
  onOpenLogin?: () => void;
  onGetStarted?: () => void;
}

export function LandingPage({ onOpenLogin, onGetStarted }: LandingPageProps) {
  const { navigate, profile, preferredLanguage, hasCompletedOnboarding, markOnboardingCompleted } =
    useSkillQuest();
  const {
    isAuthenticated,
    profileRecord,
    user: authUser,
    googleUser,
    signInWithGoogle,
    signOut: authSignOut,
  } = useAuth();
  const { user: piUser, busy: piBusy, signIn: piSignIn, signOut: piSignOut } = usePiUser();
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  const ui = useMemo(() => getUiCopy(preferredLanguage), [preferredLanguage]);
  const t = <T,>(map: { en: T; ar?: T; fr?: T; es?: T; de?: T; tr?: T }): T =>
    translateTriOrMulti(preferredLanguage, map);

  const localizedStages: {
    step: string;
    title: string;
    description: string;
    asset: AssetIconName;
  }[] = useMemo(
    () => [
      {
        step: t({
          en: '01. Learn',
          ar: '٠١. تعلّم',
          fr: '01. Apprendre',
          es: '01. Aprende',
          de: '01. Lernen',
          tr: '01. Öğren',
        }),
        title: t({
          en: 'Calibrated Skill Paths',
          ar: 'مسارات مهارية مُعايرة',
          fr: 'Parcours calibrés',
          es: 'Rutas calibradas',
          de: 'Kalibrierte Lernpfade',
          tr: 'Kalibre Beceri Yolları',
        }),
        description: t({
          en: 'Follow focused learning tracks structured around practical workplace capabilities and clear career outcomes.',
          ar: 'اتبع مسارات تعليمية مركزة مبنية حول قدرات عملية حقيقية ومخرجات مهنية واضحة.',
          fr: 'Suivez des parcours ciblés axés sur des compétences pratiques et des résultats concrets.',
          es: 'Sigue rutas enfocadas en habilidades laborales prácticas y resultados profesionales claros.',
          de: 'Folge fokussierten Lernpfaden mit praxisnahen Fähigkeiten und klaren Karrierezielen.',
          tr: 'Pratik iş becerileri ve net kariyer hedeflerine odaklanan eğitim yollarını takip edin.',
        }),
        asset: 'learn-books',
      },
      {
        step: t({
          en: '02. Quest',
          ar: '٠٢. أنجز',
          fr: '02. Quête',
          es: '02. Misión',
          de: '02. Quest',
          tr: '02. Görev',
        }),
        title: t({
          en: 'Real-World Challenges',
          ar: 'تحديات تطبيقية واقعية',
          fr: 'Défis du monde réel',
          es: 'Retos del mundo real',
          de: 'Praxisnahe Challenges',
          tr: 'Gerçek Dünya Görevleri',
        }),
        description: t({
          en: 'Apply every concept immediately through scoped quests with concrete requirements and measurable XP milestones.',
          ar: 'طبّق كل مفهوم مباشرة عبر مهام محددة بمتطلبات واضحة ونقاط خبرة قابلة للقياس.',
          fr: 'Appliquez chaque notion immédiatement grâce à des quêtes concrètes et mesurables.',
          es: 'Aplica cada concepto al instante mediante misiones con requisitos concretos y logros de XP.',
          de: 'Wende jedes Konzept direkt in klaren Quests mit konkreten Anforderungen an.',
          tr: 'Her kavramı net gereksinimler ve ölçülebilir XP hedefleriyle hemen uygulayın.',
        }),
        asset: 'quest-checklist',
      },
      {
        step: t({
          en: '03. Prove',
          ar: '٠٣. أثبت',
          fr: '03. Prouver',
          es: '03. Demuestra',
          de: '03. Beweisen',
          tr: '03. Kanıtla',
        }),
        title: t({
          en: 'Verified Project Portfolio',
          ar: 'معرض مشاريع موثّق',
          fr: 'Portfolio vérifié',
          es: 'Portafolio verificado',
          de: 'Verifiziertes Portfolio',
          tr: 'Doğrulanmış Portfolyo',
        }),
        description: t({
          en: 'Every completed quest produces a tangible deliverable—SOPs, audits, or language milestones—saved to your portfolio.',
          ar: 'كل مهمة مكتملة تُنتج مخرجاً ملموساً — خططاً أو تحليلات أو مشاريع — يُحفظ في معرض أعمالك.',
          fr: 'Chaque quête terminée génère un livrable concret enregistré dans votre portfolio.',
          es: 'Cada misión completada genera un entregable real guardado en tu portafolio.',
          de: 'Jede Quest liefert ein greifbares Ergebnis direkt für dein Portfolio.',
          tr: 'Tamamlanan her görev portfolyona eklenen somut bir çıktı üretir.',
        }),
        asset: 'code-laptop',
      },
      {
        step: t({
          en: '04. Grow',
          ar: '٠٤. ارتقِ',
          fr: '04. Progresser',
          es: '04. Crece',
          de: '04. Wachsen',
          tr: '04. Geliş',
        }),
        title: t({
          en: 'Compounding Career Equity',
          ar: 'نمو مهني وتعدين مستمر',
          fr: 'Progression continue',
          es: 'Crecimiento continuo',
          de: 'Stetiges Karrierewachstum',
          tr: 'Sürekli Kariyer Değeri',
        }),
        description: t({
          en: 'Track skill proficiency across domains, earn SQT tokens and milestone badges, and showcase credible proof.',
          ar: 'تتبّع تطور مهاراتك عبر المجالات، واجمع رموز SQT والشارات، واعرض إنجازاتك بثقة.',
          fr: 'Suivez votre progression, gagnez des jetons SQT et badges, et partagez vos résultats.',
          es: 'Mide tu dominio, gana tokens SQT e insignias y comparte tu progreso real.',
          de: 'Verfolge deine Fortschritte, sammle SQT-Token und Abzeichen für deinen Werdegang.',
          tr: 'Beceri seviyeni takip et, SQT token ve rozetler kazanarak kanıtını paylaş.',
        }),
        asset: 'trophy-laurel',
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [preferredLanguage]
  );

  const isReturningPiUsername = (username?: string): boolean => {
    if (typeof window === 'undefined' || !username) return false;
    try {
      const raw = window.localStorage.getItem('skillquest.v2.pi_onboarded_users');
      const list = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(list) && list.includes(username.toLowerCase());
    } catch {
      return false;
    }
  };

  const rememberPiUsername = (username?: string): void => {
    if (typeof window === 'undefined' || !username) return;
    try {
      const key = 'skillquest.v2.pi_onboarded_users';
      const raw = window.localStorage.getItem(key);
      const list = raw ? (JSON.parse(raw) as unknown) : [];
      const arr = Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
      const clean = username.toLowerCase();
      if (!arr.includes(clean)) {
        window.localStorage.setItem(key, JSON.stringify([...arr, clean].slice(-20)));
      }
    } catch {
      // Ignore storage errors
    }
  };

  const handleContinueWithPi = async () => {
    if (piUser) {
      if (!hasCompletedOnboarding && !isReturningPiUsername(piUser.username) && onGetStarted) {
        rememberPiUsername(piUser.username);
        onGetStarted();
      } else {
        markOnboardingCompleted();
        navigate('dashboard');
      }
      return;
    }
    const verified = await piSignIn();
    if (verified) {
      const returning = hasCompletedOnboarding || isReturningPiUsername(verified.username);
      rememberPiUsername(verified.username);
      if (!returning && onGetStarted) {
        onGetStarted();
      } else {
        markOnboardingCompleted();
        navigate('dashboard');
      }
    }
  };

  const handleContinueWithGoogle = async () => {
    if (googleUser) {
      if (!hasCompletedOnboarding && onGetStarted) {
        onGetStarted();
      } else {
        markOnboardingCompleted();
        navigate('dashboard');
      }
      return;
    }
    setGoogleBusy(true);
    try {
      const res = await signInWithGoogle();
      if (!res.error) {
        if (res.isNewUser && !hasCompletedOnboarding && onGetStarted) {
          onGetStarted();
        } else {
          markOnboardingCompleted();
          navigate('dashboard');
        }
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div className="text-[#F3F4F6] overflow-x-clip">
      {/* Responsive Immersive Hero Section + Blueprint Feature Pillars */}
      <section className="relative w-full overflow-hidden bg-[#0B0F1E]">
        <div className="relative w-full overflow-hidden">
          <div className="sq-hero-artwork-frame" aria-hidden="true">
            <div className="sq-hero-artwork-bg" />
          </div>

          <div
            className="md:hidden pointer-events-none absolute inset-0"
            aria-hidden="true"
            style={{
              background:
                'linear-gradient(180deg, rgba(11, 15, 30, 0.56) 0%, rgba(15, 19, 38, 0.34) 44%, rgba(11, 15, 30, 0.68) 84%, #0B0F1E 100%), linear-gradient(90deg, rgba(11, 15, 30, 0.62) 0%, rgba(11, 15, 30, 0.28) 65%, transparent 100%)',
            }}
          />

          <div
            className="hidden md:block pointer-events-none absolute inset-0"
            aria-hidden="true"
            style={{
              background:
                'linear-gradient(90deg, rgba(11, 15, 30, 0.88) 0%, rgba(11, 15, 30, 0.72) 28%, rgba(11, 15, 30, 0.34) 52%, rgba(11, 15, 30, 0.06) 74%, transparent 100%), linear-gradient(180deg, rgba(11, 15, 30, 0.45) 0%, transparent 18%, transparent 82%, #0B0F1E 100%)',
            }}
          />

          <div className="relative z-10 max-w-7xl mx-auto px-4 md:px-6 pt-24 sm:pt-28 md:pt-28 lg:pt-32 pb-14 sm:pb-16 md:pb-20 lg:pb-24 min-h-[600px] sm:min-h-[640px] lg:min-h-[720px] flex flex-col justify-center">
            <div className="max-w-xl md:max-w-[460px] lg:max-w-[510px] xl:max-w-[540px]">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#8B5CF6]/45 bg-[#16133A]/85 backdrop-blur-md text-xs font-semibold text-[#DDD6FE] mb-4 shadow-[0_0_20px_-6px_rgba(139,92,246,0.55)]">
                <AssetIcon name="sq-emblem-3d" size="xs" glow="purple" />
                <span>
                  {t({
                    en: 'AI-Powered Career Quests',
                    ar: 'مهام مهنية وتعليم ذكي متكامل',
                    fr: 'Quêtes de carrière par IA',
                    es: 'Misiones profesionales con IA',
                    de: 'KI-gestützte Karriere-Quests',
                    tr: 'Yapay Zeka Destekli Kariyer Görevleri',
                  })}
                </span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight leading-[1.08] text-balance mb-5 drop-shadow-[0_6px_28px_rgba(6,9,20,0.95)]">
                <span className="block text-[#F3F4F6]">
                  {t({
                    en: 'Learn Skills.',
                    ar: 'تعلّم المهارات.',
                    fr: 'Apprenez des compétences.',
                    es: 'Aprende habilidades.',
                    de: 'Lerne Skills.',
                    tr: 'Beceriler Öğren.',
                  })}
                </span>
                <span className="block text-[#F3F4F6]">
                  {t({
                    en: 'Complete Quests.',
                    ar: 'أنجز المهام.',
                    fr: 'Accomplissez des quêtes.',
                    es: 'Completa misiones.',
                    de: 'Meistere Quests.',
                    tr: 'Görevleri Tamamla.',
                  })}
                </span>
                <span className="block text-[#B6F36A]">
                  {t({
                    en: 'Prove Your Value.',
                    ar: 'وأثبت قيمتك.',
                    fr: 'Prouvez votre valeur.',
                    es: 'Demuestra tu valor.',
                    de: 'Beweise deinen Wert.',
                    tr: 'Değerini Kanıtla.',
                  })}
                </span>
              </h1>
              <p className="text-base md:text-lg text-[#E5E7EB] leading-relaxed max-w-lg mb-8 drop-shadow-[0_2px_14px_rgba(6,9,20,0.95)]">
                {t({
                  en: 'An AI-powered career learning platform that helps you master languages, programming, and business, build real projects, and earn rewards.',
                  ar: 'منصة تعليمية مدعومة بالذكاء الاصطناعي تساعدك على إتقان اللغات والبرمجة وإدارة الأعمال، وبناء مشاريع حقيقية، وكسب المكافآت.',
                  fr: 'Une plateforme d’apprentissage IA pour maîtriser langues, code et gestion, bâtir des projets concrets et gagner des récompenses.',
                  es: 'Plataforma educativa con IA para dominar idiomas, programación y negocios, crear proyectos reales y ganar recompensas.',
                  de: 'KI-Lernplattform für Sprachen, Programmierung und Business mit echten Projekten und Belohnungen.',
                  tr: 'Dil, yazılım ve iş yönetiminde uzmanlaşmanı, gerçek projeler üretmeni ve ödüller kazanmanı sağlayan yapay zeka öğrenme platformu.',
                })}
              </p>

              <div className="w-full max-w-sm space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    if ((isAuthenticated || piUser) && hasCompletedOnboarding) {
                      navigate('dashboard');
                      return;
                    }
                    if (onGetStarted) {
                      onGetStarted();
                    } else {
                      navigate(isAuthenticated || piUser ? 'dashboard' : 'assessment');
                    }
                  }}
                  className="sq-btn-primary w-full min-h-[50px] px-5 py-3 rounded-full font-semibold text-sm md:text-base flex items-center justify-between gap-3 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B6F36A]"
                >
                  <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                    <Rocket className="w-4 h-4 text-white" strokeWidth={2} aria-hidden="true" />
                  </span>
                  <span>
                    {isAuthenticated || piUser
                      ? hasCompletedOnboarding
                        ? t({
                            en: `Continue Learning · ${googleUser?.displayName?.split(' ')[0] || profileRecord?.display_name?.split(' ')[0] || (piUser ? `@${piUser.username}` : 'Dashboard')}`,
                            ar: 'متابعة التعلم · لوحة التحكم',
                            fr: 'Continuer · Tableau de bord',
                            es: 'Continuar · Panel',
                            de: 'Weiterlernen · Dashboard',
                            tr: 'Öğrenmeye Devam · Panel',
                          })
                        : t({
                            en: `Choose Curriculum · ${googleUser?.displayName?.split(' ')[0] || profileRecord?.display_name?.split(' ')[0] || 'Continue'}`,
                            ar: 'اختر المنهج وابدأ التعلم',
                            fr: 'Choisir un programme',
                            es: 'Elegir currículo',
                            de: 'Lehrplan wählen',
                            tr: 'Müfredat Seç ve Başla',
                          })
                      : ui.nav.getStarted}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0 rtl:rotate-180" strokeWidth={2} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => void handleContinueWithPi()}
                  disabled={piBusy}
                  className="sq-glass-btn w-full min-h-[48px] px-5 py-2.5 rounded-full text-[#F3F4F6] font-medium text-sm md:text-base flex items-center justify-between gap-3 whitespace-nowrap disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
                >
                  <PiBadgeIcon className="w-7 h-7 shrink-0" />
                  <span>
                    {piBusy
                      ? t({
                          en: 'Connecting to Pi…',
                          ar: 'جارٍ الاتصال بشبكة Pi…',
                          fr: 'Connexion à Pi…',
                          es: 'Conectando con Pi…',
                          de: 'Verbinde mit Pi…',
                          tr: 'Pi ağına bağlanılıyor…',
                        })
                      : piUser
                        ? t({
                            en: `Continue as @${piUser.username}`,
                            ar: `متابعة باسم @${piUser.username}`,
                            fr: `Continuer (@${piUser.username})`,
                            es: `Continuar como @${piUser.username}`,
                            de: `Weiter als @${piUser.username}`,
                            tr: `@${piUser.username} olarak devam et`,
                          })
                        : ui.auth.piSignIn}
                  </span>
                  {piBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#C4B5FD] shrink-0" aria-hidden="true" />
                  ) : (
                    <ArrowRight className="w-4 h-4 text-[#D1D5DB] shrink-0 rtl:rotate-180" strokeWidth={2} aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleContinueWithGoogle()}
                  disabled={googleBusy}
                  className="w-full min-h-[46px] px-5 py-2.5 rounded-full border border-white/18 bg-white/[0.07] hover:bg-white/[0.12] text-[#F3F4F6] font-medium text-sm flex items-center justify-between gap-3 whitespace-nowrap disabled:opacity-60 transition-colors"
                >
                  <GoogleBadgeIcon className="w-5 h-5 shrink-0" />
                  <span>
                    {googleBusy
                      ? t({
                          en: 'Signing in with Google…',
                          ar: 'جارٍ تسجيل الدخول بجوجل…',
                          fr: 'Connexion Google…',
                          es: 'Iniciando con Google…',
                          de: 'Google-Anmeldung…',
                          tr: 'Google ile giriş yapılıyor…',
                        })
                      : googleUser
                        ? `${ui.common.googleAuth}: ${googleUser.displayName?.split(' ')[0] || googleUser.email}`
                        : ui.auth.googleSignIn}
                  </span>
                  {googleBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#C4B5FD] shrink-0" aria-hidden="true" />
                  ) : (
                    <ArrowRight className="w-4 h-4 text-[#D1D5DB] shrink-0 rtl:rotate-180" strokeWidth={2} aria-hidden="true" />
                  )}
                </button>

                <div className="flex items-center gap-3 pt-0.5" aria-hidden="true">
                  <div className="h-px flex-1 bg-white/15" />
                  <span className="text-[11px] font-semibold uppercase tracking-widest text-[#9CA3AF]">
                    {t({
                      en: 'OR',
                      ar: 'أو',
                      fr: 'OU',
                      es: 'O',
                      de: 'ODER',
                      tr: 'VEYA',
                    })}
                  </span>
                  <div className="h-px flex-1 bg-white/15" />
                </div>

                <div className="text-center text-sm text-[#D1D5DB] pt-0.5">
                  {isAuthenticated || piUser ? (
                    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[#9CA3AF]">
                      <span>
                        {ui.onboarding.signedInAs}{' '}
                        {piUser
                          ? `@${piUser.username}`
                          : googleUser?.email || authUser?.email || profile.displayName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => navigate('dashboard')}
                        className="font-semibold text-[#B6F36A] hover:underline"
                      >
                        {ui.nav.dashboard}
                      </button>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (piUser) void piSignOut();
                          if (isAuthenticated) void authSignOut();
                        }}
                        className="font-semibold text-[#A78BFA] hover:text-[#C4B5FD] underline-offset-4 hover:underline transition-colors"
                      >
                        {ui.auth.signOut}
                      </button>
                    </div>
                  ) : (
                    <p>
                      {t({
                        en: 'Already have an account?',
                        ar: 'لديك حساب بالفعل؟',
                        fr: 'Vous avez déjà un compte ?',
                        es: '¿Ya tienes una cuenta?',
                        de: 'Bereits ein Konto?',
                        tr: 'Zaten bir hesabın var mı?',
                      })}{' '}
                      <button
                        type="button"
                        onClick={() => onOpenLogin?.()}
                        className="font-semibold text-[#A78BFA] hover:text-[#C4B5FD] underline-offset-4 hover:underline transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] rounded"
                      >
                        {ui.auth.signIn}
                      </button>
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <FeaturePillarsBlueprintSection />
      </section>

      <HowSkillQuestWorksBlueprintSection />

      <SkillUniverseSection />

      {/* Featured Quests Showcase */}
      <section
        aria-labelledby="featured-quests-heading"
        className="relative overflow-hidden border-t border-[#8B5CF6]/20 bg-[#0A0E1F] py-14 md:py-20"
      >
        <MountainBackdrop className="h-[190px] sm:h-[240px]" opacity={0.35} />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-1/4 w-96 h-96 rounded-full bg-[#8B5CF6]/15 blur-3xl"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 md:px-6 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#8B5CF6]/45 bg-[#19153E]/85 text-[11px] font-semibold text-[#EDE9FE] mb-3">
                <AssetIcon name="target" size="xs" glow="purple" />
                <span>
                  {t({
                    en: 'Featured Quests',
                    ar: 'مهام مختارة',
                    fr: 'Quêtes vedettes',
                    es: 'Misiones destacadas',
                    de: 'Ausgewählte Quests',
                    tr: 'Öne Çıkan Görevler',
                  })}
                </span>
              </span>
              <h2
                id="featured-quests-heading"
                className="font-display text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-[#F3F4F6] text-balance"
              >
                {t({
                  en: 'Try Real-World',
                  ar: 'جرّب التحديات',
                  fr: 'Relevez des défis',
                  es: 'Prueba retos',
                  de: 'Teste echte',
                  tr: 'Gerçek Dünya',
                })}{' '}
                <span className="text-[#B6F36A]">
                  {t({
                    en: 'Challenges',
                    ar: 'العملية الواقعية',
                    fr: 'concrets',
                    es: 'reales',
                    de: 'Challenges',
                    tr: 'Görevlerini Dene',
                  })}
                </span>
              </h2>
              <p className="text-sm sm:text-base text-[#9CA3AF] mt-1.5 max-w-2xl">
                {t({
                  en: 'Practical quests that build in-demand workplace capabilities and verifiable portfolio deliverables.',
                  ar: 'مهام عملية تبني مهارات مطلوبة في سوق العمل وتُنتج أعمالاً موثّقة في معرضك.',
                  fr: 'Des quêtes pratiques qui développent des compétences clés et des livrables vérifiables.',
                  es: 'Misiones prácticas que construyen habilidades demandadas y entregables verificables.',
                  de: 'Praxisnahe Quests für gefragte Kompetenzen und verifizierbare Ergebnisse.',
                  tr: 'Talep gören iş becerileri ve doğrulanabilir portfolyo çıktıları kazandıran pratik görevler.',
                })}
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate('quests')}
              className="sq-glass-btn min-h-[44px] px-5 py-2.5 rounded-full text-sm font-semibold text-[#F3F4F6] inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap shrink-0"
            >
              <span>
                {t({
                  en: 'View All Quests',
                  ar: 'عرض كل المهام',
                  fr: 'Voir toutes les quêtes',
                  es: 'Ver todas las misiones',
                  de: 'Alle Quests ansehen',
                  tr: 'Tüm Görevleri Gör',
                })}
              </span>
              <ArrowRight className="w-4 h-4 text-[#B6F36A] rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {FEATURED_QUESTS.map((quest) => (
              <QuestCard
                key={quest.id}
                quest={quest}
                completed={profile.completedQuestIds.includes(quest.id)}
                checkedCount={(profile.questChecklist[quest.id] ?? []).length}
                onOpen={(questId) => navigate('quest-detail', { questId })}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Prototype & SkillQuest Identity Showcase */}
      <section className="border-t border-[#8B5CF6]/20 bg-[#0B0F1E]/85 py-12 md:py-16">
        <div className="max-w-7xl mx-auto px-4 md:px-6">
          <div className="sq-kit-card rounded-3xl relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -left-20 w-72 h-72 rounded-full bg-[#8B5CF6]/15 blur-3xl"
            />
            <img
              src="/assets/ui-elements/pattern-purple-glow.webp"
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              draggable={false}
              className="pointer-events-none absolute -right-10 -bottom-10 w-64 h-44 object-cover opacity-25 mix-blend-screen"
            />

            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-7 lg:border-r lg:border-white/10 relative overflow-hidden p-5 pt-[240px] pb-7 sm:p-7 sm:pt-[260px] lg:p-8 lg:pr-10 lg:min-h-[465px] flex flex-col justify-end lg:justify-center">
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-[430px] sm:h-[520px] lg:inset-0 lg:h-full w-full overflow-hidden"
                  aria-hidden="true"
                >
                  <div className="pointer-events-none absolute left-1/2 top-[34%] -translate-x-1/2 -translate-y-1/2 w-80 h-80 sm:w-96 sm:h-96 rounded-full bg-[#8B5CF6]/30 blur-3xl" />
                  <img
                    src="/assets/illustrations/cosmic-rocket-stage.webp"
                    alt=""
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-[50%_26%] sm:object-[50%_42%] lg:object-[64%_46%]"
                    style={{
                      maskImage:
                        'linear-gradient(to bottom, #000 0%, #000 46%, rgba(0,0,0,0.82) 60%, rgba(0,0,0,0.42) 76%, rgba(0,0,0,0.12) 90%, transparent 100%)',
                      WebkitMaskImage:
                        'linear-gradient(to bottom, #000 0%, #000 46%, rgba(0,0,0,0.82) 60%, rgba(0,0,0,0.42) 76%, rgba(0,0,0,0.12) 90%, transparent 100%)',
                    }}
                  />
                </div>

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(13, 17, 37, 0.04) 0%, rgba(13, 17, 37, 0.16) 35%, rgba(13, 17, 37, 0.58) 58%, rgba(13, 17, 37, 0.78) 78%, rgba(13, 17, 37, 0.36) 92%, transparent 100%)',
                  }}
                />

                <div
                  aria-hidden="true"
                  className="hidden lg:block pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(13, 17, 37, 0.90) 0%, rgba(13, 17, 37, 0.72) 32%, rgba(13, 17, 37, 0.28) 58%, transparent 88%)',
                  }}
                />

                <div className="relative z-10 min-w-0 max-w-xl lg:max-w-[430px]">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#8B5CF6]/40 bg-[#18143B]/90 text-[11px] font-semibold text-[#C4B5FD] mb-2.5">
                    <Rocket className="w-3.5 h-3.5 text-[#C4B5FD]" aria-hidden="true" />
                    <span>
                      {t({
                        en: 'Interactive Workspace',
                        ar: 'مساحة تجربة تفاعلية',
                        fr: 'Espace interactif',
                        es: 'Espacio interactivo',
                        de: 'Interaktiver Arbeitsbereich',
                        tr: 'Etkileşimli Çalışma Alanı',
                      })}
                    </span>
                  </span>
                  <h2 className="font-display text-2xl sm:text-[26px] lg:text-3xl font-bold text-[#F3F4F6] text-balance leading-tight mb-2.5 drop-shadow-[0_2px_14px_rgba(6,9,20,0.9)]">
                    {t({
                      en: 'Start from Level 1 and build verified real-world skills',
                      ar: 'ابدأ من المستوى الأول وابنِ مهاراتك الحقيقية خطوة بخطوة',
                      fr: 'Commencez au Niveau 1 et développez des compétences concrètes',
                      es: 'Comienza en el Nivel 1 y construye habilidades reales verificadas',
                      de: 'Starte bei Level 1 und entwickle nachweisbare Praxiskompetenzen',
                      tr: 'Seviye 1’den başla ve doğrulanmış gerçek beceriler geliştir',
                    })}
                  </h2>
                  <p className="text-sm text-[#D1D5DB] lg:text-[#9CA3AF] leading-relaxed max-w-xl mb-5 drop-shadow-[0_1px_10px_rgba(6,9,20,0.85)]">
                    {t({
                      en: 'Take the calibration assessment to personalize your curriculum, master lessons with the AI teacher, ship quests, and mine daily SQT rewards.',
                      ar: 'أجرِ تقييم المهارات لتحديد منهجك المناسب، وتعلّم الدروس التفاعلية مع المعلم الذكي، وأنجز المهام، واجمع مكافآت SQT اليومية.',
                      fr: 'Passez l’évaluation pour personnaliser votre parcours, apprenez avec le mentor IA, réalisez des quêtes et minez des SQT.',
                      es: 'Realiza la evaluación inicial para personalizar tu ruta, aprende con el tutor IA, completa misiones y mina SQT diarios.',
                      de: 'Mache die Einschätzung für deinen Lehrplan, lerne mit dem KI-Lehrer, meistere Quests und schürfe täglich SQT.',
                      tr: 'Müfredatını kişiselleştirmek için değerlendirmeye katıl, yapay zeka öğretmenle öğren ve günlük SQT madenciliği yap.',
                    })}
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (isAuthenticated || Boolean(piUser)) {
                          navigate('assessment');
                        } else if (onGetStarted) {
                          onGetStarted();
                        } else {
                          onOpenLogin?.();
                        }
                      }}
                      className="sq-btn-primary min-h-[44px] px-5 py-2.5 rounded-full text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
                      <span>
                        {t({
                          en: 'Start Assessment (Lv.1)',
                          ar: 'ابدأ التقييم (المستوى 1)',
                          fr: 'Démarrer l’évaluation (Niv.1)',
                          es: 'Iniciar evaluación (Nv.1)',
                          de: 'Einschätzung starten (Lv.1)',
                          tr: 'Değerlendirmeyi Başlat (Sv.1)',
                        })}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('explore')}
                      className="sq-glass-btn min-h-[44px] px-4 py-2.5 rounded-full text-[#F3F4F6] text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <Compass className="w-4 h-4 text-[#B6F36A]" strokeWidth={1.85} aria-hidden="true" />
                      <span>{ui.nav.exploreSkills}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDemoModalOpen(true)}
                      className="min-h-[44px] px-4 py-2.5 rounded-full border border-white/15 hover:border-[#8B5CF6]/55 text-[#D1D5DB] hover:text-[#F3F4F6] text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 text-[#C4B5FD]" aria-hidden="true" />
                      <span>
                        {t({
                          en: 'Platform Tour',
                          ar: 'جولة تعريفية',
                          fr: 'Visite guidée',
                          es: 'Ver guía',
                          de: 'Plattform-Tour',
                          tr: 'Platform Turu',
                        })}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 p-5 pt-2 sm:p-7 sm:pt-3 lg:p-8 space-y-4">
                <div className="flex items-center gap-3">
                  <SkillQuestLogo variant="app-icon" size="md" />
                  <div className="min-w-0">
                    <p className="font-display text-base sm:text-lg font-bold text-[#F3F4F6] leading-tight">
                      {t({
                        en: 'SkillQuest Identity',
                        ar: 'هوية SkillQuest المهنية',
                        fr: 'Identité SkillQuest',
                        es: 'Identidad SkillQuest',
                        de: 'SkillQuest-Identität',
                        tr: 'SkillQuest Kimliği',
                      })}
                    </p>
                    <p className="text-xs text-[#9CA3AF] mt-0.5">
                      {t({
                        en: 'Verified Skills · Real Deliverables',
                        ar: 'مهارات موثّقة · أعمال حقيقية',
                        fr: 'Compétences vérifiées · Livrables réels',
                        es: 'Habilidades verificadas · Entregables reales',
                        de: 'Geprüfte Skills · Echte Ergebnisse',
                        tr: 'Doğrulanmış Beceriler · Gerçek Çıktılar',
                      })}
                    </p>
                  </div>
                </div>

                <div className="relative flex items-center justify-center py-1">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute w-40 h-28 rounded-full bg-[#8B5CF6]/35 blur-2xl"
                  />
                  <img
                    src="/assets/illustrations/trophy-hero.webp"
                    alt=""
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    referrerPolicy="no-referrer"
                    className="relative z-10 w-36 h-32 sm:w-44 sm:h-36 object-contain drop-shadow-[0_14px_30px_rgba(245,158,11,0.42)]"
                  />
                </div>

                <ul className="space-y-2.5 text-[13px] sm:text-sm text-[#D1D5DB]">
                  {[
                    t({
                      en: 'Personalized curriculum path calibration & starter quest matching',
                      ar: 'معايرة ذكية للمسار التعليمي وترشيح مهام البداية المناسبة',
                      fr: 'Calibration du parcours et recommandation de quêtes adaptées',
                      es: 'Calibración de ruta profesional y asignación de misiones iniciales',
                      de: 'Personalisierte Lernpfad-Kalibrierung & passende Starter-Quests',
                      tr: 'Kişiselleştirilmiş müfredat kalibrasyonu ve başlangıç görevi eşleştirme',
                    }),
                    t({
                      en: 'Interactive classroom presentations, AI voice mentor, and checklists',
                      ar: 'عروض دراسية تفاعلية بصوت المعلم الذكي وقوائم متابعة عملية',
                      fr: 'Présentations interactives avec mentor vocal IA et listes de contrôle',
                      es: 'Presentaciones interactivas con tutor de voz IA y listas de control',
                      de: 'Interaktive Präsentationen mit KI-Sprachlehrer und Checklisten',
                      tr: 'Yapay zeka sesli öğretmenli etkileşimli sunumlar ve kontrol listeleri',
                    }),
                    t({
                      en: 'Persistent XP, daily SQT token mining, badges, and shareable portfolio',
                      ar: 'تقدّم دائم، تعدين يومي لرموز SQT، شارات إنجاز، ومعرض أعمال قابل للمشاركة',
                      fr: 'XP persistante, minage SQT quotidien, badges et portfolio partageable',
                      es: 'XP persistente, minería diaria SQT, insignias y portafolio compartible',
                      de: 'Dauerhafte XP, tägliches SQT-Mining, Abzeichen und teilbares Portfolio',
                      tr: 'Kalıcı XP, günlük SQT madenciliği, rozetler ve paylaşılabilir portfolyo',
                    }),
                  ].map((item, idx) => (
                    <li key={idx} className="flex items-start gap-3">
                      <span
                        aria-hidden="true"
                        className="w-5 h-5 rounded-full border border-[#B6F36A]/65 bg-[#B6F36A]/10 flex items-center justify-center shrink-0 mt-0.5"
                      >
                        <Check className="w-3 h-3 text-[#B6F36A]" strokeWidth={2.5} />
                      </span>
                      <span className="leading-snug">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-white/10 py-8 px-4 md:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#9CA3AF]">
          <div className="flex items-center gap-3">
            <SkillQuestLogo variant="horizontal" size="sm" />
            <span aria-hidden="true">·</span>
            <span>
              {t({
                en: 'Learn Skills. Complete Quests. Prove Your Value.',
                ar: 'تعلّم المهارات. أنجز المهام. وأثبت قيمتك.',
                fr: 'Apprenez. Accomplissez. Prouvez votre valeur.',
                es: 'Aprende. Completa misiones. Demuestra tu valor.',
                de: 'Skills lernen. Quests meistern. Wert beweisen.',
                tr: 'Öğren. Görevleri Tamamla. Değerini Kanıtla.',
              })}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <button
              type="button"
              onClick={() => navigate('explore')}
              className="hover:text-[#F3F4F6] transition-colors whitespace-nowrap"
            >
              {ui.nav.exploreSkills}
            </button>
            <button
              type="button"
              onClick={() => navigate('quests')}
              className="hover:text-[#F3F4F6] transition-colors whitespace-nowrap"
            >
              {ui.nav.quests}
            </button>
            <button
              type="button"
              onClick={() => navigate('portfolio')}
              className="hover:text-[#F3F4F6] transition-colors whitespace-nowrap"
            >
              {ui.nav.portfolio}
            </button>
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                navigate('privacy');
              }}
              className="hover:text-[#F3F4F6] transition-colors whitespace-nowrap"
            >
              {ui.nav.privacyPolicy}
            </a>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                navigate('terms');
              }}
              className="hover:text-[#F3F4F6] transition-colors whitespace-nowrap"
            >
              {ui.nav.termsOfService}
            </a>
          </div>
        </div>
      </footer>

      {/* Watch Demo Interactive Walkthrough Modal */}
      {demoModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-modal-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl sq-card rounded-3xl p-6 md:p-8 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <SkillQuestLogo variant="app-icon" size="md" />
                <div>
                  <p className="text-xs font-semibold text-[#B6F36A]">
                    {t({
                      en: 'Platform Walkthrough',
                      ar: 'جولة تعريفية بالمنصة',
                      fr: 'Visite de la plateforme',
                      es: 'Recorrido por la plataforma',
                      de: 'Plattform-Überblick',
                      tr: 'Platform Tanıtımı',
                    })}
                  </p>
                  <h2 id="demo-modal-title" className="font-display text-xl font-bold text-[#F3F4F6]">
                    {t({
                      en: 'How SkillQuest Turns Practice Into Proof',
                      ar: 'كيف يحوّل SkillQuest التعلّم إلى إنجاز عملي موثّق',
                      fr: 'Comment SkillQuest transforme la pratique en preuves',
                      es: 'Cómo SkillQuest convierte la práctica en pruebas reales',
                      de: 'Wie SkillQuest Praxis in echte Nachweise verwandelt',
                      tr: 'SkillQuest Pratiği Nasıl Somut Kanıta Dönüştürür',
                    })}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDemoModalOpen(false)}
                aria-label={ui.common.close}
                className="min-w-[40px] min-h-[40px] rounded-xl border border-white/10 flex items-center justify-center text-[#9CA3AF] hover:text-[#F3F4F6]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {localizedStages.map((stage) => (
                <div
                  key={stage.step}
                  className="sq-kit-card rounded-2xl p-4 flex items-center gap-3"
                >
                  <PlatformStage asset={stage.asset} size="sm" glow="purple" float={false} />
                  <div>
                    <p className="font-mono-num text-[11px] font-semibold text-[#B6F36A]">
                      {stage.step}
                    </p>
                    <p className="font-display text-sm font-bold text-[#F3F4F6] mt-0.5">
                      {stage.title}
                    </p>
                    <p className="text-xs text-[#9CA3AF] mt-1 leading-relaxed">
                      {stage.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#9CA3AF]">
                {t({
                  en: 'Jump directly into the interactive workspace or calibrate your own path.',
                  ar: 'انتقل مباشرة إلى المساحة التفاعلية أو ابدأ تقييم مسارك الخاص.',
                  fr: 'Accédez à l’espace interactif ou calibrez votre parcours.',
                  es: 'Entra al espacio interactivo o calibra tu propia ruta.',
                  de: 'Starte direkt im Arbeitsbereich oder kalibriere deinen Lernpfad.',
                  tr: 'Etkileşimli çalışma alanına geç veya kendi eğitim yolunu belirle.',
                })}
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setDemoModalOpen(false);
                    navigate('explore');
                  }}
                  className="sq-glass-btn min-h-[42px] px-4 py-2 rounded-full text-xs font-semibold text-[#F3F4F6]"
                >
                  {ui.nav.exploreSkills}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDemoModalOpen(false);
                    navigate('assessment');
                  }}
                  className="sq-btn-primary min-h-[42px] px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>{ui.nav.assessment}</span>
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

