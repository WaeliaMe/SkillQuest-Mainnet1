import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
  X,
} from '@/src/components/ui/lucideIcons';
import { useAuth } from '../../context/AuthContext';
import { useSkillQuest } from '../../context/SkillQuestContext';
import { translateTriOrMulti } from '../../lib/languages';
import { usePiUser } from '../../pi/PiAuth';
import { SkillQuestLogo } from './SkillQuestLogo';

export type AuthModalMode = 'login' | 'signup' | 'forgot' | 'recovery';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: AuthModalMode;
  onClose: () => void;
  onAuthSuccess?: () => void;
}

export function PiBadgeIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center rounded-full border-2 border-[#F59E0B] bg-[#F59E0B]/10 text-[#FBBF24] font-display font-bold leading-none shadow-[0_0_12px_rgba(245,158,11,0.3)] ${className}`}
    >
      <span className="text-[13px] -mt-[1px]">π</span>
    </span>
  );
}

export function GoogleBadgeIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
      />
      <path
        fill="#34A853"
        d="M3.6 7.5l3.2 2.3C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5c-3.7 0-6.9 2.1-8.4 5z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.5c2.6 0 4.8-.9 6.4-2.4l-3-2.5c-.8.6-1.9 1-3.4 1-2.6 0-4.9-1.8-5.7-4.2l-3.2 2.5c1.5 3.3 4.8 5.6 8.9 5.6z"
      />
      <path
        fill="#4285F4"
        d="M21.1 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.2-1 2.2-2 2.8l3 2.5c1.8-1.6 2.7-4.1 2.7-7.6z"
      />
    </svg>
  );
}

