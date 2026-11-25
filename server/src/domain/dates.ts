// Calendar-date arithmetic on "YYYY-MM-DD" strings (no time of day, no time zone shifts).

const toUtc = (d: string) =>
  Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));

export function addDays(date: string, days: number): string {
  return new Date(toUtc(date) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
}

/** ISO-8601 week label, e.g. "2026-W45" (used for "once per week" events). Weeks start on Monday;
 *  week 1 is the week containing the year's first Thursday. */
export function isoWeek(date: string): string {
  const d = new Date(toUtc(date));
  const weekday = (d.getUTCDay() + 6) % 7; // Monday = 0 … Sunday = 6
  d.setUTCDate(d.getUTCDate() - weekday + 3); // the Thursday of this week decides the year
  const year = d.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Thursday = jan4.getTime() - (((jan4.getUTCDay() + 6) % 7) - 3) * 86_400_000;
  const week = 1 + Math.round((d.getTime() - jan4Thursday) / (7 * 86_400_000));
  return `${year}-W${String(week).padStart(2, '0')}`;
}
