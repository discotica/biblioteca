// Reducción de la franja de entrada del inicio (U29b, tablero D «Reducida»).
//
// Con el primer criterio de búsqueda, la franja grande (bienvenida o nota beta)
// pasa a la banda de --franja-h-reducida y se queda así lo que dure la visita.
// Hasta 2026-12-23 la reducía el scroll: encogía 340 px en pleno desplazamiento
// y el buscador se escapaba de debajo del cursor. Ahora el scroll no cambia nada:
// la franja se va de la vista como cualquier otro bloque.
//
// `medirFranja` y `animarFranja` hacen un FLIP con WAAPI. La forma final (clases
// y estado) la pone la página y se mide ya aplicada; después se anima desde la
// caja anterior hasta ella. Cancelar las animaciones deja el DOM exactamente en
// la forma final, sin esperar a nada.
//
// Sin saltos: la grilla de resultados arranca la animación donde estaba (la
// altura y el margen inferior de la franja empiezan en valores que compensan lo
// que el buscador ocupa de más en la banda) y termina donde la deja el CSS. El
// campo de pulso conserva su tamaño: lo que se anima es la caja que lo recorta,
// así que no hay remuestreo del lienzo cuadro a cuadro. El ancho del buscador lo
// anima HomeSearchBar; aquí solo su altura en la página.

import { MOBILE_QUERY } from './breakpoints.ts';

export const esMovil = (): boolean => window.matchMedia(MOBILE_QUERY).matches;
export const movimientoReducido = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface RefsFranja {
  /** `.franja`: la caja que se reduce. */
  franja: HTMLElement;
  /** `.franja__campo`: el lienzo; se congela a su alto para no remuestrearlo. */
  campo: HTMLElement | null;
  /** `.home-search`: el buscador entero (con el panel abierto o no), que sube con la franja. */
  fila: HTMLElement | null;
  /**
   * Lo que cambia de altura dentro del buscador al pasar a la banda. La línea del
   * campo se mide por él y se mueve entera, con las chips y la ×; el panel, tal cual.
   */
  internos: Array<{ mide: HTMLElement; mueve: HTMLElement }>;
  /** La grilla de resultados: su posición es la que no puede saltar. */
  grilla: HTMLElement | null;
}

interface Punto { y: number }
export interface MedidasFranja { alto: number; fila: Punto | null; internos: Array<Punto | null>; grilla: Punto | null }

// Coordenadas de documento: no cambian con el scroll, así que son comparables
// antes y después de que el navegador ajuste (o no) la posición.
function punto(el: HTMLElement | null): Punto | null {
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return { y: rect.top + window.scrollY };
}

/** Lee las cajas de partida. Debe llamarse ANTES de aplicar la forma reducida. */
export function medirFranja(refs: RefsFranja): MedidasFranja {
  return { alto: refs.franja.getBoundingClientRect().height, fila: punto(refs.fila), internos: refs.internos.map(({ mide }) => punto(mide)), grilla: punto(refs.grilla) };
}

/** Duración y curva del buscador: --motion-campo y --ease-campo (WAAPI no admite var()). */
export function ritmoCampo(): { duration: number; easing: string } {
  const estilos = getComputedStyle(document.documentElement);
  const ms = parseFloat(estilos.getPropertyValue('--motion-campo'));
  const curva = estilos.getPropertyValue('--ease-campo').trim();
  return { duration: Number.isFinite(ms) && ms > 0 ? ms : 420, easing: curva || 'ease-out' };
}

/** Una transición en curso: `terminar` la cancela y deja el DOM en la forma final. */
export interface TransicionFranja { terminar: () => void }

type Cuadro = Record<string, string | number>;

/**
 * Anima `el` desde `cuadros[0]`. Esos mismos valores de partida se dejan en
 * línea hasta que la animación acaba o se cancela: una animación recién creada
 * aún no ha empezado a aplicarse, y sin ellos un cuadro podría leerse o
 * pintarse con la forma final antes del primer fotograma.
 */
