# Spec · Traducción de la Biblioteca al portugués (pt-BR) — 2026-11-28

Salida de `/preguntas` (R4). El estado de las rondas está en [brief-traduccion-pt.md](./brief-traduccion-pt.md). Los prompts de cada etapa están en [prompts-traduccion-pt-2026-11-28.md](./prompts-traduccion-pt-2026-11-28.md).

> **Estado (2026-12-23):** lienzo aprobado (I0-G) y construido de I1 a I8, sin esperar a Cargar más. Cambios frente a lo escrito abajo:
> - **Motor:** solo Claude. No hubo prueba ciega con DeepL (no hay claves), así que `--motor` no existe.
> - **Primera carga:** los textos de `src/lib/i18n/pt-BR.json` se siembran con `npm run i18n:traducir -- --desde-copia`, en estado «máquina». El script contra la API está escrito y sin probar.
> - **Estudio:** la lista sale de la vista `traducciones_estudio`, que calcula el estado.
> - **Prueba del portugués:** `ANCHOS_IDIOMA=pt-BR npm run test:anchos` recorre todas las vistas y falla si queda español.

## 1. Problema
La Biblioteca solo existe en español. Queremos una versión en portugués de Brasil que:
- se encienda sola para quien tiene el navegador en portugués;
- se pueda cambiar a mano;
- empiece con traducción automática y la vaya corrigiendo el equipo sin hacer deploy.

## 2. Usuario y tarea
- **Visitante con el navegador en pt-*:** entra en portugués. Navega, busca, filtra y lee fichas sin encontrarse con textos de interfaz en español. Los nombres propios, la editorial, el manual y la privacidad siguen en español.
- **Persona de la comunidad con pt-BR:** se registra, arma su perfil y sus colecciones, sugiere lanzamientos, sigue sus aportes y reporta problemas, todo en portugués (§3.1, lote I5b).
- **Cualquier visitante:** cambia el idioma desde el menú y la elección se recuerda.
- **Admin del equipo:** en /estudio/traducciones ve qué está traducido por máquina, revisado o desactualizado, y lo corrige. La corrección aparece en la próxima carga, sin deploy.

## 3. Alcance del MVP
Entra:
- Todo lo público, incluido todo el recorrido de la comunidad (registro, perfil, colecciones, aportes, sugerir, reportar). El inventario por lote está en §3.1.
- Los nombres de géneros y países.
- La bienvenida del inicio y los lemas de marca («A casa do orgulho sudaca»). «sudaca» no se traduce (decisión de I0).
- Un aviso temporal al entrar en una sección que sigue en español con pt-BR activo (I0, DS3).
- Fechas y números según el idioma (`Intl` con `pt-BR` o `es-CO`).
- El atributo `<html lang>` según el idioma.
- La detección por `navigator.languages`, la preferencia guardada y el selector en el menú.
- La pestaña «Traducciones» en el Estudio, que queda en español.

### 3.1 Inventario de lo público, por lote
En todas las rutas entran también el `<title>` de la página, los `aria-label`, `title` y `placeholder`, los textos para lectores de pantalla, los estados vacíos, de carga y de error, y los mensajes que devuelven los módulos de dominio y los servicios.

