// Review screenshots of the month-birthday celebration, the Hoy banner, Recuerdos and the third
// notification switch (not part of `npm run check`).
//   SCREENSHOT_DIR=/home/claude/review/birthdays E2E_PORT=4201 npm run test:e2e -- tests/e2e/birthdays-screenshots.spec.js
// The balloons are frozen at a fixed point of their animation (Web Animations API), so every shot
// shows the same frame.
import { test, expect } from 'playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { mockSupabase, EDITOR_USER } from './helpers.js';
import { SUPABASE_URL } from './supabase-mock.js';
import { openSettings } from './push-fixtures.js';

const dir = process.env.SCREENSHOT_DIR;
test.skip(!dir, 'set SCREENSHOT_DIR to take review screenshots');

const ON_THE_DAY = '2026-11-25T14:00:00.000Z';
const DAY_AFTER = '2026-11-26T15:00:00.000Z';
const PHOTO = 'profile/tyler.jpg';
const jpg = readFileSync(new URL('../../assets/source/tyler-icon-source.jpg', import.meta.url));
const profile = (photo) => [{ id: 1, name: 'Tyler', full_name: 'Tyler Mendoza', breed: 'Golden Retriever', sex: 'male', birth_date: '2026-09-25', home_date: '2026-11-10', food: null, about: null, photo_path: photo ? PHOTO : null, created_at: '2026-11-10T15:00:00.000Z', updated_at: '2026-11-10T15:00:00.000Z', created_by: null, created_by_name: null }];

/** @param {import('playwright/test').Page} page */
async function open(page, path, { now = ON_THE_DAY, photo = true, theme, locale, mode = 'signedOut', celebrate = true, fixtures = {} } = {}) {
  if (theme) {
    await page.addInitScript((c) => {
      localStorage.setItem('tt.theme.active', JSON.stringify(c));
      localStorage.setItem('tt.theme.device', JSON.stringify(c));
    }, theme);
  }
  if (locale) await page.addInitScript((l) => localStorage.setItem('tt.locale', JSON.stringify(l)), locale);
  const userSettings = theme && mode === 'asEditor' ? { user_settings: [{ user_id: EDITOR_USER.id, theme: theme.theme, color_mode: theme.mode, created_at: '2026-11-13T15:00:00.000Z', updated_at: '2026-11-13T15:00:00.000Z', created_by: EDITOR_USER.id, created_by_name: 'Alex' }] } : {};
  const sb = await mockSupabase(page, { now, mode, celebrate, fixtures: { pet_profile: profile(photo), ...userSettings, ...fixtures } });
  await page.route(`${SUPABASE_URL}/storage/v1/object/public/photos/${PHOTO}`, (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: jpg }));
  await page.goto(`./#${path}`);
  await expect(page.locator('.tabbar')).toBeVisible();
  return sb;
}

/** Freeze every animation at `ms` and take the shot. */
async function shot(page, name, ms = 2300) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('.celebration img')];
    await Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => i.addEventListener('load', r, { once: true }) || i.addEventListener('error', r, { once: true })))));
  });
  await page.evaluate((t) => document.getAnimations().forEach((a) => (a.pause(), (a.currentTime = t))), ms);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: resolve(dir || '.', `${name}.png`) });
}

const celebrations = [
  ['celebration-light-photo', {}],
  ['celebration-light-nophoto', { photo: false }],
  ['celebration-dark-photo', { theme: { theme: 'default', mode: 'dark' } }],
  ['celebration-dark-nophoto', { theme: { theme: 'default', mode: 'dark' }, photo: false }],
  ['celebration-rose-light', { theme: { theme: 'rose', mode: 'light' } }],
  ['celebration-lavender-dark', { theme: { theme: 'lavender', mode: 'dark' } }],
  ['celebration-mint-light-nophoto', { theme: { theme: 'mint', mode: 'light' }, photo: false }],
  ['celebration-sky-dark', { theme: { theme: 'sky', mode: 'dark' } }],
  ['celebration-belated-es', { now: DAY_AFTER }],
  ['celebration-belated-en', { now: DAY_AFTER, locale: 'en' }],
  ['celebration-year-en', { now: '2027-09-25T14:00:00.000Z', locale: 'en' }],
];
for (const [name, opts] of celebrations) {
  test(name, async ({ page }) => {
    await open(page, '/today', opts);
    await expect(page.getByTestId('celebration')).toBeVisible();
    await shot(page, name);
  });
}

