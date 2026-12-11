import { getLanguageMeta, translateTriOrMulti } from '../lib/languages';
import type { LearningBoardData, LearningLanguage } from '../types/skillquest';
import { unlockAudioEngine, type VoiceSpeed } from './voiceAudioEngine';

export type { VoiceSpeed };

export type VoicePlaybackStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'blocked'
  | 'error';

export interface ParsedMarkdownSegment {
  kind: 'text' | 'code';
  content: string;
  language?: string;
}

export interface SpokenWordOffset {
  index: number;
  word: string;
  charStart: number;
  charEnd: number;
}

export interface SpokenWordPlan {
  speakableText: string;
  words: SpokenWordOffset[];
}

export function unlockAudioPlayback(): void {
  unlockAudioEngine();
}

export function splitMarkdownSegments(raw: string): ParsedMarkdownSegment[] {
  const segments: ParsedMarkdownSegment[] = [];
  const regex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      const before = raw.slice(lastIndex, match.index).trim();
      if (before) segments.push({ kind: 'text', content: before });
    }
    segments.push({
      kind: 'code',
      language: (match[1] || 'code').trim(),
      content: match[2].replace(/\n$/, ''),
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < raw.length) {
    const rest = raw.slice(lastIndex).trim();
    if (rest) segments.push({ kind: 'text', content: rest });
  }

  return segments.length > 0 ? segments : [{ kind: 'text', content: raw }];
}

function stripInlineMarkdownMarkers(text: string): string {
  return text.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');
}

export function extractSpokenWordPlan(markdown: string): SpokenWordPlan {
  const segments = splitMarkdownSegments(markdown);
  const speakableLines: string[] = [];

  for (const seg of segments) {
    if (seg.kind === 'code') continue;
    const lines = seg.content.split('\n');
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line);
      if (headingMatch) {
        speakableLines.push(stripInlineMarkdownMarkers(headingMatch[2]).trim());
        continue;
      }

      const bulletMatch = /^[-*•]\s+(.+)$/.exec(line);
      if (bulletMatch) {
        speakableLines.push(stripInlineMarkdownMarkers(bulletMatch[1]).trim());
        continue;
      }

      const orderedMatch = /^\d+[.)]\s+(.+)$/.exec(line);
      if (orderedMatch) {
        speakableLines.push(stripInlineMarkdownMarkers(orderedMatch[1]).trim());
        continue;
      }

      speakableLines.push(stripInlineMarkdownMarkers(line).trim());
    }
  }

  const words: SpokenWordOffset[] = [];
  const joinedParts: string[] = [];
  let cursor = 0;

  for (const line of speakableLines) {
    if (!line) continue;
    if (joinedParts.length > 0) {
      joinedParts.push(' ');
      cursor += 1;
    }

    const lineWords = line.split(/\s+/).filter(Boolean);
    lineWords.forEach((w, i) => {
      if (i > 0) {
        joinedParts.push(' ');
        cursor += 1;
      }
      const charStart = cursor;
      const charEnd = cursor + w.length;
      words.push({
        index: words.length,
        word: w,
        charStart,
        charEnd,
      });
      joinedParts.push(w);
      cursor = charEnd;
    });
  }

  return {
    speakableText: joinedParts.join(''),
    words,
  };
}

export function resolveWordIndexByProgress(
  words: SpokenWordOffset[],
  progressRatio: number
): number {
  if (words.length === 0) return -1;
  const clamped = Math.max(0, Math.min(0.9999, progressRatio));
  const totalChars = words.reduce((acc, w) => acc + Math.max(2, w.word.length + 1), 0);
  const targetChar = clamped * totalChars;

  let cumulative = 0;
  for (let i = 0; i < words.length; i += 1) {
    cumulative += Math.max(2, words[i].word.length + 1);
    if (targetChar <= cumulative) {
      return words[i].index;
    }
  }
  return words[words.length - 1].index;
}

