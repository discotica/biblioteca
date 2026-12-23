import type { Page } from '@playwright/test';

/** Un radar completo: los cinco ejes, de 1 a 5. Sin él no se envía ni se publica. */
export const RADAR = { experimental: 4, denso: 3, sintetico: 5, bailable: 2, rapido: 1 };
const LABELS: Record<keyof typeof RADAR, string> = { experimental: 'Experimental', denso: 'Denso', sintetico: 'Sintético', bailable: 'Bailable', rapido: 'Rápido' };

/** Marca los cinco ejes del radar de Sugerir o del editor. */
export async function marcarRadar(page: Page, valores = RADAR) {
  for (const [eje, nivel] of Object.entries(valores)) {
    await page.getByRole('button', { name: `${LABELS[eje as keyof typeof RADAR]}: ${nivel} de 5` }).click();
  }
}
