import type {
  LearningLanguage,
  MonthlySubscriptionState,
  SubscriptionTierId,
} from '../types/skillquest';

export interface SubscriptionPlanSpec {
  id: Exclude<SubscriptionTierId, 'free'>;
  pricePi: number;
  durationDays: number;
  xpBoostMultiplier: number;
  miningBoostPercent: number;
  unlocksAllCourses: boolean;
  unlocksLiveVoice: boolean;
  unlocksHdSlides: boolean;
  badgeColor: string;
  popular?: boolean;
  titles: Record<LearningLanguage, string>;
  taglines: Record<LearningLanguage, string>;
  features: Record<LearningLanguage, string[]>;
}

export const FREE_STARTER_LESSONS_LIMIT = 2;
export const FREE_AI_PREVIEW_LIMIT = 3;
export const STARTER_INCLUDED_CATEGORIES = [
  'artificial-intelligence',
  'digital-marketing',
] as const;

export const SUBSCRIPTION_PLANS: SubscriptionPlanSpec[] = [
  {
    id: 'starter',
    pricePi: 0.0569,
    durationDays: 30,
    xpBoostMultiplier: 1.05,
    miningBoostPercent: 10,
    unlocksAllCourses: false,
    unlocksLiveVoice: false,
    unlocksHdSlides: false,
    badgeColor: 'cyan',
    titles: {
      en: 'Starter Track Pass',
      ar: 'الباقة الأساسية (Starter)',
      fr: 'Pass Démarrage',
      es: 'Plan Inicial',
      de: 'Starter-Pass',
      tr: 'Başlangıç Paketi',
    },
    taglines: {
      en: 'Full access to your starter track + AI & Digital Marketing tracks',
      ar: 'فتح مسارك الأول كاملاً + مسارات الذكاء الاصطناعي والتسويق الرقمي',
      fr: 'Accès complet à votre parcours initial + IA et Marketing Digital',
      es: 'Acceso completo a tu ruta inicial + IA y Marketing Digital',
      de: 'Voller Zugriff auf deinen Starter-Pfad + KI & Digital Marketing',
      tr: 'İlk parkuruna tam erişim + Yapay Zeka ve Dijital Pazarlama',
    },
    features: {
      en: [
        'Full lessons in your Starter Track + AI & Marketing tracks',
        'Unlimited AI Assistant, Lesson Study Organizer & smart feedback',
        '+10% sustainable 24h SQT mining boost',
      ],
      ar: [
        'فتح جميع دروس مسارك الأول + مسارات الذكاء الاصطناعي والتسويق الرقمي',
        'وصول غير محدود للمساعد الذكي وتنظيم الدروس وتصحيح التمارين',
        'تعزيز +10% لإنتاج التعدين المستدام كل 24 ساعة',
      ],
      fr: [
        'Toutes les leçons de votre parcours + IA et Marketing',
        'Assistant IA illimité, organiseur de leçons et corrections',
        '+10% de boost sur le minage durable 24h',
      ],
      es: [
        'Todas las lecciones de tu ruta + IA y Marketing',
        'Asistente IA ilimitado, organizador de estudio y evaluación',
        '+10% de impulso en minería sostenible 24h',
      ],
      de: [
        'Alle Lektionen deines Starter-Pfads + KI & Marketing',
        'Unbegrenzter KI-Assistent, Lernplaner & Übungsbewertung',
        '+10% Bonus für nachhaltiges 24h-SQT-Mining',
      ],
      tr: [
        'İlk parkurundaki tüm dersler + YZ ve Dijital Pazarlama',
        'Sınırsız YZ Asistanı, ders planlayıcı ve ödev değerlendirme',
        '24 saatlik sürdürülebilir SQT madenciliğinde +%10 artış',
      ],
    },
  },
  {
    id: 'growth',
    pricePi: 0.0921,
    durationDays: 30,
    xpBoostMultiplier: 1.15,
    miningBoostPercent: 20,
    unlocksAllCourses: true,
    unlocksLiveVoice: false,
    unlocksHdSlides: false,
    badgeColor: 'purple',
    popular: true,
    titles: {
      en: 'Growth All-Access',
      ar: 'باقة النمو الشاملة (Growth)',
      fr: 'Pass Croissance',
      es: 'Plan Crecimiento',
      de: 'Growth-Zugang',
      tr: 'Gelişim Paketi',
    },
    taglines: {
      en: 'Unlock all 10 career domains, AI Studio planner & full lesson library',
      ar: 'فتح جميع المسارات والدورات الـ10 بالكامل + استوديو الذكاء الاصطناعي ومنظم الدروس',
      fr: 'Débloquez les 10 domaines, Studio IA et la mémoire de coaching',
      es: 'Desbloquea los 10 campos, Estudio IA y memoria de coaching',
      de: 'Alle 10 Fachbereiche, KI-Studio & Lern-Gedächtnis',
      tr: '10 kariyer alanı, YZ Stüdyosu ve tam ders kütüphanesi',
    },
    features: {
      en: [
        'All 10 skill domains & every sub-skill course unlocked',
        'Unlimited AI Learning Studio, custom roadmaps & study organizer',
        '+15% XP earn & +20% sustainable 24h SQT mining boost',
      ],
      ar: [
        'فتح جميع المجالات الـ10 وكافة الكورسات والدروس بدون قيود',
        'استوديو التعلّم بالذكاء الاصطناعي ومنظم الدروس والخطط الشخصية بلا حدود',
        '+15% XP إضافية و+20% تعزيز للتعدين اليومي المستدام',
      ],
      fr: [
        'Tous les 10 domaines et l’intégralité des cours débloqués',
        'Studio IA illimité, feuilles de route et mémoire de coaching',
        '+15% XP et +20% sur le minage durable 24h',
      ],
      es: [
        'Los 10 campos y todos los cursos desbloqueados',
        'Estudio de Aprendizaje IA ilimitado y rutas personalizadas',
        '+15% XP y +20% en minería sostenible 24h',
      ],
      de: [
        'Alle 10 Bereiche & sämtliche Kurse freigeschaltet',
        'Unbegrenztes KI-Lernstudio & personalisierte Fahrpläne',
        '+15% XP und +20% auf das nachhaltige 24h-Mining',
      ],
      tr: [
        '10 beceri alanı ve tüm kurslar açık',
        'Sınırsız YZ Öğrenme Stüdyosu ve kişisel çalışma planı',
        '+%15 XP ve 24 saatlik madencilikte +%20 artış',
      ],
    },
  },
  {
    id: 'pro',
    pricePi: 0.314,
    durationDays: 30,
    xpBoostMultiplier: 1.25,
    miningBoostPercent: 35,
    unlocksAllCourses: true,
    unlocksLiveVoice: true,
    unlocksHdSlides: true,
    badgeColor: 'amber',
    titles: {
      en: 'Pioneer Pro Live',
      ar: 'باقة الرواد برو الصوتية (Pro Live)',
      fr: 'Pioneer Pro Live',
      es: 'Pioneer Pro Live',
      de: 'Pioneer Pro Live',
      tr: 'Pioneer Pro Canlı',
    },
    taglines: {
      en: 'Everything + Real-Time Live Voice AI Tutor & HD AI visual slides',
      ar: 'كل الدورات + محادثة صوتية حية مباشرة مع المعلم الذكي وشرائح بصرية عالية الدقة',
      fr: 'Tout débloqué + Tuteur Vocal IA en direct et visuels HD',
      es: 'Todo desbloqueado + Tutor de Voz IA en vivo y láminas HD',
      de: 'Alles inklusive + Echtzeit-KI-Sprachtutor & HD-Lernfolien',
      tr: 'Her şey dahil + Canlı Sesli YZ Öğretmen ve HD görseller',
    },
    features: {
      en: [
        'Direct Real-Time Live Voice conversation with Gemini AI Tutor',
        'All 10 domains, HD visual lesson slides & instant voice feedback',
        '+25% XP earn & +35% sustainable 24h SQT mining boost',
      ],
      ar: [
        'التحدث الصوتي الحي المباشر مع المعلم الذكي في الوقت الحقيقي',
        'جميع المجالات الـ10 + شرائح بصرية عالية الدقة وتصحيح فوري',
        '+25% XP و+35% تعزيز أقصى للتعدين المستدام',
      ],
      fr: [
        'Conversation vocale IA en temps réel avec le tuteur Gemini',
        'Tous les 10 domaines + visuels HD et retours vocaux instantanés',
        '+25% XP et +35% sur le minage durable 24h',
      ],
      es: [
        'Conversación de voz en tiempo real con el Tutor IA Gemini',
        'Todos los 10 campos + diapositivas HD y retroalimentación vocal',
        '+25% XP y +35% en minería sostenible 24h',
      ],
      de: [
        'Direktes Echtzeit-Sprachgespräch mit dem KI-Tutor',
        'Alle 10 Bereiche + HD-Lernfolien & sofortiges Sprachfeedback',
        '+25% XP und +35% nachhaltiger Mining-Boost',
      ],
      tr: [
        'Gemini YZ Öğretmen ile gerçek zamanlı canlı sesli sohbet',
        'Tüm 10 alan + HD görsel slaytlar ve anlık sesli geri bildirim',
        '+%25 XP ve +%35 sürdürülebilir SQT madencilik artışı',
      ],
    },
  },
];

