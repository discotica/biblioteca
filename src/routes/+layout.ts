// src/routes/+layout.ts
export const prerender = false;
export const ssr = false;

import type { LayoutLoad } from './$types';
import { supabase } from '$lib/supabase';
import { user } from '$lib/stores/authStore';
import { idiomaDeRuta } from '$lib/i18n';
import { cargarTextos, idiomaElegido } from '$lib/i18n/cargar';

export const load: LayoutLoad = async ({ url, depends }) => {
  // El selector de idioma lo invalida. Los textos se esperan aquí para que el primer pintado ya
  // salga traducido; aplicarlos es cosa de +layout.svelte, porque load también corre al precargar.
  depends('discotica:idioma');
  const elegido = idiomaElegido();
  let idioma = idiomaDeRuta(url.pathname, elegido);
  try {
    await cargarTextos(idioma);
  } catch {
    idioma = 'es';
  }

  const path = url.pathname;

  let title = 'Biblioteca Discótica';

  if (path !== '/') {
    const query =
      decodeURIComponent(url.searchParams.get('texto') || '') ||
      decodeURIComponent(path.split('/').pop() || '') ||
      '';

    title = query ? `${query} — Biblioteca Discótica` : 'Biblioteca Discótica';
  }

  // Inicializa el estado de sesión en cada navegación
  const { data: { session } } = await supabase.auth.getSession();
  user.set(session?.user ?? null);

  return { title, idioma, idiomaElegido: elegido };
};
