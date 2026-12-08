import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Loader2,
  Pickaxe,
  Play,
  Sparkles,
} from '@/src/components/ui/lucideIcons';
import { MINING_CYCLE_MS, useSkillQuest } from '../../context/SkillQuestContext';
import { getUiCopy } from '../../lib/i18n';
import { translateTriOrMulti } from '../../lib/languages';
import { usePiUser } from '../../pi/PiAuth';
import { AISTUDIO_ASSET_PATHS } from '../ui/AssetKitPrimitives';

function formatSqt(val: number): string {
  const num = Number.isFinite(val) ? val : 0;
  return num.toFixed(4);
}

function formatRemainingTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function DailyMiningCard() {
  const {
    profile,
    preferredLanguage,
    miningYieldBreakdown,
    isMiningActive,
    isMiningReadyToClaim,
    miningTimeRemainingMs,
    startMiningSession,
    claimDailyMining,
    showToast,
  } = useSkillQuest();
  const { adsSupported, adBusy, showRewardedAd } = usePiUser();

  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [boostingAd, setBoostingAd] = useState(false);

  useEffect(() => {
    if (!isMiningActive) return;
    const timer = window.setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isMiningActive]);

  const ui = getUiCopy(preferredLanguage);
  const balance = profile.skillTokens ?? 0;
  const recentLedger = (profile.tokenHistory ?? []).slice(0, 2);

  const liveRemainingMs = (() => {
    if (!isMiningActive) return miningTimeRemainingMs;
    const endsAt = Date.parse(profile.miningSessionEndsAt || '');
    if (Number.isFinite(endsAt)) {
      return Math.max(0, endsAt - nowTick);
    }
    return miningTimeRemainingMs;
  })();

  const progressPercent = isMiningReadyToClaim
    ? 100
    : isMiningActive
      ? Math.min(100, Math.max(3, Math.round(((MINING_CYCLE_MS - liveRemainingMs) / MINING_CYCLE_MS) * 100)))
      : 0;

  const bonusItems = [
    {
      label: ui.mining.baseRateLabel,
      value: `+${formatSqt(miningYieldBreakdown.base)}`,
      icon: AISTUDIO_ASSET_PATHS.sqtCoin,
      valColor: 'text-[#FDE68A]',
    },
    {
      label: ui.mining.levelBonusLabel,
      value: `+${formatSqt(miningYieldBreakdown.levelBonus)}`,
      icon: AISTUDIO_ASSET_PATHS.crown,
      valColor: 'text-[#F3F4F6]',
    },
    {
      label: ui.mining.streakBonusLabel,
      value: `+${formatSqt(miningYieldBreakdown.streakBonus)}`,
      icon: AISTUDIO_ASSET_PATHS.flame,
      valColor: 'text-[#FDE68A]',
    },
    {
      label: ui.mining.lessonsBonusLabel,
      value: `+${formatSqt(miningYieldBreakdown.lessonsBonus)}`,
      icon: AISTUDIO_ASSET_PATHS.openBook,
      valColor: 'text-[#BAE6FD]',
    },
  ];

  const handleClaimWithAdBoost = async () => {
    if (!isMiningReadyToClaim) return;
    setBoostingAd(true);
    try {
      const adResult = await showRewardedAd('mining');
      if (adResult.rewarded && adResult.adId) {
        claimDailyMining(adResult.adId);
      } else {
        showToast(
          ui.mining.title,
          adResult.reason || ui.mining.piBrowserRequiredNote,
          'info'
        );
      }
    } finally {
      setBoostingAd(false);
    }
  };

  return (
    <section
      aria-label={ui.mining.title}
      className="rounded-2xl border border-[#8B5CF6]/40 bg-gradient-to-br from-[#12163A] via-[#0B1024] to-[#080C1B] p-5 sm:p-6 flex flex-col justify-between gap-4 relative overflow-hidden shadow-[0_16px_40px_-16px_rgba(0,0,0,0.85)]"
    >
      <div
        className="pointer-events-none absolute -top-20 -end-16 w-52 h-52 rounded-full bg-[#38BDF8]/12 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative z-10 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl border border-[#8B5CF6]/40 bg-[#0D132B] flex items-center justify-center shrink-0">
              <Pickaxe className="w-4 h-4 text-[#A78BFA]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-lg font-extrabold text-[#F3F4F6] truncate">
                  {ui.mining.title}
                </h2>
                <span className="font-mono-num text-[11px] font-bold text-[#7DD3FC] tabular-nums" dir="ltr">
                  {formatSqt(balance)} {ui.common.sqt}
                </span>
              </div>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full border whitespace-nowrap shrink-0 ${
              isMiningReadyToClaim
                ? 'border-[#B6F36A]/55 bg-[#B6F36A]/15 text-[#D9F99D]'
                : isMiningActive
                  ? 'border-[#38BDF8]/50 bg-[#38BDF8]/12 text-[#7DD3FC]'
                  : 'border-[#8B5CF6]/45 bg-[#8B5CF6]/15 text-[#DDD6FE]'
            }`}
          >
            {isMiningActive ? (
              <>
                <Clock className="w-3 h-3 animate-pulse" aria-hidden="true" />
                <span dir="ltr" className="font-mono-num tabular-nums">
                  {formatRemainingTime(liveRemainingMs)}
                </span>
              </>
            ) : isMiningReadyToClaim ? (
              <>
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                <span>
                  {translateTriOrMulti(preferredLanguage, {
                    en: 'Ready to Claim',
                    ar: 'جاهز للاستلام',
                    fr: 'Prêt',
                    es: 'Listo',
                    de: 'Bereit',
                    tr: 'Hazır',
                  })}
                </span>
              </>
            ) : (
              <>
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                <span>{ui.mining.comingSoon}</span>
              </>
            )}
          </span>
        </div>

        {/* 4-Column Bonus Yield Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {bonusItems.map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-white/10 bg-[#080C1B]/88 px-2.5 py-3 flex flex-col items-center justify-between text-center gap-1.5"
            >
              <span className="text-[11px] text-[#CBD5E1] font-medium line-clamp-1">
                {item.label}
              </span>
              <span className={`font-display text-sm font-extrabold tabular-nums ${item.valColor}`} dir="ltr">
                {item.value}
              </span>
              <img
                src={item.icon}
                alt=""
                aria-hidden="true"
                draggable={false}
                className="w-6 h-6 object-contain drop-shadow-[0_4px_10px_rgba(139,92,246,0.4)]"
              />
            </div>
          ))}
        </div>

        {/* Tier Bonus Pill + 24h Progress Bar when active/ready */}
        <div className="rounded-xl border border-white/10 bg-[#080C1B]/80 px-3 py-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-[#CBD5E1] font-medium">
              {ui.mining.totalDailyYieldLabel}
              {miningYieldBreakdown.tierBonus > 0 ? (
                <span className="ms-1.5 text-[#FDE68A] font-bold" dir="ltr">
                  (+{formatSqt(miningYieldBreakdown.tierBonus)} Tier)
                </span>
              ) : null}
            </span>
            <span className="font-mono-num font-bold text-[#B6F36A] tabular-nums" dir="ltr">
              +{formatSqt(miningYieldBreakdown.total)} SQT / 24h
            </span>
          </div>
          {(isMiningActive || isMiningReadyToClaim) && (
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isMiningReadyToClaim
                    ? 'bg-[#B6F36A]'
                    : 'bg-gradient-to-r from-[#38BDF8] to-[#8B5CF6]'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          )}
        </div>

        {recentLedger.length > 0 && (
          <ul className="space-y-1.5">
            {recentLedger.map((item) => (
              <li
                key={item.id}
                className="rounded-lg bg-[#080C1B]/70 border border-white/5 px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
              >
                <span className="flex items-center gap-2 min-w-0">
                  {item.source === 'lesson' ? (
                    <BookOpen className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" aria-hidden="true" />
                  ) : (
                    <Pickaxe className="w-3.5 h-3.5 text-[#B6F36A] shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate text-[#E5E7EB]">{item.label}</span>
                </span>
                <span className="font-mono-num font-bold text-[#B6F36A] whitespace-nowrap shrink-0 tabular-nums" dir="ltr">
                  +{formatSqt(item.amount)} SQT
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Interactive 24h Mining Action Controls */}
      <div className="relative z-10 flex flex-col sm:flex-row gap-2">
        {isMiningReadyToClaim ? (
          <>
            <button
              type="button"
              onClick={() => claimDailyMining()}
              className="flex-1 min-h-[44px] px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-2 sq-btn-lime"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {ui.mining.claimDailyMining}{' '}
                <span dir="ltr">+{formatSqt(miningYieldBreakdown.total)} SQT</span>
              </span>
            </button>
            {adsSupported && (
              <button
                type="button"
                disabled={adBusy || boostingAd}
                onClick={() => void handleClaimWithAdBoost()}
                className="min-h-[44px] px-4 py-2 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 border border-[#8B5CF6]/55 bg-[#8B5CF6]/18 hover:bg-[#8B5CF6]/30 text-[#DDD6FE] transition-colors disabled:opacity-60"
              >
                {boostingAd ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Play className="w-3 h-3 fill-current text-[#B6F36A] shrink-0" aria-hidden="true" />
                )}
                <span>{boostingAd ? ui.mining.adBoosting : ui.mining.adBoostBtn}</span>
              </button>
            )}
          </>
        ) : isMiningActive ? (
          <div className="w-full min-h-[44px] px-4 py-2 rounded-full text-xs font-bold inline-flex items-center justify-center gap-2 border border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#BAE6FD]">
            <Clock className="w-4 h-4 text-[#38BDF8] animate-spin" style={{ animationDuration: '6s' }} aria-hidden="true" />
            <span>{ui.mining.claimedMiningToday}</span>
            <span dir="ltr" className="font-mono-num text-[#F8FAFC] tabular-nums">
              {formatRemainingTime(liveRemainingMs)}
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={startMiningSession}
            className="w-full min-h-[44px] px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-2 bg-gradient-to-r from-[#8B5CF6] to-[#38BDF8] hover:brightness-110 text-white shadow-[0_10px_28px_-10px_rgba(139,92,246,0.85)] transition-all"
          >
            <Pickaxe className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {ui.mining.watchAdToMine}{' '}
              <span dir="ltr">(+{formatSqt(miningYieldBreakdown.total)} SQT)</span>
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
