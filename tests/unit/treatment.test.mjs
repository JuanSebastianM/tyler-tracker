// The treatment plan: exact doses, the push function's mirror, states, reminders and their text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as app from '../../src/lib/treatment.js';
import * as fn from '../../supabase/functions/push/lib/treatment.ts';
import { medCandidates, planTick } from '../../supabase/functions/push/lib/schedule.ts';
import { notificationText } from '../../supabase/functions/push/lib/text.ts';
import { zonedToUtcMs } from '../../supabase/functions/push/lib/dates.ts';
import { LATE_AFTER_MINUTES, todoProgress } from '../../src/features/today/today-logic.js';
import { stageProgress } from '../../src/features/learn/logic.js';
import { addDays } from '../../src/lib/dates.js';

const TZ = 'America/Bogota';
const days = [];
for (let d = '2026-12-26'; d <= '2027-01-27'; d = addDays(d, 1)) days.push(d);
const all = days.flatMap((d) => app.dosesOn(d));
const brief = (date) => app.dosesOn(date).map((d) => `${d.time} ${d.slot} ${d.name} ${d.dose.es}`);

test('totals, and every key is unique', () => {
  const count = (med) => all.filter((d) => d.med === med).length;
  assert.deepEqual([count('metronid'), count('dipirona'), count('probiodog'), count('gibalance'), count('antax'), count('aciflux')], [14, 10, 10, 30, 30, 30]);
  assert.equal(new Set(all.map((d) => d.key)).size, 124);
  assert.equal(all[0].key, 'rx:2026-12-27:first:metronid');
});

test('first and last day of every (slot, medicine), and nothing outside the treatment', () => {
  const range = (slot, med) => {
    const dates = all.filter((d) => d.slot === slot && d.med === med).map((d) => d.date);
    return [dates[0], dates.at(-1), dates.length];
  };
  assert.deepEqual(range('am-food', 'metronid'), ['2026-12-28', '2027-01-03', 7]);
  assert.deepEqual(range('am-food', 'dipirona'), ['2026-12-28', '2027-01-01', 5]);
  assert.deepEqual(range('lunch', 'probiodog'), ['2026-12-28', '2027-01-05', 9]);
  assert.deepEqual(range('lunch', 'gibalance'), ['2026-12-28', '2027-01-25', 29]);
  assert.deepEqual(range('pm-food', 'metronid'), ['2026-12-28', '2027-01-02', 6]);
  assert.deepEqual(range('pm-food', 'dipirona'), ['2026-12-28', '2026-12-31', 4]);
  assert.deepEqual(range('am-fast', 'aciflux'), ['2026-12-28', '2027-01-11', 15]);
  assert.deepEqual(range('pm-fast', 'aciflux'), ['2026-12-28', '2027-01-11', 15]);
  assert.deepEqual(range('am-mid', 'antax'), ['2026-12-28', '2027-01-11', 15]);
  assert.deepEqual(range('night', 'antax'), ['2026-12-28', '2027-01-11', 15]);
  assert.deepEqual(['metronid', 'dipirona', 'probiodog', 'gibalance', 'antax'].map(app.lastDateOf), ['2027-01-03', '2027-01-01', '2027-01-05', '2027-01-25', '2027-01-11']);
  assert.deepEqual([app.FIRST_DATE, app.LAST_DATE], ['2026-12-27', '2027-01-25']);
  assert.deepEqual([app.dosesOn('2026-12-26'), app.dosesOn('2027-01-26'), app.dosesOn('2026-11-13')], [[], [], []]);
  assert.ok(app.isActive('2027-01-25') && !app.isActive('2027-01-26') && !app.isActive('2026-12-26'));
});

test('2026-12-27: only the two one-off slots, no Metronid or Dipirona in the evening', () => {
  assert.deepEqual(brief('2026-12-27'), [
    '13:45 first Metronid 0,2 ml',
    '13:45 first Dipirona ¼ de tableta',
    '19:00 dinner Probiodog 1 sobre',
    '19:00 dinner GI Balance 1 nugget',
  ]);
  assert.deepEqual(brief('2026-12-28'), [
    '06:30 am-fast Aciflux 1,5 ml',
    '07:15 am-food Metronid 0,2 ml',
    '07:15 am-food Dipirona ¼ de tableta',
    '09:15 am-mid Antax 5 ml',
    '12:30 lunch Probiodog 1 sobre',
    '12:30 lunch GI Balance 1 nugget',
    '18:30 pm-fast Aciflux 1,5 ml',
    '19:15 pm-food Metronid 0,2 ml',
    '19:15 pm-food Dipirona ¼ de tableta',
    '21:15 night Antax 5 ml',
  ]);
});

test('nothing is pending: every prescribed medicine is scheduled', () => {
  assert.deepEqual(app.PENDING_MEDS, []);
});

test('the push function mirror has the same doses every day', () => {
  for (const d of days) assert.deepEqual(fn.dosesOn(d), app.dosesOn(d), d);
});

test('slot states follow the meals: done, late after an hour, next, pending', () => {
  assert.equal(app.LATE_AFTER, LATE_AFTER_MINUTES);
  const states = (now, done = []) => app.slotStatus('2026-12-28', now, new Set(['rx:2026-12-28:am-fast:aciflux', ...done])).map((s) => s.state);
  const morning = ['rx:2026-12-28:am-food:metronid', 'rx:2026-12-28:am-food:dipirona'];
  assert.deepEqual(states('07:00'), ['done', 'next', 'pending', 'pending', 'pending', 'pending', 'pending']);
  assert.deepEqual(states('08:15'), ['done', 'next', 'pending', 'pending', 'pending', 'pending', 'pending']);
  assert.deepEqual(states('08:16'), ['done', 'late', 'next', 'pending', 'pending', 'pending', 'pending']);
  assert.deepEqual(states('08:16', morning.slice(0, 1)), ['done', 'late', 'next', 'pending', 'pending', 'pending', 'pending']); // half ticked is not done
  assert.deepEqual(states('08:16', morning), ['done', 'done', 'next', 'pending', 'pending', 'pending', 'pending']);
});