function animar(el: HTMLElement, cuadros: [Cuadro, ...Cuadro[]], opciones: KeyframeAnimationOptions, limpiezas: Array<() => void>): Animation {
  const propiedades = Object.keys(cuadros[0]).filter((nombre) => nombre !== 'offset');
  const estilo = el.style as unknown as Record<string, string>;
  for (const nombre of propiedades) estilo[nombre] = String(cuadros[0][nombre]);
  const limpiar = () => { for (const nombre of propiedades) estilo[nombre] = ''; };
  const animacion = el.animate(cuadros, opciones);
  animacion.addEventListener('finish', limpiar);
  animacion.addEventListener('cancel', limpiar);
  limpiezas.push(limpiar);
  return animacion;
}

/**
 * Anima la reducción hacia la forma final, que ya está aplicada en el DOM.
 * Devuelve la transición para poder terminarla en seco (terminar = forma final).
 */
export function animarFranja(refs: RefsFranja, antes: MedidasFranja): TransicionFranja {
  const { franja, campo, fila, internos, grilla } = refs;
  const ritmoBase = ritmoCampo();
  const animaciones: Animation[] = [];
  const limpiezas: Array<() => void> = [];
  const despuesAlto = franja.getBoundingClientRect().height;
  const despuesGrilla = punto(grilla);
  const despuesFila = punto(fila);
  const despuesInternos = internos.map(({ mide }) => punto(mide));
  const margenFinal = parseFloat(getComputedStyle(franja).marginBottom) || 0;

  // El lienzo conserva su alto (recortado por la banda): lo único que se anima es
  // la caja que lo recorta. Sin esto el ResizeObserver lo remuestrearía en cada
  // cuadro.
  if (campo) campo.style.height = `${Math.max(antes.alto, despuesAlto)}px`;

  // Posición de la grilla al empezar = la de antes: la altura y el margen
  // inferior de partida absorben lo que el buscador ocupa de más en la banda.
  const desvio = antes.grilla && despuesGrilla ? antes.grilla.y - despuesGrilla.y : 0;
  const margenInicial = margenFinal + desvio - (antes.alto - despuesAlto);
  animaciones.push(
    animar(
      franja,
      [
        { height: `${antes.alto}px`, minHeight: `${antes.alto}px`, marginBottom: `${margenInicial}px` },
        { height: `${despuesAlto}px`, minHeight: `${despuesAlto}px`, marginBottom: `${margenFinal}px` }
      ],
      ritmoBase,
      limpiezas
    )
  );

  // El texto (bienvenida o nota) se desvanece en la primera mitad: en la forma
  // final está oculto (visibility), así que se fuerza visible mientras dura y, al
  // acabar, vuelve a quedar oculto por el CSS.
  for (const hijo of Array.from(franja.children)) {
    if (hijo === campo) continue;
    animaciones.push(
      animar(
        hijo as HTMLElement,
        [{ opacity: 1, visibility: 'visible' }, { opacity: 0, visibility: 'visible' }],
        { duration: ritmoBase.duration * 0.5, easing: 'linear' },
        limpiezas
      )
    );
  }

  // El buscador parte de donde estaba y sube con la franja. El campo y el panel
  // descuentan el relleno que la banda añade y la línea de chips recién llegada.
  if (fila && antes.fila && despuesFila && despuesGrilla) {
    const dyFila = antes.fila.y - (despuesFila.y + desvio);
    animaciones.push(animar(fila, [{ transform: `translateY(${dyFila}px)` }, { transform: 'none' }], ritmoBase, limpiezas));
    for (const [i, interno] of internos.entries()) {
      const inicio = antes.internos[i];
      const fin = despuesInternos[i];
      if (!inicio || !fin) continue;
      const dy = (inicio.y - antes.fila.y) - (fin.y - despuesFila.y);
      if (!dy) continue;
      animaciones.push(animar(interno.mueve, [{ transform: `translateY(${dy}px)` }, { transform: 'none' }], ritmoBase, limpiezas));
    }
  }
  return {
    terminar() {
      for (const animacion of animaciones) animacion.cancel();
      for (const limpiar of limpiezas) limpiar();
    }
  };
}
