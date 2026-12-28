/**
 * El idioma en el navegador (spec-traduccion-pt §5.4): qué idioma toca, sus textos y las
 * correcciones del equipo. Las reglas están en idioma.ts; los textos los sirve `t()`.
 */
import { readonly, writable } from 'svelte/store';
import { CLAVE_PREFERENCIA, resolverIdioma, type Idioma, type Textos } from './index.ts';

interface Copia {
  /** Fecha de la última traducción incluida: lo posterior llega como corrección. */
  actualizada: string;
  textos: Textos;
}

interface Correcciones {
  /** La copia horneada a la que corrigen. Con otra copia, ya no valen. */
  base: string;
  hasta: string;
  textos: Record<string, string>;
}

const CLAVE_CORRECCIONES = 'discotica.idioma.correcciones';
/** Tope de filas por respuesta de Supabase. */
const PAGINA = 1000;

let copia: Copia | null = null;
let correcciones: Correcciones | null = null;

const version = writable(0);
/** Sube cuando llegan correcciones nuevas y se pueden pintar. */
export const versionTextos = readonly(version);

function leer(clave: string): string | null {
  try {
    return window.localStorage.getItem(clave);
  } catch {
    return null;
  }
}

function guardar(clave: string, valor: string): void {
  try {
    window.localStorage.setItem(clave, valor);
  } catch {
    // Sin almacenamiento, la preferencia y las correcciones duran lo que la página.
  }
}

let elegidoSinGuardar: Idioma | null = null;

export function idiomaElegido(): Idioma {
  return resolverIdioma(leer(CLAVE_PREFERENCIA) ?? elegidoSinGuardar, navigator.languages ?? [navigator.language]);
}

export function guardarIdioma(idioma: Idioma): void {
  elegidoSinGuardar = idioma;
  guardar(CLAVE_PREFERENCIA, idioma);
}

function correccionesGuardadas(base: string): Correcciones {
  try {
    const guardadas = JSON.parse(leer(CLAVE_CORRECCIONES) ?? 'null') as Correcciones | null;
    if (guardadas?.base === base && guardadas.hasta && guardadas.textos) return guardadas;
  } catch {
    // Una caché ilegible se descarta y se vuelve a pedir.
  }
  return { base, hasta: base, textos: {} };
}

/** Trae los textos del idioma, si faltan. En español no hay nada que traer. */
export async function cargarTextos(idioma: Idioma): Promise<void> {
  if (idioma === 'es' || copia) return;
  copia = (await import('./pt-BR.json')).default as Copia;
  correcciones = correccionesGuardadas(copia.actualizada);
}

export const textosCargados = (): Textos => copia?.textos ?? {};
export const textosCorregidos = (): Textos => correcciones?.textos ?? {};

let pedidas = false;

/**
 * Pide lo que el equipo corrigió después de la copia horneada y lo guarda para la próxima carga.
 * `puedeRepintar` decide si se aplica ya: la página se vuelve a montar y perdería lo escrito.
 * Sin red o sin las tablas, el sitio sigue con lo que tiene.
 */
export async function pedirCorrecciones(puedeRepintar: () => boolean): Promise<void> {
  if (pedidas || !copia || !correcciones) return;
  pedidas = true;
  const { supabase } = await import('$lib/supabase');
  const textos: Record<string, string> = {};
  let hasta = correcciones.hasta;
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await supabase
      .from('traducciones')
      .select('clave, texto, actualizada')
      .eq('idioma', 'pt-BR')
      .gt('actualizada', correcciones.hasta)
      .order('actualizada')
      .order('clave')
      .range(desde, desde + PAGINA - 1);
    if (error || !data) return;
    for (const fila of data) {
      textos[fila.clave] = fila.texto;
      hasta = fila.actualizada;
    }
    if (data.length < PAGINA) break;
  }
  const cambian = Object.entries(textos).some(([clave, texto]) => (correcciones?.textos[clave] ?? copia?.textos[clave]) !== texto);
  correcciones = { base: correcciones.base, hasta, textos: { ...correcciones.textos, ...textos } };
  guardar(CLAVE_CORRECCIONES, JSON.stringify(correcciones));
  if (cambian && puedeRepintar()) version.update((n) => n + 1);
}
