// Date helpers. Air and release dates are plain calendar dates ("2026-11-15") without a time zone,
// so they are handled as dates, never converted through UTC (that shifts them by a day near midnight).

/** Today's date as YYYY-MM-DD in the device's local time zone. */
export function todayLocal(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Whole days from `today` until `date` (negative if in the past). */
export function daysUntil(date: string, today = todayLocal()): number {
  const toUtcDay = (s: string) =>
    Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
  return Math.round((toUtcDay(date) - toUtcDay(today)) / 86_400_000);
}

/** "15 Nov 2026" */
export function formatDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
