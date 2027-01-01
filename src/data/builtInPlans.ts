import readingPlanData from './readingPlan.json';
import { ReadingDay, ReadingPlan, SectionKey } from '../types';
import {
  CatalogChapter,
  expandTrackItems,
  formatChapterSequence,
} from '../utils/bibleCatalog';

export const JULIO_PLAN_ID = 'julio-martinez';
export const CLASSIC_YEAR_PLAN_ID = 'biblia-en-un-ano';
export const ROBERT_ROBERTS_PLAN_ID = 'robert-roberts';
export const MCCHEYNE_PLAN_ID = 'robert-murray-mccheyne';
export const CHRONOLOGICAL_PLAN_ID = 'cronologico-365';

/**
 * Evenly distributes a sequence of chapters across 365 days using cumulative
 * proportional bucketing.
 * - If totalChapters >= 365: every day gets at least 1 chapter (e.g. 520 -> 1 or 2/day).
 * - If totalChapters < 365: chapters are spaced smoothly from Day 1 to Day 365
 *   (no awkward empty block at the beginning of the year).
 */
function distributeAcrossDays(
  chapters: CatalogChapter[],
  totalDays: number
): CatalogChapter[][] {
  const buckets: CatalogChapter[][] = Array.from({ length: totalDays }, () => []);
  const n = chapters.length;
  if (n === 0) return buckets;

  if (n >= totalDays) {
    for (let d = 0; d < totalDays; d++) {
      const start = Math.floor((d * n) / totalDays);
      const end = Math.floor(((d + 1) * n) / totalDays);
      buckets[d] = chapters.slice(start, end);
    }
  } else {
    for (let i = 0; i < n; i++) {
      const dayIdx = Math.min(totalDays - 1, Math.floor((i * totalDays) / n));
      buckets[dayIdx].push(chapters[i]);
    }
  }

  return buckets;
}

function buildPlanDays(
  totalDays: number,
  tracks: Partial<Record<SectionKey, { items: string[]; times?: number }>>
): ReadingDay[] {
  const buckets: Record<SectionKey, CatalogChapter[][]> = {
    at: Array.from({ length: totalDays }, () => []),
    nt: Array.from({ length: totalDays }, () => []),
    psalm: Array.from({ length: totalDays }, () => []),
    proverb: Array.from({ length: totalDays }, () => []),
  };

  for (const slot of ['at', 'nt', 'psalm', 'proverb'] as SectionKey[]) {
    const cfg = tracks[slot];
    if (!cfg) continue;
    const base = expandTrackItems(cfg.items);
    const times = cfg.times ?? 1;
    const full: CatalogChapter[] = [];
    for (let t = 0; t < times; t++) {
      full.push(...base);
    }
    buckets[slot] = distributeAcrossDays(full, totalDays);
  }

  return Array.from({ length: totalDays }, (_, idx) => {
    const day = idx + 1;
    const atList = buckets.at[idx];
    const ntList = buckets.nt[idx];
    const psList = buckets.psalm[idx];
    const prList = buckets.proverb[idx];
    return {
      day,
      sheetDate: `Día ${day}`,
      at: formatChapterSequence(atList),
      atChapters: atList.length,
      nt: formatChapterSequence(ntList),
      ntChapters: ntList.length,
      psalm: formatChapterSequence(psList),
      proverb: formatChapterSequence(prList),
    };
  });
}

const JULIO_NT_6X_BUCKETS = distributeAcrossDays(
  Array.from({ length: 6 }, () => expandTrackItems(['ALL_NT'])).flat(),
  365
);

export const JULIO_PLAN: ReadingPlan = {
  id: JULIO_PLAN_ID,
  name: 'Plan de lectura Julio Martínez',
  description:
    'AT completo al año (929 cap.) y NT 6 veces al año (1.560 cap., ~4–5 cap./día), con Salmo y Proverbio diario.',
  createdAt: '2026-01-01',
  isBuiltIn: true,
  days: (readingPlanData as ReadingDay[]).map((d, idx) => {
    const ntList = JULIO_NT_6X_BUCKETS[idx] || [];
    return {
      ...d,
      nt: formatChapterSequence(ntList),
      ntChapters: ntList.length,
    };
  }),
};