export function getSubscriptionPlan(
  tierId?: SubscriptionTierId | null
): SubscriptionPlanSpec | null {
  if (!tierId || tierId === 'free') return null;
  return SUBSCRIPTION_PLANS.find((plan) => plan.id === tierId) || null;
}

export function getEffectiveSubscriptionTier(
  subscription?: MonthlySubscriptionState | null
): SubscriptionTierId {
  if (!subscription || subscription.status !== 'active') {
    return 'free';
  }
  const expiresMs = Date.parse(subscription.expiresAt || '');
  if (Number.isFinite(expiresMs) && expiresMs <= Date.now()) {
    return 'free';
  }
  if (subscription.tierId && subscription.tierId !== 'free') {
    return subscription.tierId;
  }
  if (subscription.amountPi >= 0.3) return 'pro';
  if (subscription.amountPi >= 0.085) return 'growth';
  if (subscription.amountPi >= 0.04) return 'starter';
  return 'free';
}

export function getTierRank(tier: SubscriptionTierId): number {
  switch (tier) {
    case 'pro':
      return 3;
    case 'growth':
      return 2;
    case 'starter':
      return 1;
    default:
      return 0;
  }
}

export function isSubSkillUnlocked(
  subSkillId: string,
  categoryId: string | undefined,
  starterSubSkillId: string | undefined,
  subscription?: MonthlySubscriptionState | null
): boolean {
  const tier = getEffectiveSubscriptionTier(subscription);
  if (tier === 'growth' || tier === 'pro') return true;
  const effectiveStarter = starterSubSkillId || 'sub-ai-prompts';
  if (subSkillId === effectiveStarter) return true;
  if (tier === 'starter') {
    return (
      Boolean(categoryId) &&
      (STARTER_INCLUDED_CATEGORIES as readonly string[]).includes(categoryId!)
    );
  }
  // Free users get preview access inside their 1 starter track only (limited to opening 2 lessons)
  return false;
}

