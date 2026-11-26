// Month-birthdays and birthdays: the celebration (first open on the day, belated window, once per
// device, reduced motion, dismiss, never over a sheet, after midnight, photo fallback), the Hoy
// banner, the automatic anniversaries in Recuerdos (note stored once, rollback) and the third
// notification switch. The page clock is fixed per test (mockSupabase `now`); nothing waits on the
// animation: the overlay is checked by its state, never by its frames.
import { test, expect } from 'playwright/test';
import { readFileSync } from 'node:fs';
import { openApp, toastWith, mockSupabase, defaultFixtures } from './helpers.js';
import { SUPABASE_URL } from './supabase-mock.js';
import { openSettings } from './push-fixtures.js';

const ON_THE_DAY = '2026-11-25T14:00:00.000Z'; // 09:00 in Bogota, Tyler turns 2 months
const DAY_AFTER = '2026-11-26T15:00:00.000Z';
const DAY_3 = '2026-11-28T15:00:00.000Z';
const DAY_4 = '2026-11-29T15:00:00.000Z';
const M2_ID = '00000000-b1d4-4000-8000-100000000002';

const celebration = (page) => page.getByTestId('celebration');

/**
 * Pause the celebration's animations the moment it is inserted, including the empty one whose end
 * closes it (celebration.js): what a test checks never depends on how fast the machine is. Every
 * test except "ends by itself" runs with it.
 */
test.beforeEach(async ({ page }, info) => {
  if (info.title.includes('ends by itself')) return;
  await page.addInitScript(() => {
    new MutationObserver(() => {
      const c = document.querySelector('.celebration');
      if (c) c.getAnimations({ subtree: true }).forEach((a) => a.pause());
    }).observe(document, { childList: true, subtree: true });
  });
});

/** Record whether a celebration was ever in the DOM (catches a flash too). @param {import('playwright/test').Page} page */
async function watchForCelebration(page) {
  await page.addInitScript(() => {
    window.__sawCelebration = false;
    new MutationObserver(() => {
      if (document.querySelector('.celebration')) window.__sawCelebration = true;
    }).observe(document, { childList: true, subtree: true });
  });
}
/** Let effects and one retry of the blocked check run, then say whether a celebration appeared. */
const sawCelebration = (page) => page.evaluate(() => new Promise((r) => setTimeout(() => r(window.__sawCelebration), 1000)));

test('visitor: balloons on the first open on the day, with the Hoy banner; not on the second open', async ({ page }) => {
  await watchForCelebration(page);
  await openApp(page, '/today', { now: ON_THE_DAY, celebrate: true });
  const c = page.getByRole('dialog', { name: '¡Tyler cumple 2 meses!' });
  await expect(c).toBeVisible();
  await expect(celebration(page)).toHaveAttribute('data-motion', 'full');
  await expect(celebration(page)).toContainText('¡Feliz cumplemés!');
  // Decorative balloons are hidden from assistive tech; focus is inside the dialog, Tab reaches close.
  await expect(celebration(page).locator('.celebration-sky')).toHaveAttribute('aria-hidden', 'true');
  expect(await celebration(page).locator('.balloon').count()).toBeGreaterThanOrEqual(8);
  await expect(celebration(page).locator('.celebration-card')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('celebration-close')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('celebration-close')).toBeFocused();
  // Tap anywhere closes it, without changing the route.
  await celebration(page).click({ position: { x: 24, y: 140 } });
  await expect(celebration(page)).toHaveCount(0);
  expect(new URL(page.url()).hash).toBe('#/today');
  await expect(page.getByTestId('birthday-banner')).toContainText('¡Hoy Tyler cumple 2 meses!');
  expect(await page.evaluate(() => localStorage.getItem('tt.birthdays.celebrated'))).toBe('{"date":"2026-11-25"}');
});

test('visitor: a later open the same day shows only the banner, with no flash of balloons', async ({ page }) => {
  // What the first open left on this device (previous test).
  await page.addInitScript(() => localStorage.setItem('tt.birthdays.celebrated', JSON.stringify({ date: '2026-11-25' })));
  await watchForCelebration(page);
  await openApp(page, '/today', { now: '2026-11-25T22:00:00.000Z', celebrate: true });
  await expect(page.getByTestId('birthday-banner')).toBeVisible();
  expect(await sawCelebration(page)).toBe(false);
  await expect(celebration(page)).toHaveCount(0);
});

