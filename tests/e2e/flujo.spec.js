import { test, expect, openTab, pane } from './fixtures';

// Recorridos que cruzan herramientas: lista → equipos → examen, ronda
// compartida, ausencias del día y datos que no deben perderse.

const escribirLista = async (page, nombres) => {
  await openTab(page, 'Mi grupo');
  await pane(page).locator('#lista-grupo').fill(nombres.join('\n'));
};
const estado = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('quickrand_state')));

test('los equipos formados pasan al examen con su nombre y sus integrantes', async ({ page }) => {
  await escribirLista(page, ['Ana', 'Luis', 'Eva', 'Hugo']);
  await openTab(page, 'Equipos');
  await pane(page).getByRole('button', { name: 'Formar equipos' }).click();
  await pane(page).getByLabel('Nombre del equipo 1').fill('Neuronas');
  await pane(page).getByRole('button', { name: 'Jugar el examen con estos equipos' }).click();
  await expect(page.locator('h1.title')).toHaveText('Examen grupal');
  await expect(pane(page).locator('.exam-teams-line')).toHaveText('2 en juego: Neuronas, Equipo 2');

  await pane(page).getByRole('button', { name: 'Probar con un ejemplo' }).click();
  await pane(page).getByRole('button', { name: /Personajes al azar/ }).click();
  await expect(pane(page).getByText('PREGUNTA AL AIRE')).toBeVisible();
  await expect(pane(page).locator('.team-members')).toHaveText(/^(Ana|Luis|Eva|Hugo) · (Ana|Luis|Eva|Hugo)$/);
});

test('la ronda es una sola entre Sorteo y Clase en vivo: nadie repite', async ({ page }) => {
  await escribirLista(page, ['Ana', 'Luis', 'Eva']);
  await openTab(page, 'Sorteo');
  await pane(page).getByRole('button', { name: 'Elegir alumno' }).click();
  await pane(page).getByRole('button', { name: 'Elegir alumno' }).click();
  await expect(pane(page).getByText('Faltan 1 de 3 por pasar en esta ronda.')).toBeVisible();
  await openTab(page, 'Clase en vivo');
  await pane(page).getByRole('button', { name: /Sortear ahora/ }).click();
  await expect(pane(page).locator('.win-text')).toBeVisible({ timeout: 5000 });
  await expect.poll(async () => Object.values((await estado(page)).participacion).map(p => p.salidas)).toEqual([1, 1, 1]);
});

test('las ausencias son de hoy: al día siguiente se borran', async ({ page }) => {
  await escribirLista(page, ['Ana', 'Luis']);
  await pane(page).getByRole('button', { name: 'Ana', exact: true }).click();
  await expect(page.locator('.roster-chip')).toHaveText('1 presente · 1 ausente');
  await expect.poll(async () => (await estado(page)).ausentes).toEqual(['Ana']);
  await page.reload();
  await expect(page.locator('.roster-chip')).toHaveText('1 presente · 1 ausente');
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('quickrand_state'));
    s.ausentesFecha = '2020-01-01';
    localStorage.setItem('quickrand_state', JSON.stringify(s));
  });
  await page.reload();
  await expect(page.locator('.roster-chip')).toHaveText('2 presentes');
});

