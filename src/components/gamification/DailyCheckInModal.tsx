import React, { useState } from 'react';
import {
  Bell,
  Check,
  Coins,
  Crown,
  Flame,
  Gift,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
  Wallet,
  Wrench,
  X,
} from '@/src/components/ui/lucideIcons';
import { useSkillQuest } from '../../context/SkillQuestContext';
import { getUiCopy, translateDay } from '../../lib/i18n';
import { translateTriOrMulti } from '../../lib/languages';
import { getXpMultiplierForSubscription } from '../../lib/subscriptions';
import { type PiBenefitType, usePiUser } from '../../pi/PiAuth';
import type { LearningLanguage } from '../../types/skillquest';
import { AssetIcon } from '../ui/AssetKitPrimitives';

interface DailyCheckInModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function DailyCheckInModal({ isOpen, onClose }: DailyCheckInModalProps) {
  const {
    profile,
    todayDateKey,
    hasClaimedDailyToday,
    claimDailyReward,
    repairMissedDay,
    claimAdBonusXp,
    remainingDailyAdBonuses,
    preferredLanguage,
    activeSubscription,
    effectiveSubscriptionTier,
    navigate,
    showToast,
  } = useSkillQuest();

  const {
    user: piUser,
    adBusy,
    paymentBusy,
    isSandboxMode,
    piNotifications,
    showRewardedAd,
    startPiPayment,
    signIn: piSignIn,
  } = usePiUser();

  const [repairingIdx, setRepairingIdx] = useState<number | null>(null);
  const [claimingAdBonus, setClaimingAdBonus] = useState(false);
  const [payingBenefit, setPayingBenefit] = useState<PiBenefitType | null>(null);
  const [noticeText, setNoticeText] = useState<string | null>(null);

  if (!isOpen) return null;

  const t = <T,>(map: Record<LearningLanguage, T>): T =>
    translateTriOrMulti(preferredLanguage, map);
  const isRtl = preferredLanguage === 'ar';
  const copy = getUiCopy(preferredLanguage);

  const weeklyDays = profile.weeklyDays;
  const xpMultiplier = getXpMultiplierForSubscription(activeSubscription);
  const baseBonusXp = profile.streakDays >= 6 ? 75 : 35;
  const dailyBonusXp = Math.round(baseBonusXp * xpMultiplier);
  const day7BonusXp = Math.round(75 * xpMultiplier);
  const adBonusXpAmount = Math.round(30 * xpMultiplier);
  const completedDaysCount = weeklyDays.filter(
    (d) => d.completed || d.status === 'claimed' || d.status === 'repaired'
  ).length;

  const tierTag =
    effectiveSubscriptionTier === 'pro'
      ? '+25% PRO LIVE'
      : effectiveSubscriptionTier === 'growth'
        ? '+15% GROWTH'
        : effectiveSubscriptionTier === 'starter'
          ? '+5% STARTER'
          : '';

  const handleWatchAdAndRepair = async (dayIndex: number) => {
    setNoticeText(null);
    setRepairingIdx(dayIndex);
    try {
      const adResult = await showRewardedAd('repair');
      if (!adResult.rewarded || !adResult.adId) {
        setNoticeText(
          adResult.reason ||
            t({
              en: 'Open SkillQuest inside Pi Browser to complete verification and repair this missed day.',
              ar: 'افتح التطبيق داخل متصفح Pi Browser لإتمام التحقق وتعويض هذا اليوم الفائت.',
              fr: 'Ouvrez SkillQuest dans Pi Browser pour valider et réparer ce jour.',
              es: 'Abre SkillQuest en Pi Browser para verificar y reparar este día.',
              de: 'Öffne SkillQuest im Pi Browser, um diesen Tag zu retten.',
              tr: 'Bu günü onarmak için uygulamayı Pi Browser içinde açın.',
            })
        );
        return;
      }
      repairMissedDay(dayIndex, adResult.adId);
    } finally {
      setRepairingIdx(null);
    }
  };

