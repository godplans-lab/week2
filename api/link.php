<?php
/**
 * Andaluz AI – reads a link the user shares in the chat (web page, article, social media post,
 * YouTube / TikTok video page, Reddit thread with comments) so the agent can analyse it.
 * Only public http(s) addresses are fetched; private and internal addresses are refused.
 */
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
@set_time_limit(200);

function out($a, $code = 200) {
    http_response_code($code);
    echo json_encode($a, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(['error' => 'method'], 405);
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && !preg_match('#^https?://(www\.)?andaluzai\.com$#i', $origin)
    && !preg_match('#^http://(localhost|127\.0\.0\.1)(:\d+)?$#', $origin)) {
    out(['error' => 'forbidden'], 403);
}
$config = require __DIR__ . '/config.php';

// At most 20 links per 10 minutes per visitor.
$ip = $_SERVER['REMOTE_ADDR'] ?? 'x';
if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) && ($b6 = @inet_pton($ip)) !== false) $ip = bin2hex(substr($b6, 0, 8)) . '::/64';
$rl = sys_get_temp_dir() . '/andaluz_link_' . md5($ip);
$now = time();
$hits = is_file($rl) ? array_filter(json_decode(@file_get_contents($rl), true) ?: [], fn($t) => $t > $now - 600) : [];
if (count($hits) >= 20) out(['error' => 'too_many'], 429);
$hits[] = $now;
@file_put_contents($rl, json_encode(array_values($hits)), LOCK_EX);

$in = json_decode((string) file_get_contents('php://input'), true);
$url = trim((string) ($in['url'] ?? ''));
if (strlen($url) > 2000 || !preg_match('#^https?://[^\s]+$#i', $url)) out(['error' => 'bad_url']);
$parts = parse_url($url);
if (!$parts || empty($parts['host'])) out(['error' => 'bad_url']);
$host = strtolower(preg_replace('/^www\./', '', $parts['host']));
const MAX_TEXT = 9000;

// ---- Safe fetching: public addresses only, the checked address is pinned, redirects re-checked ----
function public_ips($h) {
    if (filter_var($h, FILTER_VALIDATE_IP)) $ips = [$h];
    else {
        $ips = @gethostbynamel($h) ?: [];
        foreach ((@dns_get_record($h, DNS_AAAA) ?: []) as $r) if (!empty($r['ipv6'])) $ips[] = $r['ipv6'];
    }
    if (!$ips) return [];
    foreach ($ips as $a) {
        // Only globally routable addresses (also refuses carrier-grade NAT, benchmark and other special ranges).
        if (!filter_var($a, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE | (defined('FILTER_FLAG_GLOBAL_RANGE') ? FILTER_FLAG_GLOBAL_RANGE : 0))) return [];
    }
    return $ips;
}
function http_get($url, $headers = [], $max = 2500000, $timeout = 12) {
    for ($hop = 0; $hop < 4; $hop++) {
        $p = parse_url($url);
        $scheme = strtolower($p['scheme'] ?? '');
        if (!$p || !in_array($scheme, ['http', 'https'], true) || empty($p['host'])) return [0, '', ''];
        $port = (int) ($p['port'] ?? ($scheme === 'https' ? 443 : 80));
        if (!in_array($port, [80, 443], true)) return [0, '', ''];
        $ips = public_ips($p['host']);
        if (!$ips) return [0, '', ''];
        $v4 = array_values(array_filter($ips, fn($a) => strpos($a, ':') === false));
        $pin = $v4[0] ?? $ips[0];
        $body = '';
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RESOLVE => [$p['host'] . ':' . $port . ':' . (strpos($pin, ':') !== false ? '[' . $pin . ']' : $pin)],
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_TIMEOUT => $timeout, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_ENCODING => '',
            CURLOPT_USERAGENT => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
            CURLOPT_HTTPHEADER => array_merge(['Accept: text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
                'Accept-Language: en-US,en;q=0.9,pt;q=0.7,es;q=0.6'], $headers),
            CURLOPT_WRITEFUNCTION => function ($ch, $chunk) use (&$body, $max) {
                $body .= $chunk;
                return strlen($body) > $max ? 0 : strlen($chunk);
            },
        ]);
        curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $loc = (string) curl_getinfo($ch, CURLINFO_REDIRECT_URL);
        $type = (string) curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
        curl_close($ch);
        if ($status >= 300 && $status < 400 && $loc !== '') { $url = $loc; continue; }
        return [$status, $body, $type];
    }
    return [0, '', ''];
}
function jget($url, $headers = []) {
    [$st, $body] = http_get($url, $headers, 1500000);
    return $st === 200 ? json_decode($body, true) : null;
}
function utf8($s) {
    $s = (string) $s;
    return mb_check_encoding($s, 'UTF-8') ? $s : mb_convert_encoding($s, 'UTF-8', 'Windows-1252');
}
function clean($s) {
    $s = html_entity_decode(utf8($s), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $s = preg_replace("/[ \t\x{00A0}]+/u", ' ', $s);
    return trim(preg_replace("/\s*\n\s*/u", "\n", $s));
}
function meta_tag($html, $key) {
    $k = preg_quote($key, '#');
    if (preg_match('#<meta[^>]+(?:property|name)=["\']' . $k . '["\'][^>]*content=["\']([^"\']*)#i', $html, $m)
        || preg_match('#<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name)=["\']' . $k . '["\']#i', $html, $m)) return clean($m[1]);
    return '';
}
function html_page($html) {
    $title = preg_match('#<title[^>]*>(.*?)</title>#is', $html, $m) ? clean(strip_tags($m[1])) : '';
    $title = meta_tag($html, 'og:title') ?: $title;
    $desc = meta_tag($html, 'og:description') ?: meta_tag($html, 'description');
    $h = preg_replace('#<(script|style|noscript|svg|nav|footer|header|form|iframe|template)\b[^>]*>.*?</\1>#is', ' ', $html);
    $main = preg_match('#<(article|main)\b[^>]*>(.*?)</\1>#is', $h, $mm) && strlen(strip_tags($mm[2])) > 400 ? $mm[2] : $h;
    $main = preg_replace('#<(br|/p|/div|/li|/h[1-6]|/tr|/section|/blockquote)\b[^>]*>#i', "\n", $main);
    $text = clean(strip_tags($main));
    return [$title, $desc, $text];
}
function tavily_extract($key, $url) {
    if ($key === '') return '';
    $ch = curl_init('https://api.tavily.com/extract');
    curl_setopt_array($ch, [
        CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 25,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $key],
        CURLOPT_POSTFIELDS => json_encode(['urls' => [$url], 'extract_depth' => 'basic']),
    ]);
    $body = curl_exec($ch);
    $st = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $j = json_decode((string) $body, true);
    return $st === 200 && !empty($j['results'][0]['raw_content']) ? clean($j['results'][0]['raw_content']) : '';
}
function finish($kind, $title, $text, $note = '') {
    $text = trim($text);
    if (mb_strlen($text) > MAX_TEXT) $text = mb_substr($text, 0, MAX_TEXT) . "\n[... shortened]";
    if ($text === '') out(['error' => 'empty', 'reason' => $note ?: 'the page has no readable text']);
    global $IMAGES;
    out(['ok' => true, 'kind' => $kind, 'title' => mb_substr(clean($title), 0, 200), 'text' => $text . ($note ? "\n[Note: " . $note . ']' : ''),
        'images' => $IMAGES ?? []]);
}
$tavilyKey = trim((string) ($config['tavily_api_key'] ?? ''));

