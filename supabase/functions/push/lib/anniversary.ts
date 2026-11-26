// Month-birthdays and birthdays: a mirror of src/lib/anniversary.js (each function is bundled on its
// own, so it cannot import the app's module). Keep the two identical in behaviour: both run the same
// vectors in tests/unit/anniversary-vectors.mjs (tests/unit/birthdays.test.mjs and
// tests/unit/push-function.test.mjs).
//
// Rule: before the first birthday, one every month on the birth day-of-month (1..11 months; a month
// without that day uses its last day); from the first birthday on, once a year (the 12-month one is
// "1 year"; Feb 29 births get Feb 28 in non-leap years). Calendar dates in settings.timezone.

export type AnniversaryUnit = 'month' | 'year';

export interface Anniversary {
  /** 'm3' (3 months) or 'y1' (1 year) */
  key: string;
  unit: AnniversaryUnit;
  /** months (1..11) or years (1..) */
  count: number;
  /** months since birth (1..11, 12, 24, ...) */
  months: number;
  /** 'YYYY-MM-DD' */
  date: string;
}

export const BELATED_DAYS = 3;
const MAX_YEARS = 40;

const pad = (n: number) => String(n).padStart(2, '0');
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

function parse(s: string | null | undefined): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').slice(0, 10));
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  return { y, m: mo, d };
}

function diffDays(a: string, b: string): number {
  const p = parse(a)!;
  const q = parse(b)!;
  return Math.round((Date.UTC(q.y, q.m - 1, q.d) - Date.UTC(p.y, p.m - 1, p.d)) / 86_400_000);
}

export function anniversaryAt(birthDate: string, months: number): Anniversary | null {
  const b = parse(birthDate);
  if (!b || !Number.isInteger(months) || months < 1 || (months > 11 && months % 12 !== 0)) return null;
  const total = b.m - 1 + months;
  const y = b.y + Math.floor(total / 12);
  const m = (total % 12) + 1;
  const d = Math.min(b.d, daysInMonth(y, m));
  const unit: AnniversaryUnit = months < 12 ? 'month' : 'year';
  const count = unit === 'month' ? months : months / 12;
  return { key: `${unit === 'month' ? 'm' : 'y'}${count}`, unit, count, months, date: `${y}-${pad(m)}-${pad(d)}` };
}

const nextMonths = (months: number) => (months < 12 ? months + 1 : months + 12);

export function anniversariesThrough(birthDate: string, date: string): Anniversary[] {
  if (!parse(birthDate) || !parse(date)) return [];
  const out: Anniversary[] = [];
  for (let n = 1; n <= MAX_YEARS * 12; n = nextMonths(n)) {
    const a = anniversaryAt(birthDate, n)!;
    if (a.date > date) break;
    out.push(a);
  }
  return out;
}

export function latestAnniversary(birthDate: string, date: string): Anniversary | null {
  const list = anniversariesThrough(birthDate, date);
  return list.length ? list[list.length - 1] : null;
}

export function anniversaryOn(birthDate: string, date: string): Anniversary | null {
  const last = latestAnniversary(birthDate, date);
  return last && last.date === date ? last : null;
}

export function anniversaryByKey(birthDate: string, key: string): Anniversary | null {
  const m = /^(m|y)(\d{1,2})$/.exec(key || '');
  if (!m) return null;
  const n = Number(m[2]);
  return m[1] === 'm' ? (n <= 11 ? anniversaryAt(birthDate, n) : null) : n >= 1 && n <= MAX_YEARS ? anniversaryAt(birthDate, n * 12) : null;
}

export function recentAnniversary(birthDate: string, today: string, windowDays = BELATED_DAYS): { anniversary: Anniversary; belated: boolean; daysAgo: number } | null {
  const last = latestAnniversary(birthDate, today);
  if (!last) return null;
  const daysAgo = diffDays(last.date, today);
  if (daysAgo > windowDays) return null;
  return { anniversary: last, belated: daysAgo > 0, daysAgo };
}
