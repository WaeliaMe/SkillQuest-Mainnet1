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

export type AiVoicePreset = 'Zephyr' | 'Kore' | 'Puck';

export const FLUENT_AI_VOICES: { id: AiVoicePreset; label: string; arLabel: string }[] = [
  { id: 'Zephyr', label: 'Zephyr (Fluent)', arLabel: 'Zephyr (طليق)' },
  { id: 'Kore', label: 'Kore (Warm)', arLabel: 'Kore (دافئ)' },
  { id: 'Puck', label: 'Puck (Crisp)', arLabel: 'Puck (واضح)' },
];

const VOICE_PREF_KEY = 'skillquest.aiVoiceName';

export function getPreferredAiVoice(): AiVoicePreset {
  if (typeof window === 'undefined') return 'Zephyr';
  try {
    const raw = window.localStorage.getItem(VOICE_PREF_KEY);
    if (raw === 'Zephyr' || raw === 'Kore' || raw === 'Puck') {
      return raw;
    }
  } catch {
    // ignore storage read error
  }
  return 'Zephyr';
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