// Captions text from a YouTube timedtext XML (both the classic <text> and the newer <p> format).
function yt_caption_text($xml) {
    $parts = [];
    if (preg_match_all('#<text[^>]*>(.*?)</text>#s', $xml, $tt)) $parts = $tt[1];
    elseif (preg_match_all('#<p\b[^>]*>(.*?)</p>#s', $xml, $tt)) $parts = $tt[1];
    $parts = array_map(fn($x) => strip_tags($x), $parts);
    return clean(html_entity_decode(html_entity_decode(implode(' ', $parts), ENT_QUOTES | ENT_HTML5, 'UTF-8'), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
}
// Captions through YouTube's app interface, used when the web page does not give them.
function yt_captions_app($id, $html) {
    $key = preg_match('#"INNERTUBE_API_KEY":\s*"([A-Za-z0-9_-]+)"#', $html, $k) ? $k[1] : 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';
    $ch = curl_init('https://www.youtube.com/youtubei/v1/player?key=' . $key . '&prettyPrint=false');
    curl_setopt_array($ch, [
        CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12, CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_ENCODING => '',
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept-Language: en-US,en;q=0.9',
            'User-Agent: com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip'],
        CURLOPT_POSTFIELDS => json_encode(['context' => ['client' => ['clientName' => 'ANDROID', 'clientVersion' => '20.10.38',
            'androidSdkVersion' => 30, 'hl' => 'en']], 'videoId' => $id]),
    ]);
    $body = curl_exec($ch);
    curl_close($ch);
    $j = json_decode((string) $body, true);
    $GLOBALS['YT_PLAYER'] = is_array($j) ? $j : [];
    $tracks = $j['captions']['playerCaptionsTracklistRenderer']['captionTracks'] ?? [];
    if (!$tracks) return '';
    usort($tracks, fn($a, $b) => (($a['kind'] ?? '') === 'asr') <=> (($b['kind'] ?? '') === 'asr'));   // human-made captions first
    foreach (array_slice($tracks, 0, 2) as $t) {
        $u = str_replace('&fmt=srv3', '', (string) ($t['baseUrl'] ?? ''));
        if (!preg_match('#^https://(www\.)?youtube\.com/#', $u)) continue;
        [$s2, $xml] = http_get($u, [], 1500000);
        $txt = $s2 === 200 ? yt_caption_text($xml) : '';
        if (mb_strlen($txt) > 40) return $txt;
    }
    return '';
}

// =====================================================================================================
// SOCIAL MEDIA READER (TikTok, Instagram, Facebook, X) through Apify, plus YouTube comments and frames.
// The real content is read: the post text, the comments, the photos (looked at by the vision model),
// the video's spoken words (Groq Whisper) and pictures from the video (frames taken in the browser).
// Switched on when the administrator has entered an Apify token in the administrator window.
// =====================================================================================================
require_once __DIR__ . '/lib-store.php';
$apifyToken = trim((string) az_setting('apify_token', $config['apify_token'] ?? ''));
$ytKey      = trim((string) az_setting('youtube_key', $config['youtube_api_key'] ?? ''));
$groqKey    = trim((string) ($config['groq_api_key'] ?? ''));
$IMAGES = [];          // pictures for the vision model (data URLs, max 3)
$VIDEO_TOKEN = null;   // a downloaded video the browser takes frames from (api/media.php)

function sget($a, $path, $default = null) {
    foreach (explode('.', $path) as $k) { if (!is_array($a) || !array_key_exists($k, $a)) return $default; $a = $a[$k]; }
    return $a;
}
function num($n) { return is_numeric($n) ? number_format((float) $n) : ''; }
function line($label, $v) { $v = is_string($v) ? trim($v) : $v; return ($v === '' || $v === null) ? '' : $label . ': ' . $v . "\n"; }
function cap($s, $n) { $s = trim((string) $s); return mb_strlen($s) > $n ? mb_substr($s, 0, $n) . ' [...]' : $s; }

// Download a file (video or picture) from a public address into a temporary file.
function http_download($url, $max, $timeout = 60) {
    $tmp = tempnam(sys_get_temp_dir(), 'azm');
    for ($hop = 0; $hop < 4; $hop++) {
        $p = parse_url($url);
        if (!$p || !in_array(strtolower($p['scheme'] ?? ''), ['http', 'https'], true) || empty($p['host'])) break;
        $port = (int) ($p['port'] ?? (strtolower($p['scheme']) === 'https' ? 443 : 80));
        if (!in_array($port, [80, 443], true)) break;
        $ips = public_ips($p['host']);
        if (!$ips) break;
        $v4 = array_values(array_filter($ips, fn($a) => strpos($a, ':') === false));
        $pin = $v4[0] ?? $ips[0];
        $fh = fopen($tmp, 'w');
        $size = 0;
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RESOLVE => [$p['host'] . ':' . $port . ':' . (strpos($pin, ':') !== false ? '[' . $pin . ']' : $pin)],
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS, CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_TIMEOUT => $timeout, CURLOPT_CONNECTTIMEOUT => 6,
            CURLOPT_USERAGENT => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
            CURLOPT_HTTPHEADER => ['Accept: */*', 'Referer: ' . $p['scheme'] . '://' . $p['host'] . '/'],
            CURLOPT_WRITEFUNCTION => function ($ch, $chunk) use ($fh, &$size, $max) {
                $size += strlen($chunk);
                if ($size > $max) return 0;
                return fwrite($fh, $chunk);
            },
        ]);
        curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $loc = (string) curl_getinfo($ch, CURLINFO_REDIRECT_URL);
        $type = (string) curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
        curl_close($ch);
        fclose($fh);
        if ($status >= 300 && $status < 400 && $loc !== '') { $url = $loc; continue; }
        if ($status === 200 && $size > 0 && $size <= $max) return [$tmp, $type, $size];
        break;
    }
    @unlink($tmp);
    return [null, '', 0];
}

