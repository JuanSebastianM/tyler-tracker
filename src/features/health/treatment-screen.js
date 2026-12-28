// The whole treatment plan (#/health/treatment): daily schedule, each medicine, what has not started
// and the cautions. Everything comes from src/lib/treatment.js; doses are ticked off on Hoy.
import { html } from '../../../vendor/preact.js';
import { t, pick, formatClock, formatDate } from '../../lib/i18n.js';
import { useTimezone } from '../../data/stores.js';
import { getToday } from '../../data/derived.js';
import { CAUTIONS, FIRST_DATE, MEDS, PENDING_MEDS, PLAN, SLOTS, dosesOn, lastDateOf } from '../../lib/treatment.js';
import { Badge, Card, HealthDisclaimer, Icon } from '../../lib/ui/index.js';

/** @typedef {import('../../lib/treatment.js').MedId} MedId */

/** Slots with the plan entries `keep` accepts, in time order. @param {(p: typeof PLAN[number]) => boolean} keep */
const schedule = (keep) => SLOTS.map((s) => ({ ...s, entries: PLAN.filter((p) => p.slot === s.id && keep(p)) })).filter((s) => s.entries.length);

/** @param {{ slots: ReturnType<typeof schedule>, until?: boolean }} props */
const Schedule = ({ slots, until = false }) => slots.map(
  (s) => html`<section key=${s.id} class="rx-slot">
    <h3 class="rx-head"><span class="rx-time">${formatClock(s.time)}</span> <span class="rx-when">${pick(s.when)}</span></h3>
    <ul class="rx-list">
      ${s.entries.map((p) => html`<li key=${p.med} class="rx-line">
        <span class="rx-name">${MEDS[p.med].name}</span>
        <span class="rx-dose">${pick(MEDS[p.med].dose)}${p.note ? ` ${pick(p.note)}` : ''}</span>
        ${until ? html`<span class="rx-by">${t('health.treatment.until', { date: formatDate(p.to, 'medium') })}</span>` : null}
      </li>`)}
    </ul>
  </section>`,
);

export function TreatmentScreen() {
  const today = getToday(useTimezone()).date;
  const daily = schedule((p) => p.from > FIRST_DATE);
  return html`<div class="health stack" data-testid="treatment-plan">
    ${today <= FIRST_DATE
      ? html`<${Card} title=${t('health.treatment.onlyOn', { date: formatDate(FIRST_DATE, 'medium') })} class="rx" data-testid="plan-first-day">
          <${Schedule} slots=${schedule((p) => p.to === FIRST_DATE)} />
        </${Card}>`
      : null}
    <${Card} title=${t('health.treatment.dailyTitle')} class="rx" data-testid="plan-daily">
      <p class="rx-by rx-from">${t('health.treatment.dailyFrom', { date: formatDate(daily[0].entries[0].from, 'medium') })}</p>
      <${Schedule} slots=${daily} until />
    </${Card}>
    <${Card} title=${t('health.treatment.medsTitle')} class="rx" data-testid="plan-meds">
      <ul class="rx-list">
        ${/** @type {MedId[]} */ (Object.keys(MEDS)).map((id) => {
          const times = daily.filter((s) => s.entries.some((p) => p.med === id));
          const last = dosesOn(lastDateOf(id)).filter((d) => d.med === id).pop();
          return html`<li key=${id} class="rx-line">
            <span class="rx-name">${MEDS[id].name}</span>
            <span class="rx-dose">${pick(MEDS[id].dose)}, ${t('health.treatment.timesADay', { count: times.length })}: ${times.map((s) => pick(s.when)).join(t('health.treatment.and'))}</span>
            <span class="rx-by">${t('health.treatment.lastDose', { date: formatDate(lastDateOf(id), 'medium'), when: pick(SLOTS.find((s) => s.id === last?.slot)?.when) })}</span>
          </li>`;
        })}
      </ul>
    </${Card}>
    ${PENDING_MEDS.length
      ? html`<${Card} title=${t('health.treatment.pendingTitle')} class="rx" data-testid="plan-pending">
      <ul class="rx-list">
        ${PENDING_MEDS.map((m) => html`<li key=${m.name} class="rx-line">
          <span class="rx-name">${m.name}</span>
          <span class="rx-dose">${pick(m.dose)}</span>
          <span class="rx-status"><${Badge} tone="warn" icon="clock">${pick(m.status)}</${Badge}></span>
        </li>`)}
      </ul>
    </${Card}>`
      : null}
    <${Card} title=${t('health.treatment.cautionsTitle')} class="rx" data-testid="plan-cautions">
      <ul class="rx-cautions">
        ${CAUTIONS.map((c) => html`<li key=${c.es}><${Icon} name="alert" size=${20} /><span>${pick(c)}</span></li>`)}
      </ul>
    </${Card}>
    <${HealthDisclaimer} />
  </div>`;
}
