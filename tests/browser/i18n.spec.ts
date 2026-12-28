import { expect, test, type Page, type Route } from '@playwright/test';

// Sitio en portugués (spec-traduccion-pt): detección, selector en el menú, aviso de sección sin
// traducir y correcciones del equipo sin publicar. Supabase simulado: ninguna petición sale a la red.
// Lo que se lee en cada pantalla y sus anchos lo recorre tests/visual/anchos-zoom.spec.ts con
// ANCHOS_IDIOMA=pt-BR.

const base = 'https://hgocyrzhgohetfpzbmfs.supabase.co';
const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

type Correccion = { clave: string; texto: string; actualizada: string };

async function simular(page: Page, correcciones: Correccion[] | 'falla' = []) {
  const pedidas: URL[] = [];
  await page.route(`${base}/**`, (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/auth/v1/')) return json(route, {}, 401);
    if (url.pathname === '/rest/v1/traducciones') {
      pedidas.push(url);
      if (correcciones === 'falla') return json(route, { code: 'PGRST205', message: 'no existe' }, 404);
      const desde = Date.parse(url.searchParams.get('actualizada')!.replace(/^gt\./, ''));
      return json(route, correcciones.filter((fila) => Date.parse(fila.actualizada) > desde));
    }
    return json(route, []);
  });
  return pedidas;
}

const lang = (page: Page) => page.locator('html');
const entrar = (page: Page) => page.locator('main').getByRole('heading', { level: 1 });
const menu = (page: Page) => page.locator('.site-header .header-panel button');
const opcion = (page: Page, name: string) => page.getByRole('menuitemradio', { name });

test.describe('i18n: detección', () => {
  for (const [locale, idioma] of [['pt-BR', 'pt-BR'], ['pt-PT', 'pt-BR'], ['es-CO', 'es'], ['en-US', 'es']]) {
    test.describe(locale, () => {
      test.use({ locale });
      test(`un navegador en ${locale} entra en ${idioma}`, async ({ page }) => {
        const pedidas = await simular(page);
        await page.goto('/auth/login');
        await expect(lang(page)).toHaveAttribute('lang', idioma);
        await expect(page.getByLabel(idioma === 'es' ? 'Contraseña' : 'Senha', { exact: true })).toBeVisible();
        // En español no se pide nada de más.
        if (idioma === 'es') expect(pedidas).toHaveLength(0);
      });
    });
  }

  test.describe('preferencia', () => {
    test.use({ locale: 'pt-BR' });
    test('la elegida gana al navegador, también al recargar', async ({ page }) => {
      await simular(page);
      await page.goto('/auth/login');
      await expect(lang(page)).toHaveAttribute('lang', 'pt-BR');
      await menu(page).click();
      await opcion(page, 'Español').click();
      await expect(lang(page)).toHaveAttribute('lang', 'es');
      await expect(page.getByLabel('Contraseña', { exact: true })).toBeVisible();
      await page.reload();
      await expect(page.getByLabel('Contraseña', { exact: true })).toBeVisible();
      await expect(lang(page)).toHaveAttribute('lang', 'es');
    });
  });
});

test.describe('i18n: primer pintado', () => {
  test.use({ locale: 'pt-BR' });
  test('con los textos en camino no asoma el español', async ({ page }) => {
    await simular(page);
    await page.addInitScript(() => {
      const vistos: string[] = [];
      (window as any).__vistos = vistos;
      new MutationObserver(() => { const texto = document.body?.innerText ?? ''; if (texto.trim()) vistos.push(texto); })
        .observe(document, { childList: true, subtree: true, characterData: true });
    });
    await page.route('**/i18n/pt-BR.json*', async (route) => {
      await new Promise((listo) => setTimeout(listo, 1500));
      await route.continue();
    });
    await page.goto('/auth/login');
    await expect(page.getByLabel('Senha', { exact: true })).toBeVisible();
    const vistos: string[] = await page.evaluate(() => (window as any).__vistos);
    expect(vistos.length).toBeGreaterThan(0);
    expect(vistos.filter((texto) => /Contraseña|Olvidaste|Sugerir lanzamiento/.test(texto))).toEqual([]);
  });

  test('si los textos no llegan, el sitio abre en español', async ({ page }) => {
    await simular(page);
    await page.route('**/i18n/pt-BR.json*', (route) => route.abort());
    await page.goto('/auth/login');
    await expect(page.getByLabel('Contraseña', { exact: true })).toBeVisible();
    await expect(lang(page)).toHaveAttribute('lang', 'es');
  });
});