/**
 * Plan de Robert Roberts (Bible Companion) — 365 días.
 * 3 lecturas diarias:
 * - 1.ª Lectura: Antiguo Testamento (Génesis a Job, Proverbios a Cantares — 529 cap.)
 * - 2.ª Lectura: Salmos y Profetas (Salmos, Isaías a Malaquías — 400 cap.)
 * - 3.ª Lectura: Nuevo Testamento completo (Mateo a Apocalipsis, 2× al año — 520 cap.)
 * Total exacto: Antiguo Testamento 1× (929 cap.) y Nuevo Testamento 2× (520 cap.).
 */
export const ROBERT_ROBERTS_PLAN: ReadingPlan = {
  id: ROBERT_ROBERTS_PLAN_ID,
  name: 'Robert Roberts (Bible Companion)',
  description:
    'Clásico plan de 3 lecturas diarias en 365 días: Antiguo Testamento 1× (929 cap.) y Nuevo Testamento 2× al año (520 cap.).',
  createdAt: '2026-01-01',
  isBuiltIn: true,
  sectionLabels: {
    at: '1.ª Lectura · AT (Historia y Sabiduría)',
    psalm: '2.ª Lectura · Salmos y Profetas',
    nt: '3.ª Lectura · Nuevo Testamento (2×)',
  },
  days: buildPlanDays(365, {
    at: { items: ['Génesis - Job', 'Proverbios - Cantares'], times: 1 },
    psalm: { items: ['Salmo', 'Isaías - Malaquías'], times: 1 },
    nt: { items: ['ALL_NT'], times: 2 },
  }),
};

/**
 * Plan de Robert Murray M’Cheyne — 365 días.
 * 4 lecturas diarias clásicas:
 * - Familia 1: Génesis a 2 Crónicas (403 cap.)
 * - Familia 2: Esdras a Malaquías sin Salmos (376 cap.)
 * - Personal 1: Nuevo Testamento completo (2× al año — 520 cap.)
 * - Personal 2: Salmos completos (2× al año — 300 cap.)
 * Total exacto: AT 1× (929 cap. incluyendo Salmos), Salmos 2× y NT 2× al año.
 */
export const MCCHEYNE_PLAN: ReadingPlan = {
  id: MCCHEYNE_PLAN_ID,
  name: 'Robert Murray M’Cheyne',
  description:
    'El célebre plan de 4 lecturas diarias: Antiguo Testamento 1×, Nuevo Testamento 2× y Salmos 2× al año.',
  createdAt: '2026-01-01',
  isBuiltIn: true,
  sectionLabels: {
    at: 'Familia · AT 1 (Gén–2 Cró)',
    proverb: 'Familia · AT 2 (Esd–Mal)',
    nt: 'Personal · Nuevo Testamento (2×)',
    psalm: 'Personal · Salmos (2×)',
  },
  days: buildPlanDays(365, {
    at: { items: ['Génesis - 2 Crónicas'], times: 1 },
    proverb: {
      items: [
        'Esdras',
        'Nehemías',
        'Ester',
        'Job',
        'Proverbios',
        'Eclesiastés',
        'Cantares',
        'Isaías - Malaquías',
      ],
      times: 1,
    },
    nt: { items: ['ALL_NT'], times: 2 },
    psalm: { items: ['Salmo'], times: 2 },
  }),
};

/**
 * Plan Cronológico 365 — toda la Biblia en orden histórico (1× al año):
 * - AT (929 cap.): Génesis 1–11 → Job → Génesis 12–50 → Éxodo a 1 Samuel →
 *   David y Salmos → Salomón → Reino dividido y profetas → Exilio → Retorno.
 * - NT (260 cap.): Evangelios → Hechos con epístolas intercaladas →
 *   Cartas de Juan → Apocalipsis.
 */
