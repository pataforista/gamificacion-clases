import { test, expect, openTab, pane, audioLog, clearAudio } from './fixtures';

test('los atajos con Ctrl/Alt no tocan el semáforo ni el código rojo', async ({ page }) => {
  const barra = page.locator('.floating-traffic-bar');
  await expect(barra).toHaveClass(/active-green/);
  await page.keyboard.press('Control+3');
  await page.keyboard.press('Alt+3');
  await expect(barra).toHaveClass(/active-green/);
  await page.keyboard.press('Alt+r');
  await expect(page.locator('.red-code-overlay')).toHaveCount(0);
  await page.keyboard.press('3');
  await expect(barra).toHaveClass(/active-red/);
});

test('la ruleta puede volver a traer la lista del grupo', async ({ page }) => {
  await openTab(page, 'Ruleta');
  await openTab(page, 'Mi grupo');
  await pane(page).getByRole('button', { name: 'Cargar ejemplo' }).click();
  await openTab(page, 'Ruleta');
  await expect(pane(page).locator('textarea')).not.toHaveValue(/Dr\. House/);
  await pane(page).getByRole('button', { name: 'Usar mi grupo' }).click();
  await expect(pane(page).locator('textarea')).toHaveValue(/Dr\. House/);
  await expect(pane(page).getByRole('heading', { name: 'Opciones (6)' })).toBeVisible();
});

test('se puede cancelar la elección de avatares y volver al inicio', async ({ page }) => {
  await openTab(page, 'Examen grupal');
  await pane(page).getByText('Escribir preguntas').click();
  await pane(page).getByText('Guardar y jugar').click();
  await expect(pane(page).getByText('¡Elige tu personaje!')).toBeVisible();
  await pane(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(pane(page).getByRole('heading', { name: 'Preparar examen' })).toBeVisible();
});

test('las imágenes de examen por URL https no las bloquea la política de seguridad', async ({ page }) => {
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toMatch(/img-src[^;]*https:/);
});

test('cerrar el examen durante el pase al rebote no deja un reloj sonando', async ({ page }) => {
  await openTab(page, 'Examen grupal');
  await pane(page).locator('summary', { hasText: 'Ajustes del juego' }).click();
  await pane(page).getByText('Suspenso (redoble)').click();
  await pane(page).getByText('Escribir preguntas').click();
  await pane(page).getByText('Añadir pregunta').click();
  await pane(page).locator('input[placeholder="Escribe la pregunta aquí..."]').nth(1).fill('Segunda');
  await pane(page).getByText('Guardar y jugar').click();
  await pane(page).getByRole('button', { name: /^Médicos/ }).click();
  for (let i = 0; i < 4; i++) await pane(page).locator('button[aria-pressed]').nth(i).click();
  await pane(page).getByText('¡Comenzar Examen!').click();
  const opts = pane(page).locator('.exam-options button');
  await expect(opts.first()).toBeVisible();
  const mala = (await opts.allTextContents()).findIndex(t => !t.includes('La piel'));
  await opts.nth(mala).click();
  await expect(pane(page).getByText('Pasando al rebote')).toBeVisible();
  await pane(page).getByRole('button', { name: 'Cerrar examen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cerrar examen' }).click();
  await clearAudio(page);
  // El rebote dura 10 s: antes, al cerrarse, seguía corriendo y sonaba el zumbido.
  await page.waitForTimeout(13000);
  expect((await audioLog(page)).filter(x => /tick|buzzer/.test(x))).toEqual([]);
});

test('en celular, «Más» abre todas las herramientas y nombra la que está abierta', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const nav = page.locator('.mobile-nav');
  await expect(nav).toBeVisible();
  await expect(page.locator('.sidebar nav')).toBeHidden();
  await nav.getByRole('button', { name: 'Más' }).click();
  const hoja = page.getByRole('dialog', { name: 'Todas las herramientas' });
  await expect(hoja.locator('.more-grid .more-item')).toHaveCount(14);
  await hoja.getByRole('button', { name: 'Bingo' }).click();
  await expect(hoja).toHaveCount(0);
  await expect(page.locator('h1.title')).toHaveText('Bingo');
  await expect(nav.locator('.mnav-btn.active')).toHaveText('Bingo');
  await nav.getByRole('button', { name: 'Bingo' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Todas las herramientas' })).toHaveCount(0);
});
