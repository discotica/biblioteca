import { expect, test, type Page, type Route } from '@playwright/test';

// Traducciones del Estudio (I7). Supabase simulado con la vista y la tabla; los permisos los prueba
// tests/sql/i18n-verify.sql.

const project = 'hgocyrzhgohetfpzbmfs';
const base = `https://${project}.supabase.co`;
type Role = 'colaborador' | 'admin';
type Row = {
  clave: string; superficie: string; texto_es: string; hash: string; idioma: string; texto: string | null;
  texto_es_fuente: string | null; propuesta: string | null; actualizada: string | null; estado: string;
};
const row = (clave: string, texto_es: string, texto: string | null, estado: string, over: Partial<Row> = {}): Row => ({
  clave, superficie: clave.split('.')[0], texto_es, hash: 'aaaaaaaaaaaa', idioma: 'pt-BR', texto, texto_es_fuente: texto_es,
  propuesta: null, actualizada: texto === null ? null : '2026-12-23T00:00:00+00:00', estado, ...over
});
const seed = (): Row[] => [
  row('catalogo.verMas', 'Ver {n} más', 'Ver mais {n}', 'maquina'),
  row('comun.cerrar', 'Cerrar', 'Fechar', 'revisada'),
  row('ficha.entrar', 'Entrar', 'Iniciar uma sessão', 'maquina'),
  row('ficha.sello', 'Sello discográfico', 'Selo', 'desactualizada', { texto_es_fuente: 'Sello', propuesta: 'Selo fonográfico' }),
  row('genero.trip-hop', 'Trip Hop', 'Trip Hop', 'maquina')
];

const json = (route: Route, body: unknown, status = 200, headers = {}) =>
  route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) });

async function mock(page: Page, role: Role, { rows = seed(), write }: { rows?: Row[]; write?: () => { status: number; body: unknown } } = {}) {
  const writes: any[] = [];
  const id = role === 'admin' ? 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3' : 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const user = { id, aud: 'authenticated', role: 'authenticated', email: `${role}@example.test`, app_metadata: {}, user_metadata: { username: role }, created_at: '2026-09-17T00:00:00Z' };
  const session = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, role: 'authenticated', exp })}.signature`, refresh_token: 'fixture', expires_in: 3600, expires_at: exp, token_type: 'bearer', user };
  await page.context().addCookies([{ name: `sb-${project}-auth-token`, value: `base64-${b64(session)}`, domain: '127.0.0.1', path: '/', httpOnly: false, secure: false, sameSite: 'Lax' }]);
  await page.route(`${base}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const eq = (name: string) => url.searchParams.get(name)?.replace(/^eq\./, '');
    if (url.pathname.startsWith('/auth/v1/')) return json(route, user);
    if (url.pathname === '/rest/v1/profiles') return json(route, [{ role }]);
    if (url.pathname === '/rest/v1/traducciones_estudio') {
      const found = rows.filter((entry) => !eq('estado') || entry.estado === eq('estado'));
      return json(route, request.method() === 'HEAD' ? '' : found, 200, { 'content-range': `0-${Math.max(0, found.length - 1)}/${found.length}`, 'access-control-expose-headers': 'content-range' });
    }
    if (url.pathname === '/rest/v1/traducciones') {
      const body = request.postDataJSON();
      writes.push({ method: request.method(), clave: eq('clave'), actualizada: eq('actualizada'), body });
      const custom = write?.();
      if (custom) return json(route, custom.body, custom.status);
      const entry = rows.find((candidate) => candidate.clave === (eq('clave') ?? body.clave))!;
      Object.assign(entry, { texto: body.texto, estado: 'revisada', texto_es_fuente: entry.texto_es, propuesta: null, actualizada: '2026-12-24T00:00:00+00:00' });
      return json(route, [{ actualizada: entry.actualizada }]);
    }
    return json(route, []);
  });
  return writes;
}

const fila = (page: Page, clave: string) => page.locator(`[data-traduccion="${clave}"]`);
const abrir = async (page: Page, search = '') => {
  await page.goto(`/estudio/traducciones${search}`);
  await expect(page.locator('.trad__table')).toBeVisible();
};

