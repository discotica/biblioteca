<script lang="ts">
  // Traducciones del Estudio (I7, spec-traduccion-pt), solo para administración.
  // Cada texto de la interfaz con su portugués: se corrige en la misma fila y el
  // sitio lo muestra en la siguiente carga, sin publicar. La lista entera llega
  // de una vez, así que buscar y filtrar no espera a la red. El layout ya
  // comprobó sesión, rol e interruptor; la base vuelve a comprobar cada cambio.
  import { onMount, tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { getStudioContext } from '$lib/components/estudio/context';
  import { ToolHeader } from '$lib/layouts';
  import { Button, EmptyState, ErrorState, Field, LoadingIndicator, Notice, Pagination, SegmentedControl, Select, StatusDot, Textarea } from '$lib/ui';
  import {
    TRANSLATIONS_PAGE_SIZE,
    TRANSLATION_STATUS,
    describeTranslationError,
    filterTranslations,
    groupBySurface,
    lengthExcess,
    problemaDe,
    sortTranslations,
    surfaceOptions,
    translationFilterFromSlug,
    translationFilterOptions,
    translationsHref,
    withSourceEdges,
    type TranslationFilter,
    type TranslationQuery,
    type TranslationRow
  } from '$lib/domain/translationsStudio';
  import { listTranslations, saveTranslation } from '$lib/services/adminTranslations';

  const studio = getStudioContext();

  // Estado de la URL: ?estado=, ?superficie=, ?q= y ?p=.
  const filter = $derived(translationFilterFromSlug(page.url.searchParams.get('estado')));
  const surface = $derived(page.url.searchParams.get('superficie') ?? '');
  const urlQuery = $derived(page.url.searchParams.get('q') ?? '');

  let rows = $state.raw<TranslationRow[] | null>(null);
  let loading = $state(false);
  let listError = $state('');
  let query = $state('');
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  /** Última búsqueda que esta vista puso en la URL: no se vuelve a copiar al campo. */
  let pushedQuery = '';

  const all = $derived(rows ?? []);
  const found = $derived(filterTranslations(all, { filter, surface, query: urlQuery }));
  const totalPages = $derived(Math.max(1, Math.ceil(found.length / TRANSLATIONS_PAGE_SIZE)));
  const pageNumber = $derived(Math.min(totalPages, Math.max(1, Number(page.url.searchParams.get('p')) || 1)));
  const visible = $derived(found.slice((pageNumber - 1) * TRANSLATIONS_PAGE_SIZE, pageNumber * TRANSLATIONS_PAGE_SIZE));
  const groups = $derived(groupBySurface(visible));
  const filterOptions = $derived(translationFilterOptions(all, filter));
  const surfaces = $derived([{ value: '', label: 'Todas las secciones' }, ...surfaceOptions(all)]);
  const hasFilters = $derived(filter !== 'all' || Boolean(surface) || Boolean(urlQuery));

  async function load() {
    loading = true;
    listError = '';
    try {
      rows = sortTranslations(await listTranslations());
    } catch (cause) {
      listError = describeTranslationError(cause as never);
    } finally {
      loading = false;
    }
  }
  onMount(load);

  // La búsqueda escrita sigue a la URL (atrás y adelante), salvo la que acaba de poner esta vista.
  $effect(() => {
    const next = urlQuery;
    if (next !== pushedQuery) query = next;
    pushedQuery = next;
  });

  /** Lo último pedido: dos cambios seguidos se suman aunque la URL todavía no refleje el primero. */
  let target: { filter: TranslationFilter; surface: string } | null = null;
  async function go(next: TranslationQuery) {
    clearTimeout(searchTimer);
    pushedQuery = (next.query ?? query).trim();
    const wanted = { filter: next.filter ?? target?.filter ?? filter, surface: next.surface ?? target?.surface ?? surface };
    target = wanted;
    await goto(translationsHref({ query, ...next, ...wanted }), { replaceState: true, keepFocus: true, noScroll: true });
    if (target === wanted) target = null;
  }
  function scheduleSearch() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => go({}), 300);
  }
  function clearFilters() {
    query = '';
    go({ filter: 'all', surface: '', query: '' });
  }

  // ---- Edición en la fila ----------------------------------------------------------------------
  let editing = $state<string | null>(null);
  let draft = $state('');
  let busy = $state<string | null>(null);
  let rowError = $state<{ clave: string; text: string } | null>(null);

  const cell = (clave: string) => document.querySelector<HTMLElement>(`[data-traduccion="${CSS.escape(clave)}"]`);

  async function edit(row: TranslationRow, text = row.texto ?? '') {
    editing = row.clave;
    draft = text.trim();
    rowError = null;
    await tick();
    const field = cell(row.clave)?.querySelector('textarea');
    field?.focus();
    field?.setSelectionRange(field.value.length, field.value.length);
  }

  async function cancel(clave: string) {
    if (busy) return;
    editing = null;
    rowError = null;
    await tick();
    cell(clave)?.querySelector('button')?.focus();
  }

  async function save(row: TranslationRow, written: string) {
    if (busy) return;
    const texto = withSourceEdges(row.texto_es, written);
    const problem = problemaDe(row.texto_es, texto);
    if (problem) {
      rowError = { clave: row.clave, text: problem };
      return;
    }
    busy = row.clave;
    rowError = null;
    // Con un filtro puesto, la fila puede salir de la lista al guardar: el foco pasa a la siguiente.
    const next = visible[visible.findIndex((entry) => entry.clave === row.clave) + 1]?.clave;
    try {
      const saved = await saveTranslation(row, texto);
      rows = all.map((entry) => (entry.clave === saved.clave ? saved : entry));
      editing = null;
      studio.refreshCounts();
      await tick();
      (cell(row.clave) ?? (next ? cell(next) : null))?.querySelector('button')?.focus();
    } catch (cause) {
      rowError = { clave: row.clave, text: describeTranslationError(cause as never) };
    } finally {
      busy = null;
    }
  }

  function onEditorKeydown(event: KeyboardEvent, row: TranslationRow) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      void cancel(row.clave);
    } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void save(row, draft);
    }
  }
