# Prompts de «Traducción al portugués» — 2026-11-28

Un chat autocontenido por etapa de la [spec](./spec-traduccion-pt.md). Se pegan tal cual.

## Uso
1. Abre una sesión nueva en la pestaña Code. Antes de pegar, elige el modelo y el esfuerzo del encabezado.
2. Una etapa por sesión, y una sola sesión a la vez sobre este árbol.
3. Gates sin prompt: I0-G (aprobar el lienzo) e I3-G (elegir el motor).
4. I4 en adelante no empieza hasta que Cargar más (U35–U38) esté en `main` (spec §7 y Abiertas 1).
5. Al aceptar una etapa, escribe «aceptado» en su sesión: hace commit en `traduccion-pt` y push de esa rama.
6. Si Opus 5.5 no está disponible, no lo sustituyas por Sonnet en las etapas de Opus: espera.

---

## I0 — Lienzo

**Modelo:** Claude Sonnet 5.5 (`claude-sonnet-5-5`)
**Esfuerzo:** `high`

```text
Ejecuta la etapa I0 de `docs/producto/spec-traduccion-pt.md`: la propuesta visual, antes de escribir código.

Lee la spec completa, `docs/producto/brief-traduccion-pt.md`, `src/lib/ui/Menu.svelte`, el menú del cabecero público y una pestaña del Estudio que sirva de patrón (`src/routes/estudio/diccionarios/+page.svelte`).

Usa /revision-visual. Primero una baseline fiel con capturas limpias del menú actual (1440 y 390) y de /estudio/diccionarios. Después propón:
1. El selector de idioma dentro del menú. Cada idioma con su propio nombre («Español», «Português»), sin banderas, sin «beta» y sin indicadores de traducción automática. Que funcione con teclado y lector de pantalla.
2. /estudio/traducciones, en español:
   - una lista por clave, agrupada por superficie;
   - filtros por estado: máquina, revisada, desactualizada;
   - el texto en español al lado del portugués;
   - edición en la misma fila y una acción «Marcar revisada»;
   - en las filas desactualizadas, el español anterior y el nuevo.
   Debe reutilizar las primitivas y el patrón de diccionarios.
3. Dos o tres pantallas públicas en pt-BR (Inicio, filtros abiertos, ficha) a 390, para ver cómo afectan los textos más largos. Escribe el portugués a mano con la regla de la x («bem-vindxs»).

Solo tokens reales del proyecto. Nada de AI aesthetic. El título de cada entidad va en su propia fila.
No toques `src/`. Entrega: el enlace del lienzo y las decisiones que tiene que tomar el usuario.
```

---

## I1 — Núcleo i18n

**Modelo:** Claude Opus 5.5 (`claude-opus-5-5`)
**Esfuerzo:** `high`

