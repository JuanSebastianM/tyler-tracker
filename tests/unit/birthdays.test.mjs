// Month-birthdays and birthdays: the shared rule (same vectors as the push function), the reserved
// milestone ids, the per-device record, the timezone day boundary, Recuerdos without duplicates and
// the words in both languages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as rule from '../../src/lib/anniversary.js';
import { todayIn } from '../../src/lib/dates.js';
import { registerStrings, setLocale } from '../../src/lib/i18n.js';
import {
  anniversaryMilestoneId, anniversaryKeyOfId, anniversaryEntries, celebratedDate, nextCelebratedRecord, BALLOONS, CELEBRATION_MS,
} from '../../src/features/birthdays/logic.js';
import { anniversaryLabel, celebrationMessage, bannerText, dayMonth, celebrationWish } from '../../src/features/birthdays/format.js';
import { buildTimeline } from '../../src/features/profile/logic.js';
import { checkAnniversaryRule } from './anniversary-vectors.mjs';

const TZ = 'America/Bogota';
const BIRTH = '2026-09-25';

for (const l of ['es', 'en']) {
  registerStrings(l, 'birthdays', JSON.parse(readFileSync(new URL(`../../src/features/birthdays/i18n/${l}.json`, import.meta.url), 'utf8')));
}

test('anniversary rule: shared vectors (month ends, leap day, the 11-month / 1-year switch, past list)', () => {
  checkAnniversaryRule(rule);
});

test('anniversary rule: the latest within 3 days, and once per device', () => {
  assert.deepEqual(rule.autoCelebration(BIRTH, '2026-11-25', null)?.belated, false);
  assert.equal(rule.autoCelebration(BIRTH, '2026-11-25', '2026-11-25'), null); // second open that day
  const belated = rule.autoCelebration(BIRTH, '2026-11-26', '2026-10-25');
  assert.equal(belated?.anniversary.key, 'm2');
  assert.equal(belated?.belated, true);
  assert.equal(rule.autoCelebration(BIRTH, '2026-11-28', null)?.anniversary.key, 'm2'); // day 3
  assert.equal(rule.autoCelebration(BIRTH, '2026-11-29', null), null); // day 4: replay only
  assert.equal(rule.autoCelebration(BIRTH, '2026-11-26', '9999-12-31'), null);
  // A later record (it was celebrated, or a newer one was) never replays an older one.
  assert.equal(rule.autoCelebration(BIRTH, '2026-11-26', '2026-12-25'), null);
});

test('anniversary rule: "today" is the settings timezone, not UTC or the device', () => {
  // 23:59 on Nov 24 in Bogota is already Nov 25 in UTC: no anniversary yet.
  assert.equal(todayIn(TZ, new Date('2026-11-25T04:59:00Z')), '2026-11-24');
  assert.equal(rule.anniversaryOn(BIRTH, todayIn(TZ, new Date('2026-11-25T04:59:00Z'))), null);
  assert.equal(rule.anniversaryOn(BIRTH, todayIn(TZ, new Date('2026-11-25T05:00:00Z')))?.key, 'm2');
  // 22:00 on Nov 25 in Bogota is Nov 26 in UTC: still the day.
  assert.equal(rule.anniversaryOn(BIRTH, todayIn(TZ, new Date('2026-11-26T03:00:00Z')))?.key, 'm2');
  assert.equal(rule.anniversaryOn(BIRTH, todayIn('Asia/Tokyo', new Date('2026-11-24T15:30:00Z')))?.key, 'm2');
});