test.describe('i18n: selector en el menú', () => {
  for (const width of [390, 1440]) {
    test(`con ratón a ${width}: una fila al final, cada idioma en su lengua, y cambia sin recargar`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await simular(page);
      await page.goto('/auth/login');
      await page.evaluate(() => ((window as any).__misma = true));
      await menu(page).click();
      const grupo = page.getByRole('menu').getByRole('group', { name: 'Idioma' });
      await expect(grupo.getByRole('menuitemradio')).toHaveText(['Español', 'Português']);
      await expect(opcion(page, 'Español')).toHaveAttribute('aria-checked', 'true');
      await expect(opcion(page, 'Português')).toHaveAttribute('lang', 'pt-BR');
      await expect(page.getByRole('menu').getByText(/beta|automátic/i)).toHaveCount(0);
      const caja = (await opcion(page, 'Português').boundingBox())!;
      expect(caja.height).toBeGreaterThanOrEqual(44);
      expect(caja.x + caja.width).toBeLessThanOrEqual(width);
      const ultimo = (await page.getByRole('menuitem').last().boundingBox())!;
      expect(caja.y).toBeGreaterThanOrEqual(ultimo.y + ultimo.height);

      await opcion(page, 'Português').click();
      await expect(page.getByRole('menu')).toHaveCount(0);
      await expect(lang(page)).toHaveAttribute('lang', 'pt-BR');
      await expect(page.getByLabel('Senha', { exact: true })).toBeVisible();
      expect(await page.evaluate(() => (window as any).__misma)).toBe(true);
      await menu(page).click();
      await expect(opcion(page, 'Português')).toHaveAttribute('aria-checked', 'true');
    });
  }

  test('con teclado: la fila es una parada, ←/→ cambian de opción y el foco vuelve al menú', async ({ page }) => {
    await simular(page);
    await page.goto('/auth/login');
    await menu(page).focus();
    await page.keyboard.press('ArrowUp');
    await expect(opcion(page, 'Español')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(opcion(page, 'Português')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(opcion(page, 'Español')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    // Desde la opción sin marcar, ↑ sale de la fila.
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('menuitem').last()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(lang(page)).toHaveAttribute('lang', 'pt-BR');
    await expect(menu(page)).toBeFocused();
  });
});

test.describe('i18n: secciones sin traducir', () => {
  test.use({ locale: 'pt-BR' });
  const aviso = (page: Page) => page.getByRole('status').filter({ hasText: 'Esta seção ainda não está em português.' });

  test('sale una vez por sección y sesión, no mueve la página y la página sigue en español', async ({ page }) => {
    await simular(page);
    await page.goto('/manual');
    await expect(aviso(page)).toBeVisible();
    await expect(lang(page)).toHaveAttribute('lang', 'es');
    await expect(aviso(page)).toHaveAttribute('lang', 'pt-BR');
    const antes = (await entrar(page).boundingBox())!;
    const cabecero = (await page.locator('.site-header').boundingBox())!;
    expect((await aviso(page).locator('.aviso-idioma__caja').boundingBox())!.y).toBeGreaterThanOrEqual(cabecero.y + cabecero.height);
    await page.getByRole('button', { name: 'Fechar' }).click();
    await expect(aviso(page)).toHaveCount(0);
    expect((await entrar(page).boundingBox())!.y).toBe(antes.y);
    await page.reload();
    await expect(entrar(page)).toBeVisible();
    await page.waitForTimeout(400);
    await expect(aviso(page)).toHaveCount(0);
    await page.goto('/privacidad');
    await expect(aviso(page)).toBeVisible();
  });

  test('se va a los 6 s y espera mientras el puntero está encima', async ({ page }) => {
    await page.clock.install();
    await simular(page);
    await page.goto('/privacidad');
    await expect(aviso(page)).toBeVisible();
    await page.locator('.aviso-idioma__caja').hover();
    await page.clock.runFor(8000);
    await expect(aviso(page)).toBeVisible();
    await page.mouse.move(5, 500);
    await page.clock.runFor(5000);
    await expect(aviso(page)).toBeVisible();
    await page.clock.runFor(1500);
    await expect(aviso(page)).toHaveCount(0);
  });

  test('en una sección traducida no sale, y en español tampoco', async ({ page }) => {
    await simular(page);
    await page.goto('/auth/login');
    await expect(page.getByLabel('Senha', { exact: true })).toBeVisible();
    await expect(aviso(page)).toHaveCount(0);
    await page.evaluate(() => localStorage.setItem('discotica.idioma', 'es'));
    await page.goto('/manual');
    await expect(entrar(page)).toBeVisible();
    await page.waitForTimeout(400);
    await expect(aviso(page)).toHaveCount(0);
  });
});

test.describe('i18n: correcciones del equipo', () => {
  test.use({ locale: 'pt-BR' });
  const corregida = { clave: 'comun.contrasena', texto: 'Senha corrigida', actualizada: '2099-01-01T00:00:00+00:00' };

  test('llega sin publicar, se guarda y después solo se pide lo nuevo', async ({ page }) => {
    const pedidas = await simular(page, [corregida]);
    await page.goto('/auth/login');
    await expect(page.getByLabel('Senha corrigida', { exact: true })).toBeVisible();
    expect(pedidas[0].searchParams.get('idioma')).toBe('eq.pt-BR');
    await page.reload();
    await expect(page.getByLabel('Senha corrigida', { exact: true })).toBeVisible();
    await expect.poll(() => pedidas.length).toBe(2);
    expect(pedidas[1].searchParams.get('actualizada')).toBe('gt.2099-01-01T00:00:00+00:00');
  });

  test('sin las tablas, el sitio sigue con su copia', async ({ page }) => {
    const errores: string[] = [];
    page.on('pageerror', (error) => errores.push(error.message));
    const pedidas = await simular(page, 'falla');
    await page.goto('/auth/login');
    await expect(page.getByLabel('Senha', { exact: true })).toBeVisible();
    await expect.poll(() => pedidas.length).toBe(1);
    expect(errores).toEqual([]);
  });
});