```text
Ejecuta la etapa I1 de `docs/producto/spec-traduccion-pt.md`: el núcleo de i18n, sin encender nada visible.

Lee la spec completa (sobre todo §4, §5.1, §5.4 y §6), el lienzo aprobado en I0 (el enlace está en el brief o en la sesión de I0), `src/routes/+layout.ts`, `src/routes/+layout.svelte`, `src/app.html`, y los usos de `es-CO` y `toLocale*` (`grep -rn "es-CO\|toLocale" src`).

Antes de tocar nada: `git status --short`. Crea la rama `traduccion-pt` desde `main` si no existe. Guarda la referencia: `VISUAL_BASELINE_DIR=.ref-pre-i1 npm run visual:capture`.

Haz en `src/lib/i18n/`:
1. `es.ts`: el catálogo fuente con tipos, con unas pocas claves de ejemplo (todavía no se extrae nada).
2. Un módulo de reglas sin Svelte:
   - `resolverIdioma({ guardado, navegador })`: devuelve `es` o `pt-BR`; pt-PT cae a pt-BR;
   - el orden de respaldo: correcciones → copia horneada → es; nunca la clave;
   - la interpolación `{nombre}`;
   - los plurales con `Intl.PluralRules`;
   - `hashFuente(texto)`: sha-256, 12 caracteres.
3. Un estado con runes: el idioma actual, `t(clave, vars?)`, `cambiarIdioma()` y la sincronización de `<html lang>`.
4. Helpers `formatoFecha` y `formatoNumero` según el idioma. Cambia los `es-CO` de la interfaz pública para que pasen por ahí; en español el resultado tiene que ser idéntico. No toques los del Estudio.
5. Engánchalo en `+layout.ts`, pero con la detección apagada: una constante `I18N_ACTIVO = false` hace que siempre resuelva `es`.

Pruebas en node (`tests/i18n.test.mjs`, añádelo a `npm test`): detección, respaldo, interpolación, plurales (0, 1 y muchos en es y pt-BR), hash, y que ninguna clave de `es.ts` devuelva la clave.

Aceptación:
- `npm test`, `npm run build` y `npm run lint:tokens` en verde;
- `VISUAL_BASELINE_DIR=.ref-pre-i1 npm run visual:compare` con cero diferencias.

No toques Supabase, no saques textos de los componentes ni hagas commit.
Entrega: archivos, la API pública de `src/lib/i18n` y el resultado de cada comando.
```

---

## I2 — Datos y correcciones en tiempo de ejecución

**Modelo:** Claude Opus 5.5 (`claude-opus-5-5`)
**Esfuerzo:** `high`

```text
Ejecuta la etapa I2 de `docs/producto/spec-traduccion-pt.md`: las tablas, la RLS, la copia horneada y las correcciones que se aplican encima en tiempo de ejecución.

Lee la spec (§5.2–§5.4 y §6), el núcleo de I1 en `src/lib/i18n/`, la migración de diccionarios `supabase/migrations/20261016180000_u19_g4_dictionaries.sql` (patrón de RLS y la función de rol de admin) y `src/lib/supabase.ts`. Trabaja contra el stack local de Supabase (puertos 544xx, `project_id` aislado). No toques staging ni producción.

Haz:
1. Una migración nueva con `traducciones_fuente` y `traducciones`, según §5.2.
   - RLS: `select` para `anon` y `authenticated`; escritura solo para admin.
   - Un índice por `(idioma, actualizada)`.
   - Una vista o RPC para el Estudio que calcule el estado (máquina, revisada, desactualizada) uniendo con la fuente.
   - Corre los advisors locales y que no queden hallazgos nuevos.
2. `scripts/i18n-sync.mjs` y `npm run i18n:sync`: bajan pt-BR a `src/lib/i18n/pt-BR.json` con la marca de tiempo de la copia.
3. En tiempo de ejecución:
   - con pt-BR se importa el chunk y se espera antes del primer pintado;
   - después se piden las filas con `actualizada` posterior a la copia y se guardan en `localStorage` con su marca de tiempo;
   - si la red falla, se queda la copia horneada sin errores visibles.
4. Pruebas:
   - de RLS en el stack local: anon lee y no escribe; colaborador no escribe; admin escribe;
   - de la mezcla de copia y correcciones en node.

Aceptación: `npm test`, `npm run build` y `npm run test:browser` en verde; cero diferencias visuales en español (la detección sigue apagada).

No crees el script de traducción (es I3) ni hagas commit.
Entrega: la migración, la salida de los advisors, la prueba de RLS y cómo se probó que el bundle no lleva claves.
```

---

## I3 — Glosario, script de traducción y prueba ciega

**Modelo:** Claude Sonnet 5.5 (`claude-sonnet-5-5`)
**Esfuerzo:** `high`

