// U19 (G1): contrato v3 de la propuesta y lectura de los errores del servidor. El servidor manda:
// estos tipos y mensajes solo traducen lo que devuelven los RPC documentados en
// docs/modernizacion/u19-estudio-flujo-2026-10-15.md.

export const RADAR_AXES = ['experimental', 'denso', 'sintetico', 'bailable', 'rapido'] as const;
export type RadarAxis = (typeof RADAR_AXES)[number];
export type ContributionRadar = Record<RadarAxis, number>;
export const RADAR_LABELS: Record<RadarAxis, string> = {
  get experimental() { return t('radar.experimental'); },
  get denso() { return t('radar.denso'); },
  get sintetico() { return t('radar.sintetico'); },
  get bailable() { return t('radar.bailable'); },
  get rapido() { return t('radar.rapido'); }
};

export type ReleaseTypeSlug = 'album' | 'ep' | 'single' | 'compilado' | 'sample-pack';

/**
 * Propuesta v3. Artistas y sello van por nombre (si no existen se crean al aceptar); géneros y
 * países, por nombre de la lista seleccionable. `review` y `cover_url` solo los cambia admin.
 */
export interface ContributionPayloadV3 {
  version: 3;
  title: string;
  primary_artists: string[];
  collaborators: string[];
  release_type: ReleaseTypeSlug | '';
  release_date: string;
  genres: string[];
  countries: string[];
  label: string;
  radar?: ContributionRadar;
  team_note?: string;
  review?: string;
  cover_url?: string;
}

/** Respuesta de `check_source_duplicate`. */
export interface SourceDuplicate {
  match: 'none' | 'catalog' | 'queue';
  /** Estado del lanzamiento (`draft`, `published`, `archived`) o de la propuesta. */
  state: string | null;
  /** Solo si el lanzamiento está publicado. */
  release_slug: string | null;
  /** Solo para admin. */
  release_id: string | null;
  /** Solo para el autor de la propuesta o admin. */
  contribution_id: string | null;
}

/** Respuesta de `accept_contribution` y `admin_create_draft_from_suggestion`. */
export interface CatalogCreation {
  release_id: string;
  release_slug: string;
  status: 'draft' | 'published';
  catalog_version: number;
  change_set_id: string;
  contribution_id?: string;
}

export type ContributionErrorField =
  | 'title'
  | 'primary_artists'
  | 'collaborators'
  | 'release_type'
  | 'release_date'
  | 'genres'
  | 'countries'
  | 'label'
  | 'radar'
  | 'team_note'
  | 'review'
  | 'cover_url';

interface ErrorCopy {
  field: ContributionErrorField | null;
  text: (detail: string) => string;
}

const quoted = (detail: string) => (detail ? `«${detail}»` : t('sugerir.eseValor'));