test('reserved milestone ids: one per anniversary, round trip, never an ordinary uuid', () => {
  assert.equal(anniversaryMilestoneId('m2'), '00000000-b1d4-4000-8000-100000000002');
  assert.equal(anniversaryMilestoneId('y1'), '00000000-b1d4-4000-8000-200000000001');
  assert.match(anniversaryMilestoneId('m11'), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  for (const k of ['m1', 'm11', 'y1', 'y12', 'y40']) assert.equal(anniversaryKeyOfId(anniversaryMilestoneId(k)), k);
  assert.equal(anniversaryKeyOfId('m0000000-0000-4000-8000-000000000001'), null);
  assert.equal(anniversaryKeyOfId(crypto.randomUUID()), null);
  assert.equal(anniversaryKeyOfId('00000000-b1d4-4000-8000-100000000012'), null); // no 12-month key
  assert.throws(() => anniversaryMilestoneId('x'));
});

test('anniversaryEntries: reached ones, each with its stored row', () => {
  const row = { id: anniversaryMilestoneId('m1'), title: '1 mes', happened_on: '2026-10-25', story: 'Pastel' };
  const list = anniversaryEntries(BIRTH, '2026-11-26', [row, { id: 'other' }]);
  assert.deepEqual(list.map((e) => [e.anniversary.key, e.milestone?.story ?? null]), [['m1', 'Pastel'], ['m2', null]]);
  assert.deepEqual(anniversaryEntries(null, '2026-11-26', []), []);
});

test('celebration record: survives junk, never moves back', () => {
  assert.equal(celebratedDate(null), null);
  assert.equal(celebratedDate({ date: 'yesterday' }), null);
  assert.equal(celebratedDate({ date: '2026-11-25' }), '2026-11-25');
  assert.deepEqual(nextCelebratedRecord(null, '2026-11-25'), { date: '2026-11-25' });
  assert.deepEqual(nextCelebratedRecord({ date: '2026-11-25' }, '2026-10-25'), { date: '2026-11-25' }); // replaying an old one
  assert.deepEqual(nextCelebratedRecord({ date: '2026-10-25' }, '2026-11-25'), { date: '2026-11-25' });
});

test('balloons: a sensible number, all gone by the end, some carrying the photo', () => {
  assert.ok(BALLOONS.length >= 8 && BALLOONS.length <= 16);
  for (const b of BALLOONS) assert.ok((b.delay + b.dur) * 1000 <= CELEBRATION_MS);
  assert.ok(BALLOONS.filter((b) => b.photo).length >= 2);
  assert.ok(BALLOONS.slice(0, 5).some((b) => b.photo)); // the still card has one too
});

test('Recuerdos: computed anniversaries in the timeline, a stored one shows once', () => {
  const anns = rule.anniversariesThrough(BIRTH, '2026-11-26');
  const stored = { id: anniversaryMilestoneId('m2'), title: '2 meses', happened_on: '2026-11-25', story: 'Torta de pollo', created_at: '2026-11-25T20:00:00Z' };
  const other = { id: 'x1', title: 'Primer baño', happened_on: '2026-11-25', story: null, created_at: '2026-11-25T21:00:00Z' };
  const photo = { id: 'p1', storage_path: 'milestones/a.jpg', milestone_id: stored.id, caption: null, taken_on: '2026-11-25', width: 1, height: 1, created_at: '2026-11-25T20:00:00Z' };
  const items = buildTimeline([stored, other], [photo], TZ, anns);
  assert.deepEqual(items.map((i) => i.key), ['a:m2', 'm:x1', 'a:m1']);
  const m2 = /** @type {any} */ (items[0]);
  assert.equal(m2.milestone.story, 'Torta de pollo');
  assert.deepEqual(m2.photos.map((p) => p.id), ['p1']);
  assert.equal(/** @type {any} */ (items[2]).milestone, null);
  // Without anniversaries (no birth date yet) the stored row is an ordinary milestone.
  assert.deepEqual(buildTimeline([stored], [], TZ).map((i) => i.kind), ['milestone']);
});

test('words: labels, messages and the banner in both languages, singular and plural', () => {
  const at = (n) => rule.anniversaryAt(BIRTH, n);
  setLocale('es');
  assert.equal(anniversaryLabel(at(1)), '1 mes');
  assert.equal(anniversaryLabel(at(3)), '3 meses');
  assert.equal(anniversaryLabel(at(12)), '1 año');
  assert.equal(anniversaryLabel(at(24)), '2 años');
  assert.equal(dayMonth('2026-11-25'), '25 de noviembre');
  assert.equal(celebrationMessage(at(3), 'Tyler', '2026-12-25'), '¡Tyler cumple 3 meses!');
  assert.equal(celebrationMessage(at(1), 'Tyler', '2026-10-25'), '¡Tyler cumple 1 mes!');
  assert.equal(celebrationMessage(at(12), 'Tyler', '2027-09-25'), '¡Tyler cumple 1 año!');
  assert.equal(celebrationMessage(at(2), 'Tyler', '2026-11-26'), '¡Tyler cumplió 2 meses el 25 de noviembre!');
  assert.equal(bannerText(at(2), 'Tyler', '2026-11-26'), 'Tyler cumplió 2 meses el 25 de noviembre');
  assert.equal(bannerText(at(2), 'Tyler', '2026-11-25'), '¡Hoy Tyler cumple 2 meses!');
  assert.equal(celebrationWish(at(24)), '¡Feliz cumpleaños!');
  assert.equal(anniversaryLabel(at(3), 'en'), '3 months');
  setLocale('en');
  assert.equal(anniversaryLabel(at(1)), '1 month');
  assert.equal(anniversaryLabel(at(36)), '3 years');
  assert.equal(celebrationMessage(at(3), 'Tyler', '2026-12-25'), 'Tyler turns 3 months!');
  assert.equal(celebrationMessage(at(12), 'Tyler', '2027-09-25'), 'Tyler turns 1 year!');
  assert.equal(celebrationMessage(at(2), 'Tyler', '2026-11-27'), 'Tyler turned 2 months on November 25!');
  assert.equal(bannerText(at(1), 'Tyler', '2026-10-25'), 'Tyler turns 1 month today!');
  assert.equal(celebrationWish(at(2)), 'Happy month-birthday!');
  setLocale('es');
});