```text
Ejecuta la etapa I3 de `docs/producto/spec-traduccion-pt.md`: el glosario, `npm run i18n:traducir` y la prueba ciega para elegir el motor.

Antes de escribir código que llame a la API de Claude, carga la skill `claude-api`. Lee la spec (§4, §5.3 y §5.5), las tablas de I2 y `src/lib/i18n/es.ts`.

Haz:
1. `src/lib/i18n/glosario-pt-BR.md`, completando §5.5 a partir del vocabulario real de la interfaz pública (lanzamiento, sello, crate, colección, aporte, perfil sonoro…). Lenguaje inclusivo según el contexto: forma neutra o normativa cuando exista («Boas-vindas à…»), la x solo cuando el contexto la pide (§5.5, cambió en I0). «Sudaca» no se traduce.
2. `scripts/i18n-traducir.mjs` y `npm run i18n:traducir`, según §5.3:
   - sube la fuente;
   - traduce lo que falta o está desactualizado, con el nombre de la clave como contexto y el glosario;
   - no sobrescribe filas `revisada` sin `--forzar`;
   - tiene un modo `--seco` que muestra los cambios sin escribir;
   - motor intercambiable: `--motor=claude|deepl`.
   Las claves de API se leen de `.env.local` y nunca se imprimen.
3. La prueba ciega:
   - toma 30 cadenas reales de la interfaz pública (cortas, con interpolación, con plural, con la x y de tono editorial);
   - las traduce con los dos motores;
   - genera `docs/producto/prueba-ciega-pt-2026-11.md` con las versiones como A/B al azar, sin decir cuál es cuál, y la clave de respuestas en un archivo aparte.

Aceptación: `npm test` en verde; `i18n:traducir --seco` funciona contra Supabase local; la tabla de la prueba ciega está lista para que el usuario la marque.

No escribas en staging ni en producción ni hagas commit.
Entrega: el glosario, cómo se usa el script y la prueba ciega. El usuario elige el motor (gate I3-G).
```

---

## I4 — Extracción, lote 1 (armazón y descubrimiento)

**Modelo:** Claude Sonnet 5.5 (`claude-sonnet-5-5`)
**Esfuerzo:** `high`

```text
Ejecuta la etapa I4 de `docs/producto/spec-traduccion-pt.md`: sacar a `src/lib/i18n/es.ts` los textos del lote I4 de §3.1: el armazón público, Inicio, búsqueda, filtros y chips.

Condición previa: Cargar más (U35–U38) ya está en `main` y `traduccion-pt` está rebasada sobre `main`. Si no es así, detente y avisa.

Lee la spec (§5.1 y §6.1), el núcleo de `src/lib/i18n/` y el lienzo de I0.

Antes de tocar nada: `VISUAL_BASELINE_DIR=.ref-pre-i4 npm run visual:capture`.

Haz:
1. Pasa a `t('…')` todos los textos de interfaz de:
   - cabecero, menú, pie, `+error.svelte` y el aviso de consentimiento (/auth va en I5b);
   - Inicio, la franja, la bienvenida y la invitación beta;
   - búsqueda (`SearchCombobox`), filtros, chips, paginación y Cargar más;
   - los mensajes de dominio que se ven ahí (`homeSearchView`, `searchState`, `filterOptions`).
   Incluye `aria-label`, `title`, `placeholder` y los anuncios para lectores de pantalla.
   Las claves llevan nombre por superficie. **No cambies ni una letra del español:** el copy queda congelado.
2. Las funciones de dominio que hoy devuelven texto pasan a recibir `t` o a devolver una clave más sus variables, para que se sigan probando en node.
3. Una prueba que falle si en esas rutas queda texto en español fuera de `es.ts`, como una lista de nodos visibles en Playwright con el idioma forzado a pt-BR y una copia de prueba que traduce cada clave a `⟦clave⟧`.

Aceptación:
- `VISUAL_BASELINE_DIR=.ref-pre-i4 npm run visual:compare` con **cero diferencias**;
- `npm test`, `npm run test:browser` y `npm run lint:tokens` en verde.

No encender la detección. No commit.
Entrega: el número de claves, los archivos tocados y la salida de la comparación visual.
```

