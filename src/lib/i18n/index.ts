/**
 * Textos de la interfaz (spec-traduccion-pt). `t('clave')` busca en las correcciones del equipo,
 * después en la copia horneada (pt-BR.json) y por último en el español de es.ts.
 *
 * `t` es una función normal: sirve igual en componentes y en los módulos de dominio que prueba
 * `node --test`. El idioma cambia en un solo sitio (routes/+layout.svelte), que vuelve a montar la
 * página; por eso ningún texto se puede guardar en una constante de módulo. En su lugar, un getter
 * o una función.
 */
import { es, type ClaveEs } from './es.ts';
import { REGION, type Idioma } from './idioma.ts';

export * from './idioma.ts';
export * from './diccionario.ts';

/** `clave#one` y `clave#other` se piden como `t('clave', { n })`. */
type Base<K extends string> = K extends `${infer B}#${string}` ? B : K;
export type Clave = Base<ClaveEs>;
export type Valores = Record<string, string | number>;
export type Textos = Readonly<Record<string, string>>;

const fuente: Textos = es;
let actual: Idioma = 'es';
let horneados: Textos = {};
let correcciones: Textos = {};

export function idiomaActual(): Idioma {
  return actual;
}

/** Cambia el idioma con el que responde `t`. La copia horneada se carga antes (cargar.ts). */
export function usarIdioma(idioma: Idioma, textos: Textos = {}, corregidos: Textos = {}): void {
  actual = idioma;
  horneados = idioma === 'es' ? {} : textos;
  correcciones = idioma === 'es' ? {} : corregidos;
}

function buscar(clave: string): string | undefined {
  return correcciones[clave] || horneados[clave] || fuente[clave];
}

function mensaje(clave: string, valores?: Valores): string {
  const plural = valores && 'n' in valores ? buscar(`${clave}#${Number(valores.n) === 1 ? 'one' : 'other'}`) : undefined;
  return plural ?? buscar(clave) ?? '';
}

function rellenar(texto: string, valores?: Valores): string {
  if (!valores) return texto;
  return texto.replace(/\{(\w+)\}/g, (hueco, nombre: string) => (nombre in valores ? String(valores[nombre]) : hueco));
}

export function t(clave: Clave, valores?: Valores): string {
  return rellenar(mensaje(clave, valores), valores);
}

/**
 * Un texto con algo que no es texto en medio (un enlace, un dato en negrita): devuelve lo de antes
 * y lo de después de `{hueco}`, con sus espacios.
 */
export function tPartes(clave: Clave, hueco: string, valores?: Valores): [antes: string, despues: string] {
  const [antes, ...resto] = mensaje(clave, valores).split(`{${hueco}}`);
  return [rellenar(antes, valores), rellenar(resto.join(''), valores)];
}

/** Texto de una clave que no sale de es.ts (géneros y países): sin traducción, `respaldo`. */
export function tDe(clave: string, respaldo: string): string {
  return actual === 'es' ? respaldo : correcciones[clave] || horneados[clave] || respaldo;
}

export function region(): string {
  return REGION[actual];
}

/** Cantidad con los separadores del idioma. */
export function num(value: number): string {
  return new Intl.NumberFormat(region()).format(value);
}
