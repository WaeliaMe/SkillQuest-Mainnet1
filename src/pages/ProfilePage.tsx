import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  LogIn,
  LogOut,
  Mail,
  Share2,
  ShieldCheck,
  Wallet,
} from '@/src/components/ui/lucideIcons';
import { AchievementBadge } from '../components/gamification/AchievementBadge';
import {
  GamificationIconContainer,
} from '../components/gamification/GamificationIcons';
import { LevelEmblem, LevelRankCard, RankTierEmblem } from '../components/gamification/LevelEmblem';
import { XpProgressTrack } from '../components/gamification/XpProgressTrack';
import {
  AssetIcon,
  getCategoryAssetName,
  KitStatChip,
} from '../components/ui/AssetKitPrimitives';
import { SafeImage } from '../components/ui/SafeImage';
import { useAuth } from '../context/AuthContext';
import { useSkillQuest } from '../context/SkillQuestContext';
import {
  ACHIEVEMENTS,
  getLocalizedQuest,
  getLocalizedRankTier,
  getRankTierInfo,
  QUESTS,
} from '../data/catalog';
import { getUiCopy } from '../lib/i18n';
import { translateTriOrMulti } from '../lib/languages';
import { buildPiNetProfileUrl, copyTextSafely } from '../lib/shareLinks';
import { getSubscriptionPlan } from '../lib/subscriptions';
import { PiSignInButton, usePiUser } from '../pi/PiAuth';

const RANK_TIER_SHOWCASE = [
  { sampleLevel: 1, minLevel: 1 },
  { sampleLevel: 6, minLevel: 6 },
  { sampleLevel: 11, minLevel: 11 },
  { sampleLevel: 21, minLevel: 21 },
  { sampleLevel: 36, minLevel: 36 },
];

