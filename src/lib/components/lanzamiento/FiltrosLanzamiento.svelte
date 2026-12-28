<script lang="ts">
  import { nombreGenero, nombrePais, t } from '$lib/i18n';
  // Géneros o países de la fila: nombres enlazados separados por comas, sin chip.
  // Cada uno filtra el catálogo por ese valor, como el país de la tarjeta. La
  // línea se parte entre nombres, nunca dentro de uno, y no pasa de tres líneas.
  import { goto } from '$app/navigation';
  import { filterHref, isModifiedClick } from './lanzamiento';

  type Props = {
    kind: 'pais' | 'genero';
    values: string[];
    /** Los que no se muestran: solo cuentan para "+N". */
    more?: string[];
    /** Búsqueda actual (`$page.url.search`), para conservar los filtros. */
    search: string;
  };

  let { kind, values, more = [], search }: Props = $props();

  const nombreFiltro = (tipo: Props['kind'], valor: string) => (tipo === 'pais' ? nombrePais(valor) : nombreGenero(valor));
  const mas = $derived(more.map((valor) => nombreFiltro(kind, valor)).join(', '));

  function onclick(event: MouseEvent, href: string) {
    if (isModifiedClick(event)) return;
    event.preventDefault();
    goto(href, { invalidateAll: true });
  }
</script>

{#if values.length}
  <p class="enlaces">
    {#each values as value, index (value)}
      {@const href = filterHref(kind, value, search)}
      <span class="enlaces__nombre"><a {href} title={nombreFiltro(kind, value)} onclick={(event) => onclick(event, href)}>{nombreFiltro(kind, value)}</a>{#if index < values.length - 1}<span aria-hidden="true">,</span>{/if}</span>
    {/each}
    {#if more.length}
      <span class="enlaces__mas" title={mas}>+{more.length}<span class="sr-only"> {t('ficha.masLista', { lista: mas })}</span></span>
    {/if}
  </p>
{/if}

<style>
  .enlaces {
    display: flex;
    flex-wrap: wrap;
    column-gap: .35em;
    min-width: 0;
    max-height: 3lh;
    margin: 0;
    overflow: hidden;
    font-size: var(--text-xs);
    line-height: 1.4;
  }
  .enlaces__nombre { display: flex; min-width: 0; max-width: 100%; }
  .enlaces a {
    min-width: 0;
    overflow: hidden;
    color: inherit;
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
    transition: color var(--motion-fast) var(--ease-standard);
  }
  .enlaces a:hover { color: var(--color-texto); text-decoration: underline; }
  /* Hacia dentro: el bloque recorta lo que sobresale. */
  .enlaces a:focus-visible { outline: 2px solid var(--focus-ring-color); outline-offset: -2px; border-radius: var(--radius-xs); }
  .enlaces__mas { color: var(--color-texto-tenue); }
</style>
