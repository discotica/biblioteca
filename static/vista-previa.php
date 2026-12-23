<?php
/**
 * Vista previa de enlaces (2026-11-17).
 *
 * El sitio es una SPA sin SSR: WhatsApp, iMessage, Telegram, Slack y compañía
 * leen el HTML sin ejecutar JavaScript, así que solo ven index.html. Apache
 * (.htaccess) envía aquí /lanzamiento/{slug} y /coleccion/{slug}; este script
 * devuelve el mismo index.html con las etiquetas Open Graph de esa ficha en el
 * bloque <!-- vista-previa --> … <!-- /vista-previa --> (src/app.html).
 *
 * Se sirve a todos, no solo a los rastreadores: no depende de reconocer agentes
 * y el título correcto llega desde el primer byte. Para no sumar espera, cada
 * ficha se guarda 10 minutos; el rastreador que genera la vista previa calienta
 * esa caché para quien abre el enlace después.
 *
 * Nunca rompe la página: sin configuración, sin red o sin datos, devuelve
 * index.html con las etiquetas genéricas. Las colecciones privadas no se leen
 * (RLS con la clave publicable), así que no filtran nada.
 *
 * La imagen de una colección es el mosaico de su tile en el perfil: sus 4
 * primeras portadas en 2 × 2 (CollectionMosaic.svelte). Lo compone este mismo
 * script en /vista-previa/coleccion/{usuario}/{slug}-{versión}.jpg. La versión
 * sale de las portadas: si cambian, cambia la dirección y las aplicaciones que
 * guardan la imagen la vuelven a pedir. Solo dibuja portadas del catálogo de una
 * colección pública, nunca una dirección que llegue en la petición.
 *
 * La configuración (URL y clave publicable de Supabase, las mismas del bundle)
 * la escribe scripts/vista-previa-config.mjs al compilar.
 */

const CACHE_TTL = 600;
/** Una ficha que no existe se vuelve a buscar antes: puede publicarse en un rato. */
const CACHE_TTL_MISS = 60;
const HTTP_TIMEOUT = 1.5;
/** Portadas del mosaico: PORTADAS_MOSAICO en src/lib/stores/cratesStore.ts. */
const MOSAIC_COVERS = 4;
const MOSAIC_SIZE = 800;
/** --mosaic-gap (2 px en un tile de ~270) a esta escala. */
const MOSAIC_GAP = 6;
const COVER_TIMEOUT = 4;
const COVER_MAX_BYTES = 8 * 1024 * 1024;
/** Lado máximo de una portada que se decodifica: cuida la memoria del servidor. */
const COVER_MAX_SIDE = 3000;
const SITE_NAME = 'Biblioteca Discótica';

$config = @include __DIR__ . '/vista-previa.config.php';
$origin = is_array($config) && !empty($config['origin']) ? rtrim($config['origin'], '/') : 'https://biblioteca.discotica.com';
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

if (preg_match('#^/vista-previa/coleccion/([^/]+)/([^/]+)-[0-9a-f]{10}\.jpg$#', $path, $m)) {
  vp_serve_mosaic(rawurldecode($m[2]), rawurldecode($m[1]), $config);
  exit;
}

$shellPath = __DIR__ . '/index.html';
$shell = @file_get_contents($shellPath);
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
if ($shell === false) {
  http_response_code(500);
  exit;
}

$meta = null;
if (is_array($config) && !empty($config['supabase_url']) && !empty($config['supabase_key'])) {
  try {
    $meta = vp_cached($path, $_GET, function () use ($path, $config, $origin) {
      return vp_resolve($path, $_GET, $config, $origin);
    });
  } catch (Throwable $e) {
    $meta = null;
  }
}

echo $meta ? vp_inject($shell, $meta, $origin) : $shell;

// ─── Resolución por ruta ────────────────────────────────────────────────────

