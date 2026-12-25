import { test, expect } from '@playwright/test';

const PUBLIC_ROUTES = [
  { path: '/', expectH1: true },
  { path: '/recipes', expectH1: false },
  { path: '/calculadora', expectH1: true },
  { path: '/marketplace', expectH1: true },
  { path: '/marketplace/v-mercado-lascabras', expectH1: true },
  { path: '/blog', expectH1: true },
  { path: '/blog/pirque-maipo', expectH1: true },
  { path: '/privacidad', expectH1: true },
  { path: '/terminos', expectH1: true },
];

const AUTH_AND_SPECIAL_ROUTES = [
  { path: '/auth/login', expectedStatus: 200 },
  { path: '/auth/register', expectedStatus: 200 },
  { path: '/auth/forgot-password', expectedStatus: 200 },
  { path: '/auth/reset-password', expectedStatus: 200 },
  { path: '/pagos/retorno', expectedStatus: 200 },
  { path: '/locales', expectedStatus: 200, expectedFinalPath: '/marketplace' },
  { path: '/ruta-inexistente-404', expectedStatus: 404 },
  { path: '/recipes/99999999', expectedStatus: 404 },
];

const PROTECTED_ROUTES = [
  '/admin/dashboard',
  '/admin/ingredient-manager',
  '/admin/opiniones',
  '/admin/recipe-editor',
  '/admin/taxonomy-manager',
  '/profile',
];

function isIgnorableThirdPartyFailure(url) {
  return (
    url.includes('googlesyndication.com') ||
    url.includes('doubleclick.net') ||
    url.includes('adtrafficquality.google') ||
    url.includes('google.com/recaptcha')
  );
}

test.describe('Salud de Rutas, SEO, Consola y Responsive', () => {
  for (const item of PUBLIC_ROUTES) {
    test(`Ruta pública ${item.path} carga limpia y sin overflow`, async ({ page }) => {
      const consoleErrors = [];
      const pageErrors = [];
      const badResponses = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          const text = msg.text();
          if (!text.includes('googlesyndication')) consoleErrors.push(text);
        }
      });
      page.on('pageerror', (err) => pageErrors.push(err.message));
      page.on('response', (res) => {
        if (res.status() >= 400 && !isIgnorableThirdPartyFailure(res.url())) {
          badResponses.push(`${res.status()} ${res.url()}`);
        }
      });

      const isBlogEmbed = item.path.startsWith('/blog/');
      const response = await page.goto(item.path, {
        waitUntil: isBlogEmbed ? 'load' : 'networkidle',
      });
      expect(response?.status(), `${item.path} debe responder HTTP 200`).toBe(200);

      await page.waitForTimeout(isBlogEmbed ? 2000 : 1000);

      const checks = await page.evaluate(() => {
        const titles = document.querySelectorAll('title').length;
        const descriptions = document.querySelectorAll('meta[name="description"]').length;
        const visibleH1 = [...document.querySelectorAll('h1')].filter((el) => !el.closest('.sr-only')).length;
        const brokenImgs = [...document.querySelectorAll('img')]
          .filter((img) => img.complete && img.naturalWidth === 0)
          .map((img) => img.getAttribute('src'));
        const literalClassName = document.querySelectorAll('[classname]').length;
        const hashLinks = [...document.querySelectorAll('a[href="#"]')].filter(
          (a) => !a.closest('.leaflet-control-zoom')
        ).length;
        const overflow = document.documentElement.scrollWidth > window.innerWidth;
        const scrollW = document.documentElement.scrollWidth;
        const innerW = window.innerWidth;
        const apiKeyWatermark = document.body.innerText.includes('API KEY REQUIRED');
        const hydratedFooter = document.querySelector('footer button[aria-label="Volver arriba"]') !== null;

        return {
          titles,
          descriptions,
          visibleH1,
          brokenImgs,
          literalClassName,
          hashLinks,
          overflow,
          scrollW,
          innerW,
          apiKeyWatermark,
          hydratedFooter,
        };
      });

      expect(pageErrors, `pageerror en ${item.path}`).toEqual([]);
      expect(consoleErrors, `console.error en ${item.path}`).toEqual([]);
      expect(badResponses, `HTTP >=400 en ${item.path}`).toEqual([]);
      expect(checks.brokenImgs, `Imágenes rotas en ${item.path}`).toEqual([]);
      expect(checks.overflow, `Overflow horizontal (${checks.scrollW} > ${checks.innerW})`).toBe(false);
      expect(checks.titles, `Debe haber exactamente 1 <title> en ${item.path}`).toBe(1);
      expect(checks.descriptions, `Debe haber exactamente 1 <meta name="description"> en ${item.path}`).toBe(1);
      if (item.expectH1) {
        expect(checks.visibleH1, `Debe existir al menos 1 <h1> visible en ${item.path}`).toBeGreaterThanOrEqual(1);
      }
      expect(checks.literalClassName, `Atributo literal classname en ${item.path}`).toBe(0);
      expect(checks.hashLinks, `Enlaces muertos href="#" en ${item.path}`).toBe(0);
      expect(checks.apiKeyWatermark, `Marca de agua API KEY REQUIRED en ${item.path}`).toBe(false);
    });
  }

  test('Ruta pública dinámica de detalle de receta existente (/recipes/<id>) responde 200 y carga limpia', async ({ page }) => {
    await page.goto('/recipes', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    let firstRecipeHref = await page
      .locator('a[href^="/recipes/"]')
      .first()
      .getAttribute('href')
      .catch(() => null);

    if (!firstRecipeHref) {
      const cardTitle = page.locator('main .grid > div h3').first();
      await expect(cardTitle).toBeVisible();
      const [popup] = await Promise.all([
        page.waitForEvent('popup'),
        cardTitle.click(),
      ]);
      firstRecipeHref = new URL(popup.url()).pathname;
      await popup.close();
    }
    expect(firstRecipeHref, 'Debe existir al menos un enlace a receta real en /recipes').toBeTruthy();

    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('googlesyndication')) consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const res = await page.goto(firstRecipeHref, { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);
    await page.waitForTimeout(1000);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  for (const item of AUTH_AND_SPECIAL_ROUTES) {
    test(`Ruta especial/auth ${item.path} responde según contrato`, async ({ page }) => {
      const response = await page.goto(item.path, { waitUntil: 'networkidle' });
      expect(response?.status(), `Status esperado para ${item.path}`).toBe(item.expectedStatus);
      if (item.expectedFinalPath) {
        expect(new URL(page.url()).pathname).toBe(item.expectedFinalPath);
      }
    });
  }

  for (const protectedPath of PROTECTED_ROUTES) {
    test(`Ruta protegida ${protectedPath} sin sesión redirige limpio sin 404`, async ({ page }) => {
      const response = await page.goto(protectedPath, { waitUntil: 'networkidle' });
      await page.waitForTimeout(2500);
      const finalPath = new URL(page.url()).pathname;
      const bodyText = await page.evaluate(() => document.body.innerText);
      expect(response?.status(), `Status de carga en ${protectedPath}`).toBeLessThan(400);
      expect(bodyText).not.toContain('Plato no disponible');
      if (finalPath === '/auth/login') {
        await expect(page.locator('main form input[type="email"]').first()).toBeVisible();
      }
    });
  }

  test('Home (/) hidrata sin errores bajo prefers-reduced-motion: reduce', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    expect(pageErrors, 'Errores de hidratación con reduced-motion').toEqual([]);
  });
});
