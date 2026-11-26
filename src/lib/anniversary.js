// Month-birthdays and birthdays: the one rule, shared by the app (Recuerdos, Hoy, the celebration)
// and mirrored by the push function (supabase/functions/push/lib/anniversary.ts). Both are pure and
// dependency-free and run the same test vectors (tests/unit/anniversary-vectors.mjs).
//
// Owner's rule (2026-11-26):
//  - Before the first birthday: one every month on the birth day-of-month (1 month ... 11 months).
//    A month without that day (born on the 29th to 31st) uses its last day.
//  - From the first birthday on: once a year (1 year, 2 years ...). The 12-month one IS "1 year".
//    Born on Feb 29: Feb 28 in non-leap years.
//  - Dates are calendar dates ('YYYY-MM-DD'), wall-clock in settings.timezone (the caller passes
//    "today" already computed in that timezone).

/**
 * @typedef {'month' | 'year'} AnniversaryUnit
 * @typedef {object} Anniversary
 * @property {string} key      'm3' (3 months) or 'y1' (1 year): stable for the n-th anniversary
 * @property {AnniversaryUnit} unit
 * @property {number} count    months (1..11) or years (1..)
 * @property {number} months   months since birth (1..11, 12, 24, ...): the sort order
 * @property {string} date     'YYYY-MM-DD'
 */

/** A belated celebration plays at most this many days after the anniversary. */
export const BELATED_DAYS = 3;
/** Never list more than this many years (a guard against a bogus birth date). */
const MAX_YEARS = 40;

const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');

/** @param {string} s @returns {{ y: number, m: number, d: number } | null} */
function parse(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').slice(0, 10));
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  return { y, m: mo, d };
}

/** @param {number} y @param {number} m 1..12 */
function daysInMonth(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Whole days from a to b. @param {string} a @param {string} b */
function diffDays(a, b) {
  const p = /** @type {{ y: number, m: number, d: number }} */ (parse(a));
  const q = /** @type {{ y: number, m: number, d: number }} */ (parse(b));
  return Math.round((Date.UTC(q.y, q.m - 1, q.d) - Date.UTC(p.y, p.m - 1, p.d)) / 86_400_000);
}

/**
 * The anniversary `months` months after birth (1..11 for month-birthdays, multiples of 12 for
 * birthdays). Null for an invalid birth date or a month count that is not an anniversary.
 * @param {string} birthDate @param {number} months
 * @returns {Anniversary | null}
 */
export function anniversaryAt(birthDate, months) {
  const b = parse(birthDate);
  if (!b || !Number.isInteger(months) || months < 1 || (months > 11 && months % 12 !== 0)) return null;
  const total = b.m - 1 + months;
  const y = b.y + Math.floor(total / 12);
  const m = (total % 12) + 1;
  const d = Math.min(b.d, daysInMonth(y, m));
  const unit = months < 12 ? 'month' : 'year';
  const count = unit === 'month' ? months : months / 12;
  return { key: `${unit === 'month' ? 'm' : 'y'}${count}`, unit, count, months, date: `${y}-${pad(m)}-${pad(d)}` };
}

/** Months since birth of the anniversary after `months` (1..11, 12, 24, ...). @param {number} months */
const nextMonths = (months) => (months < 12 ? months + 1 : months + 12);

/**
 * Every anniversary on or before `date`, oldest first.
 * @param {string} birthDate @param {string} date
 * @returns {Anniversary[]}
 */
export function anniversariesThrough(birthDate, date) {
  if (!parse(birthDate) || !parse(date)) return [];
  /** @type {Anniversary[]} */
  const out = [];
  for (let n = 1; n <= MAX_YEARS * 12; n = nextMonths(n)) {
    const a = /** @type {Anniversary} */ (anniversaryAt(birthDate, n));
    if (a.date > date) break;
    out.push(a);
  }
  return out;
}

/** The anniversary that falls on `date`, if any. @param {string} birthDate @param {string} date */
export function anniversaryOn(birthDate, date) {
  const last = latestAnniversary(birthDate, date);
  return last && last.date === date ? last : null;
}

/** The most recent anniversary on or before `date`. @param {string} birthDate @param {string} date */
export function latestAnniversary(birthDate, date) {
  const list = anniversariesThrough(birthDate, date);
  return list.length ? list[list.length - 1] : null;
}

/** The anniversary with this key ('m3', 'y1'), whatever its date. @param {string} birthDate @param {string} key */
export function anniversaryByKey(birthDate, key) {
  const m = /^(m|y)(\d{1,2})$/.exec(key || '');
  if (!m) return null;
  const n = Number(m[2]);
  return m[1] === 'm' ? (n <= 11 ? anniversaryAt(birthDate, n) : null) : n >= 1 && n <= MAX_YEARS ? anniversaryAt(birthDate, n * 12) : null;
}

/**
 * The latest anniversary if it is today or at most `windowDays` days ago (null otherwise), with
 * `belated` when it is not today. Used by the Hoy banner and the automatic celebration.
 * @param {string} birthDate @param {string} today
 * @param {number} [windowDays]
 * @returns {{ anniversary: Anniversary, belated: boolean, daysAgo: number } | null}
 */
export function recentAnniversary(birthDate, today, windowDays = BELATED_DAYS) {
  const last = latestAnniversary(birthDate, today);
  if (!last) return null;
  const daysAgo = diffDays(last.date, today);
  if (daysAgo > windowDays) return null;
  return { anniversary: last, belated: daysAgo > 0, daysAgo };
}

/**
 * What to celebrate automatically on this device now: the recent anniversary (today or belated
 * within the window) unless this device already celebrated it or a later one.
 * @param {string} birthDate @param {string} today
 * @param {string | null | undefined} celebratedDate date of the last anniversary celebrated here
 */
export function autoCelebration(birthDate, today, celebratedDate) {
  const r = recentAnniversary(birthDate, today);
  if (!r) return null;
  if (celebratedDate && celebratedDate >= r.anniversary.date) return null;
  return r;
}