// A picture → a fresh, smaller JPEG (anything hidden in the file is dropped) as a data URL.
function picture($url, $maxSide = 1024) {
    if (!is_string($url) || !preg_match('#^https?://#i', $url)) return null;
    [$f] = http_download($url, 8 * 1024 * 1024, 20);
    if (!$f) return null;
    $bin = (string) file_get_contents($f);
    @unlink($f);
    $info = @getimagesizefromstring($bin);
    if (!$info || $info[0] < 16 || $info[1] < 16 || $info[0] * $info[1] > 40000000) return null;
    if (!function_exists('imagecreatefromstring')) {
        return in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG], true) && strlen($bin) < 3000000 ? 'data:' . $info['mime'] . ';base64,' . base64_encode($bin) : null;
    }
    $im = @imagecreatefromstring($bin);
    if (!$im) return null;
    $w = imagesx($im); $h = imagesy($im);
    $s = min(1, $maxSide / max($w, $h));
    if ($s < 1) {
        $nw = max(1, (int) round($w * $s)); $nh = max(1, (int) round($h * $s));
        $dst = imagecreatetruecolor($nw, $nh);
        imagefill($dst, 0, 0, imagecolorallocate($dst, 255, 255, 255));
        imagecopyresampled($dst, $im, 0, 0, 0, 0, $nw, $nh, $w, $h);
        imagedestroy($im);
        $im = $dst;
    }
    ob_start();
    imagejpeg($im, null, 82);
    $out = ob_get_clean();
    imagedestroy($im);
    return $out ? 'data:image/jpeg;base64,' . base64_encode($out) : null;
}
function add_pictures($urls) {
    global $IMAGES;
    foreach ($urls as $u) {
        if (count($IMAGES) >= 3) return;
        if (($d = picture($u)) !== null) $IMAGES[] = $d;
    }
}

// The spoken words of a video file (Groq Whisper; up to 25 MB).
function whisper($groqKey, $file) {
    if ($groqKey === '' || !$file) return '';
    $ch = curl_init('https://api.groq.com/openai/v1/audio/transcriptions');
    curl_setopt_array($ch, [
        CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 90,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $groqKey],
        CURLOPT_POSTFIELDS => ['file' => new CURLFile($file, 'video/mp4', 'video.mp4'),
            'model' => 'whisper-large-v3-turbo', 'response_format' => 'json', 'temperature' => '0'],
    ]);
    $body = curl_exec($ch);
    $st = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $j = json_decode((string) $body, true);
    if ($st !== 200) error_log('Link reader Whisper ' . $st . ': ' . substr((string) $body, 0, 200));
    $GLOBALS['WHISPER_OK'] = $st === 200;
    return $st === 200 ? trim((string) ($j['text'] ?? '')) : '';
}

// Download a video, transcribe its speech and keep it briefly so the browser can take pictures from it.
$VIDEO_STATE = '';   // '', 'ok', 'silent', 'no_download', 'no_transcript'
function read_video($url) {
    global $groqKey, $VIDEO_TOKEN, $VIDEO_STATE;
    if (!is_string($url) || $url === '') return '';
    [$f, $type, $size] = http_download($url, 25 * 1024 * 1024, 70);
    $VIDEO_STATE = 'no_download';
    if (!$f) return '';
    $head = (string) file_get_contents($f, false, null, 0, 12);
    if (substr($head, 4, 4) !== 'ftyp' && strncmp($head, "\x1A\x45\xDF\xA3", 4) !== 0) { @unlink($f); return ''; }
    $speech = whisper($groqKey, $f);
    $VIDEO_STATE = $speech !== '' ? 'ok' : ($GLOBALS['WHISPER_OK'] ?? false ? 'silent' : 'no_transcript');
    $dir = az_private_dir('media');
    foreach (glob($dir . '/*.mp4') ?: [] as $old) if (filemtime($old) < time() - 1200) @unlink($old);
    $token = bin2hex(random_bytes(16));
    if (@rename($f, $dir . '/' . $token . '.mp4')) $VIDEO_TOKEN = $token; else @unlink($f);
    return $speech;
}

// Run Apify scrapers (several at once) and return their results.
function apify_many($token, $jobs, $timeout = 90) {
    $mh = curl_multi_init();
    $hs = [];
    foreach ($jobs as $k => [$actor, $input]) {
        $ch = curl_init(($GLOBALS['config']['apify_base'] ?? 'https://api.apify.com') . '/v2/acts/' . $actor . '/run-sync-get-dataset-items?format=json&clean=true&timeout=' . $timeout . '&maxTotalChargeUsd=0.5');
        curl_setopt_array($ch, [
            CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => $timeout + 20, CURLOPT_CONNECTTIMEOUT => 8,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $token],
            CURLOPT_POSTFIELDS => json_encode($input),
        ]);
        curl_multi_add_handle($mh, $ch);
        $hs[$k] = $ch;
    }
    do { $st = curl_multi_exec($mh, $running); if ($running) curl_multi_select($mh, 1.0); } while ($running && $st === CURLM_OK);
    $out = [];
    foreach ($hs as $k => $ch) {
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $body = curl_multi_getcontent($ch);
        $j = json_decode((string) $body, true);
        if ($code < 200 || $code >= 300 || !is_array($j)) {
            error_log('Link reader Apify ' . $jobs[$k][0] . ' ' . $code . ': ' . substr((string) $body, 0, 300));
            $j = [];
        }
        $out[$k] = array_values(array_filter($j, fn($i) => is_array($i) && empty($i['error']) && empty($i['noResults'])));
        curl_multi_remove_handle($mh, $ch);
        curl_close($ch);
    }
    curl_multi_close($mh);
    return $out;
}
function comments_block($list, $max = 25) {
    $t = '';
    $n = 0;
    foreach ($list as $c) {
        $txt = trim(preg_replace('/\s+/u', ' ', (string) ($c[0] ?? '')));
        if ($txt === '') continue;
        $t .= '- ' . ($c[1] !== '' ? $c[1] . ': ' : '') . cap($txt, 300) . ($c[2] ? ' (' . num($c[2]) . ' likes)' : '') . "\n";
        if (++$n >= $max) break;
    }
    return $t === '' ? '' : "\nComments (" . $n . " shown):\n" . $t;
}
// Find values anywhere in a nested result (scrapers name some fields differently over time).
function find_keys($a, $re, &$found = [], $depth = 0) {
    if (!is_array($a) || $depth > 6) return $found;
    foreach ($a as $k => $v) {
        if (is_string($k) && preg_match($re, $k) && is_string($v) && $v !== '') $found[] = $v;
        elseif (is_array($v)) find_keys($v, $re, $found, $depth + 1);
    }
    return $found;
}
function video_note() {
    switch ($GLOBALS['VIDEO_STATE']) {
        case 'silent': return 'no spoken words were found in this video (music only or silent) - describe what is shown';
        case 'no_download': return 'the video file could not be downloaded, so its spoken words are not included - summarise the text, comments and pictures';
        case 'no_transcript': return 'the spoken words of this video could not be transcribed right now - summarise the text, comments and pictures';
    }
    return '';
}
function social_finish($kind, $title, $info, $caption, $speech, $extra, $comments, $note = '') {
    global $IMAGES, $VIDEO_TOKEN;
    if ($note === '' && $speech === '') $note = video_note();
    $text = $info . ($caption !== '' ? "\nPost text / caption:\n" . cap($caption, 2000) . "\n" : '')
        . ($speech !== '' ? "\nTranscript of the video (what is said in it):\n" . cap($speech, 4500) . "\n" : '')
        . ($extra !== '' ? "\n" . cap($extra, 1200) . "\n" : '')
        . cap($comments, 2200)
        . ($IMAGES || $VIDEO_TOKEN ? "\n[The pictures of this post/video are attached and described for you.]" : '');
    $res = ['ok' => true, 'kind' => $kind, 'title' => mb_substr(clean($title), 0, 200), 'text' => trim($text) . ($note ? "\n[Note: " . $note . ']' : ''),
        'images' => $IMAGES];
    cache_put($res);
    if ($VIDEO_TOKEN) $res['video'] = $VIDEO_TOKEN;
    out($res);
}

