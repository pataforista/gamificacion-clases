import { test, expect } from '@playwright/test';
import { test as appTest, openTab, pane } from './fixtures';

test('la primera vez aparece la bienvenida y lleva a escribir la lista', async ({ page }) => {
  await page.goto('/');
  const bienvenida = page.getByRole('dialog', { name: 'Bienvenida' });
  await expect(bienvenida).toBeVisible();
  await bienvenida.getByRole('button', { name: 'Escribir mi lista' }).click();
  await expect(bienvenida).toHaveCount(0);
  await expect(page.locator('h1.title')).toHaveText('Mi grupo');
  await page.reload();
  await expect(page.getByRole('dialog', { name: 'Bienvenida' })).toHaveCount(0);
});

appTest('cada herramienta explica para qué sirve y Ayuda reabre la bienvenida', async ({ page }) => {
  await expect(page.locator('.module-hint')).toContainText('semáforo');
  await expect(page.getByText('Primer paso: escribe la lista de tu grupo.')).toBeVisible();
  await page.getByRole('button', { name: 'Ir a Mi grupo' }).click();
  await expect(page.locator('h1.title')).toHaveText('Mi grupo');
  await pane(page).getByRole('button', { name: 'Cargar ejemplo' }).click();
  await openTab(page, 'Clase en vivo');
  await expect(page.getByText('Primer paso: escribe la lista de tu grupo.')).toHaveCount(0);
  await openTab(page, 'Ayuda');
  await pane(page).getByRole('button', { name: 'Ver la bienvenida otra vez' }).click();
  await expect(page.getByRole('dialog', { name: 'Bienvenida' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Bienvenida' })).toHaveCount(0);
});

appTest('el examen de ejemplo con personajes al azar arranca en dos clics', async ({ page }) => {
  await openTab(page, 'Examen grupal');
  await pane(page).getByRole('button', { name: 'Probar con un ejemplo' }).click();
  await pane(page).getByRole('button', { name: /Personajes al azar/ }).click();
  await expect(pane(page).getByText('PREGUNTA AL AIRE')).toBeVisible();
  await expect(pane(page).locator('.exam-options button')).toHaveCount(4);
});