export function prepareSpeechSentences(
  markdown: string,
  language: LearningLanguage = 'en'
): string[] {
  const codeBlockNotice = translateTriOrMulti(language, {
    en: ' Refer to the code example displayed on screen. ',
    ar: ' لاحظ المثال البرمجي المعروض على الشاشة. ',
    fr: ' Référez-vous à l’exemple de code affiché à l’écran. ',
    es: ' Consulta el ejemplo de código mostrado en pantalla. ',
    de: ' Sieh dir das auf dem Bildschirm angezeigte Codebeispiel an. ',
    tr: ' Ekranda gösterilen kod örneğine göz atın. ',
  });
  const withoutCodeBlocks = markdown.replace(/```[\s\S]*?```/g, codeBlockNotice);

  const cleaned = withoutCodeBlocks
    .replace(/^#{1,4}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^[-*•]\s+/gm, '')
    .replace(/^\d+[.)]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];

  const matches = cleaned.match(/[^.!?؟]+[.!?؟]+(?:\s|$)|[^.!?؟]+$/g);
  if (!matches) return [cleaned];

  return matches.map((s) => s.trim()).filter((s) => s.length > 0);
}

export function getSpeechLocale(language: LearningLanguage): string {
  return getLanguageMeta(language).speechLocale;
}

export function resolveSentenceIndexByProgress(
  sentences: string[],
  progressRatio: number
): number {
  if (sentences.length === 0) return -1;
  const clamped = Math.max(0, Math.min(0.9999, progressRatio));
  const totalChars = sentences.reduce((acc, s) => acc + Math.max(8, s.length), 0);
  const targetChar = clamped * totalChars;

  let cumulative = 0;
  for (let i = 0; i < sentences.length; i += 1) {
    cumulative += Math.max(8, sentences[i].length);
    if (targetChar <= cumulative) {
      return i;
    }
  }
  return sentences.length - 1;
}

export interface SpokenSentenceSpan {
  index: number;
  text: string;
  wordStart: number;
  wordEnd: number;
  words: SpokenWordOffset[];
}

export function extractSpokenSentencePlan(markdown: string): SpokenSentenceSpan[] {
  const segments = splitMarkdownSegments(markdown);
  const speakableLines: string[] = [];

  for (const seg of segments) {
    if (seg.kind === 'code') continue;
    const lines = seg.content.split('\n');
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line);
      if (headingMatch) {
        speakableLines.push(stripInlineMarkdownMarkers(headingMatch[2]).trim());
        continue;
      }

      const bulletMatch = /^[-*•]\s+(.+)$/.exec(line);
      if (bulletMatch) {
        speakableLines.push(stripInlineMarkdownMarkers(bulletMatch[1]).trim());
        continue;
      }

      const orderedMatch = /^\d+[.)]\s+(.+)$/.exec(line);
      if (orderedMatch) {
        speakableLines.push(stripInlineMarkdownMarkers(orderedMatch[1]).trim());
        continue;
      }

      speakableLines.push(stripInlineMarkdownMarkers(line).trim());
    }
  }

  const fullPlan = extractSpokenWordPlan(markdown);
  if (fullPlan.words.length === 0) return [];

  const spans: SpokenSentenceSpan[] = [];
  let globalIdx = 0;

  for (const line of speakableLines) {
    if (!line) continue;
    const lineTokens = line.split(/\s+/).filter(Boolean);
    let currentWords: SpokenWordOffset[] = [];

    const flushSentence = () => {
      if (currentWords.length === 0) return;
      spans.push({
        index: spans.length,
        text: currentWords.map((w) => w.word).join(' '),
        wordStart: currentWords[0].index,
        wordEnd: currentWords[currentWords.length - 1].index,
        words: currentWords,
      });
      currentWords = [];
    };

    for (let i = 0; i < lineTokens.length; i += 1) {
      const wordObj = fullPlan.words[globalIdx];
      globalIdx += 1;
      if (!wordObj) continue;

      currentWords.push(wordObj);
      const endsSentence = /[.!?؟…]$/.test(wordObj.word);
      if (endsSentence || currentWords.length >= 20) {
        flushSentence();
      }
    }
    flushSentence();
  }

  return spans;
}

export function resolveSentenceIndexByWordIndex(
  sentenceSpans: SpokenSentenceSpan[],
  wordIndex: number
): number {
  if (sentenceSpans.length === 0) return -1;
  if (wordIndex < 0) return 0;
  for (let i = 0; i < sentenceSpans.length; i += 1) {
    if (wordIndex >= sentenceSpans[i].wordStart && wordIndex <= sentenceSpans[i].wordEnd) {
      return i;
    }
  }
  return sentenceSpans.length - 1;
}

