<script lang="ts">
  import { t } from '$lib/i18n';
  // Nombres de las columnas del modo lista. Solo se ve cuando la fila tiene
  // columnas (mismos anchos y tokens que LanzamientoFila). Es una ayuda visual:
  // cada fila ya se entiende sola con lector de pantalla.
</script>

<div class="cabecera" aria-hidden="true">
  <div class="cabecera__rejilla">
    <span class="cabecera__lanzamiento">{t('comun.lanzamiento')}</span>
    <span>{t('comun.generos')}</span>
    <span>{t('comun.pais')}</span>
    <span>{t('comun.sello')}</span>
    <span>{t('comun.fecha')}</span>
    <span class="cabecera__radar">{t('comun.radar')}</span>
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
