// U19 (G2): un solo flujo para crear. Sugerir es la entrada de todos los roles; lo que cambia por
// rol es el envío y la pantalla final. Lógica pura: los RPC y los permisos son del servidor.

import { t } from '../i18n/index.ts';
import { normalizeSearch } from '../ui/combobox.ts';
import type { SourceDuplicate } from './contributionContract.ts';
import { STUDIO_BASE, studioReleaseHref } from './studio.ts';

export type SuggestRole = 'comunidad' | 'colaborador' | 'admin';

/** «Independiente» es un sello más; en Sugerir aparece fijo al principio de la lista. */
export const INDEPENDENT_LABEL = 'Independiente';

/** Los nombres con «Independiente» primero y sin repetirlo. */
export function pinIndependent(names: readonly string[]): string[] {
  const independent = normalizeSearch(INDEPENDENT_LABEL);
  return [INDEPENDENT_LABEL, ...names.filter((name) => normalizeSearch(name) !== independent)];
}

/** Sin espacios ni signos: «Trip Hop», «trip-hop» y «Triphop» se escriben igual. */
const compact = (text: string) => normalizeSearch(text).replace(/[^\p{L}\p{N}]+/gu, '');
const words = (text: string) => normalizeSearch(text).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 4);

/**
 * Términos con los que se buscan parecidos en el catálogo: hasta tres palabras de tres letras o
 * más, las más largas primero. «Sello Raro Records» encuentra «Sello Raro» y «Pirañas» encuentra
 * «Los Pirañas». Si el nombre no tiene ninguna, el nombre entero.
 */
export function similarSearchTerms(name: string): string[] {
  const seen = new Set<string>();
  const terms = name
    .trim()
    .split(/\s+/)
    .filter((word) => word.length >= 3)
    .sort((a, b) => b.length - a.length)
    .filter((word) => !seen.has(normalizeSearch(word)) && seen.add(normalizeSearch(word)))
    .slice(0, 3);
  return terms.length ? terms : [name.trim()].filter(Boolean);
}

/**
 * Compara un nombre escrito con los del catálogo. `exact` es el que se llama igual sin distinguir
 * mayúsculas ni tildes (el servidor lo resuelve a ese); `similar`, los que se escriben casi igual,
 * contienen al otro o comparten una palabra de cuatro letras o más, en ese orden.
 */
export function compareNames(name: string, candidates: readonly string[], limit = 3): { exact: string | null; similar: string[] } {
  const target = normalizeSearch(name);
  const exact = candidates.find((candidate) => normalizeSearch(candidate) === target) ?? null;
  if (exact || !target) return { exact, similar: [] };
  const targetCompact = compact(name);
  const targetWords = new Set(words(name));
  const ranked: Array<{ name: string; rank: number; index: number }> = [];
  const seen = new Set<string>();
  candidates.forEach((candidate, index) => {
    const key = normalizeSearch(candidate);
    if (!key || seen.has(key)) return;
    seen.add(key);
    const other = compact(candidate);
    let rank = -1;
    if (other === targetCompact) rank = 0;
    else if (other.length >= 3 && targetCompact.length >= 3 && (other.includes(targetCompact) || targetCompact.includes(other))) rank = 1;
    else if (words(candidate).some((word) => targetWords.has(word))) rank = 2;
    if (rank >= 0) ranked.push({ name: candidate, rank, index });
  });
  ranked.sort((a, b) => a.rank - b.rank || a.index - b.index);
  return { exact: null, similar: ranked.slice(0, limit).map((entry) => entry.name) };
}

/** El botón del último paso dice lo que hace en cada rol. */
export function submitLabel(role: SuggestRole | ''): string {
  return role === 'admin' ? t('sugerir.crearBorrador') : t('sugerir.enviarARevision');
}

/** Lo que pasa al enviar, en el último paso. */
export function submitLead(role: SuggestRole | ''): string {
  return role === 'admin'
    ? t('sugerir.revisaLosDatosSeCreaUn')
    : t('sugerir.revisaLaPropuestaAntesDeEnviarla');
}

