import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Clock,
  Copy,
  Crown,
  Gift,
  Lock,
  Pickaxe,
  Sparkles,
} from '@/src/components/ui/lucideIcons';
import { AISTUDIO_ASSET_PATHS } from '../components/ui/AssetKitPrimitives';
import { SectionBackdrop } from '../components/ui/SectionBackdrop';
import { MINING_CYCLE_MS, useSkillQuest } from '../context/SkillQuestContext';
import { translateTriOrMulti } from '../lib/languages';
import { buildPiNetProfileUrl, copyTextSafely } from '../lib/shareLinks';
import { SUBSCRIPTION_PLANS } from '../lib/subscriptions';
import { PiSignInButton, usePiUser } from '../pi/PiAuth';
import type {
  LearningLanguage,
  SubscriptionTierId,
  WalletTransactionType,
} from '../types/skillquest';

type WalletTab = 'deposit' | 'withdraw';

function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function WalletPage() {
  const {
    profile,
    preferredLanguage,
    selectedWalletTab,
    setSelectedWalletTab,
    activeSubscription,
    effectiveSubscriptionTier,
    isSubscribed,
    miningYieldBreakdown,
    isMiningActive,
    isMiningReadyToClaim,
    miningTimeRemainingMs,
    startMiningSession,
    claimDailyMining,
    activateSubscriptionTier,
    cancelMonthlySubscription,
    setDailyCheckInModalOpen,
    showToast,
  } = useSkillQuest();

  const {
    user: piUser,
    paymentBusy,
    isSandboxMode,
    startPiPayment,
  } = usePiUser();

  const t = <T,>(map: Record<LearningLanguage, T>): T =>
    translateTriOrMulti(preferredLanguage, map);
  const isRtl = preferredLanguage === 'ar';

  const piUnit = isSandboxMode ? 'Test-π' : 'π';
  const piName = isSandboxMode ? 'Test-Pi' : 'Pi';

  const [activeTab, setActiveTab] = useState<WalletTab>(() =>
    selectedWalletTab === 'withdraw' ? 'withdraw' : 'deposit'
  );
  const [busyTierId, setBusyTierId] = useState<Exclude<SubscriptionTierId, 'free'> | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    setActiveTab(selectedWalletTab === 'withdraw' ? 'withdraw' : 'deposit');
  }, [selectedWalletTab]);

  useEffect(() => {
    if (!isMiningActive) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isMiningActive]);

  const liveMiningRemainingMs = useMemo(() => {
    if (!isMiningActive) return miningTimeRemainingMs;
    const endsAt = Date.parse(profile.miningSessionEndsAt || '');
    return Number.isFinite(endsAt) ? Math.max(0, endsAt - nowTick) : miningTimeRemainingMs;
  }, [isMiningActive, miningTimeRemainingMs, nowTick, profile.miningSessionEndsAt]);

  const piBalance = profile.testPiBalance ?? 0;
  const sqtBalance = profile.skillTokens ?? 0;
  const walletHistory = profile.walletHistory ?? [];
  const pinetUrl = buildPiNetProfileUrl(profile.handle);

  const defaultRecipientLabel = piUser?.username
    ? `@${piUser.username}`
    : profile.piWalletAddress || profile.handle || '@pioneer';

  const subscriptionRemainingDays = useMemo(() => {
    if (!activeSubscription) return 0;
    const ms = Date.parse(activeSubscription.expiresAt) - Date.now();
    return Math.max(1, Math.ceil(ms / (1000 * 60 * 60 * 24)));
  }, [activeSubscription]);

  const handleSubscribeTierViaPiSdk = async (
    tierId: Exclude<SubscriptionTierId, 'free'>
  ) => {
    const plan = SUBSCRIPTION_PLANS.find((p) => p.id === tierId);
    if (!plan) return;
    setStatusFeedback(null);
    setBusyTierId(tierId);
    try {
      const planTitle = plan.titles[preferredLanguage] || plan.titles.en;
      const res = await startPiPayment({
        amount: plan.pricePi,
        memo: `${planTitle} (${plan.pricePi} ${piName})`,
        benefit: 'monthly_subscription',
        metadata: { tierId },
      });

      if (!res.success) {
        setStatusFeedback(
          res.error ||
            t({
              en: `Direct ${piName} payment requires Pi Browser.`,
              ar: `يتطلب الدفع المباشر فتح التطبيق داخل متصفح Pi Browser لإتمام العملية.`,
              fr: `Le paiement direct requiert Pi Browser.`,
              es: `El pago directo requiere Pi Browser.`,
              de: `Direktzahlung erfordert den Pi Browser.`,
              tr: `Doğrudan ödeme için Pi Browser gereklidir.`,
            })
        );
        return;
      }

      activateSubscriptionTier(tierId, 'pi_sdk', res.paymentId);
    } finally {
      setBusyTierId(null);
    }
  };

  const formatTxLabel = (type: WalletTransactionType) => {
    switch (type) {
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
                      en: 'Sign in with Pi to sync wallet',
                      ar: 'سجّل بـ Pi لمزامنة المحفظة تلقائياً',
                      fr: 'Connectez Pi pour synchroniser',
                      es: 'Inicia sesión con Pi para sincronizar',
                      de: 'Mit Pi anmelden zum Synchronisieren',
                      tr: 'Senkronizasyon için Pi ile giriş yap',
                    })}
              </span>
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F3F4F6]">
              {t({
                en: `${piName} Wallet & Micro-Subscriptions`,
                ar: `محفظة ${piName} وباقات الاشتراك`,
                fr: `Portefeuille ${piName} & Abonnements`,
                es: `Billetera ${piName} y Planes Mensuales`,
                de: `${piName}-Wallet & Monatspläne`,
                tr: `${piName} Cüzdanı ve Abonelik Paketleri`,
              })}
            </h1>
            <p className="text-sm text-[#D1D5DB] leading-relaxed">
              {t({
                en: `Direct ${piName} subscription payments are live and verified via Pi Network. Wallet deposit & withdrawal transfers are temporarily paused until the developer payout wallet is finalized. Meanwhile, track your 24h sustainable SQT mining anytime.`,
                ar: `الدفع المباشر للاشتراكات عبر ${piName} متاح وشغّال بالكامل. ميزة الإيداع والسحب في المحفظة مقفلة مؤقتاً لحين تجهيز محفظة المطوّر، ويمكنك مواصلة تعدين SQT المستدام كل 24 ساعة.`,
                fr: `Les paiements d’abonnement ${piName} sont actifs. Les dépôts et retraits du portefeuille sont temporairement verrouillés.`,
                es: `Los pagos directos de suscripción con ${piName} están activos. Depósitos y retiros están bloqueados temporalmente.`,
                de: `Direkte ${piName}-Abozahlungen sind aktiv. Ein- und Auszahlungen sind vorübergehend gesperrt.`,
                tr: `Doğrudan ${piName} abonelik ödemeleri aktif. Yatırma ve çekme işlemleri geçici olarak kilitlidir.`,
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

      {/* Primary Balances Row: Pi Wallet + Active 24h Sustainable SQT Reserve */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Pi Wallet Card */}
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
              <div className="flex items-baseline gap-2.5" dir="ltr">
                <span className="font-display text-4xl font-extrabold text-[#F8FAFC] tabular-nums">
                  {piBalance.toFixed(4)}
                </span>
                <span className="font-mono-num text-lg font-bold text-[#FBBF24]">{piUnit}</span>
              </div>
              <p className="text-xs text-[#9CA3AF]">
                {t({
                  en: `Synced with ${defaultRecipientLabel}. Direct Pi subscription payments remain fully enabled.`,
                  ar: `متزامن مع حسابك (${defaultRecipientLabel}). الدفع المباشر للاشتراكات عبر Pi يعمل بالكامل.`,
                  fr: `Synchronisé avec ${defaultRecipientLabel}. Les paiements d’abonnement restent actifs.`,
                  es: `Sincronizado con ${defaultRecipientLabel}. Los pagos de suscripción siguen activos.`,
                  de: `Synchronisiert mit ${defaultRecipientLabel}. Abozahlungen bleiben aktiv.`,
                  tr: `${defaultRecipientLabel} ile senkronize. Doğrudan abonelik ödemeleri aktif.`,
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

          <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#CBD5E1] font-mono-num" dir="ltr">
              {t({
                en: 'Linked Account:',
                ar: 'الحساب المرتبط:',
                fr: 'Compte lié :',
                es: 'Cuenta vinculada:',
                de: 'Verknüpftes Konto:',
                tr: 'Bağlı Hesap:',
              })}{' '}
              <strong className="text-[#FDE68A]">{defaultRecipientLabel}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-400/35 bg-amber-500/10 text-[11px] font-semibold text-amber-200">
              <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>
                {t({
                  en: 'Wallet transfers paused',
                  ar: 'الإيداع والسحب مقفل مؤقتاً',
                  fr: 'Transferts en pause',
                  es: 'Transferencias pausadas',
                  de: 'Transfers pausiert',
                  tr: 'Transferler duraklatıldı',
                })}
              </span>
            </span>
          </div>
        </section>

        {/* Sustainable 24h SQT Mining Card */}
        <section className="lg:col-span-5 rounded-2xl border border-[#38BDF8]/30 bg-[#0A1024] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-mono-num text-[#7DD3FC] flex items-center gap-1.5">
                <Pickaxe className="w-3.5 h-3.5 text-[#A78BFA]" aria-hidden="true" />
                <span>
                  {t({
                    en: 'SQT Token · Sustainable 24h Mining',
                    ar: 'توكن SQT · تعدين مستدام كل 24 ساعة',
                    fr: 'SQT · Minage durable 24h',
                    es: 'SQT · Minería sostenible 24h',
                    de: 'SQT · Nachhaltiges 24h-Mining',
                    tr: 'SQT · 24s Sürdürülebilir Madencilik',
                  })}
                </span>
              </p>
              <div className="flex items-baseline gap-2" dir="ltr">
                <span className="font-display text-3xl sm:text-4xl font-extrabold text-[#BAE6FD] tabular-nums">
                  {sqtBalance.toFixed(4)}
                </span>
                <span className="font-mono-num text-base font-bold text-[#38BDF8]">SQT</span>
              </div>
            </div>

            <div className="w-16 h-16 rounded-2xl border border-[#38BDF8]/35 bg-[#121636]/80 flex items-center justify-center shrink-0">
              <img
                src={AISTUDIO_ASSET_PATHS.miningCrystalsLg}
                alt=""
                aria-hidden="true"
                className="w-12 h-12 object-contain drop-shadow-[0_4px_14px_rgba(139,92,246,0.5)]"
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#8B5CF6]/35 bg-[#0D142B] px-3.5 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#CBD5E1] font-medium">
                {t({
                  en: '24h Cycle Yield:',
                  ar: 'عائد دورة 24 ساعة:',
                  fr: 'Rendement 24h :',
                  es: 'Rendimiento 24h:',
                  de: '24h-Ertrag:',
                  tr: '24s Verim:',
                })}
              </span>
              <span className="font-mono-num font-bold text-[#B6F36A]" dir="ltr">
                +{miningYieldBreakdown.total.toFixed(4)} SQT
              </span>
            </div>

            {isMiningReadyToClaim ? (
              <button
                type="button"
                onClick={() => claimDailyMining()}
                className="sq-btn-lime w-full min-h-[38px] rounded-xl text-xs font-extrabold"
              >
                {t({
                  en: `Claim +${miningYieldBreakdown.total.toFixed(4)} SQT Now`,
                  ar: `استلام +${miningYieldBreakdown.total.toFixed(4)} SQT الآن`,
                  fr: `Réclamer +${miningYieldBreakdown.total.toFixed(4)} SQT`,
                  es: `Reclamar +${miningYieldBreakdown.total.toFixed(4)} SQT`,
                  de: `+${miningYieldBreakdown.total.toFixed(4)} SQT einsammeln`,
                  tr: `Şimdi +${miningYieldBreakdown.total.toFixed(4)} SQT Topla`,
                })}
              </button>
            ) : isMiningActive ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#7DD3FC]">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 animate-pulse" aria-hidden="true" />
                    {t({
                      en: '24h session active',
                      ar: 'جلسة التعدين جارية',
                      fr: 'Session 24h active',
                      es: 'Sesión 24h activa',
                      de: '24h-Sitzung aktiv',
                      tr: '24 saatlik oturum aktif',
                    })}
                  </span>
                  <span className="font-mono-num tabular-nums" dir="ltr">
                    {formatCountdown(liveMiningRemainingMs)}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] to-[#8B5CF6]"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(4, Math.round(((MINING_CYCLE_MS - liveMiningRemainingMs) / MINING_CYCLE_MS) * 100))
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={startMiningSession}
                className="w-full min-h-[38px] rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#38BDF8] hover:brightness-110 text-white text-xs font-extrabold transition-all"
              >
                {t({
                  en: 'Start Sustainable 24h Mining',
                  ar: 'ابدأ تعدين 24 ساعة المستدام',
                  fr: 'Démarrer le minage 24h',
                  es: 'Iniciar minería 24h',
                  de: '24h-Mining starten',
                  tr: '24s Madenciliği Başlat',
                })}
              </button>
            )}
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

      {/* Main Workspace: Real Pi Deposit / Withdraw + 3 Micro-Subscription Tiers */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Pi Deposit & Withdraw Panel */}
        <section className="xl:col-span-5 rounded-2xl border border-white/12 bg-[#0A1024] p-5 sm:p-6 space-y-5">
          <div className="border-b border-white/10 pb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#F3F4F6] flex items-center gap-2">
                <span>
                  {t({
                    en: `${piName} Deposit & Withdraw`,
                    ar: `إيداع وسحب ${piName}`,
                    fr: `Dépôt & Retrait ${piName}`,
                    es: `Depósito y Retiro ${piName}`,
                    de: `${piName}-Einzahlung & Auszahlung`,
                    tr: `${piName} Yatırma ve Çekme`,
                  })}
                </span>
              </h2>
              <p className="text-xs text-[#9CA3AF] mt-0.5">
                {t({
                  en: 'Temporarily paused until the developer payout wallet is ready.',
                  ar: 'متوقفة مؤقتاً لحين تجهيز محفظة المطوّر؛ الدفع المباشر للاشتراكات متاح.',
                  fr: 'Temporairement en pause jusqu’à la configuration du portefeuille développeur.',
                  es: 'Pausado temporalmente hasta finalizar la billetera del desarrollador.',
                  de: 'Vorübergehend pausiert bis zur Einrichtung der Entwickler-Wallet.',
                  tr: 'Geliştirici cüzdanı hazırlanana kadar geçici olarak duraklatıldı.',
                })}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-200 shrink-0">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {t({
                  en: 'Locked',
                  ar: 'مقفل مؤقتاً',
                  fr: 'Verrouillé',
                  es: 'Bloqueado',
                  de: 'Gesperrt',
                  tr: 'Kilitli',
                })}
              </span>
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Pi wallet operations"
            className="grid grid-cols-2 gap-2 p-1 rounded-2xl border border-white/10 bg-[#070B18]"
          >
            {(
              [
                {
                  id: 'deposit' as const,
                  label: t({
                    en: `Deposit ${piUnit}`,
                    ar: `إيداع ${piUnit}`,
                    fr: `Dépôt ${piUnit}`,
                    es: `Depósito ${piUnit}`,
                    de: `Einzahlung ${piUnit}`,
                    tr: `Yatır ${piUnit}`,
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
                      ? 'bg-amber-500/15 text-[#FDE68A] border border-amber-400/45'
                      : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                  <Lock className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-amber-400/35 bg-[#12162E]/90 p-5 sm:p-6 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl border border-amber-400/40 bg-amber-500/15 flex items-center justify-center text-amber-300">
              <Lock className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-bold text-[#F8FAFC]">
                {activeTab === 'deposit'
                  ? t({
                      en: `${piName} Wallet Deposits Temporarily Locked`,
                      ar: `إيداع ${piName} في المحفظة مقفل مؤقتاً`,
                      fr: `Dépôts ${piName} temporairement verrouillés`,
                      es: `Depósitos ${piName} bloqueados temporalmente`,
                      de: `${piName}-Einzahlungen vorübergehend gesperrt`,
                      tr: `${piName} Yatırma Geçici Olarak Kilitli`,
                    })
                  : t({
                      en: `${piName} Withdrawals Temporarily Locked`,
                      ar: `سحب ${piName} إلى محفظتك مقفل مؤقتاً`,
                      fr: `Retraits ${piName} temporairement verrouillés`,
                      es: `Retiros ${piName} bloqueados temporalmente`,
                      de: `${piName}-Auszahlungen vorübergehend gesperrt`,
                      tr: `${piName} Çekimleri Geçici Olarak Kilitli`,
                    })}
              </h3>
              <p className="text-xs text-[#CBD5E1] leading-relaxed max-w-sm mx-auto">
                {t({
                  en: 'Wallet transfers are paused temporarily until the developer payout wallet is finalized. Meanwhile, direct Pi subscription payments for Starter (0.0569 π), Growth (0.0921 π), and Pro Live (0.314 π) remain 100% open.',
                  ar: 'خيار الإيداع والسحب مقفل مؤقتاً لحين تجهيز محفظة المطوّر. حالياً يمكنك الاشتراك والدفع مباشرة بالباي للباقات الثلاث (0.0569 / 0.0921 / 0.314 π) بكل سلاسة.',
                  fr: 'Les dépôts et retraits sont en pause en attendant la configuration du portefeuille développeur. Les paiements directs d’abonnement Pi sont actifs.',
                  es: 'Los depósitos y retiros están pausados hasta configurar la billetera del desarrollador. Los pagos directos de suscripción Pi siguen activos.',
                  de: 'Ein- und Auszahlungen sind pausiert, bis die Entwickler-Wallet eingerichtet ist. Direkte Pi-Abozahlungen sind vollständig aktiv.',
                  tr: 'Geliştirici cüzdanı hazırlanana kadar yatırma ve çekme duraklatıldı. Doğrudan Pi abonelik ödemeleri aktiftir.',
                })}
              </p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#8B5CF6]/40 bg-[#0A0F24] px-3.5 py-2 text-[11px] font-semibold text-[#C4B5FD]">
              <Sparkles className="w-3.5 h-3.5 text-[#B6F36A] shrink-0" aria-hidden="true" />
              <span>
                {t({
                  en: 'Choose any plan on the right to pay directly with Pi',
                  ar: 'اختر أي باقة بجانبك للدفع المباشر بالباي الآن',
                  fr: 'Choisissez un forfait ci-contre pour payer avec Pi',
                  es: 'Elige cualquier plan al lado para pagar con Pi',
                  de: 'Wähle nebenan einen Plan zur Direktzahlung mit Pi',
                  tr: 'Pi ile doğrudan ödemek için yandaki bir paketi seçin',
                })}
              </span>
            </div>
          </div>
        </section>

        {/* Right: 3 Micro-Subscription Tiers (0.0569, 0.0921, 0.314 Pi) */}
        <section className="xl:col-span-7 rounded-2xl border border-[#8B5CF6]/45 bg-gradient-to-b from-[#13173A] to-[#0A1024] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
            <div className="space-y-1">
              <p className="text-xs font-mono-num font-bold text-[#B6F36A]">
                {t({
                  en: `30-Day Micro-Plans · ${piName}`,
                  ar: `باقات شهرية مرنة بأجزاء الميكرو · ${piName}`,
                  fr: `Forfaits 30 Jours · ${piName}`,
                  es: `Planes de 30 Días · ${piName}`,
                  de: `30-Tage-Mikropläne · ${piName}`,
                  tr: `30 Günlük Mikro Paketler · ${piName}`,
                })}
              </p>
              <h2 className="font-display text-xl font-extrabold text-[#F8FAFC] flex items-center gap-2">
                <Crown className="w-5 h-5 text-[#FBBF24]" aria-hidden="true" />
                <span>
                  {t({
                    en: 'Unlock Full Curricula, AI Organizer & Live Voice',
                    ar: 'افتح جميع الدورات ومنظّم الذكاء الاصطناعي والصوت الحي',
                    fr: 'Débloquez cours, Assistant IA & Voix Directe',
                    es: 'Desbloquea cursos, Organizador IA y Voz en vivo',
                    de: 'Kurse, KI-Lernplaner & Live-Sprach-KI freischalten',
                    tr: 'Tüm Kursları, YZ Planlayıcıyı ve Canlı Sesi Aç',
                  })}
                </span>
              </h2>
            </div>

            {isSubscribed && activeSubscription && (
              <div className="rounded-xl border border-[#B6F36A]/45 bg-[#B6F36A]/10 px-3 py-2 text-end">
                <p className="text-xs font-bold text-[#B6F36A] uppercase">
                  {effectiveSubscriptionTier === 'pro'
                    ? 'Pro Live Active'
                    : effectiveSubscriptionTier === 'growth'
                      ? 'Growth Active'
                      : 'Starter Active'}
                </p>
                <p className="text-[11px] text-[#E5E7EB] font-mono-num tabular-nums">
                  {subscriptionRemainingDays}{' '}
                  {t({
                    en: 'days left',
                    ar: 'يوم متبقٍ',
                    fr: 'j restants',
                    es: 'días restantes',
                    de: 'Tage übrig',
                    tr: 'gün kaldı',
                  })}
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {SUBSCRIPTION_PLANS.map((plan) => {
              const title = plan.titles[preferredLanguage] || plan.titles.en;
              const tagline = plan.taglines[preferredLanguage] || plan.taglines.en;
              const features = plan.features[preferredLanguage] || plan.features.en;
              const isCurrent = effectiveSubscriptionTier === plan.id;
              const isBusyThis = busyTierId === plan.id;

              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 transition-all ${
                    isCurrent
                      ? 'border-[#B6F36A] bg-[#0F2420]/70 shadow-[0_0_24px_rgba(182,243,106,0.18)]'
                      : plan.id === 'pro'
                        ? 'border-[#F59E0B]/60 bg-[#1B1638]'
                        : plan.popular
                          ? 'border-[#8B5CF6]/70 bg-[#15183C]'
                          : 'border-white/12 bg-[#080D1F]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono-num font-bold uppercase tracking-wider text-[#C4B5FD]">
                        {plan.id === 'pro' ? 'Live Voice' : plan.id === 'growth' ? 'All 10 Tracks' : 'Starter'}
                      </span>
                      {plan.popular && !isCurrent && (
                        <span className="px-2 py-0.5 rounded-full bg-[#8B5CF6]/30 text-[10px] font-bold text-[#EDE9FE]">
                          Popular
                        </span>
                      )}
                      {isCurrent && (
                        <span className="px-2 py-0.5 rounded-full bg-[#B6F36A]/25 text-[10px] font-bold text-[#B6F36A]">
                          Active
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="font-display text-base font-extrabold text-[#F8FAFC]">
                        {title}
                      </h3>
                      <div className="flex items-baseline gap-1.5 mt-1" dir="ltr">
                        <span className="font-display text-2xl font-extrabold text-[#FBBF24] tabular-nums">
                          {plan.pricePi}
                        </span>
                        <span className="font-mono-num text-xs font-bold text-[#FDE68A]">
                          {piUnit} / 30d
                        </span>
                      </div>
                      <p className="text-xs text-[#CBD5E1] mt-1.5 leading-relaxed">
                        {tagline}
                      </p>
                    </div>

                    <ul className="space-y-1.5 text-[11px] text-[#E5E7EB]">
                      {features.map((feat) => (
                        <li key={feat} className="flex items-start gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#B6F36A] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      disabled={paymentBusy || isBusyThis}
                      onClick={() => void handleSubscribeTierViaPiSdk(plan.id)}
                      className={`w-full min-h-[40px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 ${
                        plan.id === 'pro'
                          ? 'bg-gradient-to-r from-[#FBBF24] to-[#F59E0B] text-[#070B18] hover:brightness-110'
                          : 'sq-btn-primary text-white'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {isBusyThis
                          ? t({ en: 'Paying…', ar: 'جارٍ الدفع…', fr: 'Paiement…', es: 'Pagando…', de: 'Zahle…', tr: 'Ödeniyor…' })
                          : isCurrent
                            ? t({ en: 'Extend 30d', ar: 'تمديد 30 يوماً', fr: 'Prolonger 30j', es: 'Extender 30d', de: '30T verlängern', tr: '30g Uzat' })
                            : t({ en: `Pay ${plan.pricePi} ${piUnit}`, ar: `ادفع ${plan.pricePi} ${piUnit}`, fr: `Payer ${plan.pricePi} ${piUnit}`, es: `Pagar ${plan.pricePi} ${piUnit}`, de: `${plan.pricePi} ${piUnit} zahlen`, tr: `${plan.pricePi} ${piUnit} Öde` })}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {isSubscribed && (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={cancelMonthlySubscription}
                className="text-xs text-[#9CA3AF] hover:text-rose-300 transition-colors"
              >
                {t({
                  en: 'Cancel current monthly plan',
                  ar: 'إلغاء الباقة النشطة حالياً',
                  fr: 'Annuler le forfait actuel',
                  es: 'Cancelar plan actual',
                  de: 'Aktuellen Plan kündigen',
                  tr: 'Mevcut planı iptal et',
                })}
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Wallet Transaction Ledger */}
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
                en: 'Activate one of the Pi micro-plans above to view your verified transaction ledger here.',
                ar: 'فعّل إحدى باقات الباي من الأعلى لتظهر معاملاتك الموثقة هنا.',
                fr: 'Activez un forfait ci-dessus pour consulter votre historique vérifié.',
                es: 'Activa uno de los planes de arriba para ver tu historial verificado.',
                de: 'Aktiviere oben einen Plan, um deine verifizierte Übersicht zu sehen.',
                tr: 'Doğrulanmış işlem geçmişinizi görmek için yukarıdan bir paket etkinleştirin.',
              })}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/10 max-h-80 overflow-y-auto pe-1">
            {walletHistory.slice(0, 20).map((tx) => {
              const isCredit = tx.type === 'deposit' || tx.type === 'refund';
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
                    dir="ltr"
                    className={`font-mono-num font-bold tabular-nums shrink-0 ${
                      isCredit ? 'text-[#B6F36A]' : 'text-[#FBBF24]'
                    }`}
                  >
                    {isCredit ? '+' : '-'}
                    {Number(tx.amountPi).toFixed(4)} {piUnit}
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
