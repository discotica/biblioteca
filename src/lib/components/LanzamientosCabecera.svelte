<script lang="ts">
  // Nombres de las columnas del modo lista. Solo se ve cuando la fila tiene
  // columnas (mismos anchos y tokens que LanzamientoFila). Es una ayuda visual:
  // cada fila ya se entiende sola con lector de pantalla.
</script>

<div class="cabecera" aria-hidden="true">
  <div class="cabecera__rejilla">
    <span class="cabecera__lanzamiento">Lanzamiento</span>
    <span>Géneros</span>
    <span>País</span>
    <span>Sello</span>
    <span>Fecha</span>
    <span class="cabecera__radar">Radar</span>
  </div>
</div>

<style>
  .cabecera { container-type: inline-size; width: 100%; }
  .cabecera__rejilla {
    display: none;
    column-gap: var(--space-4);
    padding: var(--space-2);
    border-bottom: 1px solid var(--color-linea-sutil);
    color: var(--color-texto-tenue);
    font-size: var(--text-2xs);
    font-weight: 600;
    line-height: 1.43;
  }
  .cabecera__lanzamiento { grid-column: 2; }
  .cabecera__radar { display: none; }
  @container (min-width: 680px) {
    .cabecera__rejilla { display: grid; grid-template-columns: var(--row-cols-md); }
  }
  @container (min-width: 1024px) {
    .cabecera__rejilla { grid-template-columns: var(--row-cols-lg); }
    .cabecera__radar { display: block; }
  }
</style>
