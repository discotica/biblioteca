<script>
  import { onMount, setContext } from 'svelte';
  import { page } from '$app/stores';
  import { afterNavigate } from '$app/navigation';
  import ConsentimientoAnalitica from '$lib/components/ConsentimientoAnalitica.svelte';
  import AvisoIdioma from '$lib/components/AvisoIdioma.svelte';
  import { initAnalytics, trackPageView } from '$lib/analytics';
  import Header from '$lib/components/Header.svelte';
  import Footer from '$lib/components/Footer.svelte';
  import '$lib/styles/styles.css';
  import { WELCOME_SESSION_CONTEXT, readInitialWelcomePath } from '$lib/ui/welcomeSession';
  import { usarIdioma } from '$lib/i18n';
  import { pedirCorrecciones, textosCargados, textosCorregidos, versionTextos } from '$lib/i18n/cargar';
  export let data;

  // Único sitio donde cambia el idioma. Va antes de pintar, y la clave de abajo vuelve a montar la
  // página para que todos los textos se lean de nuevo.
  function aplicarIdioma(idioma, _version) {
    usarIdioma(idioma, textosCargados(), textosCorregidos());
    if (typeof document !== 'undefined') document.documentElement.lang = idioma;
  }
  $: aplicarIdioma(data.idioma, $versionTextos);

  // Las correcciones llegan tras el primer pintado. Si alguien ya está usando la página, quedan
  // guardadas y salen en la siguiente carga.
  let tocada = false;
  $: if (data.idioma !== 'es') void pedirCorrecciones(() => !tocada).catch(() => {});

  // E20 owns only this tab-session route marker. It is created once in the
  // root layout so a later in-app navigation to / can never look like a cold
  // direct visit.
  const initialPath = typeof window === 'undefined' ? '' : readInitialWelcomePath(window.location.pathname);
  setContext(WELCOME_SESSION_CONTEXT, { initialPath });

  // GA4 solo con consentimiento (analytics.ts). afterNavigate también corre en
  // la carga inicial; trackPageView ignora los cambios que solo tocan la query.
  onMount(initAnalytics);
  afterNavigate(trackPageView);
</script>

<svelte:head>
  <title>{data.title}</title>
</svelte:head>

<svelte:window on:pointerdown|capture={() => (tocada = true)} on:keydown|capture={() => (tocada = true)} />

{#key `${data.idioma}:${$versionTextos}`}
<Header />

<main>
  <slot />
</main>

<!-- El Estudio (U15) es una herramienta de trabajo: sin el pie del sitio. -->
{#if !$page.url.pathname.startsWith('/estudio')}<Footer />{/if}

<ConsentimientoAnalitica />
{/key}

<AvisoIdioma ruta={$page.url.pathname} idioma={data.idiomaElegido} />

<style>
  main {
    min-height: calc(100vh - 160px); /* ajusta si tu header/footer cambian de tamaño */
    padding-bottom: var(--spacing-lg);
  }
</style>