</script>

<svelte:head><title>Traducciones · Estudio — Discótica</title></svelte:head>

<div class="trad">
  <ToolHeader title="Traducciones" />

  <div class="trad__toolbar" role="search" aria-label="Buscar en traducciones">
    <Field
      class="trad__search"
      type="search"
      icon="buscar"
      label="Buscar en traducciones"
      hideLabel
      placeholder="Texto o clave"
      bind:value={query}
      oninput={scheduleSearch}
      onkeydown={(event: KeyboardEvent) => { if (event.key === 'Enter') go({}); }}
    />
    <Select label="Sección" hideLabel options={surfaces} value={surface} onchange={(value: string) => go({ surface: value })} class="trad__surface" />
    <SegmentedControl label="Mostrar" options={filterOptions} value={filter} onchange={(value) => go({ filter: value as TranslationFilter })} />
  </div>

  <section class="trad__card" aria-label="Traducciones">
    {#if loading && !rows}
      <div class="trad__state"><LoadingIndicator label="Cargando traducciones" /></div>
    {:else if listError}
      <ErrorState size="inline" message={listError} onaction={load} retrying={loading} />
    {:else if !visible.length}
      <EmptyState
        size="inline"
        class="trad__empty"
        icon={hasFilters ? 'buscar' : 'portugues'}
        message={hasFilters ? 'Sin resultados' : 'Sin traducciones'}
        detail={hasFilters ? 'Prueba otra búsqueda o quita los filtros.' : undefined}
        actionLabel={hasFilters ? 'Quitar filtros' : undefined}
        onaction={hasFilters ? clearFilters : undefined}
      />
    {:else}
      <table class="trad__table">
        <thead>
          <tr>
            <th scope="col" class="col-clave">Clave</th>
            <th scope="col" class="col-es">Español</th>
            <th scope="col" class="col-pt">Português</th>
            <th scope="col" class="col-estado">Estado</th>
          </tr>
        </thead>
        {#each groups as group (group.surface)}
          <tbody>
            <tr class="trad__group"><th colspan="4" scope="rowgroup">{group.label}</th></tr>
            {#each group.rows as row (row.clave)}
              {@const status = TRANSLATION_STATUS[row.estado]}
              {@const outdated = row.estado === 'desactualizada'}
              {@const excess = lengthExcess(row.texto_es, editing === row.clave ? draft : row.texto ?? '')}
              <tr class:is-editing={editing === row.clave} data-traduccion={row.clave}>
                <td class="col-clave"><code>{row.clave.slice(row.superficie.length + 1)}</code></td>
                <td class="col-es" lang="es">
                  {#if outdated && row.texto_es_fuente}<del>{row.texto_es_fuente}</del>{/if}
                  <span>{row.texto_es}</span>
                </td>
                <td class="col-pt">
                  {#if editing === row.clave}
                    <!-- svelte-ignore a11y_no_static_element_interactions -->
                    <div class="trad__editor" onkeydown={(event) => onEditorKeydown(event, row)}>
                      <Textarea label={`Português de ${row.clave}`} hideLabel rows={draft.length > 80 ? 4 : 2} lang="pt-BR" bind:value={draft} error={rowError?.clave === row.clave ? rowError.text : undefined} />
                      <div class="trad__actions">
                        <Button size="sm" loading={busy === row.clave} onclick={() => save(row, draft)}>Guardar</Button>
                        <Button size="sm" variant="ghost" disabled={busy === row.clave} onclick={() => cancel(row.clave)}>Cancelar</Button>
                        {#if excess}<span class="trad__long">{excess} % más largo que el español</span>{/if}
                      </div>
                    </div>
                  {:else}
                    <button type="button" class="trad__text" class:is-missing={!row.texto} lang={row.texto ? 'pt-BR' : undefined} title="Editar" onclick={() => edit(row)}>
                      <span class="sr-only">Editar: </span>{row.texto ?? 'Sin traducir'}
                    </button>
                    {#if excess}<span class="trad__long">{excess} % más largo que el español</span>{/if}
                    {#if row.propuesta}
                      <p class="trad__proposal">
                        <span class="trad__proposal-label">Propuesta</span>
                        <span lang="pt-BR">{row.propuesta}</span>
                        <Button size="sm" variant="secondary" loading={busy === row.clave} aria-label={`Usar la propuesta de ${row.clave}`} onclick={() => save(row, row.propuesta ?? '')}>Usar</Button>
                      </p>
                    {/if}
                    {#if rowError?.clave === row.clave}<Notice tone="error">{rowError.text}</Notice>{/if}
                  {/if}
                </td>
                <td class="col-estado">
                  <StatusDot tone={status.tone} label={status.label} description={status.help} />
                  {#if row.texto && row.estado !== 'revisada' && editing !== row.clave}
                    <Button size="sm" variant="ghost" disabled={busy === row.clave} aria-label={`Marcar revisada: ${row.clave}`} onclick={() => save(row, row.texto ?? '')}>Marcar revisada</Button>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        {/each}
      </table>
      <footer class="trad__foot">
        <span>{((pageNumber - 1) * TRANSLATIONS_PAGE_SIZE + 1).toLocaleString('es-CO')}–{Math.min(pageNumber * TRANSLATIONS_PAGE_SIZE, found.length).toLocaleString('es-CO')} de {found.length.toLocaleString('es-CO')}</span>
        <Pagination page={pageNumber} {totalPages} size="sm" label="Páginas de traducciones" onchange={(next) => go({ page: next })} />
      </footer>
    {/if}
  </section>
</div>

<style>
  /* ---- Traducciones (I7). La tabla y el ritmo de Diccionarios; las filas crecen con el texto. ---- */
  .trad { color: var(--color-texto); }
  .trad__state { display: grid; place-items: center; min-height: 16rem; }

  .trad__toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--tool-gap-row);
    margin-bottom: var(--tool-gap-header);
  }
  .trad__toolbar :global(.trad__search) { flex: 1 1 16rem; min-width: 0; }
  .trad__toolbar :global(.trad__surface) { flex: 0 1 14rem; }

  .trad__card {
    overflow: hidden;
    border: 1px solid var(--color-borde);
    border-radius: var(--radius-sm);
    background: var(--color-panel);
  }
  .trad__foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2) var(--space-3);
    padding: var(--space-2) var(--tool-pad-cell);
    border-top: 1px solid var(--color-borde);
    color: var(--color-texto-tenue);
    font-size: var(--text-2xs);
    font-variant-numeric: tabular-nums;
  }

  .trad__table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .trad__table thead th {
    height: var(--density-row-h);
    padding: 0 var(--tool-pad-cell);
    color: var(--color-texto-tenue);
    font-size: var(--text-2xs);
    font-weight: 700;
    letter-spacing: var(--nav-letter-spacing);
    text-align: left;
    text-transform: uppercase;
    white-space: nowrap;
  }
  .trad__table .col-clave { width: 18%; }
  .trad__table .col-estado { width: 11rem; }

  .trad__group th {
    padding: var(--space-3) var(--tool-pad-cell) var(--space-2);
    border-top: 1px solid var(--color-borde);
    background: var(--color-superficie-1);
    color: var(--color-texto);
    font-size: var(--text-sm);
    font-weight: 700;
    text-align: left;
  }
  .trad__table td {
    padding: var(--space-3) var(--tool-pad-cell);
    border-top: 1px solid var(--color-borde);
    color: var(--color-texto-alto);
    font-size: var(--text-sm);
    line-height: 1.45;
    vertical-align: top;
  }
  .trad__table tbody tr:not(.trad__group):hover,
  .trad__table tr.is-editing { background: var(--color-superficie-1); }

  .col-clave code {
    color: var(--color-texto-tenue);
    font-family: inherit;
    font-size: var(--text-2xs);
    overflow-wrap: anywhere;
  }
  .col-es del { display: block; color: var(--color-texto-tenue); }
  .col-es,
  .trad__text { white-space: pre-line; }

  /* El texto es el botón de editar; el área táctil llega a 44 sin separar las filas. */
  .trad__text {
    position: relative;
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-texto);
    font: inherit;
    text-align: left;
    cursor: text;
  }
  .trad__text::after { content: ''; position: absolute; inset: calc(var(--space-3) * -1) 0; }
  .trad__text:hover { text-decoration: underline; text-decoration-color: var(--color-linea-fuerte); text-underline-offset: .25em; }
  .trad__text:focus-visible { outline: 2px solid var(--color-acento); outline-offset: 2px; }
  .trad__text.is-missing { color: var(--color-texto-tenue); }

  .trad__actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); margin-top: var(--space-2); }
  .trad__long { color: var(--color-texto-tenue); font-size: var(--text-2xs); }
  .trad__proposal { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1) var(--space-2); margin: var(--space-3) 0 0; }
  .trad__proposal-label { color: var(--color-texto-tenue); font-size: var(--text-2xs); }
  .col-estado :global(.ui-btn) { margin: var(--space-1) 0 0 calc(var(--space-3) * -1); }

  .trad__card > :global(.trad__empty) { align-items: center; padding-block: var(--space-8); text-align: center; }

  /* Móvil: cada texto es un bloque, con la clave arriba y el estado al pie. */
  @media (max-width: 767px) {
    .trad__toolbar { display: grid; grid-template-columns: minmax(0, 1fr); }
    .trad__table thead { display: none; }
    .trad__table,
    .trad__table tbody,
    .trad__group,
    .trad__group th { display: block; }
    .trad__table tbody tr:not(.trad__group) { display: grid; gap: var(--space-2); padding: var(--tool-pad-item-y) var(--tool-pad-item-x); border-top: 1px solid var(--color-borde); }
    .trad__table td { display: block; padding: 0; border: 0; }
    .trad__table .col-clave,
    .trad__table .col-estado { width: auto; }
    .col-es { color: var(--color-texto-medio); }
    .col-estado { display: flex; align-items: center; justify-content: space-between; }
    .col-estado :global(.ui-btn) { margin: 0; }
  }
</style>
