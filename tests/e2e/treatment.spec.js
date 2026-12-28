// Medicines after the endoscopy: the card on Hoy (tick, undo, untick with confirmation, offline,
// read-only for visitors) and the plan screen.
import { test, expect } from 'playwright/test';
import { openApp, toastWith, EDITOR_NAME, EDITOR_NAME_2 } from './helpers.js';

const NOW = '2026-12-28T12:20:00.000Z'; // 07:20 in Bogota, second day
const ticked = (key, by = EDITOR_NAME_2, at = '2026-12-28T12:16:00.000Z') => ({ item_key: key, done_at: at, created_at: at, updated_at: at, created_by: null, created_by_name: by });
const METRONID = 'rx:2026-12-28:am-food:metronid';
const card = (page) => page.getByTestId('treatment-card');
const dose = (page, id) => page.getByTestId(`rx-${id}`);

test('editor ticks a dose, sees who and when, and can undo it', async ({ page }) => {
  const sb = await openApp(page, '/today', { mode: 'asEditor', now: NOW });
  await expect(card(page).locator('h3')).toHaveText([/6:30.*antes del desayuno.*Siguiente/, /7:15.*al terminar el desayuno/, /9:15.*a media mañana/, /12:30.*con el almuerzo/, /6:30.*antes de la cena/, /7:15.*al terminar la cena/, /9:15.*en la noche/]);
  await expect(card(page)).toContainText('0/10');
  await expect(card(page)).not.toContainText('Sin empezar');
  // Directly above the meals.
  expect(await card(page).evaluate((el) => /** @type {HTMLElement} */ (el.nextElementSibling).dataset.testid)).toBe('meals-card');
  const metronid = dose(page, 'am-food-metronid');
  await expect(metronid).toContainText('0,2 ml');
  expect((await metronid.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await metronid.click();
  await expect(metronid).toHaveAttribute('aria-checked', 'true');
  await expect(metronid).toContainText(new RegExp(`Marcada a las 7:20.*por ${EDITOR_NAME}`));
  await expect(card(page)).toContainText('1/10');
  await expect.poll(() => sb.db.checklist_done.map((r) => [r.item_key, r.done_at])).toEqual([[METRONID, NOW]]);
  await expect(toastWith(page, 'Metronid: marcada como dada')).toBeVisible();
  await page.locator('.toast').getByRole('button', { name: 'Deshacer' }).click();
  await expect.poll(() => sb.db.checklist_done.length).toBe(0);
  await expect(metronid).toHaveAttribute('aria-checked', 'false');
  expect(sb.pageErrors).toEqual([]);
});

test('unticking later asks first and says who marked it', async ({ page }) => {
  const sb = await openApp(page, '/today', { mode: 'asEditor', now: NOW, fixtures: { checklist_done: [ticked(METRONID)] } });
  const metronid = dose(page, 'am-food-metronid');
  await expect(metronid).toContainText(`por ${EDITOR_NAME_2}`);
  await metronid.click();
  const dialog = page.getByRole('dialog', { name: '¿Desmarcar Metronid?' });
  await expect(dialog).toContainText(`por ${EDITOR_NAME_2}`);
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(metronid).toHaveAttribute('aria-checked', 'true');
  expect(sb.db.checklist_done).toHaveLength(1);
  await metronid.click();
  await dialog.getByRole('button', { name: 'Desmarcar' }).click();
  await expect(metronid).toHaveAttribute('aria-checked', 'false');
  await expect.poll(() => sb.db.checklist_done.length).toBe(0);
});

test('offline: the tick is kept, and the card warns that the other phone may be ahead', async ({ page }) => {
  const sb = await openApp(page, '/today', { mode: 'asEditor', now: NOW });
  await expect(dose(page, 'am-food-metronid')).toBeEnabled();
  sb.setOffline(true);
  await dose(page, 'am-food-metronid').click();
  await expect(dose(page, 'am-food-metronid')).toHaveAttribute('aria-checked', 'true');
  await page.reload();
  await expect(card(page)).toContainText('puede faltar una dosis marcada en el otro teléfono');
  await expect(dose(page, 'am-food-metronid')).toHaveAttribute('aria-checked', 'true');
  expect(sb.db.checklist_done).toHaveLength(0);
});

test('visitor: read-only card; first day has only its own doses', async ({ page }) => {
  const sb = await openApp(page, '/today', { now: '2026-12-27T19:00:00.000Z', fixtures: { checklist_done: [ticked('rx:2026-12-27:first:metronid', EDITOR_NAME, '2026-12-27T18:50:00.000Z')] } });
  await expect(card(page)).toContainText('1/4');
  await expect(card(page).getByRole('checkbox')).toHaveCount(4);
  await expect(card(page).getByRole('button')).toHaveCount(0);
  await expect(dose(page, 'first-metronid')).toHaveAttribute('aria-checked', 'true');
  await expect(dose(page, 'dinner-probiodog')).toBeVisible();
  await expect(page.locator('[data-testid^="rx-pm-food"]')).toHaveCount(0);
  await dose(page, 'first-dipirona').click({ force: true });
  await expect(dose(page, 'first-dipirona')).toHaveAttribute('aria-checked', 'false');
  expect(sb.restCalls('checklist_done', 'POST')).toHaveLength(0);
});

test('no card and no Health entry outside the treatment', async ({ page }) => {
  await openApp(page, '/today', { mode: 'asEditor' }); // November
  await expect(page.getByTestId('meals-card')).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  await page.goto('./#/health');
  await expect(page.getByTestId('section-vaccines')).toBeVisible();
  await expect(page.getByTestId('section-treatment')).toHaveCount(0);
});

test('plan screen from Hoy and from Salud: schedule, medicines, pending and cautions', async ({ page }) => {
  await openApp(page, '/today', { now: NOW });
  await card(page).getByRole('link', { name: 'Ver plan completo' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tratamiento');
  await expect(page.getByTestId('plan-first-day')).toHaveCount(0);
  const daily = page.getByTestId('plan-daily');
  await expect(daily.locator('h3')).toHaveText([/6:30 a.*desayuno/, /7:15 a.*desayuno/, /9:15 a.*media mañana/, /12:30 p.*almuerzo/, /6:30 p.*cena/, /7:15 p.*cena/, /9:15 p.*noche/]);
  await expect(daily.locator('section').nth(5)).toContainText(/Metronid0,2 mlHasta el 2 .*ene.* 2027\s*Dipirona/);
  await expect(page.getByTestId('plan-meds')).toContainText(/Metronid0,2 ml, 2 veces al día.*Última dosis: 3 .*ene.* 2027, al terminar el desayuno/);
  await expect(page.getByTestId('plan-pending')).toHaveCount(0);
  await expect(page.getByTestId('plan-meds')).toContainText(/Aciflux1,5 ml, 2 veces al día.*Última dosis: 11 .*ene.* 2027, 30 minutos antes de la cena/);
  await expect(page.getByTestId('plan-meds')).toContainText(/Antax5 ml, 2 veces al día: a media mañana y en la noche.*Última dosis: 11 .*ene.* 2027, en la noche/);
  await expect(page.getByTestId('plan-cautions').locator('li')).toHaveCount(6);
  await expect(page.locator('.disclaimer')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto('./#/health');
  await page.getByTestId('section-treatment').click();
  await expect(page.getByTestId('treatment-plan')).toBeVisible();
});

test('English', async ({ page }) => {
  await openApp(page, '/today', { mode: 'asEditor', now: NOW, locale: 'en' });
  await expect(card(page)).toContainText("Today's medicines");
  await expect(dose(page, 'am-food-metronid')).toContainText('0.2 ml');
  await page.goto('./#/health/treatment');
  await expect(page.getByTestId('plan-cautions')).toContainText("it's 0.2 ml, not 2 ml");
});
