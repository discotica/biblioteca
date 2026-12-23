/**
 * El reporte desde el que se corrigió un lanzamiento: lo deja el editor al guardar y lo recoge la
 * bandeja, que lo marca como resuelto. Va en memoria y no en la URL: así ni recargar ni un enlace
 * compartido pueden resolver un reporte.
 */
let corrected: string | null = null;

export function markCorrectedReport(id: string) {
  corrected = id;
}

/** Lo devuelve una sola vez. */
export function takeCorrectedReport(): string | null {
  const id = corrected;
  corrected = null;
  return id;
}
