import type { LearningLanguage } from '../types/skillquest';

export interface LanguageOptionMeta {
  code: LearningLanguage;
  shortCode: string;
  nativeLabel: string;
  englishName: string;
  speechLocale: string;
  defaultSpeechSpeed: 1 | 1.1 | 1.15;
  rtl: boolean;
}

export const SUPPORTED_LANGUAGES: LanguageOptionMeta[] = [
  {
    code: 'en',
    shortCode: 'EN',
    nativeLabel: 'English',
    englishName: 'English',
    speechLocale: 'en-US',
    defaultSpeechSpeed: 1,
    rtl: false,
  },
  {
    code: 'ar',
    shortCode: 'AR',
    nativeLabel: 'العربية',
    englishName: 'Arabic',
    speechLocale: 'ar-SA',
    defaultSpeechSpeed: 1.15,
    rtl: true,
  },
  {
    code: 'fr',
    shortCode: 'FR',
    nativeLabel: 'Français',
    englishName: 'French',
    speechLocale: 'fr-FR',
    defaultSpeechSpeed: 1,
    rtl: false,
  },
  {
    code: 'es',
    shortCode: 'ES',
    nativeLabel: 'Español',
    englishName: 'Spanish',
    speechLocale: 'es-ES',
    defaultSpeechSpeed: 1,
    rtl: false,
  },
  {
    code: 'de',
    shortCode: 'DE',
    nativeLabel: 'Deutsch',
    englishName: 'German',
    speechLocale: 'de-DE',
    defaultSpeechSpeed: 1,
    rtl: false,
  },
  {
    code: 'tr',
    shortCode: 'TR',
    nativeLabel: 'Türkçe',
    englishName: 'Turkish',
    speechLocale: 'tr-TR',
    defaultSpeechSpeed: 1,
    rtl: false,
  },
];

export function normalizeLearningLanguage(value: unknown): LearningLanguage {
  if (
    value === 'ar' ||
    value === 'fr' ||
    value === 'es' ||
    value === 'de' ||
    value === 'tr' ||
    value === 'en'
  ) {
    return value;
  }
  return 'en';
}

export function getLanguageMeta(lang: LearningLanguage): LanguageOptionMeta {
  return SUPPORTED_LANGUAGES.find((l) => l.code === lang) ?? SUPPORTED_LANGUAGES[0];
}

export function getDefaultSpeedForLanguage(lang: LearningLanguage): 1 | 1.1 | 1.15 {
  return getLanguageMeta(lang).defaultSpeechSpeed;
}

export type AiVoicePreset = 'Charon' | 'Kore' | 'Puck' | 'Fenrir' | 'Zephyr';

export interface FluentAiVoiceMeta {
  id: AiVoicePreset;
  labels: Record<LearningLanguage, string>;
}

export const FLUENT_AI_VOICES: FluentAiVoiceMeta[] = [
  {
    id: 'Charon',
    labels: {
      en: 'Charon (Warm Mentor)',
      ar: 'كارون (معلّم دافئ وفصيح)',
      fr: 'Charon (Mentor chaleureux)',
      es: 'Charon (Mentor cálido)',
      de: 'Charon (Warmer Mentor)',
      tr: 'Charon (Sıcak Eğitmen)',
    },
  },
  {
    id: 'Kore',
    labels: {
      en: 'Kore (Expressive)',
      ar: 'كوري (صوت تعبيري واضح)',
      fr: 'Kore (Voix expressive)',
      es: 'Kore (Voz expresiva)',
      de: 'Kore (Ausdrucksstark)',
      tr: 'Kore (Etkileyici Ses)',
    },
  },
  {
    id: 'Puck',
    labels: {
      en: 'Puck (Lively)',
      ar: 'باك (نبرة حيوية وواضحة)',
      fr: 'Puck (Dynamique)',
      es: 'Puck (Dinámico)',
      de: 'Puck (Lebendig)',
      tr: 'Puck (Canlı Anlatım)',
    },
  },
  {
    id: 'Fenrir',
    labels: {
      en: 'Fenrir (Deep Focus)',
      ar: 'فنرير (صوت هادئ وعميق)',
      fr: 'Fenrir (Posé et profond)',
      es: 'Fenrir (Voz profunda)',
      de: 'Fenrir (Ruhig & tief)',
      tr: 'Fenrir (Derin ve Sakin)',
    },
  },
  {
    id: 'Zephyr',
    labels: {
      en: 'Zephyr (Bright)',
      ar: 'زفير (نبرة مشرقة وسلسة)',
      fr: 'Zephyr (Clair et fluide)',
      es: 'Zephyr (Claro y fluido)',
      de: 'Zephyr (Klar & fließend)',
      tr: 'Zephyr (Akıcı ve Net)',
    },
  },
];

export function getLocalizedAiVoiceLabel(
  voice: AiVoicePreset,
  language: LearningLanguage
): string {
  const found = FLUENT_AI_VOICES.find((v) => v.id === voice) ?? FLUENT_AI_VOICES[0];
  return found.labels[language] ?? found.labels.en;
}

const VOICE_PREF_KEY = 'skillquest.aiVoiceName';

export function getPreferredAiVoice(): AiVoicePreset {
  if (typeof window === 'undefined') return 'Charon';
  try {
    const raw = window.localStorage.getItem(VOICE_PREF_KEY);
    if (
      raw === 'Charon' ||
      raw === 'Kore' ||
      raw === 'Puck' ||
      raw === 'Fenrir' ||
      raw === 'Zephyr'
    ) {
      return raw;
    }
  } catch {
    // ignore storage read error
  }
  return 'Charon';
}

export function setPreferredAiVoice(voice: AiVoicePreset): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICE_PREF_KEY, voice);
  } catch {
    // ignore storage write error
  }
}

export function translateTriOrMulti<T>(
  language: LearningLanguage,
  map: Partial<Record<LearningLanguage, T>> & { en: T; ar?: T; fr?: T }
): T {
  return map[language] ?? map.en;
}
