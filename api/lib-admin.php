<?php
/**
 * Andaluz AI – administrator security: sign-in with a password + an authenticator-app code (TOTP),
 * a secure session cookie, protection against cross-site requests, and lock-out after failed attempts.
 * The password is stored only as a one-way hash; nobody (not even the developer) can read it.
 */
require_once __DIR__ . '/lib-store.php';

const AZ_IDLE   = 1800;      // signed out after 30 minutes without activity
const AZ_MAXAGE = 43200;     // and always after 12 hours

function az_json($a, $code = 200) {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($a, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function az_client_ip() {
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'x';
    if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) && ($b = @inet_pton($ip)) !== false) return bin2hex(substr($b, 0, 8)) . '::/64';
    return $ip;
}

// Requests must come from this site's own pages (blocks other sites from using a signed-in browser).
function az_same_origin() {
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $host = strtolower($_SERVER['HTTP_HOST'] ?? '');
    if ($origin === '') {
        $ref = $_SERVER['HTTP_REFERER'] ?? '';
        if ($ref === '') return false;
        $origin = preg_replace('#^(https?://[^/]+).*$#i', '$1', $ref);
    }
    return in_array(strtolower($origin), ['https://' . $host, 'https://andaluzai.com', 'https://www.andaluzai.com'], true);
}

function az_session_start() {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $dir = az_private_dir('sessions');
    if (is_dir($dir) && is_writable($dir)) session_save_path($dir);
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.gc_maxlifetime', (string) AZ_MAXAGE);
    ini_set('session.gc_probability', '1');
    ini_set('session.gc_divisor', '50');
    session_name('__Host-azadm');
    session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
    session_start();
}

function az_fingerprint() {
    return hash('sha256', ($_SERVER['HTTP_USER_AGENT'] ?? '') . '|azadm');
}

// Is the administrator signed in on this request? (Refreshes the idle timer.)
function az_is_admin() {
    az_session_start();
    $s = $_SESSION;
    $now = time();
    if (empty($s['admin']) || ($s['fp'] ?? '') !== az_fingerprint()
        || $now - ($s['last'] ?? 0) > AZ_IDLE || $now - ($s['since'] ?? 0) > AZ_MAXAGE
        || ($s['gen'] ?? -1) !== az_session_gen($s['who'] ?? '')) {
        if (!empty($s['admin'])) { $_SESSION = []; session_regenerate_id(true); }
        return false;
    }
    $_SESSION['last'] = $now;
    return true;
}

function az_csrf() {
    az_session_start();
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf'];
}
function az_check_csrf() {
    $t = $_SERVER['HTTP_X_AZ_CSRF'] ?? '';
    return is_string($t) && !empty($_SESSION['csrf']) && hash_equals($_SESSION['csrf'], $t);
}

// Signed-in administrator + same-site request + anti-forgery token, or the request is refused.
function az_require_admin() {
    if (!az_same_origin()) az_json(['error' => 'Forbidden', 'code' => 'auth'], 403);
    if (!az_is_admin()) az_json(['error' => 'Your administrator session has ended. Please sign in again.', 'code' => 'auth'], 401);
    if (!az_check_csrf()) az_json(['error' => 'Security check failed. Please reload the page.', 'code' => 'auth'], 403);
}

function az_sign_in($who = '') {
    session_regenerate_id(true);
    $_SESSION = [
        'admin' => 1, 'since' => time(), 'last' => time(), 'fp' => az_fingerprint(),
        'csrf' => bin2hex(random_bytes(32)), 'gen' => az_session_gen($who), 'who' => (string) $who,
    ];
}

