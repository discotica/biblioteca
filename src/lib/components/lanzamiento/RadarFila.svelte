<script lang="ts">
  import { t } from '$lib/i18n';
  // Radar de la fila: solo la silueta, sin ejes ni letras. A este tamaño no se
  // leen valores; sirve para comparar formas de una fila a otra. Los trazos miden
  // 1 px sea cual sea el tamaño (non-scaling-stroke). Sin radar no dibuja nada.
  import { RADAR_AXES, radarSummary } from '$lib/domain/contributionContract';
  import type { Release } from '$lib/domain/releases';

  let { radar }: { radar: Release['radar'] } = $props();

  const CENTER = 20;
  const RADIUS = 19;
  const points = (value: (index: number) => number) =>
    RADAR_AXES.map((_, index) => {
      const angle = -Math.PI / 2 + (index * 2 * Math.PI) / RADAR_AXES.length;
      const distance = (RADIUS * value(index)) / 5;
      return `${(CENTER + distance * Math.cos(angle)).toFixed(2)},${(CENTER + distance * Math.sin(angle)).toFixed(2)}`;
    }).join(' ');

  const outline = points(() => 5);
  const summary = $derived(radarSummary(radar));
  const shape = $derived(points((index) => Number(radar[RADAR_AXES[index]]) || 0));
</script>

{#if summary}
  <svg class="radar-fila" viewBox="0 0 40 40" role="img" aria-label={t('ficha.radarResumen', { resumen: summary })}>
    <polygon class="radar-fila__marco" points={outline} />
    <polygon class="radar-fila__forma" points={shape} />
  </svg>
{/if}

<style>
  .radar-fila { display: block; width: 100%; height: auto; overflow: visible; }
  .radar-fila polygon { stroke-width: 1px; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
  .radar-fila__marco { fill: none; stroke: var(--color-linea); }
  .radar-fila__forma { fill: var(--color-acento-suave); stroke: var(--color-acento); }
</style>