test('the celebration ends by itself and leaves the app usable', async ({ page }) => {
  await openApp(page, '/today', { now: ON_THE_DAY, celebrate: true });
  await expect(celebration(page)).toBeVisible();
  // CELEBRATION_MS (6.5 s) is a timer, not an animation frame: waiting for the overlay to go is exact.
  await expect(celebration(page)).toHaveCount(0, { timeout: 10_000 });
  await page.locator('.tabbar a[data-tab="learn"]').click();
  await expect(page).toHaveURL(/#\/learn$/);
});

test('belated: missed yesterday plays today in the past tense', async ({ page }) => {
  await openApp(page, '/today', { now: DAY_AFTER, celebrate: true });
  await expect(page.getByRole('dialog', { name: '¡Tyler cumplió 2 meses el 25 de noviembre!' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(celebration(page)).toHaveCount(0);
  await expect(page.getByTestId('birthday-banner')).toContainText('Tyler cumplió 2 meses el 25 de noviembre');
});

test('belated: still on day 3', async ({ page }) => {
  await openApp(page, '/today', { now: DAY_3, celebrate: true });
  await expect(page.getByRole('dialog', { name: '¡Tyler cumplió 2 meses el 25 de noviembre!' })).toBeVisible();
});

test('belated: not on day 4 (the replay still works)', async ({ page }) => {
  await watchForCelebration(page);
  await openApp(page, '/today', { now: DAY_4, celebrate: true });
  await expect(page.locator('.today-hello')).toContainText('Tyler');
  expect(await sawCelebration(page)).toBe(false);
  await expect(page.getByTestId('birthday-banner')).toHaveCount(0);
  await page.goto('./#/profile/memories');
  await page.locator('[data-testid="anniversary-entry"][data-key="m2"]').getByTestId('replay-celebration').click();
  await expect(page.getByRole('dialog', { name: '¡Tyler cumplió 2 meses el 25 de noviembre!' })).toBeVisible();
});

test('English, a birthday: past tense and years', async ({ page }) => {
  await openApp(page, '/today', { now: '2027-09-26T15:00:00.000Z', celebrate: true, locale: 'en' });
  await expect(page.getByRole('dialog', { name: 'Tyler turned 1 year on September 25!' })).toBeVisible();
  await expect(celebration(page)).toContainText('Happy birthday!');
  await page.getByTestId('celebration-close').click();
  await expect(page.getByTestId('birthday-banner')).toContainText('Tyler turned 1 year on September 25');
});

test('reduced motion: a still card, nothing animates', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, '/today', { now: ON_THE_DAY, celebrate: true });
  await expect(celebration(page)).toHaveAttribute('data-motion', 'reduced');
  await expect(celebration(page)).toContainText('¡Tyler cumple 2 meses!');
  const anims = await page.evaluate(() => [...document.querySelectorAll('.celebration, .celebration-card, .balloon, .balloon-sway')].map((e) => getComputedStyle(e).animationName));
  expect(anims.every((n) => n === 'none')).toBe(true);
  expect(await celebration(page).locator('.balloon').count()).toBe(5);
  await page.keyboard.press('Escape');
  await expect(celebration(page)).toHaveCount(0);
});

test('Escape closes a replay and focus goes back to the button that opened it', async ({ page }) => {
  await openApp(page, '/today', { now: ON_THE_DAY, mode: 'asEditor' });
  // Seeded as already celebrated on this device: no automatic play.
  const replay = page.getByTestId('banner-replay');
  await expect(replay).toHaveText('Ver celebración');
  await replay.click();
  await expect(celebration(page)).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('celebration-close')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(celebration(page)).toHaveCount(0);
  await expect(replay).toBeFocused();
  // Back closes nothing it does not own: the route is unchanged.
  expect(new URL(page.url()).hash).toBe('#/today');
});

test('never over an open sheet; it plays when the sheet closes (app resumed after midnight)', async ({ page }) => {
  await watchForCelebration(page);
  // Nov 24, 23:50 in Bogota: nothing yet.
  const sb = await openApp(page, '/today', { now: '2026-11-25T04:50:00.000Z', mode: 'asEditor', celebrate: true });
  await expect(page.getByTestId('birthday-banner')).toHaveCount(0);
  await page.getByTestId('fab-add').click();
  const sheet = page.locator('.sheet[role="dialog"]');
  await expect(sheet).toBeVisible();
  // Past midnight, the app comes back to the foreground with the sheet still open.
  await page.clock.setFixedTime(new Date('2026-11-25T05:10:00.000Z'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  expect(await sawCelebration(page)).toBe(false);
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: '¡Tyler cumple 2 meses!' })).toBeVisible();
  expect(sb.pageErrors).toEqual([]);
});

const photoFixtures = (path) => ({ pet_profile: [{ id: 1, name: 'Tyler', full_name: 'Tyler', breed: 'Golden Retriever', sex: 'male', birth_date: '2026-09-25', home_date: '2026-11-10', food: null, about: null, photo_path: path, created_at: '2026-11-10T15:00:00.000Z', updated_at: '2026-11-10T15:00:00.000Z', created_by: null, created_by_name: null }] });

test('balloons carry the profile photo', async ({ page }) => {
  const jpg = readFileSync(new URL('../../assets/source/tyler-icon-source.jpg', import.meta.url));
  // Routes added after mockSupabase win over its catch-all.
  await mockSupabase(page, { now: ON_THE_DAY, celebrate: true, fixtures: photoFixtures('profile/tyler.jpg') });
  await page.route(`${SUPABASE_URL}/storage/v1/object/public/photos/profile/tyler.jpg`, (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpg }));
  await page.goto('./#/today');
  await expect(page.locator('.tabbar')).toBeVisible();
  await expect(celebration(page)).toHaveAttribute('data-photo', 'yes');
  await expect(celebration(page).locator('.balloon-photo')).toHaveCount(3);
  await expect.poll(() => celebration(page).locator('.celebration-avatar img').evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
});

test('a profile photo that fails to load falls back to plain balloons and the app icon', async ({ page: broken }) => {
  await mockSupabase(broken, { now: ON_THE_DAY, celebrate: true, fixtures: photoFixtures('profile/missing.jpg') });
  await broken.route(`${SUPABASE_URL}/storage/v1/object/public/photos/profile/missing.jpg`, (r) => r.fulfill({ status: 404, body: '' }));
  await broken.goto('./#/today');
  await expect(broken.locator('.tabbar')).toBeVisible();
  await expect(broken.getByTestId('celebration')).toHaveAttribute('data-photo', 'no');
  await expect(broken.getByTestId('celebration').locator('.balloon-photo')).toHaveCount(0);
  await expect(broken.getByTestId('celebration').locator('.celebration-avatar img')).toHaveAttribute('src', 'assets/icons/icon-192.png');
});

// ---------------------------------------------------------------------------
// Recuerdos
// ---------------------------------------------------------------------------

test('visitor: Recuerdos lists the anniversaries so far, read-only, with replay', async ({ page }) => {
  const sb = await openApp(page, '/profile/memories', { now: DAY_AFTER });
  const entries = page.getByTestId('anniversary-entry');
  await expect(entries).toHaveCount(2);
  await expect(entries.nth(0).getByRole('heading')).toHaveText('2 meses');
  await expect(entries.nth(0)).toContainText('Cumplemés');
  await expect(entries.nth(1).getByRole('heading')).toHaveText('1 mes');
  await expect(page.getByTestId('add-to-anniversary')).toHaveCount(0);
  await entries.nth(1).getByTestId('replay-celebration').click();
  await expect(page.getByRole('dialog', { name: '¡Tyler cumplió 1 mes el 25 de octubre!' })).toBeVisible();
  await page.getByTestId('celebration-close').click();
  await expect(celebration(page)).toHaveCount(0);
  // Computed, not stored: nothing was written.
  expect(sb.calls.filter((c) => c.method !== 'GET' && c.path.includes('/rest/'))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('editor adds a note to a month-birthday: one row with the reserved id, shown once', async ({ page }) => {
  const sb = await openApp(page, '/profile/memories', { now: DAY_AFTER, mode: 'asEditor' });
  const m2 = page.locator('[data-testid="anniversary-entry"][data-key="m2"]');
  await m2.getByTestId('add-to-anniversary').click();
  const sheet = page.getByTestId('milestone-sheet');
  await expect(sheet.getByRole('heading', { name: '2 meses' })).toBeVisible();
  await expect(sheet.getByLabel('Título')).toHaveCount(0);
  // Nothing to save yet.
  await sheet.getByTestId('save-milestone').click();
  await expect(sheet.getByTestId('anniversary-error')).toHaveText('Escribe una nota o elige al menos una foto.');
  expect(sb.db.milestones).toHaveLength(1);
  await sheet.getByLabel('Nota').fill('Torta de pollo y una pelota nueva');
  await sheet.getByTestId('save-milestone').click();
  await expect(toastWith(page, 'Momento guardado')).toBeVisible();
  await expect.poll(() => sb.db.milestones.find((m) => m.id === M2_ID)).toMatchObject({ title: '2 meses', happened_on: '2026-11-25', story: 'Torta de pollo y una pelota nueva' });
  expect(sb.db.milestones).toHaveLength(2);
  // Shown once, as the anniversary, with its note; not again as an ordinary milestone.
  await expect(page.getByTestId('anniversary-entry')).toHaveCount(2);
  await expect(m2).toContainText('Torta de pollo y una pelota nueva');
  await expect(page.getByTestId('milestone-entry').filter({ hasText: '2 meses' })).toHaveCount(0);
  await expect(m2.getByTestId('add-to-anniversary')).toHaveCount(0);
  // Editing it updates the same row.
  await m2.getByTestId('edit-anniversary').click();
  await page.getByTestId('milestone-sheet').getByLabel('Nota').fill('Torta de pollo');
  await page.getByTestId('save-milestone').click();
  await expect.poll(() => sb.db.milestones.find((m) => m.id === M2_ID)?.story).toBe('Torta de pollo');
  expect(sb.db.milestones).toHaveLength(2);
  await expect(page.getByTestId('anniversary-entry')).toHaveCount(2);
});

test('a stored anniversary row from the server is shown once, as the anniversary', async ({ page }) => {
  const row = { id: M2_ID, happened_on: '2026-11-25', title: '2 meses', story: 'Torta de pollo', created_at: '2026-11-25T20:00:00.000Z', updated_at: '2026-11-25T20:00:00.000Z', created_by: null, created_by_name: 'Alex' };
  const sb = await openApp(page, '/profile/memories', { now: DAY_AFTER, fixtures: { milestones: [...defaultFixtures().milestones, row] } });
  await expect(page.getByTestId('anniversary-entry')).toHaveCount(2);
  await expect(page.locator('[data-testid="anniversary-entry"][data-key="m2"]')).toContainText('Torta de pollo');
  await expect(page.getByTestId('milestone-entry')).toHaveCount(1); // only "Llegó a casa"
  expect(sb.db.milestones).toHaveLength(2);
});

test('a refused note rolls back: no row, the toast, the sheet keeps the text', async ({ page }) => {
  const sb = await openApp(page, '/profile/memories', { now: DAY_AFTER, mode: 'asEditor' });
  sb.setReject((table, method) => table === 'milestones' && method === 'POST');
  await page.locator('[data-testid="anniversary-entry"][data-key="m1"]').getByTestId('add-to-anniversary').click();
  const sheet = page.getByTestId('milestone-sheet');
  await sheet.getByLabel('Nota').fill('Primer mes');
  await sheet.getByTestId('save-milestone').click();
  await expect(toastWith(page, 'No se pudo guardar')).toBeVisible();
  await expect(sheet.getByLabel('Nota')).toHaveValue('Primer mes');
  expect(sb.db.milestones).toHaveLength(1);
  await expect(page.locator('[data-testid="anniversary-entry"][data-key="m1"]')).not.toContainText('Primer mes');
});

// ---------------------------------------------------------------------------
// Ajustes → Notificaciones: the third switch
// ---------------------------------------------------------------------------

test('the month-birthdays switch saves on this phone and rolls back when the server refuses', async ({ page }) => {
  const endpoint = 'https://web.push.apple.com/known';
  const { push } = await openSettings(page, { browser: { permission: 'granted', existing: endpoint, record: endpoint }, fn: { known: [endpoint] } });
  const sw = page.getByRole('switch', { name: /Cumplemeses y cumpleaños/ });
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await expect.poll(() => push.subs.get(endpoint)?.birthdays).toBe(false);
  expect(push.calls.at(-1)).toEqual({ action: 'update_prefs', endpoint, birthdays: false });
  push.failWrites = true;
  await sw.click();
  await expect(toastWith(page, 'Algo falló en el servidor')).toBeVisible();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
});

test('a server without the column yet (before migration 0008) shows the switch on', async ({ page }) => {
  const endpoint = 'https://web.push.apple.com/known';
  const { push } = await openSettings(page, { browser: { permission: 'granted', existing: endpoint, record: endpoint }, fn: { known: [endpoint] } });
  await expect(page.getByRole('switch', { name: /Comidas/ })).toBeVisible();
  // Replies without `birthdays` (older function): treated as on.
  delete push.subs.get(endpoint).birthdays;
  await page.reload();
  await expect(page.getByRole('switch', { name: /Cumplemeses y cumpleaños/ })).toHaveAttribute('aria-checked', 'true');
});
