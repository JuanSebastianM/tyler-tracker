// Pure helpers for month-birthdays and birthdays (no DOM, no I/O; tests/unit/birthdays.test.mjs).
// The anniversary rule itself is src/lib/anniversary.js (shared with the push function's mirror).
import { anniversariesThrough } from '../../lib/anniversary.js';

/** @typedef {import('../../lib/anniversary.js').Anniversary} Anniversary */

/**
 * Reserved `milestones.id` for the photo/note an editor adds to an anniversary. Deterministic, so
 * the row is linked to its anniversary whatever its title or date say, both phones adding one at
 * once end up with one row (the outbox turns the second insert's 23505 into an update of the same
 * id), and no schema change is needed. The fixed prefix never comes out of crypto.randomUUID()
 * in practice (122 random bits). Format: 00000000-b1d4-4000-8000-<1 month | 2 year><count, 11 digits>.
 * @param {string} key 'm3' | 'y1'
 */
export function anniversaryMilestoneId(key) {
  const m = /^(m|y)(\d{1,2})$/.exec(key);
  if (!m) throw new RangeError(`Invalid anniversary key: ${key}`);
  return `${ANNIVERSARY_ID_PREFIX}${m[1] === 'm' ? '1' : '2'}${m[2].padStart(11, '0')}`;
}
export const ANNIVERSARY_ID_PREFIX = '00000000-b1d4-4000-8000-';

/** The anniversary key of a reserved milestone id, or null for an ordinary milestone. @param {string | null | undefined} id */
export function anniversaryKeyOfId(id) {
  const m = /^00000000-b1d4-4000-8000-([12])(\d{11})$/.exec(id || '');
  if (!m) return null;
  const n = Number(m[2]);
  if (m[1] === '1' ? n < 1 || n > 11 : n < 1) return null;
  return `${m[1] === '1' ? 'm' : 'y'}${n}`;
}

/**
 * The anniversaries reached by `today`, each with the milestone row stored for it (or null).
 * @param {string | null | undefined} birthDate @param {string} today
 * @param {Array<{ id: string }>} milestones
 * @returns {Array<{ anniversary: Anniversary, milestone: any }>}
 */
export function anniversaryEntries(birthDate, today, milestones) {
  if (!birthDate) return [];
  const byId = new Map(milestones.map((m) => [m.id, m]));
  return anniversariesThrough(birthDate, today).map((a) => ({ anniversary: a, milestone: byId.get(anniversaryMilestoneId(a.key)) || null }));
}

/**
 * The last anniversary celebrated on this device, from its stored record.
 * @param {unknown} record value of localStorage 'tt.birthdays.celebrated'
 * @returns {string | null} 'YYYY-MM-DD'
 */
export function celebratedDate(record) {
  const d = /** @type {any} */ (record)?.date;
  return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
}

/**
 * The record after celebrating `date` here: never moves back (replaying an old one keeps the latest).
 * @param {unknown} record @param {string} date
 */
export function nextCelebratedRecord(record, date) {
  const cur = celebratedDate(record);
  return cur && cur >= date ? { date: cur } : { date };
}

/**
 * Balloon layout for the celebration (deterministic, so every play and screenshot looks the same).
 * x: left edge in % of the width, size in px, dur/delay in s, sway in px, tone index, photo: carries
 * the profile photo. Every balloon is off screen by `CELEBRATION_MS`.
 */
export const BALLOONS = [
  { x: 4, size: 64, dur: 4.6, delay: 0.1, sway: 10, tone: 0, photo: false },
  { x: 18, size: 82, dur: 5.0, delay: 0.5, sway: 14, tone: 1, photo: true },
  { x: 34, size: 58, dur: 4.4, delay: 0.0, sway: 8, tone: 2, photo: false },
  { x: 50, size: 72, dur: 4.9, delay: 0.9, sway: 12, tone: 3, photo: false },
  { x: 66, size: 86, dur: 5.1, delay: 0.3, sway: 16, tone: 4, photo: true },
  { x: 82, size: 60, dur: 4.5, delay: 0.7, sway: 9, tone: 5, photo: false },
  { x: 10, size: 70, dur: 4.8, delay: 1.2, sway: 12, tone: 2, photo: false },
  { x: 42, size: 88, dur: 5.2, delay: 1.0, sway: 15, tone: 0, photo: true },
  { x: 74, size: 64, dur: 4.6, delay: 1.3, sway: 10, tone: 1, photo: false },
  { x: 58, size: 56, dur: 4.3, delay: 1.6, sway: 8, tone: 5, photo: false },
  { x: 26, size: 62, dur: 4.4, delay: 1.7, sway: 9, tone: 3, photo: false },
  { x: 88, size: 74, dur: 4.7, delay: 1.5, sway: 11, tone: 4, photo: false },
];
/** How long the animated celebration lasts before it ends by itself (ms). */
export const CELEBRATION_MS = 6500;
/** The still (reduced-motion) card stays a little longer: there is nothing to watch, only to read. */
export const STILL_CELEBRATION_MS = 8000;