---

## I5a — Extracción, lote 2 (ficha y entidades)

**Modelo:** Claude Sonnet 5.5 (`claude-sonnet-5-5`)
**Esfuerzo:** `high`

```text
Ejecuta la etapa I5a de `docs/producto/spec-traduccion-pt.md`: la misma extracción que I4 para el lote I5a de §3.1: la ficha (página y modal), artista, sello, colección y crate, con sus componentes y módulos de dominio.

Lee la spec (§3.1), el resultado de I4 (las claves y la prueba de nodos sin traducir) y el núcleo de `src/lib/i18n/`.

Antes: `VISUAL_BASELINE_DIR=.ref-pre-i5a npm run visual:capture`.

Las reglas son las de I4: el copy queda congelado, los textos de dominio pasan a clave más variables y se incluyen `<title>`, `aria-label`, `title`, `placeholder` y los estados vacíos, de carga y de error. Amplía la prueba de nodos sin traducir a estas rutas. Fuera de alcance, no se tocan: /estudio, /admin, /editorial, /manual, /privacidad y /lab.

Aceptación: cero diferencias visuales en español; `npm test`, `npm run test:browser` y `npm run lint:tokens` en verde.
No commit. Entrega: el número de claves, los archivos y la comparación visual.
```

---

## I5b — Extracción, lote 3 (rol de comunidad)

**Modelo:** Claude Sonnet 5.5 (`claude-sonnet-5-5`)
**Esfuerzo:** `high`

