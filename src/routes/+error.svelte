<script lang="ts">
  import { t } from '$lib/i18n';
  import { page } from '$app/stores';
  import AccesoPagina from '$lib/components/account/AccesoPagina.svelte';
  import AccesoTitulo from '$lib/components/account/AccesoTitulo.svelte';
  import { Button, FormPanel } from '$lib/ui';

  $: notFound = $page.status === 404;
  $: message = notFound ? t('armazon.noEncontramosEstaPagina') : t('armazon.algoSalioMal');
  $: detail = notFound
    ? t('armazon.elEnlacePuedeEstarMalEscrito')
    : t('armazon.noPudimosMostrarEstaPaginaIntentalo');
</script>

<svelte:head>
  <title>{notFound ? t('armazon.paginaNoEncontrada') : t('armazon.error')} — Biblioteca Discótica</title>
</svelte:head>

<!-- Tablero M (U33): 404 y error comparten pantalla, en el panel de 480 sobre el campo de puntos. -->
<AccesoPagina contenedor="narrow" alinea="centro">
  <FormPanel size="narrow" role="alert">
    <AccesoTitulo titulo={message}>{detail}</AccesoTitulo>

    {#snippet actions()}
      <Button href="/" size="form" block>{t('comun.volverAlCatalogo')}</Button>
    {/snippet}
  </FormPanel>
</AccesoPagina>
