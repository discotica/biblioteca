<script>
  import { t } from '$lib/i18n';
  // Búsqueda del inicio en desktop (U10b, >768): el campo de texto es el
  // disparador. Cerrado ocupa toda la fila y cede a las chips solo lo que miden,
  // que entran por la derecha; no baja de --franja-buscador-w (se ven las
  // que caben, cuatro como mucho, y el resto va en «N más»). Un clic o empezar a escribir lo amplía
  // hasta el ancho del panel, muestra la × y despliega el panel; las chips
  // siguen a su derecha, en el mismo sitio. Sin bienvenida ni nota
  // beta (`compacta`) lleva el título a su izquierda, sobre la banda reducida de
  // la franja; con criterios el título se pliega y el campo toma su sitio.
  // Un foco (Tab, el cierre de la bienvenida o de la nota) no abre.
  // Cierran la × y el segundo Esc, que dejan el foco en el campo, y un clic
  // fuera, que lo quita. Fuera es todo menos el campo (con sus sugerencias), las
  // chips y el panel: también el título y lo que queda vacío en la banda. Cerrar conserva el texto, los filtros y el radar.
  // En móvil solo se ven las chips, como banda bajo MobileSearchBar; allí la
  // región de búsqueda es la barra (U10b-2), así que esta deja de serlo.
  import { onMount, tick } from 'svelte';
  import { MOBILE_QUERY } from '$lib/ui/breakpoints';
  import IconButton from '$lib/ui/IconButton.svelte';
  import SearchCombobox from '$lib/components/SearchCombobox.svelte';
  import ActiveSearchPills from '$lib/components/ActiveSearchPills.svelte';
  import HomeFilterPanel from './HomeFilterPanel.svelte';

  export let open = false;
  export let lanzamientos = [];
  export let valores;
  export let pills = [];
  export let radarRef = null;
  export let inputEl = null;
  /** Banda reducida de la franja (sin bienvenida ni nota): título a la izquierda del campo. */
  export let compacta = false;
  export let titulo = '';
  /** Hay criterios de búsqueda: el título de la banda se pliega. */
  export let conCriterios = false;

  const panelId = 'panel-busqueda';
  const DENTRO = '.home-search__field, .active-pills-outside, .home-search__close, .filtros-wrap';
  const mobileQuery = window.matchMedia(MOBILE_QUERY);
  let region;
  let mobile = mobileQuery.matches;
  /** Lo que miden las chips en una sola línea: es lo que el campo les cede. */
  let chipsAncho = 0;
  const MAX_CHIPS = 4;
  let limite = MAX_CHIPS;
  /** Hasta que la página se asienta, el campo toma su ancho sin transición. */
  let asentada = false;

  function medirChips(node, _pills) {
    const medir = () => {
      const items = Array.from(node.querySelectorAll('.pills > li'));
      if (!items.length) return;
      // No caben en una línea: una menos a la vista, que pasa a «N más».
      if (!mobile && limite > 1 && items.length > 1 && items.at(-1).offsetTop > items[0].offsetTop) {
        limite = Math.min(limite, pills.length) - 1;
        void tick().then(medir);
        return;
      }
      const gap = parseFloat(getComputedStyle(items[0].parentElement).columnGap) || 0;
      const ancho = items.reduce((total, item) => total + item.getBoundingClientRect().width, gap * (items.length - 1));
      chipsAncho = Math.ceil(ancho);
    };
    medir();
    // La fuente, al llegar, cambia lo que miden.
    const observer = new ResizeObserver(medir);
    observer.observe(node);
    return {
      update() {
        // Con «N más» abierto no se recoloca nada: se está quitando chips desde ahí.
        if (!node.querySelector('.pills__mas-panel')) limite = MAX_CHIPS;
        void tick().then(medir);
      },
      destroy: () => observer.disconnect()
    };
  }

  function abrir() {
    open = true;
  }

  async function cerrar() {
    open = false;
    await tick();
    inputEl?.focus({ preventScroll: true });
  }

  onMount(() => {
    // dropdownMenu (overlay.ts) no encaja: mueve el foco al abrir, lo devuelve
    // al cerrar y anula el pointerdown de fuera, y aquí el clic en un
    // resultado tiene que llegar a su destino.
    const onPointerDown = (event) => {
      if (!region || event.target.closest?.(DENTRO)) return;
      if (region.contains(event.target)) inputEl?.blur();
      open = false;
    };
    const onBreakpoint = () => (mobile = mobileQuery.matches);
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => (asentada = true))));
    document.addEventListener('pointerdown', onPointerDown, true);
    mobileQuery.addEventListener?.('change', onBreakpoint);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointerdown', onPointerDown, true);
      mobileQuery.removeEventListener?.('change', onBreakpoint);
    };
  });
</script>

<div
  class="home-search l-container l-container--wide"
  role={mobile ? undefined : 'search'}
  aria-label={mobile ? undefined : t('catalogo.catalogo')}
  bind:this={region}
  class:home-search--compacta={compacta}
  class:home-search--asentada={asentada}
