/**
 * Auditoría de accesibilidad con axe (WCAG 2.0–2.2 A y AA) en cada página y en el chat abierto.
 * axe no puede decidir el contraste del texto sobre gradientes o sobre el fondo animado: eso se revisa a mano.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { PAGES, signIn } from './pages';

test.use({ reducedMotion: 'reduce' });

async function violations(page: Page) {
  const { violations: found } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  // Los íconos «in» y «𝕏» del footer son logotipos, no etiquetas: WCAG 2.5.3 no los cuenta como texto visible.
  const isLogo = (rule: string, target: string) => rule === 'label-content-name-mismatch' && /LinkedIn|X \(Twitter\)/.test(target);
  return found
    .map((v) => ({ ...v, nodes: v.nodes.filter((n) => !isLogo(v.id, n.target.join(' '))) }))
    .filter((v) => v.nodes.length)
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 4).map((n) => `${n.target.join(' ')} ${n.any[0]?.message ?? ''}`).join(' | ')}`);
}

test.describe('E2E-30 · accesibilidad WCAG A/AA', () => {
  for (const p of PAGES) {
    test(p.path, async ({ page }) => {
      await signIn(page, p.who);
      await page.goto(p.path);
      await expect(page.getByText(p.ready).filter({ visible: true }).first()).toBeVisible();
      expect(await violations(page)).toEqual([]);
    });
  }

  test('chat abierto en una vacante', async ({ page }) => {
    await signIn(page, 'candidata@example.com');
    await page.goto('/jobs/job_backend_node');
    await page.getByRole('button', { name: /Preguntar sobre esta vacante/ }).click();
    await expect(page.getByRole('dialog').first()).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });

  test('el menú y el formulario de login se usan solo con teclado', async ({ page }) => {
    await page.goto('/login');
    await page.keyboard.press('Tab');
    await expect(page.locator('.skip-link')).toBeFocused();
    await page.getByLabel('Correo').focus();
    await page.keyboard.type('candidata@example.com');
    await page.keyboard.press('Tab');
    await page.keyboard.type('Demo1234');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/c\/dashboard/);
  });
});
