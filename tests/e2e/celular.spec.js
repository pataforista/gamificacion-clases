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

test.describe('pastilla de navegación', () => {
  test.use({ viewport: { width: 360, height: 740 } });
  const abrir = (page) => page.getByRole('button', { name: /^Abrir menú/ });

  test('cabe en la pantalla con cualquier herramienta abierta', async ({ page }) => {
    for (const width of [320, 360]) {
      await page.setViewportSize({ width, height: 740 });
      for (const id of IDS) {
        await page.evaluate((h) => { window.location.hash = h; }, id);
        await expect(page.locator('.mnav-btn.active')).toBeVisible();
        const fuera = await page.evaluate(() => [...document.querySelectorAll('.mobile-nav, .mobile-nav button')]
          .some(e => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > window.innerWidth; }));
        expect(fuera, `${id} a ${width}px`).toBe(false);
      }
    }
  });

  test('se comprime al bajar y vuelve al subir', async ({ page }) => {
    await expect(page.locator('.mnav-btn')).toHaveCount(5);
    await page.mouse.wheel(0, 300);
    await expect(abrir(page)).toBeVisible();
    await page.mouse.wheel(0, -150);
    await expect(page.locator('.mnav-btn')).toHaveCount(5);
  });

  test('comprimida a mano se queda así hasta tocarla', async ({ page }) => {
    await page.getByRole('button', { name: 'Comprimir menú' }).click();
    await expect(abrir(page)).toBeFocused();
    await page.reload();
    await expect(abrir(page)).toBeVisible();
    await page.mouse.wheel(0, 300);
    await page.mouse.wheel(0, -150);
    await expect(abrir(page)).toBeVisible();
    await abrir(page).click();
    await expect(page.locator('.mnav-btn')).toHaveCount(5);
  });

  test('el sonido y el tema están en «Más»', async ({ page }) => {
    await page.locator('.mobile-nav').getByRole('button', { name: 'Más' }).click();
    const hoja = page.getByRole('dialog', { name: 'Todas las herramientas' });
    await hoja.getByRole('button', { name: 'Sonido de la app' }).click();
    await expect(hoja.getByRole('button', { name: 'Sonido de la app' })).toHaveAttribute('aria-pressed', 'false');
    await hoja.getByLabel('Tema visual').selectOption('theme-noche');
    await expect(page.locator('body')).toHaveClass(/theme-noche/);
  });
});
