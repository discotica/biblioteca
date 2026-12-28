import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { es } from '../src/lib/i18n/es.ts';
import { idiomaActual, idiomaDeRuta, nombreGenero, nombreSello, num, resolverIdioma, seccionSinTraducir, t, tPartes, usarIdioma } from '../src/lib/i18n/index.ts';
import { claveGenero, clavePais, porNombreVisible, nombrePais } from '../src/lib/i18n/diccionario.ts';
import { copiaDe, filasFuente, hashTexto, opciones, planFuente, planTraduccion, problemaDe } from '../scripts/i18n-comun.mjs';
import {
  describeTranslationError, filterTranslations, groupBySurface, lengthExcess, sortTranslations, translationFilterFromSlug,
  translationFilterOptions, translationsHref, withSourceEdges
} from '../src/lib/domain/translationsStudio.ts';

// Traducción de la interfaz (spec-traduccion-pt): detección, respaldo, copia horneada, el plan del
// script de traducción y las reglas de /estudio/traducciones.

const copia = JSON.parse(readFileSync(new URL('../src/lib/i18n/pt-BR.json', import.meta.url), 'utf8'));
afterEach(() => usarIdioma('es'));

test('detección: la preferencia gana; si no, el primer idioma conocido del navegador', () => {
  assert.equal(resolverIdioma(null, ['pt-BR', 'en']), 'pt-BR');
  assert.equal(resolverIdioma(null, ['pt-PT']), 'pt-BR');
  assert.equal(resolverIdioma(null, ['pt']), 'pt-BR');
  assert.equal(resolverIdioma(null, ['es-CO', 'pt-BR']), 'es');
  assert.equal(resolverIdioma(null, ['en-US', 'pt-BR']), 'pt-BR');
  assert.equal(resolverIdioma(null, ['en-US']), 'es');
  assert.equal(resolverIdioma(null, []), 'es');
  assert.equal(resolverIdioma('es', ['pt-BR']), 'es');
  assert.equal(resolverIdioma('pt-BR', ['es-CO']), 'pt-BR');
  assert.equal(resolverIdioma('fr', ['pt-BR']), 'pt-BR');
});

test('las secciones sin traducir se pintan en español; /editorial y /admin son del Estudio', () => {
  for (const ruta of ['/estudio', '/estudio/catalogo', '/editorial', '/admin/catalogo', '/manual', '/privacidad']) assert.equal(idiomaDeRuta(ruta, 'pt-BR'), 'es', ruta);
  for (const ruta of ['/', '/sugerir', '/auth/login', '/perfil/estudio', '/manuales']) assert.equal(idiomaDeRuta(ruta, 'pt-BR'), 'pt-BR', ruta);
  assert.equal(seccionSinTraducir('/editorial'), 'estudio');
  assert.equal(seccionSinTraducir('/constructor'), null);
});

test('cada texto sale en los dos idiomas y ninguno devuelve la clave', () => {
  for (const idioma of ['es', 'pt-BR']) {
    usarIdioma(idioma, copia.textos);
    for (const clave of Object.keys(es)) {
      const [base, plural] = clave.split('#');
      const texto = plural ? t(base, { n: plural === 'one' ? 1 : 2 }) : t(clave);
      assert.ok(texto && texto !== clave && texto !== base, `${idioma}: ${clave}`);
    }
  }
});

test('la copia horneada tiene todos los textos, con los mismos huecos y espacios', () => {
  for (const [clave, texto] of Object.entries(es)) assert.equal(problemaDe(texto, copia.textos[clave]), null, clave);
  assert.ok(!Number.isNaN(Date.parse(copia.actualizada)));
});