// Results are kept for 2 hours, so a video many visitors share is read (and paid for) only once.
function cache_file() { global $url; return az_private_dir('cache') . '/' . md5($url) . '.php'; }
function cache_get() {
    $f = cache_file();
    if (!is_file($f) || filemtime($f) < time() - 86400) return null;
    $raw = (string) file_get_contents($f);
    $j = json_decode(substr($raw, strlen(AZ_GUARD)), true);
    return is_array($j) ? $j : null;
}
function cache_put($res) {
    $dir = az_private_dir('cache');
    foreach (glob($dir . '/*.php') ?: [] as $old) if (filemtime($old) < time() - 86400) @unlink($old);
    @file_put_contents(cache_file(), AZ_GUARD . json_encode($res, JSON_UNESCAPED_UNICODE), LOCK_EX);
}

$social = null;
if (preg_match('#(^|\.)tiktok\.com$#', $host)) $social = 'tiktok';
elseif (preg_match('#(^|\.)instagram\.com$#', $host)) $social = 'instagram';
elseif (preg_match('#(^|\.)(facebook\.com|fb\.com|fb\.watch)$#', $host)) $social = 'facebook';
elseif (preg_match('#(^|\.)(twitter\.com|x\.com)$#', $host)) $social = 'x';

if ($social && $apifyToken !== '') {
    if ($c = cache_get()) out($c);
    // Cost protection: 15 social links per visitor per hour, and a daily total set in the administrator window.
    $isAdmin = false;
    if (isset($_COOKIE['__Host-azadm'])) { require_once __DIR__ . '/lib-admin.php'; $isAdmin = az_is_admin(); session_write_close(); }
    if (!$isAdmin) {
        $sl = sys_get_temp_dir() . '/andaluz_social_' . md5(az_client_ip_link());
        $sh = is_file($sl) ? array_filter(json_decode(@file_get_contents($sl), true) ?: [], fn($t) => $t > time() - 3600) : [];
        if (count($sh) >= 15) out(['error' => 'too_many', 'reason' => 'too many social media links in a short time - please wait a while']);
        $sh[] = time();
        @file_put_contents($sl, json_encode(array_values($sh)), LOCK_EX);
        $dayLimit = (int) az_setting('social_daily_limit', 150);
        $used = az_get('social-usage')[date('Ymd')] ?? 0;
        if ($used >= $dayLimit) out(['error' => 'limit', 'reason' => 'the daily limit for reading social media posts has been reached']);
    }
    az_update('social-usage', function ($u) { $d = date('Ymd'); $u[$d] = ($u[$d] ?? 0) + 1; return array_slice($u, -31, null, true); });
    @set_time_limit(200);

    // ---------------- TikTok ----------------
    if ($social === 'tiktok') {
        $isProfile = preg_match('#tiktok\.com/@([A-Za-z0-9._]+)/?(?:\?.*)?$#', $url, $pm);
        $input = $isProfile
            ? ['profiles' => [$pm[1]], 'resultsPerPage' => 3, 'excludePinnedPosts' => true]
            : ['postURLs' => [$url], 'resultsPerPage' => 1, 'commentsPerPost' => 25, 'shouldDownloadVideos' => true,
               'shouldDownloadSlideshowImages' => true, 'downloadSubtitlesOptions' => 'DOWNLOAD_SUBTITLES'];
        $r = apify_many($apifyToken, ['p' => ['clockworks~tiktok-scraper', $input]])['p'];
        if ($r && $isProfile) {
            $a = $r[0]['authorMeta'] ?? [];
            $info = line('Platform', 'TikTok profile') . line('Account', '@' . ($a['name'] ?? $pm[1]) . (!empty($a['nickName']) ? ' (' . $a['nickName'] . ')' : ''))
                . line('Bio', $a['signature'] ?? '') . line('Followers', num($a['fans'] ?? '')) . line('Total likes', num($a['heart'] ?? ''));
            $list = '';
            foreach ($r as $i => $v) {
                $list .= "\nVideo " . ($i + 1) . ' (' . substr((string) ($v['createTimeISO'] ?? ''), 0, 10) . ', ' . num($v['playCount'] ?? 0) . ' views): ' . cap($v['text'] ?? '', 500);
            }
            add_pictures(array_filter(array_map(fn($v) => sget($v, 'videoMeta.coverUrl'), $r)));
            social_finish('TikTok profile', '@' . ($a['name'] ?? $pm[1]), $info, '', '', 'Latest videos:' . $list, '');
        }
        if ($r) {
            $v = $r[0];
            $info = line('Platform', 'TikTok ' . (!empty($v['isSlideshow']) ? 'photo post' : 'video'))
                . line('Author', '@' . sget($v, 'authorMeta.name', '') . (sget($v, 'authorMeta.nickName') ? ' (' . sget($v, 'authorMeta.nickName') . ')' : ''))
                . line('Published', substr((string) ($v['createTimeISO'] ?? ''), 0, 10)) . line('Length', sget($v, 'videoMeta.duration') ? sget($v, 'videoMeta.duration') . ' s' : '')
                . line('Views', num($v['playCount'] ?? '')) . line('Likes', num($v['diggCount'] ?? '')) . line('Comments', num($v['commentCount'] ?? ''))
                . line('Shares', num($v['shareCount'] ?? '')) . line('Sound', trim(sget($v, 'musicMeta.musicName', '') . ' - ' . sget($v, 'musicMeta.musicAuthor', ''), ' -'));
            $speech = '';
            if (empty($v['isSlideshow'])) {
                $speech = read_video(sget($v, 'videoMeta.downloadAddr') ?: ($v['mediaUrls'][0] ?? ''));
                if ($speech === '') foreach ((array) sget($v, 'videoMeta.subtitleLinks', []) as $sub) {
                    $su = $sub['downloadLink'] ?? ($sub['tiktokLink'] ?? '');
                    if ($su && ([$s2, $vtt] = http_get($su, [], 800000)) && $s2 === 200) {
                        $speech = clean(preg_replace(['/^WEBVTT.*$/m', '/^\d\d:[\d:.]+ --> .*$/m', '/^\d+$/m'], '', $vtt));
                        if ($speech !== '') break;
                    }
                }
                add_pictures(array_filter([sget($v, 'videoMeta.coverUrl') ?: sget($v, 'videoMeta.originalCoverUrl')]));
            } else {
                $pics = find_keys($v['slideshowImageLinks'] ?? [], '/^(downloadLink|tiktokLink)$/');
                add_pictures(array_merge($pics, array_filter((array) ($v['mediaUrls'] ?? []), fn($u) => !preg_match('/\.mp4|video/i', $u))));
            }
            $comments = [];
            if (!empty($v['commentsDatasetUrl']) && preg_match('#^https://api\.apify\.com/#', $v['commentsDatasetUrl'])) {
                [$s3, $cb] = http_get($v['commentsDatasetUrl'] . (strpos($v['commentsDatasetUrl'], '?') !== false ? '&' : '?') . 'clean=true&limit=40', [], 1500000);
                foreach ((json_decode((string) $cb, true) ?: []) as $c) $comments[] = [$c['text'] ?? '', $c['uniqueId'] ?? '', $c['diggCount'] ?? 0];
            }
            social_finish('TikTok ' . (!empty($v['isSlideshow']) ? 'photo post' : 'video'), sget($v, 'authorMeta.name', 'TikTok'), $info,
                (string) ($v['text'] ?? ''), $speech, '', comments_block($comments),
                '');
        }
    }

    // ---------------- Instagram ----------------
    if ($social === 'instagram') {
        $isPost = preg_match('#instagram\.com/(?:[^/]+/)?(p|reel|reels|tv)/[A-Za-z0-9_-]+#', $url);
        $r = apify_many($apifyToken, ['p' => ['apify~instagram-scraper',
            ['directUrls' => [$url], 'resultsType' => 'posts', 'resultsLimit' => $isPost ? 1 : 3, 'addParentData' => false]]])['p'];
        if ($r && !$isPost) {
            $list = '';
            foreach ($r as $i => $v) $list .= "\nPost " . ($i + 1) . ' (' . substr((string) ($v['timestamp'] ?? ''), 0, 10) . ', ' . num($v['likesCount'] ?? 0) . ' likes): ' . cap($v['caption'] ?? '', 500);
            add_pictures(array_filter(array_map(fn($v) => $v['displayUrl'] ?? null, $r)));
            social_finish('Instagram profile', '@' . ($r[0]['ownerUsername'] ?? ''), line('Platform', 'Instagram profile') . line('Account', '@' . ($r[0]['ownerUsername'] ?? '') . (!empty($r[0]['ownerFullName']) ? ' (' . $r[0]['ownerFullName'] . ')' : '')),
                '', '', 'Latest posts:' . $list, '');
        }
        if ($r) {
            $v = $r[0];
            $type = $v['type'] ?? '';
            $info = line('Platform', 'Instagram ' . ($type === 'Video' ? 'reel / video' : ($type === 'Sidecar' ? 'carousel post' : 'photo post')))
                . line('Author', '@' . ($v['ownerUsername'] ?? '') . (!empty($v['ownerFullName']) ? ' (' . $v['ownerFullName'] . ')' : ''))
                . line('Published', substr((string) ($v['timestamp'] ?? ''), 0, 10)) . line('Likes', num($v['likesCount'] ?? '')) . line('Comments', num($v['commentsCount'] ?? ''))
                . line('Views', num($v['videoPlayCount'] ?? ($v['videoViewCount'] ?? ''))) . line('Location', $v['locationName'] ?? '');
            $speech = '';
            $videoUrl = $v['videoUrl'] ?? '';
            foreach ($v['childPosts'] ?? [] as $cp) if (!$videoUrl && !empty($cp['videoUrl'])) $videoUrl = $cp['videoUrl'];
            if ($videoUrl) $speech = read_video($videoUrl);
            $pics = array_merge([$v['displayUrl'] ?? ''], (array) ($v['images'] ?? []), array_map(fn($c) => $c['displayUrl'] ?? '', $v['childPosts'] ?? []));
            add_pictures(array_values(array_unique(array_filter($pics))));
            $alts = array_filter(array_merge([$v['alt'] ?? ''], array_map(fn($c) => $c['alt'] ?? '', $v['childPosts'] ?? [])));
            $comments = array_map(fn($c) => [$c['text'] ?? '', $c['ownerUsername'] ?? '', $c['likesCount'] ?? 0], $v['latestComments'] ?? []);
            social_finish('Instagram ' . ($type === 'Video' ? 'video' : 'post'), '@' . ($v['ownerUsername'] ?? 'instagram'), $info,
                (string) ($v['caption'] ?? ''), $speech, $alts ? 'Picture descriptions from Instagram: ' . implode(' | ', array_unique($alts)) : '', comments_block($comments),
                '');
        }
    }

    // ---------------- Facebook ----------------
    if ($social === 'facebook') {
        $isPost = preg_match('#/(posts|videos|reel|photo|photos|permalink|watch|story\.php|share/[prv])|fb\.watch|[?&](v|story_fbid|fbid)=#', $url);
        $jobs = ['p' => ['apify~facebook-posts-scraper', ['startUrls' => [['url' => $url]], 'resultsLimit' => $isPost ? 1 : 3, 'captionText' => true]]];
        if ($isPost) $jobs['c'] = ['apify~facebook-comments-scraper', ['startUrls' => [['url' => $url]], 'resultsLimit' => 25]];
        $res = apify_many($apifyToken, $jobs);
        $r = $res['p'];
        if ($r) {
            $v = $r[0];
            $who = $v['pageName'] ?? sget($v, 'user.name', '');
            $info = line('Platform', 'Facebook ' . ($isPost ? 'post' : 'page')) . line('Author', $who)
                . line('Published', substr((string) ($v['time'] ?? ''), 0, 10)) . line('Reactions', num($v['likes'] ?? '')) . line('Comments', num($v['comments'] ?? ''))
                . line('Shares', num($v['shares'] ?? '')) . line('Views', num($v['viewsCount'] ?? ''));
            $caption = (string) ($v['text'] ?? '');
            $extra = '';
            if (!$isPost && count($r) > 1) foreach (array_slice($r, 1) as $i => $o) $extra .= "\nEarlier post " . ($i + 2) . ': ' . cap($o['text'] ?? '', 400);
            $ocr = array_unique(find_keys($v['media'] ?? [], '/^ocrText$/'));
            if ($ocr) $extra = 'What the pictures show / text in them: ' . implode(' | ', $ocr) . "\n" . $extra;
            if (!empty($v['link'])) $extra .= "\nShared link: " . $v['link'];
            $speech = '';
            $vids = array_values(array_filter(find_keys($v, '/^(playable_url_quality_hd|browser_native_hd_url|playable_url|browser_native_sd_url|videoUrl|video_url)$/'), fn($u) => preg_match('#^https?://#', $u)));
            if ($vids) $speech = read_video($vids[0]);
            if ($speech === '') { $tr = find_keys($v, '/transcript|captionText/i'); if ($tr) $speech = clean(implode(' ', $tr)); }
            $pics = array_merge(find_keys($v['media'] ?? [], '/^uri$/'), find_keys($v['media'] ?? [], '/^thumbnail$/'));
            add_pictures(array_values(array_unique(array_filter($pics))));
            $comments = array_map(fn($c) => [$c['text'] ?? '', $c['profileName'] ?? '', $c['likesCount'] ?? 0], $res['c'] ?? []);
            if (!$comments) $comments = array_map(fn($c) => [$c['text'] ?? '', $c['profileName'] ?? '', $c['likesCount'] ?? 0], $v['topComments'] ?? []);
            social_finish('Facebook ' . ($vids ? 'video' : 'post'), $who ?: 'Facebook', $info, $caption, $speech, trim($extra), comments_block($comments));
        }
    }

    // ---------------- X (Twitter) ----------------
    if ($social === 'x') {
        $isPost = preg_match('#/status(?:es)?/(\d+)#', $url, $im);
        $handle = !$isPost && preg_match('#(?:x|twitter)\.com/([A-Za-z0-9_]{1,15})/?(?:\?.*)?$#', $url, $hm) ? $hm[1] : '';
        if ($isPost || $handle) {
            $jobs = $isPost
                ? ['p' => ['apidojo~tweet-scraper', ['startUrls' => [$url], 'maxItems' => 1]],
                   'c' => ['apidojo~tweet-scraper', ['conversationIds' => [$im[1]], 'maxItems' => 30, 'sort' => 'Top']]]
                : ['p' => ['apidojo~tweet-scraper', ['twitterHandles' => [$handle], 'maxItems' => 5, 'sort' => 'Latest']]];
            $res = apify_many($apifyToken, $jobs);
            $r = $res['p'];
            if ($isPost && !$r) foreach ($res['c'] ?? [] as $t) if (($t['id'] ?? '') === $im[1]) { $r = [$t]; break; }
            if ($r) {
                $v = $r[0];
                $info = line('Platform', $isPost ? 'X (Twitter) post' : 'X (Twitter) profile')
                    . line('Author', '@' . sget($v, 'author.userName', '') . (sget($v, 'author.name') ? ' (' . sget($v, 'author.name') . ')' : ''))
                    . line('Published', ($ts = strtotime((string) ($v['createdAt'] ?? ''))) ? date('Y-m-d', $ts) : '')
                    . line('Views', num($v['viewCount'] ?? '')) . line('Likes', num($v['likeCount'] ?? '')) . line('Replies', num($v['replyCount'] ?? ''))
                    . line('Reposts', num($v['retweetCount'] ?? ''));
                $extra = '';
                if (!$isPost) { foreach (array_slice($r, 1) as $i => $o) $extra .= "\nPost " . ($i + 2) . ': ' . cap($o['fullText'] ?? ($o['text'] ?? ''), 400); }
                if (!empty($v['quote']['fullText'])) $extra .= "\nQuoted post by @" . sget($v, 'quote.author.userName', '') . ': ' . cap($v['quote']['fullText'], 600);
                $alts = find_keys($v['extendedEntities'] ?? [], '/^ext_alt_text$/');
                if ($alts) $extra .= "\nPicture descriptions: " . implode(' | ', array_unique($alts));
                $speech = '';
                $best = null;
                foreach ((array) sget($v, 'extendedEntities.media', []) as $m) {
                    foreach ((array) sget($m, 'video_info.variants', []) as $var) {
                        if (($var['content_type'] ?? '') === 'video/mp4' && ($best === null || ($var['bitrate'] ?? 0) > ($best['bitrate'] ?? 0)) && ($var['bitrate'] ?? 0) <= 2200000) $best = $var;
                    }
                }
                if ($best) $speech = read_video($best['url']);
                $pics = array_merge((array) ($v['media'] ?? []), find_keys($v['extendedEntities'] ?? [], '/^media_url_https$/'));
                add_pictures(array_values(array_unique(array_filter($pics, 'is_string'))));
                $comments = [];
                if ($isPost) foreach ($res['c'] ?? [] as $t) {
                    if (($t['id'] ?? '') === $im[1]) continue;
                    $comments[] = [preg_replace('/^(@\w+\s+)+/', '', (string) ($t['fullText'] ?? ($t['text'] ?? ''))), '@' . sget($t, 'author.userName', ''), $t['likeCount'] ?? 0];
                }
                social_finish($isPost ? 'X post' : 'X profile', '@' . sget($v, 'author.userName', 'X'), $info, (string) ($v['fullText'] ?? ($v['text'] ?? '')),
                    $speech, trim($extra), comments_block($comments));
            }
        }
    }
    // The scraper found nothing (private, deleted or login-only post): fall through to the basic readers below.
}
function az_client_ip_link() {
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'x';
    if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) && ($b = @inet_pton($ip)) !== false) return bin2hex(substr($b, 0, 8)) . '::/64';
    return $ip;
}

