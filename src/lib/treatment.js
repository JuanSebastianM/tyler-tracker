// Tyler's medication schedule after the endoscopy of 2026-12-26: the vet's plan as data, plus pure
// functions over it. Mirrored by the push function (supabase/functions/push/lib/treatment.ts), which
// cannot import from src; tests/unit/treatment.test.mjs compares both for every day.
//
// THIS IS MEDICAL DATA. Change a dose, time or date only when the vet's plan changes, in both files,
// together with the totals in the test. A dose is a (date, slot, medicine); dates are calendar dates
// and times wall-clock in settings.timezone, both ends inclusive.

/**
 * @typedef {{ es: string, en: string }} Text
 * @typedef {'metronid' | 'dipirona' | 'probiodog' | 'gibalance' | 'aciflux' | 'antax'} MedId
 * @typedef {'am-fast' | 'am-food' | 'am-mid' | 'first' | 'lunch' | 'pm-fast' | 'dinner' | 'pm-food' | 'night'} SlotId
 * @typedef {object} Dose
 * @property {string} key     checklist_done.item_key when given: rx:<date>:<slot>:<med>
 * @property {string} date    'YYYY-MM-DD'
 * @property {SlotId} slot
 * @property {string} time    'HH:MM'
 * @property {MedId} med
 * @property {string} name
 * @property {Text} dose
 * @property {Text} [note]    how to give it
 * @property {Text} [notDose] the easy misreading of the dose ("no 2 ml")
 */

/** @type {Record<MedId, { name: string, dose: Text, notDose?: Text }>} */
export const MEDS = {
  metronid: { name: 'Metronid', dose: { es: '0,2 ml', en: '0.2 ml' }, notDose: { es: 'no 2 ml', en: 'not 2 ml' } },
  dipirona: { name: 'Dipirona', dose: { es: '¼ de tableta', en: '¼ tablet' } },
  probiodog: { name: 'Probiodog', dose: { es: '1 sobre', en: '1 sachet' } },
  gibalance: { name: 'GI Balance', dose: { es: '1 nugget', en: '1 nugget' } },
  aciflux: { name: 'Aciflux', dose: { es: '1,5 ml', en: '1.5 ml' } },
  antax: { name: 'Antax', dose: { es: '5 ml', en: '5 ml' } },
};

/** In time order. @type {Array<{ id: SlotId, time: string, when: Text }>} */
export const SLOTS = [
  { id: 'am-fast', time: '06:30', when: { es: '30 minutos antes del desayuno', en: '30 minutes before breakfast' } },
  { id: 'am-food', time: '07:15', when: { es: 'al terminar el desayuno', en: 'right after breakfast' } },
  { id: 'am-mid', time: '09:15', when: { es: 'a media mañana', en: 'mid-morning' } },
  { id: 'lunch', time: '12:30', when: { es: 'con el almuerzo', en: 'with lunch' } },
  { id: 'first', time: '13:45', when: { es: 'al terminar de comer', en: 'right after eating' } },
  { id: 'pm-fast', time: '18:30', when: { es: '30 minutos antes de la cena', en: '30 minutes before dinner' } },
  { id: 'dinner', time: '19:00', when: { es: 'con la cena', en: 'with dinner' } },
  { id: 'pm-food', time: '19:15', when: { es: 'al terminar la cena', en: 'right after dinner' } },
  { id: 'night', time: '21:15', when: { es: 'en la noche', en: 'at night' } },
];

/** @type {Array<{ slot: SlotId, med: MedId, from: string, to: string, note?: Text }>} */
export const PLAN = [
  // The first day only.
  { slot: 'first', med: 'metronid', from: '2026-12-27', to: '2026-12-27' },
  { slot: 'first', med: 'dipirona', from: '2026-12-27', to: '2026-12-27' },
  { slot: 'dinner', med: 'probiodog', from: '2026-12-27', to: '2026-12-27' },
  { slot: 'dinner', med: 'gibalance', from: '2026-12-27', to: '2026-12-27' },
  // Every day.
  { slot: 'am-fast', med: 'aciflux', from: '2026-12-28', to: '2027-01-11' },
  { slot: 'pm-fast', med: 'aciflux', from: '2026-12-28', to: '2027-01-11' },
  { slot: 'am-food', med: 'metronid', from: '2026-12-28', to: '2027-01-03' },
  { slot: 'am-food', med: 'dipirona', from: '2026-12-28', to: '2027-01-01' },
  { slot: 'lunch', med: 'probiodog', from: '2026-12-28', to: '2027-01-05', note: { es: 'mezclado con la comida', en: 'mixed into his food' } },
  { slot: 'lunch', med: 'gibalance', from: '2026-12-28', to: '2027-01-25' },
  { slot: 'pm-food', med: 'metronid', from: '2026-12-28', to: '2027-01-02' },
  { slot: 'pm-food', med: 'dipirona', from: '2026-12-28', to: '2026-12-31' },
  { slot: 'am-mid', med: 'antax', from: '2026-12-28', to: '2027-01-11', note: { es: 'separado de las otras medicinas', en: 'apart from the other medicines' } },
  { slot: 'night', med: 'antax', from: '2026-12-28', to: '2027-01-11', note: { es: 'separado de las otras medicinas', en: 'apart from the other medicines' } },
];

