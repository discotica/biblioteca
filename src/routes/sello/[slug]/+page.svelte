<script lang="ts">
  import { nombreSello, t } from '$lib/i18n';
  import CatalogEntityPage from '$lib/components/CatalogEntityPage.svelte';

  export let data;
</script>

<CatalogEntityPage
  kind="sello"
  name={nombreSello(data?.nombreSello ?? '')}
  releases={data?.lanzamientos ?? []}
  emptyMessage={t('ficha.esteSelloAunNoTieneLanzamientos')}
/>