// YouTube comments (YouTube Data API key) and pictures from the video (thumbnail + storyboard frames).
function yt_comments($key, $id) {
    if ($key === '') return '';
    $j = jget('https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&maxResults=30&order=relevance&textFormat=plainText&videoId=' . $id . '&key=' . rawurlencode($key));
    $list = [];
    foreach ($j['items'] ?? [] as $it) {
        $s = $it['snippet']['topLevelComment']['snippet'] ?? [];
        $list[] = [$s['textDisplay'] ?? '', $s['authorDisplayName'] ?? '', $s['likeCount'] ?? 0];
    }
    return comments_block($list);
}
function yt_pictures($id, $html) {
    // Without a storyboard: YouTube's three automatic stills, taken at the start, middle and end of the video.
    $urls = [];
    $spec = '';
    if (preg_match('#"playerStoryboardSpecRenderer":\{"spec":"((?:[^"\\\\]|\\\\.)*)"#', $html, $sm)) $spec = (string) json_decode('"' . $sm[1] . '"');
    if ($spec === '') {   // the web page did not include it: ask YouTube's app interface (as for the captions)
        if (!isset($GLOBALS['YT_PLAYER'])) yt_captions_app($id, $html);
        $spec = (string) ($GLOBALS['YT_PLAYER']['storyboards']['playerStoryboardSpecRenderer']['spec'] ?? '');
    }
    if ($spec !== '') {
        $parts = explode('|', $spec);
        $base = array_shift($parts);
        $L = count($parts) - 1;
        if ($L >= 0) {
            $f = explode('#', $parts[$L]);   // width#height#count#cols#rows#interval#name#sigh
            if (count($f) >= 8) {
                $per = max(1, (int) $f[3] * (int) $f[4]);
                $sheets = max(1, (int) ceil((int) $f[2] / $per));
                foreach (array_unique([0, intdiv($sheets, 2)]) as $n) {
                    $name = str_replace('$M', (string) $n, $f[6]);
                    $urls[] = str_replace(['$L', '$N'], [(string) $L, $name], $base) . '&sigh=' . $f[7];
                }
            }
        }
    }
    if ($urls) array_unshift($urls, 'https://i.ytimg.com/vi/' . $id . '/hqdefault.jpg');
    else $urls = ['https://i.ytimg.com/vi/' . $id . '/hq1.jpg', 'https://i.ytimg.com/vi/' . $id . '/hq2.jpg',
                  'https://i.ytimg.com/vi/' . $id . '/hq3.jpg', 'https://i.ytimg.com/vi/' . $id . '/hqdefault.jpg'];
    add_pictures($urls);
}