// Mensajes de los RPC v3 (campo `message` del error). Los que traen un valor lo mandan en `details`.
const ERRORS: Record<string, ErrorCopy> = {
  genre_not_selectable: { field: 'genres', text: (d) => t('sugerir.noEstaEnGeneros', { valor: quoted(d) }) },
  country_not_selectable: { field: 'countries', text: (d) => t('sugerir.noEstaEnPaises', { valor: quoted(d) }) },
  genres_required: { field: 'genres', text: () => t('sugerir.eligeAlMenosUnGenero') },
  countries_required: { field: 'countries', text: () => t('sugerir.eligeAlMenosUnPais') },
  label_required: { field: 'label', text: () => t('sugerir.elSelloEsObligatorioSiEs') },
  label_invalid: { field: 'label', text: () => t('sugerir.elSelloTieneHasta160Caracteres') },
  title_required: { field: 'title', text: () => t('sugerir.elTituloEsObligatorio') },
  title_invalid: { field: 'title', text: () => t('sugerir.elTituloTieneHasta300Caracteres') },
  primary_artists_required: { field: 'primary_artists', text: () => t('sugerir.anadeAlMenosUnArtistaPrincipal') },
  primary_artists_invalid: { field: 'primary_artists', text: () => t('sugerir.cadaArtistaTieneDe1A') },
  collaborators_invalid: { field: 'collaborators', text: () => t('sugerir.cadaArtistaTieneDe1A') },
  credit_in_both_groups: { field: 'collaborators', text: () => t('sugerir.unArtistaNoPuedeSerPrincipal') },
  release_type_required: { field: 'release_type', text: () => t('sugerir.confirmaElTipoDeLanzamiento') },
  release_type_invalid: { field: 'release_type', text: () => t('sugerir.eseTipoDeLanzamientoNoExiste') },
  release_date_required: { field: 'release_date', text: () => t('sugerir.laFechaDeLanzamientoEsObligatoria') },
  release_date_invalid: { field: 'release_date', text: () => t('sugerir.laFechaNoEsValida') },
  radar_invalid: { field: 'radar', text: () => t('sugerir.elRadarLlevaLosCincoEjes') },
  team_note_invalid: { field: 'team_note', text: () => t('sugerir.laNotaTieneHasta4000Caracteres') },
  cover_url_invalid: { field: 'cover_url', text: () => t('sugerir.laPortadaUsaUnaUrlHttps') },
  field_not_allowed: { field: null, text: () => t('sugerir.soloAdminCambiaLaResenaY') },
  contribution_taken: { field: null, text: () => t('sugerir.elEquipoYaEstaRevisandoEsta') },
  contribution_version_conflict: {
    field: null,
    text: () => t('sugerir.alguienGuardoEstaPropuestaDespuesDe')
  },
  payload_invalid: { field: null, text: () => t('sugerir.laPropuestaNoTieneElFormato') },
  payload_version_invalid: { field: null, text: () => t('sugerir.laPropuestaNoTieneElFormato') }
};

export interface ContributionError {
  field: ContributionErrorField | null;
  message: string;
}

/**
 * Traduce un error de los RPC de propuestas. Devuelve null si no es uno de los errores v3
 * conocidos (la interfaz muestra entonces su mensaje genérico).
 */
export function describeContributionError(error: { message?: string; details?: string | null } | null | undefined): ContributionError | null {
  const copy = error?.message ? ERRORS[error.message] : undefined;
  if (!copy) return null;
  return { field: copy.field, message: copy.text(String(error?.details ?? '').trim()) };
}

/** Radar completo (los cinco ejes, enteros de 0 a 5) o null. Un radar a medias no se envía. */
export function completeRadar(value: Partial<Record<RadarAxis, unknown>> | null | undefined): ContributionRadar | null {
  if (!value) return null;
  const radar = {} as ContributionRadar;
  for (const axis of RADAR_AXES) {
    const number = value[axis];
    if (typeof number !== 'number' || !Number.isInteger(number) || number < 0 || number > 5) return null;
    radar[axis] = number;
  }
  return radar;
}

/**
 * El radar puesto por una persona: los cinco ejes marcados, de 1 a 5. Un eje en 0 está sin marcar
 * (ningún lanzamiento publicado lleva ceros), así que no cuenta. Sin él no se envía ni se publica.
 */
export function hasRatedRadar(value: Partial<Record<RadarAxis, unknown>> | null | undefined): boolean {
  const radar = completeRadar(value);
  return !!radar && RADAR_AXES.every((axis) => radar[axis] > 0);
}

/** Los ejes en una línea, para resúmenes: «Experimental 3 · Denso 4 …», o '' sin marcar ninguno. */
export function radarSummary(value: Partial<Record<RadarAxis, unknown>> | null | undefined): string {
  const radar = completeRadar(value);
  if (!radar || RADAR_AXES.every((axis) => !radar[axis])) return '';
  return RADAR_AXES.map((axis) => `${RADAR_LABELS[axis]} ${radar[axis] || '—'}`).join(' · ');
}
import { t } from '../i18n/index.ts';
