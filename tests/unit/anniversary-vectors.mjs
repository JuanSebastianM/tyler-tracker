// Shared test vectors for the anniversary rule. The app's module (src/lib/anniversary.js) and the
// push function's mirror (supabase/functions/push/lib/anniversary.ts) must give the same answers:
// tests/unit/birthdays.test.mjs and tests/unit/push-function.test.mjs both run checkAnniversaryRule.
import assert from 'node:assert/strict';

const TYLER = '2026-09-25';

/** [birth, months since birth, expected date or null] */
export const AT = [
  [TYLER, 1, '2026-10-25'],
  [TYLER, 2, '2026-11-25'],
  [TYLER, 3, '2026-12-25'],
  [TYLER, 4, '2027-01-25'], // year rollover
  [TYLER, 11, '2027-08-25'],
  [TYLER, 12, '2027-09-25'], // the 12-month one is "1 year"
  [TYLER, 24, '2028-09-25'],
  [TYLER, 0, null],
  [TYLER, 13, null], // no monthly ones after the first birthday
  [TYLER, 18, null],
  ['2026-01-31', 1, '2026-02-28'], // month without the day: its last day
  ['2026-01-31', 2, '2026-03-31'],
  ['2026-01-31', 3, '2026-04-30'],
  ['2027-01-31', 1, '2027-02-28'],
  ['2028-01-31', 1, '2028-02-29'], // leap year
  ['2026-08-31', 1, '2026-09-30'],
  ['2026-08-31', 6, '2027-02-28'],
  ['2026-03-30', 11, '2027-02-28'],
  ['2027-03-30', 11, '2028-02-29'],
  ['2026-03-29', 11, '2027-02-28'],
  ['2028-02-29', 1, '2028-03-29'],
  ['2028-02-29', 12, '2029-02-28'], // Feb 29 births: Feb 28 in non-leap years
  ['2028-02-29', 24, '2030-02-28'],
  ['2028-02-29', 48, '2032-02-29'],
  ['2026-12-15', 1, '2027-01-15'],
  ['2026-12-15', 12, '2027-12-15'],
  ['not-a-date', 1, null],
  ['2026-02-30', 1, null],
];

const MONTHS = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10', 'm11'];
/** [birth, date, keys of every anniversary on or before date] */
export const THROUGH = [
  [TYLER, '2026-09-25', []], // the birth day itself is not an anniversary
  [TYLER, '2026-10-24', []],
  [TYLER, '2026-10-25', ['m1']],
  [TYLER, '2026-11-24', ['m1']],
  [TYLER, '2026-11-26', ['m1', 'm2']], // Oct 25 and Nov 25 already happened
  [TYLER, '2027-09-24', MONTHS],
  [TYLER, '2027-09-25', [...MONTHS, 'y1']],
  [TYLER, '2028-09-24', [...MONTHS, 'y1']], // nothing monthly in the second year
  [TYLER, '2029-09-25', [...MONTHS, 'y1', 'y2', 'y3']],
  ['2026-01-31', '2026-02-28', ['m1']],
  ['bad', '2026-11-26', []],
];

/** [birth, date, key on that date or null] */
export const ON = [
  [TYLER, '2026-11-25', 'm2'],
  [TYLER, '2026-11-26', null],
  [TYLER, '2026-09-25', null],
  [TYLER, '2027-08-25', 'm11'],
  [TYLER, '2027-09-25', 'y1'],
  [TYLER, '2027-10-25', null], // after year one: no monthly
  [TYLER, '2028-09-25', 'y2'],
  ['2026-01-31', '2026-02-28', 'm1'],
  ['2028-02-29', '2029-02-28', 'y1'],
  ['2028-02-29', '2029-03-01', null],
];

/** [birth, today, expected recentAnniversary or null] (the 3-day belated window) */
export const RECENT = [
  [TYLER, '2026-11-25', { key: 'm2', belated: false, daysAgo: 0 }],
  [TYLER, '2026-11-26', { key: 'm2', belated: true, daysAgo: 1 }],
  [TYLER, '2026-11-28', { key: 'm2', belated: true, daysAgo: 3 }],
  [TYLER, '2026-11-29', null], // day 4: too late
  [TYLER, '2026-10-24', null],
  [TYLER, '2026-09-30', null],
  [TYLER, '2027-01-01', { key: 'm3', belated: true, daysAgo: 7 }, 7], // a wider window
  ['2026-01-31', '2026-03-02', { key: 'm1', belated: true, daysAgo: 2 }], // Feb 28 + 2 days
];

/** [birth, key, date or null] */
export const BY_KEY = [
  [TYLER, 'm3', '2026-12-25'],
  [TYLER, 'y1', '2027-09-25'],
  [TYLER, 'y2', '2028-09-25'],
  [TYLER, 'm12', null],
  [TYLER, 'm0', null],
  [TYLER, 'x1', null],
];

/**
 * Run every vector against a module exporting the rule.
 * @param {any} m
 */
export function checkAnniversaryRule(m) {
  for (const [birth, months, date] of AT) {
    const a = m.anniversaryAt(birth, months);
    assert.equal(a ? a.date : null, date, `anniversaryAt(${birth}, ${months})`);
    if (a) {
      assert.equal(a.months, months);
      assert.equal(a.unit, months < 12 ? 'month' : 'year');
      assert.equal(a.count, months < 12 ? months : months / 12);
      assert.equal(a.key, `${a.unit === 'month' ? 'm' : 'y'}${a.count}`);
    }
  }
  for (const [birth, date, keys] of THROUGH) {
    const list = m.anniversariesThrough(birth, date);
    assert.deepEqual(list.map((a) => a.key), keys, `anniversariesThrough(${birth}, ${date})`);
    assert.deepEqual(list.map((a) => a.date), [...list.map((a) => a.date)].sort(), 'oldest first');
    assert.equal(m.latestAnniversary(birth, date)?.key ?? null, keys.length ? keys[keys.length - 1] : null);
  }
  for (const [birth, date, key] of ON) assert.equal(m.anniversaryOn(birth, date)?.key ?? null, key, `anniversaryOn(${birth}, ${date})`);
  for (const [birth, today, want, window] of RECENT) {
    const r = m.recentAnniversary(birth, today, window);
    assert.deepEqual(r ? { key: r.anniversary.key, belated: r.belated, daysAgo: r.daysAgo } : null, want, `recentAnniversary(${birth}, ${today})`);
  }
  for (const [birth, key, date] of BY_KEY) assert.equal(m.anniversaryByKey(birth, key)?.date ?? null, date, `anniversaryByKey(${birth}, ${key})`);
  assert.equal(m.BELATED_DAYS, 3);
}

/** Every day from `from` for `days` days. @param {string} from @param {number} days */
export function* eachDay(from, days) {
  const start = Date.parse(`${from}T00:00:00Z`);
  for (let i = 0; i < days; i++) yield new Date(start + i * 86_400_000).toISOString().slice(0, 10);
}