// ---- YouTube: title, channel, description and the captions (transcript) when the video has them ----
if (preg_match('#(?:youtube\.com/(?:watch\?(?:[^\s]*&)?v=|shorts/|live/|embed/)|youtu\.be/)([A-Za-z0-9_-]{11})#', $url, $m)) {
    $id = $m[1];
    $o = jget('https://www.youtube.com/oembed?format=json&url=' . rawurlencode('https://www.youtube.com/watch?v=' . $id)) ?: [];
    [$st, $html] = http_get('https://www.youtube.com/watch?v=' . $id . '&hl=en', ['Cookie: CONSENT=YES+cb; SOCS=CAI']);
    $desc = '';
    if (preg_match('#"shortDescription":"((?:[^"\\\\]|\\\\.)*)"#', $html, $d)) $desc = (string) json_decode('"' . $d[1] . '"');
    $len = preg_match('#"lengthSeconds":"(\d+)"#', $html, $l) ? (int) $l[1] : 0;
    $views = preg_match('#"viewCount":"(\d+)"#', $html, $v) ? number_format((int) $v[1]) : '';
    $date = preg_match('#"publishDate":"([^"]+)"#', $html, $pd) ? substr($pd[1], 0, 10) : '';
    $transcript = '';
    $pos = strpos($html, '"captionTracks":');
    if ($pos !== false) {
        $start = strpos($html, '[', $pos); $depth = 0; $end = $start;
        for ($i = $start, $n = min(strlen($html), $start + 20000); $i < $n; $i++) {
            if ($html[$i] === '[') $depth++;
            elseif ($html[$i] === ']') { $depth--; if ($depth === 0) { $end = $i; break; } }
        }
        $tracks = json_decode(substr($html, $start, $end - $start + 1), true) ?: [];
        if ($tracks && !empty($tracks[0]['baseUrl'])) {
            [$s2, $xml] = http_get($tracks[0]['baseUrl'], [], 1500000);
            if ($s2 === 200) $transcript = yt_caption_text($xml);
        }
    }
    if ($transcript === '') $transcript = yt_captions_app($id, $html);
    // The hosting server is often refused by YouTube's own pages (mobile links included). Then the YouTube Data API key gives the
    // title, channel, description, views and length, and the Apify YouTube scraper gives the subtitles (what is said in the video).
    $ytApi = [];
    if ($ytKey !== '') {
        $ytJ = jget('https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=' . $id . '&key=' . rawurlencode($ytKey));
        $ytApi = is_array($ytJ) ? ($ytJ['items'][0] ?? []) : [];
    }
    if ($ytApi) {
        if ($desc === '') $desc = (string) ($ytApi['snippet']['description'] ?? '');
        if ($views === '' && isset($ytApi['statistics']['viewCount'])) $views = number_format((int) $ytApi['statistics']['viewCount']);
        if ($date === '' && !empty($ytApi['snippet']['publishedAt'])) $date = substr((string) $ytApi['snippet']['publishedAt'], 0, 10);
        if (!$len && preg_match('/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/', (string) ($ytApi['contentDetails']['duration'] ?? ''), $ytD))
            $len = (int) ($ytD[1] ?? 0) * 3600 + (int) ($ytD[2] ?? 0) * 60 + (int) ($ytD[3] ?? 0);
        if (empty($o['title'])) $o['title'] = (string) ($ytApi['snippet']['title'] ?? '');
        if (empty($o['author_name'])) $o['author_name'] = (string) ($ytApi['snippet']['channelTitle'] ?? '');
    }
    if ($transcript === '' && $apifyToken !== '' && (az_get('social-usage')[date('Ymd')] ?? 0) < (int) az_setting('social_daily_limit', 150)) {
        az_update('social-usage', function ($u) { $d = date('Ymd'); $u[$d] = ($u[$d] ?? 0) + 1; return array_slice($u, -31, null, true); });
        $ytR = apify_many($apifyToken, ['y' => ['streamers~youtube-scraper', ['startUrls' => [['url' => 'https://www.youtube.com/watch?v=' . $id]],
            'maxResults' => 1, 'maxResultsShorts' => 1, 'maxResultStreams' => 1, 'transcriptionAndSubtitle' => 'ALWAYS_SUBTITLES',
            'subtitlesLanguage' => 'any', 'subtitlesFormat' => 'plaintext']]], 100)['y'] ?? [];
        $ytIt = $ytR[0] ?? [];
        $ytSubs = $ytIt['subtitles'] ?? [];
        if (is_string($ytSubs)) $ytSubs = [['plaintext' => $ytSubs]];
        foreach ((array) $ytSubs as $ytS) {
            $ytT = is_array($ytS) ? (string) ($ytS['plaintext'] ?? $ytS['srt'] ?? $ytS['vtt'] ?? $ytS['text'] ?? '') : (string) $ytS;
            $ytT = preg_replace(['/^\d+\s*$/m', '/^[\d:.,]+\s*-->\s*[\d:.,]+.*$/m', '/<[^>]+>/'], ' ', $ytT);
            if (mb_strlen(trim($ytT)) > 40) { $transcript = clean($ytT); break; }
        }
        if ($desc === '' && !empty($ytIt['text'])) $desc = (string) $ytIt['text'];
        if (empty($o['title']) && !empty($ytIt['title'])) $o['title'] = (string) $ytIt['title'];
        if (empty($o['author_name']) && !empty($ytIt['channelName'])) $o['author_name'] = (string) $ytIt['channelName'];
        if ($views === '' && isset($ytIt['viewCount'])) $views = number_format((int) $ytIt['viewCount']);
        if ($date === '' && !empty($ytIt['date'])) $date = substr((string) $ytIt['date'], 0, 10);
    }
    $extra = '';
    if ($transcript === '') {   // no captions: the reading service often has the video's spoken text
        $tv = tavily_extract($tavilyKey, 'https://www.youtube.com/watch?v=' . $id);
        if (mb_strlen($tv) > mb_strlen($desc) + 300) $extra = $tv;
    }
    $ytComments = yt_comments($ytKey, $id);
    yt_pictures($id, $html);
    $hasSpeech = $transcript !== '' || preg_match('#\[\d{1,2}:\d{2}\]#', $extra) || mb_strlen($extra) > 800;   // the reading service returns the spoken text
    $title = $o['title'] ?? (preg_match('#<title>(.*?)</title>#s', $html, $t) ? str_replace(' - YouTube', '', $t[1]) : '');
    $text = 'Title: ' . clean($title) . "\nChannel: " . clean($o['author_name'] ?? '')
        . ($date ? "\nPublished: " . $date : '') . ($views ? "\nViews: " . $views : '') . ($len ? "\nLength: " . gmdate($len >= 3600 ? 'H:i:s' : 'i:s', $len) : '')
        . ($desc !== '' ? "\nDescription:\n" . cap(clean($desc), 1500) : '')
        . ($transcript !== '' ? "\nTranscript (what is said in the video):\n" . cap($transcript, 4500) : '')
        . ($extra !== '' ? ($hasSpeech ? "\nTranscript and content of the video (what is said in it):\n" : "\nMore from the video page:\n") . cap($extra, 4500) : '')
        . ($ytComments !== '' ? "\n" . cap($ytComments, 2200) : '')
        . ($IMAGES ? "\n[Pictures taken from the beginning, middle and end of the video are attached and described for you.]" : '');
    finish('YouTube video', $title, $title !== '' ? $text : '',
        $hasSpeech ? '' : 'the spoken words of this video were not available, only its title, channel and description - summarise those');
}

