# Brief · Traducción de la interfaz al portugués

## Brief v1 (R1 · calibración, 2026-11-28)

### Problema
La Biblioteca solo existe en español. Queremos que se lea en portugués (y luego en otros idiomas). El idioma de entrada debe depender de dónde viene la persona, debe poder cambiarse, y la cobertura debe poder crecer con el tiempo, no salir completa de una vez.

### Modo
Producto. La salida de R4 será una spec para Claude Code.

### Restricciones
- SvelteKit estático (adapter-static, SSR apagado) en Hostinger. No hay servidor Node: la detección pasa en el navegador o en PHP/.htaccess (como `static/vista-previa.php`).
- Los textos están escritos a mano en unos 137 componentes `.svelte` y en módulos de `src/lib/domain`. `app.html` tiene `lang="es"` y las fechas usan el formato `es-CO` (26 usos).
- Los diccionarios del Estudio (géneros, países, sellos, artistas) ya existen en Supabase, con alias, y solo los edita el admin.
- La Biblioteca ya está en producción: cualquier extracción de textos toca casi toda la interfaz y la línea base visual (193 capturas).

### Supuestos validados
- Hoy no hay i18n.
- El español es la fuente y el idioma por defecto. Lo que no esté traducido se muestra en español.
- Los nombres propios no se traducen (artistas, sellos, títulos de lanzamientos).
- La elección manual de idioma gana sobre la detección y se guarda.

### Candidatos
_Brief v2 (R2, 2026-11-28)._
- **2 · Memoria en Supabase + pestaña «Traducciones» en Estudio** — se mantiene como base. Una tabla `traducciones (clave, idioma, texto, estado, hash_fuente)`. El build hornea una copia en el bundle y en el navegador se aplican las correcciones nuevas, guardadas en caché. Estados: máquina, revisada y desactualizada.
- 1 · Archivo + script — no se elige: cada corrección pide un deploy y quedan dos lugares para corregir.
- 3 · Corrección de la comunidad — se descarta: solo corrige el equipo.
- 4 · «Português (beta)» declarado — se descarta: el portugués va sin marca.

### Investigación
_Brief v2 (2026-11-28)._
- **Librería de i18n:** Paraglide JS es la integración oficial de SvelteKit, pero compila los mensajes en el build y no documenta cómo cargarlos de una base en tiempo de ejecución. svelte-i18n funciona en Svelte 5, aunque no hay señales claras de que se siga manteniendo. wuchale y las librerías hechas con runes están por debajo de la versión 1.0 y tienen poco uso. **Conclusión:** un `t()` propio, pequeño, con `$state` e `Intl` (plurales y fechas), encaja con un repo que casi no tiene dependencias y deja cargar correcciones desde Supabase.
- **Precedente de la 2:** Tolgee es la respuesta por defecto, una plataforma de traducción con edición sobre la interfaz y traducción automática con claves propias. El plan gratis en la nube llega a 1.000 cadenas y el autoalojado gratis no da soporte. Hostinger compartido no puede alojarlo. **Lo que diferencia a la 2:** vive en el Estudio, con los roles y la RLS que ya existen, y no suma otro servicio ni otra cuenta. **Riesgo:** es construir un Tolgee pequeño; hay que mantenerlo mínimo.
- **Motor de traducción:** para pt-BR, los LLM ya igualan a DeepL o lo superan un poco, aunque las muestras son pequeñas. DeepL sigue siendo fuerte en cadenas cortas y neutras. Lo que más pesa en la calidad es el glosario y el contexto de cada cadena. **Conclusión:** conviene una prueba ciega con unas 30 cadenas propias antes de elegir. Hay que tratar pt-BR y pt-PT como idiomas distintos.

Fuentes: paraglide-js (github.com/opral/paraglide-js) · intlayer, benchmark de Svelte · tolgee.io/pricing/self-hosted · Capterra, precios de Tolgee · Alconost, «Best LLM for Translation 2026» · SimpleLocalize, «AI translations» · npm @wuchale/svelte

### Dirección
_Brief v3 (R3, 2026-11-28)._ **B, solo lo público.** Los textos se sacan por superficies públicas y el Estudio queda en español por ahora. El portugués se enciende cuando lo público está completo. Eje frente a A: alcance de la migración / riesgo.

- **Garantía:** cada etapa de extracción cierra con cero diferencias visuales en español, y durante la extracción el copy queda congelado.
- **Motor:** un script local (`npm run i18n:traducir`) traduce con un glosario y el nombre de cada clave como contexto. Antes hay una prueba ciega de 30 cadenas, LLM contra DeepL.
- **Tono:** se mantiene la x como marcador de dualidad de género también en portugués («bem-vindxs»), aunque no sea natural en pt-BR. Cambia: «reformular, -e de respaldo» → «x».

### Decisiones
- **Alcance:** la interfaz (botones, menús, filtros, estados, mensajes) y los nombres de géneros y países.
- **Vocabulario:** traducción automática de lo que falta, con corrección humana encima.
- **Detección:** el idioma del navegador (`navigator.language`). Un `pt-*` entra en portugués. No se usa la IP ni se pide permiso de ubicación.
- **URL:** la misma URL para todos. El idioma se guarda en el navegador.
- **Base (R2):** memoria de traducción en Supabase, corregida desde el Estudio, sin deploy.
- **Claves (R2):** con nombre por módulo (`filtros.genero`) más un hash del texto en español. Si el español cambia, la traducción pasa a «desactualizada».
- **Quién corrige (R2):** solo el equipo. La comunidad no.
- **Marca (R2):** «Português» sin «beta» ni ningún indicador de traducción automática.

### Abiertas
_v4 (R4, 2026-11-28)._ La spec está en [spec-traduccion-pt.md](./spec-traduccion-pt.md) y los prompts en [prompts-traduccion-pt-2026-11-28.md](./prompts-traduccion-pt-2026-11-28.md). Las abiertas están en §9 de la spec:
1. La secuencia frente a Cargar más.
2. La búsqueda por nombre en portugués.
3. El idioma como dimensión en GA4.
4. pt-PT.
5. Los lectores de pantalla y la x.

### Fuera de alcance
- La bienvenida editorial, /editorial, /manual y /privacidad (quedan en español en esta fase).
- Nombres propios del catálogo.
- El portugués en Google y en las vistas previas de enlaces (consecuencia de usar la misma URL).
