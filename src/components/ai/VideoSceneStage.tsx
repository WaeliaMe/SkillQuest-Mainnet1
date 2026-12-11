import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Lightbulb,
  Loader2,
  PieChart as PieChartIcon,
  RotateCcw,
  Sparkles,
  XCircle,
} from '@/src/components/ui/lucideIcons';
import { useSkillQuest } from '../../context/SkillQuestContext';
import { getLanguageMeta, translateTriOrMulti } from '../../lib/languages';
import { aiTutorService } from '../../services/aiTutorService';
import type {
  LearningBoardData,
  LearningLanguage,
  VideoLessonScene,
} from '../../types/skillquest';

interface VideoSceneStageProps {
  scenes: VideoLessonScene[];
  activeSceneIndex: number;
  lessonTitle?: string;
  onSelectScene: (index: number) => void;
  board: LearningBoardData;
  isLiveAiBoard: boolean;
  language: LearningLanguage;
  categoryId?: string;
  playbackRatio: number;
  isPlaying: boolean;
  revealedCount: number;
  activeElementIndex: number;
  totalVisualSteps: number;
  revealAll: boolean;
  onToggleRevealAll: () => void;
  activeInspectLabel: string | null;
  onInspectElement: (label: string, detail?: string) => void;
  onPracticePrompt: (prompt: string) => void;
  onSlideReadyChange?: (ready: boolean) => void;
}

type CachedSlideEntry =
  | { dataUrl: string; model: string; provider?: 'gemini' | 'openai' }
  | 'loading'
  | 'unavailable';

const MAX_CLIENT_SLIDE_CACHE = 200;
const globalSlideImageCache = new Map<string, CachedSlideEntry>();
const globalInFlightSlidePromises = new Map<string, Promise<void>>();

function setGlobalSlideCache(key: string, value: CachedSlideEntry) {
  if (globalSlideImageCache.size >= MAX_CLIENT_SLIDE_CACHE && !globalSlideImageCache.has(key)) {
    const oldestKey = globalSlideImageCache.keys().next().value;
    if (oldestKey) globalSlideImageCache.delete(oldestKey);
  }
  globalSlideImageCache.set(key, value);
}

const ACCENT_HEX: Record<'purple' | 'cyan' | 'lime' | 'amber' | 'rose', string> = {
  cyan: '#38BDF8',
  purple: '#8B5CF6',
  lime: '#B6F36A',
  amber: '#FBBF24',
  rose: '#FB7185',
};

const ACCENT_BORDER: Record<'purple' | 'cyan' | 'lime' | 'amber', string> = {
  cyan: 'border-[#38BDF8]/55 bg-[#081938]/88 text-[#7DD3FC]',
  purple: 'border-[#8B5CF6]/55 bg-[#15123D]/88 text-[#DDD6FE]',
  lime: 'border-[#B6F36A]/55 bg-[#0E2420]/88 text-[#D9F99D]',
  amber: 'border-[#FBBF24]/55 bg-[#231B0B]/88 text-[#FDE68A]',
};

const EXAMPLE_REGEX = /^(مثال(?:\s*(?:عملي|تطبيقي|واقعي))?|example|exemple|ejemplo|beispiel|örnek)\s*[:：\-]/i;

function stripExamplePrefix(text: string): string {
  return text.replace(EXAMPLE_REGEX, '').trim();
}

