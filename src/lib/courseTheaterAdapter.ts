import { translateTriOrMulti } from './languages';
import type {
  CurriculumCourse,
  CurriculumLesson,
  CurriculumModule,
  LearningLanguage,
  LearningModule,
  Lesson,
  SubSkill,
} from '../types/skillquest';

function stripMarkdownFences(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^#+\s+/gm, '')
    .replace(/[*_`>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMarkdownHeadings(md: string): string[] {
  const headings: string[] = [];
  for (const line of md.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('## ') || trimmed.startsWith('### ')) {
      const clean = trimmed.replace(/^#+\s*/, '').trim();
      if (clean && !headings.includes(clean)) {
        headings.push(clean);
      }
    }
  }
  return headings;
}

export function courseToSubSkill(
  course: CurriculumCourse,
  language: LearningLanguage = 'en'
): SubSkill {
  const isPython =
    course.id.toLowerCase().includes('python') ||
    course.slug.toLowerCase().includes('python') ||
    course.title.toLowerCase().includes('python');

  const weekTrackLabel = translateTriOrMulti(language, {
    en: `${course.durationWeeks}-Week Track`,
    ar: `مسار ${course.durationWeeks} أسابيع`,
    fr: `Parcours ${course.durationWeeks} semaines`,
    es: `Ruta de ${course.durationWeeks} semanas`,
    de: `${course.durationWeeks}-Wochen-Pfad`,
    tr: `${course.durationWeeks} Haftalık Yol`,
  });

  const cs50pLabel = translateTriOrMulti(language, {
    en: 'CS50P-Inspired',
    ar: 'مستوحى من CS50P',
    fr: 'Inspiré de CS50P',
    es: 'Inspirado en CS50P',
    de: 'CS50P-inspiriert',
    tr: 'CS50P İlhamlı',
  });

  const liveRunnerLabel = translateTriOrMulti(language, {
    en: 'Live Code Runner',
    ar: 'مُشغّل بايثون التفاعلي',
    fr: 'Exécuteur de code en direct',
    es: 'Ejecutor de código en vivo',
    de: 'Live-Code-Ausführung',
    tr: 'Canlı Kod Çalıştırıcı',
  });

  const modulesCountLabel = translateTriOrMulti(language, {
    en: `${course.modules.length} Modules`,
    ar: `${course.modules.length} وحدات`,
    fr: `${course.modules.length} modules`,
    es: `${course.modules.length} módulos`,
    de: `${course.modules.length} Module`,
    tr: `${course.modules.length} Modül`,
  });

  const interactiveLabel = translateTriOrMulti(language, {
    en: 'Interactive Practice',
    ar: 'تدريب تفاعلي',
    fr: 'Pratique interactive',
    es: 'Práctica interactiva',
    de: 'Interaktive Übung',
    tr: 'Etkileşimli Pratik',
  });

  const tags = isPython
    ? ['Python 3', weekTrackLabel, cs50pLabel, liveRunnerLabel]
    : [course.level, weekTrackLabel, modulesCountLabel, interactiveLabel];

  return {
    id: course.id,
    categoryId: course.categoryId,
    name: course.title,
    shortDescription: course.subtitle || course.description,
    difficulty: course.level,
    estimatedHours: course.estimatedHours,
    tags,
    learningPathTitle: course.title,
    learningPathSummary: course.description,
    questIds: [],
  };
}

export function courseToModulesAndLessons(
  course: CurriculumCourse,
  language: LearningLanguage = 'en'
): {
  modules: LearningModule[];
  allLessons: Lesson[];
  curriculumLessonMap: Record<string, CurriculumLesson>;
  moduleByLessonId: Record<string, CurriculumModule>;
} {
  const sortedModules = [...course.modules].sort((a, b) => a.orderIndex - b.orderIndex);
  const curriculumLessonMap: Record<string, CurriculumLesson> = {};
  const moduleByLessonId: Record<string, CurriculumModule> = {};
  const allLessons: Lesson[] = [];
  let globalOrder = 0;

  const localizedFillers = [
    translateTriOrMulti(language, {
      en: 'Core Concept & Mental Model',
      ar: 'الفكرة الأساسية والنموذج الذهني',
      fr: 'Concept clé et modèle mental',
      es: 'Concepto clave y modelo mental',
      de: 'Kernkonzept & Denkmodell',
      tr: 'Temel Kavram ve Zihinsel Model',
    }),
    translateTriOrMulti(language, {
      en: 'Syntax & Structure Breakdown',
      ar: 'تفصيل الصيغة والبنية',
      fr: 'Analyse de la syntaxe et de la structure',
      es: 'Desglose de sintaxis y estructura',
      de: 'Syntax- und Strukturaufbau',
      tr: 'Sözdizimi ve Yapı Çözümlemesi',
    }),
    translateTriOrMulti(language, {
      en: 'Step-by-Step Execution Trace',
      ar: 'تتبّع التنفيذ خطوة بخطوة',
      fr: 'Suivi d’exécution étape par étape',
      es: 'Seguimiento de ejecución paso a paso',
      de: 'Schritt-für-Schritt-Ablaufverfolgung',
      tr: 'Adım Adım Çalıştırma İzleme',
    }),
    translateTriOrMulti(language, {
      en: 'Worked Code Example',
      ar: 'مثال تطبيقي مشروح بالكامل',
      fr: 'Exemple de code commenté',
      es: 'Ejemplo de código resuelto',
      de: 'Durchgerechnetes Code-Beispiel',
      tr: 'Çözümlü Kod Örneği',
    }),
    translateTriOrMulti(language, {
      en: 'Common Mistakes vs Clean Solution',
      ar: 'الأخطاء الشائعة مقابل الحل السليم',
      fr: 'Erreurs courantes vs solution propre',
      es: 'Errores comunes vs solución limpia',
      de: 'Häufige Fehler vs. sauberer Code',
      tr: 'Yaygın Hatalar ve Temiz Çözüm',
    }),
    translateTriOrMulti(language, {
      en: 'Guided Coding Practice',
      ar: 'تطبيق برمجي موجّه',
      fr: 'Pratique guidée de code',
      es: 'Práctica guiada de código',
      de: 'Geführte Programmierübung',
      tr: 'Rehberli Kodlama Pratiği',
    }),
  ];

  const modules: LearningModule[] = sortedModules.map((mod) => {
    const sortedLessons = [...mod.lessons].sort((a, b) => a.orderIndex - b.orderIndex);
    const convertedLessons: Lesson[] = sortedLessons.map((curLesson) => {
      globalOrder += 1;
      curriculumLessonMap[curLesson.id] = curLesson;
      moduleByLessonId[curLesson.id] = mod;

      const headings = extractMarkdownHeadings(curLesson.contentMarkdown);
      const codeTitles = curLesson.codeExamples.map((ex) => ex.title);
      const rawOutline = [
        ...headings,
        ...curLesson.learningObjectives,
        ...codeTitles,
        curLesson.exercise.title,
      ];
      const dedupedOutline: string[] = [];
      for (const item of rawOutline) {
        const cleaned = item.trim();
        if (cleaned && !dedupedOutline.includes(cleaned)) {
          dedupedOutline.push(cleaned);
        }
        if (dedupedOutline.length >= 8) break;
      }
      while (dedupedOutline.length < 6) {
        dedupedOutline.push(localizedFillers[dedupedOutline.length % localizedFillers.length]);
      }

      const prose = stripMarkdownFences(curLesson.contentMarkdown);
      const conceptSummary =
        prose.length > 360
          ? `${prose.slice(0, 357).trim()}...`
          : prose || curLesson.learningObjectives.join('. ');

      const firstExample = curLesson.codeExamples[0];
      const practicalExample = firstExample
        ? `${firstExample.title}:\n${firstExample.code}${firstExample.explanation ? `\n# ${firstExample.explanation}` : ''}`
        : curLesson.learningObjectives[0] || curLesson.title;

      const firstQuizQ = curLesson.quiz.questions[0] ?? {
        id: `${curLesson.id}-q-default`,
        prompt: translateTriOrMulti(language, {
          en: `Which statement best summarizes "${curLesson.title}"?`,
          ar: `أي عبارة تلخّص درس "${curLesson.title}" بأدق شكل؟`,
          fr: `Quelle affirmation résume le mieux « ${curLesson.title} » ?`,
          es: `¿Qué afirmación resume mejor «${curLesson.title}»?`,
          de: `Welche Aussage fasst „${curLesson.title}“ am besten zusammen?`,
          tr: `"${curLesson.title}" dersini en iyi hangi ifade özetler?`,
        }),
        options: [
          curLesson.learningObjectives[0] ??
            translateTriOrMulti(language, {
              en: 'Applying the lesson concept step by step',
              ar: 'تطبيق مفهوم الدرس خطوة بخطوة',
              fr: 'Appliquer le concept étape par étape',
              es: 'Aplicar el concepto paso a paso',
              de: 'Das Konzept Schritt für Schritt anwenden',
              tr: 'Ders kavramını adım adım uygulamak',
            }),
          translateTriOrMulti(language, {
            en: 'Skipping error checks and input validation',
            ar: 'تجاهل فحص الأخطاء والتحقق من المدخلات',
            fr: 'Ignorer la validation des entrées',
            es: 'Omitir la validación de entradas',
            de: 'Eingabeprüfungen überspringen',
            tr: 'Hata ve girdi doğrulamasını atlamak',
          }),
          translateTriOrMulti(language, {
            en: 'Ignoring readable structure',
            ar: 'إهمال تنظيم الكود وقابليته للقراءة',
            fr: 'Négliger la lisibilité du code',
            es: 'Ignorar la estructura legible',
            de: 'Lesbare Struktur ignorieren',
            tr: 'Okunabilir yapıyı önemsememek',
          }),
          translateTriOrMulti(language, {
            en: 'Hardcoding every single outcome manually',
            ar: 'كتابة كل نتيجة يدوياً دون منطق برمجي',
            fr: 'Tout coder en dur manuellement',
            es: 'Escribir cada resultado manualmente',
            de: 'Jedes Ergebnis manuell fest codieren',
            tr: 'Her sonucu manuel olarak sabit yazmak',
          }),
        ],
        correctIndex: 0,
        explanation:
          curLesson.learningObjectives[0] ??
          translateTriOrMulti(language, {
            en: 'Following the core concept clearly yields reliable, maintainable code.',
            ar: 'تطبيق المفهوم الأساسي بوضوح يمنحك كوداً موثوقاً وسهل الصيانة.',
            fr: 'Suivre le concept clé produit un code fiable et maintenable.',
            es: 'Seguir el concepto clave genera código fiable y mantenible.',
            de: 'Das Kernkonzept sorgt für zuverlässigen, wartbaren Code.',
            tr: 'Temel kavramı net uygulamak güvenilir ve bakımı kolay kod üretir.',
          }),
      };

      const deliverableSteps =
        curLesson.exercise.rubric.length > 0
          ? curLesson.exercise.rubric
          : [curLesson.exercise.expectedBehavior || curLesson.exercise.prompt];

      const lessonObj: Lesson = {
        id: curLesson.id,
        moduleId: mod.id,
        subSkillId: course.id,
        order: globalOrder,
        title: curLesson.title,
        sessionCount: Math.max(6, Math.min(10, dedupedOutline.length)),
        sessionOutline: dedupedOutline,
        xpReward: curLesson.xpReward,
        objectives:
          curLesson.learningObjectives.length > 0
            ? curLesson.learningObjectives
            : [curLesson.title],
        conceptSummary,
        practicalExample,
        exercise: {
          title: curLesson.exercise.title,
          prompt: curLesson.exercise.prompt,
          hint:
            curLesson.exercise.hints[0] ??
            translateTriOrMulti(language, {
              en: 'Break the task into small, testable steps.',
              ar: 'قسّم المهمة إلى خطوات صغيرة يسهل اختبارها.',
              fr: 'Découpez la tâche en petites étapes testables.',
              es: 'Divide la tarea en pasos pequeños y comprobables.',
              de: 'Zerlege die Aufgabe in kleine, testbare Schritte.',
              tr: 'Görevi küçük ve test edilebilir adımlara böl.',
            }),
          deliverableSteps,
        },
        quiz: {
          question: firstQuizQ.prompt,
          options: firstQuizQ.options,
          correctIndex: firstQuizQ.correctIndex,
          explanation: firstQuizQ.explanation,
        },
      };

      allLessons.push(lessonObj);
      return lessonObj;
    });

    return {
      id: mod.id,
      subSkillId: course.id,
      order: mod.weekNumber || mod.orderIndex,
      title: mod.title,
      summary: mod.summary,
      lessons: convertedLessons,
    };
  });

  return {
    modules,
    allLessons,
    curriculumLessonMap,
    moduleByLessonId,
  };
}