/** Prescribed but not started: shown, never scheduled or notified. @type {Array<{ name: string, dose: Text, status: Text }>} */
export const PENDING_MEDS = [];

/** @type {Text[]} */
export const CAUTIONS = [
  { es: 'Metronid: son 0,2 ml, no 2 ml. Usa una jeringa de 1 ml.', en: "Metronid: it's 0.2 ml, not 2 ml. Use a 1 ml syringe." },
  { es: 'Aciflux: agita el frasco y dáselo con el estómago vacío.', en: 'Aciflux: shake the bottle and give it on an empty stomach.' },
  { es: 'Antax: agita el frasco y dáselo 2 horas aparte de las otras medicinas, porque puede reducir su absorción.', en: 'Antax: shake the bottle and give it 2 hours apart from the other medicines, because it can reduce their absorption.' },
  { es: 'No repitas ni dupliques una dosis si la vomita o se olvida; pregúntale al veterinario.', en: "Don't repeat or double a dose if he vomits it or you forget it; ask the vet." },
  { es: 'No le des ibuprofeno, acetaminofén ni diclofenaco.', en: "Don't give him ibuprofen, acetaminophen (paracetamol) or diclofenac." },
  { es: 'Si vomita varias veces, hay sangre, respira con dificultad o cuesta despertarlo: urgencias.', en: "If he vomits several times, there is blood, he struggles to breathe or he's hard to wake: go to emergency care." },
];

export const FIRST_DATE = PLAN.reduce((d, p) => (p.from < d ? p.from : d), PLAN[0].from);
export const LAST_DATE = PLAN.reduce((d, p) => (p.to > d ? p.to : d), PLAN[0].to);

/** @param {string} date @param {string} slot @param {string} med */
export const doseKey = (date, slot, med) => `rx:${date}:${slot}:${med}`;

/** Every dose on `date`, in time order. @param {string} date @returns {Dose[]} */
export function dosesOn(date) {
  return SLOTS.flatMap((s) =>
    PLAN.filter((p) => p.slot === s.id && p.from <= date && date <= p.to).map((p) => ({
      key: doseKey(date, s.id, p.med),
      date,
      slot: s.id,
      time: s.time,
      med: p.med,
      ...MEDS[p.med],
      ...(p.note ? { note: p.note } : {}),
    })),
  );
}

/** Last day of a medicine. @param {MedId} med */
export const lastDateOf = (med) => PLAN.filter((p) => p.med === med).reduce((d, p) => (p.to > d ? p.to : d), '');

/** The treatment is running on `date`. @param {string} date */
export const isActive = (date) => FIRST_DATE <= date && date <= LAST_DATE;

/** A slot is late this many minutes after its time, like the meals (LATE_AFTER_MINUTES in today-logic.js). */
export const LATE_AFTER = 60;

/** @param {string} hhmm */
const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/**
 * The slots of `date` with their doses and state, with the rules of mealSlotStatus: done when every
 * dose is ticked, late more than `LATE_AFTER` minutes past the time, next = the earliest other one.
 * @param {string} date @param {string} now 'HH:MM' @param {Set<string>} done ticked keys
 * @returns {Array<{ id: SlotId, time: string, when: Text, doses: Dose[], state: 'done' | 'next' | 'late' | 'pending' }>}
 */
export function slotStatus(date, now, done) {
  const doses = dosesOn(date);
  let nextGiven = false;
  return SLOTS.map((s) => ({ ...s, doses: doses.filter((d) => d.slot === s.id) }))
    .filter((s) => s.doses.length)
    .map((s) => {
      /** @type {'done' | 'next' | 'late' | 'pending'} */
      let state = 'pending';
      if (s.doses.every((d) => done.has(d.key))) state = 'done';
      else if (minutes(now) - minutes(s.time) > LATE_AFTER) state = 'late';
      else if (!nextGiven) {
        state = 'next';
        nextGiven = true;
      }
      return { ...s, state };
    });
}