test.describe('Traducciones del Estudio', () => {
  test('solo admin: el colaborador no ve la sección ni carga la lista', async ({ page }) => {
    await mock(page, 'colaborador');
    await page.goto('/estudio/traducciones');
    await expect(page.getByText('Esta sección es solo para administración')).toBeVisible();
    await expect(page.getByRole('link', { name: /Traducciones/ })).toHaveCount(0);
    await expect(page.locator('.trad')).toHaveCount(0);
  });

  test('lista por secciones; la barra cuenta solo las desactualizadas', async ({ page }) => {
    await mock(page, 'admin');
    await abrir(page);
    await expect(page.locator('.trad__group')).toHaveText(['Catálogo y buscador', 'Ficha del lanzamiento', 'Géneros', 'Textos comunes']);
    await expect(page.locator('.l-tool').getByRole('link', { name: /Traducciones/ })).toContainText('1');
    const sello = fila(page, 'ficha.sello');
    await expect(sello.locator('del')).toHaveText('Sello');
    await expect(sello.locator('.col-es span')).toHaveText('Sello discográfico');
    await expect(sello).toContainText('Desactualizada');
    await expect(fila(page, 'ficha.entrar')).toContainText('200 % más largo que el español');
    await expect(fila(page, 'comun.cerrar').getByRole('button', { name: /Marcar revisada/ })).toHaveCount(0);
  });

  test('editar en la fila: guarda como revisada con el español vigente y devuelve el foco', async ({ page }) => {
    const writes = await mock(page, 'admin');
    await abrir(page);
    const verMas = fila(page, 'catalogo.verMas');
    await verMas.getByRole('button', { name: /Editar/ }).click();
    const campo = verMas.getByRole('textbox');
    await expect(campo).toBeFocused();
    // Sin el hueco no se envía nada.
    await campo.fill('Ver mais');
    await verMas.getByRole('button', { name: 'Guardar' }).click();
    await expect(verMas).toContainText('Conserva tal cual lo que va entre llaves: {n}.');
    expect(writes).toHaveLength(0);
    await campo.fill('Mais {n}');
    await page.keyboard.press('ControlOrMeta+Enter');
    await expect(verMas).toContainText('Revisada');
    await expect(verMas.getByRole('button', { name: /Editar/ })).toBeFocused();
    expect(writes).toEqual([{
      method: 'PATCH', clave: 'catalogo.verMas', actualizada: '2026-12-23T00:00:00+00:00',
      body: { texto: 'Mais {n}', estado: 'revisada', hash_fuente: 'aaaaaaaaaaaa', texto_es_fuente: 'Ver {n} más', propuesta: null }
    }]);
  });

  test('Escape cancela; «Usar» y «Marcar revisada» guardan; la barra se actualiza', async ({ page }) => {
    const writes = await mock(page, 'admin');
    await abrir(page);
    const sello = fila(page, 'ficha.sello');
    await sello.getByRole('button', { name: /Editar/ }).click();
    await sello.getByRole('textbox').fill('Otra cosa');
    await page.keyboard.press('Escape');
    await expect(sello.getByRole('textbox')).toHaveCount(0);
    await expect(sello.getByRole('button', { name: /Editar/ })).toBeFocused();
    expect(writes).toHaveLength(0);
    await sello.getByRole('button', { name: /Usar la propuesta/ }).click();
    await expect(sello).toContainText('Selo fonográfico');
    await expect(sello.locator('del')).toHaveCount(0);
    await expect(page.locator('.l-tool').getByRole('link', { name: 'Traducciones', exact: true })).toBeVisible();
    await fila(page, 'genero.trip-hop').getByRole('button', { name: /Marcar revisada/ }).click();
    await expect(fila(page, 'genero.trip-hop')).toContainText('Revisada');
    expect(writes.map((write) => write.body.texto)).toEqual(['Selo fonográfico', 'Trip Hop']);
  });

  test('buscar, filtrar por estado y por sección quedan en la URL', async ({ page }) => {
    await mock(page, 'admin');
    await abrir(page);
    await page.getByRole('radio', { name: 'Desactualizadas' }).check();
    await expect(page).toHaveURL(/estado=desactualizadas/);
    await expect(page.locator('[data-traduccion]')).toHaveCount(1);
    await page.getByRole('radio', { name: 'Todas' }).check();
    await page.getByLabel('Sección').selectOption({ label: 'Géneros' });
    await expect(page).toHaveURL(/superficie=genero/);
    await expect(page.locator('[data-traduccion]')).toHaveCount(1);
    await page.getByRole('searchbox').fill('nada de esto');
    await expect(page.getByText('Sin resultados')).toBeVisible();
    await page.getByRole('button', { name: 'Quitar filtros' }).click();
    await expect(page.locator('[data-traduccion]')).toHaveCount(5);
    await expect(page).toHaveURL(/\/estudio\/traducciones$/);
  });

  test('una que falta se añade; un cambio ajeno se avisa sin perder lo escrito', async ({ page }) => {
    let conflicto = false;
    const writes = await mock(page, 'admin', {
      rows: [row('comun.nuevo', 'Nuevo', null, 'falta'), row('comun.cerrar', 'Cerrar', 'Fechar', 'maquina')],
      write: () => (conflicto ? { status: 200, body: [] } : (undefined as never))
    });
    await abrir(page);
    await fila(page, 'comun.nuevo').getByRole('button', { name: /Sin traducir/ }).click();
    await fila(page, 'comun.nuevo').getByRole('textbox').fill('Novo');
    await fila(page, 'comun.nuevo').getByRole('button', { name: 'Guardar' }).click();
    await expect(fila(page, 'comun.nuevo')).toContainText('Revisada');
    expect(writes[0].method).toBe('POST');
    expect(writes[0].body).toMatchObject({ clave: 'comun.nuevo', idioma: 'pt-BR', texto: 'Novo' });
    conflicto = true;
    await fila(page, 'comun.cerrar').getByRole('button', { name: /Editar/ }).click();
    await fila(page, 'comun.cerrar').getByRole('textbox').fill('Encerrar');
    await fila(page, 'comun.cerrar').getByRole('button', { name: 'Guardar' }).click();
    await expect(fila(page, 'comun.cerrar')).toContainText('Alguien cambió esta traducción');
    await expect(fila(page, 'comun.cerrar').getByRole('textbox')).toHaveValue('Encerrar');
  });

  for (const width of [390, 1024, 1440]) {
    test(`a ${width} nada se sale del ancho`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await mock(page, 'admin');
      await abrir(page);
      await fila(page, 'ficha.sello').getByRole('button', { name: /Editar/ }).click();
      const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
      expect(scroll).toBeLessThanOrEqual(client);
      if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/trad-${width}.png` });
    });
  }
});
