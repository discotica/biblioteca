<script lang="ts">
  import { t } from '$lib/i18n';
  type Props = {
    /** Texto que se anuncia y, si `showLabel`, se ve en mayúsculas junto a los puntos. */
    label?: string;
    showLabel?: boolean;
    size?: 'sm' | 'md';
    /** Dentro de otro control (p. ej. un botón ocupado): sin rol ni texto propios. */
    decorative?: boolean;
    class?: string;
  };

  let { label = t('ui.cargando'), showLabel = true, size = 'md', decorative = false, class: className = '' }: Props = $props();
</script>

<!-- El indicador actual del catálogo (tres puntos que laten) con los puntos en
     horizontal, como pidió la ronda 3. Se combina con Skeleton. -->
<span
  class="ui-loading ui-loading--{size} {className}"
  role={decorative ? undefined : 'status'}
  aria-label={decorative ? undefined : label}
  aria-hidden={decorative ? 'true' : undefined}
>
  <span class="ui-loading__dots" aria-hidden="true">
    <span class="ui-loading__dot"></span>
    <span class="ui-loading__dot"></span>
    <span class="ui-loading__dot"></span>
  </span>
  {#if !decorative}
    <span class="ui-loading__label" class:sr-only={!showLabel}>{label}</span>
  {/if}
</span>

<style>
  .ui-loading {
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
  }

  .ui-loading__dots {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
  }

  .ui-loading__dot {
    width: var(--loader-dot);
    height: var(--loader-dot);
    border-radius: 50%;
    background: var(--color-acento);
    animation: ui-loading-pulse 1.1s var(--ease-standard) infinite;
  }
  .ui-loading__dot:nth-child(2) { animation-delay: var(--motion-overlay); }
  .ui-loading__dot:nth-child(3) { animation-delay: var(--motion-slow); }

  .ui-loading--sm { gap: var(--space-2); }
  .ui-loading--sm .ui-loading__dots { gap: var(--space-1); }
  .ui-loading--sm .ui-loading__dot { width: var(--loader-dot-sm); height: var(--loader-dot-sm); background: currentColor; }

  .ui-loading__label {
    font-size: var(--text-xs);
    font-weight: 700;
    letter-spacing: var(--nav-letter-spacing);
    text-transform: uppercase;
    color: var(--color-texto-tenue);
  }

  @keyframes ui-loading-pulse {
    0%, 100% { opacity: .18; transform: scale(.75); }
    50% { opacity: 1; transform: scale(1); }
  }

  /* Sin movimiento: los puntos quedan visibles a media intensidad. */
  @media (prefers-reduced-motion: reduce) {
    .ui-loading__dot { animation: none; opacity: .6; }
  }
</style>
