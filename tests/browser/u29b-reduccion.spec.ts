import { expect, test, type Page } from '@playwright/test';

// Franja con bienvenida o nota beta: el scroll no la cambia (hasta 2026-12-23 la
// reducía y el buscador se escapaba del cursor) y el primer criterio de búsqueda
// la pasa a la banda de 120, sin título y con el campo en su sitio. Lo que NO
// cambia: el historial, la sesión de la bienvenida y la paginación (U18 H15, E12,
// E17, E19).

const betaEnabled = process.env.VITE_BETA_INVITATION_ENABLED === 'true';

const rows = Array.from({ length: 36 }, (_, index) => ({
  id: `29292929-2929-4929-8929-${String(index + 1).padStart(12, '0')}`,
  slug: `release-u29b-${index + 1}`,
  title: `Release U29b ${index + 1}`,
  release_date: `2026-${String((index % 9) + 1).padStart(2, '0')}-15`,
  type: index % 2 ? 'EP' : 'Álbum',
  label: 'Sello U29b', review: '', experimental: 2, denso: 3, sintetico: 1, bailable: 4, rapido: 2,
  artists: [`Artista U29b ${index + 1}`],
  primary_artists: [{ id: `artist-u29b-${index + 1}`, slug: `artista-u29b-${index + 1}`, name: `Artista U29b ${index + 1}`, position: 0 }],
  collaborators: [], credit_quality: 'verified', genres: ['Electro'], countries: ['Colombia'], buy_link: '', cover: ''
}));

test.beforeEach(async ({ page }) => {
  await page.route('**/rest/v1/catalog_releases**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'content-range': `0-${rows.length - 1}/${rows.length}` },
    body: JSON.stringify(rows)
  }));
  await page.route('**/rest/v1/rpc/resolve_release_slug', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
});

const box = (page: Page, selector: string) => page.locator(selector).first().evaluate((node) => {
  const rect = node.getBoundingClientRect();
  return { top: Math.round(rect.top), bottom: Math.round(rect.bottom), height: Math.round(rect.height), width: Math.round(rect.width) };
});

// Un scroll de usuario (rueda), no `scrollTo`.
const wheel = async (page: Page, dy: number) => {
  await page.mouse.move(700, 600);
  await page.mouse.wheel(0, dy);
};
const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
const franjaForma = (page: Page) => page.locator('.franja').getAttribute('data-franja');
const settled = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => null))).then(() => true));

// Cuenta lo que la página escribe en el scroll.
const spyScrollWrites = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { __scrollWrites: string[] };
  w.__scrollWrites = [];
  for (const name of ['scrollTo', 'scrollBy', 'scroll'] as const) {
    const original = window[name].bind(window);
    (window as unknown as Record<string, unknown>)[name] = (...args: unknown[]) => {
      w.__scrollWrites.push(/sveltejs\/kit/.test(new Error().stack ?? '') ? `${name}:kit` : name);
      return (original as (...a: unknown[]) => void)(...args);
    };
  }
  const intoView = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (...args: []) {
    w.__scrollWrites.push('scrollIntoView');
    return intoView.apply(this, args);
  };
});
const scrollWrites = (page: Page) => page.evaluate(() => (window as unknown as { __scrollWrites: string[] }).__scrollWrites);