  const handleWatchAdForBonusXp = async () => {
    if (remainingDailyAdBonuses <= 0) return;
    setNoticeText(null);
    setClaimingAdBonus(true);
    try {
      const adResult = await showRewardedAd('bonus_xp');
      if (!adResult.rewarded || !adResult.adId) {
        setNoticeText(
          adResult.reason ||
            t({
              en: 'Open SkillQuest inside Pi Browser to watch a Pi Rewarded Ad for Bonus XP.',
              ar: 'افتح التطبيق داخل Pi Browser لمشاهدة إعلان Pi بمكافأة والحصول على نقاط الخبرة.',
              fr: 'Ouvrez SkillQuest dans Pi Browser pour regarder une annonce Pi récompensée.',
              es: 'Abre SkillQuest en Pi Browser para ver un anuncio Pi con recompensa.',
              de: 'Öffne SkillQuest im Pi Browser, um Pi Rewarded Ads für Bonus-XP anzusehen.',
              tr: 'Bonus XP için uygulamayı Pi Browser içinde açın.',
            })
        );
        return;
      }
      claimAdBonusXp(adResult.adId);
    } finally {
      setClaimingAdBonus(false);
    }
  };

  const handlePiPayment = async (benefit: PiBenefitType, amount: number, memo: string) => {
    setNoticeText(null);
    setPayingBenefit(benefit);
    try {
      const result = await startPiPayment({ amount, memo, benefit });
      if (!result.success) {
        setNoticeText(
          result.error ||
            t({
              en: `${isSandboxMode ? 'Test-Pi' : 'Pi'} payment did not complete.`,
              ar: `لم تكتمل عملية الدفع عبر ${isSandboxMode ? 'Test-Pi' : 'Pi'}.`,
              fr: `Le paiement ${isSandboxMode ? 'Test-Pi' : 'Pi'} n’a pas abouti.`,
              es: `El pago con ${isSandboxMode ? 'Test-Pi' : 'Pi'} no se completó.`,
              de: `${isSandboxMode ? 'Test-Pi' : 'Pi'}-Zahlung wurde nicht abgeschlossen.`,
              tr: `${isSandboxMode ? 'Test-Pi' : 'Pi'} ödemesi tamamlanmadı.`,
            })
        );
        return;
      }
      showToast(
        t({
          en: `${isSandboxMode ? 'Test-Pi' : 'Pi'} Payment Verified`,
          ar: `تم تأكيد الدفع عبر ${isSandboxMode ? 'Test-Pi' : 'Pi'}`,
          fr: `Paiement ${isSandboxMode ? 'Test-Pi' : 'Pi'} vérifié`,
          es: `Pago ${isSandboxMode ? 'Test-Pi' : 'Pi'} verificado`,
          de: `${isSandboxMode ? 'Test-Pi' : 'Pi'}-Zahlung bestätigt`,
          tr: `${isSandboxMode ? 'Test-Pi' : 'Pi'} Ödemesi Onaylandı`,
        }),
        memo,
        'success'
      );
    } finally {
      setPayingBenefit(null);
    }
  };

