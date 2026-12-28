<script lang="ts">
  import { t } from '$lib/i18n';
  import CatalogEntityPage from '$lib/components/CatalogEntityPage.svelte';

  export let data;
</script>

<CatalogEntityPage
  kind="artista"
  name={data?.nombreArtista ?? ''}
  releases={data?.lanzamientos ?? []}
  emptyMessage={t('ficha.esteArtistaAunNoTieneLanzamientos')}
/>