test('las claves de es.ts están en el código, y el código no pide otras', () => {
  const raiz = new URL('../src/', import.meta.url);
  const codigo = readdirSync(raiz, { recursive: true })
    .filter((ruta) => /\.(svelte|ts)$/.test(ruta) && !ruta.endsWith('i18n/es.ts'))
    .map((ruta) => readFileSync(new URL(ruta, raiz), 'utf8'))
    .join('\n');
  const usadas = new Set([...codigo.matchAll(/['"`]([a-z][A-Za-z0-9]*\.[A-Za-z0-9]+)['"`]/g)].map(([, clave]) => clave));
  const bases = [...new Set(Object.keys(es).map((clave) => clave.split('#')[0]))];
  assert.deepEqual(bases.filter((clave) => !usadas.has(clave)), []);
});

test('correcciones sobre la copia, copia sobre el español', () => {
  usarIdioma('pt-BR', { 'comun.cerrar': 'Fechar' }, { 'comun.cerrar': 'Fechar já' });
  assert.equal(t('comun.cerrar'), 'Fechar já');
  usarIdioma('pt-BR', { 'comun.cerrar': 'Fechar' });
  assert.equal(t('comun.cerrar'), 'Fechar');
  usarIdioma('pt-BR', {});
  assert.equal(t('comun.cerrar'), es['comun.cerrar']);
  usarIdioma('es', { 'comun.cerrar': 'Fechar' }, { 'comun.cerrar': 'Fechar já' });
  assert.equal(t('comun.cerrar'), es['comun.cerrar']);
  assert.equal(idiomaActual(), 'es');
});

test('números, huecos y nombres del catálogo', () => {
  usarIdioma('pt-BR', copia.textos);
  assert.equal(num(3505), '3.505');
  assert.equal(nombrePais('Brasil'), 'Brasil');
  assert.equal(nombrePais('México'), 'México');
  assert.equal(nombrePais('Uruguay'), 'Uruguai');
  assert.equal(nombreSello('Independiente'), 'Independente');
  assert.equal(nombreSello('Discos Éter'), 'Discos Éter');
  assert.equal(nombreGenero('Un género nuevo'), 'Un género nuevo');
  assert.deepEqual(porNombreVisible(['Uruguay', 'Brasil'], nombrePais), ['Brasil', 'Uruguay']);
  assert.deepEqual(tPartes('confirmar.enviamosEnlace', 'correo'), ['Enviamos um link para ', ' para confirmar sua conta.']);
});

test('fuente: textos del código más diccionarios, una fila por clave, con hash de 12', () => {
  const filas = filasFuente({ generos: ['Trip Hop', 'trip-hop'], paises: ['Perú'] });
  assert.equal(filas.length, Object.keys(es).length + 2);
  assert.deepEqual(filas.find((f) => f.clave === claveGenero('Trip Hop')), { clave: 'genero.trip-hop', texto_es: 'Trip Hop', hash: hashTexto('Trip Hop'), superficie: 'genero' });
  assert.equal(clavePais('Perú'), 'pais.peru');
  assert.match(hashTexto('x'), /^[0-9a-f]{12}$/);
});

test('plan de la fuente: sube lo nuevo y lo cambiado, y dice lo que sobra', () => {
  const f = (clave, texto_es) => ({ clave, texto_es, hash: hashTexto(texto_es), superficie: 'a' });
  const plan = planFuente([f('a.uno', 'Uno'), f('a.dos', 'Dos!'), f('a.tres', 'Tres')], [f('a.uno', 'Uno'), f('a.dos', 'Dos'), f('a.viejo', 'Viejo')]);
  assert.deepEqual(plan.subir.map((x) => x.clave), ['a.dos', 'a.tres']);
  assert.deepEqual(plan.sobran, ['a.viejo']);
});

test('plan de traducción: nunca toca una revisada vigente; la desactualizada recibe propuesta', () => {
  const fuente = ['nueva', 'vigente', 'maquinaVieja', 'revisadaVieja', 'conPropuesta'].map((n) => ({ clave: `a.${n}`, texto_es: n, hash: hashTexto(n), superficie: 'a' }));
  const fila = (n, estado, vigente, propuesta = null) => ({ clave: `a.${n}`, texto: 'x', estado, hash_fuente: vigente ? hashTexto(n) : '000000000000', propuesta });
  const guardadas = [fila('vigente', 'revisada', true), fila('maquinaVieja', 'maquina', false), fila('revisadaVieja', 'revisada', false), fila('conPropuesta', 'revisada', false, 'y')];
  const de = (plan) => plan.map((p) => [p.fuente.clave.slice(2), p.destino]);
  assert.deepEqual(de(planTraduccion(fuente, guardadas)), [['nueva', 'texto'], ['maquinaVieja', 'texto'], ['revisadaVieja', 'propuesta']]);
  assert.deepEqual(de(planTraduccion(fuente, guardadas, { forzar: true })), [['nueva', 'texto'], ['maquinaVieja', 'texto'], ['revisadaVieja', 'texto'], ['conPropuesta', 'texto']]);
});

test('una traducción con huecos o espacios distintos no se guarda', () => {
  assert.equal(problemaDe('Ver {n} de {total}', '{total}: ver {n}'), null);
  assert.match(problemaDe('Ver {n}', 'Ver'), /\{n\}/);
  assert.ok(problemaDe('Ver', 'Ver {n}'));
  assert.ok(problemaDe('Ver ', 'Ver'));
  assert.ok(problemaDe('Ver', '  '));
  assert.ok(problemaDe('Ver', undefined));
  assert.equal(withSourceEdges(' de ', 'do'), ' do ');
  assert.equal(withSourceEdges('x', '   '), '');
});

test('copia: claves en orden y la fecha más reciente', () => {
  const copiada = copiaDe([
    { clave: 'b.uno', texto: 'B', actualizada: '2026-12-23T10:00:00.5+00:00' },
    { clave: 'a.uno', texto: 'A', actualizada: '2026-12-23T10:00:00.25+00:00' }
  ]);
  assert.deepEqual(copiada, { actualizada: '2026-12-23T10:00:00.5+00:00', textos: { 'a.uno': 'A', 'b.uno': 'B' } });
  assert.deepEqual(Object.keys(copiada.textos), ['a.uno', 'b.uno']);
  assert.throws(() => opciones(['--otra'], ['seco']), /Opción desconocida/);
  assert.deepEqual(opciones(['--seco', '--proyecto=abc'], ['seco', 'proyecto']), { seco: true, proyecto: 'abc' });
});

const row = (clave, estado, texto_es, texto) => ({ clave, superficie: clave.split('.')[0], texto_es, hash: hashTexto(texto_es), texto, texto_es_fuente: texto_es, propuesta: null, actualizada: null, estado });
const rows = sortTranslations([
  row('ficha.sello', 'maquina', 'Sello', 'Selo'),
  row('comun.cerrar', 'revisada', 'Cerrar', 'Fechar'),
  row('catalogo.buscar', 'desactualizada', 'Buscar canción', 'Buscar')
]);

test('Estudio: filtros en la URL, búsqueda sin tildes y grupos por sección', () => {
  assert.equal(translationsHref(), '/estudio/traducciones');
  assert.equal(translationsHref({ filter: 'desactualizada', surface: 'ficha', query: ' selo ', page: 2 }), '/estudio/traducciones?estado=desactualizadas&superficie=ficha&q=selo&p=2');
  assert.equal(translationFilterFromSlug('revisadas'), 'revisada');
  assert.equal(translationFilterFromSlug('x'), 'all');
  assert.deepEqual(rows.map((r) => r.clave), ['catalogo.buscar', 'ficha.sello', 'comun.cerrar']);
  assert.deepEqual(filterTranslations(rows, { query: 'CANCION' }).map((r) => r.clave), ['catalogo.buscar']);
  assert.deepEqual(filterTranslations(rows, { query: 'selo' }).map((r) => r.clave), ['ficha.sello']);
  assert.deepEqual(filterTranslations(rows, { filter: 'revisada' }).map((r) => r.clave), ['comun.cerrar']);
  assert.deepEqual(groupBySurface(rows).map((g) => [g.label, g.rows.length]), [['Catálogo y buscador', 1], ['Ficha del lanzamiento', 1], ['Textos comunes', 1]]);
  assert.deepEqual(translationFilterOptions(rows, 'all').map((o) => o.title), ['Todas · 3', 'Máquina · 1', 'Revisadas · 1', 'Desactualizadas · 1']);
  assert.equal(translationFilterOptions(rows, 'falta').length, 5);
});

test('Estudio: aviso de largo y errores del servidor', () => {
  assert.equal(lengthExcess('Entrar', 'Iniciar sessão'), 133);
  assert.equal(lengthExcess('Ver', 'Olhar'), null);
  assert.equal(lengthExcess('Cerrar sesión', 'Encerrar sessão'), null);
  assert.match(describeTranslationError({ code: '42501' }), /administración/);
  assert.match(describeTranslationError({ code: 'PGRST205' }), /migración/);
  assert.match(describeTranslationError({ message: 'translation_conflict' }), /Alguien/);
});
