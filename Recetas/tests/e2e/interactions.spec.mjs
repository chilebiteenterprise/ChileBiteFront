import { test, expect } from '@playwright/test';

test.describe('Interacciones de Botones y Flujos de Usuario', () => {
  test('Home: Navbar login dropdown, Escape, Hero scroll y Footer', async ({ page, isMobile }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);

    if (isMobile) {
      const menuBtn = page.getByRole('button', { name: 'Menú móvil' });
      await expect(menuBtn).toBeVisible();
      await menuBtn.click();
      await expect(page.locator('nav a[href="/recipes"]').last()).toBeVisible();
      await menuBtn.click();
    } else {
      const userBtn = page.getByRole('button', { name: 'Menú de usuario' });
      await userBtn.click();
      const emailInput = page.locator('nav input[type="email"]').first();
      await expect(emailInput).toBeVisible();

      const togglePw = page.getByRole('button', { name: /Mostrar contraseña/i }).first();
      await togglePw.click();
      await expect(page.locator('nav input[name="password"]').first()).toHaveAttribute('type', 'text');

      await page.keyboard.press('Escape');
      await expect(emailInput).toBeHidden();
    }

    const scrollDownBtn = page.getByRole('button', { name: 'Desplazar hacia abajo' });
    await scrollDownBtn.click();
    await page.waitForTimeout(800);
    const yAfterDown = await page.evaluate(() => window.scrollY);
    expect(yAfterDown).toBeGreaterThan(100);

    const cookieDismiss = page.getByRole('button', { name: /Solo esenciales|Aceptar todas/i }).first();
    if (await cookieDismiss.isVisible().catch(() => false)) {
      await cookieDismiss.click();
      await page.waitForTimeout(200);
    }

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(400);
    const topBtn = page.getByRole('button', { name: 'Volver arriba' });
    await topBtn.scrollIntoViewIfNeeded();
    await topBtn.click();
    await expect
      .poll(() => page.evaluate(() => window.scrollY), { timeout: 4000 })
      .toBeLessThan(120);
  });

  test('Home: Toggle de tema claro aplica fondo claro real', async ({ page, isMobile }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);

    if (isMobile) {
      await page.getByRole('button', { name: 'Menú móvil' }).click();
    } else {
      await page.getByRole('button', { name: 'Menú de usuario' }).click();
    }

    const themeBtn = page.getByRole('button', { name: /Alternar modo oscuro/i }).first();
    await themeBtn.click();
    await page.waitForTimeout(300);

    const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    if (!isDark) {
      const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(bodyBg, 'En modo claro el body de Home no debe quedar fijo en #111317').not.toBe('rgb(17, 19, 23)');
    }
  });

  test('Recetas: buscador, limpieza, Select y detalle con porciones', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Flujo principal desktop para evitar ruido con drawer móvil');
    await page.goto('/recipes', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    const cards = page.locator('main .grid > div');
    const initialCount = await cards.count();
    expect(initialCount).toBeGreaterThan(0);

    const search = page.locator('#recipe-search-input');
    await search.fill('cazuela');
    await page.waitForTimeout(300);
    expect(await cards.count()).toBeLessThanOrEqual(initialCount);

    await page.getByRole('button', { name: 'Limpiar búsqueda' }).click();
    await page.waitForTimeout(300);
    expect(await cards.count()).toBe(initialCount);

    // Filtros multiselección con intersección AND y conteo facetado
    await page.getByRole('button', { name: 'Expandir filtros' }).click();
    await page.waitForTimeout(300);
    const filterTriggers = page.locator('aside button[aria-haspopup="listbox"]');
    await expect(filterTriggers).toHaveCount(3);

    await filterTriggers.nth(2).click();
    await page.locator('[role="option"]').filter({ hasText: 'Aderezos untables' }).first().click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);

    await filterTriggers.nth(1).click();
    const sinGlutenOpt = page.locator('[role="option"]').filter({ hasText: 'Sin Gluten' }).first();
    await expect(sinGlutenOpt).toContainText('1');
    await sinGlutenOpt.click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);

    await expect(cards).toHaveCount(1);

    await page.getByRole('button', { name: 'Limpiar filtros' }).click();
    await page.waitForTimeout(300);
    expect(await cards.count()).toBe(initialCount);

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
    expect(firstRecipeHref).toBeTruthy();

    await page.goto(firstRecipeHref, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    await page.getByRole('button', { name: /Ingredientes/i }).click();
    const plusBtn = page.getByRole('button', { name: 'Sumar porción' });
    const minusBtn = page.getByRole('button', { name: 'Restar porción' });
    await expect(plusBtn).toBeVisible();
    await plusBtn.click();
    await minusBtn.click();

    await page.getByRole('button', { name: /Añadir a favoritos/i }).click();
    await expect(page.getByText(/Inicia sesión para dar me gusta/i)).toBeVisible();
  });

  test('Calculadora: buscar ingrediente, añadir y recalcular calorías', async ({ page }) => {
    await page.goto('/calculadora', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    const search = page.locator('#macro-ingredient-search');
    await search.fill('pollo');
    await page.waitForTimeout(400);

    const firstSuggestion = search.locator('..').locator('li').first();
    await firstSuggestion.dispatchEvent('mousedown');
    await page.getByRole('button', { name: 'Agregar ingrediente al plato' }).click();
    await page.waitForTimeout(300);

    const kcalText = await page.evaluate(() => document.body.innerText.match(/ENERGÍA TOTAL\s*\n\s*(\d+)\s*kcal/i)?.[1] || '0');
    expect(Number(kcalText)).toBeGreaterThan(0);

    await page.locator('button[aria-label^="Aumentar cantidad de"]').first().click();
    await page.waitForTimeout(200);
    const kcalAfter = await page.evaluate(() => document.body.innerText.match(/ENERGÍA TOTAL\s*\n\s*(\d+)\s*kcal/i)?.[1] || '0');
    expect(Number(kcalAfter)).toBeGreaterThan(Number(kcalText));

    const copilotLoginLink = page.locator('a[href="/auth/login"]').first();
    if ((await copilotLoginLink.count()) > 0) {
      const loginRes = await page.request.get('/auth/login');
      expect(loginRes.status(), 'Enlace /auth/login de Copilot debe responder HTTP 200').toBe(200);
    }
  });

  test('Marketplace: filtros, búsqueda, canvas de mapa y detalle', async ({ page }) => {
    await page.goto('/marketplace', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    const localeLinks = page.locator('main a[href^="/marketplace/"]');
    const initialCount = await localeLinks.count();
    expect(initialCount).toBeGreaterThan(0);
    expect(await page.locator('.maplibregl-canvas').count()).toBeGreaterThan(0);

    const search = page.locator('main input[type="text"], main input[type="search"]').first();
    await search.fill('feria');
    await page.waitForTimeout(400);
    expect(await localeLinks.count()).toBeLessThanOrEqual(initialCount);
  });

  test('Auth forgot-password muestra formulario y 404 cloche anima partículas', async ({ page }) => {
    await page.goto('/auth/forgot-password', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const bodyText = await page.evaluate(() => document.body.innerText);
    expect(bodyText, '/auth/forgot-password no debe mostrar error de enlace inválido al entrar').not.toContain('Enlace Inválido');

    await page.goto('/ruta-inexistente-404', { waitUntil: 'networkidle' });
    const dome = page.locator('#cloche-dome');
    await dome.dispatchEvent('click');
    expect(await page.locator('.aroma-particle').count()).toBeGreaterThan(0);
  });
});
