<?php
/**
 * Andaluz AI – the visitor's country, used only to show the homepage in the visitor's language.
 * The answer is cached on the server per address for 30 days, so each visitor is looked up at most once a month.
 */
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

$ip = $_SERVER['REMOTE_ADDR'] ?? '';
if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
    echo json_encode(['country' => '']);
    exit;
}

$dir = sys_get_temp_dir() . '/andaluz_geo';
if (!is_dir($dir)) @mkdir($dir, 0700, true);
$file = $dir . '/' . hash('sha256', 'andaluz-geo|' . $ip);
if (is_file($file) && filemtime($file) > time() - 30 * 86400) {
    echo json_encode(['country' => trim((string) @file_get_contents($file))]);
    exit;
}

function geo_get($url) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 3, CURLOPT_CONNECTTIMEOUT => 2,
        CURLOPT_USERAGENT => 'andaluzai.com language detection', CURLOPT_FOLLOWLOCATION => false,
    ]);
    $body = curl_exec($ch);
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return $status === 200 ? json_decode((string) $body, true) : null;
}

$cc = '';
$j = geo_get('https://api.country.is/' . rawurlencode($ip));
if (!empty($j['country'])) $cc = $j['country'];
if ($cc === '') {
    $j = geo_get('https://ipwho.is/' . rawurlencode($ip) . '?fields=success,country_code');
    if (!empty($j['success']) && !empty($j['country_code'])) $cc = $j['country_code'];
}
if ($cc === '') {
    $j = geo_get('https://ipapi.co/' . rawurlencode($ip) . '/json/');
    if (!empty($j['country_code'])) $cc = $j['country_code'];
}
$cc = strtoupper((string) $cc);
if (!preg_match('/^[A-Z]{2}$/', $cc)) $cc = '';
if ($cc !== '') @file_put_contents($file, $cc, LOCK_EX);
echo json_encode(['country' => $cc]);