| Lote | Superficie | Rutas | Componentes y módulos con texto |
|---|---|---|---|
| I4 | Armazón | todas | `Header` (panel de cuenta y de visitante, selector), `Footer`, `+error.svelte`, `ConsentimientoAnalitica`, aviso de sección sin traducir |
| I4 | Descubrimiento | `/` | franja y bienvenida (`content/welcome.ts`), `BetaInvitation` y `betaInvitation.ts`, `SearchCombobox`, filtros y radar, chips (`ActiveSearchPills`), resultados, paginación y Cargar más; `homeSearchView`, `searchState`, `filterOptions` |
| I5a | Ficha y entidades | `/lanzamiento/*`, modal de ficha, `/artista/*`, `/sello/*`, `/coleccion/*`, `/crate/*` | `ReleaseDetail`, `LanzamientoModal`, `ReleasePlayer`, `ReleaseRecommendations`, `ficha/*`, `lanzamiento/*` (compartir), `CatalogEntityPage`, `AddToCrateButton`; `releaseDetail`, `fichaDatos`, `releaseRecommendations`, `collectionRoutes` |
| I5b | Rol de comunidad | `/auth/login`, `/auth/registro` (los tres pasos), `/auth/confirmar`, `/auth/recuperar`, `/auth/reset`, `/perfil/*` (propio y de visita), `/cuenta`, `/cuenta/ajustes`, `/mis-aportes`, `/mis-colecciones` y `/mis-crates` (redirecciones), `/sugerir`, `/reportar` | `account/*` (`AccesoPagina`, `AbrirCorreo`, `SocialFields`, `FormSection`), `colecciones/*` (formulario, borrar, mosaico, `AportesTile`, compartir); `account`, `profileSocial` (ayudas de cada red), `suggestFlow`, `contributionSteps`, `contributionRows` y `contributionContract` (estados y textos de los aportes); servicios `aportes`, `profiles` y `problemReports`; `contributionsStore`; los errores de Supabase Auth que hoy se muestran traducidos |

Lo que escribe la gente (bios, nombres y descripciones de colecciones, notas de aportes, reportes) no se traduce. Los correos de auth siguen en español (§10): una persona de la comunidad que use pt-BR los recibe en español.

No entra (§10): el Estudio traducido, /editorial, el manual, la privacidad, los correos, las vistas previas de enlaces, el SEO en portugués y la corrección de la comunidad.

## 4. Stack
Es el stack que ya tiene el proyecto, sin dependencias nuevas de i18n:
- **Tiempo de ejecución:** un `t()` propio en `src/lib/i18n/` con runes (`$state`), interpolación `{nombre}` y plurales con `Intl.PluralRules`.
  - **Por qué no Paraglide:** compila los mensajes en el build y no carga correcciones desde Supabase.
  - **Por qué no svelte-i18n:** no hay señales claras de que se siga manteniendo.
  - Las reglas puras (detección, respaldo, plurales, estado) van en módulos sin Svelte, que se prueban con `node --test`, como el resto de `src/lib/domain`.
- **Datos:** Supabase. Una migración nueva con RLS: lectura pública de las traducciones, escritura solo para el admin.
- **Traducción automática:** un script local de Node (`scripts/i18n-traducir.mjs`). El motor sale de la prueba ciega de I3 (un LLM de Claude o DeepL). La clave de API vive solo en `.env.local` y nunca va al bundle ni a CI.

## 5. Datos y flujos

### 5.1 Claves
- Las claves tienen nombre por superficie: `menu.cerrar`, `filtros.genero`, `ficha.creditos.titulo`.
- La fuente es `src/lib/i18n/es.ts`, un objeto con tipos. `t()` solo acepta claves que existen.
- Géneros y países usan claves generadas, `genero.<slug>` y `pais.<slug>`. Su texto en español sale de su diccionario, no de `es.ts`.
- `hash_fuente` es un hash corto (sha-256, 12 caracteres) del texto en español.

### 5.2 Tablas (borrador; I2 lo cierra)
```
traducciones_fuente (clave text pk, texto_es text, hash text, superficie text, actualizada timestamptz)
traducciones        (clave text, idioma text, texto text, estado text check in ('maquina','revisada'),
                     hash_fuente text, texto_es_fuente text, propuesta text null,
                     actualizada timestamptz, actualizada_por uuid null,
                     primary key (clave, idioma))
```
- `texto_es_fuente` guarda el español del que salió la traducción. En las filas desactualizadas, /estudio/traducciones lo muestra tachado sobre el nuevo (I0, DT1).
- `propuesta` guarda la traducción nueva de máquina para una fila `revisada` que quedó desactualizada; la fila ofrece «Usar» (I0, DT2).
- «Desactualizada» no se guarda: se calcula cuando `traducciones.hash_fuente` no coincide con `traducciones_fuente.hash`.
- RLS: `select` para `anon` y `authenticated`; `insert`, `update` y `delete` solo para admin, con la función de rol que ya existe.
- El script de I3 escribe con la service key y solo en local.

