/**
 * Traducciones del Estudio (spec-traduccion-pt, I7): la pantalla
 * /estudio/traducciones, solo para admin. Aquí viven los filtros de la URL, la
 * búsqueda, los grupos por superficie, las comprobaciones de un texto y la
 * lectura de los errores del servidor. Sin Svelte ni Supabase, para probarlo en
 * node; los scripts de traducción usan las mismas comprobaciones.
 */

export type TranslationStatus = 'maquina' | 'revisada' | 'desactualizada' | 'falta';

/** Una fila de la vista traducciones_estudio. */
export type TranslationRow = {
  clave: string;
  superficie: string;
  texto_es: string;
  hash: string;
  texto: string | null;
  texto_es_fuente: string | null;
  propuesta: string | null;
  actualizada: string | null;
  estado: TranslationStatus;
};

export const TRANSLATIONS_BASE = '/estudio/traducciones';
export const TRANSLATIONS_PAGE_SIZE = 50;

export type TranslationFilter = 'all' | TranslationStatus;

const FILTERS: ReadonlyArray<{ value: TranslationFilter; slug: string | null; label: string }> = [
  { value: 'all', slug: null, label: 'Todas' },
  { value: 'maquina', slug: 'maquina', label: 'Máquina' },
  { value: 'revisada', slug: 'revisadas', label: 'Revisadas' },
  { value: 'desactualizada', slug: 'desactualizadas', label: 'Desactualizadas' },
  { value: 'falta', slug: 'sin-traducir', label: 'Sin traducir' }
];

export const TRANSLATION_STATUS: Record<TranslationStatus, { label: string; tone: 'ok' | 'pending' | 'draft' | 'danger'; help: string }> = {
  maquina: { label: 'Máquina', tone: 'draft', help: 'Traducción automática que nadie del equipo ha revisado.' },
  revisada: { label: 'Revisada', tone: 'ok', help: 'Alguien del equipo la corrigió o la dio por buena.' },
  desactualizada: { label: 'Desactualizada', tone: 'pending', help: 'El español cambió después de traducirla.' },
  falta: { label: 'Sin traducir', tone: 'danger', help: 'El sitio en portugués muestra el español.' }
};

const SURFACES: Record<string, string> = {
  aportes: 'Mis aportes',
  armazon: 'Cabecero, pie y errores',
  bienvenida: 'Bienvenida',
  catalogo: 'Catálogo y buscador',
  colecciones: 'Colecciones',
  comun: 'Textos comunes',
  confirmar: 'Confirmar cuenta',
  cuenta: 'Cuenta y ajustes',
  ficha: 'Ficha del lanzamiento',
  genero: 'Géneros',
  login: 'Entrar',
  pais: 'Países',
  perfil: 'Perfil',
  radar: 'Radar',
  recuperar: 'Recuperar contraseña',
  registro: 'Crear cuenta',
  reportar: 'Reportar un problema',
  reset: 'Contraseña nueva',
  sugerir: 'Sugerir',
  tipo: 'Tipos de lanzamiento',
  ui: 'Controles'
};

export const surfaceLabel = (superficie: string) => SURFACES[superficie] ?? superficie;

// ---------------------------------------------------------------------------
// Filtros en la URL: ?estado=, ?superficie=, ?q= y ?p=

export function translationFilterFromSlug(slug: string | null | undefined): TranslationFilter {
  return FILTERS.find((filter) => filter.slug === slug)?.value ?? 'all';
}

export type TranslationQuery = { filter?: TranslationFilter; surface?: string; query?: string; page?: number };

