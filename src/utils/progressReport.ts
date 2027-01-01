import { ProgressMap, ReadingDay } from '../types';
import { getAllDayChapters } from './bibleParser';
import { formatShortDate, getCalendarDateForPlanDay } from './datePlan';
import { getDayCompletionStats } from '../hooks/useReadingStore';

export interface ReportStats {
  totalDays: number;
  completedDays: number;
  partialDays: number;
  totalChaptersRead: number;
  totalChaptersYear: number;
  percentYear: number;
  currentStreak: number;
  bestStreak: number;
  sections: {
    at: { read: number; total: number };
    nt: { read: number; total: number };
    psalm: { read: number; total: number };
    proverb: { read: number; total: number };
  };
}

function csvEscape(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildProgressTextReport(params: {
  plan: ReadingDay[];
  planName: string;
  progress: ProgressMap;
  todayPlanDay: number;
  startDate: string;
  stats: ReportStats;
  includeAllDays?: boolean;
}): string {
  const {
    plan,
    planName,
    progress,
    todayPlanDay,
    startDate,
    stats,
    includeAllDays = false,
  } = params;

  const generatedAt = new Date().toLocaleString('es-ES', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const pendingUntilToday = plan
    .filter((d) => d.day < todayPlanDay)
    .reduce((acc, d) => {
      const { read, total } = getDayCompletionStats(d, progress[d.day]);
      return acc + Math.max(0, total - read);
    }, 0);

  const lines: string[] = [
    `INFORME DE PROGRESO DE LECTURA BÍBLICA`,
    `=======================================`,
    `Plan: ${planName}`,
    `Fecha del informe: ${generatedAt}`,
    `Fecha de inicio: ${startDate}`,
    `Día actual del plan: Día ${todayPlanDay} de ${stats.totalDays}`,
    ``,
    `RESUMEN GENERAL`,
    `---------------`,
    `• Avance del plan: ${stats.percentYear.toFixed(1)}% (${stats.completedDays}/${stats.totalDays} días completos)`,
    `• Días parciales: ${stats.partialDays}`,
    `• Capítulos leídos: ${stats.totalChaptersRead.toLocaleString('es-ES')} de ${stats.totalChaptersYear.toLocaleString('es-ES')}`,
    `• Capítulos pendientes (días anteriores): ${pendingUntilToday}`,
    `• Racha actual: ${stats.currentStreak} ${stats.currentStreak === 1 ? 'día' : 'días'}`,
    `• Mejor racha: ${stats.bestStreak} ${stats.bestStreak === 1 ? 'día' : 'días'}`,
    ``,
    `PROGRESO POR SECCIÓN`,
    `--------------------`,
  ];

  const sectionDefs: { label: string; data: { read: number; total: number } }[] = [
    { label: 'Antiguo Testamento', data: stats.sections.at },
    { label: 'Nuevo Testamento', data: stats.sections.nt },
    { label: 'Salmos', data: stats.sections.psalm },
    { label: 'Proverbios', data: stats.sections.proverb },
  ];

  for (const s of sectionDefs) {
    if (s.data.total <= 0) continue;
    const pct = ((s.data.read / s.data.total) * 100).toFixed(1);
    lines.push(
      `• ${s.label}: ${s.data.read}/${s.data.total} cap. (${pct}%)`
    );
  }

  lines.push('');
  lines.push(
    includeAllDays
      ? 'DETALLE DIARIO (PLAN COMPLETO)'
      : `DETALLE DIARIO (HASTA EL DÍA ${todayPlanDay})`
  );
  lines.push('------------------------------');

  for (const d of plan) {
    const dayMap = progress[d.day] || {};
    const allChs = getAllDayChapters(d);
    const readChs = allChs.filter((ch) => Boolean(dayMap[ch.key]));
    const unreadChs = allChs.filter((ch) => !dayMap[ch.key]);

    if (!includeAllDays && d.day > todayPlanDay && readChs.length === 0) {
      continue;
    }

    const calDate = formatShortDate(getCalendarDateForPlanDay(startDate, d.day));
    const statusIcon =
      allChs.length > 0 && readChs.length === allChs.length
        ? '✅'
        : readChs.length > 0
        ? '🟡'
        : '⬜';

    lines.push(
      `${statusIcon} Día ${d.day} (${calDate}) — ${readChs.length}/${allChs.length} cap.`
    );
    if (readChs.length > 0 && unreadChs.length > 0) {
      lines.push(`   Leídos: ${readChs.map((c) => c.label).join(', ')}`);
      lines.push(`   Pendientes: ${unreadChs.map((c) => c.label).join(', ')}`);
    } else if (unreadChs.length > 0) {
      const passages = [d.at, d.nt, d.psalm, d.proverb].filter(Boolean).join(' · ');
      lines.push(`   Pendiente: ${passages}`);
    }
  }

  lines.push('');
  lines.push('Generado con Biblia 365');

  return lines.join('\n');
}

export function buildProgressCsvReport(params: {
  plan: ReadingDay[];
  progress: ProgressMap;
  startDate: string;
}): string {
  const { plan, progress, startDate } = params;

  const header = [
    'Día',
    'Fecha',
    'Estado',
    'Capítulos leídos',
    'Capítulos totales',
    'Porcentaje',
    'AT',
    'NT',
    'Salmo',
    'Proverbio',
    'Capítulos leídos (lista)',
    'Capítulos pendientes (lista)',
  ];

  const rows: string[] = [header.map(csvEscape).join(',')];

  for (const d of plan) {
    const dayMap = progress[d.day] || {};
    const allChs = getAllDayChapters(d);
    const readChs = allChs.filter((ch) => Boolean(dayMap[ch.key]));
    const unreadChs = allChs.filter((ch) => !dayMap[ch.key]);

    const status =
      allChs.length > 0 && readChs.length === allChs.length
        ? 'Completo'
        : readChs.length > 0
        ? 'Parcial'
        : 'Sin leer';
    const pct =
      allChs.length > 0
        ? `${Math.round((readChs.length / allChs.length) * 100)}%`
        : '0%';
    const calDate = formatShortDate(getCalendarDateForPlanDay(startDate, d.day));

    rows.push(
      [
        d.day,
        calDate,
        status,
        readChs.length,
        allChs.length,
        pct,
        d.at || '',
        d.nt || '',
        d.psalm || '',
        d.proverb || '',
        readChs.map((c) => c.label).join('; '),
        unreadChs.map((c) => c.label).join('; '),
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  // Add UTF-8 BOM so Excel opens Spanish characters cleanly
  return '\uFEFF' + rows.join('\r\n');
}

export interface MultiPlanReportEntry {
  planId: string;
  planName: string;
  plan: ReadingDay[];
  progress: ProgressMap;
  stats: ReportStats;
  todayPlanDay: number;
}

export function computePlanReportStats(
  plan: ReadingDay[],
  progress: ProgressMap,
  todayPlanDay: number
): ReportStats {
  let completedDays = 0;
  let partialDays = 0;
  let totalChaptersRead = 0;
  let totalChaptersYear = 0;
  let atRead = 0, atTotal = 0;
  let ntRead = 0, ntTotal = 0;
  let psalmsRead = 0, psalmsTotal = 0;
  let proverbsRead = 0, proverbsTotal = 0;

  let bestStreak = 0;
  let runningStreak = 0;
  const completedFlags: boolean[] = [];

  for (const item of plan) {
    const dayMap = progress[item.day] || {};
    const allChs = getAllDayChapters(item);
    let dayRead = 0;
    for (const ch of allChs) {
      const done = Boolean(dayMap[ch.key]);
      totalChaptersYear += 1;
      if (done) {
        totalChaptersRead += 1;
        dayRead += 1;
      }
      if (ch.section === 'at') {
        atTotal += 1;
        if (done) atRead += 1;
      } else if (ch.section === 'nt') {
        ntTotal += 1;
        if (done) ntRead += 1;
      } else if (ch.section === 'psalm') {
        psalmsTotal += 1;
        if (done) psalmsRead += 1;
      } else if (ch.section === 'proverb') {
        proverbsTotal += 1;
        if (done) proverbsRead += 1;
      }
    }

    const isDone = allChs.length > 0 && dayRead === allChs.length;
    completedFlags.push(isDone);
    if (isDone) {
      completedDays += 1;
      runningStreak += 1;
      if (runningStreak > bestStreak) bestStreak = runningStreak;
    } else {
      runningStreak = 0;
      if (dayRead > 0) partialDays += 1;
    }
  }

  let currentStreak = 0;
  const todayIdx = Math.min(plan.length - 1, Math.max(0, todayPlanDay - 1));
  let startIdx = todayIdx;
  if (!completedFlags[todayIdx] && todayIdx > 0) {
    startIdx = todayIdx - 1;
  }
  for (let i = startIdx; i >= 0; i--) {
    if (completedFlags[i]) currentStreak += 1;
    else break;
  }

  const percentYear =
    totalChaptersYear > 0 ? (totalChaptersRead / totalChaptersYear) * 100 : 0;

  return {
    totalDays: plan.length,
    completedDays,
    partialDays,
    totalChaptersRead,
    totalChaptersYear,
    percentYear,
    currentStreak,
    bestStreak,
    sections: {
      at: { read: atRead, total: atTotal },
      nt: { read: ntRead, total: ntTotal },
      psalm: { read: psalmsRead, total: psalmsTotal },
      proverb: { read: proverbsRead, total: proverbsTotal },
    },
  };
}

export function buildMultiPlanTextReport(params: {
  entries: MultiPlanReportEntry[];
  startDate: string;
  includeAllDays?: boolean;
}): string {
  const { entries, startDate, includeAllDays = false } = params;
  if (entries.length === 1) {
    const e = entries[0];
    return buildProgressTextReport({
      plan: e.plan,
      planName: e.planName,
      progress: e.progress,
      todayPlanDay: e.todayPlanDay,
      startDate,
      stats: e.stats,
      includeAllDays,
    });
  }

  const generatedAt = new Date().toLocaleString('es-ES', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const lines: string[] = [
    `INFORME MULTIPLAN DE LECTURA BÍBLICA`,
    `====================================`,
    `Planes incluidos: ${entries.length}`,
    `Fecha del informe: ${generatedAt}`,
    `Fecha de inicio: ${startDate}`,
    ``,
    `RESUMEN COMPARATIVO`,
    `-------------------`,
  ];

  for (const e of entries) {
    lines.push(
      `• ${e.planName}: ${e.stats.percentYear.toFixed(1)}% (${e.stats.completedDays}/${e.stats.totalDays} días completos · ${e.stats.totalChaptersRead}/${e.stats.totalChaptersYear} cap. · racha ${e.stats.currentStreak} d.)`
    );
  }

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    lines.push('');
    lines.push('====================================');
    lines.push(`PLAN ${i + 1} DE ${entries.length}: ${e.planName.toUpperCase()}`);
    lines.push('====================================');
    lines.push(
      buildProgressTextReport({
        plan: e.plan,
        planName: e.planName,
        progress: e.progress,
        todayPlanDay: e.todayPlanDay,
        startDate,
        stats: e.stats,
        includeAllDays,
      })
    );
  }

  return lines.join('\n');
}

export function buildMultiPlanCsvReport(params: {
  entries: MultiPlanReportEntry[];
  startDate: string;
}): string {
  const { entries, startDate } = params;

  const header = [
    'Plan',
    'Día',
    'Fecha',
    'Estado',
    'Capítulos leídos',
    'Capítulos totales',
    'Porcentaje',
    'AT',
    'NT',
    'Salmo',
    'Proverbio',
    'Capítulos leídos (lista)',
    'Capítulos pendientes (lista)',
  ];

  const rows: string[] = [header.map(csvEscape).join(',')];

  for (const entry of entries) {
    for (const d of entry.plan) {
      const dayMap = entry.progress[d.day] || {};
      const allChs = getAllDayChapters(d);
      const readChs = allChs.filter((ch) => Boolean(dayMap[ch.key]));
      const unreadChs = allChs.filter((ch) => !dayMap[ch.key]);

      const status =
        allChs.length > 0 && readChs.length === allChs.length
          ? 'Completo'
          : readChs.length > 0
          ? 'Parcial'
          : 'Sin leer';
      const pct =
        allChs.length > 0
          ? `${Math.round((readChs.length / allChs.length) * 100)}%`
          : '0%';
      const calDate = formatShortDate(getCalendarDateForPlanDay(startDate, d.day));

      rows.push(
        [
          entry.planName,
          d.day,
          calDate,
          status,
          readChs.length,
          allChs.length,
          pct,
          d.at || '',
          d.nt || '',
          d.psalm || '',
          d.proverb || '',
          readChs.map((c) => c.label).join('; '),
          unreadChs.map((c) => c.label).join('; '),
        ]
          .map(csvEscape)
          .join(',')
      );
    }
  }

  return '\uFEFF' + rows.join('\r\n');
}