### 5.3 Flujo de traducción
1. Quien cambia un texto lo hace en `es.ts` (o lo cambia en un diccionario).
2. `npm run i18n:traducir`:
   - sube la fuente: inserta o actualiza `traducciones_fuente`;
   - busca las claves sin traducción en pt-BR o con el hash desactualizado;
   - las traduce con el glosario y el nombre de cada clave como contexto;
   - escribe con `estado = 'maquina'`.
   **No toca** las filas `revisada` cuyo hash sigue vigente. Si una fila `revisada` quedó desactualizada, escribe la traducción nueva en `propuesta` y no sobrescribe `texto` sin `--forzar`.
3. El admin corrige en /estudio/traducciones. Al guardar, la fila pasa a `revisada` con el hash vigente.
4. `npm run i18n:sync` baja las traducciones a `src/lib/i18n/pt-BR.json`, que se commitea. Esa es la copia horneada que usan el build y las pruebas, y con la que se trabaja sin red.

### 5.4 Flujo en tiempo de ejecución
1. En `+layout.ts`, antes del primer render, se resuelve el idioma:
   - primero la preferencia guardada (`localStorage['discotica.idioma']`);
   - si no hay, el primer `navigator.languages` que empiece por `pt` da `pt-BR`;
   - en cualquier otro caso, `es`.
2. Con `pt-BR` se importa el chunk `pt-BR.json`, se espera y se pinta. Así el portugués no tiene un destello en español. Con `es` no se carga nada extra.
3. Después del primer pintado se piden a Supabase las filas de pt-BR con `actualizada` posterior a la de la copia horneada, y se aplican encima. Se guardan en caché en `localStorage` con su marca de tiempo.
4. Para cada clave, `t()` busca primero en las correcciones, después en la copia horneada y por último en el español. Nunca muestra la clave.
5. Al cambiar el idioma en el selector, se guarda la preferencia, se carga el chunk si falta y se actualizan `<html lang>` y los textos sin recargar la página.

### 5.5 Glosario (`src/lib/i18n/glosario-pt-BR.md`)
- **Términos fijos:** lanzamiento→lançamento, sello→selo, crate→crate, colección→coleção, sugerir→sugerir… (I3 lo completa).
- **Género (cambió en I0):** lenguaje inclusivo según el contexto. Si hay una forma neutra o normativa que no necesita marca de género, se usa esa (`Bienvenidx a…` → `Boas-vindas à…`). La x solo cuando el contexto la pide y no hay forma neutra. Antes: la x en todos los casos.
- **Sudaca y otros términos de identidad:** no se traducen.
- **Registro:** cercano y directo, en «você» o con formas impersonales, nunca «tu».

## 6. Criterios de aceptación
1. **Español intacto:** en cada etapa de extracción, `visual:compare` contra la referencia previa da **cero diferencias**. El copy queda congelado durante la extracción; un ajuste de texto va en otro commit.
2. **Detección:**
   - con `navigator.languages = ['pt-BR']` o `['pt-PT']` y sin preferencia, se entra en pt-BR;
   - con cualquier otro idioma se entra en es;
   - la preferencia guardada gana siempre.