export type DoneAction = { label: string; href?: string; restart?: true; variant: 'primary' | 'secondary' | 'ghost' };

/** Pantalla final por rol (diagrama del expediente de U19). */
export function doneScreen(role: SuggestRole | '', draftHref: string | null): { title: string; text: string; actions: DoneAction[] } {
  if (role === 'admin') {
    return {
      title: t('sugerir.borradorCreado'),
      text: t('sugerir.elLanzamientoQuedoComoBorradorEn'),
      actions: [
        ...(draftHref ? [{ label: t('sugerir.abrirElBorrador'), href: draftHref, variant: 'primary' as const }] : []),
        { label: t('sugerir.irAlEstudio'), href: STUDIO_BASE, variant: 'secondary' },
        { label: t('sugerir.anadirOtro'), restart: true, variant: 'ghost' }
      ]
    };
  }
  return {
    title: t('sugerir.propuestaEnviada'),
    text: role === 'colaborador'
      ? t('sugerir.tuPropuestaQuedoEnLaCola')
      : t('sugerir.tuPropuestaQuedoPendienteDeRevision'),
    actions: [
      role === 'colaborador'
        ? { label: t('sugerir.irAlEstudio'), href: STUDIO_BASE, variant: 'secondary' }
        : { label: t('sugerir.verMisAportes'), href: '/mis-aportes', variant: 'secondary' },
      { label: t('sugerir.sugerirOtro'), restart: true, variant: 'ghost' }
    ]
  };
}

/**
 * Aviso de duplicado al detectar la fuente. Solo usa lo que devuelve check_source_duplicate, que ya
 * oculta las propuestas ajenas. Null si no hay nada que avisar (incluida la propuesta que se edita).
 */
export function duplicateNotice(
  duplicate: SourceDuplicate | null | undefined,
  context: { role: SuggestRole | ''; draftId?: string | null }
): { text: string; link: { label: string; href: string } | null } | null {
  if (duplicate?.match !== 'catalog' && duplicate?.match !== 'queue') return null;
  if (duplicate.match === 'catalog') {
    if (duplicate.state === 'published' && duplicate.release_slug) {
      return { text: t('sugerir.esteEnlaceYaEstaEnEl'), link: { label: t('sugerir.verLaFicha'), href: `/lanzamiento/${duplicate.release_slug}` } };
    }
    return {
      text: duplicate.state === 'draft'
        ? t('sugerir.enCatalogoBorrador')
        : duplicate.state === 'archived'
          ? t('sugerir.enCatalogoArchivado')
          : t('sugerir.esteEnlaceYaEstaEnEl'),
      link: duplicate.release_id
        ? { label: t('sugerir.abrirEnElEstudio'), href: studioReleaseHref(duplicate.release_id) }
        : null
    };
  }
  const id = duplicate.contribution_id;
  if (id && id === context.draftId) return null;
  if (context.role === 'admin') {
    return {
      text: t('sugerir.yaHayUnaPropuestaConEste'),
      link: id ? { label: t('sugerir.verLaPropuesta'), href: `${STUDIO_BASE}/propuestas?propuesta=${encodeURIComponent(id)}` } : null
    };
  }
  if (id && (duplicate.state === 'draft' || duplicate.state === 'changes_requested')) {
    return {
      text: duplicate.state === 'draft' ? t('sugerir.yaTienesUnBorradorConEste') : t('sugerir.yaEnviasteEsteEnlaceYEl'),
      link: { label: duplicate.state === 'draft' ? t('sugerir.retomarElBorrador') : t('sugerir.revisarLaPropuesta'), href: `/sugerir?draft=${encodeURIComponent(id)}` }
    };
  }
  if (id) return { text: t('sugerir.yaEnviasteUnaPropuestaConEste'), link: { label: t('sugerir.verMisAportes'), href: '/mis-aportes' } };
  return {
    text: t('sugerir.alguienYaPropusoEsteEnlaceY'),
    link: context.role === 'colaborador' ? { label: t('sugerir.irAPropuestas'), href: `${STUDIO_BASE}/propuestas` } : null
  };
}
