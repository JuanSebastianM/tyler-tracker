// The month-birthday / birthday celebration: balloons floating up for about 6 seconds, some carrying
// the profile photo, with the message. Mounted once by the shell (src/app.js).
//
//  - Automatic: the first time the app is open on the day of an anniversary, or up to BELATED_DAYS
//    later if this device has not celebrated it yet (past-tense wording). Once per device per
//    anniversary: the date of the last one celebrated is kept in localStorage
//    ('tt.birthdays.celebrated'), which survives app updates and works offline. Checked at launch,
//    when the profile/timezone arrive, when the app comes back to the foreground and every minute
//    (an app left open over midnight).
//  - Never over an open sheet or dialog, the sign-in sheet or the update prompt: it waits until
//    they close.
//  - Replay: playCelebration() from the Hoy banner or Recuerdos, any day.
//  - Pure CSS (transform/opacity) + a few DOM nodes; nothing keeps running after it ends.
//    prefers-reduced-motion: a still card with a few balloons.
import { html, useEffect, useLayoutEffect, useRef, useState, useId } from '../../../vendor/preact.js';
import { t } from '../../lib/i18n.js';
import { createStore, useStore } from '../../lib/store.js';
import { readJSON, writeJSON } from '../../lib/storage.js';
import { signInSheetStore } from '../../lib/auth.js';
import { updateStore } from '../../lib/pwa.js';
import { todayIn } from '../../lib/dates.js';
import { autoCelebration } from '../../lib/anniversary.js';
import { petProfile, useTimezone, getTimezone } from '../../data/stores.js';
import { photoUrl } from '../../data/photos.js';
import { IconButton } from '../../lib/ui/index.js';
import { BALLOONS, CELEBRATION_MS, STILL_CELEBRATION_MS, celebratedDate, nextCelebratedRecord } from './logic.js';
import { celebrationMessage, celebrationWish } from './format.js';

/** @typedef {import('../../lib/anniversary.js').Anniversary} Anniversary */
/** @typedef {{ anniversary: Anniversary, seq: number }} Playing */

const RECORD_KEY = 'birthdays.celebrated';
/** While something is in the way, look again this often (ms). */
const RETRY_MS = 700;
/** Re-check for a new day while the app stays open (ms). */
const DAY_CHECK_MS = 60_000;
/** Fade-out after a dismiss (ms); matches .celebration transition in birthdays.css. */
const LEAVE_MS = 250;

/** @type {import('../../lib/store.js').Store<Playing | null>} */
export const celebrationStore = createStore(/** @type {Playing | null} */ (null));
let seq = 0;

/** Remember on this device that `date`'s anniversary was celebrated (never moves back). @param {string} date */
function markCelebrated(date) {
  writeJSON(RECORD_KEY, nextCelebratedRecord(readJSON(RECORD_KEY, null), date));
}

/** Play the celebration for an anniversary now (replay from the banner or Recuerdos). @param {Anniversary} anniversary */
export function playCelebration(anniversary) {
  markCelebrated(anniversary.date);
  celebrationStore.set({ anniversary, seq: ++seq });
}

/** Something the celebration must not cover is open. */
export function celebrationBlocked() {
  if (signInSheetStore.get() || updateStore.get().ready) return true;
  return typeof document !== 'undefined' && !!document.querySelector('[role="dialog"]:not(.celebration)');
}

/** Watches for an anniversary to celebrate and shows the overlay. Mounted once in the shell. */
export function Celebrations() {
  const profile = petProfile.useRow();
  const tz = useTimezone();
  const playing = useStore(celebrationStore);
  const birth = profile?.birth_date || null;

  useEffect(() => {
    // Only with the real birth date (cached or loaded), never a guess.
    if (!birth) return;
    let retry = 0;
    const check = () => {
      clearTimeout(retry);
      if (celebrationStore.get() || document.visibilityState === 'hidden') return;
      const found = autoCelebration(birth, todayIn(getTimezone()), celebratedDate(readJSON(RECORD_KEY, null)));
      if (!found) return;
      if (celebrationBlocked()) {
        retry = window.setTimeout(check, RETRY_MS);
        return;
      }
      playCelebration(found.anniversary);
    };
    check();
    const onVisible = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', check);
    const day = window.setInterval(check, DAY_CHECK_MS);
    return () => {
      clearTimeout(retry);
      clearInterval(day);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', check);
    };
  }, [birth, tz]);

  if (!playing) return null;
  return html`<${CelebrationOverlay}
    key=${playing.seq}
    anniversary=${playing.anniversary}
    name=${profile?.name || 'Tyler'}
    photo=${profile?.photo_path ? photoUrl(profile.photo_path) : ''}
    today=${todayIn(tz)}
    onDone=${() => celebrationStore.set((p) => (p && p.seq === playing.seq ? null : p))}
  />`;
}