// ---- TikTok: the caption and the author ----
if (preg_match('#(^|\.)tiktok\.com$#', $host)) {
    $o = jget('https://www.tiktok.com/oembed?url=' . rawurlencode($url));
    if ($o && !empty($o['title'] . ($o['author_name'] ?? ''))) {
        finish('TikTok video', $o['author_name'] ?? 'TikTok', 'Author: ' . clean($o['author_name'] ?? '') . "\nCaption: " . clean($o['title'] ?? ''),
            'only the caption was available for this video (the social media reader is not switched on); summarise the caption');
    }
}

// ---- X / Twitter: the text of the post ----
if (preg_match('#(^|\.)(twitter|x)\.com$#', $host) && preg_match('#/status/\d+#', $url)) {
    $o = jget('https://publish.twitter.com/oembed?omit_script=1&dnt=true&url=' . rawurlencode(str_replace('://x.com', '://twitter.com', $url)));
    if ($o && !empty($o['html'])) {
        finish('X (Twitter) post', $o['author_name'] ?? 'X post', 'Author: ' . clean($o['author_name'] ?? '') . "\nPost:\n" . clean(strip_tags(str_replace(['<br>', '<br/>', '</p>'], "\n", $o['html']))),
            'replies are not included');
    }
}

// ---- Reddit: the post and its top comments ----
if (preg_match('#(^|\.)reddit\.com$#', $host) && preg_match('#/comments/#', $url)) {
    $j = jget('https://www.reddit.com' . rtrim($parts['path'], '/') . '.json?limit=40&raw_json=1&sort=top');
    if (is_array($j) && !empty($j[0]['data']['children'][0]['data'])) {
        $post = $j[0]['data']['children'][0]['data'];
        $text = 'Subreddit: r/' . ($post['subreddit'] ?? '') . "\nTitle: " . clean($post['title'] ?? '') . "\nScore: " . ($post['score'] ?? 0)
            . "\nPost:\n" . clean($post['selftext'] ?? '') . "\n\nTop comments:";
        foreach (array_slice($j[1]['data']['children'] ?? [], 0, 25) as $c) {
            if (($c['kind'] ?? '') !== 't1') continue;
            $text .= "\n- (" . ($c['data']['score'] ?? 0) . ' points) ' . clean(mb_substr($c['data']['body'] ?? '', 0, 500));
        }
        finish('Reddit thread', $post['title'] ?? 'Reddit', $text);
    }
}