export function translationsHref({ filter = 'all', surface = '', query = '', page = 1 }: TranslationQuery = {}): string {
  const params = new URLSearchParams();
  const slug = FILTERS.find((entry) => entry.value === filter)?.slug;
  if (slug) params.set('estado', slug);
  if (surface) params.set('superficie', surface);
  if (query.trim()) params.set('q', query.trim());
  if (page > 1) params.set('p', String(page));
  const search = params.toString();
  return `${TRANSLATIONS_BASE}${search ? `?${search}` : ''}`;
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** En orden de superficie (por su nombre visible) y de clave. Las listas de la vista llegan por clave. */
export function sortTranslations(rows: TranslationRow[]): TranslationRow[] {
  return [...rows].sort((a, b) =>
    surfaceLabel(a.superficie).localeCompare(surfaceLabel(b.superficie), 'es') || (a.clave < b.clave ? -1 : a.clave > b.clave ? 1 : 0));
}

export function filterTranslations(rows: TranslationRow[], { filter = 'all', surface = '', query = '' }: TranslationQuery): TranslationRow[] {
  const needle = plain(query.trim());
  return rows.filter((row) =>
    (filter === 'all' || row.estado === filter)
    && (!surface || row.superficie === surface)
    && (!needle || [row.clave, row.texto_es, row.texto ?? ''].some((text) => plain(text).includes(needle))));
}

/** Las opciones del filtro con su conteo. «Sin traducir» solo sale si hay alguna o si está puesta. */
export function translationFilterOptions(rows: TranslationRow[], current: TranslationFilter) {
  return FILTERS
    .map(({ value, label }) => ({ value, label, count: value === 'all' ? rows.length : rows.filter((row) => row.estado === value).length }))
    .filter(({ value, count }) => value !== 'falta' || count > 0 || current === 'falta')
    .map(({ value, label, count }) => ({ value, label, title: `${label} · ${count.toLocaleString('es-CO')}` }));
}

export function surfaceOptions(rows: TranslationRow[]) {
  return [...new Set(rows.map((row) => row.superficie))]
    .map((value) => ({ value, label: surfaceLabel(value) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'es'));
}

/** Filas seguidas de la misma superficie, en grupos. */
export function groupBySurface(rows: TranslationRow[]): { surface: string; label: string; rows: TranslationRow[] }[] {
  const groups: { surface: string; label: string; rows: TranslationRow[] }[] = [];
  for (const row of rows) {
    if (groups.at(-1)?.surface !== row.superficie) groups.push({ surface: row.superficie, label: surfaceLabel(row.superficie), rows: [] });
    groups.at(-1)!.rows.push(row);
  }
  return groups;
}

// ---------------------------------------------------------------------------
// Un texto

const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
const edges = (text: string): [string, string] => [/^\s*/.exec(text)![0], /\s*$/.exec(text)![0]];

/** Por qué una traducción no sirve, o null. Los huecos y los espacios de los bordes son parte del texto. */
export function problemaDe(texto_es: string, texto: unknown): string | null {
  if (typeof texto !== 'string' || !texto.trim()) return 'Escribe la traducción.';
  const [es, pt] = [holes(texto_es), holes(texto)];
  if (es.join(' ') !== pt.join(' ')) {
    return es.length ? `Conserva tal cual lo que va entre llaves: ${es.join(', ')}.` : 'Este texto no lleva datos entre llaves.';
  }
  if (edges(texto_es).join('|') !== edges(texto).join('|')) return 'Conserva los espacios del principio y del final.';
  return null;
}

/** Lo escrito, con los espacios de los bordes del español: en el campo no se ven. */
export function withSourceEdges(texto_es: string, texto: string): string {
  const [before, after] = edges(texto_es);
  return texto.trim() ? `${before}${texto.trim()}${after}` : '';
}

/** Cuánto más largo es que el español, en %, si pasa del 30 y se nota (más de 3 caracteres); si no, null. */
export function lengthExcess(texto_es: string, texto: string): number | null {
  const [es, pt] = [texto_es.trim().length, texto.trim().length];
  return pt > es * 1.3 && pt - es > 3 ? Math.round((pt / es - 1) * 100) : null;
}

// ---------------------------------------------------------------------------
// Errores

export const TRANSLATION_CONFLICT = 'translation_conflict';

export function describeTranslationError(error: { code?: string; message?: string } | null | undefined): string {
  if (error?.message === TRANSLATION_CONFLICT) return 'Alguien cambió esta traducción mientras la editabas. Recarga para ver la versión actual.';
  if (error?.code === '42501') return 'Solo administración puede cambiar las traducciones.';
  if (error?.code === 'PGRST205' || error?.code === '42P01') return 'Este entorno todavía no tiene las traducciones: falta aplicar su migración.';
  return 'No pudimos completar la operación. Vuelve a intentarlo.';
}