test('celebration-reduced-motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '/today');
  await expect(page.getByTestId('celebration')).toHaveAttribute('data-motion', 'reduced');
  await shot(page, 'celebration-reduced-motion');
});

test('celebration-reduced-motion-dark-nophoto', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '/today', { photo: false, theme: { theme: 'default', mode: 'dark' } });
  await expect(page.getByTestId('celebration')).toHaveAttribute('data-motion', 'reduced');
  await shot(page, 'celebration-reduced-motion-dark-nophoto');
});

for (const [name, opts] of [
  ['hoy-banner-today', { celebrate: false }],
  ['hoy-banner-belated', { now: DAY_AFTER, celebrate: false }],
  ['hoy-banner-belated-en', { now: DAY_AFTER, celebrate: false, locale: 'en' }],
  ['hoy-banner-rose-dark', { celebrate: false, theme: { theme: 'rose', mode: 'dark' } }],
]) {
  test(name, async ({ page }) => {
    await open(page, '/today', opts);
    await expect(page.getByTestId('birthday-banner')).toBeVisible();
    await shot(page, name);
  });
}

const note = { id: '00000000-b1d4-4000-8000-100000000001', happened_on: '2026-10-25', title: '1 mes', story: 'Su primer mes: torta de pollo y una pelota nueva.', created_at: '2026-10-25T20:00:00.000Z', updated_at: '2026-10-25T20:00:00.000Z', created_by: null, created_by_name: 'Alex' };
const milestones = [{ id: 'm0000000-0000-4000-8000-000000000001', happened_on: '2026-11-10', title: 'Llegó a casa', story: null, created_at: '2026-11-10T15:00:00.000Z', updated_at: '2026-11-10T15:00:00.000Z', created_by: null, created_by_name: 'Alex' }, note];
for (const [name, opts] of [
  ['recuerdos-editor', { mode: 'asEditor' }],
  ['recuerdos-visitor-dark', { theme: { theme: 'default', mode: 'dark' } }],
  ['recuerdos-editor-en', { mode: 'asEditor', locale: 'en' }],
]) {
  test(name, async ({ page }) => {
    await open(page, '/profile/memories', { now: DAY_AFTER, celebrate: false, fixtures: { milestones }, ...opts });
    await expect(page.getByTestId('anniversary-entry')).toHaveCount(2);
    await shot(page, name);
    await page.locator('[data-testid="anniversary-entry"][data-key="m1"]').scrollIntoViewIfNeeded();
    await shot(page, `${name}-scrolled`);
  });
}

test('recuerdos-add-note-sheet', async ({ page }) => {
  await open(page, '/profile/memories', { now: DAY_AFTER, celebrate: false, mode: 'asEditor' });
  await page.locator('[data-testid="anniversary-entry"][data-key="m2"]').getByTestId('add-to-anniversary').click();
  await page.getByTestId('save-milestone').click();
  await expect(page.getByTestId('anniversary-error')).toBeVisible();
  await shot(page, 'recuerdos-add-note-sheet');
});

for (const [name, opts] of [['switch-es', {}], ['switch-en', { locale: 'en' }]]) {
  test(name, async ({ page }) => {
    const known = 'https://web.push.apple.com/known';
    await openSettings(page, { browser: { permission: 'granted', existing: known, record: known }, fn: { known: [known] }, ...opts });
    const sw = page.getByRole('switch', { name: /Cumplemeses|Month-birthdays/ });
    await expect(sw).toBeVisible();
    await page.getByTestId('push-settings').scrollIntoViewIfNeeded();
    await shot(page, name);
  });
}
