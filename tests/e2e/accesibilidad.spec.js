import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures';

// Pestañas visibles en el menú (en el orden de la barra lateral).
const PESTANAS = [
  'Mi grupo', 'Equipos', 'Clase en vivo', 'Sorteo', 'Mecánicas',
  'Examen grupal', 'Trivia', 'Ruleta', 'Bingo', 'Dados', 'Orden por toque', 'Progreso RPG', 'Respaldo', 'Ayuda',
];
const TEMAS = ['theme-prado', 'theme-lila', 'theme-kraft', 'theme-neza', 'theme-noche', 'theme-memphis'];

// Solo reglas de nivel AA (WCAG 2.0/2.1/2.2), para no pedir más de lo que la guía exige.
const ETIQUETAS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

const violaciones = async (page) => {
  const res = await new AxeBuilder({ page }).withTags(ETIQUETAS).analyze();
  return res.violations.map(v => ({
    id: v.id,
    impacto: v.impact,
    nodos: v.nodes.slice(0, 3).map(n => n.target.join(' ')),
  }));
};

test.describe('Accesibilidad (axe, WCAG AA)', () => {
  test('cada pestaña no tiene violaciones AA en el tema por defecto', async ({ page }) => {
    const fallos = {};
    for (const nombre of PESTANAS) {
      await page.locator('.tab', { hasText: nombre }).first().click();
      await page.waitForTimeout(1000);
      const v = await violaciones(page);
      if (v.length) fallos[nombre] = v;
    }
    expect(fallos).toEqual({});
  });

  test('ninguna pestaña tiene violaciones AA en ningún tema', async ({ page }) => {
    test.setTimeout(480_000);
    const fallos = {};
    for (const tema of TEMAS) {
      await page.locator('select[aria-label="Tema visual"]').selectOption(tema);
      for (const nombre of PESTANAS) {
        await page.locator('.tab', { hasText: nombre }).first().click();
        await page.waitForTimeout(1000); // deja terminar las transiciones de entrada (motion) antes de medir
        const v = await violaciones(page);
        if (v.length) fallos[`${tema} / ${nombre}`] = v;
      }
    }
    expect(fallos).toEqual({});
  });
});
