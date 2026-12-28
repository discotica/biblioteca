// Baja las traducciones de Supabase a src/lib/i18n/pt-BR.json, la copia que usan el build y las
// pruebas (spec-traduccion-pt §5.3). Solo lee: le basta la clave pública.
//
//   npm run i18n:sync
import { IDIOMA, conectar, copiaDe, filasFuente, guardarCopia, leerCopia, opciones, todas } from './i18n-comun.mjs';

opciones(process.argv.slice(2), []);
const { ref, db } = await conectar({ escribir: false });
const filas = await todas(db, 'traducciones', 'clave, texto, actualizada', 'clave', (q) => q.eq('idioma', IDIOMA));
if (!filas.length) throw new Error(`${ref} no tiene traducciones: la copia no se toca.`);

const antes = await leerCopia();
const copia = copiaDe(filas);
const faltan = filasFuente().filter(({ clave }) => !copia.textos[clave]).map(({ clave }) => clave);
if (faltan.length) throw new Error(`A ${ref} le faltan ${faltan.length} textos del código; corre antes npm run i18n:traducir. La copia no se toca.\n  ${faltan.join('\n  ')}`);

await guardarCopia(copia);
const cambian = Object.keys(copia.textos).filter((clave) => antes.textos[clave] !== copia.textos[clave]);
const salen = Object.keys(antes.textos).filter((clave) => !(clave in copia.textos));
console.log(`${ref}: ${filas.length} textos, hasta ${copia.actualizada}. Cambian ${cambian.length} y salen ${salen.length}.`);
