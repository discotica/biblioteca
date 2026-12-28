/**
 * Reglas de idioma (spec-traduccion-pt §5.4). Puro: sin Svelte, sin red y sin DOM.
 */
export const IDIOMAS = ['es', 'pt-BR'] as const;
export type Idioma = (typeof IDIOMAS)[number];

/** Cada idioma se nombra en su propia lengua. */
export const NOMBRE_IDIOMA: Record<Idioma, string> = { es: 'Español', 'pt-BR': 'Português' };

/** Configuración regional de fechas y números. */
export const REGION: Record<Idioma, string> = { es: 'es-CO', 'pt-BR': 'pt-BR' };

export const CLAVE_PREFERENCIA = 'discotica.idioma';

export function esIdioma(value: unknown): value is Idioma {
  return IDIOMAS.includes(value as Idioma);
}

/** La preferencia guardada gana; si no hay, cualquier pt-* del navegador entra en pt-BR. */
export function resolverIdioma(preferencia: string | null | undefined, navegador: readonly string[] = []): Idioma {
  if (esIdioma(preferencia)) return preferencia;
  // Manda el primer idioma que el sitio conoce: quien prefiere español y además lee portugués entra en español.
  for (const etiqueta of navegador) {
    if (/^pt\b/i.test(etiqueta)) return 'pt-BR';
    if (/^es\b/i.test(etiqueta)) return 'es';
  }
  return 'es';
}

/**
 * Secciones que siguen en español (§10), por la primera parte de la ruta. /admin y /editorial
 * llevan al Estudio: son la misma sección.
 */
const SIN_TRADUCIR: Record<string, string> = {
  estudio: 'estudio',
  admin: 'estudio',
  editorial: 'estudio',
  manual: 'manual',
  privacidad: 'privacidad',
  lab: 'lab'
};

/** La sección sin traducir a la que pertenece la ruta, o null si está traducida. */
export function seccionSinTraducir(pathname: string): string | null {
  const primera = pathname.split('/')[1] ?? '';
  return Object.hasOwn(SIN_TRADUCIR, primera) ? SIN_TRADUCIR[primera] : null;
}

/** El idioma en que se pinta una ruta: las secciones sin traducir salen enteras en español. */
export function idiomaDeRuta(pathname: string, elegido: Idioma): Idioma {
  return seccionSinTraducir(pathname) ? 'es' : elegido;
}