export function formatAudioClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as Record<string, unknown>;
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

export interface VisualStepDescriptor {
  label: string;
  detail?: string;
}

export function getBoardVisualSteps(
  board: LearningBoardData,
  language: LearningLanguage = 'en'
): VisualStepDescriptor[] {
  if (board.diagramNodes && board.diagramNodes.length > 0) {
    return board.diagramNodes.map((n) => ({ label: n.label, detail: n.role }));
  }
  if (board.decisionFlow) {
    return [
      { label: board.decisionFlow.startLabel },
      { label: board.decisionFlow.conditionLabel },
      {
        label: `${board.decisionFlow.yesLabel} / ${board.decisionFlow.noLabel}`,
        detail: `${board.decisionFlow.yesOutcome} · ${board.decisionFlow.noOutcome}`,
      },
      { label: board.decisionFlow.resultLabel },
    ];
  }
  if (board.conceptMap && board.conceptMap.branches.length > 0) {
    return board.conceptMap.branches.map((b) => ({ label: b.label, detail: b.detail }));
  }
  if (board.timeline && board.timeline.length > 0) {
    return board.timeline.map((t) => ({ label: `${t.marker} · ${t.title}`, detail: t.detail }));
  }
  if (board.chartData && board.chartData.items.length > 0) {
    return board.chartData.items.map((item) => ({
      label: item.label,
      detail: `${item.value}${board.chartData?.unit ? ` ${board.chartData.unit}` : ''}`,
    }));
  }
  if (board.architectureLayers && board.architectureLayers.length > 0) {
    return board.architectureLayers.map((l) => ({ label: l.layer, detail: l.role }));
  }
  if (board.steps && board.steps.length > 0) {
    return board.steps.map((s) => ({ label: s.title, detail: s.detail }));
  }
  if (board.comparison && board.comparison.rows.length > 0) {
    return board.comparison.rows.map((r) => ({ label: r[0] ?? '', detail: r[1] }));
  }
  if (board.keyTakeaways && board.keyTakeaways.length > 0) {
    const takeawayLabel = translateTriOrMulti(language, {
      en: 'Takeaway',
      ar: 'الخلاصة',
      fr: 'Point clé',
      es: 'Idea clave',
      de: 'Merksatz',
      tr: 'Özet',
    });
    return board.keyTakeaways.map((k, idx) => ({
      label: `${takeawayLabel} ${idx + 1}`,
      detail: k,
    }));
  }
  return [];
}

export interface ProgressiveRevealState {
  revealedCount: number;
  activeIndex: number;
}

export function computeProgressiveRevealState(params: {
  totalItems: number;
  activeSentenceIndex: number;
  totalSentences: number;
  playbackProgressRatio: number;
  playbackStatus: VoicePlaybackStatus;
  hasFinishedPlayback: boolean;
  revealAllOverride: boolean;
}): ProgressiveRevealState {
  const {
    totalItems,
    activeSentenceIndex,
    totalSentences,
    playbackProgressRatio,
    playbackStatus,
    hasFinishedPlayback,
    revealAllOverride,
  } = params;

  if (totalItems <= 0) {
    return { revealedCount: 0, activeIndex: -1 };
  }

  if (revealAllOverride || hasFinishedPlayback) {
    return { revealedCount: totalItems, activeIndex: -1 };
  }

  if (playbackStatus === 'blocked' || playbackStatus === 'error') {
    return { revealedCount: totalItems, activeIndex: 0 };
  }

  if (playbackStatus === 'idle' && playbackProgressRatio <= 0 && activeSentenceIndex < 0) {
    return { revealedCount: 1, activeIndex: 0 };
  }

  const sentenceRatio =
    totalSentences > 0 && activeSentenceIndex >= 0
      ? activeSentenceIndex / Math.max(1, totalSentences)
      : 0;
  const effectiveRatio = Math.max(
    0,
    Math.min(0.9999, playbackProgressRatio > 0 ? playbackProgressRatio : sentenceRatio)
  );
  const activeIndex = Math.min(totalItems - 1, Math.floor(effectiveRatio * totalItems));
  const revealedCount = Math.max(1, Math.min(totalItems, activeIndex + 1));

  return { revealedCount, activeIndex };
}
