import fs from 'node:fs';
import { test, expect, openTab, pane } from './fixtures';

test('pegar preguntas en texto las pasa al editor y avisa si falta la correcta', async ({ page }) => {
  await openTab(page, 'Examen grupal');
  await pane(page).getByRole('button', { name: 'Usar ejemplo' }).click();
  await pane(page).getByRole('button', { name: 'Revisar en el editor' }).click();
  await expect(pane(page).getByText('Pregunta #2')).toBeVisible();
  await expect(pane(page).locator('input[value="La piel"]')).toBeVisible();
  await pane(page).getByRole('button', { name: 'Volver' }).click();
  await pane(page).locator('textarea[aria-label="Preguntas en texto"]').fill('¿Algo?\na) uno\nb) dos');
  await pane(page).getByRole('button', { name: 'Revisar en el editor' }).click();
  await expect(page.getByRole('dialog').getByText(/no tiene la respuesta correcta/)).toBeVisible();
});

test('los alumnos ausentes no salen en las demás herramientas', async ({ page }) => {
  await openTab(page, 'Sorteo');
  await pane(page).locator('textarea').fill('Ana\nLuis\nMaría');
  await pane(page).getByRole('button', { name: 'Ana', exact: true }).click();
  await expect(pane(page).getByRole('button', { name: /Ana/ })).toHaveAttribute('aria-pressed', 'true');
  await openTab(page, 'Ruleta');
  await pane(page).getByRole('button', { name: 'Usar lista del Sorteo' }).click();
  const texto = await pane(page).locator('textarea').inputValue();
  expect(texto).not.toMatch(/Ana/);
  expect(texto).toMatch(/Luis/);
});

test('el registro de participación cuenta las salidas del sorteo', async ({ page }) => {
  await openTab(page, 'Sorteo');
  await pane(page).locator('textarea').fill('Ana\nLuis');
  for (let i = 0; i < 3; i++) await pane(page).getByRole('button', { name: 'Elegir alumno' }).click();
  const filas = pane(page).locator('.part-table tbody tr');
  await expect(filas).toHaveCount(2);
  const salidas = await filas.evaluateAll(trs => trs.map(tr => Number(tr.children[1].textContent)));
  expect(salidas.reduce((a, b) => a + b, 0)).toBe(3);
});

test('cada grupo de Progreso RPG guarda su propio XP', async ({ page }) => {
  await openTab(page, 'Progreso RPG');
  await pane(page).getByRole('button', { name: '+10 XP (Acierto)' }).click();
  await expect(pane(page).locator('.pill', { hasText: 'XP:' })).toContainText('10');
  await pane(page).getByLabel('Nombre del nuevo grupo').fill('2° B');
  await pane(page).getByRole('button', { name: 'Crear grupo' }).click();
  await expect(pane(page).locator('.pill', { hasText: 'XP:' })).toContainText('0');
  await pane(page).getByLabel('Grupo de progreso').selectOption('General');
  await expect(pane(page).locator('.pill', { hasText: 'XP:' })).toContainText('10');
});

test('el respaldo incluye los exámenes de la biblioteca', async ({ page }) => {
  await openTab(page, 'Examen grupal');
  await pane(page).getByRole('button', { name: /Diseñar examen/ }).click();
  await pane(page).getByPlaceholder('Nombre del examen').fill('Repaso anatomía');
  await pane(page).getByRole('button', { name: /Guardar en biblioteca/ }).click();
  await openTab(page, 'Progreso RPG');
  const descarga = page.waitForEvent('download');
  await pane(page).getByRole('button', { name: 'Exportar respaldo' }).click();
  const archivo = await descarga;
  const json = JSON.parse(fs.readFileSync(await archivo.path(), 'utf8'));
  expect(json.examenes.map(e => e.name)).toContain('Repaso anatomía');
  expect(json.state.gruposRPG).toBeDefined();
});

test('los ajustes del examen se recuerdan al recargar', async ({ page }) => {
  await openTab(page, 'Examen grupal');
  await pane(page).getByLabel('Suspenso (redoble)').uncheck();
  await page.reload();
  await openTab(page, 'Examen grupal');
  await expect(pane(page).getByLabel('Suspenso (redoble)')).not.toBeChecked();
});