/** Etiquetas de la ficha, null si no existe o no es pública, false si la red falló. */
function vp_resolve(string $path, array $query, array $config, string $origin) {
  if (preg_match('#^/lanzamiento/([^/]+)/?$#', $path, $m)) {
    return vp_release(rawurldecode($m[1]), $config, $origin);
  }
  if (preg_match('#^/coleccion/([^/]+)/?$#', $path, $m)) {
    $user = isset($query['usuario']) && is_string($query['usuario']) ? $query['usuario'] : '';
    return vp_collection(rawurldecode($m[1]), $user, $config, $origin);
  }
  return null;
}

function vp_release(string $slug, array $config, string $origin) {
  if ($slug === '') return null;
  $select = 'select=slug,title,release_date,type,label,artists,primary_artists,genres,cover';
  $rows = vp_get($config, 'catalog_releases?' . $select . '&slug=eq.' . rawurlencode($slug) . '&limit=1');
  if ($rows === null) return false;
  if (!$rows) {
    // Alias y slugs viejos: el mismo resolvedor que usa la ficha.
    $match = vp_post($config, 'rpc/resolve_release_slug', ['p_slug' => $slug]);
    if (!is_array($match) || count($match) !== 1 || empty($match[0]['release_id'])) return null;
    $rows = vp_get($config, 'catalog_releases?' . $select . '&id=eq.' . rawurlencode($match[0]['release_id']) . '&limit=1');
  }
  if (!$rows) return null;
  $r = $rows[0];

  $artists = vp_names($r['primary_artists'] ?? null) ?: vp_names($r['artists'] ?? null);
  $title = trim((string)($r['title'] ?? ''));
  $artistLine = vp_join_names($artists);
  $year = preg_match('/^(\d{4})/', (string)($r['release_date'] ?? ''), $y) ? $y[1] : '';
  $facts = array_values(array_filter([trim((string)($r['type'] ?? '')), $year, trim((string)($r['label'] ?? ''))]));
  $genres = vp_names($r['genres'] ?? null);

  $description = implode(' · ', $facts);
  if ($genres) $description .= ($description ? '. ' : '') . implode(', ', array_slice($genres, 0, 4));

  return [
    'title' => $artistLine ? "$title — $artistLine" : $title,
    'description' => $description ?: 'Un lanzamiento en la ' . SITE_NAME . '.',
    'image' => vp_image($r['cover'] ?? ''),
    'url' => $origin . '/lanzamiento/' . rawurlencode((string)$r['slug']),
    'type' => 'music.album',
  ];
}

function vp_collection(string $slug, string $username, array $config, string $origin) {
  if ($slug === '' || $username === '') return null;
  $crates = vp_get($config, 'crates?select=id,name,description,slug,profiles!inner(username,display_name)'
    . '&slug=eq.' . rawurlencode($slug)
    . '&profiles.username=eq.' . rawurlencode($username)
    . '&is_public=eq.true&limit=1');
  if ($crates === null) return false;
  if (!$crates) return null;
  $crate = $crates[0];

  $count = null;
  $items = vp_get($config, 'crate_items?select=release_id&crate_id=eq.' . rawurlencode($crate['id']) . '&order=position.asc&limit=' . MOSAIC_COVERS, $count);
  if ($items === null) {
    // Sin orden manual en el entorno (D1): por fecha de alta, como la ficha.
    $items = vp_get($config, 'crate_items?select=release_id&crate_id=eq.' . rawurlencode($crate['id']) . '&order=added_at.asc&limit=' . MOSAIC_COVERS, $count);
  }
  // Como el tile del perfil: un ítem sin portada conserva su casilla.
  $covers = [];
  $ids = array_map(fn($i) => $i['release_id'] ?? null, $items ?: []);
  if (array_filter($ids)) {
    $rows = vp_get($config, 'catalog_releases?select=id,cover&id=in.(' . implode(',', array_map('rawurlencode', array_filter($ids))) . ')');
    if ($rows === null) return false;
    $byId = [];
    foreach ($rows as $row) $byId[$row['id']] = vp_image($row['cover'] ?? '');
    foreach ($ids as $id) $covers[] = $id ? ($byId[$id] ?? null) : null;
  }
  $first = array_values(array_filter($covers))[0] ?? null;
  $image = $first;
  // Sin GD en el servidor, la primera portada: mejor que la imagen genérica.
  $mosaic = $first && vp_can_draw();
  if ($mosaic) {
    $image = $origin . '/vista-previa/coleccion/' . rawurlencode($username) . '/' . rawurlencode((string)$crate['slug'])
      . '-' . vp_mosaic_version($covers) . '.jpg';
  }

  $owner = trim((string)($crate['profiles']['display_name'] ?? ''));
  if ($owner === '') $owner = '@' . $username;
  $description = trim((string)($crate['description'] ?? ''));
  if ($description === '') {
    $description = $count === null ? 'Una colección en la ' . SITE_NAME . '.'
      : ($count === 1 ? '1 lanzamiento' : "$count lanzamientos") . ' en la ' . SITE_NAME . '.';
  }

  return [
    'title' => vp_loose_bar(trim((string)$crate['name'])) . " — colección de $owner",
    'description' => vp_clip($description, 200),
    'image' => $image,
    'image_size' => $mosaic ? MOSAIC_SIZE : null,
    'covers' => $covers,
    'url' => $origin . '/coleccion/' . rawurlencode((string)$crate['slug']) . '?usuario=' . rawurlencode($username),
    'type' => 'website',
  ];
}