// ---- Any other page (articles, blogs, Instagram / Facebook / LinkedIn public posts, PDFs) ----
[$st, $html, $type] = http_get($url);
$kind = preg_match('#(^|\.)(instagram|facebook|fb|threads|linkedin)\.(com|net)$#', $host) ? 'social media post' : 'web page';
if ($st === 200 && stripos($type, 'html') !== false) {
    [$title, $desc, $text] = html_page($html);
    if (mb_strlen($text) >= 300) finish($kind, $title, ($desc !== '' ? $desc . "\n\n" : '') . $text);
    $tv = tavily_extract($tavilyKey, $url);
    if (mb_strlen($tv) > mb_strlen($text)) finish($kind, $title, ($desc !== '' ? $desc . "\n\n" : '') . $tv);
    if (mb_strlen(trim($desc . "\n" . $text)) < 80) out(['error' => 'login', 'reason' => 'this page shows no public text to visitors who are not logged in']);
    finish($kind, $title, trim($desc . "\n" . $text), $kind === 'social media post'
        ? 'this platform shows only a short preview to visitors who are not logged in; comments are not included' : '');
}
if ($st === 200 && preg_match('#^(text/plain|application/json)#i', $type)) finish('text file', basename($parts['path'] ?? ''), clean($html));
// PDFs and pages that block direct reading: try the reading service.
$tv = tavily_extract($tavilyKey, $url);
if ($tv !== '') finish(stripos($type, 'pdf') !== false ? 'PDF document' : $kind, $host, $tv);
out(['error' => 'unreadable', 'reason' => $st ? 'the site answered with status ' . $st : 'the site could not be reached']);