export function VideoSceneStage({
  scenes,
  activeSceneIndex,
  lessonTitle,
  onSelectScene,
  board,
  language,
  categoryId,
  onInspectElement,
  onSlideReadyChange,
}: VideoSceneStageProps) {
  const { isProSubscribed } = useSkillQuest();
  const prefersReducedMotion = useReducedMotion();
  const langMeta = getLanguageMeta(language);
  const isAr = langMeta.rtl;
  const dir = isAr ? 'rtl' : 'ltr';

  // Always generate wide 16:9 presentation visuals so slides never turn into tall narrow strips
  const targetAspectRatio = '16:9' as const;

  const safeIdx = Math.max(0, Math.min(scenes.length - 1, activeSceneIndex));
  const activeScene = scenes[safeIdx];

  const prevIdxRef = useRef<number>(safeIdx);
  const slideDir = safeIdx >= prevIdxRef.current ? 1 : -1;
  useEffect(() => {
    prevIdxRef.current = safeIdx;
  }, [safeIdx]);

  const [, setCacheTick] = useState(0);
  const [failedRenderKeys, setFailedRenderKeys] = useState<Record<string, boolean>>({});
  const readyCallbackRef = useRef(onSlideReadyChange);
  readyCallbackRef.current = onSlideReadyChange;

  const makeCacheKey = useCallback(
    (scene: VideoLessonScene, idx: number) =>
      `${scene.id}::${idx + 1}/${scenes.length}::${language}::${targetAspectRatio}::${isProSubscribed ? 'hd' : 'lite'}::${scene.title}::${scene.imagePrompt ?? ''}`,
    [isProSubscribed, language, scenes.length]
  );

  const buildPresentationPrompt = useCallback(
    (scene: VideoLessonScene, idx: number) => {
      const langLabel = langMeta.englishName;
      const highlightsSummary = (scene.highlights ?? []).slice(0, 3).join(' | ');
      const baseConcept =
        scene.imagePrompt || `${scene.title}: ${scene.takeaway || scene.narration}`;
      return [
        `Educational presentation background visual (${scene.visualKind}) for ${langLabel} lesson.`,
        `Slide ${idx + 1} of ${scenes.length}: ${scene.title}.`,
        `Concept to illustrate visually with shapes and icons: ${baseConcept}.`,
        scene.takeaway ? `Theme: ${scene.takeaway}.` : '',
        highlightsSummary ? `Visual motifs: ${highlightsSummary}.` : '',
        `Full-bleed dark indigo atmospheric illustration, pure visual artwork without text clutter.`,
      ]
        .filter(Boolean)
        .join(' ')
        .slice(0, 1800);
    },
    [langMeta.englishName, scenes.length]
  );

  const requestSlideForScene = useCallback(
    async (scene: VideoLessonScene, idx: number, forceRetry = false): Promise<void> => {
      const key = makeCacheKey(scene, idx);
      const existingPromise = globalInFlightSlidePromises.get(key);
      if (existingPromise) return existingPromise;

      const currentEntry = globalSlideImageCache.get(key);
      if (!forceRetry && currentEntry && currentEntry !== 'unavailable') {
        return;
      }

      if (forceRetry) {
        setFailedRenderKeys((prev) => {
          if (!prev[key]) return prev;
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }

      setGlobalSlideCache(key, 'loading');
      setCacheTick((t) => t + 1);

      const work = (async () => {
        const retryDelays = [0, 400];
        let succeeded = false;

        for (let attempt = 0; attempt < retryDelays.length; attempt += 1) {
          if (retryDelays[attempt] > 0) {
            await new Promise((resolve) => window.setTimeout(resolve, retryDelays[attempt]));
          }
          try {
            const res = await aiTutorService.requestSceneImage({
              prompt: buildPresentationPrompt(scene, idx),
              quality: isProSubscribed ? 'hd' : 'lite',
              providerPreference: 'gemini',
              aspectRatio: targetAspectRatio,
              useSearchGrounding: false,
              sceneNumber: idx + 1,
              totalScenes: scenes.length,
              lessonTitle,
              language,
            });
            setGlobalSlideCache(key, {
              dataUrl: res.dataUrl,
              model: res.model,
              provider: res.provider,
            });
            succeeded = true;
            break;
          } catch {
            // Retry once before using pure gradient stage
          }
        }

        if (!succeeded) {
          setGlobalSlideCache(key, 'unavailable');
        }
        setCacheTick((t) => t + 1);
      })().finally(() => {
        globalInFlightSlidePromises.delete(key);
      });

      globalInFlightSlidePromises.set(key, work);
      return work;
    },
    [buildPresentationPrompt, isProSubscribed, language, lessonTitle, makeCacheKey, scenes.length]
  );

  // Load visible active session visual first, then gently preload up to next 3 slides sequentially
  useEffect(() => {
    if (!activeScene || scenes.length === 0) return;
    let cancelled = false;

    const orderedIndices: number[] = [safeIdx];
    for (let i = safeIdx + 1; i < Math.min(scenes.length, safeIdx + 4); i += 1) {
      orderedIndices.push(i);
    }

    const runQueue = async () => {
      const firstIdx = orderedIndices[0];
      if (typeof firstIdx === 'number' && scenes[firstIdx]) {
        await requestSlideForScene(scenes[firstIdx], firstIdx);
      }

      for (let pos = 1; pos < orderedIndices.length; pos += 1) {
        if (cancelled) break;
        const idx = orderedIndices[pos];
        const sc = scenes[idx];
        if (!sc) continue;
        const key = makeCacheKey(sc, idx);
        const existing = globalSlideImageCache.get(key);
        if (!existing || existing === 'unavailable') {
          await new Promise((resolve) => window.setTimeout(resolve, 250));
          if (cancelled) break;
          await requestSlideForScene(sc, idx);
        }
      }
    };

    void runQueue();
    return () => {
      cancelled = true;
    };
  }, [activeScene, makeCacheKey, requestSlideForScene, safeIdx, scenes]);

  // Keyboard arrow navigation between presentation slides
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'ArrowRight') {
        const target = isAr ? safeIdx - 1 : safeIdx + 1;
        if (target >= 0 && target < scenes.length) onSelectScene(target);
      } else if (e.key === 'ArrowLeft') {
        const target = isAr ? safeIdx + 1 : safeIdx - 1;
        if (target >= 0 && target < scenes.length) onSelectScene(target);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isAr, onSelectScene, safeIdx, scenes.length]);

  const sceneCacheKey = activeScene ? makeCacheKey(activeScene, safeIdx) : '';
  const currentImageState = sceneCacheKey ? globalSlideImageCache.get(sceneCacheKey) : undefined;
  const hasGeneratedSlide =
    typeof currentImageState === 'object' &&
    Boolean(currentImageState?.dataUrl) &&
    !failedRenderKeys[sceneCacheKey];
  const isLoadingArtwork = currentImageState === 'loading' || currentImageState === undefined;
  const isUnavailable =
    currentImageState === 'unavailable' || Boolean(failedRenderKeys[sceneCacheKey]);

  // Centered slide visual is rendered immediately in crisp HTML/SVG, so voice starts cleanly without waiting
  useEffect(() => {
    readyCallbackRef.current?.(Boolean(activeScene));
  }, [activeScene, sceneCacheKey]);

  // Extract concrete practical example text for this slide from highlights, board.keyTakeaways, or scene metadata
  const concreteExampleText = useMemo(() => {
    if (!activeScene) return '';
    const fromHighlight = (activeScene.highlights ?? []).find((h) => EXAMPLE_REGEX.test(h.trim()));
    if (fromHighlight) return stripExamplePrefix(fromHighlight);

    const boardExample = (board.keyTakeaways ?? []).find((t) => EXAMPLE_REGEX.test(t.trim()));
    if (boardExample && (activeScene.visualKind === 'example' || safeIdx % 2 === 1)) {
      return stripExamplePrefix(boardExample);
    }

    if (activeScene.visualKind === 'example' && activeScene.takeaway) {
      return stripExamplePrefix(activeScene.takeaway);
    }

    const secondaryHighlight = (activeScene.highlights ?? [])[1];
    if (secondaryHighlight) return stripExamplePrefix(secondaryHighlight);

    return (
      stripExamplePrefix(boardExample ?? '') ||
      activeScene.takeaway ||
      activeScene.narration.split(/(?<=[.!?؟])\s+/)[0] ||
      ''
    );
  }, [activeScene, board.keyTakeaways, safeIdx]);

  if (!activeScene) return null;

  const slideOffset = isAr ? -slideDir * 36 : slideDir * 36;
  const rawHighlights = (activeScene.highlights ?? []).filter((h) => Boolean(h && h.trim()));
  const conceptHighlights = rawHighlights
    .filter((h) => !EXAMPLE_REGEX.test(h.trim()))
    .slice(0, 3);
  const displayHighlights = (conceptHighlights.length > 0 ? conceptHighlights : rawHighlights).slice(0, 3);
  const analogyBlocks = (activeScene.analogyBlocks ?? []).slice(0, 4);

  const isCodeCategory =
    categoryId === 'programming-software' ||
    categoryId === 'artificial-intelligence' ||
    categoryId === 'cybersecurity';

  const exampleBannerLabel = translateTriOrMulti(language, {
    en: 'Practical Example',
    ar: 'مثال تطبيقي',
    fr: 'Exemple pratique',
    es: 'Ejemplo práctico',
    de: 'Praxisbeispiel',
    tr: 'Pratik Örnek',
  });

  // Derive 3-4 connected diagram nodes tailored to the active slide
  const diagramFlowNodes: Array<{
    badge: string;
    label: string;
    detail?: string;
    accent: 'purple' | 'cyan' | 'lime' | 'amber';
  }> = (() => {
    if (analogyBlocks.length >= 2) {
      return analogyBlocks.slice(0, 3).map((b, i) => ({
        badge: b.badge || `0${i + 1}`,
        label: b.label,
        detail: b.sublabel,
        accent: b.accent ?? (i === 0 ? 'cyan' : i === 1 ? 'amber' : 'lime'),
      }));
    }
    if (displayHighlights.length >= 2) {
      const accents: Array<'cyan' | 'purple' | 'lime'> = ['cyan', 'purple', 'lime'];
      return displayHighlights.slice(0, 3).map((item, i) => ({
        badge: `0${i + 1}`,
        label: item,
        accent: accents[i % accents.length],
      }));
    }
    if (board.diagramNodes && board.diagramNodes.length >= 2) {
      const accents: Array<'cyan' | 'purple' | 'lime' | 'amber'> = ['cyan', 'purple', 'amber', 'lime'];
      return board.diagramNodes.slice(0, 3).map((n, i) => ({
        badge: `0${i + 1}`,
        label: n.label,
        detail: n.role,
        accent: accents[i % accents.length],
      }));
    }
    if (board.conceptMap?.branches && board.conceptMap.branches.length >= 2) {
      const accents: Array<'cyan' | 'purple' | 'lime'> = ['cyan', 'purple', 'lime'];
      return board.conceptMap.branches.slice(0, 3).map((br, i) => ({
        badge: `0${i + 1}`,
        label: br.label,
        detail: br.detail,
        accent: accents[i % accents.length],
      }));
    }
    return [
      {
        badge: '01',
        label: activeScene.keyword || activeScene.title,
        detail: displayHighlights[0] ?? activeScene.takeaway,
        accent: 'cyan',
      },
      {
        badge: '02',
        label: exampleBannerLabel,
        detail: concreteExampleText.slice(0, 72),
        accent: 'amber',
      },
      {
        badge: '03',
        label: translateTriOrMulti(language, {
          en: 'Mastery Check',
          ar: 'النتيجة والإتقان',
          fr: 'Maîtrise',
          es: 'Dominio',
          de: 'Ergebnis',
          tr: 'Ustalık',
        }),
        detail: (activeScene.takeaway ?? '').slice(0, 72),
        accent: 'lime',
      },
    ];
  })();

  // Derive chart bars for 'chart' visualKind
  const chartItems: Array<{ label: string; value: number; accent: 'cyan' | 'purple' | 'amber' | 'lime' }> = (() => {
    if (board.chartData?.items && board.chartData.items.length >= 2) {
      const accents: Array<'cyan' | 'purple' | 'amber' | 'lime'> = ['cyan', 'purple', 'amber', 'lime'];
      return board.chartData.items.slice(0, 4).map((it, idx) => ({
        label: it.label,
        value: Math.max(12, Math.min(100, Math.round(Number(it.value) || 40))),
        accent: it.highlight ? 'lime' : accents[idx % accents.length],
      }));
    }
    const labels = [
      translateTriOrMulti(language, { en: 'Baseline', ar: 'البداية', fr: 'Base', es: 'Base', de: 'Basis', tr: 'Başlangıç' }),
      translateTriOrMulti(language, { en: 'Structure', ar: 'البنية', fr: 'Structure', es: 'Estructura', de: 'Struktur', tr: 'Yapı' }),
      translateTriOrMulti(language, { en: 'Practice', ar: 'التطبيق', fr: 'Pratique', es: 'Práctica', de: 'Praxis', tr: 'Pratik' }),
      translateTriOrMulti(language, { en: 'Mastery', ar: 'الإتقان', fr: 'Maîtrise', es: 'Dominio', de: 'Meister', tr: 'Ustalık' }),
    ];
    return [
      { label: labels[0], value: 32, accent: 'cyan' },
      { label: labels[1], value: 58, accent: 'purple' },
      { label: labels[2], value: 82, accent: 'amber' },
      { label: labels[3], value: 96, accent: 'lime' },
    ];
  })();

  // Derive segmented donut slices for 'pie' visualKind
  const pieSlices: Array<{ label: string; pct: number; color: string; detail?: string }> = (() => {
    if (board.pieData?.slices && board.pieData.slices.length >= 2) {
      const raw = board.pieData.slices.slice(0, 4);
      const sum = raw.reduce((acc, s) => acc + Math.max(1, Number(s.value) || 0), 0) || 100;
      const palette = ['#38BDF8', '#8B5CF6', '#B6F36A', '#FBBF24'];
      return raw.map((s, idx) => ({
        label: s.label,
        pct: Math.round((Math.max(1, Number(s.value) || 0) / sum) * 100),
        color: palette[idx % palette.length],
        detail: s.detail,
      }));
    }
    return [
      {
        label: activeScene.keyword || displayHighlights[0]?.slice(0, 26) || 'Core',
        pct: 45,
        color: '#38BDF8',
      },
      {
        label: displayHighlights[1]?.slice(0, 26) || exampleBannerLabel,
        pct: 35,
        color: '#8B5CF6',
      },
      {
        label: translateTriOrMulti(language, {
          en: 'Verification',
          ar: 'المراجعة والتحقق',
          fr: 'Vérification',
          es: 'Verificación',
          de: 'Prüfung',
          tr: 'Doğrulama',
        }),
        pct: 20,
        color: '#B6F36A',
      },
    ];
  })();

  const conicGradientStr = (() => {
    let acc = 0;
    const stops = pieSlices.map((sl) => {
      const start = acc;
      const end = Math.min(100, acc + sl.pct);
      acc = end;
      return `${sl.color} ${start}% ${end}%`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  })();

  // Derive side-by-side comparison points for 'comparison' visualKind
  const comparisonData: {
    avoidTitle: string;
    avoidPoints: string[];
    bestTitle: string;
    bestPoints: string[];
  } = (() => {
    if (board.comparison && board.comparison.rows.length > 0) {
      const headers = board.comparison.headers ?? [];
      const rows = board.comparison.rows.slice(0, 3);
      return {
        avoidTitle:
          headers[0] ||
          translateTriOrMulti(language, {
            en: 'Common Mistake',
            ar: 'خطأ شائع يُضعف الفهم',
            fr: 'Erreur fréquente',
            es: 'Error común',
            de: 'Häufiger Fehler',
            tr: 'Yaygın Hata',
          }),
        avoidPoints: rows.map((r) => r[0]).filter((v): v is string => Boolean(v && v.trim())),
        bestTitle:
          headers[headers.length > 2 ? 2 : 1] ||
          translateTriOrMulti(language, {
            en: 'Correct Practice',
            ar: 'الأسلوب المنهجي الصحيح',
            fr: 'Bonne pratique',
            es: 'Práctica correcta',
            de: 'Richtige Methode',
            tr: 'Doğru Yaklaşım',
          }),
        bestPoints: rows
          .map((r) => r[r.length > 2 ? 2 : 1] ?? r[1])
          .filter((v): v is string => Boolean(v && v.trim())),
      };
    }
    return {
      avoidTitle: translateTriOrMulti(language, {
        en: 'Common Mistake',
        ar: 'خطأ شائع يُضعف الفهم',
        fr: 'Erreur fréquente',
        es: 'Error común',
        de: 'Häufiger Fehler',
        tr: 'Yaygın Hata',
      }),
      avoidPoints: [
        translateTriOrMulti(language, {
          en: `Memorizing "${activeScene.keyword || activeScene.title}" without testing a real example`,
          ar: `حفظ "${activeScene.keyword || activeScene.title}" نظرياً دون ربطه بمثال عملي واضح`,
          fr: `Mémoriser « ${activeScene.keyword || activeScene.title} » sans exemple réel`,
          es: `Memorizar "${activeScene.keyword || activeScene.title}" sin un ejemplo real`,
          de: `„${activeScene.keyword || activeScene.title}“ ohne Praxisbeispiel auswendig lernen`,
          tr: `"${activeScene.keyword || activeScene.title}" kavramını örnek görmeden ezberlemek`,
        }),
        translateTriOrMulti(language, {
          en: 'Skipping verification of context before moving on',
          ar: 'الانتقال للخطوة التالية قبل التحقق من صحة المعطيات والسياق',
          fr: 'Passer à la suite sans vérifier le contexte',
          es: 'Avanzar sin comprobar el contexto exacto',
          de: 'Weitergehen ohne Kontextprüfung',
          tr: 'Bağlamı doğrulamadan ilerlemek',
        }),
      ],
      bestTitle: translateTriOrMulti(language, {
        en: 'Correct Practice',
        ar: 'الأسلوب المنهجي الصحيح',
        fr: 'Bonne pratique',
        es: 'Práctica correcta',
        de: 'Richtige Methode',
        tr: 'Doğru Yaklaşım',
      }),
      bestPoints: [
        displayHighlights[0] || activeScene.takeaway || activeScene.title,
        concreteExampleText || displayHighlights[1] || activeScene.takeaway || activeScene.title,
      ].filter(Boolean),
    };
  })();

  const renderExampleCallout = (text: string) => {
    if (!text) return null;
    return (
      <div
        onClick={() => onInspectElement(exampleBannerLabel, text)}
        className="w-full max-w-2xl mx-auto rounded-2xl border border-[#FBBF24]/45 bg-[#1B170A]/88 backdrop-blur-md px-4 py-2.5 text-start flex items-start gap-2.5 shadow-[0_10px_28px_-14px_rgba(251,191,36,0.45)] cursor-pointer hover:border-[#FBBF24]/75 transition-colors"
      >
        <div className="mt-0.5 w-6 h-6 rounded-lg bg-[#FBBF24]/20 border border-[#FBBF24]/40 flex items-center justify-center shrink-0">
          <Lightbulb className="w-3.5 h-3.5 text-[#FDE68A]" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <span className="block text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wide text-[#FDE68A]">
            {exampleBannerLabel}
          </span>
          <p className="text-xs sm:text-sm font-medium text-[#FEF3C7] leading-relaxed break-words">
            {text}
          </p>
        </div>
      </div>
    );
  };

  const renderVisualExplanation = () => {
    // 1. CONNECTED DIAGRAM FLOW
    if (activeScene.visualKind === 'diagram') {
      return (
        <div className="w-full space-y-3">
          <div className="w-full flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2 sm:gap-2.5">
            {diagramFlowNodes.map((node, ni) => (
              <React.Fragment key={ni}>
                <button
                  type="button"
                  onClick={() => onInspectElement(node.label, node.detail)}
                  className={`flex-1 min-w-0 rounded-2xl border px-3.5 py-2.5 text-start sm:text-center backdrop-blur-md shadow-lg transition-transform hover:scale-[1.015] ${ACCENT_BORDER[node.accent]}`}
                >
                  <span className="inline-block px-2 py-0.5 rounded-full bg-black/35 border border-white/15 text-[10px] font-extrabold mb-1">
                    {node.badge}
                  </span>
                  <p className="text-xs sm:text-sm font-bold text-white leading-snug break-words">
                    {node.label}
                  </p>
                  {node.detail && (
                    <p className="mt-1 text-[11px] text-[#E2E8F0] leading-snug break-words">
                      {node.detail}
                    </p>
                  )}
                </button>
                {ni < diagramFlowNodes.length - 1 && (
                  <div className="flex items-center justify-center shrink-0 text-[#38BDF8]">
                    <ArrowDown className="w-4 h-4 sm:hidden" aria-hidden="true" />
                    <ArrowRight
                      className={`hidden sm:block w-4 h-4 ${isAr ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
          {renderExampleCallout(concreteExampleText)}
        </div>
      );
    }

    // 2. ANALYTICS BAR CHART + RISING TREND CURVE
    if (activeScene.visualKind === 'chart') {
      return (
        <div className="w-full space-y-3">
          <div className="w-full max-w-2xl mx-auto rounded-2xl border border-[#38BDF8]/40 bg-[#08122B]/88 backdrop-blur-md px-4 py-3.5 shadow-xl">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#7DD3FC]">
                <BarChart3 className="w-4 h-4" aria-hidden="true" />
                <span>
                  {board.chartData?.title ||
                    translateTriOrMulti(language, {
                      en: 'Visual Impact & Progression',
                      ar: 'رسم بياني توضيحي للتقدّم والأثر',
                      fr: 'Courbe de progression visuelle',
                      es: 'Gráfico de impacto y progreso',
                      de: 'Fortschritts- & Wirkungsdiagramm',
                      tr: 'Görsel İlerleme Grafiği',
                    })}
                </span>
              </div>
              <span className="text-[10px] font-bold text-[#94A3B8] tabular-nums">
                {board.chartData?.unit ?? '%'}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2 sm:gap-4 items-end h-28 sm:h-32 pt-4 pb-1 px-1 border-b border-white/15">
              {chartItems.map((bar, bi) => {
                const barColor = ACCENT_HEX[bar.accent];
                return (
                  <button
                    key={bi}
                    type="button"
                    onClick={() => onInspectElement(bar.label, `${bar.value}${board.chartData?.unit ?? '%'}`)}
                    className="h-full flex flex-col items-center justify-end gap-1 group"
                  >
                    <span className="text-[10px] sm:text-xs font-extrabold text-white tabular-nums">
                      {bar.value}
                      {board.chartData?.unit ?? '%'}
                    </span>
                    <div className="w-full max-w-[44px] h-full flex items-end justify-center">
                      <div
                        style={{
                          height: `${bar.value}%`,
                          background: `linear-gradient(180deg, ${barColor} 0%, ${barColor}55 100%)`,
                          borderColor: barColor,
                        }}
                        className="w-full rounded-t-xl border-t-2 border-x transition-all group-hover:brightness-110 shadow-[0_-4px_14px_-4px_rgba(56,189,248,0.45)]"
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-4 gap-2 sm:gap-4 pt-1.5 px-1">
              {chartItems.map((bar, bi) => (
                <span
                  key={bi}
                  className="text-center text-[10px] sm:text-xs font-semibold text-[#CBD5E1] leading-tight break-words"
                >
                  {bar.label}
                </span>
              ))}
            </div>
          </div>
          {renderExampleCallout(concreteExampleText)}
        </div>
      );
    }

    // 3. SEGMENTED DONUT PIE BREAKDOWN
    if (activeScene.visualKind === 'pie') {
      return (
        <div className="w-full space-y-3">
          <div className="w-full max-w-2xl mx-auto rounded-2xl border border-[#8B5CF6]/45 bg-[#0A1330]/88 backdrop-blur-md px-4 py-3.5 shadow-xl">
            <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs font-extrabold text-[#DDD6FE] mb-3">
              <PieChartIcon className="w-4 h-4 text-[#B6F36A]" aria-hidden="true" />
              <span>
                {board.pieData?.title ||
                  translateTriOrMulti(language, {
                    en: 'Proportional Concept Breakdown',
                    ar: 'توزيع النسب والعناصر الأساسية',
                    fr: 'Répartition des éléments clés',
                    es: 'Distribución proporcional',
                    de: 'Anteilige Aufschlüsselung',
                    tr: 'Oransal Dağılım',
                  })}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-6">
              <div
                style={{ background: conicGradientStr }}
                className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full shrink-0 flex items-center justify-center shadow-[0_0_24px_rgba(139,92,246,0.35)]"
              >
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#0A1330] border border-white/15 flex items-center justify-center text-center px-1">
                  <span className="text-[10px] font-extrabold text-white leading-tight tabular-nums">
                    100%
                  </span>
                </div>
              </div>

              <div className="w-full flex-1 space-y-2 text-start">
                {pieSlices.map((sl, si) => (
                  <button
                    key={si}
                    type="button"
                    onClick={() => onInspectElement(sl.label, `${sl.pct}%`)}
                    className="w-full flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] px-3 py-1.5 text-xs transition-colors"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        style={{ backgroundColor: sl.color }}
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                      />
                      <span className="text-[#F1F5F9] font-semibold truncate">{sl.label}</span>
                    </span>
                    <span className="font-extrabold text-white tabular-nums shrink-0">{sl.pct}%</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
          {renderExampleCallout(concreteExampleText)}
        </div>
      );
    }

    // 4. SIDE-BY-SIDE MISTAKE VS CORRECT PRACTICE
    if (activeScene.visualKind === 'comparison') {
      return (
        <div className="w-full space-y-3">
          <div className="w-full max-w-3xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-3 text-start">
            <div className="rounded-2xl border border-[#FB7185]/45 bg-[#230E18]/88 backdrop-blur-md p-3.5 space-y-2 shadow-lg">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#FDA4AF]">
                <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{comparisonData.avoidTitle}</span>
              </div>
              <ul className="space-y-1.5">
                {comparisonData.avoidPoints.map((pt, pi) => (
                  <li key={pi} className="text-xs text-[#FFE4E6] leading-relaxed break-words">
                    • {pt}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-[#B6F36A]/50 bg-[#0D211A]/88 backdrop-blur-md p-3.5 space-y-2 shadow-lg">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#D9F99D]">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{comparisonData.bestTitle}</span>
              </div>
              <ul className="space-y-1.5">
                {comparisonData.bestPoints.map((pt, pi) => (
                  <li key={pi} className="text-xs text-[#ECFCCB] leading-relaxed break-words">
                    • {pt}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          {renderExampleCallout(concreteExampleText)}
        </div>
      );
    }

    // 5. PRACTICAL WORKED EXAMPLE (CODE SNIPPET OR 3-STEP REAL SCENARIO FLOW)
    if (activeScene.visualKind === 'example') {
      const showCodeWindow =
        Boolean(board.codeExample?.code) && (isCodeCategory || safeIdx === 1 || safeIdx === 3);

      if (showCodeWindow && board.codeExample) {
        return (
          <div className="w-full max-w-2xl mx-auto space-y-2.5">
            <div
              dir="ltr"
              className="rounded-2xl border border-[#38BDF8]/45 bg-[#060B1D]/92 backdrop-blur-md overflow-hidden text-left shadow-xl"
            >
              <div className="flex items-center justify-between px-3.5 py-2 border-b border-white/10 bg-[#0D1633]">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FB7185]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FBBF24]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#34D399]" />
                  <span className="ml-2 text-[11px] font-bold text-[#7DD3FC] font-mono">
                    {board.codeExample.title || board.codeExample.language || 'example'}
                  </span>
                </div>
                <Code2 className="w-3.5 h-3.5 text-[#8B5CF6]" aria-hidden="true" />
              </div>
              <pre className="p-3.5 text-[11px] sm:text-xs font-mono text-[#E2E8F0] overflow-x-auto leading-relaxed max-h-40">
                <code>{board.codeExample.code}</code>
              </pre>
              {board.codeExample.caption && (
                <div className="px-3.5 py-2 border-t border-[#B6F36A]/25 bg-[#0D211B] text-[11px] font-mono text-[#D9F99D]">
                  &gt; {board.codeExample.caption}
                </div>
              )}
            </div>
            {renderExampleCallout(concreteExampleText)}
          </div>
        );
      }

      const step1Label = translateTriOrMulti(language, {
        en: '1 · Scenario',
        ar: '١ · المعطى والموقف',
        fr: '1 · Situation',
        es: '1 · Escenario',
        de: '1 · Ausgangslage',
        tr: '1 · Durum',
      });
      const step2Label = translateTriOrMulti(language, {
        en: '2 · Worked Action',
        ar: '٢ · خطوة التطبيق',
        fr: '2 · Action',
        es: '2 · Aplicación',
        de: '2 · Anwendung',
        tr: '2 · Uygulama',
      });
      const step3Label = translateTriOrMulti(language, {
        en: '3 · Result',
        ar: '٣ · النتيجة الواضحة',
        fr: '3 · Résultat',
        es: '3 · Resultado',
        de: '3 · Ergebnis',
        tr: '3 · Sonuç',
      });

      const exampleStepCards = [
        {
          badge: step1Label,
          text: displayHighlights[0] || activeScene.keyword || activeScene.title,
          accent: 'cyan' as const,
        },
        {
          badge: step2Label,
          text: concreteExampleText || activeScene.takeaway || activeScene.narration,
          accent: 'amber' as const,
        },
        {
          badge: step3Label,
          text: activeScene.takeaway || displayHighlights[1] || activeScene.title,
          accent: 'lime' as const,
        },
      ];

      return (
        <div className="w-full max-w-3xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2 sm:gap-2.5">
          {exampleStepCards.map((st, si) => (
            <React.Fragment key={si}>
              <div
                onClick={() => onInspectElement(st.badge, st.text)}
                className={`flex-1 min-w-0 rounded-2xl border px-3.5 py-2.5 text-start backdrop-blur-md shadow-lg cursor-pointer ${ACCENT_BORDER[st.accent]}`}
              >
                <span className="inline-block px-2 py-0.5 rounded-md bg-black/45 border border-white/15 text-[10px] font-extrabold mb-1">
                  {st.badge}
                </span>
                <p className="text-xs sm:text-sm font-semibold text-white leading-relaxed break-words">
                  {st.text}
                </p>
              </div>
              {si < exampleStepCards.length - 1 && (
                <div className="flex items-center justify-center shrink-0 text-[#B6F36A]">
                  <ArrowDown className="w-4 h-4 sm:hidden" aria-hidden="true" />
                  <ArrowRight
                    className={`hidden sm:block w-4 h-4 ${isAr ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      );
    }

    // 6. ILLUSTRATED HERO SLIDE ('nano_image') WITH CONCEPT CARDS + EXPLICIT EXAMPLE
    return (
      <div className="w-full space-y-3">
        {analogyBlocks.length > 0 ? (
          <div className="w-full flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2">
            {analogyBlocks.slice(0, 3).map((blk, bi) => (
              <React.Fragment key={bi}>
                <div
                  onClick={() => onInspectElement(blk.label, blk.sublabel)}
                  className="flex-1 min-w-0 rounded-2xl border border-[#8B5CF6]/45 bg-[#0B1330]/90 backdrop-blur-md px-3.5 py-2.5 text-center space-y-1 shadow-lg cursor-pointer hover:border-[#38BDF8]/65 transition-colors"
                >
                  <span className="inline-block px-2 py-0.5 rounded-md bg-[#38BDF8]/15 border border-[#38BDF8]/35 text-[10px] font-extrabold text-[#7DD3FC]">
                    {blk.badge}
                  </span>
                  <p className="text-xs sm:text-sm font-bold text-white break-words">{blk.label}</p>
                  {blk.sublabel && (
                    <p className="text-[11px] text-[#CBD5E1] break-words">{blk.sublabel}</p>
                  )}
                </div>
                {bi < Math.min(2, analogyBlocks.length - 1) && (
                  <div className="flex items-center justify-center shrink-0 text-[#38BDF8]">
                    <ArrowDown className="w-3.5 h-3.5 sm:hidden" aria-hidden="true" />
                    <ArrowRight
                      className={`hidden sm:block w-3.5 h-3.5 ${isAr ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
        ) : (
          displayHighlights.length > 0 && (
            <div
              className={`w-full grid gap-2.5 ${
                displayHighlights.length === 1
                  ? 'grid-cols-1 max-w-xl mx-auto'
                  : displayHighlights.length === 2
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-3'
              }`}
            >
              {displayHighlights.map((item, hi) => (
                <div
                  key={hi}
                  onClick={() => onInspectElement(activeScene.title, item)}
                  className="rounded-2xl border border-[#38BDF8]/40 bg-[#0A132F]/84 backdrop-blur-md px-3.5 py-2.5 text-center text-xs sm:text-sm font-medium text-[#F1F5F9] leading-relaxed shadow-[0_10px_28px_-12px_rgba(0,0,0,0.8)] break-words cursor-pointer hover:border-[#38BDF8]/70 transition-colors"
                >
                  {item}
                </div>
              ))}
            </div>
          )
        )}
        {renderExampleCallout(concreteExampleText)}
      </div>
    );
  };

  return (
    <div
      dir={dir}
      className="relative flex-1 min-h-[320px] sm:min-h-[400px] lg:min-h-0 w-full h-full flex items-center justify-center overflow-hidden rounded-2xl border border-[#38BDF8]/30 bg-gradient-to-br from-[#060A18] via-[#0D1533] to-[#141038] shadow-[0_24px_64px_-20px_rgba(56,189,248,0.28)]"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeScene.id}
          initial={prefersReducedMotion ? false : { opacity: 0, x: slideOffset, scale: 0.99 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, x: -slideOffset, scale: 0.99 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full h-full flex items-center justify-center overflow-hidden"
        >
          {/* Full-Bleed AI Generated Artwork Layer spanning 100% of display stage */}
          {hasGeneratedSlide && typeof currentImageState === 'object' && (
            <img
              src={currentImageState.dataUrl}
              alt={activeScene.title}
              referrerPolicy="no-referrer"
              onError={() => {
                setFailedRenderKeys((prev) => ({ ...prev, [sceneCacheKey]: true }));
              }}
              className="absolute inset-0 z-0 w-full h-full object-cover select-none opacity-95"
            />
          )}

          {/* Balanced radial scrim keeping visual artwork crisp while ensuring AAA RTL/LTR legibility */}
          <div
            aria-hidden="true"
            className="absolute inset-0 z-[1] bg-[radial-gradient(ellipse_at_center,rgba(6,11,28,0.62)_0%,rgba(5,9,22,0.88)_100%)]"
          />

          {/* Centered Native RTL/LTR Graphical Explanation + Example Stage */}
          <div className="relative z-10 w-full h-full flex flex-col items-center justify-between text-center px-11 sm:px-16 py-4 sm:py-5 overflow-y-auto">
            {/* Top Centered Session + Topic Strip (Zero-pill editorial header) */}
            <div className="w-full flex flex-wrap items-center justify-center gap-2 shrink-0">
              <div className="inline-flex flex-wrap items-center justify-center gap-2.5 rounded-lg border border-white/15 bg-[#070E24]/90 backdrop-blur-md px-3.5 py-1.5 shadow-md">
                <span className="font-mono-num text-[11px] sm:text-xs font-bold text-[#7DD3FC] tabular-nums">
                  {translateTriOrMulti(language, {
                    en: `Session ${safeIdx + 1} / ${scenes.length}`,
                    ar: `الجلسة ${safeIdx + 1} من ${scenes.length}`,
                    fr: `Session ${safeIdx + 1} / ${scenes.length}`,
                    es: `Sesión ${safeIdx + 1} / ${scenes.length}`,
                    de: `Einheit ${safeIdx + 1} / ${scenes.length}`,
                    tr: `Oturum ${safeIdx + 1} / ${scenes.length}`,
                  })}
                </span>

                {activeScene.keyword && (
                  <>
                    <span className="h-3.5 w-px bg-white/20" aria-hidden="true" />
                    <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-[#E5E7EB]">
                      <Sparkles className="w-3 h-3 text-[#B6F36A] shrink-0" aria-hidden="true" />
                      <span>{activeScene.keyword}</span>
                    </span>
                  </>
                )}

                {isLoadingArtwork && (
                  <>
                    <span className="h-3.5 w-px bg-white/20" aria-hidden="true" />
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#38BDF8]" aria-hidden="true" />
                  </>
                )}

                {isUnavailable && (
                  <>
                    <span className="h-3.5 w-px bg-white/20" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={() => void requestSlideForScene(activeScene, safeIdx, true)}
                      aria-label={translateTriOrMulti(language, {
                        en: 'Refresh visual',
                        ar: 'تحديث الصورة التوضيحية',
                        fr: 'Actualiser le visuel',
                        es: 'Actualizar imagen',
                        de: 'Grafik neu laden',
                        tr: 'Görseli yenile',
                      })}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#B6F36A]/45 bg-[#B6F36A]/15 text-[10px] font-bold text-[#B6F36A] hover:bg-[#B6F36A]/25"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Dead-Center Headline + Graphical Visual Explanation + Worked Example */}
            <div className="my-auto py-3 w-full max-w-4xl mx-auto flex flex-col items-center justify-center gap-3.5">
              <h2 className="font-display text-lg sm:text-2xl lg:text-[28px] font-extrabold text-white leading-tight tracking-tight drop-shadow-[0_2px_14px_rgba(0,0,0,0.95)] break-words max-w-3xl">
                {activeScene.title}
              </h2>

              {renderVisualExplanation()}
            </div>

            {/* Bottom Centered Takeaway Strip */}
            <div className="w-full max-w-2xl mx-auto shrink-0">
              <div className="rounded-xl border border-[#B6F36A]/55 bg-[#081A20]/94 backdrop-blur-md px-4 sm:px-6 py-2.5 text-center text-xs sm:text-[15px] font-semibold text-[#ECFCCB] leading-relaxed shadow-[0_10px_30px_-12px_rgba(182,243,106,0.45)] break-words">
                {activeScene.takeaway || activeScene.narration}
              </div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Presentation Edge Navigation Chevrons — cleanly clear of the px-11 / px-16 centered stage */}
      {safeIdx > 0 && (
        <button
          type="button"
          onClick={() => onSelectScene(safeIdx - 1)}
          aria-label={translateTriOrMulti(language, {
            en: 'Previous slide',
            ar: 'الشريحة السابقة',
            fr: 'Diapositive précédente',
            es: 'Diapositiva anterior',
            de: 'Vorherige Folie',
            tr: 'Önceki slayt',
          })}
          className="absolute start-2 sm:start-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 rounded-full border border-white/20 bg-[#0A0F24]/85 hover:bg-[#161E42] hover:border-[#38BDF8]/70 text-[#E5E7EB] flex items-center justify-center backdrop-blur-md transition-all"
        >
          <ChevronLeft className={`w-4 h-4 sm:w-5 sm:h-5 ${isAr ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      )}

      {safeIdx < scenes.length - 1 && (
        <button
          type="button"
          onClick={() => onSelectScene(safeIdx + 1)}
          aria-label={translateTriOrMulti(language, {
            en: 'Next slide',
            ar: 'الشريحة التالية',
            fr: 'Diapositive suivante',
            es: 'Siguiente diapositiva',
            de: 'Nächste Folie',
            tr: 'Sonraki slayt',
          })}
          className="absolute end-2 sm:end-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 rounded-full border border-white/20 bg-[#0A0F24]/85 hover:bg-[#161E42] hover:border-[#B6F36A]/70 text-[#E5E7EB] flex items-center justify-center backdrop-blur-md transition-all"
        >
          <ChevronRight className={`w-4 h-4 sm:w-5 sm:h-5 ${isAr ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
