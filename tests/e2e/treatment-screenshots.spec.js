// Review screenshots of the medicines card and the plan (skipped unless SCREENSHOT_DIR is set).
//   SCREENSHOT_DIR=/home/claude/review/treatment npm run test:e2e -- tests/e2e/treatment-screenshots.spec.js
import { test, expect } from 'playwright/test';
import { resolve } from 'node:path';
import { openApp } from './helpers.js';

const dir = process.env.SCREENSHOT_DIR;
test.skip(!dir, 'set SCREENSHOT_DIR to take review screenshots');

const at = '2026-12-27T18:52:00.000Z';
const row = (key) => ({ item_key: key, done_at: at, created_at: at, updated_at: at, created_by: null, created_by_name: 'Alex' });
const shot = (page, name, fullPage = true) =>
  page.screenshot({ path: resolve(dir || '.', `${name}.png`), fullPage, style: fullPage ? '.tabbar, .fab { display: none !important; }' : undefined });

for (const scheme of ['light', 'dark']) {
  test(`treatment ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openApp(page, '/today', { mode: 'asEditor', now: '2026-12-27T19:00:00.000Z', fixtures: { checklist_done: [row('rx:2026-12-27:first:metronid')] } });
    await expect(page.getByTestId('treatment-card')).toContainText('1/5');
    await page.evaluate(() => document.fonts.ready);
    await shot(page, `hoy-first-day-${scheme}`, false);
    await page.getByTestId('treatment-card').screenshot({ path: resolve(dir || '.', `card-first-day-${scheme}.png`) });
    await page.getByTestId('rx-first-metronid').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.waitForTimeout(400);
    await shot(page, `untick-${scheme}`, false);
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
    await page.goto('./#/health/treatment');
    await expect(page.getByTestId('plan-cautions')).toBeVisible();
    await shot(page, `plan-${scheme}`);
    await page.goto('./#/health');
    await expect(page.getByTestId('section-treatment')).toBeVisible();
    await shot(page, `health-entry-${scheme}`, false);
  });
  test(`treatment regular day ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openApp(page, '/today', { mode: 'asEditor', now: '2026-12-28T12:20:00.000Z', locale: scheme === 'dark' ? 'en' : 'es' });
    await page.getByTestId('rx-am-food-metronid').click();
    await expect(page.locator('.toast')).toBeVisible();
    await page.waitForTimeout(400);
    await shot(page, `hoy-regular-day-${scheme}`, false);
    await page.getByTestId('treatment-card').screenshot({ path: resolve(dir || '.', `card-regular-day-${scheme}.png`) });
  });
}
