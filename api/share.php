<?php
/**
 * Andaluz AI – shared chat links.
 * POST: saves a conversation (text only, no attachments) and returns a random id.
 * GET ?id=…: returns that conversation, read-only.
 * Files live in api/shares/, which the web server never serves directly.
 */

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

function out($code, $data) {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

$dir = __DIR__ . '/shares';
if (!is_dir($dir)) @mkdir($dir, 0755, true);
if (!is_file($dir . '/.htaccess')) @file_put_contents($dir . '/.htaccess', "Require all denied\n");
if (!is_file($dir . '/index.html')) @file_put_contents($dir . '/index.html', '');

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $id = $_GET['id'] ?? '';
    if (!preg_match('/^[a-f0-9]{20}$/', $id) || !is_file("$dir/$id.json")) out(404, ['error' => 'not_found']);
    header('Cache-Control: private, max-age=300');
    header('X-Robots-Tag: noindex');
    echo file_get_contents("$dir/$id.json");
    exit;
}

header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(405, ['error' => 'method']);

// Only from our own site.
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && !preg_match('#^https?://(www\.)?andaluzai\.com$#i', $origin)
    && !preg_match('#^http://(localhost|127\.0\.0\.1)(:\d+)?$#', $origin)) {
    out(403, ['error' => 'forbidden']);
}

// At most 30 shared links per hour per visitor.
$ip = $_SERVER['REMOTE_ADDR'] ?? 'x';
if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) && ($b6 = @inet_pton($ip)) !== false) $ip = bin2hex(substr($b6, 0, 8)) . '::/64';
$rl = sys_get_temp_dir() . '/andaluz_share_' . md5($ip);
$now = time();
$hits = is_file($rl) ? array_filter(json_decode(@file_get_contents($rl), true) ?: [], fn($t) => $t > $now - 3600) : [];
if (count($hits) >= 30) out(429, ['error' => 'too_many']);
$hits[] = $now;
@file_put_contents($rl, json_encode(array_values($hits)), LOCK_EX);

$raw = file_get_contents('php://input');
if (strlen($raw) > 600000) out(413, ['error' => 'too_large']);
$in = json_decode($raw, true);
if (!is_array($in) || !is_array($in['items'] ?? null)) out(400, ['error' => 'bad_request']);

$items = [];
foreach (array_slice($in['items'], 0, 300) as $it) {
    if (!is_array($it)) continue;
    $x = ['r' => ($it['r'] ?? '') === 'a' ? 'a' : 'u', 't' => mb_substr((string) ($it['t'] ?? ''), 0, 30000)];
    if (!empty($it['f']) && is_array($it['f'])) {
        $x['f'] = array_values(array_slice(array_map(fn($n) => mb_substr((string) $n, 0, 150), $it['f']), 0, 10));
    }
    if (!empty($it['s']) && is_array($it['s'])) {
        $x['s'] = [];
        foreach (array_slice($it['s'], 0, 8) as $s) {
            $u = (string) ($s['url'] ?? '');
            if (preg_match('#^https?://#i', $u)) $x['s'][] = ['title' => mb_substr((string) ($s['title'] ?? ''), 0, 200), 'url' => mb_substr($u, 0, 1000)];
        }
        if (!$x['s']) unset($x['s']);
    }
    if (!empty($it['th']) && preg_match('/^[a-z]{1,12}(:[0-9]{1,2})?$/', (string) $it['th'])) $x['th'] = $it['th'];
    if ($x['t'] === '' && empty($x['f']) && empty($x['th'])) continue;
    $items[] = $x;
}
if (!$items) out(400, ['error' => 'empty']);

$agent = trim(preg_replace('/[^A-Za-z ]/', '', (string) ($in['agent'] ?? ''))) ?: 'Naturopath';
$lang = preg_match('/^[a-z]{2}$/', (string) ($in['lang'] ?? '')) ? $in['lang'] : 'en';
$id = bin2hex(random_bytes(10));
$doc = ['v' => 1, 'agent' => mb_substr($agent, 0, 40), 'lang' => $lang, 'created' => gmdate('c'), 'items' => $items];
if (@file_put_contents("$dir/$id.json", json_encode($doc, JSON_UNESCAPED_UNICODE), LOCK_EX) === false) out(500, ['error' => 'save_failed']);
out(200, ['id' => $id]);