test('reiniciar el progreso no toca la lista ni el banco de trivia', async ({ page }) => {
  await escribirLista(page, ['Ana', 'Luis']);
  await openTab(page, 'Trivia');
  await pane(page).locator('textarea').fill('¿2+2? | 4');
  await openTab(page, 'Progreso RPG');
  await pane(page).getByRole('button', { name: '+10 XP (Acierto)' }).click();
  await pane(page).getByRole('button', { name: /Reiniciar progreso/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reiniciar' }).click();
  await expect(pane(page).locator('.pill', { hasText: 'XP:' })).toContainText('0');
  await openTab(page, 'Trivia');
  await expect(pane(page).locator('textarea')).toHaveValue('¿2+2? | 4');
  await openTab(page, 'Mi grupo');
  await expect(pane(page).locator('#lista-grupo')).toHaveValue('Ana\nLuis');
});

test('el bingo a medias sobrevive a una recarga', async ({ page }) => {
  await openTab(page, 'Bingo');
  await pane(page).getByRole('button', { name: /Sacar número/ }).click();
  await expect(pane(page).getByText(/^1 de 30 números sacados/)).toBeVisible();
  await page.reload();
  await expect(page.locator('h1.title')).toHaveText('Bingo'); // la pestaña queda en la dirección
  await expect(pane(page).getByText(/^1 de 30 números sacados/)).toBeVisible();
});

test('el botón Atrás vuelve a la herramienta anterior', async ({ page }) => {
  await openTab(page, 'Sorteo');
  await openTab(page, 'Ruleta');
  await page.goBack();
  await expect(page.locator('h1.title')).toHaveText('Sorteo');
});

test('la ruleta quita al ganador', async ({ page }) => {
  await openTab(page, 'Ruleta');
  await pane(page).locator('textarea').fill('Tema A\nTema B\nTema C');
  await pane(page).getByRole('button', { name: '¡Girar!' }).click();
  await pane(page).getByRole('button', { name: 'Quitar de la ruleta' }).click({ timeout: 20_000 });
  await expect(pane(page).getByRole('heading', { name: 'Opciones (2)' })).toBeVisible();
});

test('el modificador del dado acepta negativos', async ({ page }) => {
  await openTab(page, 'Dados');
  await pane(page).getByLabel('Modificador').fill('-3');
  await pane(page).getByRole('button', { name: 'Tirar', exact: true }).click();
  await expect(pane(page).locator('.dice-total .smallout')).toHaveText(/^1d6-3: /);
});

test('la trivia anota al alumno y su barra de tiempo avanza', async ({ page }) => {
  await escribirLista(page, ['Ana']);
  await openTab(page, 'Trivia');
  await pane(page).getByRole('button', { name: '15 s' }).click();
  await pane(page).getByRole('button', { name: 'Nueva pregunta' }).click();
  await expect(pane(page).locator('.trivia-student')).toHaveText('Responde: Ana');
  const barra = pane(page).locator('.health-bar');
  const ancho = async () => (await barra.boundingBox()).width;
  const inicial = await ancho();
  await page.waitForTimeout(3500);
  expect(await ancho()).toBeLessThan(inicial * 0.95);
  await pane(page).getByRole('button', { name: '✗ Incorrecto' }).click();
  await expect.poll(async () => (await estado(page)).participacion.Ana).toMatchObject({ salidas: 1, fallos: 1 });
});

test('el temporizador de silencio pausa el reloj del examen', async ({ page }) => {
  await openTab(page, 'Examen grupal');
  await pane(page).locator('summary', { hasText: 'Ajustes del juego' }).click();
  await pane(page).locator('input[type=range]').fill('5');
  await pane(page).getByRole('button', { name: 'Probar con un ejemplo' }).click();
  await pane(page).getByRole('button', { name: /Personajes al azar/ }).click();
  await expect(pane(page).getByText('PREGUNTA AL AIRE')).toBeVisible();
  await page.keyboard.press('r');
  await expect(page.locator('.red-code-overlay')).toBeVisible();
  await page.waitForTimeout(6500); // más que los 5 s de la pregunta
  await page.keyboard.press('Escape');
  await expect(pane(page).getByText('PREGUNTA AL AIRE')).toBeVisible();
  await expect(pane(page).locator('.exam-options button:disabled')).toHaveCount(0);
});

test('avisa antes de perder preguntas sin guardar', async ({ page }) => {
  await openTab(page, 'Examen grupal');
  await pane(page).getByRole('button', { name: 'Escribir preguntas' }).click();
  await pane(page).locator('input[placeholder="Escribe la pregunta aquí..."]').first().fill('Mi pregunta');
  await pane(page).getByRole('button', { name: 'Volver' }).click();
  await pane(page).getByRole('button', { name: 'Probar con un ejemplo' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
  await pane(page).getByRole('button', { name: 'Seguir con mi borrador' }).click();
  await expect(pane(page).locator('input[value="Mi pregunta"]')).toBeVisible();
});
