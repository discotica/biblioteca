// Sube el español vigente a Supabase y traduce lo que falta o quedó desactualizado
// (spec-traduccion-pt §5.3). Solo en local: las claves van en .env.local, nunca en CI ni en el sitio.
//
//   npm run i18n:traducir -- [--seco] [--desde-copia] [--forzar] [--limpiar] [--proyecto=<ref>]
//
//   --seco          dice lo que haría y no escribe ni llama al motor
//   --desde-copia   llena lo que falta con src/lib/i18n/pt-BR.json, sin motor (un entorno nuevo)
//   --forzar        también reemplaza las revisadas que quedaron desactualizadas
//   --limpiar       borra las claves que el código ya no usa, con su traducción
//
// Motor: Claude, con el glosario de src/lib/i18n/glosario-pt-BR.md. Credenciales: `ant auth login` o
// ANTHROPIC_API_KEY en .env.local.
import { readFile } from 'node:fs/promises';
import { GLOSARIO, IDIOMA, conectar, filasFuente, leerCopia, opciones, planFuente, planTraduccion, problemaDe, subir, todas } from './i18n-comun.mjs';

const MODELO = 'claude-opus-5-6';
const LOTE = 60;

const args = opciones(process.argv.slice(2), ['seco', 'desde-copia', 'forzar', 'limpiar', 'proyecto']);
const { ref, db } = await conectar({ escribir: !args.seco, proyecto: args.proyecto });
console.log(`Proyecto: ${ref}${args.seco ? ' (en seco)' : ''}`);

const nombres = async (tabla) => (await todas(db, tabla, 'name', 'name')).map((fila) => fila.name);
const fuente = filasFuente({ generos: await nombres('genres'), paises: await nombres('countries') });
const guardada = await todas(db, 'traducciones_fuente', 'clave, texto_es, hash', 'clave');
const traducciones = await todas(db, 'traducciones', 'clave, texto, estado, hash_fuente, propuesta', 'clave', (q) => q.eq('idioma', IDIOMA));

const { subir: cambios, sobran } = planFuente(fuente, guardada);
const plan = planTraduccion(fuente, traducciones, { forzar: Boolean(args.forzar) });
console.log(`Español: ${fuente.length} textos, ${cambios.length} nuevos o cambiados.`);
console.log(`Por traducir: ${plan.filter((p) => !p.previa).length} sin traducción, ${plan.filter((p) => p.previa && p.destino === 'texto').length} desactualizados, ${plan.filter((p) => p.destino === 'propuesta').length} revisados que reciben propuesta.`);
if (sobran.length) console.log(`Sin uso en el código: ${sobran.length}${args.limpiar ? '' : ' (--limpiar los borra)'}\n  ${sobran.join('\n  ')}`);
if (args.seco) process.exit(0);

await subir(db, 'traducciones_fuente', cambios.map((fila) => ({ ...fila, actualizada: new Date().toISOString() })), 'clave');
if (args.limpiar) {
  for (let i = 0; i < sobran.length; i += 100) {
    const { error } = await db.from('traducciones_fuente').delete().in('clave', sobran.slice(i, i + 100));
    if (error) throw new Error(error.message);
  }
}

/** Escribe un lote y devuelve las claves que no sirvieron. `fecha`: la de la copia, al sembrar. */
async function escribir(lote, textos, fecha) {
  const malas = [];
  const filas = [];
  for (const { fuente: { clave, texto_es, hash }, destino } of lote) {
    const problema = problemaDe(texto_es, textos[clave]);
    if (problema) {
      malas.push(`${clave}: ${problema}`);
    } else if (destino === 'propuesta') {
      const { error } = await db.from('traducciones').update({ propuesta: textos[clave] }).eq('clave', clave).eq('idioma', IDIOMA);
      if (error) throw new Error(error.message);
    } else {
      filas.push({
        clave, idioma: IDIOMA, texto: textos[clave], estado: 'maquina', hash_fuente: hash, texto_es_fuente: texto_es, propuesta: null,
        ...(fecha ? { actualizada: fecha } : {})
      });
    }
  }
  await subir(db, 'traducciones', filas, 'clave,idioma');
  return malas;
}

if (args['desde-copia']) {
  const { actualizada, textos } = await leerCopia();
  const lote = plan.filter((p) => !p.previa && textos[p.fuente.clave]);
  const malas = await escribir(lote, textos, actualizada);
  console.log(`Desde la copia: ${lote.length - malas.length}. Sin traducción en la copia: ${plan.filter((p) => !p.previa).length - lote.length}.`);
  if (malas.length) console.error(malas.join('\n'));
  process.exit(malas.length ? 1 : 0);
}

if (!plan.length) process.exit(0);

const { default: Anthropic } = await import('@anthropic-ai/sdk');
const cliente = new Anthropic();
const instrucciones = `Traduces la interfaz de la Biblioteca Discótica, un catálogo de música electrónica latinoamericana, del español al portugués de Brasil.

Recibes una lista JSON. Cada elemento tiene una clave, que dice dónde sale el texto (superficie.nombre), y el español. Si trae "anterior", es la traducción del español de antes: consérvala en lo que siga valiendo.

- Devuelve una traducción por cada clave recibida, con la misma clave.
- Deja iguales los huecos entre llaves, como {titulo}: mismo nombre y misma cantidad.
- Conserva los espacios del principio y del final.
- Las claves que terminan en #one son singular y las que terminan en #other, plural.
- Las claves que empiezan por genero. son géneros musicales y las que empiezan por pais., países: usa el nombre habitual en Brasil.
- La longitud debe parecerse a la del español: los botones y las etiquetas tienen poco espacio.

${await readFile(GLOSARIO, 'utf8')}`;

const esquema = {
  type: 'object',
  properties: {
    traducciones: {
      type: 'array',
      items: {
        type: 'object',
        properties: { clave: { type: 'string' }, texto: { type: 'string' } },
        required: ['clave', 'texto'],
        additionalProperties: false
      }
    }
  },
  required: ['traducciones'],
  additionalProperties: false
};

async function traducir(lote) {
  const lista = lote.map(({ fuente: f, previa }) => ({ clave: f.clave, es: f.texto_es, ...(previa ? { anterior: previa.texto } : {}) }));
  const respuesta = await cliente.beta.messages
    .stream({
      model: MODELO,
      max_tokens: 32000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: esquema } },
      system: [{ type: 'text', text: instrucciones, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: JSON.stringify(lista) }]
    })
    .finalMessage();
  if (respuesta.stop_reason !== 'end_turn') throw new Error(`El motor no terminó el lote: ${respuesta.stop_reason}`);
  const texto = respuesta.content.filter((bloque) => bloque.type === 'text').map((bloque) => bloque.text).join('');
  return Object.fromEntries(JSON.parse(texto).traducciones.map((fila) => [fila.clave, fila.texto]));
}

const malas = [];
for (let i = 0; i < plan.length; i += LOTE) {
  const lote = plan.slice(i, i + LOTE);
  // Cada lote se guarda al llegar: si uno falla, el siguiente intento sigue donde quedó.
  malas.push(...(await escribir(lote, await traducir(lote))));
  console.log(`${Math.min(i + LOTE, plan.length)} de ${plan.length}`);
}
if (malas.length) {
  console.error(`No se guardaron ${malas.length}; vuelve a correr el script:\n  ${malas.join('\n  ')}`);
  process.exit(1);
}
console.log('Listo. Baja la copia con npm run i18n:sync.');