export function AuthModal({ isOpen, initialMode = 'login', onClose, onAuthSuccess }: AuthModalProps) {
  const {
    isConfigured,
    googleUser,
    isPasswordRecovery,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resetPassword,
    updatePassword,
    clearPasswordRecovery,
  } = useAuth();
  const { user: piUser, busy: piBusy, error: piError, signIn: piSignIn } = usePiUser();
  const { preferredLanguage, navigate, showToast, hasCompletedOnboarding, markOnboardingCompleted } =
    useSkillQuest();

  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [showEmailForm, setShowEmailForm] = useState<boolean>(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    setStatusMessage(null);
    if (isPasswordRecovery) {
      setMode('recovery');
      setShowEmailForm(true);
    } else {
      setMode(initialMode);
      setShowEmailForm(false);
    }
  }, [initialMode, isOpen, isPasswordRecovery]);

  useEffect(() => {
    if (isOpen && piError) {
      setErrorMessage(piError);
    }
  }, [isOpen, piError]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting && !googleBusy) {
        if (isPasswordRecovery) clearPasswordRecovery();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [clearPasswordRecovery, googleBusy, isOpen, isPasswordRecovery, onClose, submitting]);

  if (!isOpen) {
    return null;
  }

  const isRtl = preferredLanguage === 'ar';

  const switchMode = (nextMode: AuthModalMode) => {
    setMode(nextMode);
    setErrorMessage(null);
    setStatusMessage(null);
  };

  const handleClose = () => {
    if (submitting || googleBusy) return;
    if (isPasswordRecovery) {
      clearPasswordRecovery();
    }
    onClose();
  };

  const finishSuccess = (defaultRoute: 'dashboard' | 'assessment' = 'dashboard') => {
    onClose();
    if (onAuthSuccess) {
      onAuthSuccess();
    } else {
      navigate(defaultRoute);
    }
  };

  const handleContinueWithPi = async () => {
    setErrorMessage(null);
    if (piUser) {
      if (mode === 'login') {
        markOnboardingCompleted();
      }
      finishSuccess(hasCompletedOnboarding ? 'dashboard' : 'assessment');
      return;
    }
    const verified = await piSignIn();
    if (verified) {
      if (mode === 'login') {
        markOnboardingCompleted();
      }
      finishSuccess(hasCompletedOnboarding ? 'dashboard' : 'assessment');
    } else if (piError) {
      setErrorMessage(piError);
    }
  };

  const handleContinueWithGoogle = async () => {
    setErrorMessage(null);
    if (googleUser) {
      if (mode === 'login') {
        markOnboardingCompleted();
      }
      finishSuccess(hasCompletedOnboarding ? 'dashboard' : 'assessment');
      return;
    }
    setGoogleBusy(true);
    try {
      const result = await signInWithGoogle();
      if (result.error) {
        setErrorMessage(result.error);
        return;
      }
      if (mode === 'login' && (!result.isNewUser || hasCompletedOnboarding)) {
        markOnboardingCompleted();
      }
      showToast(
        translateTriOrMulti(preferredLanguage, {
          en: 'Signed in with Google',
          ar: 'تم تسجيل الدخول بحساب Google',
          fr: 'Connecté avec Google',
          es: 'Sesión iniciada con Google',
          de: 'Mit Google angemeldet',
          tr: 'Google ile giriş yapıldı',
        }),
        translateTriOrMulti(preferredLanguage, {
          en: 'Your progress is now synced to your cloud profile.',
          ar: 'تتم الآن مزامنة تقدمك مع قاعدة البيانات السحابية.',
          fr: 'Votre progression est synchronisée dans le cloud.',
          es: 'Tu progreso se sincroniza en la nube.',
          de: 'Dein Fortschritt wird in der Cloud gespeichert.',
          tr: 'İlerlemen bulut profiline kaydediliyor.',
        }),
        'success'
      );
      finishSuccess('dashboard');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const result = await signInWithEmail(email, password);
        if (result.error) {
          setErrorMessage(result.error);
          return;
        }
        showToast(
          translateTriOrMulti(preferredLanguage, {
            en: 'Welcome back',
            ar: 'مرحباً بعودتك',
            fr: 'Bon retour',
            es: 'Bienvenido de nuevo',
            de: 'Willkommen zurück',
            tr: 'Tekrar hoş geldin',
          }),
          translateTriOrMulti(preferredLanguage, {
            en: 'Signed in to your SkillQuest account.',
            ar: 'تم تسجيل الدخول إلى حسابك في SkillQuest.',
            fr: 'Connecté à votre compte SkillQuest.',
            es: 'Sesión iniciada en tu cuenta de SkillQuest.',
            de: 'Bei deinem SkillQuest-Konto angemeldet.',
            tr: 'SkillQuest hesabına giriş yapıldı.',
          }),
          'success'
        );
        finishSuccess('dashboard');
        return;
      }

      if (mode === 'signup') {
        const result = await signUpWithEmail({ email, password, fullName });
        if (result.error) {
          setErrorMessage(result.error);
          return;
        }
        if (result.needsEmailConfirmation) {
          setStatusMessage(
            translateTriOrMulti(preferredLanguage, {
              en: 'Account created. Check your inbox to verify your email address before logging in.',
              ar: 'تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيد عنوانك قبل تسجيل الدخول.',
              fr: 'Compte créé. Vérifiez votre boîte mail avant de vous connecter.',
              es: 'Cuenta creada. Revisa tu correo para verificarla antes de iniciar sesión.',
              de: 'Konto erstellt. Bitte bestätige deine E-Mail-Adresse vor der Anmeldung.',
              tr: 'Hesap oluşturuldu. Giriş yapmadan önce e-posta adresini doğrula.',
            })
          );
          return;
        }
        showToast(
          translateTriOrMulti(preferredLanguage, {
            en: 'Account created',
            ar: 'تم إنشاء الحساب',
            fr: 'Compte créé',
            es: 'Cuenta creada',
            de: 'Konto erstellt',
            tr: 'Hesap oluşturuldu',
          }),
          translateTriOrMulti(preferredLanguage, {
            en: 'Welcome to SkillQuest.',
            ar: 'مرحباً بك في SkillQuest.',
            fr: 'Bienvenue sur SkillQuest.',
            es: 'Bienvenido a SkillQuest.',
            de: 'Willkommen bei SkillQuest.',
            tr: 'SkillQuest’e hoş geldin.',
          }),
          'success'
        );
        finishSuccess(hasCompletedOnboarding ? 'dashboard' : 'assessment');
        return;
      }

      if (mode === 'forgot') {
        const result = await resetPassword(email);
        if (result.error) {
          setErrorMessage(result.error);
          return;
        }
        setStatusMessage(
          translateTriOrMulti(preferredLanguage, {
            en: 'Password reset instructions have been sent to your email.',
            ar: 'تم إرسال تعليمات إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.',
            fr: 'Les instructions de réinitialisation ont été envoyées par e-mail.',
            es: 'Las instrucciones de restablecimiento se enviaron a tu correo.',
            de: 'Anweisungen zum Zurücksetzen wurden per E-Mail gesendet.',
            tr: 'Şifre sıfırlama talimatları e-postana gönderildi.',
          })
        );
        return;
      }

      if (mode === 'recovery') {
        if (password !== confirmPassword) {
          setErrorMessage(
            translateTriOrMulti(preferredLanguage, {
              en: 'Passwords do not match.',
              ar: 'كلمتا المرور غير متطابقتين.',
              fr: 'Les mots de passe ne correspondent pas.',
              es: 'Las contraseñas no coinciden.',
              de: 'Passwörter stimmen nicht überein.',
              tr: 'Şifreler eşleşmiyor.',
            })
          );
          return;
        }
        const result = await updatePassword(password);
        if (result.error) {
          setErrorMessage(result.error);
          return;
        }
        showToast(
          translateTriOrMulti(preferredLanguage, {
            en: 'Password updated',
            ar: 'تم تحديث كلمة المرور',
            fr: 'Mot de passe mis à jour',
            es: 'Contraseña actualizada',
            de: 'Passwort aktualisiert',
            tr: 'Şifre güncellendi',
          }),
          translateTriOrMulti(preferredLanguage, {
            en: 'You are signed in with your new password.',
            ar: 'تم تسجيل دخولك بكلمة المرور الجديدة.',
            fr: 'Vous êtes connecté avec votre nouveau mot de passe.',
            es: 'Has iniciado sesión con tu nueva contraseña.',
            de: 'Du bist mit deinem neuen Passwort angemeldet.',
            tr: 'Yeni şifrenle giriş yaptın.',
          }),
          'success'
        );
        finishSuccess('dashboard');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const heading =
    mode === 'signup'
      ? translateTriOrMulti(preferredLanguage, {
          en: 'Create Your SkillQuest Account',
          ar: 'أنشئ حسابك في SkillQuest للبدء',
          fr: 'Créer votre compte SkillQuest',
          es: 'Crea tu cuenta en SkillQuest',
          de: 'SkillQuest-Konto erstellen',
          tr: 'SkillQuest Hesabını Oluştur',
        })
      : translateTriOrMulti(preferredLanguage, {
          en: 'Sign in to SkillQuest',
          ar: 'تسجيل الدخول إلى SkillQuest',
          fr: 'Connexion à SkillQuest',
          es: 'Inicia sesión en SkillQuest',
          de: 'Bei SkillQuest anmelden',
          tr: 'SkillQuest’e Giriş Yap',
        });

  const subtitle =
    mode === 'signup'
      ? translateTriOrMulti(preferredLanguage, {
          en: 'Register with Pi Network, Google, or Email first so we can save your courses, XP, and progress.',
          ar: 'أنشئ حسابك عبر Pi Network أو Google أو البريد الإلكتروني أولاً لحفظ دروسك ونقاطك وتقدّمك.',
          fr: 'Inscrivez-vous avec Pi Network, Google ou e-mail pour enregistrer vos cours et XP.',
          es: 'Regístrate con Pi Network, Google o correo para guardar tus cursos y progreso.',
          de: 'Registriere dich zuerst mit Pi Network, Google oder E-Mail, um deinen Lernfortschritt zu sichern.',
          tr: 'Kurslarını ve ilerlemeni kaydetmek için önce Pi Network, Google veya e-posta ile kayıt ol.',
        })
      : translateTriOrMulti(preferredLanguage, {
          en: 'Continue with Pi Network or Google to save XP, streaks, and curriculum progress.',
          ar: 'سجّل الدخول عبر Pi Network أو Google لحفظ نقاطك وسلسلة الأيام ومنهجك التعليمي.',
          fr: 'Continuez avec Pi Network ou Google pour sauvegarder votre progression.',
          es: 'Continúa con Pi Network o Google para guardar tu progreso.',
          de: 'Melde dich mit Pi Network oder Google an, um deinen Fortschritt zu sichern.',
          tr: 'İlerlemeni kaydetmek için Pi Network veya Google ile devam et.',
        });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sq-auth-modal-title"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="w-full max-w-md sq-card rounded-3xl p-6 sm:p-7 space-y-5 relative">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <SkillQuestLogo variant="app-icon" size="md" />
            <div>
              <h2
                id="sq-auth-modal-title"
                className="font-display text-xl font-bold text-[#F3F4F6]"
              >
                {heading}
              </h2>
              <p className="text-xs text-[#9CA3AF] mt-0.5 leading-relaxed">{subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close authentication dialog"
            className="min-w-[40px] min-h-[40px] rounded-xl border border-white/10 flex items-center justify-center text-[#9CA3AF] hover:text-[#F3F4F6] hover:border-[#8B5CF6]/45 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/45 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {statusMessage && (
          <div
            role="status"
            className="rounded-xl border border-[#B6F36A]/45 bg-[#B6F36A]/10 px-3.5 py-2.5 text-xs text-[#DCFCE7] flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-[#B6F36A] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Primary Logins: Pi Network (original) & Google */}
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => void handleContinueWithPi()}
            disabled={piBusy || googleBusy}
            className="w-full min-h-[50px] px-5 py-3 rounded-2xl border border-[#F59E0B]/45 bg-gradient-to-r from-[#F59E0B]/20 via-[#8B5CF6]/18 to-[#121936] hover:border-[#FBBF24]/75 text-sm font-semibold text-[#F8FAFC] flex items-center justify-between gap-3 transition-all disabled:opacity-60 shadow-[0_0_24px_rgba(245,158,11,0.16)]"
          >
            <PiBadgeIcon className="w-7 h-7 shrink-0" />
            <span className="flex-1 text-center">
              {piBusy
                ? translateTriOrMulti(preferredLanguage, {
                    en: 'Connecting to Pi Network…',
                    ar: 'جارٍ الاتصال بشبكة Pi…',
                    fr: 'Connexion à Pi Network…',
                    es: 'Conectando a Pi Network…',
                    de: 'Verbindung mit Pi Network…',
                    tr: 'Pi Network’e bağlanılıyor…',
                  })
                : piUser
                  ? `@${piUser.username}`
                  : translateTriOrMulti(preferredLanguage, {
                      en: 'Continue with Pi Network',
                      ar: 'المتابعة عبر Pi Network',
                      fr: 'Continuer avec Pi Network',
                      es: 'Continuar con Pi Network',
                      de: 'Mit Pi Network fortfahren',
                      tr: 'Pi Network ile devam et',
                    })}
            </span>
            <ArrowRight className="w-4 h-4 text-[#FBBF24] shrink-0 rtl:rotate-180" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => void handleContinueWithGoogle()}
            disabled={googleBusy || piBusy}
            className="w-full min-h-[48px] px-5 py-2.5 rounded-2xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.11] text-sm font-semibold text-[#F8FAFC] flex items-center justify-between gap-3 transition-all disabled:opacity-60"
          >
            <GoogleBadgeIcon className="w-5 h-5 shrink-0" />
            <span className="flex-1 text-center">
              {googleBusy
                ? translateTriOrMulti(preferredLanguage, {
                    en: 'Signing in with Google…',
                    ar: 'جارٍ تسجيل الدخول بحساب Google…',
                    fr: 'Connexion Google…',
                    es: 'Iniciando con Google…',
                    de: 'Google-Anmeldung…',
                    tr: 'Google ile giriş yapılıyor…',
                  })
                : googleUser
                  ? googleUser.displayName ||
                    googleUser.email ||
                    translateTriOrMulti(preferredLanguage, {
                      en: 'Google Account',
                      ar: 'حساب Google',
                      fr: 'Compte Google',
                      es: 'Cuenta de Google',
                      de: 'Google-Konto',
                      tr: 'Google Hesabı',
                    })
                  : translateTriOrMulti(preferredLanguage, {
                      en: 'Continue with Google',
                      ar: 'تسجيل الدخول باستخدام Google',
                      fr: 'Continuer avec Google',
                      es: 'Continuar con Google',
                      de: 'Mit Google fortfahren',
                      tr: 'Google ile devam et',
                    })}
            </span>
            <ArrowRight className="w-4 h-4 text-[#9CA3AF] shrink-0 rtl:rotate-180" aria-hidden="true" />
          </button>
        </div>

        {isConfigured && (
          <div className="pt-1 space-y-2">
            {!showEmailForm ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowEmailForm(true)}
                  className="w-full py-2 text-xs font-medium text-[#C4B5FD] hover:text-[#B6F36A] transition-colors"
                >
                  {mode === 'signup'
                    ? translateTriOrMulti(preferredLanguage, {
                        en: 'Or create an account with email & password',
                        ar: 'أو أنشئ حساباً بالبريد الإلكتروني وكلمة المرور',
                        fr: 'Ou créer un compte par e-mail',
                        es: 'O crear cuenta con correo y contraseña',
                        de: 'Oder Konto mit E-Mail und Passwort erstellen',
                        tr: 'Veya e-posta ve şifre ile hesap oluştur',
                      })
                    : translateTriOrMulti(preferredLanguage, {
                        en: 'Or sign in with email & password',
                        ar: 'أو تسجيل الدخول بالبريد الإلكتروني وكلمة المرور',
                        fr: 'Ou se connecter par e-mail',
                        es: 'O iniciar con correo y contraseña',
                        de: 'Oder mit E-Mail und Passwort anmelden',
                        tr: 'Veya e-posta ve şifre ile giriş yap',
                      })}
                </button>
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => switchMode(mode === 'signup' ? 'login' : 'signup')}
                    className="text-[11px] text-[#9CA3AF] hover:text-[#E5E7EB] transition-colors"
                  >
                    {mode === 'signup'
                      ? translateTriOrMulti(preferredLanguage, {
                          en: 'Already have an account? Sign in',
                          ar: 'لديك حساب بالفعل؟ تسجيل الدخول',
                          fr: 'Déjà un compte ? Se connecter',
                          es: '¿Ya tienes cuenta? Inicia sesión',
                          de: 'Schon ein Konto? Anmelden',
                          tr: 'Zaten hesabın var mı? Giriş yap',
                        })
                      : translateTriOrMulti(preferredLanguage, {
                          en: 'New to SkillQuest? Create an account',
                          ar: 'مستخدم جديد؟ أنشئ حسابك الآن',
                          fr: 'Nouveau sur SkillQuest ? Créer un compte',
                          es: '¿Nuevo en SkillQuest? Crea una cuenta',
                          de: 'Neu bei SkillQuest? Konto erstellen',
                          tr: 'Yeni misin? Hesap oluştur',
                        })}
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3.5 pt-3 border-t border-white/10">
                {mode === 'signup' && (
                  <div className="space-y-1">
                    <label htmlFor="sq-auth-fullname" className="block text-xs font-medium text-[#D1D5DB]">
                      {translateTriOrMulti(preferredLanguage, {
                        en: 'Full name',
                        ar: 'الاسم الكامل',
                        fr: 'Nom complet',
                        es: 'Nombre completo',
                        de: 'Vollständiger Name',
                        tr: 'Ad Soyad',
                      })}
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#9CA3AF] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="sq-auth-fullname"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={translateTriOrMulti(preferredLanguage, {
                          en: 'Your full name',
                          ar: 'الاسم الكامل',
                          fr: 'Votre nom complet',
                          es: 'Tu nombre completo',
                          de: 'Dein vollständiger Name',
                          tr: 'Adınız ve soyadınız',
                        })}
                        className="w-full min-h-[42px] ps-10 pe-3.5 rounded-xl border border-[#8B5CF6]/30 bg-[#0D1322] text-sm text-[#F3F4F6]"
                      />
                    </div>
                  </div>
                )}

                {(mode === 'login' || mode === 'signup' || mode === 'forgot') && (
                  <div className="space-y-1">
                    <label htmlFor="sq-auth-email" className="block text-xs font-medium text-[#D1D5DB]">
                      {translateTriOrMulti(preferredLanguage, {
                        en: 'Email address',
                        ar: 'البريد الإلكتروني',
                        fr: 'Adresse e-mail',
                        es: 'Correo electrónico',
                        de: 'E-Mail-Adresse',
                        tr: 'E-posta adresi',
                      })}
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#9CA3AF] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="sq-auth-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full min-h-[42px] ps-10 pe-3.5 rounded-xl border border-[#8B5CF6]/30 bg-[#0D1322] text-sm text-[#F3F4F6]"
                      />
                    </div>
                  </div>
                )}

                {(mode === 'login' || mode === 'signup' || mode === 'recovery') && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="sq-auth-password" className="block text-xs font-medium text-[#D1D5DB]">
                        {mode === 'recovery'
                          ? translateTriOrMulti(preferredLanguage, {
                              en: 'New password',
                              ar: 'كلمة المرور الجديدة',
                              fr: 'Nouveau mot de passe',
                              es: 'Nueva contraseña',
                              de: 'Neues Passwort',
                              tr: 'Yeni şifre',
                            })
                          : translateTriOrMulti(preferredLanguage, {
                              en: 'Password',
                              ar: 'كلمة المرور',
                              fr: 'Mot de passe',
                              es: 'Contraseña',
                              de: 'Passwort',
                              tr: 'Şifre',
                            })}
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchMode('forgot')}
                          className="text-xs text-[#A78BFA] hover:text-[#C4B5FD]"
                        >
                          {translateTriOrMulti(preferredLanguage, {
                            en: 'Forgot password?',
                            ar: 'نسيت كلمة المرور؟',
                            fr: 'Mot de passe oublié ?',
                            es: '¿Olvidaste tu contraseña?',
                            de: 'Passwort vergessen?',
                            tr: 'Şifremi unuttum?',
                          })}
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#9CA3AF] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="sq-auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={mode === 'login' ? 1 : 6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full min-h-[42px] ps-10 pe-10 rounded-xl border border-[#8B5CF6]/30 bg-[#0D1322] text-sm text-[#F3F4F6]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute end-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#9CA3AF]"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'recovery' && (
                  <div className="space-y-1">
                    <label htmlFor="sq-auth-confirm-password" className="block text-xs font-medium text-[#D1D5DB]">
                      {translateTriOrMulti(preferredLanguage, {
                        en: 'Confirm password',
                        ar: 'تأكيد كلمة المرور',
                        fr: 'Confirmer le mot de passe',
                        es: 'Confirmar contraseña',
                        de: 'Passwort bestätigen',
                        tr: 'Şifreyi onayla',
                      })}
                    </label>
                    <input
                      id="sq-auth-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#8B5CF6]/30 bg-[#0D1322] text-sm text-[#F3F4F6]"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="sq-btn-primary w-full min-h-[44px] px-5 py-2 rounded-full font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>
                      {mode === 'login'
                        ? translateTriOrMulti(preferredLanguage, {
                            en: 'Log in',
                            ar: 'تسجيل الدخول',
                            fr: 'Connexion',
                            es: 'Iniciar sesión',
                            de: 'Anmelden',
                            tr: 'Giriş Yap',
                          })
                        : mode === 'signup'
                          ? translateTriOrMulti(preferredLanguage, {
                              en: 'Create Account',
                              ar: 'إنشاء حساب',
                              fr: 'Créer un compte',
                              es: 'Crear cuenta',
                              de: 'Konto erstellen',
                              tr: 'Hesap Oluştur',
                            })
                          : mode === 'forgot'
                            ? translateTriOrMulti(preferredLanguage, {
                                en: 'Send Reset Link',
                                ar: 'إرسال رابط الاستعادة',
                                fr: 'Envoyer le lien',
                                es: 'Enviar enlace',
                                de: 'Link senden',
                                tr: 'Sıfırlama bağlantısı gönder',
                              })
                            : translateTriOrMulti(preferredLanguage, {
                                en: 'Update Password',
                                ar: 'تحديث كلمة المرور',
                                fr: 'Mettre à jour',
                                es: 'Actualizar contraseña',
                                de: 'Passwort ändern',
                                tr: 'Şifreyi Güncelle',
                              })}
                    </span>
                  )}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