3. **Selector:** está en el menú y se puede usar con teclado y lector de pantalla. Cada idioma se nombra en su propia lengua («Español», «Português»). No lleva «beta» ni ninguna marca de traducción automática.
4. **Respaldo:** una clave sin pt-BR muestra el español. Una prueba recorre todas las claves de `es.ts` y comprueba que ninguna devuelve la clave.
5. **Correcciones sin deploy:** al guardar en /estudio/traducciones, la recarga siguiente en pt-BR muestra el texto nuevo sin build.
6. **Sin destello:** con pt-BR, el primer pintado ya sale en portugués (prueba de Playwright con la red lenta).
7. **Formato:** fechas y números en pt-BR cuando el idioma es pt-BR; `es-CO` sin cambios en español.
8. **`<html lang>`:** vale `pt-BR` o `es` y cambia en vivo.
9. **Anchos:** el portugués no desborda a 390 ni a 1440 en las superficies públicas (`test:anchos` y capturas en pt-BR).
10. **Fuera de alcance:** el Estudio, la editorial, el manual y la privacidad siguen en español también con pt-BR activo.
11. **Clave de API:** no aparece en `build/`, en CI ni en el bundle.
11a. **Rol de comunidad:** con pt-BR, el recorrido registro (tres pasos) → confirmar → perfil propio → crear colección → añadir un lanzamiento → sugerir → mis aportes → reportar → editar perfil y ajustes no muestra ningún texto de interfaz en español. El perfil de otra persona, visto sin sesión, tampoco.
11b. **Secciones sin traducir:** con pt-BR activo, al entrar en /manual, /privacidad, /editorial o /estudio/* aparece una vez por sección y sesión el aviso «Esta seção ainda não está em português.». Flota bajo el cabecero sin mover la página, tiene `role="status"`, se cierra con × y se va a los 6 s (pausa con puntero o foco).
11c. **Radar:** cada eje se rotula con dos letras en los dos idiomas (Ex De Si Ba Rá / Ex De Si Da Rá) sin recortarse en los vértices laterales. El cambio en español va en su propio commit, fuera de las extracciones.
12. `npm test`, `npm run build`, `npm run lint:tokens` y `npm run test:browser` en verde.

## 7. Orden de implementación

| Etapa | Qué | Toca UI | Modelo · Esfuerzo |
|---|---|---|---|
| I0 | Lienzo: selector en el menú y pestaña «Traducciones» del Estudio | — | Sonnet 5.5 · high |
| I0-G | **Gate:** el usuario aprueba el lienzo | — | sin prompt |
| I1 | Núcleo `src/lib/i18n` (dominio, `t()`, detección, formato) sin encender nada | no | Opus 5.5 · high |
| I2 | Migración, RLS, `i18n:sync` y las correcciones encima en tiempo de ejecución (Supabase local) | no | Opus 5.5 · high |
| I3 | Glosario, `i18n:traducir` y prueba ciega de 30 cadenas (LLM contra DeepL) | no | Sonnet 5.5 · high |
| I3-G | **Gate:** el usuario elige el motor | — | sin prompt |
| I4 | Extracción, lote 1: armazón y descubrimiento (§3.1) | sí (es = 0 dif.) | Sonnet 5.5 · high |
| I5a | Extracción, lote 2: ficha y entidades (§3.1) | sí (es = 0 dif.) | Sonnet 5.5 · high |
| I5b | Extracción, lote 3: rol de comunidad, de /auth a /reportar (§3.1) | sí (es = 0 dif.) | Sonnet 5.5 · high |
| I6 | Géneros y países: claves generadas, nombres visibles en filtros, chips y ficha | sí | Opus 5.5 · medium |
| I7 | /estudio/traducciones (en español) | sí, Estudio | Sonnet 5.5 · high |
| I8 | Encender el selector y la detección; QA en pt-BR (anchos, destello, accesibilidad) | sí | Opus 5.5 · high |

**Perfil de ejecución**
- Opus en I1, I2 e I8, porque fijan la arquitectura, la RLS y el QA. Escalar a xhigh solo si aparece un destello imposible de quitar o hay conflicto con la reactividad de la franja.
- Sonnet en las extracciones, que son mecánicas, con la garantía de cero diferencias. Escalar a Opus solo si un lote toca la animación FLIP de las chips o la franja.

**Secuencia frente a otros planes:** I1, I2 e I3 no tocan la UI y pueden correr ya. I4 en adelante toca los mismos componentes que Cargar más (U35–U38), que a su vez espera la fusión de `cabecero-y-vista-previa`. I4 no empieza hasta que Cargar más esté en `main` (Abiertas 1).

Rama: `traduccion-pt` desde `main`. Una etapa por sesión. Commit y push de la rama solo cuando el usuario escribe «aceptado».

## 8. Decisiones
- **Alcance:** la interfaz pública y los nombres de géneros y países. El Estudio queda en español por ahora.
- **Fuente de las traducciones:** traducción automática y corrección del equipo en una memoria de Supabase, editada desde /estudio/traducciones, sin deploy.
- **Claves:** con nombre más un hash del español, del que sale el estado «desactualizada».
- **Detección:** `navigator.languages`, sin IP ni permisos. La preferencia guardada gana.
- **URL:** la misma para todos los idiomas.
- **Marca:** sin «beta» ni indicadores de traducción automática.
- **Quién corrige:** solo el equipo. La comunidad no.
- **Motor:** script local con glosario. Se elige tras una prueba ciega de 30 cadenas.
- **Garantía:** cero diferencias visuales en español en cada extracción.
- **Tono:** lenguaje inclusivo según el contexto; forma neutra o normativa cuando exista (cambió en I0; antes, la x siempre).

### Decisiones del lienzo I0 (2026-11-30)
Lienzo: https://claude.ai/artifact/1fnfRqycSYSr6pWZEswcfH
- **Selector:** una sola fila al final del panel del menú (visitante y cuenta): «Idioma» a la izquierda y un control segmentado «Español | Português» a la derecha, con el aspecto de SegmentedControl. Cada opción es un `menuitemradio` con su `lang`, con área táctil de 44; ← → pasan entre las dos. Elegir cierra el panel. No hay anuncio al cambiar.
- **Secciones sin traducir:** aviso temporal (criterio 11b), con la superficie flotante del aviso de analítica.
- **/estudio/traducciones:** patrón de Diccionarios, lista agrupada por superficie, filtros por estado, edición en la fila (Guardar = revisada), «Marcar revisada», español anterior tachado en las desactualizadas, «Usar» para la propuesta nueva, aviso de largo cuando el pt supera al es en más de un 30 %. La insignia de la barra cuenta las desactualizadas. El icono de la sección es un recuadro con «pt», el idioma que se edita.
- **Textos públicos:** se traducen la bienvenida y los lemas («sudaca» queda). «Você também pode curtir». Radar con dos letras por eje (criterio 11c).

