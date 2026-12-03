/** Pure date helpers on local calendar dates written as "YYYY-MM-DD". */

export function localDate(d = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

const toUtc = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const fromUtc = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(ymd: string, n: number): string {
  const d = toUtc(ymd);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUtc(d);
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(ymd: string): number {
  return (toUtc(ymd).getUTCDay() + 6) % 7;
}

/** The Monday of the week containing `ymd`. */
export function mondayOf(ymd: string): string {
  return addDays(ymd, -weekdayIndex(ymd));
}

/** ISO week id, e.g. "2026-w49". */
export function isoWeekId(ymd: string): string {
  const thursday = addDays(mondayOf(ymd), 3); // ISO year is the year of that week's Thursday
  const year = Number(thursday.slice(0, 4));
  const firstThursday = addDays(mondayOf(`${year}-01-04`), 3);
  const week =
    1 + Math.round((toUtc(thursday).getTime() - toUtc(firstThursday).getTime()) / (7 * 864e5));
  return `${year}-w${String(week).padStart(2, "0")}`;
}

/** Monday of an ISO week, e.g. mondayOfIsoWeek(2026, 49) → "2026-11-30". */
export function mondayOfIsoWeek(year: number, week: number): string {
  return addDays(mondayOf(`${year}-01-04`), (week - 1) * 7);
}

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const dayName = (ymd: string) => DAY_NAMES[weekdayIndex(ymd)];