test.describe('desktop 1440', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  const abrirInicio = async (page: Page) => {
    await page.goto('/');
    await expect(page.locator('[data-welcome-banner]')).toBeVisible();
    await expect(page.locator('.card--grid').first()).toBeVisible();
  };
  const elegirGenero = async (page: Page) => {
    await page.getByRole('combobox', { name: /Buscar por país/ }).click();
    const campo = page.locator('.filtros-caja .cloud-campo').filter({ hasText: 'Género' });
    await campo.locator('summary').click();
    await campo.getByRole('button', { name: 'Electro', exact: true }).click();
  };

  test('el scroll no toca la franja ni el buscador: bajan y suben con la página', async ({ page }) => {
    await abrirInicio(page);
    const docTop = (selector: string) => page.locator(selector).first().evaluate((node) => Math.round(node.getBoundingClientRect().top + window.scrollY));
    const antes = { campo: await docTop('.home-search__field'), grilla: await docTop('.resultados__grid') };
    for (const salto of [30, 200, 600, -500, -3000, 300]) {
      await wheel(page, salto);
      await page.waitForTimeout(200);
      expect(await franjaForma(page)).toBe('bienvenida');
      expect(await docTop('.home-search__field')).toBe(antes.campo);
      expect(await docTop('.resultados__grid')).toBe(antes.grilla);
    }
  });

  test('el primer criterio oculta la bienvenida y el título; al quitarlo vuelve el título, no la bienvenida', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrirInicio(page);
    await page.locator('canvas.ui-campo-pulso').evaluate((node) => { (node as unknown as { __mismo: boolean }).__mismo = true; });
    const sesion = await page.evaluate(() => JSON.stringify(Object.entries(sessionStorage).sort()));
    await elegirGenero(page);

    await expect(page.locator('.franja')).toHaveAttribute('data-franja', 'reducida');
    expect((await box(page, '.franja')).height).toBe(120);
    await expect(page.locator('[data-welcome-banner]')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Cerrar bienvenida' })).toHaveCount(0);
    expect(await page.evaluate(() => JSON.stringify(Object.entries(sessionStorage).sort()))).toBe(sesion);
    // El título no se ve ni ocupa, pero sigue siendo el h1 de la página.
    const titulo = page.locator('.home-search__titulo');
    await expect(titulo).toHaveCSS('opacity', '0');
    expect((await box(page, '.home-search__titulo')).width).toBe(0);
    await expect(page.locator('h1:not([data-welcome-banner] h1)')).toHaveText('Explora la biblioteca');
    // El campo de pulso no se remontó.
    expect(await page.locator('canvas.ui-campo-pulso').evaluate((node) => (node as unknown as { __mismo?: boolean }).__mismo === true)).toBe(true);

    await page.locator('.home-search__row').getByRole('button', { name: /^Quitar/ }).click();
    await expect(titulo).toHaveCSS('opacity', '1');
    expect(await franjaForma(page)).toBe('reducida');
  });

  test('con movimiento: nada salta al elegir y no queda ninguna animación', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await abrirInicio(page);
    await page.getByRole('combobox', { name: /Buscar por país/ }).click();
    const campo = page.locator('.filtros-caja .cloud-campo').filter({ hasText: 'Género' });
    await campo.locator('summary').click();
    await settled(page);
    await page.evaluate(() => {
      const muestras: Array<{ grilla: number; panel: number; campo: number }> = [];
      (window as unknown as { __muestras: unknown }).__muestras = muestras;
      const top = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().top + window.scrollY;
      const tick = () => {
        muestras.push({ grilla: top('.resultados__grid'), panel: top('.filtros-wrap'), campo: top('.home-search__field') });
        if (muestras.length < 90) requestAnimationFrame(tick);
      };
      tick();
    });
    await campo.getByRole('button', { name: 'Electro', exact: true }).click();
    await expect(page.locator('.franja')).toHaveAttribute('data-franja', 'reducida');
    await expect.poll(() => page.evaluate(() => (window as unknown as { __muestras: unknown[] }).__muestras.length)).toBe(90);
    const muestras = await page.evaluate(() => (window as unknown as { __muestras: Array<Record<string, number>> }).__muestras);
    for (const clave of ['grilla', 'panel', 'campo']) {
      const serie = muestras.map((muestra) => muestra[clave]);
      expect(serie[0] - serie.at(-1)!, clave).toBeGreaterThan(300);
      // Siempre hacia arriba: ni rebote ni salto de partida hacia abajo.
      expect(serie.filter((y, i) => i > 0 && y > serie[i - 1] + 1), `${clave}: ${serie.map(Math.round).join(' ')}`).toEqual([]);
      // Pasa por el medio: es un recorrido, no un corte.
      expect(serie.some((y) => y < serie[0] - 60 && y > serie.at(-1)! + 60), clave).toBe(true);
    }
    await settled(page);
    expect(await page.locator('.franja__campo').evaluate((node) => (node as HTMLElement).style.height)).not.toBe('auto');
    expect((await box(page, '.franja')).height).toBe(120);
  });

  test('el campo ocupa la fila y cede a las chips solo lo que miden, sin saltos ni desborde', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await abrirInicio(page);
    const fila = await box(page, '.home-search__row');
    expect((await box(page, '.home-search__field')).width).toBe(fila.width);
    await page.evaluate(() => {
      const w = window as unknown as { __anchos: number[]; __desborde: boolean };
      w.__anchos = []; w.__desborde = false;
      const tick = () => {
        w.__anchos.push(document.querySelector('.home-search__field')!.getBoundingClientRect().width);
        w.__desborde ||= document.documentElement.scrollWidth > window.innerWidth;
        requestAnimationFrame(tick);
      };
      tick();
    });
    // Abrir y elegir solo lo encogen: primero le cede sitio a la × y después a la chip.
    await elegirGenero(page);
    await settled(page);
    const { anchos, desborde } = await page.evaluate(() => {
      const w = window as unknown as { __anchos: number[]; __desborde: boolean };
      return { anchos: w.__anchos, desborde: w.__desborde };
    });
    expect(desborde).toBe(false);
    expect(anchos.filter((ancho, i) => i > 0 && ancho > anchos[i - 1] + 1)).toEqual([]);
    expect(new Set(anchos.map(Math.round)).size).toBeGreaterThan(6);
    await page.getByRole('button', { name: 'Cerrar búsqueda' }).click();
    await settled(page);
    const campo = (await page.locator('.home-search__field').boundingBox())!;
    const chip = (await page.locator('.home-search .chip-activo').first().boundingBox())!;
    expect(chip.x).toBeGreaterThanOrEqual(campo.x + campo.width);
    expect(Math.abs(chip.x + chip.width - (campo.x + fila.width))).toBeLessThanOrEqual(1);
    // Una chip corta deja el campo casi entero: solo cede su ancho y la separación.
    expect(Math.abs(campo.width - (fila.width - chip.width - 24))).toBeLessThanOrEqual(1);
    // Con el panel abierto medía 60 menos, los de la ×.
    expect(Math.abs(campo.width - anchos.at(-1)! - 60)).toBeLessThanOrEqual(1);

    // Al quitarla, título y campo recuperan toda la fila.
    await page.locator('.home-search__row').getByRole('button', { name: /^Quitar/ }).click();
    await expect.poll(async () => (await box(page, '.home-search__linea')).width).toBe(fila.width);
  });

  for (const lugar of ['superior', 'inferior'] as const) {
    test(`la paginación ${lugar} aterriza con la grilla bajo la reserva del cabecero, sin tocar la franja`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await spyScrollWrites(page);
      await abrirInicio(page);
      const margen = await page.locator('.resultados__grid').evaluate((node) => parseFloat(getComputedStyle(node).scrollMarginTop));
      await page.getByRole('navigation', { name: `Paginación ${lugar} de resultados` }).getByRole('button', { name: 'Página siguiente' }).click();
      await expect(page).toHaveURL(/[?&]p=2/);
      await expect.poll(async () => {
        const grid = await box(page, '.resultados__grid');
        const header = await box(page, 'header.site-header');
        return Math.abs(grid.top - (header.height + margen)) <= 1;
      }, { timeout: 5000 }).toBe(true);
      expect(await franjaForma(page)).toBe('bienvenida');
      expect((await scrollWrites(page)).filter((name) => !name.endsWith(':kit'))).toEqual(['scrollIntoView']);
    });
  }

  test('por un enlace con filtros no hay bienvenida ni título en ningún momento', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?pais=Colombia', { waitUntil: 'commit' });
    await expect(page.locator('.home-search__titulo')).toHaveCSS('opacity', '0');
    await expect(page.locator('.card--grid').first()).toBeVisible();
    expect(await franjaForma(page)).toBe('reducida');
    await expect(page.locator('.home-search__titulo')).toHaveCSS('opacity', '0');
  });
});