>
  <div class="home-search__row" class:home-search__row--open={open} class:home-search__row--chips={pills.length > 0} style:--chips-ancho="{chipsAncho}px">
    <div class="home-search__linea">
      <!-- Plegado sigue siendo el h1 de la página para los lectores de pantalla. -->
      {#if compacta && titulo}<h1 class="home-search__titulo" class:home-search__titulo--plegado={conCriterios}>{titulo}</h1>{/if}
      <div class="home-search__field">
        <SearchCombobox
          {lanzamientos}
          {valores}
          bind:inputEl
          on:filtrar
          on:activate={abrir}
          on:escape={cerrar}
        />
      </div>
    </div>
    {#if open}
      <IconButton
        class="home-search__close"
        icon="cerrar"
        label={t('catalogo.cerrarBusqueda')}
        size="lg"
        tooltipAlign="end"
        aria-expanded="true"
        aria-controls={panelId}
        onclick={cerrar}
      />
    {/if}
    {#if pills.length}
      <div class="active-pills-outside" use:medirChips={pills}>
        <ActiveSearchPills {pills} align="end" limit={mobile ? 0 : limite} on:remove />
      </div>
    {/if}
  </div>

  <HomeFilterPanel
    id={panelId}
    {open}
    {lanzamientos}
    {valores}
    bind:radarRef
    on:filtrar
    on:filtrarRadar
    on:reset
  />
</div>

<style>
  .home-search {
    --campo-h: var(--franja-buscador-h);
    --campo-margen: 0px;
    /* Lo menos que mide con chips al lado: 560, o media fila si no cabe. */
    --campo-min: min(var(--franja-buscador-w), 50%);
    /* Lo que el campo cede a la × (con el panel abierto) y a las chips. */
    --cede-cierre: 0px;
    --cede-chips: 0px;
    position: relative;
    z-index: var(--layer-raised);
    margin: var(--space-5) auto var(--space-4);
    /* Mientras el campo se encoge, las chips entran desde fuera de la fila. */
    overflow-x: clip;
  }

  .home-search__row {
    position: relative;
    display: flex;
    align-items: center;
  }
  .home-search__row--open { --cede-cierre: calc(var(--button-h-lg) + var(--space-2)); }
  .home-search__row--chips { --cede-chips: calc(var(--chips-ancho) + var(--space-5)); }

  /* Título (en la banda) y campo. Siempre con un ancho explícito: es lo que se
     anima al llegar las chips y al abrir y cerrar el panel. */
  .home-search__linea {
    flex: none;
    display: flex;
    align-items: center;
    box-sizing: border-box;
    width: max(var(--campo-min), 100% - var(--cede-cierre) - var(--cede-chips));
    min-width: 0;
  }
  .home-search--asentada .home-search__linea { transition: width var(--motion-campo) var(--ease-campo); }
  .home-search__field { flex: 1 1 0; min-width: 0; }

  .home-search__field :global(.busqueda-input-row),
  .home-search__field :global(.busqueda-input-row:focus-within) {
    min-height: var(--campo-h);
    background: var(--color-panel);
  }

  /* La × no ocupa sitio en la fila: el campo le abre el hueco al crecer. */
  .home-search__row :global(.home-search__close) {
    position: absolute;
    top: calc(var(--campo-margen) + (var(--campo-h) - var(--button-h-lg)) / 2);
    right: 0;
  }

  /* Las chips van detrás del campo con su propio ancho y se deslizan con su
     borde mientras él les hace sitio. Miden lo que el campo de alto: si aun
     así ocuparan dos líneas, la fila no crece. */
  .active-pills-outside {
    flex: none;
    display: flex;
    align-items: center;
    height: var(--campo-h);
    box-sizing: border-box;
    width: max-content;
    max-width: calc(100% - var(--campo-min) - var(--space-5) - var(--cede-cierre));
    margin-inline-start: var(--space-5);
  }
  .home-search :global(.filtros-wrap) { margin-top: var(--space-3); }

  /* Banda reducida (franja sin bienvenida ni nota): título + campo sobre el campo
     de pulso, centrados en la banda. La fila mide lo mismo abierta y cerrada: el
     panel cae debajo sin mover el campo. */
  .home-search--compacta {
    --campo-h: var(--franja-buscador-h-reducida);
    --campo-margen: calc((var(--franja-h-reducida) - var(--franja-buscador-h-reducida)) / 2);
    margin: 0 auto var(--space-4);
  }
  .home-search--compacta .home-search__row {
    box-sizing: border-box;
    min-height: var(--franja-h-reducida);
    padding-block: var(--campo-margen);
  }
  .home-search__titulo {
    flex: none;
    box-sizing: border-box;
    max-width: var(--franja-titulo-reducido-w);
    margin: 0;
    padding-inline-end: var(--space-5);
    overflow: hidden;
    color: var(--color-texto);
    font-size: var(--text-franja-reducida);
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1.1429;
    white-space: nowrap;
    transition:
      max-width var(--motion-campo) var(--ease-campo),
      padding var(--motion-campo) var(--ease-campo),
      opacity var(--motion-base) var(--ease-standard);
  }
  .home-search__titulo--plegado { max-width: 0; padding-inline-end: 0; opacity: 0; }

  @media (prefers-reduced-motion: reduce) {
    .home-search--asentada .home-search__linea,
    .home-search__titulo { transition: none; }
  }

  /* En móvil buscar y filtrar viven en MobileSearchBar y la hoja: aquí solo
     quedan las chips, en banda bajo la barra. Sin chips la región no ocupa. */
  @media (max-width: 768px) {
    .home-search,
    .home-search--compacta { margin-top: 0; margin-bottom: 0; }
    .home-search__row,
    .home-search--compacta .home-search__row { display: block; min-height: 0; padding: 0; }
    .home-search__linea,
    .home-search :global(.home-search__close) { display: none; }
    .active-pills-outside { display: block; width: auto; max-width: none; height: auto; margin: 0; }
  }
</style>