// ─── Etiquetas ──────────────────────────────────────────────────────────────

function vp_inject(string $shell, array $m, string $origin): string {
  $e = fn($v) => htmlspecialchars((string)$v, ENT_QUOTES | ENT_HTML5, 'UTF-8');
  $title = $m['title'] . ' — ' . SITE_NAME;
  $tags = [
    '<title>' . $e($title) . '</title>',
    '<meta name="description" content="' . $e($m['description']) . '" />',
    '<link rel="canonical" href="' . $e($m['url']) . '" />',
    '<meta property="og:site_name" content="' . SITE_NAME . '" />',
    '<meta property="og:locale" content="es_LA" />',
    '<meta property="og:type" content="' . $e($m['type']) . '" />',
    '<meta property="og:title" content="' . $e($m['title']) . '" />',
    '<meta property="og:description" content="' . $e($m['description']) . '" />',
    '<meta property="og:url" content="' . $e($m['url']) . '" />',
  ];
  if (!empty($m['image'])) {
    // Imagen cuadrada (portada o mosaico): tarjeta compacta.
    $tags[] = '<meta property="og:image" content="' . $e($m['image']) . '" />';
    if (!empty($m['image_size'])) {
      $tags[] = '<meta property="og:image:type" content="image/jpeg" />';
      $tags[] = '<meta property="og:image:width" content="' . (int)$m['image_size'] . '" />';
      $tags[] = '<meta property="og:image:height" content="' . (int)$m['image_size'] . '" />';
    }
    $tags[] = '<meta property="og:image:alt" content="' . $e($m['title']) . '" />';
    $tags[] = '<meta name="twitter:card" content="summary" />';
  } else {
    $tags[] = '<meta property="og:image" content="' . $e($origin . '/img/vista-previa.png') . '" />';
    $tags[] = '<meta property="og:image:width" content="1200" />';
    $tags[] = '<meta property="og:image:height" content="630" />';
    $tags[] = '<meta name="twitter:card" content="summary_large_image" />';
  }
  $block = "<!-- vista-previa -->\n\t\t" . implode("\n\t\t", $tags) . "\n\t\t<!-- /vista-previa -->";
  $out = preg_replace('#<!-- vista-previa -->.*?<!-- /vista-previa -->#s', str_replace(['\\', '$'], ['\\\\', '\\$'], $block), $shell, 1, $n);
  return $n === 1 && is_string($out) ? $out : $shell;
}

/**
 * WhatsApp no muestra AVIF, que es lo que guarda el catálogo de Bandcamp
 * (a{id}_1x1_700.avif). Bandcamp sirve la misma imagen en JPG de 700 px
 * (a{id}_16.jpg, ~110 KB): cabe en el límite de las vistas previas.
 * Otra AVIF sin equivalente conocido cae en la imagen genérica.
 */