export function ProfilePage({ onOpenLogin }: { onOpenLogin?: () => void }) {
  const {
    profile,
    levelInfo,
    preferredLanguage,
    navigate,
    showToast,
    effectiveSubscriptionTier,
  } = useSkillQuest();
  const { isAuthenticated, googleUser, user: authUser, signOut } = useAuth();
  const { user: piUser, isSandboxMode, signOut: piSignOut } = usePiUser();
  const [signingOut, setSigningOut] = useState(false);

  const isSignedIn = isAuthenticated || Boolean(piUser);
  const connectedEmail = googleUser?.email || authUser?.email || null;
  const activeTierPlan = getSubscriptionPlan(effectiveSubscriptionTier);

  const ui = getUiCopy(preferredLanguage);
  const t = (map: { en: string; ar: string; fr: string; es: string; de: string; tr: string }) =>
    translateTriOrMulti(preferredLanguage, map);

  const currentRankLocalized = getLocalizedRankTier(levelInfo.rank, preferredLanguage);

  const completedQuests = QUESTS.filter((q) => profile.completedQuestIds.includes(q.id)).map((q) =>
    getLocalizedQuest(q, preferredLanguage)
  );
  const shareUrl = buildPiNetProfileUrl(profile.handle);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      piSignOut();
      showToast(
        t({
          en: 'Signed out',
          ar: 'تم تسجيل الخروج بنجاح',
          fr: 'Déconnecté',
          es: 'Sesión cerrada',
          de: 'Abgemeldet',
          tr: 'Çıkış yapıldı',
        }),
        undefined,
        'info'
      );
      navigate('landing');
    } finally {
      setSigningOut(false);
    }
  };

  const handleCopyShareLink = () => {
    void copyTextSafely(shareUrl);
    showToast(
      t({
        en: 'Portfolio link copied',
        ar: 'تم نسخ رابط المعرض',
        fr: 'Lien du portfolio copié',
        es: 'Enlace del portafolio copiado',
        de: 'Portfolio-Link kopiert',
        tr: 'Portföy bağlantısı kopyalandı',
      }),
      shareUrl,
      'success'
    );
  };

  const handleCopySummary = () => {
    const summaryText = [
      `${profile.displayName} (@${profile.handle}) — ${profile.headline}`,
      `SkillQuest ${ui.common.level} ${levelInfo.level} (${currentRankLocalized.label}) · ${profile.xp} ${ui.common.xp} · ${completedQuests.length} ${ui.common.questsLabel}`,
      `${profile.portfolioProjects.map((p) => p.title).join('; ') || t({ en: 'In progress', ar: 'قيد التنفيذ', fr: 'En cours', es: 'En progreso', de: 'In Bearbeitung', tr: 'Devam ediyor' })}`,
      `${shareUrl}`,
    ].join('\n');
    void copyTextSafely(summaryText);
    showToast(
      t({
        en: 'Shareable summary copied',
        ar: 'تم نسخ الملخص المهني',
        fr: 'Résumé partageable copié',
        es: 'Resumen copiado',
        de: 'Profilzusammenfassung kopiert',
        tr: 'Paylaşılabilir özet kopyalandı',
      }),
      t({
        en: 'Ready to paste into applications or messages.',
        ar: 'جاهز للصق في طلبات التوظيف أو الرسائل.',
        fr: 'Prêt à coller dans vos candidatures ou messages.',
        es: 'Listo para pegar en postulaciones o mensajes.',
        de: 'Bereit zum Einfügen in Bewerbungen oder Nachrichten.',
        tr: 'Başvuru ve mesajlara yapıştırmaya hazır.',
      })
    );
  };

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 lg:px-8 py-6 md:py-8 space-y-8">
      {/* Top Profile Header */}
      <div className="sq-card-cyan rounded-3xl p-6 md:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative shrink-0 self-start sm:self-auto">
            {profile.avatarUrl ? (
              <SafeImage
                src={profile.avatarUrl}
                alt={profile.displayName}
                fallbackTitle={profile.displayName}
                className="w-20 h-20 rounded-2xl object-cover border border-[#38BDF8]/40"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#38BDF8]/25 to-[#8B5CF6]/35 border border-[#38BDF8]/40 flex items-center justify-center font-display text-2xl font-bold text-[#F3F4F6]">
                {profile.displayName
                  .split(' ')
                  .map((n) => n[0])
                  .join('')}
              </div>
            )}
            <div className="absolute -bottom-2 -end-2">
              <LevelEmblem level={levelInfo.level} size="sm" />
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#9CA3AF] mb-1">
              <span className="font-mono-num text-[#B6F36A]">@{profile.handle}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#FDE68A]">
                {currentRankLocalized.label}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num tabular-nums">
                {ui.common.level} {levelInfo.level}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num tabular-nums">
                {profile.xp.toLocaleString()} {ui.common.xp}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num tabular-nums text-[#7DD3FC]">
                {(profile.skillTokens ?? 0).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 4,
                })}{' '}
                {ui.common.sqt}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num tabular-nums text-[#FBBF24]">
                {Number((profile.testPiBalance ?? 0).toFixed(4))} {isSandboxMode ? 'Test-π' : 'π'}
              </span>
              {activeTierPlan && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num font-bold text-[#B6F36A]">
                    {activeTierPlan.id === 'pro'
                      ? 'PRO LIVE'
                      : activeTierPlan.id === 'growth'
                        ? 'GROWTH'
                        : 'STARTER'}
                  </span>
                </>
              )}
            </div>
            <h1 className="font-display text-2xl md:text-3xl font-extrabold text-[#F3F4F6] text-balance">
              {profile.displayName}
            </h1>
            <p className="text-sm font-medium text-[#BAE6FD] mt-0.5">{profile.headline}</p>
            <p className="text-xs text-[#D1D5DB] mt-2 max-w-2xl leading-relaxed">{profile.bio}</p>
          </div>
        </div>

        {/* Share & Wallet Actions (Real Account Progress Preserved — No Reset) */}
        <div className="flex flex-col items-start lg:items-end gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('wallet')}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#F59E0B]/45 bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 text-xs font-semibold text-[#FDE68A] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{ui.nav.wallet}</span>
            </button>
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="sq-btn-primary min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {t({
                  en: 'Share Portfolio',
                  ar: 'مشاركة المعرض',
                  fr: 'Partager le portfolio',
                  es: 'Compartir portafolio',
                  de: 'Portfolio teilen',
                  tr: 'Portföyü Paylaş',
                })}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Account Session & Sign-In / Sign-Out Card */}
      <section className="rounded-2xl border border-[#8B5CF6]/30 bg-[#0A1024]/95 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/12 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-[#38BDF8]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-[#F3F4F6]">
              {isSignedIn
                ? t({
                    en: 'Account Connected & Cloud Synced',
                    ar: 'الحساب متصل ومُزامَن سحابياً',
                    fr: 'Compte connecté et synchronisé',
                    es: 'Cuenta conectada y sincronizada',
                    de: 'Konto verbunden & synchronisiert',
                    tr: 'Hesap Bağlı ve Senkronize',
                  })
                : t({
                    en: 'Sign In to Sync Your Progress',
                    ar: 'سجّل الدخول لحفظ ومزامنة تقدمك',
                    fr: 'Connectez-vous pour synchroniser vos progrès',
                    es: 'Inicia sesión para guardar tu progreso',
                    de: 'Anmelden zum Speichern deines Fortschritts',
                    tr: 'İlerlemeni kaydetmek için giriş yap',
                  })}
            </p>
            <p className="text-xs text-[#9CA3AF] truncate mt-0.5" dir="ltr">
              {connectedEmail && piUser
                ? `${connectedEmail} · @${piUser.username} · Cloud Synced`
                : connectedEmail
                  ? `${connectedEmail} · Google Cloud Sync`
                  : piUser
                    ? `@${piUser.username} · Pi Network Cloud Sync`
                    : t({
                        en: 'Sign in with Pi Network, Google, or Email to sync progress across devices',
                        ar: 'سجّل الدخول عبر Pi Network أو Google أو البريد لمزامنة تقدمك وحفظه دائماً',
                        fr: 'Connectez Pi Network, Google ou e-mail pour synchroniser vos progrès',
                        es: 'Inicia sesión con Pi Network, Google o correo para sincronizar tus datos',
                        de: 'Melde dich mit Pi, Google oder E-Mail für Cloud-Sync an',
                        tr: 'İlerlemeyi senkronize etmek için Pi, Google veya e-posta ile giriş yap',
                      })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!isAuthenticated && onOpenLogin && (
            <button
              type="button"
              onClick={onOpenLogin}
              className="sq-btn-lime min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap"
            >
              <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {t({
                  en: 'Sign In / Create Account',
                  ar: 'تسجيل الدخول / إنشاء حساب',
                  fr: 'Connexion / Inscription',
                  es: 'Iniciar sesión / Registro',
                  de: 'Anmelden / Registrieren',
                  tr: 'Giriş Yap / Kayıt Ol',
                })}
              </span>
            </button>
          )}

          {!piUser && <PiSignInButton />}

          {isSignedIn && (
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-rose-400/35 bg-rose-500/12 hover:bg-rose-500/22 text-xs font-semibold text-rose-200 inline-flex items-center gap-2 transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {t({
                  en: 'Sign Out',
                  ar: 'تسجيل الخروج',
                  fr: 'Se déconnecter',
                  es: 'Cerrar sesión',
                  de: 'Abmelden',
                  tr: 'Çıkış Yap',
                })}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Level Emblem & Advanced XP Progression */}
      <LevelRankCard
        xp={profile.xp}
        level={levelInfo.level}
        xpIntoLevel={levelInfo.xpIntoLevel}
        xpNeededForNext={levelInfo.xpNeededForNext}
        progressPercent={levelInfo.progressPercent}
      />

      {/* Rank Tier Progression + Shareable Professional Portfolio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 sq-card-gold rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#F3F4F6] inline-flex items-center gap-2">
                <AssetIcon name="crown" size="sm" glow="gold" />
                <span>
                  {t({
                    en: 'Rank Tier Ladder',
                    ar: 'سلّم الرتب',
                    fr: 'Échelle des rangs',
                    es: 'Escalera de rangos',
                    de: 'Rang-Leiter',
                    tr: 'Rütbe Basamakları',
                  })}
                </span>
              </h2>
              <p className="text-xs text-[#9CA3AF] mt-0.5">
                {t({
                  en: 'Advance through five metallic rank tiers as you earn XP.',
                  ar: 'ارتقِ عبر خمس رتب معدنية متدرّجة كلما جمعت نقاط خبرة أكثر.',
                  fr: 'Progressez à travers cinq rangs métalliques en cumulant des XP.',
                  es: 'Avanza por cinco rangos metálicos a medida que ganas XP.',
                  de: 'Steige durch fünf Rangstufen auf, indem du XP sammelst.',
                  tr: 'XP kazandıkça beş rütbe kademesinde yüksel.',
                })}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <KitStatChip
                icon="streak-flame"
                label={t({
                  en: `${profile.streakDays}d streak`,
                  ar: `${profile.streakDays} يوم تواصل`,
                  fr: `${profile.streakDays}j série`,
                  es: `${profile.streakDays}d racha`,
                  de: `${profile.streakDays}T Serie`,
                  tr: `${profile.streakDays}g seri`,
                })}
                tone={profile.streakDays > 0 ? 'gold' : 'default'}
              />
              <button
                type="button"
                onClick={() => navigate('levels')}
                className="min-h-[34px] px-3 py-1 rounded-full border border-[#F59E0B]/35 bg-[#080C1B] hover:border-[#F59E0B]/70 text-xs font-semibold text-[#FDE68A] hover:text-[#F3F4F6] transition-colors whitespace-nowrap shrink-0"
              >
                {t({
                  en: 'Rank Roadmap',
                  ar: 'خريطة الرتب',
                  fr: 'Carte des rangs',
                  es: 'Mapa de rangos',
                  de: 'Rang-Roadmap',
                  tr: 'Rütbe Yol Haritası',
                })}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {RANK_TIER_SHOWCASE.map((tier) => {
              const info = getLocalizedRankTier(
                getRankTierInfo(tier.sampleLevel),
                preferredLanguage
              );
              const isCurrent = levelInfo.rank.id === info.id;
              const isUnlocked = levelInfo.level >= tier.minLevel;
              return (
                <button
                  key={info.id}
                  type="button"
                  onClick={() => navigate('levels')}
                  className={`rounded-xl p-3 border text-center flex flex-col items-center transition-all ${
                    isCurrent
                      ? 'border-[#B6F36A]/65 bg-[#8B5CF6]/15 shadow-[0_0_20px_-6px_rgba(182,243,106,0.4)]'
                      : isUnlocked
                      ? 'border-[#F59E0B]/30 bg-[#080C1B]/90 hover:border-[#F59E0B]/65'
                      : 'border-white/10 bg-[#080C1B]/75 opacity-60 hover:opacity-85'
                  }`}
                >
                  <RankTierEmblem tierId={info.id} size="sm" />
                  <p className="text-xs font-bold text-[#F3F4F6] mt-2">{info.label}</p>
                  <p className="font-mono-num text-[10px] text-[#9CA3AF]">{info.rangeLabel}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Shareable Professional Portfolio Card */}
        <div className="lg:col-span-6 sq-card-cyan rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center justify-between gap-4 mb-2">
              <h2 className="font-display text-lg font-bold text-[#F3F4F6] inline-flex items-center gap-2">
                <AssetIcon name="certificate" size="sm" glow="cyan" />
                <span>
                  {t({
                    en: 'Shareable Professional Portfolio',
                    ar: 'معرض الأعمال المهني القابل للمشاركة',
                    fr: 'Portfolio professionnel partageable',
                    es: 'Portafolio profesional compartible',
                    de: 'Teilbares Berufsportfolio',
                    tr: 'Paylaşılabilir Profesyonel Portföy',
                  })}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => navigate('portfolio')}
                className="text-xs font-semibold text-[#38BDF8] hover:text-[#B6F36A] transition-colors whitespace-nowrap shrink-0"
              >
                {t({
                  en: 'Manage Projects',
                  ar: 'إدارة المشاريع',
                  fr: 'Gérer les projets',
                  es: 'Gestionar proyectos',
                  de: 'Projekte verwalten',
                  tr: 'Projeleri Yönet',
                })}
              </button>
            </div>
            <p className="text-xs text-[#9CA3AF] mb-4">
              {t({
                en: 'Share a public snapshot of your verified deliverables, skills, and quest milestones with hiring managers or clients.',
                ar: 'شارك لمحة عامة موثّقة عن مخرجاتك ومهاراتك وإنجازات المهام مع مسؤولي التوظيف أو العملاء.',
                fr: 'Partagez un aperçu vérifié de vos livrables, compétences et quêtes avec recruteurs ou clients.',
                es: 'Comparte una vista pública de tus entregables verificados, habilidades y misiones.',
                de: 'Teile eine Übersicht deiner verifizierten Projekte, Fähigkeiten und Quest-Meilensteine.',
                tr: 'Doğrulanmış projelerini, becerilerini ve görev başarılarını işverenlerle paylaş.',
              })}
            </p>

            <div className="rounded-xl border border-[#8B5CF6]/25 bg-[#0D1322] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="font-mono-num text-xs text-[#B6F36A] truncate" dir="ltr">
                {shareUrl}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-white/15 bg-[#161E31] hover:border-[#8B5CF6]/55 text-xs font-medium text-[#F3F4F6] inline-flex items-center gap-1.5 transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {t({
                      en: 'Copy URL',
                      ar: 'نسخ الرابط',
                      fr: 'Copier URL',
                      es: 'Copiar URL',
                      de: 'URL kopieren',
                      tr: 'Bağlantıyı Kopyala',
                    })}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#8B5CF6]/20 border border-[#8B5CF6]/45 hover:bg-[#8B5CF6]/30 text-xs font-medium text-[#F3F4F6] transition-colors"
                >
                  {t({
                    en: 'Copy Bio Summary',
                    ar: 'نسخ الملخص',
                    fr: 'Copier le résumé',
                    es: 'Copiar resumen',
                    de: 'Profil kopieren',
                    tr: 'Özeti Kopyala',
                  })}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[#9CA3AF] pt-2 border-t border-white/10">
            <KitStatChip
              icon="briefcase"
              label={t({
                en: `${profile.portfolioProjects.length} documented projects`,
                ar: `${profile.portfolioProjects.length} مشاريع موثّقة`,
                fr: `${profile.portfolioProjects.length} projets documentés`,
                es: `${profile.portfolioProjects.length} proyectos documentados`,
                de: `${profile.portfolioProjects.length} dokumentierte Projekte`,
                tr: `${profile.portfolioProjects.length} belgelenmiş proje`,
              })}
              tone="purple"
            />
            <KitStatChip
              icon="verified-shield"
              label={t({
                en: `${completedQuests.length} quests completed`,
                ar: `${completedQuests.length} مهام مكتملة`,
                fr: `${completedQuests.length} quêtes accomplies`,
                es: `${completedQuests.length} misiones completadas`,
                de: `${completedQuests.length} Quests abgeschlossen`,
                tr: `${completedQuests.length} görev tamamlandı`,
              })}
              tone="lime"
            />
          </div>
        </div>
      </div>

      {/* Skills + Completed Quests */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 sq-kit-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#F3F4F6] inline-flex items-center gap-2">
            <AssetIcon name="growth-chart" size="sm" glow="purple" />
            <span>
              {t({
                en: 'Developed Skills',
                ar: 'المهارات المطوّرة',
                fr: 'Compétences développées',
                es: 'Habilidades desarrolladas',
                de: 'Entwickelte Fähigkeiten',
                tr: 'Geliştirilen Beceriler',
              })}
            </span>
          </h2>
          {profile.skillsProgress.length === 0 ? (
            <p className="text-sm text-[#9CA3AF]">
              {t({
                en: 'No skill ratings recorded yet. Complete your first quest to build verified skill bars.',
                ar: 'لم تُسجّل تقييمات مهارات بعد. أكمل مهمتك الأولى لبناء مؤشرات مهاراتك الموثّقة.',
                fr: 'Aucune note de compétence enregistrée. Complétez une quête pour commencer.',
                es: 'Aún no hay puntuaciones registradas. Completa tu primera misión para empezar.',
                de: 'Noch keine Kompetenzwerte erfasst. Schließe deine erste Quest ab.',
                tr: 'Henüz beceri puanı yok. İlk görevini tamamlayarak doğrulanmış beceriler oluştur.',
              })}
            </p>
          ) : (
            <div className="space-y-4">
              {profile.skillsProgress.map((s) => {
                const assetName = getCategoryAssetName(s.categoryId);
                return (
                  <div key={s.skillName} className="flex items-center gap-3">
                    <GamificationIconContainer size="sm" tone="purple">
                      <AssetIcon name={assetName} size="sm" glow="purple" />
                    </GamificationIconContainer>
                    <div className="flex-1 min-w-0">
                      <XpProgressTrack
                        variant="compact"
                        percent={s.proficiency}
                        currentValueLabel={s.skillName}
                        targetValueLabel={`${s.proficiency}%`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 sq-kit-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#F3F4F6] inline-flex items-center gap-2">
            <AssetIcon name="quest-checklist" size="sm" glow="lime" />
            <span>
              {t({
                en: 'Completed Quests',
                ar: 'المهام المنجزة',
                fr: 'Quêtes terminées',
                es: 'Misiones completadas',
                de: 'Abgeschlossene Quests',
                tr: 'Tamamlanan Görevler',
              })}
            </span>
          </h2>
          {completedQuests.length === 0 ? (
            <p className="text-sm text-[#9CA3AF]">
              {t({
                en: 'No quests completed yet. Visit Quests to pick your first practical challenge.',
                ar: 'لم تُكمل أي مهمة بعد. زر صفحة المهام لاختيار تحدّيك العملي الأول.',
                fr: 'Aucune quête terminée. Visitez Quêtes pour choisir votre premier défi.',
                es: 'Aún no hay misiones completadas. Visita Misiones para elegir tu primer reto.',
                de: 'Noch keine Quests abgeschlossen. Öffne Quests für deine erste Aufgabe.',
                tr: 'Henüz tamamlanan görev yok. İlk pratik görevini seçmek için Görevler’e git.',
              })}
            </p>
          ) : (
            <div className="space-y-2.5">
              {completedQuests.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => navigate('quest-detail', { questId: q.id })}
                  className="w-full text-start rounded-xl border border-white/10 bg-[#0D1322]/75 hover:border-[#8B5CF6]/50 px-4 py-3 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-[#B6F36A] shrink-0" aria-hidden="true" />
                    <span className="text-sm font-medium text-[#F3F4F6] truncate">{q.title}</span>
                  </div>
                  <span className="font-mono-num text-xs text-[#B6F36A] shrink-0 tabular-nums">
                    +{q.xpReward} {ui.common.xp}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Collectible Achievement Badges Matrix */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold text-[#F3F4F6]">
              {t({
                en: 'Collectible Achievement Badges',
                ar: 'أوسمة الإنجازات القابلة للجمع',
                fr: 'Badges de succès à collectionner',
                es: 'Insignias de logros coleccionables',
                de: 'Sammelbare Erfolgs-Abzeichen',
                tr: 'Toplanabilir Başarı Rozetleri',
              })}
            </h2>
            <p className="text-xs text-[#9CA3AF] mt-0.5">
              {t({
                en: 'Common (Silver) · Rare (Blue) · Epic (Purple) · Legendary (Gold)',
                ar: 'شائع (فضي) · نادر (أزرق) · ملحمي (بنفسجي) · أسطوري (ذهبي)',
                fr: 'Commun (Argent) · Rare (Bleu) · Épique (Violet) · Légendaire (Or)',
                es: 'Común (Plata) · Raro (Azul) · Épico (Morado) · Legendario (Oro)',
                de: 'Gewöhnlich (Silber) · Selten (Blau) · Episch (Violett) · Legendär (Gold)',
                tr: 'Yaygın (Gümüş) · Nadir (Mavi) · Destansı (Mor) · Efsanevi (Altın)',
              })}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="font-mono-num text-xs text-[#B6F36A] bg-[#B6F36A]/10 border border-[#B6F36A]/35 px-3 py-1 rounded-lg tabular-nums font-semibold">
              {profile.unlockedAchievementIds.length} / {ACHIEVEMENTS.length}{' '}
              {ui.common.unlocked.toLowerCase()}
            </span>
            <button
              type="button"
              onClick={() => navigate('achievements')}
              className="min-h-[34px] px-3 py-1 rounded-lg border border-[#8B5CF6]/35 bg-[#0D1322] hover:border-[#8B5CF6]/70 text-xs font-semibold text-[#C4B5FD] hover:text-[#F3F4F6] transition-colors"
            >
              {t({
                en: 'View All Badges',
                ar: 'عرض كل الأوسمة',
                fr: 'Voir tous les badges',
                es: 'Ver todas las insignias',
                de: 'Alle Abzeichen ansehen',
                tr: 'Tüm Rozetleri Gör',
              })}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {ACHIEVEMENTS.map((ach) => (
            <AchievementBadge
              key={ach.id}
              achievement={ach}
              unlocked={profile.unlockedAchievementIds.includes(ach.id)}
            />
          ))}
        </div>
      </section>

      {/* Official In-App Support & Account Help */}
      <section className="rounded-2xl border border-white/10 bg-[#0A1024] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="font-display text-sm sm:text-base font-bold text-[#F3F4F6]">
            {t({
              en: 'SkillQuest Pioneer Support',
              ar: 'مركز دعم الرواد — SkillQuest',
              fr: 'Assistance SkillQuest',
              es: 'Soporte SkillQuest',
              de: 'SkillQuest-Support',
              tr: 'SkillQuest Destek',
            })}
          </p>
          <p className="text-xs text-[#9CA3AF]">
            {t({
              en: 'Official Email: support@skill-quest.app · Pi Network Handle: @waeliame',
              ar: 'البريد الرسمي: support@skill-quest.app · حساب Pi العام: @waeliame',
              fr: 'E-mail officiel : support@skill-quest.app · Pi : @waeliame',
              es: 'Correo oficial: support@skill-quest.app · Pi: @waeliame',
              de: 'Offizielle E-Mail: support@skill-quest.app · Pi: @waeliame',
              tr: 'Resmî E-posta: support@skill-quest.app · Pi: @waeliame',
            })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="mailto:support@skill-quest.app"
            dir="ltr"
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-white/15 bg-[#0D1326] hover:border-[#B6F36A]/55 text-xs font-mono-num text-[#F3F4F6] inline-flex items-center gap-1.5"
          >
            <Mail className="w-3.5 h-3.5 text-[#B6F36A]" aria-hidden="true" />
            <span>support@skill-quest.app</span>
          </a>
          <button
            type="button"
            onClick={() => navigate('privacy')}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-white/12 bg-[#0D1326] hover:border-[#38BDF8]/55 text-xs font-medium text-[#CBD5E1]"
          >
            {ui.nav.privacyPolicy}
          </button>
          <button
            type="button"
            onClick={() => navigate('terms')}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-white/12 bg-[#0D1326] hover:border-[#38BDF8]/55 text-xs font-medium text-[#CBD5E1]"
          >
            {ui.nav.termsOfService}
          </button>
        </div>
      </section>
    </div>
  );
}
