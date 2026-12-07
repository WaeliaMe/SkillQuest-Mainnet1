import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  Gift,
  Lock,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  Tv,
  Wallet,
} from '@/src/components/ui/lucideIcons';
import { AISTUDIO_ASSET_PATHS } from '../components/ui/AssetKitPrimitives';
import { SectionBackdrop } from '../components/ui/SectionBackdrop';
import {
  MONTHLY_SUBSCRIPTION_PRICE_PI,
  useSkillQuest,
} from '../context/SkillQuestContext';
import { translateTriOrMulti } from '../lib/languages';
import { buildPiNetProfileUrl, copyTextSafely } from '../lib/shareLinks';
import { PiSignInButton, usePiUser } from '../pi/PiAuth';
import type { LearningLanguage, WalletTransactionType } from '../types/skillquest';

type WalletTab = 'entry' | 'deposit' | 'withdraw';

export function WalletPage() {
  const {
    profile,
    preferredLanguage,
    selectedWalletTab,
    setSelectedWalletTab,
    activeSubscription,
    isProSubscribed,
    savePiWalletAddress,
    depositTestPi,
    withdrawTestPi,
    activateMonthlySubscription,
    cancelMonthlySubscription,
    setDailyCheckInModalOpen,
    showToast,
  } = useSkillQuest();

  const {
    user: piUser,
    paymentBusy,
    isSandboxMode,
    signIn: piSignIn,
    startPiPayment,
  } = usePiUser();

  const t = <T,>(map: Record<LearningLanguage, T>): T =>
    translateTriOrMulti(preferredLanguage, map);
  const isRtl = preferredLanguage === 'ar';

  const piUnit = isSandboxMode ? 'Test-π' : 'π';
  const piName = isSandboxMode ? 'Test-Pi' : 'Pi';
  const [activeTab, setActiveTab] = useState<WalletTab>(() =>
    !isSandboxMode && selectedWalletTab === 'entry' ? 'deposit' : selectedWalletTab
  );
  const [entryAmount, setEntryAmount] = useState('10');
  const [entryNote, setEntryNote] = useState('');
  const [depositAmount, setDepositAmount] = useState('5');
  const [depositNote, setDepositNote] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('2');
  const [withdrawAddress, setWithdrawAddress] = useState(
    () => profile.piWalletAddress || (piUser ? `@${piUser.username}` : '')
  );
  const [withdrawNote, setWithdrawNote] = useState('');
  const [savedAddressInput, setSavedAddressInput] = useState(
    () => profile.piWalletAddress || ''
  );
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(!isSandboxMode && selectedWalletTab === 'entry' ? 'deposit' : selectedWalletTab);
  }, [isSandboxMode, selectedWalletTab]);

  useEffect(() => {
    if (!withdrawAddress && (profile.piWalletAddress || piUser?.username)) {
      setWithdrawAddress(profile.piWalletAddress || `@${piUser?.username}`);
    }
  }, [piUser?.username, profile.piWalletAddress, withdrawAddress]);

  const testPiBalance = profile.testPiBalance ?? 0;
  const sqtBalance = profile.skillTokens ?? 0;
  const walletHistory = profile.walletHistory ?? [];
  const pinetUrl = buildPiNetProfileUrl(profile.handle);

  const subscriptionRemainingDays = useMemo(() => {
    if (!activeSubscription) return 0;
    const ms = Date.parse(activeSubscription.expiresAt) - Date.now();
    return Math.max(1, Math.ceil(ms / (1000 * 60 * 60 * 24)));
  }, [activeSubscription]);

  const handleManualEntry = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusFeedback(null);
    const parsed = Number(entryAmount);
    const ok = depositTestPi(parsed, 'manual_entry', entryNote);
    if (ok) {
      setEntryNote('');
    }
  };

  const handlePiSdkDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusFeedback(null);
    const parsed = Number(depositAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setStatusFeedback(
        t({
          en: `Enter a valid ${piName} deposit amount.`,
          ar: `أدخل مبلغ إيداع ${piName} صالحاً.`,
          fr: `Saisissez un montant de dépôt ${piName} valide.`,
          es: `Ingresa un monto de depósito ${piName} válido.`,
          de: `Gib einen gültigen ${piName}-Einzahlungsbetrag ein.`,
          tr: `Geçerli bir ${piName} yatırma tutarı girin.`,
        })
      );
      return;
    }

    const memo =
      depositNote.trim() || `SkillQuest Wallet Deposit (${parsed} ${piName})`;
    const res = await startPiPayment({
      amount: Math.round(parsed * 10000) / 10000,
      memo,
      benefit: 'wallet_deposit',
    });

    if (!res.success) {
      setStatusFeedback(
        res.error ||
          t({
            en: `${piName} deposit could not complete. Open SkillQuest inside Pi Browser.`,
            ar: `تعذر إكمال الإيداع المباشر. افتح التطبيق داخل Pi Browser لإتمام الدفع بـ ${piName}.`,
            fr: `Le dépôt ${piName} n’a pas abouti. Ouvrez Pi Browser.`,
            es: `El depósito ${piName} no se completó. Usa Pi Browser.`,
            de: `${piName}-Einzahlung nicht abgeschlossen. Nutze den Pi Browser.`,
            tr: `${piName} yatırımı tamamlanamadı. Pi Browser kullanın.`,
          })
      );
      return;
    }

    depositTestPi(parsed, 'pi_sdk', memo, res.paymentId, res.txid);
    setDepositNote('');
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusFeedback(null);
    setSubmittingWithdraw(true);
    try {
      const parsed = Number(withdrawAmount);
      const ok = await withdrawTestPi(parsed, withdrawAddress, withdrawNote);
      if (ok) {
        setWithdrawNote('');
      }
    } finally {
      setSubmittingWithdraw(false);
    }
  };

  const handleSubscribeViaPiSdk = async () => {
    setStatusFeedback(null);
    const res = await startPiPayment({
      amount: MONTHLY_SUBSCRIPTION_PRICE_PI,
      memo: isSandboxMode
        ? 'SkillQuest Pro Monthly Subscription (Test-Pi)'
        : 'SkillQuest Pro Monthly Subscription (Pi)',
      benefit: 'monthly_subscription',
    });

    if (!res.success) {
      setStatusFeedback(
        res.error ||
          t({
            en: `Direct ${piName} payment requires Pi Browser. You can also activate the monthly plan using your wallet balance.`,
            ar: `يتطلب الدفع المباشر فتح التطبيق في Pi Browser. يمكنك أيضاً التفعيل مباشرة من رصيد محفظتك.`,
            fr: `Le paiement direct requiert Pi Browser. Vous pouvez aussi payer avec votre solde.`,
            es: `El pago directo requiere Pi Browser. También puedes pagar con tu saldo.`,
            de: `Direktzahlung erfordert Pi Browser. Alternativ mit Wallet-Guthaben zahlen.`,
            tr: `Doğrudan ödeme Pi Browser gerektirir. Cüzdan bakiyesiyle de ödeyebilirsiniz.`,
          })
      );
      return;
    }

    activateMonthlySubscription('pi_sdk', res.paymentId);
  };

  const formatTxLabel = (type: WalletTransactionType) => {
    switch (type) {
      case 'entry':
        return t({
          en: 'Entry',
          ar: 'إدخال',
          fr: 'Entrée',
          es: 'Ingreso',
          de: 'Einbuchung',
          tr: 'Giriş',
        });
      case 'deposit':
        return t({
          en: 'Deposit',
          ar: 'إيداع',
          fr: 'Dépôt',
          es: 'Depósito',
          de: 'Einzahlung',
          tr: 'Yatırma',
        });
      case 'withdraw':
        return t({
          en: 'Withdraw',
          ar: 'سحب',
          fr: 'Retrait',
          es: 'Retiro',
          de: 'Auszahlung',
          tr: 'Çekim',
        });
      case 'subscription':
        return t({
          en: 'Monthly Plan',
          ar: 'اشتراك شهري',
          fr: 'Abonnement',
          es: 'Suscripción',
          de: 'Monatsabo',
          tr: 'Aylık Plan',
        });
      case 'refund':
        return t({
          en: 'Refund',
          ar: 'استرداد',
          fr: 'Remboursement',
          es: 'Reembolso',
          de: 'Rückerstattung',
          tr: 'İade',
        });
    }
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="max-w-7xl mx-auto px-4 md:px-6 lg:px-8 py-6 md:py-8 space-y-6">
      {/* Header Banner */}
      <section className="relative rounded-3xl overflow-hidden border border-white/12 bg-[#080D1F] p-5 sm:p-7">
        <SectionBackdrop section="home" variant="banner" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-mono-num font-semibold text-[#FBBF24] flex flex-wrap items-center gap-2">
              <span>Pi Network</span>
              <span aria-hidden="true">·</span>
              <span>{isSandboxMode ? 'Test-Pi Sandbox' : 'Mainnet Live'}</span>
              <span aria-hidden="true">·</span>
              <span>
                {piUser
                  ? `@${piUser.username}`
                  : t({
                      en: 'Guest Pi Session',
                      ar: 'جلسة غير مرتبطة بعد بـ Pi',
                      fr: 'Session Pi non connectée',
                      es: 'Sesión Pi sin vincular',
                      de: 'Pi noch nicht verbunden',
                      tr: 'Pi oturumu bağlı değil',
                    })}
              </span>
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F3F4F6]">
              {t({
                en: `${piName} Wallet & Monthly Subscription`,
                ar: `محفظة ${piName} والاشتراك الشهري`,
                fr: `Portefeuille ${piName} & Abonnement Mensuel`,
                es: `Billetera ${piName} y Suscripción Mensual`,
                de: `${piName}-Wallet & Monatsabonnement`,
                tr: `${piName} Cüzdanı ve Aylık Abonelik`,
              })}
            </h1>
            <p className="text-sm text-[#D1D5DB] leading-relaxed">
              {t({
                en: `Deposit and withdraw ${piName} via Pi Network, inspect your future SQT token reserve, and unlock monthly Pro features.`,
                ar: `أودِع واسحب ${piName} عبر شبكة Pi، وتابع رصيد توكن SQT المستقبلي (التعدين مغلق حاليًا)، واشترك في الباقة الشهرية لتفعيل المزايا المتقدمة.`,
                fr: `Gérez vos ${piName} via Pi Network, consultez votre réserve SQT future et activez votre abonnement mensuel.`,
                es: `Deposita y retira ${piName} vía Pi Network, revisa tu reserva futura de SQT y activa el plan mensual.`,
                de: `Zahle ${piName} über Pi Network ein und aus, prüfe deine zukünftige SQT-Reserve und aktiviere das Monatsabo.`,
                tr: `Pi Network üzerinden ${piName} yatırın/çekin, gelecekteki SQT bakiyenizi görün ve aylık aboneliği açın.`,
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <PiSignInButton />
            <button
              type="button"
              onClick={() => setDailyCheckInModalOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-white/15 bg-[#0D1326]/90 hover:border-[#38BDF8]/55 text-xs font-semibold text-[#F3F4F6] inline-flex items-center gap-2 transition-colors"
            >
              <Gift className="w-4 h-4 text-[#B6F36A]" aria-hidden="true" />
              <span>
                {t({
                  en: 'Daily Check-In',
                  ar: 'التسجيل اليومي',
                  fr: 'Présence quotidienne',
                  es: 'Registro diario',
                  de: 'Täglicher Check-in',
                  tr: 'Günlük Giriş',
                })}
              </span>
            </button>
          </div>
        </div>
      </section>

      {statusFeedback && (
        <div
          role="status"
          className="rounded-2xl border border-[#F59E0B]/45 bg-[#F59E0B]/10 px-4 py-3 text-xs sm:text-sm text-[#FEF3C7]"
        >
          {statusFeedback}
        </div>
      )}

      {/* Primary Balances Row: Test-Pi Wallet + SQT Future Token */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Test-Pi Wallet Card */}
        <section className="lg:col-span-7 rounded-2xl border border-[#F59E0B]/35 bg-[#0A1024] p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-mono-num uppercase tracking-wider text-[#FBBF24]">
                {t({
                  en: `${piName} Wallet Balance`,
                  ar: `رصيد محفظة ${piName}`,
                  fr: `Solde Portefeuille ${piName}`,
                  es: `Saldo Billetera ${piName}`,
                  de: `${piName}-Wallet-Guthaben`,
                  tr: `${piName} Cüzdan Bakiyesi`,
                })}
              </p>
              <div className="flex items-baseline gap-2.5">
                <span className="font-display text-4xl font-extrabold text-[#F8FAFC] tabular-nums">
                  {testPiBalance.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 4,
                  })}
                </span>
                <span className="font-mono-num text-lg font-bold text-[#FBBF24]">{piUnit}</span>
              </div>
              <p className="text-xs text-[#9CA3AF] tabular-nums">
                {isSandboxMode
                  ? t({
                      en: 'Testnet Sandbox active · Deposits, entries & withdrawals sync to your account',
                      ar: 'وضع Test-Pi Sandbox نشط · الإيداعات والإدخالات والسحوبات تُحفظ وتُزامن مع حسابك',
                      fr: 'Mode Test-Pi Sandbox actif · Transactions synchronisées avec votre compte',
                      es: 'Modo Test-Pi Sandbox activo · Movimientos sincronizados con tu cuenta',
                      de: 'Test-Pi Sandbox aktiv · Transaktionen werden synchronisiert',
                      tr: 'Test-Pi Sandbox etkin · İşlemler hesabınızla senkronize edilir',
                    })
                  : t({
                      en: 'Pi Mainnet Live · Verified Pi Payments & withdrawals sync to your account',
                      ar: 'الشبكة الرئيسية Pi Mainnet نشطة · المدفوعات والسحوبات الحقيقية تُحفظ وتُزامن مع حسابك',
                      fr: 'Pi Mainnet actif · Paiements et retraits Pi vérifiés synchronisés avec votre compte',
                      es: 'Pi Mainnet activo · Pagos y retiros reales sincronizados con tu cuenta',
                      de: 'Pi Mainnet aktiv · Verifizierte Pi-Zahlungen synchronisiert',
                      tr: 'Pi Mainnet etkin · Doğrulanmış Pi ödemeleri hesabınızla senkronize edilir',
                    })}
              </p>
            </div>

            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-[#8B5CF6]/40 bg-[#141738]/80 flex items-center justify-center shrink-0">
              <img
                src={AISTUDIO_ASSET_PATHS.walletPi}
                alt=""
                aria-hidden="true"
                className="w-14 h-14 sm:w-16 sm:h-16 object-contain drop-shadow-[0_6px_16px_rgba(139,92,246,0.5)]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-white/10 space-y-2">
            <label
              htmlFor="sq-pi-wallet-address"
              className="block text-xs font-medium text-[#CBD5E1]"
            >
              {t({
                en: 'Connected Pi Username / Mainnet Wallet Address',
                ar: 'عنوان محفظة Pi أو حساب Pi لحفظه للسحب',
                fr: 'Nom Pi ou adresse wallet enregistrée',
                es: 'Usuario Pi o dirección de billetera guardada',
                de: 'Gespeicherte Pi-Adresse / Wallet',
                tr: 'Kayıtlı Pi Kullanıcı Adı / Cüzdan Adresi',
              })}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="sq-pi-wallet-address"
                type="text"
                dir="ltr"
                value={savedAddressInput}
                onChange={(e) => setSavedAddressInput(e.target.value)}
                placeholder={piUser ? `@${piUser.username}` : '@pioneer or G...'}
                className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-white/15 bg-[#070B18] text-sm font-mono-num text-[#F3F4F6] placeholder:text-[#6B7280]"
              />
              <button
                type="button"
                onClick={() => savePiWalletAddress(savedAddressInput)}
                className="min-h-[42px] px-4 rounded-xl border border-[#F59E0B]/45 bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 text-xs font-bold text-[#FDE68A] whitespace-nowrap transition-colors"
              >
                {t({
                  en: 'Save Address',
                  ar: 'حفظ العنوان',
                  fr: 'Enregistrer',
                  es: 'Guardar',
                  de: 'Speichern',
                  tr: 'Adresi Kaydet',
                })}
              </button>
            </div>
          </div>
        </section>

        {/* Native SQT Token Balance (Mining Locked / Future Balance) */}
        <section className="lg:col-span-5 rounded-2xl border border-[#38BDF8]/30 bg-[#0A1024] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-mono-num text-[#7DD3FC] flex items-center gap-1.5">
                <span>SQT Token</span>
                <span aria-hidden="true">·</span>
                <span>
                  {t({
                    en: 'Future App Reserve',
                    ar: 'رصيد التطبيق المستقبلي',
                    fr: 'Réserve future',
                    es: 'Reserva futura',
                    de: 'Zukünftige Reserve',
                    tr: 'Gelecek Rezerv',
                  })}
                </span>
              </p>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-3xl sm:text-4xl font-extrabold text-[#BAE6FD] tabular-nums">
                  {sqtBalance.toLocaleString()}
                </span>
                <span className="font-mono-num text-base font-bold text-[#38BDF8]">SQT</span>
              </div>
            </div>

            <div className="w-16 h-16 rounded-2xl border border-[#38BDF8]/35 bg-[#121636]/80 flex items-center justify-center shrink-0 relative">
              <img
                src={AISTUDIO_ASSET_PATHS.miningCrystalsLg}
                alt=""
                aria-hidden="true"
                className="w-12 h-12 object-contain drop-shadow-[0_4px_14px_rgba(139,92,246,0.5)]"
              />
              <span className="absolute -bottom-1 -end-1 w-6 h-6 rounded-full border border-amber-400/50 bg-[#0A1024] flex items-center justify-center">
                <Lock className="w-3 h-3 text-amber-300" aria-hidden="true" />
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-amber-400/30 bg-amber-500/8 px-3.5 py-3 space-y-1">
            <p className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {t({
                  en: 'Token Mining Locked — Future Roadmap',
                  ar: 'خيار تعدين التوكن مغلق حاليًا · مخصص للمستقبل',
                  fr: 'Minage verrouillé pour le moment — Fonction future',
                  es: 'Minería bloqueada por ahora — Función futura',
                  de: 'Token-Mining derzeit gesperrt — Zukunfts-Feature',
                  tr: 'Token madenciliği şu an kilitli — Gelecek özellik',
                })}
              </span>
            </p>
            <p className="text-xs text-[#CBD5E1] leading-relaxed">
              {t({
                en: 'Your SQT balance is safely preserved in your wallet and will unlock once on-app token mining launches.',
                ar: 'يتم عرض رصيد توكن SQT الخاص بالتطبيق هنا وحفظه في محفظتك بشكل دائم، وسيُفتح خيار التعدين في التحديث القادم.',
                fr: 'Votre solde SQT reste conservé dans votre portefeuille pour le lancement du minage.',
                es: 'Tu saldo SQT permanece guardado de forma segura hasta el lanzamiento oficial de la minería.',
                de: 'Dein SQT-Bestand bleibt sicher gespeichert, bis das Mining offiziell startet.',
                tr: 'SQT bakiyeniz madencilik açılana kadar cüzdanınızda güvenle saklanır.',
              })}
            </p>
          </div>

          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 text-xs">
            <span className="text-[#9CA3AF] truncate font-mono-num" dir="ltr">
              {pinetUrl}
            </span>
            <button
              type="button"
              onClick={() => {
                void copyTextSafely(pinetUrl);
                showToast(
                  t({
                    en: 'PiNet link copied',
                    ar: 'تم نسخ رابط PiNet',
                    fr: 'Lien PiNet copié',
                    es: 'Enlace PiNet copiado',
                    de: 'PiNet-Link kopiert',
                    tr: 'PiNet bağlantısı kopyalandı',
                  }),
                  pinetUrl,
                  'success'
                );
              }}
              className="text-xs font-semibold text-[#7DD3FC] hover:text-[#B6F36A] inline-flex items-center gap-1 shrink-0"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {t({
                  en: 'Copy .pinet.',
                  ar: 'نسخ .pinet.',
                  fr: 'Copier',
                  es: 'Copiar',
                  de: 'Kopieren',
                  tr: 'Kopyala',
                })}
              </span>
            </button>
          </div>
        </section>
      </div>

      {/* Main Workspace: Wallet Operations (Enter / Deposit / Withdraw) + Single Monthly Subscription */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Test-Pi Actions Panel */}
        <section className="xl:col-span-7 rounded-2xl border border-white/12 bg-[#0A1024] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#F3F4F6]">
                {t({
                  en: `${piName} Transfers & Operations`,
                  ar: `عمليات محفظة ${piName}`,
                  fr: `Opérations ${piName}`,
                  es: `Operaciones ${piName}`,
                  de: `${piName}-Transaktionen`,
                  tr: `${piName} İşlemleri`,
                })}
              </h2>
              <p className="text-xs text-[#9CA3AF] mt-0.5">
                {isSandboxMode
                  ? t({
                      en: 'Enter Test-Pi directly, deposit via Pi Network, or withdraw to your Testnet wallet.',
                      ar: 'اختر إدخال رصيد Test-Pi، أو الإيداع عبر شبكة Pi، أو السحب إلى عنوان محفظتك.',
                      fr: 'Entrez des Test-Pi, déposez via Pi Network ou retirez vers votre portefeuille.',
                      es: 'Ingresa Test-Pi, deposita vía Pi Network o retira a tu billetera Testnet.',
                      de: 'Test-Pi direkt einbuchen, über Pi Network einzahlen oder auszahlen.',
                      tr: 'Doğrudan Test-Pi girin, Pi Network ile yatırın veya çekim yapın.',
                    })
                  : t({
                      en: 'Deposit real Pi directly via Pi Network Payments or withdraw to your Pi wallet.',
                      ar: 'أودِع Pi حقيقيًا مباشرة عبر مدفوعات شبكة Pi أو اسحب إلى عنوان محفظة Pi الخاصة بك.',
                      fr: 'Déposez de vrais Pi via Pi Network Payments ou retirez vers votre portefeuille Pi.',
                      es: 'Deposita Pi real vía Pi Network Payments o retira a tu billetera Pi.',
                      de: 'Zahle echtes Pi direkt über Pi Network Payments ein oder zahle an deine Pi-Wallet aus.',
                      tr: 'Pi Network Payments ile gerçek Pi yatırın veya Pi cüzdanınıza çekim yapın.',
                    })}
              </p>
            </div>
          </div>

          {/* Wallet Operation Tabs */}
          <div
            role="tablist"
            aria-label="Pi wallet operations"
            className={`grid ${isSandboxMode ? 'grid-cols-3' : 'grid-cols-2'} gap-2 p-1 rounded-2xl border border-white/10 bg-[#070B18]`}
          >
            {(
              [
                ...(isSandboxMode
                  ? [
                      {
                        id: 'entry' as const,
                        label: t({
                          en: 'Enter Test-Pi',
                          ar: 'إدخال',
                          fr: 'Entrer Test-Pi',
                          es: 'Ingresar Test-Pi',
                          de: 'Eingeben',
                          tr: 'Test-Pi Gir',
                        }),
                        Icon: PlusCircle,
                      },
                    ]
                  : []),
                {
                  id: 'deposit' as const,
                  label: t({
                    en: isSandboxMode ? 'Deposit' : 'Deposit Pi',
                    ar: isSandboxMode ? 'إيداع' : 'إيداع Pi',
                    fr: 'Dépôt',
                    es: 'Depósito',
                    de: 'Einzahlung',
                    tr: 'Yatır',
                  }),
                  Icon: ArrowDownLeft,
                },
                {
                  id: 'withdraw' as const,
                  label: t({
                    en: 'Withdraw',
                    ar: `سحب ${piName}`,
                    fr: 'Retrait',
                    es: 'Retirar',
                    de: 'Auszahlen',
                    tr: 'Çekim Yap',
                  }),
                  Icon: ArrowUpRight,
                },
              ]
            ).map(({ id, label, Icon }) => {
              const selected = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setActiveTab(id);
                    setSelectedWalletTab(id);
                  }}
                  className={`min-h-[42px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    selected
                      ? 'bg-[#8B5CF6]/28 text-[#F8FAFC] border border-[#8B5CF6]/55'
                      : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab 1: Direct Enter Test-Pi (Sandbox only) */}
          {isSandboxMode && activeTab === 'entry' && (
            <form onSubmit={handleManualEntry} className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {[5, 10, 25, 50].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setEntryAmount(String(preset))}
                    className={`min-h-[36px] px-3.5 rounded-xl border text-xs font-mono-num font-bold transition-colors ${
                      Number(entryAmount) === preset
                        ? 'border-[#FBBF24] bg-[#F59E0B]/20 text-[#FDE68A]'
                        : 'border-white/12 bg-[#070B18] text-[#CBD5E1] hover:border-[#F59E0B]/45'
                    }`}
                  >
                    +{preset} Test-π
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="sq-entry-amount" className="block text-xs font-medium text-[#CBD5E1]">
                    {t({
                      en: 'Test-Pi Amount to Enter',
                      ar: 'كمية Test-Pi المراد إدخالها',
                      fr: 'Montant Test-Pi à saisir',
                      es: 'Cantidad Test-Pi a ingresar',
                      de: 'Test-Pi-Betrag',
                      tr: 'Girilecek Test-Pi Tutarı',
                    })}
                  </label>
                  <input
                    id="sq-entry-amount"
                    type="number"
                    min="0.1"
                    step="0.1"
                    required
                    value={entryAmount}
                    onChange={(e) => setEntryAmount(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-white/15 bg-[#070B18] text-sm font-mono-num text-[#F3F4F6]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="sq-entry-note" className="block text-xs font-medium text-[#CBD5E1]">
                    {t({
                      en: 'Reference Note (optional)',
                      ar: 'ملاحظة مرجعية (اختياري)',
                      fr: 'Note (optionnel)',
                      es: 'Nota (opcional)',
                      de: 'Notiz (optional)',
                      tr: 'Not (isteğe bağlı)',
                    })}
                  </label>
                  <input
                    id="sq-entry-note"
                    type="text"
                    value={entryNote}
                    onChange={(e) => setEntryNote(e.target.value)}
                    placeholder={t({
                      en: 'e.g. Testnet wallet funding',
                      ar: 'مثال: شحن محفظة الاختبار',
                      fr: 'ex. Fonds Testnet',
                      es: 'ej. Carga Testnet',
                      de: 'z. B. Testnet-Aufladung',
                      tr: 'örn. Testnet yüklemesi',
                    })}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-white/15 bg-[#070B18] text-sm text-[#F3F4F6]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="sq-btn-lime w-full min-h-[46px] px-5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2"
              >
                <PlusCircle className="w-4 h-4" aria-hidden="true" />
                <span>
                  {t({
                    en: `Add ${entryAmount || 0} Test-π to Wallet`,
                    ar: `إدخال ${entryAmount || 0} Test-π إلى المحفظة`,
                    fr: `Ajouter ${entryAmount || 0} Test-π au portefeuille`,
                    es: `Ingresar ${entryAmount || 0} Test-π a la billetera`,
                    de: `${entryAmount || 0} Test-π gutschreiben`,
                    tr: `Cüzdana ${entryAmount || 0} Test-π Ekle`,
                  })}
                </span>
              </button>
            </form>
          )}

          {/* Tab 2: Deposit via Pi Network */}
          {activeTab === 'deposit' && (
            <form onSubmit={(e) => void handlePiSdkDeposit(e)} className="space-y-4">
              <div className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/8 p-3.5 text-xs text-[#FDE68A] leading-relaxed">
                {isSandboxMode
                  ? t({
                      en: 'Executes a verified Test-Pi payment (sandbox: true) with server approval & completion, crediting your wallet immediately.',
                      ar: 'ينفذ عملية إيداع حقيقية عبر بوابة Pi Payments (على وضع Test-Pi) مع موافقة السيرفر وإضافة الرصيد لمحفظتك فور التأكيد.',
                      fr: 'Exécute un paiement Test-Pi vérifié par le serveur et crédite votre portefeuille.',
                      es: 'Ejecuta un pago real Test-Pi verificado en el servidor y acredita tu saldo.',
                      de: 'Führt eine serverseitig bestätigte Test-Pi-Zahlung aus und schreibt das Guthaben gut.',
                      tr: 'Sunucu onaylı gerçek Test-Pi ödemesi gerçekleştirir ve bakiyenizi günceller.',
                    })
                  : t({
                      en: 'Executes a real Pi payment on Pi Mainnet (sandbox: false) with server approval & completion, crediting your wallet immediately.',
                      ar: 'ينفذ عملية دفع وإيداع حقيقية بعملة Pi الأصلية على الشبكة الرئيسية (Mainnet) مع موافقة الخادم وإضافة الرصيد فور التأكيد.',
                      fr: 'Exécute un paiement Pi réel sur Pi Mainnet avec approbation et finalisation serveur.',
                      es: 'Ejecuta un pago real en Pi Mainnet con aprobación y confirmación del servidor.',
                      de: 'Führt eine echte Pi-Zahlung im Pi Mainnet mit Serverbestätigung aus.',
                      tr: 'Pi Mainnet üzerinde sunucu onaylı gerçek Pi ödemesi gerçekleştirir.',
                    })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="sq-deposit-amount" className="block text-xs font-medium text-[#CBD5E1]">
                    {t({
                      en: `Deposit Amount (${piUnit})`,
                      ar: `مبلغ الإيداع (${piUnit})`,
                      fr: `Montant du dépôt (${piUnit})`,
                      es: `Monto del depósito (${piUnit})`,
                      de: `Einzahlungsbetrag (${piUnit})`,
                      tr: `Yatırma Tutarı (${piUnit})`,
                    })}
                  </label>
                  <input
                    id="sq-deposit-amount"
                    type="number"
                    min="0.1"
                    step="0.1"
                    required
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-white/15 bg-[#070B18] text-sm font-mono-num text-[#F3F4F6]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="sq-deposit-note" className="block text-xs font-medium text-[#CBD5E1]">
                    {t({
                      en: 'Payment Memo',
                      ar: 'وصف العملية',
                      fr: 'Mémo du paiement',
                      es: 'Descripción',
                      de: 'Verwendungszweck',
                      tr: 'Ödeme Notu',
                    })}
                  </label>
                  <input
                    id="sq-deposit-note"
                    type="text"
                    value={depositNote}
                    onChange={(e) => setDepositNote(e.target.value)}
                    placeholder={`SkillQuest ${piName} Deposit`}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-white/15 bg-[#070B18] text-sm text-[#F3F4F6]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {!piUser && (
                  <button
                    type="button"
                    onClick={() => void piSignIn()}
                    className="min-h-[46px] px-4 rounded-xl border border-[#F59E0B]/45 bg-[#F59E0B]/15 text-xs font-bold text-[#FDE68A] hover:bg-[#F59E0B]/25 transition-colors"
                  >
                    {t({
                      en: 'Sign in with Pi First',
                      ar: 'تسجيل الدخول بـ Pi أولاً',
                      fr: 'Se connecter avec Pi',
                      es: 'Conectar cuenta Pi',
                      de: 'Mit Pi anmelden',
                      tr: 'Önce Pi ile Giriş Yap',
                    })}
                  </button>
                )}
                <button
                  type="submit"
                  disabled={paymentBusy}
                  className="flex-1 min-h-[46px] px-5 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#070B18] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  <img
                    src={AISTUDIO_ASSET_PATHS.piCoin}
                    alt=""
                    aria-hidden="true"
                    className="w-5 h-5 object-contain shrink-0"
                  />
                  <span>
                    {paymentBusy
                      ? t({
                          en: 'Processing Pi Payment…',
                          ar: 'جارٍ تنفيذ الدفع عبر Pi…',
                          fr: 'Paiement Pi en cours…',
                          es: 'Procesando pago Pi…',
                          de: 'Pi-Zahlung läuft…',
                          tr: 'Pi Ödemesi İşleniyor…',
                        })
                      : t({
                          en: `Deposit ${depositAmount || 0} ${piUnit}`,
                          ar: `إيداع ${depositAmount || 0} ${piUnit}`,
                          fr: `Déposer ${depositAmount || 0} ${piUnit}`,
                          es: `Depositar ${depositAmount || 0} ${piUnit}`,
                          de: `${depositAmount || 0} ${piUnit} einzahlen`,
                          tr: `${depositAmount || 0} ${piUnit} Yatır`,
                        })}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Tab 3: Withdraw Pi */}
          {activeTab === 'withdraw' && (
            <form onSubmit={(e) => void handleWithdrawSubmit(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="sq-withdraw-addr" className="block text-xs font-medium text-[#CBD5E1]">
                  {t({
                    en: 'Recipient Pi Username or Wallet Address',
                    ar: 'اسم مستخدم Pi أو عنوان محفظة Pi المستلمة',
                    fr: 'Destinataire (@utilisateur ou adresse wallet)',
                    es: 'Usuario Pi o dirección de billetera de destino',
                    de: 'Empfänger (Pi-Name oder Wallet-Adresse)',
                    tr: 'Alıcı Pi Kullanıcı Adı veya Cüzdan Adresi',
                  })}
                </label>
                <input
                  id="sq-withdraw-addr"
                  type="text"
                  dir="ltr"
                  required
                  value={withdrawAddress}
                  onChange={(e) => setWithdrawAddress(e.target.value)}
                  placeholder="@pioneer or G..."
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-white/15 bg-[#070B18] text-sm font-mono-num text-[#F3F4F6]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="sq-withdraw-amount" className="text-xs font-medium text-[#CBD5E1]">
                      {t({
                        en: `Amount to Withdraw (${piUnit})`,
                        ar: `مبلغ السحب (${piUnit})`,
                        fr: `Montant à retirer (${piUnit})`,
                        es: `Monto a retirar (${piUnit})`,
                        de: `Auszahlungsbetrag (${piUnit})`,
                        tr: `Çekim Tutarı (${piUnit})`,
                      })}
                    </label>
                    <button
                      type="button"
                      onClick={() => setWithdrawAmount(String(testPiBalance))}
                      className="text-[11px] font-mono-num font-bold text-[#38BDF8] hover:text-[#B6F36A]"
                    >
                      MAX ({testPiBalance})
                    </button>
                  </div>
                  <input
                    id="sq-withdraw-amount"
                    type="number"
                    min="0.1"
                    step="0.1"
                    max={Math.max(0.1, testPiBalance)}
                    required
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-white/15 bg-[#070B18] text-sm font-mono-num text-[#F3F4F6]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="sq-withdraw-note" className="block text-xs font-medium text-[#CBD5E1]">
                    {t({
                      en: 'Note (optional)',
                      ar: 'ملاحظة السحب (اختياري)',
                      fr: 'Note (optionnel)',
                      es: 'Nota (opcional)',
                      de: 'Notiz (optional)',
                      tr: 'Not (isteğe bağlı)',
                    })}
                  </label>
                  <input
                    id="sq-withdraw-note"
                    type="text"
                    value={withdrawNote}
                    onChange={(e) => setWithdrawNote(e.target.value)}
                    placeholder={`${piName} payout`}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-white/15 bg-[#070B18] text-sm text-[#F3F4F6]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingWithdraw || testPiBalance <= 0}
                className="sq-btn-primary w-full min-h-[46px] px-5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                <span>
                  {submittingWithdraw
                    ? t({
                        en: 'Processing Withdrawal…',
                        ar: 'جارٍ تنفيذ السحب…',
                        fr: 'Retrait en cours…',
                        es: 'Procesando retiro…',
                        de: 'Auszahlung läuft…',
                        tr: 'Çekim İşleniyor…',
                      })
                    : t({
                        en: `Withdraw ${withdrawAmount || 0} ${piUnit}`,
                        ar: `سحب ${withdrawAmount || 0} ${piUnit}`,
                        fr: `Retirer ${withdrawAmount || 0} ${piUnit}`,
                        es: `Retirar ${withdrawAmount || 0} ${piUnit}`,
                        de: `${withdrawAmount || 0} ${piUnit} auszahlen`,
                        tr: `${withdrawAmount || 0} ${piUnit} Çek`,
                      })}
                </span>
              </button>
            </form>
          )}
        </section>

        {/* Single Monthly Subscription Plan */}
        <section className="xl:col-span-5 rounded-2xl border border-[#8B5CF6]/45 bg-gradient-to-b from-[#13173A] to-[#0A1024] p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
            <div className="space-y-1">
              <p className="text-xs font-mono-num font-bold text-[#B6F36A]">
                {t({
                  en: `Single Monthly Plan · ${piName}`,
                  ar: `الباقة الشهرية الوحيدة حاليًا · ${piName}`,
                  fr: `Abonnement Mensuel Unique · ${piName}`,
                  es: `Plan Mensual Único · ${piName}`,
                  de: `Einzelnes Monatsabo · ${piName}`,
                  tr: `Tek Aylık Plan · ${piName}`,
                })}
              </p>
              <h2 className="font-display text-xl font-extrabold text-[#F8FAFC] flex items-center gap-2">
                <img
                  src={AISTUDIO_ASSET_PATHS.crown}
                  alt=""
                  aria-hidden="true"
                  className="w-6 h-6 object-contain shrink-0"
                />
                <span>SkillQuest Pro Monthly</span>
              </h2>
            </div>

            <div className="text-end shrink-0">
              <p className="font-display text-2xl font-extrabold text-[#FBBF24] tabular-nums">
                {MONTHLY_SUBSCRIPTION_PRICE_PI} {piUnit}
              </p>
              <p className="text-[11px] text-[#9CA3AF]">
                {t({
                  en: 'per 30 days',
                  ar: 'كل 30 يومًا',
                  fr: 'par 30 jours',
                  es: 'cada 30 días',
                  de: 'pro 30 Tage',
                  tr: '30 günde bir',
                })}
              </p>
            </div>
          </div>

          {isProSubscribed && activeSubscription ? (
            <div className="rounded-xl border border-[#B6F36A]/45 bg-[#B6F36A]/10 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#B6F36A] inline-flex items-center gap-1.5">
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {t({
                      en: 'Subscription Active',
                      ar: 'اشتراكك الشهري نشط الآن',
                      fr: 'Abonnement actif',
                      es: 'Suscripción activa',
                      de: 'Abonnement aktiv',
                      tr: 'Abonelik Aktif',
                    })}
                  </span>
                </span>
                <span className="font-mono-num text-xs text-[#F3F4F6] tabular-nums">
                  {subscriptionRemainingDays}{' '}
                  {t({
                    en: 'days left',
                    ar: 'يومًا متبقيًا',
                    fr: 'j restants',
                    es: 'días restantes',
                    de: 'Tage übrig',
                    tr: 'gün kaldı',
                  })}
                </span>
              </div>
              <p className="text-xs text-[#D1D5DB] font-mono-num tabular-nums">
                {t({
                  en: `Expires: ${new Date(activeSubscription.expiresAt).toLocaleDateString()}`,
                  ar: `ينتهي في: ${new Date(activeSubscription.expiresAt).toLocaleDateString()}`,
                  fr: `Expire le : ${new Date(activeSubscription.expiresAt).toLocaleDateString()}`,
                  es: `Vence: ${new Date(activeSubscription.expiresAt).toLocaleDateString()}`,
                  de: `Läuft ab: ${new Date(activeSubscription.expiresAt).toLocaleDateString()}`,
                  tr: `Bitiş: ${new Date(activeSubscription.expiresAt).toLocaleDateString()}`,
                })}
              </p>
            </div>
          ) : null}

          <ul className="space-y-2.5 text-xs sm:text-sm text-[#E5E7EB]">
            <li className="flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-[#B6F36A] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {t({
                  en: '+25% Bonus XP automatically applied on every lesson and daily check-in',
                  ar: 'زيادة تلقائية +25% في نقاط XP عند إكمال الدروس والتسجيل اليومي',
                  fr: '+25% de bonus XP automatique sur les leçons et présences quotidiennes',
                  es: '+25% de XP extra automático en lecciones y registros diarios',
                  de: '+25% Bonus-XP automatisch bei Lektionen und täglichen Check-ins',
                  tr: 'Her derste ve günlük girişte otomatik +%25 ekstra XP',
                })}
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Tv className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {t({
                  en: 'HD AI visual lesson slides unlocked in the Interactive Teaching Theater',
                  ar: 'توليد شرائح شرح عالية الدقة (HD) في مسرح التعليم والتدريس التفاعلي',
                  fr: 'Diapositives IA haute définition (HD) débloquées dans le studio',
                  es: 'Diapositivas visuales IA en alta definición (HD) desbloqueadas',
                  de: 'HD-KI-Lernfolien im interaktiven Studio freigeschaltet',
                  tr: 'Etkileşimli stüdyoda HD yapay zeka ders slaytları açılır',
                })}
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {t({
                  en: 'Pro Supporter distinction and priority streak shield protection across your profile',
                  ar: 'شارة الداعم المحترف وحماية متقدمة لسلسلة الأيام عبر ملفك الشخصي',
                  fr: 'Statut Pro et protection de série sur votre profil',
                  es: 'Distinción Pro y protección avanzada de racha en tu perfil',
                  de: 'Pro-Status und erweiterter Serienschutz in deinem Profil',
                  tr: 'Profilinizde Pro destekçi rozeti ve seri koruması',
                })}
              </span>
            </li>
          </ul>

          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              disabled={paymentBusy}
              onClick={() => void handleSubscribeViaPiSdk()}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] text-[#070B18] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <img
                src={AISTUDIO_ASSET_PATHS.piCoin}
                alt=""
                aria-hidden="true"
                className="w-5 h-5 object-contain shrink-0"
              />
              <span>
                {isProSubscribed
                  ? t({
                      en: 'Extend +30 Days',
                      ar: 'تمديد +30 يومًا',
                      fr: 'Prolonger +30j',
                      es: 'Extender +30 días',
                      de: '+30 Tage verlängern',
                      tr: '+30 Gün Uzat',
                    })
                  : t({
                      en: 'Subscribe Monthly',
                      ar: 'اشترك الآن',
                      fr: 'S’abonner',
                      es: 'Suscribirse',
                      de: 'Jetzt abonnieren',
                      tr: 'Abone Ol',
                    })}
              </span>
              <span dir="ltr" className="font-mono-num">
                ({MONTHLY_SUBSCRIPTION_PRICE_PI} {piUnit})
              </span>
            </button>

            <button
              type="button"
              onClick={() => activateMonthlySubscription('test_pi_wallet')}
              className="w-full min-h-[44px] px-4 rounded-xl border border-[#B6F36A]/45 bg-[#B6F36A]/12 hover:bg-[#B6F36A]/22 text-xs sm:text-sm font-bold text-[#D9F99D] inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Wallet className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {t({
                  en: 'Pay from Wallet Balance',
                  ar: 'الدفع من رصيد المحفظة',
                  fr: 'Payer avec le solde',
                  es: 'Pagar con saldo',
                  de: 'Mit Wallet bezahlen',
                  tr: 'Cüzdan Bakiyesiyle Öde',
                })}
              </span>
              <span dir="ltr" className="font-mono-num">
                ({MONTHLY_SUBSCRIPTION_PRICE_PI} {piUnit})
              </span>
            </button>

            {isProSubscribed && (
              <button
                type="button"
                onClick={cancelMonthlySubscription}
                className="w-full py-2 text-xs text-[#9CA3AF] hover:text-rose-300 transition-colors"
              >
                {t({
                  en: 'Cancel subscription status',
                  ar: 'إلغاء الاشتراك الشهري',
                  fr: 'Annuler l’abonnement',
                  es: 'Cancelar suscripción',
                  de: 'Abonnement kündigen',
                  tr: 'Aboneliği iptal et',
                })}
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Wallet Transaction Ledger (Full Clean Width — No Ads) */}
      <section className="rounded-2xl border border-white/12 bg-[#0A1024] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-bold text-[#F3F4F6]">
              {t({
                en: `${piName} Wallet History`,
                ar: 'سجل عمليات المحفظة',
                fr: 'Historique du portefeuille',
                es: 'Historial de billetera',
                de: 'Wallet-Verlauf',
                tr: 'Cüzdan İşlem Geçmişi',
              })}
            </h2>
            <span className="font-mono-num text-xs text-[#9CA3AF] tabular-nums">
              {walletHistory.length}{' '}
              {t({
                en: 'records',
                ar: 'عملية',
                fr: 'opérations',
                es: 'registros',
                de: 'Einträge',
                tr: 'kayıt',
              })}
            </span>
          </div>

          {walletHistory.length === 0 ? (
            <div className="py-8 flex flex-col items-center justify-center text-center space-y-2.5">
              <img
                src={AISTUDIO_ASSET_PATHS.docAnalytics}
                alt=""
                aria-hidden="true"
                className="w-16 h-16 object-contain opacity-75 drop-shadow-[0_6px_16px_rgba(139,92,246,0.3)]"
              />
              <p className="text-xs sm:text-sm font-semibold text-[#F3F4F6]">
                {t({
                  en: `No ${piName} transactions yet`,
                  ar: `لا توجد معاملات ${piName} بعد`,
                  fr: `Aucune transaction ${piName} pour le moment`,
                  es: `Aún no hay movimientos de ${piName}`,
                  de: `Noch keine ${piName}-Transaktionen vorhanden`,
                  tr: `Henüz ${piName} işlemi bulunmuyor`,
                })}
              </p>
              <p className="text-xs text-[#9CA3AF] max-w-md">
                {t({
                  en: 'Make a Pi deposit, withdraw, or subscribe above to see your ledger.',
                  ar: 'يمكنك الإيداع أو السحب أو تفعيل الاشتراك الشهري من الأعلى لتظهر هنا.',
                  fr: 'Effectuez un dépôt, un retrait ou un abonnement ci-dessus.',
                  es: 'Deposita, retira o suscríbete arriba para ver tu historial.',
                  de: 'Führe oben eine Einzahlung, Auszahlung oder ein Abo aus.',
                  tr: 'Geçmişi görmek için yukarıdan işlem yapın veya abone olun.',
                })}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/10 max-h-80 overflow-y-auto pe-1">
              {walletHistory.slice(0, 20).map((tx) => {
                const isCredit =
                  tx.type === 'entry' || tx.type === 'deposit' || tx.type === 'refund';
                return (
                  <div
                    key={tx.id}
                    className="py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold text-[#F3F4F6] truncate">{tx.note}</p>
                      <p className="font-mono-num text-[11px] text-[#9CA3AF] truncate tabular-nums">
                        {formatTxLabel(tx.type)}
                        {tx.counterparty ? ` · ${tx.counterparty}` : ''}
                        {' · '}
                        {new Date(tx.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <span
                      className={`font-mono-num font-bold tabular-nums shrink-0 ${
                        isCredit ? 'text-[#B6F36A]' : 'text-[#FBBF24]'
                      }`}
                    >
                      {isCredit ? '+' : '-'}
                      {tx.amountPi} {piUnit}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
      </section>
    </div>
  );
}
