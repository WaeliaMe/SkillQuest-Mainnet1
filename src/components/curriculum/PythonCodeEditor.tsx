import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Copy,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  XCircle,
} from '@/src/components/ui/lucideIcons';
import { PYTHON_EXERCISE_TEST_HARNESSES } from '../../data/pythonExerciseTests';
import { translateTriOrMulti } from '../../lib/languages';
import { type PythonExecutionResult, runPythonCode } from '../../lib/pyodideRunner';
import type { CurriculumExercise, LearningLanguage } from '../../types/skillquest';

interface PythonCodeEditorProps {
  exercise: CurriculumExercise;
  code: string;
  onChange: (nextCode: string) => void;
  onReviewCode: () => Promise<void>;
  onRequestHint: () => Promise<void>;
  onLocalTestScored?: (score: number, feedback: string) => void;
  isReviewing?: boolean;
  aiAvailable?: boolean;
  lastFeedback?: string;
  lastScore?: number;
  language: LearningLanguage;
}

export function PythonCodeEditor({
  exercise,
  code,
  onChange,
  onReviewCode,
  onRequestHint,
  onLocalTestScored,
  isReviewing = false,
  aiAvailable = false,
  lastFeedback,
  lastScore,
  language,
}: PythonCodeEditorProps) {
  const [copied, setCopied] = useState(false);
  const [revealedHintsCount, setRevealedHintsCount] = useState(0);
  const [isRunningPython, setIsRunningPython] = useState(false);
  const [stdinText, setStdinText] = useState('');
  const [showStdinBox, setShowStdinBox] = useState(false);
  const [execResult, setExecResult] = useState<PythonExecutionResult | null>(null);

  const t = <T,>(map: { en: T; ar?: T; fr?: T; es?: T; de?: T; tr?: T }): T =>
    translateTriOrMulti(language, map);

  const usesInput = useMemo(() => /\binput\s*\(/.test(code), [code]);

  const lineNumbers = useMemo(() => {
    const count = Math.max(8, code.split('\n').length);
    return Array.from({ length: count }, (_, idx) => idx + 1);
  }, [code]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = code.slice(0, start) + '    ' + code.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 4;
      });
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures inside restricted webviews
    }
  };

  const handleReset = () => {
    onChange(exercise.starterCode);
    setExecResult(null);
  };

  const handleRunPython = async () => {
    if (!code.trim() || isRunningPython) return;
    setIsRunningPython(true);
    try {
      const stdinLines = stdinText
        .split('\n')
        .map((line) => line.replace(/\r$/, ''))
        .filter((line, idx, arr) => idx < arr.length - 1 || line.length > 0);

      const verificationScript = PYTHON_EXERCISE_TEST_HARNESSES[exercise.id];
      const result = await runPythonCode(code, {
        stdinLines,
        verificationScript,
        runDiscoveredTests: true,
      });
      setExecResult(result);

      if (onLocalTestScored) {
        if (!result.syntaxValid || !result.ok) {
          onLocalTestScored(
            25,
            result.error ||
              result.stderr ||
              t({
                en: 'Python reported an error. Fix the traceback shown in the output console.',
                ar: 'ظهر خطأ في تشغيل بايثون. راجع رسالة الخطأ في شاشة المخرجات أعلاه.',
                fr: 'Python a signalé une erreur. Corrigez la trace affichée dans la console.',
                es: 'Python informó un error. Corrige la traza mostrada en la consola.',
                de: 'Python hat einen Fehler gemeldet. Behebe die Meldung in der Konsole.',
                tr: 'Python bir hata bildirdi. Çıktı konsolunda görünen hatayı düzeltin.',
              })
          );
        } else if (result.testResults.length > 0) {
          const passedCount = result.testResults.filter((r) => r.passed).length;
          const pct = Math.round((passedCount / result.testResults.length) * 100);
          const summaryLines = result.testResults.map(
            (r) => `${r.passed ? '✓' : '✗'} ${r.name}${r.message ? ` — ${r.message}` : ''}`
          );
          onLocalTestScored(
            pct,
            `${t({
              en: `Automated Python Tests: ${passedCount}/${result.testResults.length} passed (${pct}%).`,
              ar: `نتيجة الفحص البرمجي التلقائي: نجح ${passedCount} من ${result.testResults.length} اختبارات (${pct}%).`,
              fr: `Tests Python automatiques : ${passedCount}/${result.testResults.length} réussis (${pct} %).`,
              es: `Pruebas automáticas de Python: ${passedCount}/${result.testResults.length} aprobadas (${pct}%).`,
              de: `Automatische Python-Tests: ${passedCount}/${result.testResults.length} bestanden (${pct} %).`,
              tr: `Otomatik Python Testleri: ${passedCount}/${result.testResults.length} başarılı (%${pct}).`,
            })}\n${summaryLines.join('\n')}`
          );
        } else {
          onLocalTestScored(
            85,
            t({
              en: 'Code executed cleanly with zero Python errors.',
              ar: 'تم تشغيل الكود بنجاح بدون أي أخطاء برمجية.',
              fr: 'Le code s’est exécuté sans aucune erreur Python.',
              es: 'El código se ejecutó correctamente sin errores de Python.',
              de: 'Der Code wurde fehlerfrei ausgeführt.',
              tr: 'Kod hiçbir Python hatası olmadan başarıyla çalıştırıldı.',
            })
          );
        }
      }
    } finally {
      setIsRunningPython(false);
    }
  };

  const totalHints = exercise.hints.length;
  const visibleHints = exercise.hints.slice(0, revealedHintsCount);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#38BDF8]/25 bg-[#080D1F] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-mono-num uppercase tracking-wider text-[#38BDF8]">
              {t({
                en: 'Hands-On Python Exercise',
                ar: 'تمرين برمجي تطبيقي (بايثون)',
                fr: 'Exercice pratique Python',
                es: 'Ejercicio práctico de Python',
                de: 'Praktische Python-Übung',
                tr: 'Uygulamalı Python Alıştırması',
              })}
            </p>
            <h3 className="font-display text-lg font-bold text-[#F3F4F6] mt-0.5">
              {exercise.title}
            </h3>
          </div>

          {typeof lastScore === 'number' && (
            <span
              className={`font-mono-num text-xs font-bold px-2.5 py-1 rounded-lg border tabular-nums ${
                lastScore >= 70
                  ? 'border-[#B6F36A]/45 bg-[#B6F36A]/15 text-[#B6F36A]'
                  : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
              }`}
            >
              {t({
                en: `Score: ${lastScore}%`,
                ar: `النتيجة: ${lastScore}%`,
                fr: `Score : ${lastScore}%`,
                es: `Puntuación: ${lastScore}%`,
                de: `Bewertung: ${lastScore}%`,
                tr: `Puan: %${lastScore}`,
              })}
            </span>
          )}
        </div>

        <p className="text-sm text-[#D1D5DB] leading-relaxed">{exercise.prompt}</p>

        {exercise.expectedBehavior && (
          <div className="rounded-xl border border-white/10 bg-[#0D1326] px-3.5 py-2.5 text-xs text-[#9CA3AF]">
            <span className="font-semibold text-[#B6F36A]">
              {t({
                en: 'Expected Behavior:',
                ar: 'السلوك المتوقع:',
                fr: 'Comportement attendu :',
                es: 'Comportamiento esperado:',
                de: 'Erwartetes Verhalten:',
                tr: 'Beklenen Çıktı:',
              })}{' '}
            </span>
            <span>{exercise.expectedBehavior}</span>
          </div>
        )}
      </div>

      {/* Monospace Code Editor */}
      <div className="rounded-2xl border border-white/15 bg-[#050814] overflow-hidden shadow-[0_14px_40px_-20px_rgba(56,189,248,0.3)]">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 bg-[#0B1022]">
          <div className="flex items-center gap-2 text-xs font-mono-num text-[#C4B5FD]">
            <Code2 className="w-4 h-4 text-[#38BDF8]" aria-hidden="true" />
            <span>solution.py</span>
            <span className="text-[#9CA3AF]">· Python 3</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowStdinBox((prev) => !prev)}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                showStdinBox || usesInput
                  ? 'border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8]'
                  : 'border-white/12 bg-[#0D1326] text-[#9CA3AF] hover:text-[#D1D5DB]'
              }`}
            >
              <span>
                {t({
                  en: 'input() Lines',
                  ar: 'مدخلات input()',
                  fr: 'Lignes input()',
                  es: 'Líneas input()',
                  de: 'input()-Zeilen',
                  tr: 'input() Satırları',
                })}
              </span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-white/12 bg-[#0D1326] hover:border-[#38BDF8]/45 text-[11px] font-medium text-[#D1D5DB] inline-flex items-center gap-1.5 transition-colors"
            >
              <Copy className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
              <span>
                {copied
                  ? t({
                      en: 'Copied',
                      ar: 'تم النسخ',
                      fr: 'Copié',
                      es: 'Copiado',
                      de: 'Kopiert',
                      tr: 'Kopyalandı',
                    })
                  : t({
                      en: 'Copy',
                      ar: 'نسخ',
                      fr: 'Copier',
                      es: 'Copiar',
                      de: 'Kopieren',
                      tr: 'Kopyala',
                    })}
              </span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-white/12 bg-[#0D1326] hover:border-[#8B5CF6]/50 text-[11px] font-medium text-[#D1D5DB] inline-flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#A78BFA]" aria-hidden="true" />
              <span>
                {t({
                  en: 'Reset Starter',
                  ar: 'إعادة الكود',
                  fr: 'Réinitialiser',
                  es: 'Restablecer',
                  de: 'Zurücksetzen',
                  tr: 'Sıfırla',
                })}
              </span>
            </button>
          </div>
        </div>

        {(showStdinBox || usesInput) && (
          <div className="px-4 py-2.5 border-b border-white/10 bg-[#080D1F] space-y-1.5">
            <label className="block text-[11px] text-[#9CA3AF]">
              {t({
                en: 'Optional input() values (one per line when your script calls input()):',
                ar: 'قيم input() الاختيارية (سطر لكل استدعاء input في برنامجك):',
                fr: 'Valeurs input() optionnelles (une par ligne pour chaque appel input()) :',
                es: 'Valores opcionales de input() (uno por línea cuando tu código llama a input()):',
                de: 'Optionale input()-Werte (eine Zeile pro input()-Aufruf):',
                tr: 'İsteğe bağlı input() değerleri (her input() çağrısı için bir satır):',
              })}
            </label>
            <textarea
              dir="ltr"
              rows={2}
              value={stdinText}
              onChange={(e) => setStdinText(e.target.value)}
              placeholder={'Layla Hassan\n3\n0.5'}
              className="sq-input w-full rounded-lg px-3 py-1.5 font-mono-num text-xs"
            />
          </div>
        )}

        <div className="flex min-h-[250px] max-h-[420px] overflow-auto" dir="ltr">
          <div
            aria-hidden="true"
            className="select-none py-3.5 px-3 text-end font-mono-num text-xs leading-6 text-[#6B7280] bg-[#070B18] border-e border-white/10 shrink-0"
          >
            {lineNumbers.map((num) => (
              <div key={num}>{num}</div>
            ))}
          </div>

          <textarea
            value={code}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            aria-label={t({
              en: 'Python solution editor',
              ar: 'محرر كود بايثون للحل',
              fr: 'Éditeur de solution Python',
              es: 'Editor de solución Python',
              de: 'Python-Lösungseditor',
              tr: 'Python çözüm düzenleyicisi',
            })}
            className="flex-1 w-full bg-transparent text-[#F3F4F6] font-mono-num text-xs sm:text-sm leading-6 p-3.5 focus:outline-none resize-y min-h-[250px]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 border-t border-white/10 bg-[#0B1022]">
          <div className="flex flex-wrap items-center gap-2">
            {totalHints > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (revealedHintsCount < totalHints) {
                    setRevealedHintsCount((prev) => prev + 1);
                  } else {
                    void onRequestHint();
                  }
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-medium text-amber-200 inline-flex items-center gap-1.5 transition-colors"
              >
                <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {revealedHintsCount < totalHints
                    ? t({
                        en: `Show Hint (${revealedHintsCount}/${totalHints})`,
                        ar: `تلميح (${revealedHintsCount}/${totalHints})`,
                        fr: `Afficher un indice (${revealedHintsCount}/${totalHints})`,
                        es: `Ver pista (${revealedHintsCount}/${totalHints})`,
                        de: `Hinweis zeigen (${revealedHintsCount}/${totalHints})`,
                        tr: `İpucu Göster (${revealedHintsCount}/${totalHints})`,
                      })
                    : t({
                        en: 'Ask Tutor for Hint',
                        ar: 'تلميح من المعلم',
                        fr: 'Demander un indice au tuteur',
                        es: 'Pedir pista al tutor',
                        de: 'Tutor um Hinweis bitten',
                        tr: 'Eğitmenden İpucu İste',
                      })}
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isRunningPython || !code.trim()}
              onClick={() => void handleRunPython()}
              className="sq-btn-lime min-h-[40px] px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 disabled:opacity-60"
            >
              {isRunningPython ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              )}
              <span>
                {isRunningPython
                  ? t({
                      en: 'Running Python...',
                      ar: 'جاري تشغيل بايثون...',
                      fr: 'Exécution de Python...',
                      es: 'Ejecutando Python...',
                      de: 'Python wird ausgeführt...',
                      tr: 'Python çalıştırılıyor...',
                    })
                  : t({
                      en: 'Run & Test Python',
                      ar: 'تشغيل وفحص الكود',
                      fr: 'Exécuter et tester',
                      es: 'Ejecutar y probar',
                      de: 'Ausführen & testen',
                      tr: 'Çalıştır ve Test Et',
                    })}
              </span>
            </button>

            {aiAvailable && (
              <button
                type="button"
                disabled={isReviewing || !code.trim()}
                onClick={() => void onReviewCode()}
                className="sq-btn-primary min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2 disabled:opacity-60"
              >
                {isReviewing ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {isReviewing
                    ? t({
                        en: 'AI Reviewing...',
                        ar: 'جاري المراجعة...',
                        fr: 'Révision IA...',
                        es: 'Revisando con IA...',
                        de: 'KI prüft...',
                        tr: 'Yapay Zeka İnceliyor...',
                      })
                    : t({
                        en: 'AI Tutor Review',
                        ar: 'مراجعة المعلم الذكي',
                        fr: 'Révision par le tuteur IA',
                        es: 'Revisión del tutor IA',
                        de: 'KI-Tutor-Prüfung',
                        tr: 'Yapay Zeka İncelemesi',
                      })}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Python Terminal Output & Automated Unit Tests */}
      {execResult && (
        <div className="rounded-2xl border border-[#38BDF8]/35 bg-[#050814] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 bg-[#0B1022]">
            <span className="font-mono-num text-xs font-bold text-[#38BDF8]">
              {t({
                en: 'Python 3 Console Output',
                ar: 'مخرجات تنفيذ بايثون',
                fr: 'Sortie console Python 3',
                es: 'Salida de consola Python 3',
                de: 'Python-3-Konsolenausgabe',
                tr: 'Python 3 Konsol Çıktısı',
              })}
            </span>
            <span className="font-mono-num text-[11px] text-[#9CA3AF]">
              {execResult.ok
                ? t({
                    en: `Exited cleanly (${execResult.durationMs}ms)`,
                    ar: `تم التنفيذ (${execResult.durationMs}ms)`,
                    fr: `Exécuté sans erreur (${execResult.durationMs}ms)`,
                    es: `Ejecutado sin errores (${execResult.durationMs}ms)`,
                    de: `Sauber beendet (${execResult.durationMs}ms)`,
                    tr: `Sorunsuz tamamlandı (${execResult.durationMs}ms)`,
                  })
                : t({
                    en: 'Execution Error',
                    ar: 'خطأ في التنفيذ',
                    fr: 'Erreur d’exécution',
                    es: 'Error de ejecución',
                    de: 'Ausführungsfehler',
                    tr: 'Çalıştırma Hatası',
                  })}
            </span>
          </div>

          <div className="p-4 space-y-3" dir="ltr">
            {execResult.stdout && (
              <pre className="font-mono-num text-xs text-[#E5E7EB] whitespace-pre-wrap leading-6 bg-[#080D1F] border border-white/10 rounded-xl p-3">
                {execResult.stdout}
              </pre>
            )}

            {!execResult.stdout && execResult.ok && execResult.testResults.length === 0 && (
              <p className="font-mono-num text-xs text-[#9CA3AF]">
                {t({
                  en: '(No print output — call your function or add print(...) to view console output.)',
                  ar: '(لا توجد مخرجات مطبوعة — استدعِ الدالة أو أضف print(...) لعرض النتيجة.)',
                  fr: '(Aucune sortie print — appelez votre fonction ou ajoutez print(...) pour afficher le résultat.)',
                  es: '(Sin salida print — llama a tu función o agrega print(...) para ver la salida.)',
                  de: '(Keine Konsolenausgabe — rufe deine Funktion auf oder ergänze print(...).)',
                  tr: '(Çıktı yok — konsol çıktısını görmek için fonksiyonunuzu çağırın veya print(...) ekleyin.)',
                })}
              </p>
            )}

            {(execResult.stderr || execResult.error) && (
              <pre className="font-mono-num text-xs text-rose-300 whitespace-pre-wrap leading-6 bg-rose-500/10 border border-rose-500/30 rounded-xl p-3">
                {execResult.stderr || execResult.error}
              </pre>
            )}

            {execResult.testResults.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="font-mono-num text-[11px] uppercase tracking-wider text-[#C4B5FD]">
                  {t({
                    en: 'Automated Unit Checks',
                    ar: 'الاختبارات البرمجية التلقائية',
                    fr: 'Tests unitaires automatiques',
                    es: 'Pruebas unitarias automáticas',
                    de: 'Automatische Unit-Tests',
                    tr: 'Otomatik Birim Testleri',
                  })}{' '}
                  ({execResult.testResults.filter((r) => r.passed).length}/
                  {execResult.testResults.length})
                </p>
                <div className="space-y-1.5">
                  {execResult.testResults.map((tr, i) => (
                    <div
                      key={i}
                      className={`rounded-xl border px-3 py-2 text-xs flex items-start gap-2 ${
                        tr.passed
                          ? 'border-[#B6F36A]/40 bg-[#B6F36A]/10 text-[#DCFCE7]'
                          : 'border-rose-400/40 bg-rose-500/10 text-rose-200'
                      }`}
                    >
                      {tr.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-[#B6F36A] shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold">{tr.name}</p>
                        {tr.message && <p className="text-[11px] opacity-90">{tr.message}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Revealed Hints */}
      {visibleHints.length > 0 && (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 space-y-2">
          <p className="text-xs font-semibold text-amber-200 inline-flex items-center gap-1.5">
            <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {t({
                en: 'Progressive Hints',
                ar: 'تلميحات متدرجة بدون كشف الحل',
                fr: 'Indices progressifs',
                es: 'Pistas progresivas',
                de: 'Schrittweise Hinweise',
                tr: 'Aşamalı İpuçları',
              })}
            </span>
          </p>
          <ul className="space-y-1.5 text-xs text-amber-100/90 list-disc ps-5">
            {visibleHints.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Rubric Checklist */}
      {exercise.rubric.length > 0 && (
        <div className="rounded-2xl border border-white/10 bg-[#0B1022]/80 p-4 space-y-2">
          <p className="text-xs font-semibold text-[#C4B5FD]">
            {t({
              en: 'Evaluation Criteria',
              ar: 'معايير التقييم والنجاح',
              fr: 'Critères d’évaluation',
              es: 'Criterios de evaluación',
              de: 'Bewertungskriterien',
              tr: 'Değerlendirme Kriterleri',
            })}
          </p>
          <ul className="space-y-1.5">
            {exercise.rubric.map((item, idx) => (
              <li key={idx} className="text-xs text-[#D1D5DB] flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#B6F36A] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {lastFeedback && (
        <div className="rounded-2xl border border-[#38BDF8]/35 bg-[#0D1326] p-4 space-y-1.5">
          <p className="text-xs font-semibold text-[#38BDF8]">
            {t({
              en: 'Latest Exercise Evaluation',
              ar: 'آخر نتيجة فحص للتمرين',
              fr: 'Dernière évaluation de l’exercice',
              es: 'Última evaluación del ejercicio',
              de: 'Letzte Übungsbewertung',
              tr: 'Son Alıştırma Değerlendirmesi',
            })}
          </p>
          <p className="text-xs sm:text-sm text-[#E5E7EB] whitespace-pre-wrap leading-relaxed">
            {lastFeedback}
          </p>
        </div>
      )}
    </div>
  );
}
