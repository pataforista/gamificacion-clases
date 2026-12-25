import { test, expect, pane } from './fixtures';

const IDS = [
  'grupo', 'teams', 'live', 'picker', 'mecanicas', 'exam', 'trivia', 'ruleta',
  'bingo', 'dice', 'progreso', 'respaldo', 'help',
];
const TAMANOS = [
  { nombre: 'vertical', width: 360, height: 740 },
  { nombre: 'acostado', width: 740, height: 360 },
];

for (const { nombre, ...viewport } of TAMANOS) {
  test.describe(`celular ${nombre}`, () => {
    test.use({ viewport });

    test('la barra inferior no tapa el final de ninguna herramienta', async ({ page }) => {
      for (const id of IDS) {
        await page.evaluate((h) => { window.location.hash = h; }, id);
        await expect(pane(page).locator('h2').first()).toBeVisible();
        // Al fondo de la página, el módulo termina por encima de la barra.
        await expect.poll(() => page.evaluate(() => {
          window.scrollTo(0, document.documentElement.scrollHeight);
          const fin = document.querySelector('.module-pane:not([hidden])').getBoundingClientRect().bottom;
          return fin - document.querySelector('.mobile-nav').getBoundingClientRect().top;
        }), id).toBeLessThanOrEqual(0);
      }
    });

    test('el panel de música cabe entre las barras y se cierra tocando fuera', async ({ page }) => {
      await page.evaluate(() => { window.location.hash = 'exam'; });
      await pane(page).getByRole('button', { name: 'Música', exact: true }).click();
      const panel = page.locator('.groupexam-3');
      await expect(panel).toBeVisible();
      await expect.poll(async () => {
        const p = await panel.boundingBox();
        const nav = await page.locator('.mobile-nav').boundingBox();
        return p.y >= 0 && p.y + p.height <= nav.y;
      }).toBeTruthy();
      await page.locator('h1.title').dispatchEvent('pointerdown');
      await expect(panel).toHaveCount(0);
    });
  });
}
