import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const A11Y_ROUTES = [
  '/',
  '/recipes',
  '__FIRST_RECIPE__',
  '/calculadora',
  '/marketplace',
  '/blog',
  '/auth/register',
  '/privacidad',
  '/terminos',
];

const A11Y_OUT = path.resolve(process.cwd(), 'test-results', 'a11y-violations.json');

function upsertA11yEntry(entry) {
  fs.mkdirSync(path.dirname(A11Y_OUT), { recursive: true });
  let existing = { generatedAt: new Date().toISOString(), routes: [] };
  if (fs.existsSync(A11Y_OUT)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(A11Y_OUT, 'utf8'));
      if (Array.isArray(parsed?.routes)) existing = parsed;
    } catch {
      // ignore corrupted file
    }
  }
  const filtered = existing.routes.filter((r) => r.route !== entry.route);
  filtered.push(entry);
  fs.writeFileSync(
    A11Y_OUT,
    JSON.stringify({ generatedAt: new Date().toISOString(), routes: filtered }, null, 2),
    'utf8'
  );
}

test.describe('Auditoría de Accesibilidad WCAG 2.1 A/AA (axe-core)', () => {
  for (const route of A11Y_ROUTES) {
    test(`WCAG 2.1 AA en ${route === '__FIRST_RECIPE__' ? '/recipes/<id>' : route}`, async ({ page }) => {
      let targetRoute = route;
      if (route === '__FIRST_RECIPE__') {
        await page.goto('/recipes', { waitUntil: 'networkidle' });
        await page.waitForTimeout(1200);
        targetRoute = await page
          .locator('a[href^="/recipes/"]')
          .first()
          .getAttribute('href')
          .catch(() => null);
        if (!targetRoute) {
          const cardTitle = page.locator('main .grid > div h3').first();
          await expect(cardTitle).toBeVisible();
          const [popup] = await Promise.all([
            page.waitForEvent('popup'),
            cardTitle.click(),
          ]);
          targetRoute = new URL(popup.url()).pathname;
          await popup.close();
        }
      }
      await page.goto(targetRoute, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1200);

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();

      const summary = results.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        description: v.description,
        helpUrl: v.helpUrl,
        nodesCount: v.nodes.length,
        targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
      }));

      upsertA11yEntry({
        route,
        totalViolations: summary.length,
        violations: summary,
      });

      const blocking = summary.filter((v) => v.impact === 'critical' || v.impact === 'serious');
      expect(
        blocking,
        `Violaciones WCAG critical/serious en ${route}: ${JSON.stringify(blocking, null, 2)}`
      ).toEqual([]);
    });
  }
});
