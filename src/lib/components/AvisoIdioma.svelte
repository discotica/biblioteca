<script lang="ts">
  // Aviso de sección sin traducir (spec-traduccion-pt, criterio 11b): quien eligió otro idioma entra
  // a una sección que sigue en español. Sale una vez por sección y sesión, no mueve la página y se va
  // solo. La página está en español, así que el texto se lee directamente de los del idioma elegido.
  import IconButton from '$lib/ui/IconButton.svelte';
  import { seccionSinTraducir, type Clave, type Idioma } from '$lib/i18n';
  import { cargarTextos, textosCargados, textosCorregidos } from '$lib/i18n/cargar';

  type Props = { ruta: string; idioma: Idioma };
  let { ruta, idioma }: Props = $props();

  const DURACION = 6000;
  const CLAVE_VISTOS = 'discotica.idioma.avisos';

  let texto = $state('');
  let cerrar = $state('');
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const vistos = new Set<string>(leerVistos());

  const seccion = $derived(idioma === 'es' ? null : seccionSinTraducir(ruta));

  function leerVistos(): string[] {
    try {
      const guardados: unknown = JSON.parse(window.sessionStorage.getItem(CLAVE_VISTOS) ?? '[]');
      return Array.isArray(guardados) ? guardados : [];
    } catch {
      return [];
    }
  }

  function marcarVisto(nombre: string) {
    vistos.add(nombre);
    try {
      window.sessionStorage.setItem(CLAVE_VISTOS, JSON.stringify([...vistos]));
    } catch {
      // Sin almacenamiento, se recuerda mientras la página siga abierta.
    }
  }

  const leer = (clave: Clave) => textosCorregidos()[clave] || textosCargados()[clave] || '';

  function ocultar() {
    parar();
    texto = '';
  }
  function parar() {
    clearTimeout(reloj);
  }
  function contar() {
    parar();
    if (texto) reloj = setTimeout(ocultar, DURACION);
  }

  $effect(() => {
    const actual = seccion;
    let vigente = true;
    if (actual && !vistos.has(actual)) {
      cargarTextos(idioma)
        .then(() => {
          if (!vigente) return;
          texto = leer('armazon.seccionSinTraducir');
          cerrar = leer('comun.cerrar');
          if (texto) marcarVisto(actual);
          contar();
        })
        .catch(() => {});
    }
    return () => {
      vigente = false;
      ocultar();
    };
  });
</script>

{#if idioma !== 'es'}
  <!-- La región existe antes que el texto: así se anuncia al llegar. -->
  <div class="aviso-idioma" role="status" lang={idioma}>
    {#if texto}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="aviso-idioma__caja" onpointerenter={parar} onpointerleave={contar} onfocusin={parar} onfocusout={contar}>
        <span>{texto}</span>
        <IconButton icon="cerrar" label={cerrar} size="sm" variant="ghost" tooltip="bottom" tooltipAlign="end" onclick={ocultar} />
      </div>
    {/if}
  </div>
{/if}

<style>
  .aviso-idioma {
    position: fixed;
    top: calc(var(--header-offset, 0px) + var(--space-3));
    inset-inline: var(--space-4);
    z-index: calc(var(--layer-overlay) - 2);
    display: flex;
    justify-content: center;
    pointer-events: none;
  }
  .aviso-idioma__caja {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    max-width: 100%;
    box-sizing: border-box;
    padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
    border: 1px solid var(--color-linea);
    border-radius: var(--radius-sm);
    background: var(--color-panel);
    box-shadow: var(--shadow-flotante);
    color: var(--color-texto);
    font-size: var(--text-sm);
    pointer-events: auto;
    animation: aviso-idioma-entra var(--motion-fast) var(--ease-standard);
  }
  @keyframes aviso-idioma-entra {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @media (prefers-reduced-motion: reduce) {
    .aviso-idioma__caja { animation: none; }
  }
</style>
