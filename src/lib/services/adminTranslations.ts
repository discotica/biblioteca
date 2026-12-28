import { supabase } from '$lib/supabase';
import { TRANSLATION_CONFLICT, type TranslationRow } from '$lib/domain/translationsStudio';

/**
 * Traducciones del Estudio (I7). Se leen de la vista traducciones_estudio y se
 * escriben en la tabla traducciones; la RLS solo deja escribir a admin.
 */

const LANGUAGE = 'pt-BR';
/** Tope de filas por respuesta de Supabase. */
const PAGE = 1000;
const COLUMNS = 'clave, superficie, texto_es, hash, texto, texto_es_fuente, propuesta, actualizada, estado';

/** Todas: son unos cientos, y así buscar y filtrar no espera a la red. */
export async function listTranslations(): Promise<TranslationRow[]> {
  const rows: TranslationRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('traducciones_estudio')
      .select(COLUMNS)
      .eq('idioma', LANGUAGE)
      .order('clave')
      .range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data as unknown as TranslationRow[]));
    if (data.length < PAGE) return rows;
  }
}

export async function countOutdatedTranslations(): Promise<number> {
  const { count, error } = await supabase
    .from('traducciones_estudio')
    .select('clave', { count: 'exact', head: true })
    .eq('idioma', LANGUAGE)
    .eq('estado', 'desactualizada');
  if (error) throw error;
  return count ?? 0;
}

/**
 * Guarda un texto como revisado, con el español vigente. `actualizada` cambia
 * con el texto: si ya no es la que se leyó, alguien lo cambió antes.
 */
export async function saveTranslation(row: TranslationRow, texto: string): Promise<TranslationRow> {
  const values = { texto, estado: 'revisada', hash_fuente: row.hash, texto_es_fuente: row.texto_es, propuesta: null };
  const table = supabase.from('traducciones');
  const { data, error } = await (row.actualizada
    ? table.update(values).eq('clave', row.clave).eq('idioma', LANGUAGE).eq('actualizada', row.actualizada)
    : table.insert({ ...values, clave: row.clave, idioma: LANGUAGE })
  ).select('actualizada');
  if (error) throw error.code === '23505' ? new Error(TRANSLATION_CONFLICT) : error;
  if (!data?.length) throw new Error(TRANSLATION_CONFLICT);
  return { ...row, texto, estado: 'revisada', texto_es_fuente: row.texto_es, propuesta: null, actualizada: data[0].actualizada };
}