// ---- Lock-out: 5 failed attempts from one address → 15 minutes; 30 failures overall in an hour → 1 hour ----
function az_locked() {
    $l = az_get('lockout');
    $now = time();
    $ip = az_client_ip();
    $mine = array_filter($l['ip'][$ip] ?? [], fn($t) => $t > $now - 900);
    $all = array_filter($l['all'] ?? [], fn($t) => $t > $now - 3600);
    if (count($mine) >= 5) return 900 - ($now - min($mine));
    if (count($all) >= 30) return 3600 - ($now - min($all));
    return 0;
}
function az_fail_attempt() {
    $ip = az_client_ip();
    $now = time();
    az_update('lockout', function ($l) use ($ip, $now) {
        $l['ip'][$ip][] = $now;
        $l['all'][] = $now;
        foreach ($l['ip'] as $k => $v) {
            $v = array_values(array_filter($v, fn($t) => $t > $now - 900));
            if ($v) $l['ip'][$k] = $v; else unset($l['ip'][$k]);
        }
        $l['all'] = array_values(array_filter($l['all'], fn($t) => $t > $now - 3600));
        return $l;
    });
    az_log('failed sign-in attempt');
    usleep(random_int(400000, 900000));   // slows down guessing
}
function az_clear_attempts() {
    $ip = az_client_ip();
    az_update('lockout', function ($l) use ($ip) { unset($l['ip'][$ip]); return $l; });
}

// Security log (shown in the administrator window).
function az_log($event) {
    $line = ['t' => time(), 'ip' => az_client_ip(), 'e' => mb_substr($event, 0, 200)];
    az_update('security-log', function ($log) use ($line) {
        $log[] = $line;
        return array_slice($log, -200);
    });
}

// ---- Authenticator app codes (TOTP, RFC 6238: 6 digits, 30 seconds, SHA-1) ----
function az_b32_encode($bin) {
    $alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $bits = '';
    foreach (str_split($bin) as $c) $bits .= str_pad(decbin(ord($c)), 8, '0', STR_PAD_LEFT);
    $out = '';
    foreach (str_split($bits, 5) as $chunk) $out .= $alpha[bindec(str_pad($chunk, 5, '0'))];
    return $out;
}
function az_b32_decode($s) {
    $alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $s = strtoupper(preg_replace('/[^A-Za-z2-7]/', '', $s));
    $bits = '';
    foreach (str_split($s) as $c) $bits .= str_pad(decbin(strpos($alpha, $c)), 5, '0', STR_PAD_LEFT);
    $out = '';
    foreach (str_split($bits, 8) as $byte) if (strlen($byte) === 8) $out .= chr(bindec($byte));
    return $out;
}
function az_totp_at($secret, $step) {
    $h = hash_hmac('sha1', pack('J', $step), az_b32_decode($secret), true);
    $o = ord($h[19]) & 0xF;
    $n = ((ord($h[$o]) & 0x7F) << 24) | (ord($h[$o + 1]) << 16) | (ord($h[$o + 2]) << 8) | ord($h[$o + 3]);
    return str_pad((string) ($n % 1000000), 6, '0', STR_PAD_LEFT);
}
// Accepts the current code or the one just before/after (clock drift). Returns the step used, or false.
function az_totp_check($secret, $code, $lastStep = 0) {
    $code = preg_replace('/\D/', '', (string) $code);
    if (strlen($code) !== 6 || $secret === '') return false;
    $now = intdiv(time(), 30);
    for ($d = -1; $d <= 1; $d++) {
        $step = $now + $d;
        if ($step <= $lastStep) continue;          // a code can be used only once
        if (hash_equals(az_totp_at($secret, $step), $code)) return $step;
    }
    return false;
}

function az_password_ok($p) {
    return is_string($p) && mb_strlen($p) >= 12 && mb_strlen($p) <= 200;
}

// Session generation of the signed-in account: the main administrator, or an invited administrator that still exists.
// Removing an invited administrator (or changing the main password) signs that account out everywhere.
function az_session_gen($who) {
    if ((string) $who === '') return (int) (az_get('admin')['session_gen'] ?? 0);
    $x = az_get('admins')[$who] ?? null;
    return ($x && !empty($x['pass_hash'])) ? (int) ($x['session_gen'] ?? 0) : -2;
}