export function isLessonUnlocked(
  subSkillId: string,
  categoryId: string | undefined,
  lessonOrder: number,
  starterSubSkillId: string | undefined,
  subscription?: MonthlySubscriptionState | null
): boolean {
  const tier = getEffectiveSubscriptionTier(subscription);
  if (tier === 'growth' || tier === 'pro') return true;
  const effectiveStarter = starterSubSkillId || 'sub-ai-prompts';
  if (tier === 'starter') {
    return (
      subSkillId === effectiveStarter ||
      (Boolean(categoryId) &&
        (STARTER_INCLUDED_CATEGORIES as readonly string[]).includes(categoryId!))
    );
  }
  return subSkillId === effectiveStarter && lessonOrder <= FREE_STARTER_LESSONS_LIMIT;
}

export function canUseLiveVoiceTutor(
  subscription?: MonthlySubscriptionState | null
): boolean {
  return getEffectiveSubscriptionTier(subscription) === 'pro';
}

export function canUseUnlimitedAiMentor(
  subscription?: MonthlySubscriptionState | null
): boolean {
  return getEffectiveSubscriptionTier(subscription) !== 'free';
}

export function getXpMultiplierForSubscription(
  subscription?: MonthlySubscriptionState | null
): number {
  const tier = getEffectiveSubscriptionTier(subscription);
  const spec = getSubscriptionPlan(tier);
  return spec?.xpBoostMultiplier ?? 1;
}

export function getMiningBoostPercentForSubscription(
  subscription?: MonthlySubscriptionState | null
): number {
  const tier = getEffectiveSubscriptionTier(subscription);
  const spec = getSubscriptionPlan(tier);
  return spec?.miningBoostPercent ?? 0;
}

export function formatPiAmount(amount: number, sandboxMode = false): string {
  const num = Number.isFinite(amount) ? amount : 0;
  const fixed = num === 0 ? '0' : Number(num.toFixed(4)).toString();
  return `${fixed} ${sandboxMode ? 'Test-π' : 'π'}`;
}

export function getPiUnitLabel(sandboxMode = false): string {
  return sandboxMode ? 'Test-π' : 'π';
}