const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * @param {{ anniversary: Anniversary, name: string, photo: string, today: string, onDone: () => void }} props
 */
function CelebrationOverlay({ anniversary, name, photo, today, onDone }) {
  const [still] = useState(reducedMotion);
  const [photoOk, setPhotoOk] = useState(!!photo);
  const [leaving, setLeaving] = useState(false);
  const closeBtn = useRef(/** @type {HTMLElement | null} */ (null));
  const card = useRef(/** @type {HTMLElement | null} */ (null));
  const root = useRef(/** @type {HTMLElement | null} */ (null));
  const done = useRef(false);
  const msgId = 'celebration' + useId();
  const message = celebrationMessage(anniversary, name, today);

  const close = () => {
    if (done.current) return;
    done.current = true;
    if (still) return onDone();
    setLeaving(true);
    window.setTimeout(onDone, LEAVE_MS);
  };

  // Focus moves into the card (script-only target, no ring: the dialog and its message are
  // announced once; Tab reaches the close button) and returns where it was.
  useLayoutEffect(() => {
    const previous = /** @type {HTMLElement | null} */ (document.activeElement);
    card.current?.focus({ preventScroll: true });
    /** @param {KeyboardEvent} e */
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
      } else if (e.key === 'Tab') {
        // One control: keep focus on it.
        e.preventDefault();
        closeBtn.current?.querySelector('button')?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', onKey, true);
    // It ends by itself when an empty animation of its lifetime finishes: the end follows the same
    // clock as the balloons, and pausing the page's animations (tests, screenshots) pauses it too.
    const ms = still ? STILL_CELEBRATION_MS : CELEBRATION_MS;
    /** @type {Animation | null} */
    let life = null;
    let end = 0;
    if (typeof root.current?.animate === 'function') {
      life = root.current.animate([], { duration: ms });
      life.finished.then(close, () => {});
    } else {
      end = window.setTimeout(close, ms);
    }
    return () => {
      clearTimeout(end);
      life?.cancel();
      document.removeEventListener('keydown', onKey, true);
      if (previous && previous !== document.body && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  const balloons = still ? BALLOONS.slice(0, 5) : BALLOONS;
  return html`<div
    class=${`celebration${still ? ' celebration-still' : ''}${leaving ? ' is-leaving' : ''}`}
    role="dialog"
    aria-modal="true"
    aria-labelledby=${msgId}
    data-testid="celebration"
    data-motion=${still ? 'reduced' : 'full'}
    data-photo=${photoOk ? 'yes' : 'no'}
    ref=${root}
    onClick=${close}
  >
    <div class="celebration-sky" aria-hidden="true">
      ${balloons.map(
        (b, i) => html`<span
          key=${i}
          class=${`balloon balloon-tone-${b.tone}`}
          style=${{ '--x': `${b.x}%`, '--size': `${b.size}px`, '--dur': `${b.dur}s`, '--delay': `${b.delay}s`, '--sway': `${b.sway}px`, '--i': i }}
        >
          <span class="balloon-sway">
            <span class="balloon-body">
              ${b.photo && photoOk ? html`<img class="balloon-photo" src=${photo} alt="" decoding="async" onError=${() => setPhotoOk(false)} />` : null}
            </span>
            <span class="balloon-knot"></span>
            <svg class="balloon-string" viewBox="0 0 12 70" preserveAspectRatio="none" focusable="false">
              <path d="M6 0c-5 12 5 22 0 35s5 23 0 35" />
            </svg>
          </span>
        </span>`,
      )}
    </div>
    <div class="celebration-card" tabindex="-1" ref=${card}>
      <span class="celebration-avatar" aria-hidden="true">
        ${photoOk
          ? html`<img src=${photo} alt="" decoding="async" onError=${() => setPhotoOk(false)} />`
          : html`<img src="assets/icons/icon-192.png" alt="" />`}
      </span>
      <p class="celebration-message" id=${msgId}>${message}</p>
      <p class="celebration-wish">${celebrationWish(anniversary)}</p>
      <p class="celebration-hint">${t('birthdays.celebrate.tapToClose')}</p>
      <span class="celebration-close" ref=${closeBtn}>
        <${IconButton} icon="close" label=${t('birthdays.celebrate.close')} onClick=${(/** @type {Event} */ e) => (e.stopPropagation(), close())} data-testid="celebration-close" />
      </span>
    </div>
  </div>`;
}
