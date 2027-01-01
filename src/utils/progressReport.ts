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
