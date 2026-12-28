<script lang="ts">
  // Nombre escrito por una persona que puede traer una barra: «Recién Prensados |
  // Octubre 2026» o, pegada, «Recién Prensados│Noviembre 2026» (│, U+2502, que
  // Work Sans no tiene). Las dos se ven igual: « | » con margen a los lados, en
  // em, porque el interletrado negativo de los títulos la pega a las palabras.
  // Solo al mostrarlo: el nombre guardado no cambia. En los enlaces compartidos,
  // vp_loose_bar (static/vista-previa.php).
  type Props = { texto: string };

  let { texto }: Props = $props();

  const partes = $derived(texto.split(/\s*[|│]\s*/));
</script>

{#each partes as parte, index (index)}{#if index > 0}{' '}<span class="ui-barra">|</span>{' '}{/if}{parte}{/each}

<style>
  .ui-barra { margin-inline: .16em; }
</style>
