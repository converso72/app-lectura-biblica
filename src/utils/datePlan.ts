export function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseIsoLocal(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

/**
 * Returns the plan day (1..totalDays) corresponding to targetDate given startDateIso.
 */
export function getPlanDayForDate(
  startDateIso: string,
  targetDate: Date = new Date(),
  totalDays: number = 365
): number {
  const start = parseIsoLocal(startDateIso);
  const target = new Date(
    targetDate.getFullYear(),
    targetDate.getMonth(),
    targetDate.getDate(),
    0,
    0,
    0,
    0
  );
  const diffMs = target.getTime() - start.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 1;
  return Math.min(Math.max(1, totalDays), diffDays + 1);
}

export function getCalendarDateForPlanDay(startDateIso: string, planDay: number): Date {
  const start = parseIsoLocal(startDateIso);
  const result = new Date(start);
  result.setDate(start.getDate() + (planDay - 1));
  return result;
}

export function formatSpanishDate(date: Date): string {
  return new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

export function formatShortDate(date: Date): string {
  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
  }).format(date);
}