```text
Ejecuta la etapa I5b de `docs/producto/spec-traduccion-pt.md`: la misma extracción que I4 para el lote I5b de §3.1, todo el recorrido de la comunidad: /auth (login, registro en tres pasos, confirmar, recuperar, reset), perfil propio y de visita, cuenta y ajustes, mis-aportes, las redirecciones de mis-colecciones y mis-crates, sugerir y reportar, con los diálogos de colecciones.

Lee la spec (§3.1 y criterio 11a), el resultado de I4 e I5a y el núcleo de `src/lib/i18n/`.

Antes: `VISUAL_BASELINE_DIR=.ref-pre-i5b npm run visual:capture`.

Haz, con las reglas de I4:
1. Pasa a claves los textos de las rutas y de `account/*` y `colecciones/*`.
2. Los módulos de dominio y los servicios que devuelven texto (`account`, `profileSocial`, `suggestFlow`, `contributionSteps`, `contributionRows`, `contributionContract`, `aportes`, `profiles`, `problemReports`, `contributionsStore`) pasan a clave más variables. Incluye las ayudas de cada red social, los estados de los aportes y los errores de Supabase Auth que hoy se traducen a mano.
3. Lo que escribe la gente (bios, nombres de colecciones, notas, reportes) no se toca.
4. Amplía la prueba de nodos sin traducir al recorrido del criterio 11a, con las sesiones simuladas de comunidad de `tests/visual/support`.

Si el diff pasa de unos 60 archivos, detente al terminar /auth y el perfil, y propón partir la etapa.

Aceptación: cero diferencias visuales en español; `npm test`, `npm run test:browser` y `npm run lint:tokens` en verde.
No commit. Entrega: el número de claves, los archivos y la comparación visual.
```

---

## I6 — Géneros y países

**Modelo:** Claude Opus 5.5 (`claude-opus-5-5`)
**Esfuerzo:** `medium`

```text
Ejecuta la etapa I6 de `docs/producto/spec-traduccion-pt.md`: los nombres de géneros y países en portugués.

Lee la spec (§5.1), las migraciones de diccionarios (`20261015190000_u19_g1_closed_dictionaries.sql` y `20261016180000_u19_g4_dictionaries.sql`), `src/lib/domain/filterOptions.ts`, `src/lib/domain/releases.ts`, `src/lib/domain/searchMatching.ts` y el script de I3.

Haz:
1. `i18n:traducir` también genera la fuente `genero.<slug>` y `pais.<slug>` a partir de los diccionarios publicados (`selectable` y `legacy`).
2. Un helper `nombreGenero` y `nombrePais` que usa `t()` y cae al nombre del diccionario. Se aplica en filtros, chips, la ficha y los encabezados de lista públicos.
3. **Abierta 2:** propón y aplica, si es barato, sumar los nombres pt-BR como términos de búsqueda cuando el idioma es pt-BR. Si el costo no es bajo, déjalo documentado y no lo hagas.
4. Pruebas en node del helper y, si se hizo, de la búsqueda.

Aceptación: cero diferencias visuales en español; pruebas en verde. No commit.
```

---

## I7 — /estudio/traducciones

**Modelo:** Claude Sonnet 5.5 (`claude-sonnet-5-5`)
**Esfuerzo:** `high`

```text
Ejecuta la etapa I7 de `docs/producto/spec-traduccion-pt.md`: la pestaña «Traducciones» del Estudio, en español y solo para admin, tal como la aprobó el lienzo de I0.

Lee el lienzo de I0, la vista o RPC de estados de I2, `src/routes/estudio/diccionarios/+page.svelte`, `src/lib/domain/dictionaries.ts` (para seguir el patrón: reglas sin Svelte y filtros en la URL) y la navegación del Estudio.

Haz:
- `src/lib/domain/translationsStudio.ts`: filtros (`?estado=`, `?superficie=`, `?q=`), paginación y la traducción de los errores del servidor;
- la ruta /estudio/traducciones con:
  - la lista;
  - la edición en la misma fila;
  - «Marcar revisada», que guarda con el hash vigente;
  - en las filas desactualizadas, el español anterior y el nuevo;
- la entrada en la navegación del Estudio;
- pruebas de dominio y una prueba de navegador: admin edita y ve el cambio; colaborador no ve la pestaña.

Aceptación: pruebas en verde; las diferencias visuales están solo en el Estudio y cada una tiene explicación. No commit.
```

---

## I8 — Encender y QA en pt-BR

**Modelo:** Claude Opus 5.5 (`claude-opus-5-5`)
**Esfuerzo:** `high`

```text
Ejecuta la etapa I8 de `docs/producto/spec-traduccion-pt.md`: encender el selector y la detección, y comprobar todos los criterios de §6.

Lee la spec completa, el lienzo de I0 y lo hecho en I1–I7.

Haz:
1. `I18N_ACTIVO = true`. Selector en el menú según el lienzo.
2. Corre `npm run i18n:traducir` con el motor elegido en I3-G contra Supabase local y después `npm run i18n:sync`.
3. Playwright:
   - detección: `locale` pt-BR, pt-PT, es-CO y en-US;
   - la preferencia gana;
   - cambio en vivo y `<html lang>`;
   - primer pintado sin español con CPU y red lentas;
   - corrección sin deploy: escribir en la tabla y recargar;
   - el recorrido de comunidad del criterio 11a, de punta a punta, sin texto de interfaz en español;
   - el Estudio, la editorial, el manual y la privacidad siguen en español y muestran el aviso de sección sin traducir (11b).
4. Capturas en pt-BR de las superficies públicas a 1440 y 390, y `npm run test:anchos`. Arregla los desbordes con las reglas de layout que ya existen, sin acortar el español.
5. Comprueba que la clave de API no aparece en `build/` ni en los workflows.

Aceptación:
- §6 completo;
- `npm test`, `npm run build`, `npm run lint:tokens` y `npm run test:browser` en verde (3 corridas);
- en español, `visual:compare` contra `.ref-pre-i8` solo muestra diferencias en el menú (el selector), y cada una está explicada.

No hagas commit ni toques staging o producción.
Entrega: el checklist de §6 con evidencia y las capturas en pt-BR. El paso a staging se coordina aparte (seed de `traducciones` en staging y la primera ejecución de `i18n:traducir` allí).
```