  const handleOpenWallet = () => {
    onClose();
    navigate('wallet');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-checkin-modal-title"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 bg-black/82 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl rounded-3xl border border-white/12 bg-[#080D1F] p-5 sm:p-8 space-y-6 relative my-auto max-h-[92vh] overflow-y-auto shadow-[0_24px_80px_-15px_rgba(0,0,0,0.95)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border border-[#F59E0B]/40 bg-[#0D1429] flex items-center justify-center shrink-0">
              <AssetIcon name="streak-flame" size="lg" glow="gold" />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="font-mono-num text-[11px] font-semibold text-[#FBBF24] flex flex-wrap items-center gap-2 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                  {profile.streakDays} {copy.common.days}
                </span>
                <span className="text-[#6B7280]" aria-hidden="true">·</span>
                <span className="text-[#CBD5E1]">
                  {completedDaysCount}/7 {copy.common.days}
                </span>
                <span className="text-[#6B7280]" aria-hidden="true">·</span>
                <span className="text-[#7DD3FC]" dir="ltr">
                  {(profile.testPiBalance ?? 0).toFixed(4)} {isSandboxMode ? 'Test-π' : 'π'}
                </span>
                {tierTag && (
                  <>
                    <span className="text-[#6B7280]" aria-hidden="true">·</span>
                    <span className="text-[#B6F36A]">{tierTag}</span>
                  </>
                )}
              </p>
              <h2
                id="daily-checkin-modal-title"
                className="font-display text-xl sm:text-2xl font-extrabold text-[#F8FAFC] truncate"
              >
                {t({
                  en: 'Daily Check-In & Streak Vault',
                  ar: 'بوابة التسجيل اليومي وسلسلة التعلّم',
                  fr: 'Présence Quotidienne & Série',
                  es: 'Registro Diario y Racha',
                  de: 'Täglicher Check-in & Lernserie',
                  tr: 'Günlük Giriş ve Seri Merkezi',
                })}
              </h2>
              <p className="text-xs sm:text-sm text-[#9CA3AF]">
                {t({
                  en: 'Strictly synced to your real calendar: claim today once, and repair any missed past day by watching a verified Pi Ad.',
                  ar: 'متزامن بدقة مع تاريخ اليوم الفعلي: سجّل حضورك مرة واحدة يومياً، وعوّض أي يوم فائت عبر مشاهدة إعلان Pi موثق.',
                  fr: 'Synchronisé sur le calendrier réel : validez une fois par jour et réparez un jour manqué via une annonce Pi.',
                  es: 'Sincronizado con el calendario real: reclama hoy una vez y repara días pasados viendo un anuncio Pi.',
                  de: 'Echtzeit-Kalendersynchronisierung: heute einmal abholen und verpasste Tage per Pi-Ad retten.',
                  tr: 'Gerçek takvimle senkronize: günde bir kez giriş yapın, kaçan günleri Pi Reklamı izleyerek telafi edin.',
                })}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Daily Check-In"
            className="min-w-[40px] min-h-[40px] rounded-xl border border-white/12 bg-[#0D1326] hover:border-white/30 flex items-center justify-center text-[#9CA3AF] hover:text-white shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {noticeText && (
          <div className="rounded-xl border border-[#F59E0B]/45 bg-[#F59E0B]/10 px-4 py-3 text-xs sm:text-sm text-[#FEF3C7]">
            {noticeText}
          </div>
        )}

        {/* Primary Today's Check-In Card */}
        <div className="rounded-2xl border border-[#B6F36A]/35 bg-[#0D152B] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-mono-num font-bold uppercase tracking-wider text-[#B6F36A]">
              {t({
                en: "Today's Attendance Reward",
                ar: 'مكافأة الحضور لليوم',
                fr: 'Récompense du jour',
                es: 'Recompensa de hoy',
                de: 'Heutige Belohnung',
                tr: 'Bugünkü Giriş Ödülü',
              })}
              {tierTag ? ` · ${tierTag}` : ''}
            </p>
            <p className="text-xl sm:text-2xl font-display font-extrabold text-[#F8FAFC] tabular-nums">
              +{dailyBonusXp} {copy.common.xp}
              <span className="text-sm font-normal text-[#CBD5E1] ms-2">
                {profile.streakDays >= 6
                  ? `· ${copy.checkIn.chestReady}`
                  : `· ${t({
                      en: 'Keep your 7-day calendar streak unbroken',
                      ar: 'واصل التسجيل اليومي لفتح مكافأة اليوم السابع',
                      fr: 'Maintenez votre série active sur 7 jours',
                      es: 'Mantén activa tu racha de 7 días',
                      de: 'Halte deine 7-Tage-Serie aufrecht',
                      tr: '7 günlük serini kesintisiz sürdür',
                    })}`}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={claimDailyReward}
              disabled={hasClaimedDailyToday}
              className={`min-h-[48px] px-6 py-3 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-all ${
                hasClaimedDailyToday
                  ? 'bg-[#B6F36A]/15 text-[#B6F36A] border border-[#B6F36A]/45 cursor-default'
                  : 'sq-btn-lime'
              }`}
            >
              {hasClaimedDailyToday ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>
                    {t({
                      en: 'Checked In Today',
                      ar: 'تم التسجيل اليوم',
                      fr: 'Validé aujourd’hui',
                      es: 'Registrado hoy',
                      de: 'Heute eingecheckt',
                      tr: 'Bugün Alındı',
                    })}
                  </span>
                </>
              ) : (
                <>
                  <Gift className="w-4 h-4" />
                  <span>
                    {t({
                      en: `Check In (+${dailyBonusXp} XP)`,
                      ar: `سجّل حضورك (+${dailyBonusXp} XP)`,
                      fr: `Valider (+${dailyBonusXp} XP)`,
                      es: `Registrar (+${dailyBonusXp} XP)`,
                      de: `Einchecken (+${dailyBonusXp} XP)`,
                      tr: `Giriş Yap (+${dailyBonusXp} XP)`,
                    })}
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleWatchAdForBonusXp()}
              disabled={adBusy || claimingAdBonus || remainingDailyAdBonuses <= 0}
              className="min-h-[48px] px-4 py-3 rounded-xl border border-[#8B5CF6]/45 bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 text-xs font-bold text-[#DDD6FE] inline-flex items-center gap-2 transition-colors disabled:opacity-55"
            >
              {claimingAdBonus ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#C4B5FD]" aria-hidden="true" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current text-[#B6F36A]" aria-hidden="true" />
              )}
              <span>
                {remainingDailyAdBonuses > 0
                  ? t({
                      en: `Pi Ad +${adBonusXpAmount} XP (${remainingDailyAdBonuses}/3)`,
                      ar: `إعلان Pi (+${adBonusXpAmount} XP · متبقي ${remainingDailyAdBonuses})`,
                      fr: `Annonce Pi +${adBonusXpAmount} XP (${remainingDailyAdBonuses}/3)`,
                      es: `Anuncio Pi +${adBonusXpAmount} XP (${remainingDailyAdBonuses}/3)`,
                      de: `Pi Ad +${adBonusXpAmount} XP (${remainingDailyAdBonuses}/3)`,
                      tr: `Pi Reklam +${adBonusXpAmount} XP (${remainingDailyAdBonuses}/3)`,
                    })
                  : t({
                      en: 'Ad XP Maxed Today',
                      ar: 'اكتملت مكافآت الإعلانات اليوم',
                      fr: 'Bonus Pi Ad épuisés',
                      es: 'Bonos Pi Ad agotados hoy',
                      de: 'Heutige Ad-XP genutzt',
                      tr: 'Bugünkü Reklam XP Doldu',
                    })}
              </span>
            </button>

            <button
              type="button"
              onClick={handleOpenWallet}
              className="min-h-[48px] px-4 py-3 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 hover:bg-[#F59E0B]/20 text-xs font-bold text-[#FDE68A] inline-flex items-center gap-2 transition-colors"
            >
              <Wallet className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />
              <span>{copy.nav.wallet}</span>
            </button>
          </div>
        </div>

        {/* Calendar-Synced 7-Day Cadence Grid */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="font-display text-base font-bold text-[#F8FAFC]">
              {t({
                en: '7-Day Real Calendar Check-In',
                ar: 'التقويم الأسبوعي الفعلي (7 أيام)',
                fr: 'Calendrier hebdomadaire réel (7 jours)',
                es: 'Calendario semanal real (7 días)',
                de: 'Echter 7-Tage-Kalender',
                tr: '7 Günlük Gerçek Takvim',
              })}
            </h3>
            <span className="font-mono-num text-xs text-[#9CA3AF] tabular-nums">
              {t({
                en: `Repaired: ${profile.repairedDaysCount ?? 0} · Day 7 chest: +${day7BonusXp} XP`,
                ar: `أيام معوّضة: ${profile.repairedDaysCount ?? 0} · مكافأة اليوم السابع: +${day7BonusXp} XP`,
                fr: `Réparés : ${profile.repairedDaysCount ?? 0} · Jour 7 : +${day7BonusXp} XP`,
                es: `Reparados: ${profile.repairedDaysCount ?? 0} · Día 7: +${day7BonusXp} XP`,
                de: `Repariert: ${profile.repairedDaysCount ?? 0} · Tag 7: +${day7BonusXp} XP`,
                tr: `Onarılan: ${profile.repairedDaysCount ?? 0} · 7. Gün: +${day7BonusXp} XP`,
              })}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
            {weeklyDays.map((d, idx) => {
              const isCompleted = d.completed || d.status === 'claimed' || d.status === 'repaired';
              const isMissed =
                !isCompleted &&
                (d.status === 'missed' || (Boolean(d.dateKey) && d.dateKey! < todayDateKey));
              const isTodayTarget =
                !isCompleted &&
                !isMissed &&
                (d.dateKey ? d.dateKey === todayDateKey : false);
              const isRepairingThis = repairingIdx === idx;

              return (
                <div
                  key={d.dateKey || d.day}
                  className={`rounded-2xl border p-3 flex flex-col items-center justify-between gap-2.5 text-center min-h-[144px] ${
                    isCompleted
                      ? 'border-[#B6F36A]/50 bg-[#102124] text-[#F8FAFC]'
                      : isMissed
                        ? 'border-amber-400/50 bg-[#211A0E] text-[#FEF3C7]'
                        : isTodayTarget
                          ? 'border-[#8B5CF6]/70 bg-[#171638] text-[#F8FAFC]'
                          : 'border-white/10 bg-[#0B1122] text-[#9CA3AF]'
                  }`}
                >
                  <div>
                    <p className="font-display text-xs font-bold">
                      {translateDay(d.day, preferredLanguage)}
                    </p>
                    {d.dateKey && (
                      <p className="text-[10px] font-mono-num opacity-65 tabular-nums mt-0.5" dir="ltr">
                        {d.dateKey.slice(5)}
                      </p>
                    )}
                  </div>

                  {isCompleted ? (
                    <div className="w-9 h-9 rounded-full bg-[#B6F36A]/18 border border-[#B6F36A]/60 flex items-center justify-center text-[#B6F36A]">
                      <Check className="w-4 h-4 stroke-[2.5]" />
                    </div>
                  ) : isMissed ? (
                    <div className="w-9 h-9 rounded-full bg-amber-500/20 border border-amber-400/55 flex items-center justify-center text-amber-300">
                      <Wrench className="w-4 h-4" />
                    </div>
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-[#8B5CF6]/20 border border-[#8B5CF6]/45 flex items-center justify-center text-[#C4B5FD]">
                      <Sparkles className="w-4 h-4" />
                    </div>
                  )}

                  {isCompleted ? (
                    <span className="text-[11px] font-mono-num text-[#B6F36A] tabular-nums">
                      {d.minutes}{isRtl ? 'د' : 'm'} · {copy.checkIn.done}
                    </span>
                  ) : isMissed ? (
                    <button
                      type="button"
                      disabled={adBusy || isRepairingThis}
                      onClick={() => void handleWatchAdAndRepair(idx)}
                      className="w-full py-1.5 px-2 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/55 text-[11px] font-bold text-[#FEF3C7] inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-60"
                    >
                      {isRepairingThis ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3 h-3 fill-current" />
                      )}
                      <span>
                        {t({
                          en: 'Repair via Ad',
                          ar: 'تعويض بإعلان',
                          fr: 'Réparer (Ad)',
                          es: 'Reparar (Ad)',
                          de: 'Per Ad retten',
                          tr: 'Reklamla Onar',
                        })}
                      </span>
                    </button>
                  ) : isTodayTarget ? (
                    <span className="text-[11px] font-semibold text-[#C4B5FD]">
                      {t({
                        en: 'Today',
                        ar: 'اليوم',
                        fr: "Aujourd'hui",
                        es: 'Hoy',
                        de: 'Heute',
                        tr: 'Bugün',
                      })}
                    </span>
                  ) : (
                    <span className="text-[11px] font-mono-num opacity-75 tabular-nums">
                      {idx === 6 ? `+${day7BonusXp} XP` : `${copy.checkIn.dayPrefix} ${idx + 1}`}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Row: Pi Perks + Pi Notifications */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-4 border-t border-white/10">
          <div className="lg:col-span-7 rounded-2xl border border-[#F59E0B]/30 bg-[#0B1024] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Coins className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />
                <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
                  {t({
                    en: `Pi Network Boosts (${isSandboxMode ? 'Sandbox' : 'Mainnet'})`,
                    ar: `تعزيزات ${isSandboxMode ? 'Test-Pi' : 'Pi'} والباقات الشهرية`,
                    fr: `Boosts ${isSandboxMode ? 'Test-Pi' : 'Pi'} & Plans`,
                    es: `Mejoras ${isSandboxMode ? 'Test-Pi' : 'Pi'} y Planes`,
                    de: `${isSandboxMode ? 'Test-Pi' : 'Pi'}-Boosts & Pläne`,
                    tr: `${isSandboxMode ? 'Test-Pi' : 'Pi'} Güçlendirmeleri ve Paketler`,
                  })}
                </h4>
              </div>
              {!piUser ? (
                <button
                  type="button"
                  onClick={() => void piSignIn()}
                  className="text-xs font-semibold text-[#FBBF24] hover:underline"
                >
                  {t({
                    en: 'Sign in with Pi',
                    ar: 'دخول Pi',
                    fr: 'Connexion Pi',
                    es: 'Conectar Pi',
                    de: 'Pi-Login',
                    tr: 'Pi Giriş',
                  })}
                </button>
              ) : (
                <span className="font-mono-num text-[11px] text-[#FDE68A]">
                  @{piUser.username}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={paymentBusy}
                onClick={() =>
                  void handlePiPayment(
                    'streak_shield',
                    0.0569,
                    isSandboxMode
                      ? 'SkillQuest 7-Day Streak Shield (Test-Pi)'
                      : 'SkillQuest 7-Day Streak Shield (Pi)'
                  )
                }
                className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 hover:bg-[#F59E0B]/20 p-3 text-start transition-colors disabled:opacity-60"
              >
                <div className="flex items-center justify-between gap-1">
                  <ShieldCheck className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />
                  <span className="font-mono-num text-xs font-bold text-[#FBBF24]" dir="ltr">
                    {payingBenefit === 'streak_shield' ? '…' : '0.0569 π'}
                  </span>
                </div>
                <p className="text-xs font-bold text-[#FDE68A] mt-2">{copy.checkIn.streakShield}</p>
              </button>

              <button
                type="button"
                disabled={paymentBusy}
                onClick={() =>
                  void handlePiPayment(
                    'supporter_badge',
                    0.0921,
                    isSandboxMode
                      ? 'SkillQuest Pioneer Supporter Pass (Test-Pi)'
                      : 'SkillQuest Pioneer Supporter Pass (Pi)'
                  )
                }
                className="rounded-xl border border-[#8B5CF6]/40 bg-[#8B5CF6]/12 hover:bg-[#8B5CF6]/22 p-3 text-start transition-colors disabled:opacity-60"
              >
                <div className="flex items-center justify-between gap-1">
                  <Sparkles className="w-4 h-4 text-[#B6F36A]" aria-hidden="true" />
                  <span className="font-mono-num text-xs font-bold text-[#B6F36A]" dir="ltr">
                    {payingBenefit === 'supporter_badge' ? '…' : '0.0921 π'}
                  </span>
                </div>
                <p className="text-xs font-bold text-[#DDD6FE] mt-2">{copy.checkIn.pioneerPass}</p>
              </button>

              <button
                type="button"
                onClick={handleOpenWallet}
                className="rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 hover:bg-[#38BDF8]/20 p-3 text-start transition-colors"
              >
                <div className="flex items-center justify-between gap-1">
                  <Crown className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
                  <span className="font-mono-num text-[11px] font-bold text-[#7DD3FC]" dir="ltr">
                    0.0569–0.314 π
                  </span>
                </div>
                <p className="text-xs font-bold text-[#BAE6FD] mt-2">
                  {t({
                    en: 'Wallet & Plans',
                    ar: 'المحفظة والباقات',
                    fr: 'Portefeuille & Plans',
                    es: 'Billetera y Planes',
                    de: 'Wallet & Pläne',
                    tr: 'Cüzdan ve Paketler',
                  })}
                </p>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0B1024] p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
              <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
                {t({
                  en: 'Recent Pi Activity',
                  ar: 'سجل نشاطات Pi',
                  fr: 'Activité Pi récente',
                  es: 'Actividad Pi reciente',
                  de: 'Letzte Pi-Aktivität',
                  tr: 'Son Pi Etkinliği',
                })}
              </h4>
            </div>
            {piNotifications.length === 0 ? (
              <p className="text-xs text-[#9CA3AF] leading-relaxed py-2">
                {t({
                  en: `Streak check-in confirmations and ${isSandboxMode ? 'Test-Pi' : 'Pi'} payment receipts appear here automatically.`,
                  ar: `تظهر هنا تلقائياً تأكيدات التسجيل اليومي ومدفوعات ${isSandboxMode ? 'Test-Pi' : 'Pi'}.`,
                  fr: `Les confirmations quotidiennes et paiements ${isSandboxMode ? 'Test-Pi' : 'Pi'} s’affichent ici.`,
                  es: `Las confirmaciones diarias y pagos ${isSandboxMode ? 'Test-Pi' : 'Pi'} aparecerán aquí.`,
                  de: `Check-in-Bestätigungen und ${isSandboxMode ? 'Test-Pi' : 'Pi'}-Zahlungen erscheinen hier automatisch.`,
                  tr: `Günlük giriş onayları ve ${isSandboxMode ? 'Test-Pi' : 'Pi'} ödemeleri burada otomatik görünür.`,
                })}
              </p>
            ) : (
              <div className="divide-y divide-white/10 max-h-28 overflow-y-auto pe-1">
                {piNotifications.slice(0, 4).map((item) => (
                  <div key={item.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#F3F4F6] truncate">{item.title}</p>
                      <p className="text-[11px] text-[#9CA3AF] truncate">{item.body}</p>
                    </div>
                    <span className="text-[11px] font-mono-num text-[#B6F36A] shrink-0">π</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