test.describe('beta con flag activo', () => {
  test.skip(!betaEnabled, 'Estas comprobaciones requieren VITE_BETA_INVITATION_ENABLED=true.');
  test.use({ viewport: { width: 1440, height: 900 } });

  test('la nota beta se lee aunque el enlace traiga filtros; un criterio nuevo la oculta sin limpiar la URL', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?beta=1&nombre=Laura&pais=Colombia');
    await expect(page.locator('[data-beta-invitation]')).toBeVisible();
    await expect(page.locator('.card--grid').first()).toBeVisible();
    await wheel(page, 300);
    await page.waitForTimeout(200);
    expect(await franjaForma(page)).toBe('beta');

    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('combobox', { name: /Buscar por país/ }).fill('zeta');
    await page.keyboard.press('Enter');
    await expect(page.locator('.franja')).toHaveAttribute('data-franja', 'reducida');
    await expect(page.locator('[data-beta-invitation]')).toBeHidden();
    expect(page.url()).toContain('beta=1');
    expect(page.url()).toContain('nombre=Laura');
  });
});

test.describe('móvil 390', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('el scroll no cambia la bienvenida; un criterio la oculta', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('[data-welcome-banner]')).toBeVisible();
    await expect(page.locator('.card--grid').first()).toBeVisible();
    const alto = (await box(page, '.franja')).height;
    await page.evaluate(() => window.scrollTo(0, 400));
    await page.waitForTimeout(200);
    await page.evaluate(() => window.scrollTo(0, 0));
    expect(await franjaForma(page)).toBe('bienvenida');
    expect((await box(page, '.franja')).height).toBe(alto);

    const campo = page.locator('.mobile-search-row').getByRole('combobox');
    await campo.fill('zeta');
    await campo.press('Enter');
    await expect(page.locator('.home-search .chip-activo')).toHaveCount(1);
    await expect(page.locator('.franja')).toBeHidden();
  });
});
