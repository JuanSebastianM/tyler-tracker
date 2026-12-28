// Tyler's medication schedule: a mirror of src/lib/treatment.js (each function is bundled on its own,
// so it cannot import the app's module). THIS IS MEDICAL DATA: change it only together with that file;
// tests/unit/treatment.test.mjs compares the doses of both for every day of the treatment.

export type Text = { es: string; en: string };

export interface Dose {
  /** checklist_done.item_key when given: rx:<date>:<slot>:<med> */
  key: string;
  date: string;
  slot: string;
  /** 'HH:MM', wall-clock in settings.timezone */
  time: string;
  med: string;
  name: string;
  dose: Text;
  note?: Text;
  /** The easy misreading of the dose ("no 2 ml") */
  notDose?: Text;
}

const MEDS: Record<string, { name: string; dose: Text; notDose?: Text }> = {
  metronid: { name: 'Metronid', dose: { es: '0,2 ml', en: '0.2 ml' }, notDose: { es: 'no 2 ml', en: 'not 2 ml' } },
  dipirona: { name: 'Dipirona', dose: { es: '¼ de tableta', en: '¼ tablet' } },
  probiodog: { name: 'Probiodog', dose: { es: '1 sobre', en: '1 sachet' } },
  gibalance: { name: 'GI Balance', dose: { es: '1 nugget', en: '1 nugget' } },
  aciflux: { name: 'Aciflux', dose: { es: '1,5 ml', en: '1.5 ml' } },
  antax: { name: 'Antax', dose: { es: '5 ml', en: '5 ml' } },
};

/** In time order. */
const SLOTS = [
  { id: 'am-fast', time: '06:30' },
  { id: 'am-food', time: '07:15' },
  { id: 'am-mid', time: '09:15' },
  { id: 'lunch', time: '12:30' },
  { id: 'first', time: '13:45' },
  { id: 'pm-fast', time: '18:30' },
  { id: 'dinner', time: '19:00' },
  { id: 'pm-food', time: '19:15' },
  { id: 'night', time: '21:15' },
];

const PLAN: Array<{ slot: string; med: string; from: string; to: string; note?: Text }> = [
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

export const doseKey = (date: string, slot: string, med: string) => `rx:${date}:${slot}:${med}`;

/** Every dose on `date`, in time order. */
export function dosesOn(date: string): Dose[] {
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
