<script lang="ts">
  import { nombreSello, nombreTipo, t } from '$lib/i18n';
  // Fila del modo lista: las piezas de la tarjeta repartidas en columnas.
  //
  // Se compone por el ancho de la propia fila, no de la ventana (en una colección
  // comparte línea con el asa y «Quitar»):
  // - desde 1024: lanzamiento · géneros · país · sello · fecha y tipo · radar;
  // - desde 680: lo mismo sin radar y con el año en vez de la fecha;
  // - por debajo: créditos, título y «año · país · sello» en tres líneas.
  //
  // Toda la fila abre la ficha (el enlace del título se estira sobre ella),
  // también la miniatura. Todas las filas miden lo mismo.
  import { page } from '$app/stores';
  import { Cover, CreditLine } from '$lib/ui';
  import type { Release } from '$lib/domain/releases';
  import FiltrosLanzamiento from './lanzamiento/FiltrosLanzamiento.svelte';
  import RadarFila from './lanzamiento/RadarFila.svelte';
  import DatosLanzamiento from './lanzamiento/DatosLanzamiento.svelte';
  import CompartirLanzamiento from './lanzamiento/CompartirLanzamiento.svelte';
  import { artistHref, isModifiedClick, labelHref, releaseHref, summarizeRelease } from './lanzamiento/lanzamiento';

  type Props = {
    lanzamiento: Release;
    /** Abre la ficha en el modal. Sin él, el título y la portada navegan a la página. */
    onabrir?: (lanzamiento: Release) => void;
    class?: string;
  };

  let { lanzamiento, onabrir, class: className = '' }: Props = $props();

  const search = $derived($page?.url?.search ?? '');
  const datos = $derived(summarizeRelease(lanzamiento));
  const href = $derived(releaseHref(datos.slug, search));

  function onOpenClick(event: MouseEvent) {
    if (!onabrir || isModifiedClick(event)) return;
    event.preventDefault();
    onabrir(lanzamiento);
  }
</script>

<article class="fila {className}">
  <div class="fila__rejilla">
    <div class="fila__portada" aria-hidden="true">
      <Cover src={datos.cover} alt="" radius="sm" />
    </div>

    <div class="fila__principal">
      <div class="fila__creditos">
        <CreditLine release={lanzamiento} hrefFor={artistHref(search)} />
      </div>
      <h3 class="fila__titulo">
        <a class="fila__titulo-enlace" {href} title={datos.title} aria-label={t('ficha.abrir', { titulo: datos.title || t('ficha.lanzamientoMin') })} onclick={onOpenClick}><span class="fila__titulo-texto">{datos.title}</span></a>
      </h3>
      <DatosLanzamiento class="fila__datos" year={datos.year} country={datos.country} label={datos.label} {search} />
    </div>

    <div class="fila__celda fila__celda--generos"><FiltrosLanzamiento kind="genero" values={datos.genres} more={datos.moreGenres} {search} /></div>
    <div class="fila__celda"><FiltrosLanzamiento kind="pais" values={datos.countries} {search} /></div>
    <div class="fila__celda">
      {#if datos.label}<a class="fila__sello" href={labelHref(datos.label, search)} title={nombreSello(datos.label)}><span class="fila__sello-texto">{nombreSello(datos.label)}</span></a>{/if}
    </div>
    <div class="fila__celda fila__celda--fecha">
      <span class="fila__fecha">{datos.date}</span><span class="fila__ano">{datos.year}</span>
      <span>{nombreTipo(datos.type)}</span>
    </div>
    <div class="fila__celda fila__celda--radar"><RadarFila radar={datos.radar} /></div>

    <CompartirLanzamiento class="fila__compartir" slug={datos.slug} />
  </div>
</article>

<style>
  /* Cada fila apila aparte: el área táctil de país y sello (H3) no pasa a la
     fila siguiente, que se pinta encima. */
  .fila {
    container-type: inline-size;
    position: relative;
    isolation: isolate;
    box-sizing: border-box;
    width: 100%;
    border-bottom: 1px solid var(--color-linea-sutil);
    transition: background var(--motion-fast) var(--ease-standard);
  }
  .fila:hover { background: var(--color-superficie-1); }

  .fila__rejilla {
    display: grid;
    grid-template-columns: var(--row-cover) minmax(0, 1fr) auto;
    align-items: center;
    column-gap: var(--space-3);
    min-height: calc(var(--row-cover) + 2 * var(--space-2));
    box-sizing: border-box;
    padding: var(--space-2);
  }

  .fila__principal { display: flex; flex-direction: column; min-width: 0; }

  .fila__creditos {
    display: flex;
    align-items: center;
    min-width: 0;
    height: calc(var(--text-xs) * 1.4);
    font-size: var(--text-xs);
    line-height: 1.4;
  }

  .fila__titulo {
    margin: 0;
    overflow: hidden;
    color: var(--color-texto);
    font-size: var(--text-sm);
    font-weight: 650;
    line-height: 1.35;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .fila__titulo-enlace { color: inherit; text-decoration: none; }
  .fila__titulo-enlace:hover { color: var(--color-texto-alto); }
  .fila__titulo-enlace:focus-visible { outline: 2px solid var(--focus-ring-color); outline-offset: 2px; border-radius: var(--radius-xs); }
  .fila__titulo-enlace::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 1;
    cursor: pointer;
  }

  /* ---- Columnas ---- */
  .fila__celda { display: none; min-width: 0; color: var(--color-texto-alto); font-size: var(--text-xs); line-height: 1.4; }
  .fila__celda--generos { color: var(--color-acento-texto); }
  .fila__celda--fecha { color: var(--color-texto-tenue); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fila__celda--fecha > span { display: block; }
  .fila__celda--fecha > .fila__fecha { display: none; }
  .fila__sello { display: flex; width: fit-content; max-width: 100%; color: inherit; text-decoration: none; }
  /* El truncado va en el texto: en el enlace recortaría el área táctil de 44. */
  .fila__sello-texto { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .fila__sello::after {
    content: '';
    position: absolute;
    inset: calc((100% - var(--target-touch)) / 2) min(0px, calc((100% - var(--target-touch)) / 2));
  }
  .fila__sello:hover { color: var(--color-texto); text-decoration: underline; }
  .fila__sello:focus-visible { outline: 2px solid var(--focus-ring-color); outline-offset: 2px; border-radius: var(--radius-xs); }

  @container (min-width: 680px) {
    .fila__rejilla { grid-template-columns: var(--row-cols-md); column-gap: var(--space-4); }
    .fila__principal { flex-direction: column-reverse; gap: var(--space-1); }
    .fila__principal :global(.fila__datos) { display: none; }
    .fila__titulo { font-size: var(--text-base); }
    .fila__celda:not(.fila__celda--radar) { display: block; }
    .fila :global(.fila__compartir) { justify-self: end; }
  }
  @container (min-width: 1024px) {
    .fila__rejilla { grid-template-columns: var(--row-cols-lg); }
    .fila__celda.fila__celda--radar,
    .fila__celda--fecha > .fila__fecha { display: block; }
    .fila__celda--fecha > .fila__ano { display: none; }
  }

  /* Capas, de abajo arriba: enlace estirado (1), país y sello (1, después en el
     DOM), texto del título (2), créditos, columnas y compartir (3). El área
     táctil de país y sello (H3) solo toma lo que no es de otro control. */
  .fila :global(a:not(.fila__titulo-enlace)),
  .fila :global(button) {
    position: relative;
    z-index: 3;
  }
  .fila :global(.datos a) { z-index: 1; }
  .fila__titulo-texto { position: relative; z-index: 2; }
</style>