export const CHRONOLOGICAL_PLAN: ReadingPlan = {
  id: CHRONOLOGICAL_PLAN_ID,
  name: 'Plan Cronológico 365',
  description:
    'Recorre toda la Biblia en el orden histórico en que ocurrieron los acontecimientos (Job en la época patriarcal, Salmos con David y epístolas en su contexto de Hechos).',
  createdAt: '2026-01-01',
  isBuiltIn: true,
  sectionLabels: {
    at: 'AT · Orden cronológico',
    nt: 'NT · Orden cronológico',
  },
  days: buildPlanDays(365, {
    at: {
      items: [
        'Génesis 1-11',
        'Job',
        'Génesis 12-50',
        'Éxodo',
        'Levítico',
        'Números',
        'Deuteronomio',
        'Josué',
        'Jueces',
        'Rut',
        '1 Samuel',
        '2 Samuel',
        '1 Crónicas',
        'Salmo',
        '1 Reyes 1-11',
        '2 Crónicas 1-9',
        'Proverbios',
        'Eclesiastés',
        'Cantares',
        '1 Reyes 12-22',
        '2 Crónicas 10-20',
        'Abdías',
        'Joel',
        '2 Reyes 1-14',
        'Jonás',
        'Amós',
        'Oseas',
        '2 Reyes 15-20',
        'Isaías',
        'Miqueas',
        'Nahúm',
        'Sofonías',
        '2 Reyes 21-25',
        '2 Crónicas 21-36',
        'Habacuc',
        'Jeremías',
        'Lamentaciones',
        'Ezequiel',
        'Daniel',
        'Esdras 1-6',
        'Hageo',
        'Zacarías',
        'Ester',
        'Esdras 7-10',
        'Nehemías',
        'Malaquías',
      ],
      times: 1,
    },
    nt: {
      items: [
        'Marcos',
        'Mateo',
        'Lucas',
        'Juan',
        'Hechos 1-14',
        'Santiago',
        'Gálatas',
        'Hechos 15-18',
        '1 Tesalonicenses',
        '2 Tesalonicenses',
        'Hechos 19',
        '1 Corintios',
        '2 Corintios',
        'Romanos',
        'Hechos 20-28',
        'Colosenses',
        'Filemón',
        'Efesios',
        'Filipenses',
        '1 Timoteo',
        'Tito',
        '1 Pedro',
        '2 Timoteo',
        '2 Pedro',
        'Judas',
        'Hebreos',
        '1 Juan',
        '2 Juan',
        '3 Juan',
        'Apocalipsis',
      ],
      times: 1,
    },
  }),
};

/**
 * La Biblia en un año (estándar / canónico) — 365 días.
 * Recorrido continuo de Génesis 1 a Apocalipsis 22 en orden tradicional (3–4 cap./día).
 * Total exacto: 1.189 capítulos (929 AT + 260 NT).
 */
export const CLASSIC_YEAR_PLAN: ReadingPlan = {
  id: CLASSIC_YEAR_PLAN_ID,
  name: 'La Biblia en un año (Clásico)',
  description:
    'Lectura tradicional de principio a fin: desde Génesis 1 hasta Apocalipsis 22 en 365 días (3–4 capítulos al día).',
  createdAt: '2026-01-01',
  isBuiltIn: true,
  sectionLabels: {
    at: 'Lectura del día (Génesis–Apocalipsis)',
  },
  days: buildPlanDays(365, {
    at: {
      items: ['ALL_BIBLE'],
      times: 1,
    },
  }),
};

export const BUILT_IN_PLANS: ReadingPlan[] = [
  JULIO_PLAN,
  CLASSIC_YEAR_PLAN,
  ROBERT_ROBERTS_PLAN,
  MCCHEYNE_PLAN,
  CHRONOLOGICAL_PLAN,
];
