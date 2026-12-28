// Lo que comparten i18n-traducir e i18n-sync (spec-traduccion-pt §5.3). Las funciones de arriba son
// puras y las prueba tests/i18n.test.mjs; las de abajo leen el entorno y hablan con Supabase.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { es } from '../src/lib/i18n/es.ts';
import { claveGenero, clavePais } from '../src/lib/i18n/diccionario.ts';

export { problemaDe } from '../src/lib/domain/translationsStudio.ts';

export const IDIOMA = 'pt-BR';
export const COPIA = new URL('../src/lib/i18n/pt-BR.json', import.meta.url);
export const GLOSARIO = new URL('../src/lib/i18n/glosario-pt-BR.md', import.meta.url);

/** Los primeros 12 caracteres del sha-256 del español. */
export const hashTexto = (texto) => createHash('sha256').update(texto, 'utf8').digest('hex').slice(0, 12);

/** El español vigente: los textos de es.ts y los nombres de los diccionarios. */
export function filasFuente({ generos = [], paises = [] } = {}) {
  const textos = new Map(Object.entries(es));
  // Dos nombres con la misma clave («Techno» y «techno») comparten traducción: queda el primero.
  for (const [nombres, clave] of [[generos, claveGenero], [paises, clavePais]]) {
    for (const nombre of nombres) if (!textos.has(clave(nombre))) textos.set(clave(nombre), nombre);
  }
  return [...textos].map(([clave, texto_es]) => ({ clave, texto_es, hash: hashTexto(texto_es), superficie: clave.split('.')[0] }));
}

/** Lo que cambia en traducciones_fuente: `sobran` son claves que el código ya no usa. */
export function planFuente(vigente, guardada) {
  const antes = new Map(guardada.map((fila) => [fila.clave, fila]));
  const claves = new Set(vigente.map((fila) => fila.clave));
  return {
    subir: vigente.filter((fila) => antes.get(fila.clave)?.texto_es !== fila.texto_es || antes.get(fila.clave)?.hash !== fila.hash),
    sobran: guardada.filter((fila) => !claves.has(fila.clave)).map((fila) => fila.clave)
  };
}

/**
 * Lo que hay que traducir. Una revisada vigente no se toca nunca; una revisada desactualizada recibe
 * la traducción nueva como propuesta, salvo con `forzar`. Con una propuesta ya puesta no se repite.
 */
export function planTraduccion(vigente, traducciones, { forzar = false } = {}) {
  const antes = new Map(traducciones.map((fila) => [fila.clave, fila]));
  const plan = [];
  for (const fuente of vigente) {
    const previa = antes.get(fuente.clave);
    if (previa?.hash_fuente === fuente.hash) continue;
    if (!previa) plan.push({ fuente, destino: 'texto' });
    else if (previa.estado !== 'revisada' || forzar) plan.push({ fuente, previa, destino: 'texto' });
    else if (!previa.propuesta) plan.push({ fuente, previa, destino: 'propuesta' });
  }
  return plan;
}

/** El contenido de pt-BR.json: claves en orden, para que el diff muestre solo lo que cambió. */
export function copiaDe(filas) {
  const ordenadas = [...filas].sort((a, b) => (a.clave < b.clave ? -1 : 1));
  const actualizada = filas.reduce((max, fila) => (Date.parse(fila.actualizada) > Date.parse(max) || !max ? fila.actualizada : max), '');
  return { actualizada, textos: Object.fromEntries(ordenadas.map((fila) => [fila.clave, fila.texto])) };
}

// ---------------------------------------------------------------------------------------------------

export const leerCopia = async () => JSON.parse(await readFile(COPIA, 'utf8'));
export const guardarCopia = (copia) => writeFile(COPIA, `${JSON.stringify(copia, null, 2)}\n`);

/** Opciones `--nombre` y `--nombre=valor`; una desconocida detiene el script. */
export function opciones(argv, conocidas) {
  const leidas = {};
  for (const arg of argv) {
    const [, nombre, valor] = /^--([a-z-]+)(?:=(.*))?$/.exec(arg) ?? [];
    if (!conocidas.includes(nombre)) throw new Error(`Opción desconocida: ${arg}. Hay: ${conocidas.map((o) => `--${o}`).join(', ')}.`);
    leidas[nombre] = valor ?? true;
  }
  return leidas;
}

/**
 * Conexión a Supabase. La URL sale de I18N_SUPABASE_URL o de la del sitio, siempre de .env.local.
 * Para escribir hace falta I18N_SERVICE_KEY y, fuera de local, `--proyecto=<ref>` igual al de la URL:
 * así nadie escribe en producción creyendo que está en staging.
 */
export async function conectar({ escribir, proyecto }) {
  try {
    process.loadEnvFile('.env.local');
  } catch {
    // Sin .env.local valen las variables que ya estén en el entorno.
  }
  const url = process.env.I18N_SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const key = escribir ? process.env.I18N_SERVICE_KEY : process.env.I18N_SERVICE_KEY ?? process.env.I18N_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error(`Falta ${!url ? 'I18N_SUPABASE_URL' : escribir ? 'I18N_SERVICE_KEY' : 'I18N_PUBLISHABLE_KEY'} en .env.local.`);
  const { hostname } = new URL(url);
  const local = ['127.0.0.1', 'localhost'].includes(hostname);
  const ref = local ? 'local' : hostname.split('.')[0];
  if (escribir && !local && proyecto !== ref) throw new Error(`Vas a escribir en ${ref}. Si es el proyecto correcto, añade --proyecto=${ref}.`);
  const { createClient } = await import('@supabase/supabase-js');
  return { ref, db: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) };
}

const PAGINA = 1000;

export async function todas(db, tabla, columnas, orden, filtro = (consulta) => consulta) {
  const filas = [];
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await filtro(db.from(tabla).select(columnas)).order(orden).range(desde, desde + PAGINA - 1);
    if (error) throw new Error(`${tabla}: ${error.message}`);
    filas.push(...data);
    if (data.length < PAGINA) return filas;
  }
}

export async function subir(db, tabla, filas, onConflict) {
  for (let i = 0; i < filas.length; i += 200) {
    const { error } = await db.from(tabla).upsert(filas.slice(i, i + 200), { onConflict });
    if (error) throw new Error(`${tabla}: ${error.message}`);
  }
}
