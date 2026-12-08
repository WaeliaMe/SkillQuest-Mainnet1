import React, { useState } from 'react';
import { ArrowUpRight, Check, Gift, Sparkles, Wrench } from '@/src/components/ui/lucideIcons';
import { useSkillQuest } from '../../context/SkillQuestContext';
import { translateDay } from '../../lib/i18n';
import { translateTriOrMulti } from '../../lib/languages';
import { getXpMultiplierForSubscription } from '../../lib/subscriptions';
import { WeeklyDayProgress } from '../../types/skillquest';
import { AISTUDIO_ASSET_PATHS } from '../ui/AssetKitPrimitives';

interface StreakRewardsCardProps {
  streakDays: number;
  weeklyDays: WeeklyDayProgress[];
  hasClaimedToday: boolean;
  onClaimDaily: () => void;
  onExpand?: () => void;
}

export function StreakRewardsCard({
  streakDays,
  weeklyDays,
  hasClaimedToday,
  onClaimDaily,
  onExpand,
}: StreakRewardsCardProps) {
  const {
    preferredLanguage,
    activeSubscription,
    effectiveSubscriptionTier,
    todayDateKey,
    setDailyCheckInModalOpen,
  } = useSkillQuest();
  const [justClaimed, setJustClaimed] = useState(false);

  const openExpanded = () => {
    if (onExpand) {
      onExpand();
    } else {
      setDailyCheckInModalOpen(true);
    }
  };

  const completedCount = weeklyDays.filter(
    (d) => d.completed || d.status === 'claimed' || d.status === 'repaired'
  ).length;
  const baseRewardXp = streakDays >= 6 ? 75 : 35;
  const xpMultiplier = getXpMultiplierForSubscription(activeSubscription);
  const dailyRewardXp = Math.round(baseRewardXp * xpMultiplier);
  const tierLabel =
    effectiveSubscriptionTier === 'pro'
      ? 'PRO LIVE'
      : effectiveSubscriptionTier === 'growth'
        ? 'GROWTH'
        : effectiveSubscriptionTier === 'starter'
          ? 'STARTER'
          : '';

  const handleClaim = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (hasClaimedToday) {
      openExpanded();
      return;
    }
    setJustClaimed(true);
    onClaimDaily();
    window.setTimeout(() => setJustClaimed(false), 900);
  };

  const daysWord = translateTriOrMulti(preferredLanguage, {
    en: streakDays === 1 ? 'Day' : 'Days',
    ar: streakDays === 1 ? 'يوم' : 'أيام',
    fr: streakDays === 1 ? 'Jour' : 'Jours',
    es: streakDays === 1 ? 'Día' : 'Días',
    de: streakDays === 1 ? 'Tag' : 'Tage',
    tr: 'Gün',
  });

  return (
    <div
      onClick={openExpanded}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openExpanded();
        }
      }}
      className="relative overflow-hidden rounded-2xl border border-[#8B5CF6]/40 bg-gradient-to-br from-[#131236] via-[#0B1024] to-[#080C1B] hover:border-[#A78BFA]/70 p-4 sm:p-6 flex flex-col gap-4 cursor-pointer transition-colors shadow-[0_16px_40px_-16px_rgba(0,0,0,0.85)]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -start-12 w-56 h-56 rounded-full bg-[#F59E0B]/10 blur-3xl"
      />

      {/* Top Row: Flame + Title + Meta · Check In & Hub */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={AISTUDIO_ASSET_PATHS.flame}
            alt=""
            aria-hidden="true"
            draggable={false}
            className={`w-10 h-10 sm:w-11 sm:h-11 object-contain shrink-0 ${
              streakDays > 0
                ? 'drop-shadow-[0_0_16px_rgba(251,191,36,0.55)]'
                : 'grayscale opacity-50'
            }`}
          />
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-base sm:text-xl text-[#F8FAFC] truncate">
              {translateTriOrMulti(preferredLanguage, {
                en: 'Daily Learning Streak',
                ar: 'سلسلة التعلم اليومية',
                fr: 'Série d’apprentissage quotidienne',
                es: 'Racha diaria de aprendizaje',
                de: 'Tägliche Lernserie',
                tr: 'Günlük Öğrenme Serisi',
              })}
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num text-xs text-[#CBD5E1] tabular-nums mt-0.5">
              <span dir="ltr" className="font-bold text-[#B6F36A]">
                +{dailyRewardXp} XP{tierLabel ? ` (${tierLabel})` : ''}
              </span>
              <span className="text-[#6B7280]" aria-hidden="true">·</span>
              <span>
                {translateTriOrMulti(preferredLanguage, {
                  en: 'Completed',
                  ar: 'مكتمل',
                  fr: 'Complétés',
                  es: 'Completados',
                  de: 'Erledigt',
                  tr: 'Tamamlandı',
                })}{' '}
                <span dir="ltr" className="font-bold text-[#F8FAFC]">
                  {completedCount}/7
                </span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleClaim}
            className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-transform whitespace-nowrap ${
              hasClaimedToday
                ? 'bg-[#B6F36A]/15 text-[#B6F36A] border border-[#B6F36A]/45'
                : 'sq-btn-lime'
            } ${justClaimed ? 'scale-105' : ''}`}
          >
            {hasClaimedToday ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>
                  {translateTriOrMulti(preferredLanguage, {
                    en: 'Checked In',
                    ar: 'تم التسجيل',
                    fr: 'Validé',
                    es: 'Registrado',
                    de: 'Erledigt',
                    tr: 'Alındı',
                  })}
                </span>
              </>
            ) : (
              <>
                <Gift className="w-3.5 h-3.5" />
                <span>
                  {translateTriOrMulti(preferredLanguage, {
                    en: `Check In (+${dailyRewardXp})`,
                    ar: `تسجيل (+${dailyRewardXp})`,
                    fr: `Valider (+${dailyRewardXp})`,
                    es: `Registrar (+${dailyRewardXp})`,
                    de: `Check-in (+${dailyRewardXp})`,
                    tr: `Al (+${dailyRewardXp})`,
                  })}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openExpanded();
            }}
            aria-label="Open Daily Check-In Hub"
            className="min-h-[38px] px-3.5 py-1.5 rounded-full border border-white/15 bg-[#070B18]/85 hover:border-[#F59E0B]/55 text-xs font-semibold text-[#FDE68A] inline-flex items-center gap-1 transition-colors shrink-0"
          >
            <span>
              {translateTriOrMulti(preferredLanguage, {
                en: 'Hub',
                ar: 'البوابة',
                fr: 'Ouvrir',
                es: 'Abrir',
                de: 'Details',
                tr: 'Aç',
              })}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Bottom Row: Calendar-Synced 7-Day Cadence Strip + Gold Laurel Streak Wreath */}
      <div className="relative z-10 flex flex-col md:flex-row items-stretch md:items-center gap-4 pt-1">
        <div className="flex-1 grid grid-cols-7 gap-1.5 sm:gap-2">
          {weeklyDays.map((d, idx) => {
            const isCompleted = d.completed || d.status === 'claimed' || d.status === 'repaired';
            const isMissed =
              !isCompleted &&
              (d.status === 'missed' || (Boolean(d.dateKey) && d.dateKey! < todayDateKey));
            const isTodayTarget =
              !isCompleted &&
              !isMissed &&
              (d.dateKey ? d.dateKey === todayDateKey : false);

            return (
              <button
                key={d.dateKey || d.day}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (isTodayTarget) {
                    onClaimDaily();
                  } else {
                    openExpanded();
                  }
                }}
                title={
                  isMissed
                    ? `Repair ${d.day} via Pi Ad`
                    : isTodayTarget
                      ? `Claim Today (${d.day})`
                      : d.dateKey || d.day
                }
                className={`rounded-xl py-2.5 px-1 border text-center transition-all flex flex-col items-center justify-between min-h-[78px] ${
                  isCompleted
                    ? 'bg-[#0C1B22]/90 border-[#B6F36A]/40 text-[#F8FAFC]'
                    : isMissed
                      ? 'bg-[#211A0E]/90 border-amber-400/50 text-amber-200 hover:bg-amber-500/20'
                      : isTodayTarget
                        ? 'bg-gradient-to-b from-[#332277]/90 to-[#191342] border-[#A78BFA] text-[#F8FAFC] shadow-[0_0_18px_rgba(139,92,246,0.45)]'
                        : 'bg-[#070B18]/85 border-white/10 text-[#6B7280]'
                }`}
              >
                <p className="text-[11px] font-semibold truncate w-full">
                  {translateDay(d.day, preferredLanguage)}
                </p>
                <div className="my-1 flex items-center justify-center">
                  {isCompleted ? (
                    <span className="w-6 h-6 rounded-full bg-[#22C55E] text-[#070B18] flex items-center justify-center shadow-[0_0_10px_rgba(34,197,94,0.45)]">
                      <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                    </span>
                  ) : isMissed ? (
                    <span className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-300/55 flex items-center justify-center text-amber-300">
                      <Wrench className="w-3 h-3" />
                    </span>
                  ) : isTodayTarget ? (
                    <span className="w-6 h-6 rounded-full bg-[#8B5CF6]/35 border border-[#C4B5FD]/70 flex items-center justify-center text-[#EDE9FE]">
                      <Sparkles className="w-3.5 h-3.5" />
                    </span>
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-[10px] font-mono-num tabular-nums">
                      {idx === 6 ? '★' : idx + 1}
                    </span>
                  )}
                </div>
                <p
                  className={`text-[10px] font-mono-num tabular-nums truncate w-full ${
                    isTodayTarget ? 'text-[#EDE9FE] font-bold' : 'opacity-85'
                  }`}
                >
                  {isCompleted
                    ? `${d.minutes}${preferredLanguage === 'ar' ? 'د' : 'm'}`
                    : isMissed
                      ? translateTriOrMulti(preferredLanguage, {
                          en: 'Repair',
                          ar: 'تعويض',
                          fr: 'Réparer',
                          es: 'Reparar',
                          de: 'Retten',
                          tr: 'Onar',
                        })
                      : isTodayTarget
                        ? translateTriOrMulti(preferredLanguage, {
                            en: 'Today',
                            ar: 'اليوم',
                            fr: 'Auj.',
                            es: 'Hoy',
                            de: 'Heute',
                            tr: 'Bugün',
                          })
                        : idx === 6
                          ? '+75'
                          : '—'}
                </p>
              </button>
            );
          })}
        </div>

        {/* Gold Laurel Wreath Streak Badge */}
        <div className="shrink-0 self-center flex items-center justify-center px-2 sm:px-3">
          <div className="relative w-24 h-20 flex flex-col items-center justify-center">
            <svg
              viewBox="0 0 110 86"
              fill="none"
              className="absolute inset-0 w-full h-full drop-shadow-[0_0_12px_rgba(251,191,36,0.4)]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="sq-wreath-gold" x1="10" y1="8" x2="100" y2="78" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FDE68A" />
                  <stop offset="50%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#B45309" />
                </linearGradient>
              </defs>
              <path d="M36 74C18 64 11 45 18 22" stroke="url(#sq-wreath-gold)" strokeWidth="2.5" strokeLinecap="round" />
              <ellipse cx="16" cy="27" rx="5" ry="2.6" transform="rotate(-25 16 27)" fill="url(#sq-wreath-gold)" />
              <ellipse cx="14" cy="39" rx="5.5" ry="2.7" transform="rotate(-10 14 39)" fill="url(#sq-wreath-gold)" />
              <ellipse cx="17" cy="51" rx="5.5" ry="2.7" transform="rotate(14 17 51)" fill="url(#sq-wreath-gold)" />
              <ellipse cx="24" cy="62" rx="5.5" ry="2.7" transform="rotate(34 24 62)" fill="url(#sq-wreath-gold)" />
              <ellipse cx="34" cy="70" rx="5" ry="2.5" transform="rotate(48 34 70)" fill="url(#sq-wreath-gold)" />
              <path d="M74 74C92 64 99 45 92 22" stroke="url(#sq-wreath-gold)" strokeWidth="2.5" strokeLinecap="round" />
              <ellipse cx="94" cy="27" rx="5" ry="2.6" transform="rotate(25 94 27)" fill="url(#sq-wreath-gold)" />
              <ellipse cx="96" cy="39" rx="5.5" ry="2.7" transform="rotate(10 96 39)" fill="url(#sq-wreath-gold)" />
              <ellipse cx="93" cy="51" rx="5.5" ry="2.7" transform="rotate(-14 93 51)" fill="url(#sq-wreath-gold)" />
              <ellipse cx="86" cy="62" rx="5.5" ry="2.7" transform="rotate(-34 86 62)" fill="url(#sq-wreath-gold)" />
              <ellipse cx="76" cy="70" rx="5" ry="2.5" transform="rotate(-48 76 70)" fill="url(#sq-wreath-gold)" />
            </svg>
            <span className="relative z-10 font-display text-2xl font-extrabold text-[#FDE68A] leading-none tabular-nums" dir="ltr">
              {streakDays}
            </span>
            <span className="relative z-10 text-[11px] font-bold text-[#F3F4F6] mt-0.5">
              {daysWord}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
