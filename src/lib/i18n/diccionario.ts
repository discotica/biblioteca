/**
 * Nombres del catálogo que se traducen al mostrarse: géneros, países, tipos y el sello
 * «Independiente». El valor que se guarda, se filtra y viaja en la URL es siempre el español.
 */
import { idiomaActual, region, t, tDe, type Clave } from './index.ts';

export function slugDiccionario(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export const claveGenero = (nombre: string) => `genero.${slugDiccionario(nombre)}`;
export const clavePais = (nombre: string) => `pais.${slugDiccionario(nombre)}`;

export const nombreGenero = (nombre: string) => tDe(claveGenero(nombre), nombre);
export const nombrePais = (nombre: string) => tDe(clavePais(nombre), nombre);

const TIPOS: Record<string, Clave> = {
  Álbum: 'tipo.album',
  EP: 'tipo.ep',
  Single: 'tipo.single',
  Compilado: 'tipo.compilado',
  'Sample Pack': 'tipo.samplePack'
};

export const nombreTipo = (tipo: string) => (TIPOS[tipo] ? t(TIPOS[tipo]) : tipo);

/** Los sellos son nombres propios; «Independiente» es la excepción. */
export const nombreSello = (nombre: string) =>
  slugDiccionario(nombre) === 'independiente' ? tDe('ficha.selloIndependiente', nombre) : nombre;

/** En español conserva el orden que ya trae la lista. */
export function porNombreVisible(nombres: string[], visible: (nombre: string) => string): string[] {
  if (idiomaActual() === 'es') return nombres;
  return [...nombres].sort((a, b) => visible(a).localeCompare(visible(b), region(), { sensitivity: 'base' }));
}
