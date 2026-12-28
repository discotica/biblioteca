<script lang="ts">
  import { t } from '$lib/i18n';
  import { onMount } from 'svelte';
  import IconButton from './IconButton.svelte';
  import { readViewPreference, writeViewPreference, type ViewMode } from './viewPreference';

  type Props = {
    value?: ViewMode;
    /**
     * Contexto que se recuerda por separado (p. ej. "inicio", "coleccion").
     * Sin contexto no se guarda nada.
     */
    context?: string;
    onchange?: (mode: ViewMode) => void;
    label?: string;
    size?: 'sm' | 'md';
    class?: string;
  };

  let { value = $bindable('grid'), context, onchange, label = t('ui.vista'), size = 'md', class: className = '' }: Props = $props();

  // Al montar recupera la preferencia guardada. Para evitar un cambio visible
  // tras el primer pintado, la vista puede leerla antes con readViewPreference.
  onMount(() => {
    if (!context) return;
    const stored = readViewPreference(context);
    if (stored && stored !== value) {
      value = stored;
      onchange?.(stored);
    }
  });

  function select(mode: ViewMode) {
    if (mode === value) return;
    value = mode;
    if (context) writeViewPreference(context, mode);
    onchange?.(mode);
  }
</script>

<!-- Desktop: el par Grilla / Lista con el activo marcado. Móvil (≤768): un
     solo botón que alterna; su ícono y su nombre dicen a qué vista lleva, así
     no hay dos íconos casi iguales que leer a 360 px. -->
<div class="ui-view-toggle ui-view-toggle--{size} {className}" role="group" aria-label={label}>
  <IconButton class="ui-view-toggle__par" icon="grilla" label={t('ui.grilla')} {size} pressed={value === 'grid'} onclick={() => select('grid')} />
  <IconButton class="ui-view-toggle__par" icon="lista" label={t('ui.lista')} {size} pressed={value === 'list'} tooltipAlign="end" onclick={() => select('list')} />
  <IconButton
    class="ui-view-toggle__alterna"
    icon={value === 'grid' ? 'lista' : 'grilla'}
    label={value === 'grid' ? t('ui.verComoLista') : t('ui.verComoGrilla')}
    {size}
    tooltipAlign="end"
    onclick={() => select(value === 'grid' ? 'list' : 'grid')}
  />
</div>

<style>
  /* Sin marco propio: mide lo mismo que la paginación y "Ordenar por" de su línea. */
  .ui-view-toggle {
    display: inline-flex;
    gap: var(--space-1);
  }
  /* En sm (32) la separación completa los 44 de cada objetivo sin solaparlos. */
  .ui-view-toggle--sm { gap: calc(var(--target-touch) - var(--button-h-sm)); }

  .ui-view-toggle :global(.ui-icon-btn.ui-view-toggle__alterna) { display: none; }
  @media (max-width: 768px) {
    .ui-view-toggle :global(.ui-icon-btn.ui-view-toggle__par) { display: none; }
    .ui-view-toggle :global(.ui-icon-btn.ui-view-toggle__alterna) { display: inline-flex; }
  }
</style>