test('ticked doses do not count as roadmap to-dos', () => {
  const rows = [{ item_key: 'new-home.crate' }, { item_key: 'rx:2026-12-28:lunch:probiodog' }];
  const todos = [{ key: 'new-home.crate' }, { key: 'new-home.vet' }];
  assert.deepEqual([todoProgress(todos, rows).done, todoProgress(todos, rows).total], [1, 2]);
  const p = stageProgress({ todos }, new Set(rows.map((r) => r.item_key)));
  assert.deepEqual([p.done, p.total], [1, 2]);
});

test('reminders: at the slot time and 30 minutes later, only for doses not ticked', () => {
  const c = medCandidates(['2026-12-28'], [], TZ);
  assert.deepEqual(c.map((x) => x.id), ['am-fast', 'am-food', 'am-mid', 'lunch', 'pm-fast', 'pm-food', 'night'].flatMap((s) => [`rx:2026-12-28:${s}:first`, `rx:2026-12-28:${s}:second`]));
  assert.equal(new Date(c[0].at).toISOString(), '2026-12-28T11:30:00.000Z'); // 06:30 in Bogota
  assert.equal(c[1].at - c[0].at, 30 * 60_000);
  assert.equal(c[0].tag, c[1].tag);
  assert.ok(c.every((x) => x.pref === 'due' && x.path === '/today'));

  const half = medCandidates(['2026-12-28'], ['rx:2026-12-28:am-food:metronid'], TZ).filter((x) => x.id.includes('am-food'));
  assert.equal(half.length, 2);
  assert.ok(half.every((x) => x.text.doses.map((d) => d.med).join() === 'dipirona'));
  const both = medCandidates(['2026-12-28'], ['rx:2026-12-28:am-food:metronid', 'rx:2026-12-28:am-food:dipirona'], TZ);
  assert.ok(both.length === 12 && !both.some((x) => x.id.includes('am-food')));
  // A tick of another day does not count.
  assert.equal(medCandidates(['2026-12-28'], ['rx:2026-12-29:am-food:metronid'], TZ).find((x) => x.id.includes('am-food'))?.text.doses.length, 2);
  assert.deepEqual(medCandidates(['2026-11-13', '2026-12-26', '2027-01-26'], [], TZ), []);
  assert.deepEqual([...new Set(medCandidates(['2026-12-27'], [], TZ).map((x) => x.id.split(':')[2]))], ['first', 'dinner']);
});

test('planTick: each reminder is due at its own ticks across a day', () => {
  const data = { timezone: TZ, mealSlots: [], feedings: [], vaccinations: [], dewormings: [], vetVisits: [], reminders: [], tickedMeds: [] };
  const sentBy = new Map();
  for (let ms = zonedToUtcMs('2027-01-05', '00:00', TZ); ms < zonedToUtcMs('2027-01-06', '00:00', TZ); ms += 5 * 60_000) {
    for (const c of planTick(ms + 1500, data)) if (!sentBy.has(c.id)) sentBy.set(c.id, new Date(ms - 5 * 3600_000).toISOString().slice(11, 16));
  }
  assert.deepEqual([...sentBy], [
    ['rx:2027-01-05:am-fast:first', '06:30'], ['rx:2027-01-05:am-fast:second', '07:00'],
    ['rx:2027-01-05:am-mid:first', '09:15'], ['rx:2027-01-05:am-mid:second', '09:45'],
    ['rx:2027-01-05:lunch:first', '12:30'], ['rx:2027-01-05:lunch:second', '13:00'],
    ['rx:2027-01-05:pm-fast:first', '18:30'], ['rx:2027-01-05:pm-fast:second', '19:00'],
    ['rx:2027-01-05:night:first', '21:15'], ['rx:2027-01-05:night:second', '21:45'],
  ]);
});

test('reminder text: amounts, the Metronid warning, both languages, and honest when ticks are unknown', () => {
  const [first, second] = medCandidates(['2026-12-28'], [], TZ).filter((x) => x.id.includes('am-food'));
  const text = (c, l) => notificationText(c.text, l, 'Tyler');
  assert.match(text(first, 'es').title, /^Medicinas de Tyler · 7:15 a\. ?m\.$/);
  assert.equal(text(first, 'es').body, 'Metronid 0,2 ml (no 2 ml), Dipirona ¼ de tableta');
  assert.deepEqual(text(first, 'en'), { title: "Tyler's medicines · 7:15 AM", body: 'Metronid 0.2 ml (not 2 ml), Dipirona ¼ tablet' });
  assert.equal(text(second, 'es').title, 'Aún faltan medicinas de Tyler');
  assert.equal(text(second, 'en').title, 'Tyler still needs his medicines');
  const unknown = text(medCandidates(['2026-12-28'], null, TZ)[3], 'es');
  assert.match(unknown.title, /^Medicinas de Tyler · /);
  assert.match(unknown.body, /^Revisa primero si ya se las dieron: Metronid 0,2 ml \(no 2 ml\)/);
});