function vp_image($url): ?string {
  $url = trim((string)$url);
  if (!preg_match('#^https://#i', $url)) return null;
  if (preg_match('#^https://f\d+\.bcbits\.com/img/(a?\d+)_#i', $url, $m)) {
    return 'https://f4.bcbits.com/img/' . $m[1] . '_16.jpg';
  }
  if (preg_match('#\.avif(\?|$)#i', $url)) return null;
  return $url;
}

function vp_names($value): array {
  if (is_string($value)) $value = json_decode($value, true);
  if (!is_array($value)) return [];
  $names = [];
  foreach ($value as $item) {
    $name = is_array($item) ? ($item['name'] ?? '') : $item;
    $name = trim((string)$name);
    if ($name !== '') $names[] = $name;
  }
  return $names;
}

function vp_join_names(array $names): string {
  if (count($names) <= 1) return $names[0] ?? '';
  $last = array_pop($names);
  return implode(', ', $names) . ' y ' . $last;
}

/**
 * La barra de un nombre (| o │, con o sin espacios) sale como « | » con espacios
 * de medio cuadratín: con uno normal se ve pegada a las palabras y aquí no hay
 * CSS que la separe (en el sitio, src/lib/ui/TextoConBarra.svelte).
 */
function vp_loose_bar(string $text): string {
  return preg_replace('/\s*[|│]\s*/u', "\u{2002}|\u{2002}", $text) ?? $text;
}

function vp_clip(string $text, int $max): string {
  $text = preg_replace('/\s+/u', ' ', $text);
  if (mb_strlen($text) <= $max) return $text;
  return rtrim(mb_substr($text, 0, $max - 1)) . '…';
}

// ─── Mosaico ────────────────────────────────────────────────────────────────

function vp_can_draw(): bool {
  return function_exists('imagecreatefromstring') && function_exists('imagejpeg') && function_exists('curl_multi_init');
}

function vp_mosaic_version(array $covers): string {
  return substr(sha1(json_encode([MOSAIC_SIZE, MOSAIC_GAP, $covers])), 0, 10);
}

/** El JPG del mosaico, 404 si la colección no existe o es privada, o la imagen genérica. */
function vp_serve_mosaic(string $slug, string $username, $config): void {
  $meta = null;
  if (is_array($config) && !empty($config['supabase_url']) && !empty($config['supabase_key'])) {
    try {
      // La misma entrada de caché que la página de la colección.
      $path = '/coleccion/' . rawurlencode($slug);
      $query = ['usuario' => $username];
      $meta = vp_cached($path, $query, fn() => vp_resolve($path, $query, $config, rtrim((string)($config['origin'] ?? ''), '/')));
    } catch (Throwable $e) {
      $meta = null;
    }
  }
  if (!$meta) {
    http_response_code(404);
    header('Cache-Control: no-store');
    return;
  }

  $jpeg = null;
  $complete = false;
  if (vp_can_draw() && array_filter($meta['covers'] ?? [])) {
    $key = sha1("mosaico/$username/$slug");
    $file = vp_cache_dir() . "/$key-" . vp_mosaic_version($meta['covers']) . '.jpg';
    $jpeg = is_file($file) ? (@file_get_contents($file) ?: null) : null;
    $complete = $jpeg !== null;
    if ($jpeg === null) {
      try {
        [$jpeg, $complete] = vp_draw_mosaic($meta['covers']);
      } catch (Throwable $e) {
        $jpeg = null;
      }
      if ($jpeg !== null && $complete) {
        // Una imagen por colección: la versión anterior ya no se usa.
        foreach (glob(vp_cache_dir() . "/$key-*.jpg") ?: [] as $old) @unlink($old);
        @file_put_contents($file, $jpeg, LOCK_EX);
      }
    }
  }
  if ($jpeg === null) {
    header('Cache-Control: no-store');
    header('Location: /img/vista-previa.png', true, 302);
    return;
  }
  header('Content-Type: image/jpeg');
  header('Content-Length: ' . strlen($jpeg));
  // Con una portada que no respondió, se intenta de nuevo en la próxima visita.
  header('Cache-Control: ' . ($complete ? 'public, max-age=86400' : 'no-store'));
  echo $jpeg;
}

