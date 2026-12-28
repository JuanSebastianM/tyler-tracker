// "Medicinas de hoy" on the Today screen: the day's doses by slot, ticked off by whoever gave them.
// A tick is a checklist_done row (key rx:<date>:<slot>:<med>), so it works offline and reaches the
// other phone. Two people share this list: it says who ticked and when, and unticking always asks.
import { html, useEffect, useState } from '../../../vendor/preact.js';
import { t, pick, formatClock, formatTime } from '../../lib/i18n.js';
import { useIsEditor } from '../../lib/auth.js';
import { useOnline } from '../../lib/connectivity.js';
import { toast } from '../../lib/toast.js';
import { href } from '../../lib/router.js';
import { localTimeOf } from '../../lib/dates.js';
import { dosesOn, slotStatus, PENDING_MEDS } from '../../lib/treatment.js';
import { Badge, Card, ConfirmDialog, Icon, PendingMark } from '../../lib/ui/index.js';
import { checklistDone } from '../../data/stores.js';

/** @typedef {import('../../lib/treatment.js').Dose} Dose */

const STATE_BADGE = /** @type {const} */ ({
  done: { tone: 'green', icon: 'check' },
  next: { tone: 'warn', icon: 'clock' },
  late: { tone: 'red', icon: 'alert' },
});
/** How often the card asks for the other phone's ticks while it is on screen. */
const REFRESH_MS = 60_000;

/** @param {{ today: string, now: string, tz: string }} props */
export function TreatmentCard(props) {
  return dosesOn(props.today).length ? html`<${DosesCard} ...${props} />` : null;
}

/** @param {{ today: string, now: string, tz: string }} props */
function DosesCard({ today, now, tz }) {
  const { rows, status, fromCache, error } = checklistDone.useState();
  const isEditor = useIsEditor();
  const online = useOnline();
  const [untick, setUntick] = useState(/** @type {Dose | null} */ (null));
  const byKey = new Map(rows.map((/** @type {any} */ r) => [r.item_key, r]));
  const slots = slotStatus(today, localTimeOf(now, tz), new Set(byKey.keys()));
  const doses = slots.flatMap((s) => s.doses);
  const done = doses.filter((d) => byKey.has(d.key)).length;
  // Until the ticks are known (first load, nothing cached) nobody can act on an empty list.
  const unknown = (status === 'idle' || status === 'loading') && !fromCache;

  useEffect(() => {
    const id = setInterval(() => document.visibilityState === 'visible' && checklistDone.load(), REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  /** @param {Dose} d */
  const tick = async (d) => {
    // done_at is sent so a tick made offline keeps the time it was made, not the time it synced.
    const res = await checklistDone.upsert({ item_key: d.key, done_at: new Date().toISOString() });
    if (res.error) return;
    toast(t('health.treatment.ticked', { med: d.name }), {
      tone: 'success',
      duration: 6000,
      action: {
        label: t('log.undo'),
        onClick: async () => {
          const undone = await checklistDone.remove(d.key);
          if (!undone.error) toast(t('today.undone'));
        },
      },
    });
  };

  /** @param {any} row */
  const tickedText = (row) => {
    const time = formatTime(row.done_at || row.created_at, tz);
    return row.created_by_name ? t('health.treatment.tickedBy', { time, name: row.created_by_name }) : t('health.treatment.tickedAt', { time });
  };

  /** @param {Dose} d */
  const doseRow = (d) => {
    const row = byKey.get(d.key);
    const body = html`<span class="rx-box"><${Icon} name="check" size=${18} strokeWidth=${3} /></span>
      <span class="rx-text">
        <span class="rx-name">${d.name}${row?._pending ? html` <${PendingMark} row=${row} />` : null}</span>
        <span class="rx-dose">${pick(d.dose)}${d.note ? ` ${pick(d.note)}` : ''}</span>
        ${row ? html`<span class="rx-by">${tickedText(row)}</span>` : null}
      </span>`;
    const props = { class: 'rx-item', role: 'checkbox', 'aria-checked': row ? 'true' : 'false', 'data-testid': `rx-${d.slot}-${d.med}` };
    return html`<li key=${d.key}>
      ${isEditor
        ? html`<button type="button" ...${props} disabled=${unknown} onClick=${() => (row ? setUntick(d) : tick(d))}>${body}</button>`
        : html`<div ...${props} aria-disabled="true">${body}</div>`}
    </li>`;
  };

  return html`<${Card} title=${t('health.treatment.todayTitle')} class="rx"
    action=${unknown ? null : html`<span class="today-count" aria-label=${t('health.treatment.progress', { done, total: doses.length })}>${done}/${doses.length}</span>`}
    data-testid="treatment-card">
    ${!online || status === 'error' || error ? html`<p class="rx-stale"><${Icon} name="alert" size=${18} /><span>${t('health.treatment.stale')}</span></p>` : null}
    ${slots.map((s) => {
      const badge = unknown || s.state === 'pending' ? null : STATE_BADGE[s.state];
      return html`<section key=${s.id} class="rx-slot" data-testid=${`rx-slot-${s.id}`}>
        <h3 class="rx-head"><span class="rx-time">${formatClock(s.time)}</span> <span class="rx-when">${pick(s.when)}</span>${badge
          ? html` <${Badge} tone=${badge.tone} icon=${badge.icon}>${t(`health.treatment.state.${s.state}`)}</${Badge}>`
          : null}</h3>
        <ul class="rx-list">${s.doses.map(doseRow)}</ul>
      </section>`;
    })}
    ${PENDING_MEDS.length ? html`<p class="rx-pending">${t('health.treatment.pendingLine', { meds: PENDING_MEDS.map((m) => m.name).join(', ') })}</p>` : null}
    <a class="card-link rx-link" href=${href('/health/treatment')}>${t('health.treatment.seePlan')}</a>
    <${ConfirmDialog} open=${!!untick} danger
      title=${t('health.treatment.untickTitle', { med: untick?.name || '' })}
      message=${untick ? [byKey.has(untick.key) ? `${tickedText(byKey.get(untick.key))}.` : '', t('health.treatment.untickBody')].join(' ').trim() : ''}
      confirmLabel=${t('health.treatment.untick')}
      onCancel=${() => setUntick(null)}
      onConfirm=${() => {
        const d = /** @type {Dose} */ (untick);
        setUntick(null);
        checklistDone.remove(d.key);
      }} />
  </${Card}>`;
}