## 9. Abiertas
1. **Secuencia:** se recomienda empezar I1–I3 ya e I4 después de que Cargar más llegue a `main`. Confírmalo, o elige pausar Cargar más.
2. **Búsqueda por nombre en portugués:** ¿buscar «eletrônica» debe encontrar el género «Electrónica»? Lo barato es sumar los nombres pt-BR como alias de búsqueda cuando el idioma es pt-BR. Se decide en I6.
3. **Medición:** ¿enviar el idioma como dimensión en GA4 para saber cuánto se usa el portugués? Toca la configuración de GA4 que ya existe.
4. **pt-PT:** por ahora cae a pt-BR. Si aparece tráfico de Portugal, se decide si merece su propio idioma.
5. **Lectores de pantalla y la x:** con la regla de I0 la x queda solo donde el contexto la pide, así que pesa menos. Si aparece en un texto visible, se decide caso a caso si lleva `aria-label` con otra forma.
6. **Notas del equipo en Mis aportes (lienzo, DC1):** las escribe el equipo en español, así que quien usa pt-BR lee «Nota da equipe:» seguido de español. Opciones: a) se quedan así; b) motivos frecuentes elegidos de una lista ya traducida, más texto libre; c) traducirlas con el motor al guardarlas.
7. **Vocabulario de «aporte» (lienzo, DC2):** se propone «contribuição»; en pt-BR «aporte» suena a aporte de dinero. Lo cierra el glosario de I3.

## 10. Fuera de alcance
- El Estudio y el admin traducidos (se podrá hacer después con el mismo sistema).
- /editorial, /manual y /privacidad (muestran el aviso de sección sin traducir).
- Los correos de auth (`static/email`, plantillas de Supabase).
- Las vistas previas de enlaces (`vista-previa.php`) y el SEO en portugués, que salen de usar la misma URL.
- La corrección de la comunidad y la edición sobre la propia interfaz.
- Traducir en el navegador en cada visita, o con widgets de terceros.
- Los nombres propios del catálogo.