/** [JPG o null si no hay ninguna portada, si están todas las que debían]. */
function vp_draw_mosaic(array $covers): array {
  $bodies = vp_fetch_covers($covers);
  $canvas = imagecreatetruecolor(MOSAIC_SIZE, MOSAIC_SIZE);
  imagefill($canvas, 0, 0, imagecolorallocate($canvas, 0x16, 0x16, 0x16)); // --color-panel
  $empty = imagecolorallocate($canvas, 0x1d, 0x1d, 0x1c); // --color-superficie-1 sobre el panel
  $cell = intdiv(MOSAIC_SIZE - MOSAIC_GAP, 2);
  $logo = @imagecreatefrompng(__DIR__ . '/img/vista-previa-sin-portada.png');
  $drawn = 0;
  $complete = true;

  for ($i = 0; $i < MOSAIC_COVERS; $i++) {
    $x = ($i % 2) * ($cell + MOSAIC_GAP);
    $y = intdiv($i, 2) * ($cell + MOSAIC_GAP);
    if ($i >= count($covers)) {
      imagefilledrectangle($canvas, $x, $y, $x + $cell - 1, $y + $cell - 1, $empty);
      continue;
    }
    $cover = null;
    $size = isset($bodies[$i]) ? @getimagesizefromstring($bodies[$i]) : false;
    if ($size && $size[0] > 0 && $size[1] > 0 && max($size[0], $size[1]) <= COVER_MAX_SIDE) {
      $cover = @imagecreatefromstring($bodies[$i]) ?: null;
    }
    unset($bodies[$i]);
    if ($cover) $drawn++;
    elseif ($covers[$i]) $complete = false;
    // Sin portada, el logo atenuado (Cover.svelte).
    $source = $cover ?: $logo;
    if (!$source) continue;
    // object-fit: cover: el cuadrado central.
    $w = imagesx($source);
    $h = imagesy($source);
    $side = min($w, $h);
    imagecopyresampled($canvas, $source, $x, $y, intdiv($w - $side, 2), intdiv($h - $side, 2), $cell, $cell, $side, $side);
    unset($cover, $source);
  }
  if (!$drawn) return [null, false];

  ob_start();
  imagejpeg($canvas, null, 84);
  return [ob_get_clean() ?: null, $complete];
}

/** Las portadas a la vez, por casilla. Falta la que no respondió. */
function vp_fetch_covers(array $covers): array {
  $multi = curl_multi_init();
  $handles = [];
  foreach ($covers as $i => $url) {
    if (!$url) continue;
    $ch = curl_init($url);
    curl_setopt_array($ch, [
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_FOLLOWLOCATION => true,
      CURLOPT_MAXREDIRS => 3,
      CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
      CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
      CURLOPT_CONNECTTIMEOUT => 2,
      CURLOPT_TIMEOUT => COVER_TIMEOUT,
      CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; vista-previa)',
      CURLOPT_NOPROGRESS => false,
      CURLOPT_PROGRESSFUNCTION => fn($ch, $total, $now) => max($total, $now) > COVER_MAX_BYTES ? 1 : 0,
    ]);
    curl_multi_add_handle($multi, $ch);
    $handles[$i] = $ch;
  }
  do {
    $status = curl_multi_exec($multi, $running);
    if ($running) curl_multi_select($multi, 0.5);
  } while ($running && $status === CURLM_OK);

  $bodies = [];
  foreach ($handles as $i => $ch) {
    $body = curl_multi_getcontent($ch);
    if (curl_errno($ch) === 0 && curl_getinfo($ch, CURLINFO_RESPONSE_CODE) === 200 && $body) $bodies[$i] = $body;
    curl_multi_remove_handle($multi, $ch);
  }
  curl_multi_close($multi);
  return $bodies;
}

