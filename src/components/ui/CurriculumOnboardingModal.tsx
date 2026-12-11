import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  GraduationCap,
  Loader2,
  Sparkles,
  X,
} from '@/src/components/ui/lucideIcons';
import { useAuth } from '../../context/AuthContext';
import { useSkillQuest } from '../../context/SkillQuestContext';
import { getLocalizedCategories } from '../../data/taxonomy';
import { getUiCopy } from '../../lib/i18n';
import { translateTriOrMulti } from '../../lib/languages';
import { usePiUser } from '../../pi/PiAuth';
import { SkillCategoryId } from '../../types/skillquest';
import { AssetIcon, getCategoryAssetName } from './AssetKitPrimitives';
import { GoogleBadgeIcon, PiBadgeIcon } from './AuthModal';
import { SkillQuestLogo } from './SkillQuestLogo';

interface CurriculumOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CurriculumOnboardingModal({ isOpen, onClose }: CurriculumOnboardingModalProps) {
  const { preferredLanguage, profile, selectCurriculumAndStart, showToast } = useSkillQuest();
  const { isAuthenticated, googleUser, signInWithGoogle } = useAuth();
  const { user: piUser, busy: piBusy, error: piError, signIn: piSignIn } = usePiUser();

  const copy = getUiCopy(preferredLanguage);
  const localizedCategories = getLocalizedCategories(preferredLanguage);
  const isSignedIn = Boolean(piUser || isAuthenticated);
  const [selectedCategory, setSelectedCategory] = useState<SkillCategoryId>(
    profile.selectedCategoryId ?? 'languages-communication'
  );
  const [showAllTracks, setShowAllTracks] = useState(true);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setAuthError(null);
    if (profile.selectedCategoryId) {
      setSelectedCategory(profile.selectedCategoryId);
    }
  }, [isOpen, profile.selectedCategoryId]);

  useEffect(() => {
    if (isOpen && piError) {
      setAuthError(piError);
    }
  }, [isOpen, piError]);

  if (!isOpen) return null;

  const isRtl = preferredLanguage === 'ar';
  const displayedCategories = showAllTracks ? localizedCategories : localizedCategories.slice(0, 6);

  const handlePiAuth = async () => {
    setAuthError(null);
    const verified = await piSignIn();
    if (!verified) {
      setAuthError(
        piError ||
          translateTriOrMulti(preferredLanguage, {
            en: 'Pi sign-in requires Pi Browser or completing Pi OAuth in a direct browser tab. You can also sign in with Google below.',
            ar: 'تسجيل Pi يتطلب متصفح Pi Browser أو إتمام تسجيل Pi OAuth في نافذة مباشرة. يمكنك أيضاً التسجيل باستخدام Google أدناه.',
            fr: 'La connexion Pi nécessite Pi Browser ou Pi OAuth dans un onglet direct. Vous pouvez aussi utiliser Google.',
            es: 'El inicio con Pi requiere Pi Browser o Pi OAuth en una pestaña directa. También puedes usar Google.',
            de: 'Pi-Anmeldung erfordert Pi Browser oder Pi OAuth im direkten Tab. Du kannst auch Google nutzen.',
            tr: 'Pi girişi için Pi Browser veya doğrudan sekmede Pi OAuth gerekir. Aşağıdan Google ile de giriş yapabilirsin.',
          })
      );
    }
  };

  const handleGoogleAuth = async () => {
    setAuthError(null);
    setGoogleBusy(true);
    try {
      const res = await signInWithGoogle();
      if (res.error) {
        setAuthError(res.error);
        return;
      }
      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: 'Signed in with Google',
          ar: 'تم تسجيل الدخول بحساب Google',
          fr: 'Connecté avec Google',
          es: 'Conectado con Google',
          de: 'Mit Google angemeldet',
          tr: 'Google ile giriş yapıldı',
        }),
        translateTriOrMulti(preferredLanguage, {
          en: 'Now pick your curriculum below to start.',
          ar: 'اختر منهجك التعليمي أدناه ثم اضغط ابدأ.',
          fr: 'Choisissez maintenant votre programme ci-dessous.',
          es: 'Ahora elige tu currículo abajo para comenzar.',
          de: 'Wähle jetzt deinen Lehrplan aus.',
          tr: 'Başlamak için aşağıdan müfredatını seç.',
        }),
        'success'
      );
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleStartCurriculum = () => {
    if (!isSignedIn) {
      setAuthError(
        translateTriOrMulti(preferredLanguage, {
          en: 'Please create an account or sign in first before starting your curriculum.',
          ar: 'يرجى إنشاء حساب أو تسجيل الدخول أولاً قبل بدء المنهج التعليمي.',
          fr: 'Veuillez d’abord créer un compte ou vous connecter avant de commencer.',
          es: 'Crea una cuenta o inicia sesión primero antes de comenzar tu currículo.',
          de: 'Bitte erstelle zuerst ein Konto oder melde dich an, bevor du startest.',
          tr: 'Müfredata başlamadan önce lütfen bir hesap oluştur veya giriş yap.',
        })
      );
      return;
    }
    onClose();
    selectCurriculumAndStart(selectedCategory);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sq-onboarding-title"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl sq-card rounded-3xl p-5 sm:p-7 space-y-5 relative my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <SkillQuestLogo variant="app-icon" size="md" />
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#B6F36A]">
                <GraduationCap className="w-3.5 h-3.5" />
                <span>
                  {isSignedIn
                    ? translateTriOrMulti(preferredLanguage, {
                        en: 'Step 2 · Choose Your Curriculum',
                        ar: 'الخطوة 2 · اختر المنهج التعليمي',
                        fr: 'Étape 2 · Choisissez votre programme',
                        es: 'Paso 2 · Elige tu currículo',
                        de: 'Schritt 2 · Lehrplan wählen',
                        tr: 'Adım 2 · Müfredatını Seç',
                      })
                    : translateTriOrMulti(preferredLanguage, {
                        en: 'Step 1 · Sign In to Save Progress',
                        ar: 'الخطوة 1 · سجّل الدخول لحفظ تقدمك',
                        fr: 'Étape 1 · Connexion',
                        es: 'Paso 1 · Inicia sesión',
                        de: 'Schritt 1 · Anmelden',
                        tr: 'Adım 1 · Giriş Yap',
                      })}
                </span>
              </span>
              <h2
                id="sq-onboarding-title"
                className="font-display text-xl sm:text-2xl font-extrabold text-[#F8FAFC] mt-0.5"
              >
                {!isSignedIn
                  ? translateTriOrMulti(preferredLanguage, {
                      en: 'Sign in with Pi Network or Google',
                      ar: 'سجّل الدخول عبر Pi Network أو Google',
                      fr: 'Connectez-vous avec Pi Network ou Google',
                      es: 'Inicia sesión con Pi Network o Google',
                      de: 'Mit Pi Network oder Google anmelden',
                      tr: 'Pi Network veya Google ile giriş yap',
                    })
                  : translateTriOrMulti(preferredLanguage, {
                      en: 'Which curriculum do you want to master?',
                      ar: 'أي منهج تعليمي تحب أن تبدأ به؟',
                      fr: 'Quel programme souhaitez-vous maîtriser ?',
                      es: '¿Qué currículo quieres dominar?',
                      de: 'Welchen Lehrplan möchtest du meistern?',
                      tr: 'Hangi müfredatta uzmanlaşmak istiyorsun?',
                    })}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[40px] min-h-[40px] rounded-xl border border-white/10 flex items-center justify-center text-[#9CA3AF] hover:text-[#F3F4F6]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Account Status / Auth Step */}
        {!isSignedIn ? (
          <div className="rounded-2xl border border-[#8B5CF6]/35 bg-[#0C1226]/90 p-5 space-y-4">
            <p className="text-xs sm:text-sm text-[#D1D5DB] leading-relaxed">
              {translateTriOrMulti(preferredLanguage, {
                en: 'Pi Network is our primary sign-in. You can also connect your Google account to sync XP, streaks, and curriculum milestones in the cloud.',
                ar: 'شبكة Pi Network هي تسجيل الدخول الأساسي، ويمكنك أيضاً تسجيل الدخول بحساب Google لحفظ نقاطك وسلسلة الأيام ومنهجك في قاعدة البيانات.',
                fr: 'Pi Network est la connexion principale, avec Google en option pour synchroniser votre progression.',
                es: 'Pi Network es el acceso principal, junto con Google para sincronizar tu progreso.',
                de: 'Pi Network ist der Haupt-Login, optional auch Google zur Cloud-Synchronisierung.',
                tr: 'Pi Network birincil giriş yöntemidir; Google hesabınla da ilerlemeni eşitleyebilirsin.',
              })}
            </p>

            {authError && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                {authError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => void handlePiAuth()}
                disabled={piBusy || googleBusy}
                className="min-h-[52px] px-4 py-3 rounded-2xl border border-[#F59E0B]/50 bg-gradient-to-r from-[#F59E0B]/20 to-[#8B5CF6]/20 hover:border-[#FBBF24] text-sm font-bold text-[#F8FAFC] flex items-center justify-between gap-3 transition-all disabled:opacity-60"
              >
                <PiBadgeIcon className="w-7 h-7 shrink-0" />
                <span className="flex-1 text-center">
                  {piBusy
                    ? translateTriOrMulti(preferredLanguage, {
                        en: 'Connecting Pi…',
                        ar: 'جارٍ الاتصال بـ Pi…',
                        fr: 'Connexion Pi…',
                        es: 'Conectando Pi…',
                        de: 'Pi verbinden…',
                        tr: 'Pi bağlanıyor…',
                      })
                    : translateTriOrMulti(preferredLanguage, {
                        en: 'Continue with Pi Network',
                        ar: 'تسجيل الدخول بـ Pi Network',
                        fr: 'Continuer avec Pi',
                        es: 'Continuar con Pi',
                        de: 'Mit Pi anmelden',
                        tr: 'Pi Network ile devam',
                      })}
                </span>
                {piBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#FBBF24]" />
                ) : (
                  <ArrowRight className="w-4 h-4 text-[#FBBF24] rtl:rotate-180" />
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleGoogleAuth()}
                disabled={googleBusy || piBusy}
                className="min-h-[52px] px-4 py-3 rounded-2xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-sm font-bold text-[#F8FAFC] flex items-center justify-between gap-3 transition-all disabled:opacity-60"
              >
                <GoogleBadgeIcon className="w-5 h-5 shrink-0" />
                <span className="flex-1 text-center">
                  {googleBusy
                    ? translateTriOrMulti(preferredLanguage, {
                        en: 'Signing in…',
                        ar: 'جارٍ تسجيل الدخول…',
                        fr: 'Connexion…',
                        es: 'Iniciando sesión…',
                        de: 'Anmelden…',
                        tr: 'Giriş yapılıyor…',
                      })
                    : translateTriOrMulti(preferredLanguage, {
                        en: 'Continue with Google',
                        ar: 'تسجيل الدخول بـ Google',
                        fr: 'Continuer avec Google',
                        es: 'Continuar con Google',
                        de: 'Mit Google anmelden',
                        tr: 'Google ile devam',
                      })}
                </span>
                {googleBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#9CA3AF]" />
                ) : (
                  <ArrowRight className="w-4 h-4 text-[#9CA3AF] rtl:rotate-180" />
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#B6F36A]/35 bg-[#B6F36A]/8 px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
            <span className="inline-flex items-center gap-2 text-[#DCFCE7] font-semibold">
              <Check className="w-4 h-4 text-[#B6F36A]" />
              <span>
                {piUser
                  ? `Pi Network: @${piUser.username}`
                  : `Google: ${
                      googleUser?.displayName ||
                      googleUser?.email ||
                      translateTriOrMulti(preferredLanguage, {
                        en: 'Connected',
                        ar: 'متصل',
                        fr: 'Connecté',
                        es: 'Conectado',
                        de: 'Verbunden',
                        tr: 'Bağlı',
                      })
                    }`}
              </span>
            </span>
            <span className="text-[#9CA3AF]">
              {translateTriOrMulti(preferredLanguage, {
                en: 'Synced to cloud database',
                ar: 'متصل بقاعدة البيانات',
                fr: 'Synchronisé',
                es: 'Sincronizado',
                de: 'Synchronisiert',
                tr: 'Bulutla eşitlendi',
              })}
            </span>
          </div>
        )}

        {/* Clear Curriculum Selection Grid */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF] inline-flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>
                {translateTriOrMulti(preferredLanguage, {
                  en: 'Select Learning Curriculum',
                  ar: 'اختر المنهج الذي يناسبك',
                  fr: 'Choisissez un programme',
                  es: 'Elige un currículo',
                  de: 'Lehrplan auswählen',
                  tr: 'Öğrenme Müfredatını Seç',
                })}
              </span>
            </p>
            <button
              type="button"
              onClick={() => setShowAllTracks((prev) => !prev)}
              className="text-xs font-semibold text-[#A78BFA] hover:text-[#B6F36A] transition-colors"
            >
              {showAllTracks
                ? translateTriOrMulti(preferredLanguage, {
                    en: 'Show top 6 tracks',
                    ar: 'عرض أهم 6 مناهج',
                    fr: 'Voir les 6 principaux',
                    es: 'Ver 6 destacados',
                    de: 'Top 6 anzeigen',
                    tr: 'İlk 6’yı göster',
                  })
                : translateTriOrMulti(preferredLanguage, {
                    en: `View all ${localizedCategories.length} curricula`,
                    ar: `عرض كل المناهج (${localizedCategories.length})`,
                    fr: `Voir les ${localizedCategories.length} programmes`,
                    es: `Ver los ${localizedCategories.length} planes`,
                    de: `Alle ${localizedCategories.length} Lehrpläne`,
                    tr: `Tümünü gör (${localizedCategories.length})`,
                  })}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {displayedCategories.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`rounded-2xl border p-3.5 text-start transition-all flex items-start gap-3 ${
                    active
                      ? 'border-[#B6F36A]/70 bg-[#151D3B] shadow-[0_0_24px_-8px_rgba(182,243,106,0.45)]'
                      : 'border-white/10 bg-[#0D1326]/80 hover:border-[#8B5CF6]/50'
                  }`}
                >
                  <div className="shrink-0 mt-0.5">
                    <AssetIcon
                      name={getCategoryAssetName(cat.id)}
                      size="sm"
                      glow={active ? 'lime' : 'purple'}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-display text-sm font-bold text-[#F8FAFC] truncate">
                        {cat.name}
                      </p>
                      {active && (
                        <span className="w-5 h-5 rounded-full bg-[#B6F36A] text-[#070B18] flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#9CA3AF] mt-0.5 line-clamp-2 leading-snug">
                      {cat.outcomeSummary}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Action Footer: Start Learning */}
        <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-xs text-[#9CA3AF]">
            <Sparkles className="w-4 h-4 text-[#B6F36A]" />
            <span>
              {translateTriOrMulti(preferredLanguage, {
                en: 'Includes interactive lessons, live voice mentor & XP + SQT rewards',
                ar: 'يشمل دروساً تفاعلية، معلماً صوتياً ذكياً ومكافآت XP وSQT',
                fr: 'Inclut leçons interactives, professeur vocal IA & récompenses XP + SQT',
                es: 'Incluye lecciones interactivas, profesor IA por voz y XP + SQT',
                de: 'Inklusive interaktiver Lektionen, KI-Sprachlehrer & XP + SQT',
                tr: 'Etkileşimli dersler, sesli YZ öğretmeni ve XP + SQT ödülleri içerir',
              })}
            </span>
          </div>

          <button
            type="button"
            onClick={handleStartCurriculum}
            className={`min-h-[46px] px-6 py-2.5 rounded-full font-bold text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-opacity ${
              isSignedIn
                ? 'sq-btn-lime'
                : 'border border-white/15 bg-white/10 text-[#9CA3AF] hover:border-amber-400/50 hover:text-[#FDE68A]'
            }`}
          >
            <span>
              {isSignedIn
                ? copy.onboarding.startCurriculum
                : translateTriOrMulti(preferredLanguage, {
                    en: 'Sign in first to start',
                    ar: 'سجّل حسابك أولاً للبدء',
                    fr: 'Connectez-vous pour commencer',
                    es: 'Inicia sesión para empezar',
                    de: 'Zuerst anmelden',
                    tr: 'Başlamak için giriş yap',
                  })}
            </span>
            <ArrowRight className="w-4 h-4 rtl:rotate-180" />
          </button>
        </div>
      </div>
    </div>
  );
}