// ─── Caché ──────────────────────────────────────────────────────────────────

/** v2: las fichas de colección guardan sus portadas (2026-12-23). */
function vp_cache_dir(): string {
  return sys_get_temp_dir() . '/discotica-vista-previa-v2';
}

function vp_cached(string $path, array $query, callable $build): ?array {
  $dir = vp_cache_dir();
  $key = sha1($path . '?' . ($query['usuario'] ?? ''));
  $file = "$dir/$key.json";
  $stale = null;
  if (is_file($file)) {
    $cached = json_decode((string)@file_get_contents($file), true);
    if (is_array($cached) && array_key_exists('meta', $cached)) {
      $ttl = $cached['meta'] === null ? CACHE_TTL_MISS : CACHE_TTL;
      if (time() - (int)@filemtime($file) < $ttl) return $cached['meta'];
      $stale = $cached['meta'];
    }
  }
  $meta = $build();
  if ($meta === false) return $stale; // fallo de red: lo último que se supo
  if (!is_dir($dir)) @mkdir($dir, 0700, true);
  @file_put_contents($file, json_encode(['meta' => $meta]), LOCK_EX);
  return $meta;
}

// ─── PostgREST ──────────────────────────────────────────────────────────────

/** Filas, [] si no hay, null si la petición falla. $count recibe el total si lo hay. */
function vp_get(array $config, string $resource, &$count = null): ?array {
  return vp_request($config, 'GET', $resource, null, $count);
}

function vp_post(array $config, string $resource, array $body): ?array {
  $count = null;
  return vp_request($config, 'POST', $resource, $body, $count);
}

function vp_request(array $config, string $method, string $resource, ?array $body, &$count): ?array {
  $url = rtrim($config['supabase_url'], '/') . '/rest/v1/' . $resource;
  $headers = [
    'apikey: ' . $config['supabase_key'],
    'Accept: application/json',
    'Prefer: count=exact',
  ];
  // Las claves sb_publishable_ no son JWT: solo van en apikey.
  if (strpos($config['supabase_key'], 'sb_') !== 0) $headers[] = 'Authorization: Bearer ' . $config['supabase_key'];
  if ($body !== null) $headers[] = 'Content-Type: application/json';

  $responseHeaders = [];
  if (function_exists('curl_init')) {
    // Una sola conexión para todas las consultas de la ficha.
    static $ch = null;
    $ch ??= curl_init();
    curl_reset($ch);
    curl_setopt_array($ch, [
      CURLOPT_URL => $url,
      CURLOPT_CUSTOMREQUEST => $method,
      CURLOPT_HTTPHEADER => $headers,
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_CONNECTTIMEOUT_MS => (int)(HTTP_TIMEOUT * 1000),
      CURLOPT_TIMEOUT_MS => (int)(HTTP_TIMEOUT * 1000),
      CURLOPT_HEADERFUNCTION => function ($ch, $line) use (&$responseHeaders) {
        $responseHeaders[] = trim($line);
        return strlen($line);
      },
    ]);
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
    $raw = curl_exec($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  } else {
    $context = stream_context_create(['http' => [
      'method' => $method,
      'header' => implode("\r\n", $headers),
      'content' => $body !== null ? json_encode($body) : null,
      'timeout' => HTTP_TIMEOUT,
      'ignore_errors' => true,
    ]]);
    $raw = @file_get_contents($url, false, $context);
    $responseHeaders = $http_response_header ?? [];
    $status = preg_match('#^HTTP/\S+ (\d+)#', $responseHeaders[0] ?? '', $s) ? (int)$s[1] : 0;
  }

  if ($raw === false || $status < 200 || $status >= 300) return null;
  foreach ($responseHeaders as $line) {
    if (preg_match('#^content-range:\s*\S+/(\d+)#i', $line, $c)) $count = (int)$c[1];
  }
  $data = json_decode($raw, true);
  return is_array($data) ? $data : null;
}
