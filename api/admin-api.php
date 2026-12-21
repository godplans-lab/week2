<?php
/**
 * Andaluz AI – administrator window back end (used only by admin.html).
 * First-time setup (one-time setup code → own password → authenticator app), sign-in, and the controls:
 * agents on/off, agent instructions (with automatic backups), administrator rules for all agents,
 * API keys for the social-media reader, usage, errors and the security log.
 */
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
require __DIR__ . '/lib-admin.php';
require_once __DIR__ . '/lib-agents.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') az_json(['error' => 'Method not allowed'], 405);
if (!az_same_origin()) az_json(['error' => 'Forbidden'], 403);
$in = json_decode((string) file_get_contents('php://input'), true) ?: [];
$action = (string) ($in['action'] ?? '');
az_session_start();
$admin = az_get('admin');
$configured = !empty($admin['pass_hash']) && !empty($admin['totp_secret']);

// ------------------------------------------------------------------ public actions (not signed in)
if ($action === 'status') {
    $signed = az_is_admin();
    az_json(['configured' => $configured, 'setup_open' => !$configured && !empty($admin['setup_hash']) && ($admin['setup_expires'] ?? 0) > time(),
        'signed_in' => $signed, 'csrf' => az_csrf(), 'agents' => $signed ? array_values(az_agents()) : []]);
}

// ---- Invited administrators (the main administrator creates them in Settings → Administrators) ----
// They set up their own password and authenticator app with a one-time invitation code (same screens as the first setup).
if ($configured && $action === 'setup_start') {
    if ($w = az_locked()) az_json(['error' => 'Too many attempts. Try again in ' . ceil($w / 60) . ' minutes.'], 429);
    $code = strtoupper(trim((string) ($in['code'] ?? '')));
    $found = null;
    foreach (az_get('admins') as $xid => $x) {
        if (empty($x['pass_hash']) && !empty($x['setup_hash']) && ($x['setup_expires'] ?? 0) > time() && password_verify($code, $x['setup_hash'])) { $found = (string) $xid; break; }
    }
    if ($found === null) { az_fail_attempt(); az_json(['error' => 'This invitation code is not valid or has expired.'], 403); }
    session_regenerate_id(true);
    $_SESSION['join_id'] = $found;
    $_SESSION['setup_ok'] = time();
    $_SESSION['setup_secret'] = az_b32_encode(random_bytes(20));
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    $label = rawurlencode('Andaluz AI:' . (az_get('admins')[$found]['name'] ?? 'admin'));
    az_json(['ok' => true, 'csrf' => $_SESSION['csrf'], 'secret' => $_SESSION['setup_secret'],
        'otpauth' => '[authenticator set-up redacted]' . $label . '?secret=' . $_SESSION['setup_secret'] . '&issuer=' . rawurlencode('Andaluz AI') . '&algorithm=SHA1&digits=6&period=30']);
}
if ($configured && $action === 'setup_finish') {
    $jid = (string) ($_SESSION['join_id'] ?? '');
    if ($jid === '' || empty($_SESSION['setup_ok']) || time() - $_SESSION['setup_ok'] > 1800 || !az_check_csrf()) az_json(['error' => 'Please start again with the invitation code.'], 403);
    $x = az_get('admins')[$jid] ?? null;
    if (!$x || !empty($x['pass_hash']) || ($x['setup_expires'] ?? 0) < time()) az_json(['error' => 'This invitation has expired. Ask the main administrator for a new one.'], 403);
    $p = (string) ($in['password'] ?? '');
    if (!az_password_ok($p)) az_json(['error' => 'The password must have at least 12 characters.'], 400);
    if ($p !== (string) ($in['password2'] ?? '')) az_json(['error' => 'The two passwords are not the same.'], 400);
    $step = az_totp_check($_SESSION['setup_secret'], $in['totp'] ?? '');
    if ($step === false) az_json(['error' => 'The authenticator code is not correct. Check that the phone time is automatic and try the new code.'], 400);
    $recovery = [];
    $hashes = [];
    for ($i = 0; $i < 8; $i++) {
        $c = strtoupper(bin2hex(random_bytes(5)));
        $c = substr($c, 0, 5) . '-' . substr($c, 5);
        $recovery[] = $c;
        $hashes[] = password_hash($c, PASSWORD_DEFAULT);
    }
    $secret = $_SESSION['setup_secret'];
    az_update('admins', function ($all) use ($jid, $p, $secret, $step, $hashes) {
        if (!isset($all[$jid])) return $all;
        $all[$jid]['pass_hash'] = password_hash($p, PASSWORD_DEFAULT);
        $all[$jid]['totp_secret'] = $secret;
        $all[$jid]['totp_last'] = $step;
        $all[$jid]['recovery'] = $hashes;
        $all[$jid]['session_gen'] = (int) ($all[$jid]['session_gen'] ?? 0) + 1;
        $all[$jid]['activated'] = time();
        unset($all[$jid]['setup_hash'], $all[$jid]['setup_expires']);
        return $all;
    });
    unset($_SESSION['setup_ok'], $_SESSION['setup_secret'], $_SESSION['join_id']);
    az_sign_in($jid);
    az_log('administrator ' . ($x['name'] ?? $jid) . ' set up their sign-in');
    az_json(['ok' => true, 'csrf' => $_SESSION['csrf'], 'recovery' => $recovery, 'agents' => array_values(az_agents())]);
}

if ($action === 'setup_start') {
    if ($configured) az_json(['error' => 'The administrator account is already set up.'], 409);
    if ($w = az_locked()) az_json(['error' => 'Too many attempts. Try again in ' . ceil($w / 60) . ' minutes.'], 429);
    $code = trim((string) ($in['code'] ?? ''));
    if (empty($admin['setup_hash']) || ($admin['setup_expires'] ?? 0) < time() || !password_verify($code, $admin['setup_hash'])) {
        az_fail_attempt();
        az_json(['error' => 'This setup code is not valid or has expired.'], 403);
    }
    session_regenerate_id(true);
    $_SESSION['setup_ok'] = time();
    $_SESSION['setup_secret'] = az_b32_encode(random_bytes(20));
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    $label = rawurlencode('Andaluz AI:admin');
    az_json(['ok' => true, 'csrf' => $_SESSION['csrf'], 'secret' => $_SESSION['setup_secret'],
        'otpauth' => '[authenticator set-up redacted]' . $label . '?secret=' . $_SESSION['setup_secret'] . '&issuer=' . rawurlencode('Andaluz AI') . '&algorithm=SHA1&digits=6&period=30']);
}

if ($action === 'setup_finish') {
    if ($configured) az_json(['error' => 'The administrator account is already set up.'], 409);
    if (empty($_SESSION['setup_ok']) || time() - $_SESSION['setup_ok'] > 1800 || !az_check_csrf()) az_json(['error' => 'Please start again with the setup code.'], 403);
    $admin = az_get('admin');   // fresh copy (the code may have been used in another window)
    if (empty($admin['setup_hash']) || ($admin['setup_expires'] ?? 0) < time()) az_json(['error' => 'The setup code has expired.'], 403);
    $p = (string) ($in['password'] ?? '');
    if (!az_password_ok($p)) az_json(['error' => 'The password must have at least 12 characters.'], 400);
    if ($p !== (string) ($in['password2'] ?? '')) az_json(['error' => 'The two passwords are not the same.'], 400);
    $step = az_totp_check($_SESSION['setup_secret'], $in['totp'] ?? '');
    if ($step === false) az_json(['error' => 'The authenticator code is not correct. Check that the phone time is automatic and try the new code.'], 400);
    $recovery = [];
    $recoveryHashes = [];
    for ($i = 0; $i < 8; $i++) {
        $c = strtoupper(bin2hex(random_bytes(5)));
        $c = substr($c, 0, 5) . '-' . substr($c, 5);
        $recovery[] = $c;
        $recoveryHashes[] = password_hash($c, PASSWORD_DEFAULT);
    }
    az_put('admin', [
        'pass_hash' => password_hash($p, PASSWORD_DEFAULT), 'totp_secret' => $_SESSION['setup_secret'], 'totp_last' => $step,
        'recovery' => $recoveryHashes, 'session_gen' => (int) ($admin['session_gen'] ?? 0) + 1, 'created' => time(),
    ]);
    unset($_SESSION['setup_ok'], $_SESSION['setup_secret']);
    az_sign_in();
    az_log('administrator account created');
    az_json(['ok' => true, 'csrf' => $_SESSION['csrf'], 'recovery' => $recovery, 'agents' => array_values(az_agents())]);
}

if ($action === 'login') {
    if (!$configured) az_json(['error' => 'The administrator account is not set up yet.'], 409);
    if ($w = az_locked()) az_json(['error' => 'Too many attempts. Try again in ' . ceil($w / 60) . ' minutes.'], 429);
    $p = (string) ($in['password'] ?? '');
    $code = trim((string) ($in['totp'] ?? ''));
    $passOk = password_verify($p, $admin['pass_hash']);
    $step = false;
    $usedRecovery = null;
    if ($passOk) {
        $step = az_totp_check($admin['totp_secret'], $code, (int) ($admin['totp_last'] ?? 0));
        if ($step === false && preg_match('/^[A-F0-9]{5}-[A-F0-9]{5}$/i', $code)) {
            foreach ($admin['recovery'] ?? [] as $i => $h) if (password_verify(strtoupper($code), $h)) { $usedRecovery = $i; break; }
        }
    }
    // An invited administrator (Settings → Administrators)?
    if (!$passOk) {
        foreach (az_get('admins') as $xid => $x) {
            if (empty($x['pass_hash']) || !password_verify($p, $x['pass_hash'])) continue;
            $xs = az_totp_check($x['totp_secret'] ?? '', $code, (int) ($x['totp_last'] ?? 0));
            $xr = null;
            if ($xs === false && preg_match('/^[A-F0-9]{5}-[A-F0-9]{5}$/i', $code)) {
                foreach ($x['recovery'] ?? [] as $ri => $rh) if (password_verify(strtoupper($code), $rh)) { $xr = $ri; break; }
            }
            if ($xs === false && $xr === null) break;
            az_update('admins', function ($all) use ($xid, $xs, $xr) {
                if ($xs !== false) $all[$xid]['totp_last'] = $xs;
                if ($xr !== null) array_splice($all[$xid]['recovery'], $xr, 1);
                return $all;
            });
            az_clear_attempts();
            az_sign_in((string) $xid);
            az_log(($x['name'] ?? 'Administrator') . ' signed in' . ($xr !== null ? ' with a recovery code' : ''));
            az_json(['ok' => true, 'csrf' => $_SESSION['csrf'], 'agents' => array_values(az_agents()),
                'recovery_left' => $xr !== null ? count($x['recovery']) - 1 : null]);
        }
    }
    if (!$passOk || ($step === false && $usedRecovery === null)) {
        az_fail_attempt();
        az_json(['error' => 'The password or the authenticator code is not correct. (Each code works only once – if you just used one, wait for the next code.)'], 403);
    }
    az_update('admin', function ($a) use ($step, $usedRecovery, $p) {
        if ($step !== false) $a['totp_last'] = $step;
        if ($usedRecovery !== null) { array_splice($a['recovery'], $usedRecovery, 1); }
        if (password_needs_rehash($a['pass_hash'], PASSWORD_DEFAULT)) $a['pass_hash'] = password_hash($p, PASSWORD_DEFAULT);
        return $a;
    });
    az_clear_attempts();
    az_sign_in();
    az_log($usedRecovery !== null ? 'signed in with a recovery code' : 'signed in');
    az_json(['ok' => true, 'csrf' => $_SESSION['csrf'], 'agents' => array_values(az_agents()),
        'recovery_left' => $usedRecovery !== null ? count($admin['recovery']) - 1 : null]);
}

if ($action === 'logout') {
    if (az_is_admin() && az_check_csrf()) az_log('signed out');
    $_SESSION = [];
    session_regenerate_id(true);
    az_json(['ok' => true]);
}

// ------------------------------------------------------------------ everything below: administrator only
az_require_admin();

// Invited administrators can use everything except managing administrators and the main password.
$AZ_WHO = (string) ($_SESSION['who'] ?? '');
if ($AZ_WHO !== '' && in_array($action, ['password_change', 'signout_all', 'admin_invite', 'admin_remove'], true)) az_json(['error' => 'Only the main administrator can do this.'], 403);

function agent_or_fail($key) {
    $agents = az_agents();
    if (!is_string($key) || !isset($agents[$key])) az_json(['error' => 'Unknown agent.'], 404);
    return $agents[$key];
}
function prompt_file($agent, $which) {
    $f = $which === 'lite' ? $agent['lite'] : $agent['prompt'];
    if (!$f) az_json(['error' => 'This agent has no short instructions file.'], 404);
    return __DIR__ . '/' . basename($f);
}
function backups_of($file) {
    $list = glob(az_private_dir('backups') . '/' . basename($file) . '.*.bak') ?: [];
    rsort($list);
    return array_map(fn($b) => ['id' => basename($b), 'time' => (int) preg_replace('/^.*\.(\d+)\.bak$/', '$1', $b), 'size' => filesize($b)], $list);
}
function backup_file($file) {
    if (!is_file($file)) return;
    $dir = az_private_dir('backups');
    @copy($file, $dir . '/' . basename($file) . '.' . time() . '.bak');
    $old = glob($dir . '/' . basename($file) . '.*.bak') ?: [];
    rsort($old);
    foreach (array_slice($old, 30) as $o) @unlink($o);
}
function tail_errors($n = 60) {
    $files = array_filter(array_unique([ini_get('error_log') ?: '', __DIR__ . '/error_log', dirname(__DIR__) . '/error_log']), 'is_file');
    $lines = [];
    foreach ($files as $f) {
        $size = filesize($f);
        $fh = fopen($f, 'r');
        if (!$fh) continue;
        fseek($fh, max(0, $size - 60000));
        $chunk = stream_get_contents($fh);
        fclose($fh);
        foreach (array_slice(explode("\n", trim($chunk)), -$n) as $l) $lines[] = mb_substr($l, 0, 400);
    }
    // never show secrets that may appear in an error message
    return array_map(fn($l) => preg_replace('/(gsk_|tvly-|apify_api_|AIza)[A-Za-z0-9_\-]{6,}/', '$1••••', $l), array_slice($lines, -$n));
}
function mask($v) { return $v === '' ? '' : '••••' . substr($v, -4); }
function keys_masked($s) {
    $c = require __DIR__ . '/config.php';
    return ['apify' => mask($s['apify_token'] ?? ($c['apify_token'] ?? '')), 'youtube' => mask($s['youtube_key'] ?? ''),
        'github' => mask($s['github_token'] ?? ''), 'virustotal' => mask($s['virustotal_key'] ?? '')];
}

switch ($action) {
case 'overview':
    $usage = az_get('usage');
    $today = $usage[date('Ymd')] ?? [];
    $week = [];
    foreach ($usage as $d => $row) if ($d >= date('Ymd', strtotime('-6 days'))) foreach ($row as $ag => $c) {
        foreach ($c as $k => $n) $week[$ag][$k] = ($week[$ag][$k] ?? 0) + $n;
    }
    $s = az_settings();
    az_json(['agents' => array_values(az_agents()), 'today' => $today, 'week' => $week,
        'errors' => tail_errors(), 'security' => array_slice(array_reverse(az_get('security-log')), 0, 40),
        'keys' => keys_masked($s),
        'server' => ['php' => PHP_VERSION, 'time' => date('c'), 'max_execution_time' => ini_get('max_execution_time'),
            'memory_limit' => ini_get('memory_limit'), 'disk_free_gb' => round((@disk_free_space(__DIR__) ?: 0) / 1e9, 1),
            'gd' => function_exists('imagecreatefromstring'), 'curl' => function_exists('curl_init')],
        'recovery_left' => count(az_get('admin')['recovery'] ?? [])]);

case 'attacks':
    // "Hacker attacks" on the Status page: wrong sign-ins from addresses that never signed in correctly (an administrator's
    // own typo is not an attack), the addresses blocked right now (5 wrong sign-ins = 15 minutes) and the global lock.
    $azLog = az_get('security-log');
    $azLock = az_get('lockout');
    $azNow = time();
    $azOk = [];
    foreach ($azLog as $l) if (preg_match('/signed in|set up their sign-in|account created/', (string) ($l['e'] ?? ''))) $azOk[(string) ($l['ip'] ?? '')] = 1;
    $azBy = [];
    foreach ($azLog as $l) {
        if (($l['e'] ?? '') !== 'failed sign-in attempt') continue;
        $ip = (string) ($l['ip'] ?? '');
        if ($ip === '' || isset($azOk[$ip])) continue;
        if (!isset($azBy[$ip])) $azBy[$ip] = ['ip' => $ip, 'n' => 0, 'first' => (int) $l['t'], 'last' => 0, 'blocked_for' => 0];
        $azBy[$ip]['n']++;
        $azBy[$ip]['last'] = (int) $l['t'];
    }
    foreach ((array) ($azLock['ip'] ?? []) as $ip => $ts) {
        $r = array_filter((array) $ts, fn($x) => $x > $azNow - 900);
        if (count($r) >= 5 && isset($azBy[$ip])) $azBy[$ip]['blocked_for'] = 900 - ($azNow - min($r));
    }
    // One or two wrong sign-ins are typing mistakes; an attack is 3 or more from one address, or an address that was blocked.
    $azBy = array_filter($azBy, fn($b) => $b['n'] >= 3 || $b['blocked_for'] > 0);
    $azAll = array_filter((array) ($azLock['all'] ?? []), fn($x) => $x > $azNow - 3600);
    az_json(['attacks' => array_values($azBy), 'global_lock' => count($azAll) >= 30,
        'since' => $azLog ? (int) ($azLog[0]['t'] ?? $azNow) : $azNow]);

case 'agent_toggle':
    $a = agent_or_fail($in['agent'] ?? null);
    $on = !empty($in['enabled']);
    az_update('agents', function ($st) use ($a, $on) { $st[$a['key']]['enabled'] = $on; return $st; });
    az_log(($on ? 'switched on ' : 'paused ') . $a['name']);
    az_json(['ok' => true, 'agents' => array_values(az_agents())]);

case 'agents_list':
    az_json(['ok' => true, 'agents' => array_values(az_agents())]);

case 'agent_delete':
    [$ok, $m] = az_agent_delete($in['agent'] ?? '');
    if (!$ok) az_json(['error' => $m], 400);
    az_log('deleted agent ' . $m);
    az_json(['ok' => true, 'agents' => array_values(az_agents())]);

case 'agent_rename':
    [$ok, $m] = az_agent_rename($in['agent'] ?? '', $in['name'] ?? '');
    if (!$ok) az_json(['error' => $m], 400);
    az_log('renamed agent ' . ($in['agent'] ?? '') . ' to ' . $m);
    az_json(['ok' => true, 'agents' => array_values(az_agents())]);

case 'test_connections':
    az_json(['ok' => true, 'results' => az_test_connections()]);

case 'security_selftest':
    require_once __DIR__ . '/lib-github.php';
    az_json(['ok' => true] + az_scan_selftest());

case 'github_search':
    require_once __DIR__ . '/lib-github.php';
    az_json(['ok' => true] + az_gh_search($in['query'] ?? '', $in['language'] ?? ''));

case 'github_fetch':
    require_once __DIR__ . '/lib-github.php';
    @set_time_limit(180);
    az_json(['ok' => true, 'result' => az_gh_fetch(trim((string) ($in['repo'] ?? '')))]);

case 'quarantine_download':
    $id = (string) ($in['id'] ?? '');
    $f = az_private_dir('quarantine') . '/' . $id . '.zip';
    if (!preg_match('/^[a-f0-9]{16}$/', $id) || !is_file($f)) az_json(['error' => 'File not found (released files are kept for 7 days).'], 404);
    az_log('downloaded checked package ' . $id);
    header('Content-Type: application/zip');
    header('Content-Disposition: attachment; filename="checked-' . $id . '.zip"');
    header('Content-Length: ' . filesize($f));
    readfile($f);
    exit;

case 'github_log':
    az_json(['ok' => true, 'log' => az_get('github-log'), 'selftest' => az_get('selftest')]);

case 'agent_route':
    $a = agent_or_fail($in['agent'] ?? null);
    $on = !empty($in['routed']);
    az_update('agents', function ($st) use ($a, $on) { $st[$a['key']]['routed'] = $on; return $st; });
    az_log(($on ? 'Personal Assistant may now use ' : 'Personal Assistant no longer uses ') . $a['name']);
    az_json(['ok' => true, 'agents' => array_values(az_agents())]);

case 'agent_create':
    $name = trim((string) ($in['name'] ?? ''));
    $key = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower(iconv('UTF-8', 'ASCII//TRANSLIT', $name) ?: $name)), '-');
    $text = (string) ($in['text'] ?? '');
    if ($name === '' || mb_strlen($name) > 40 || !preg_match('/^[a-z0-9-]{2,30}$/', $key)) az_json(['error' => 'Please give the agent a short name (letters and numbers).'], 400);
    if (isset(az_agents()[$key])) az_json(['error' => 'An agent with this name already exists.'], 409);
    if (mb_strlen(trim($text)) < 20) az_json(['error' => 'Please write the agent\'s instructions (at least a few sentences).'], 400);
    if (strlen($text) > 200000) az_json(['error' => 'The instructions are too long.'], 400);
    if (@file_put_contents(__DIR__ . '/' . $key . '-prompt.md', $text, LOCK_EX) === false) az_json(['error' => 'Could not save the file.'], 500);
    az_update('agents', function ($st) use ($key, $name) { $st[$key] = ['name' => $name, 'label' => $name, 'enabled' => true, 'created' => time()]; return $st; });
    az_log('created agent ' . $name);
    az_json(['ok' => true, 'agents' => array_values(az_agents())]);

case 'prompt_get':
    $a = agent_or_fail($in['agent'] ?? null);
    $f = prompt_file($a, $in['which'] ?? 'main');
    az_json(['text' => (string) @file_get_contents($f), 'file' => basename($f), 'updated' => @filemtime($f), 'backups' => backups_of($f)]);

case 'prompt_save':
    $a = agent_or_fail($in['agent'] ?? null);
    $f = prompt_file($a, $in['which'] ?? 'main');
    $text = (string) ($in['text'] ?? '');
    if (mb_strlen(trim($text)) < 20) az_json(['error' => 'The instructions cannot be empty.'], 400);
    if (strlen($text) > 300000) az_json(['error' => 'The instructions are too long.'], 400);
    if (isset($in['updated']) && (int) $in['updated'] !== (int) @filemtime($f)) az_json(['error' => 'These instructions were changed in another window. Reload them first.'], 409);
    backup_file($f);
    $tmp = $f . '.tmp';
    if (@file_put_contents($tmp, $text, LOCK_EX) === false || !@rename($tmp, $f)) az_json(['error' => 'Could not save the file.'], 500);
    clearstatcache();
    az_log('edited instructions of ' . $a['name'] . ' (' . basename($f) . ')');
    az_json(['ok' => true, 'updated' => filemtime($f), 'backups' => backups_of($f)]);

case 'prompt_restore':
    $a = agent_or_fail($in['agent'] ?? null);
    $f = prompt_file($a, $in['which'] ?? 'main');
    $id = basename((string) ($in['backup'] ?? ''));
    $b = az_private_dir('backups') . '/' . $id;
    if (strpos($id, basename($f) . '.') !== 0 || !is_file($b)) az_json(['error' => 'Backup not found.'], 404);
    backup_file($f);
    copy($b, $f);
    clearstatcache();
    az_log('restored instructions of ' . $a['name'] . ' from ' . date('Y-m-d H:i', (int) preg_replace('/^.*\.(\d+)\.bak$/', '$1', $id)));
    az_json(['ok' => true, 'text' => file_get_contents($f), 'updated' => filemtime($f), 'backups' => backups_of($f)]);

case 'rules_get':
    $r = az_get('rules');
    az_json(['text' => (string) ($r['text'] ?? ''), 'updated' => $r['updated'] ?? null]);

case 'rules_save':
    $text = trim((string) ($in['text'] ?? ''));
    if (mb_strlen($text) > 6000) az_json(['error' => 'Please keep the administrator rules under 6,000 characters (every agent reads them with every message).'], 400);
    $old = az_get('rules');
    if (!empty($old['text'])) { $h = az_get('rules-history'); $h[] = $old; az_put('rules-history', array_slice($h, -30)); }
    az_put('rules', ['text' => $text, 'updated' => time()]);
    az_log('updated the administrator rules');
    az_json(['ok' => true, 'updated' => time()]);

case 'settings_save':
    $s = az_get('settings');
    foreach (['apify_token' => '/^apify_api_[A-Za-z0-9]{20,}$/', 'youtube_key' => '/^AIza[A-Za-z0-9_\-]{30,}$/',
              'github_token' => '/^(ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})$/', 'virustotal_key' => '/^[a-f0-9]{64}$/'] as $k => $re) {
        if (!array_key_exists($k, $in)) continue;
        $v = trim((string) $in[$k]);
        if ($v === '') continue;                     // empty = keep the current key
        if ($v === '-') { unset($s[$k]); continue; } // remove
        if (!preg_match($re, $v)) az_json(['error' => ['apify_token' => 'The Apify token', 'youtube_key' => 'The YouTube key', 'github_token' => 'The GitHub token', 'virustotal_key' => 'The VirusTotal key'][$k] . ' does not look right. Copy it again.'], 400);
        $s[$k] = $v;
    }
    foreach (['social_daily_limit' => [0, 5000]] as $k => [$min, $max]) {
        if (isset($in[$k]) && $in[$k] !== '') $s[$k] = max($min, min($max, (int) $in[$k]));
    }
    az_put('settings', $s);
    az_log('updated settings');
    az_json(['ok' => true, 'keys' => keys_masked($s), 'social_daily_limit' => $s['social_daily_limit'] ?? 150]);

    // ---- Administrators: the main administrator invites other people and can remove them ----
    case 'admins_list':
        $out = [];
        foreach (az_get('admins') as $id => $x) $out[] = ['id' => (string) $id, 'name' => $x['name'] ?? '', 'active' => !empty($x['pass_hash']),
            'created' => $x['created'] ?? null, 'activated' => $x['activated'] ?? null, 'expires' => empty($x['pass_hash']) ? ($x['setup_expires'] ?? null) : null];
        az_json(['ok' => true, 'admins' => $out, 'main' => $AZ_WHO === '', 'me' => $AZ_WHO]);

    case 'admin_invite':
        $name = trim(preg_replace('/\s+/u', ' ', (string) ($in['name'] ?? '')));
        if ($name === '' || mb_strlen($name) > 40) az_json(['error' => 'Please give the administrator a name (up to 40 characters).'], 400);
        if (count(az_get('admins')) >= 5) az_json(['error' => 'There can be up to 5 extra administrators. Remove one first.'], 400);
        $code = implode('-', str_split(strtoupper(bin2hex(random_bytes(6))), 4));
        $id = bin2hex(random_bytes(4));
        $exp = time() + 172800;
        az_update('admins', function ($all) use ($id, $name, $code, $exp) {
            $all[$id] = ['name' => $name, 'setup_hash' => password_hash($code, PASSWORD_DEFAULT), 'setup_expires' => $exp, 'created' => time(), 'session_gen' => 0];
            return $all;
        });
        az_log('created an invitation for administrator ' . $name);
        az_json(['ok' => true, 'code' => $code, 'expires' => $exp]);

    case 'admin_remove':
        $id = (string) ($in['id'] ?? '');
        $x = az_get('admins')[$id] ?? null;
        if (!$x) az_json(['error' => 'Administrator not found.'], 404);
        az_update('admins', function ($all) use ($id) { unset($all[$id]); return $all; });
        az_log('removed administrator ' . ($x['name'] ?? $id) . ' (signed out everywhere)');
        az_json(['ok' => true]);

    case 'agent_build':
        @set_time_limit(120);
        $r = az_agent_build($in['name'] ?? '', $in['document'] ?? '', (string) ($in['image'] ?? ''));
        if (!$r[0]) az_json(['error' => $r[1]], 400);
        az_log('created agent ' . ($in['name'] ?? '') . ' from a document');
        az_json(['ok' => true, 'key' => $r[1], 'profile' => $r[2], 'cards' => az_page_i18n(az_page_cards()), 'agents' => array_values(az_agents())]);

    case 'agent_document':
        [$ok, $m] = az_agent_set_document($in['agent'] ?? '', $in['document'] ?? '');
        if (!$ok) az_json(['error' => $m], 400);
        az_log('replaced the instructions document of ' . $m);
        az_json(['ok' => true]);

    // ---- Agents on the website (homepage + Agents page): every agent of the agent list, in the administrator's order (lib-agents.php) ----
    case 'page_list':
        az_json(['ok' => true, 'cards' => az_page_i18n(az_page_cards()), 'page' => []]);

    case 'page_add':   // only the old admin screen (before the update) sends this: ask for a reload so nothing is saved to the wrong agent
        az_json(['error' => 'The administrator window was updated. Please reload this page (pull down or press Refresh) and try again.'], 409);

    case 'page_save':
        [$ok, $m] = az_page_save($in['id'] ?? '', $in);
        if (!$ok) az_json(['error' => $m], 400);
        az_log('updated the website card "' . $m . '"');
        az_json(['ok' => true, 'cards' => az_page_i18n(az_page_cards()), 'agents' => array_values(az_agents())]);

    case 'page_order':
        az_page_order($in['order'] ?? []);
        az_log('changed the order of the agents on the website');
        az_json(['ok' => true, 'cards' => az_page_cards()]);

    case 'page_remove':
    case 'page_hide':
        $hide = $action === 'page_remove' ? true : !empty($in['hidden']);
        [$ok, $m] = az_page_hide($in['id'] ?? ($in['agent'] ?? ''), $hide);
        if (!$ok) az_json(['error' => $m], 400);
        az_log(($hide ? 'hid ' : 'showed ') . $m . ($hide ? ' from' : ' on') . ' the website');
        az_json(['ok' => true, 'cards' => az_page_cards()]);

case 'super_get':
    // Super Agent = the "Andaluz AI" chat on the homepage (api/assistant.php), the brain that sends each question to the right agent.
    $s = @include __DIR__ . '/private/super-agent.php';
    az_json(['ok' => true, 'on' => (!is_array($s) || !empty($s['on']))]);

case 'super_set':
    $on = !empty($in['on']);
    @file_put_contents(__DIR__ . '/private/super-agent.php', "<?php\nreturn [\n    'on' => " . ($on ? 'true' : 'false') . ",\n];\n", LOCK_EX);
    if (function_exists('opcache_invalidate')) @opcache_invalidate(__DIR__ . '/private/super-agent.php', true);
    az_log($on ? 'Super Agent switched ON for visitors' : 'Super Agent switched OFF for visitors');
    az_json(['ok' => true, 'on' => $on]);

case 'maintenance_get':
    $m = @include __DIR__ . '/private/maintenance.php';
    az_json(['on' => (is_array($m) && !empty($m['on'])), 'message' => (is_array($m) && isset($m['message']) ? $m['message'] : '')]);

case 'maintenance_set':
    $on = !empty($in['on']);
    $msg = trim((string) ($in['message'] ?? ''));
    if ($msg === '') $msg = 'Andaluz AI is currently offline for maintenance. Please check back soon.';
    $php = "<?php\nreturn [\n    'on' => " . ($on ? 'true' : 'false') . ",\n    'message' => " . var_export($msg, true) . ",\n];\n";
    @file_put_contents(__DIR__ . '/private/maintenance.php', $php, LOCK_EX);
    az_log($on ? 'Server set OFF for users (maintenance ON)' : 'Server set ON for users (maintenance OFF)');
    az_json(['ok' => true, 'on' => $on, 'message' => $msg]);

case 'settings_get':
    az_json(['keys' => keys_masked(az_settings()), 'social_daily_limit' => az_settings()['social_daily_limit'] ?? 150]);

case 'password_change':
    $a = az_get('admin');
    if (!password_verify((string) ($in['current'] ?? ''), $a['pass_hash'] ?? '')) { az_fail_attempt(); az_json(['error' => 'The current password is not correct.'], 403); }
    $step = az_totp_check($a['totp_secret'], $in['totp'] ?? '', (int) ($a['totp_last'] ?? 0));
    if ($step === false) az_json(['error' => 'The authenticator code is not correct.'], 403);
    $p = (string) ($in['password'] ?? '');
    if (!az_password_ok($p)) az_json(['error' => 'The new password must have at least 12 characters.'], 400);
    if ($p !== (string) ($in['password2'] ?? '')) az_json(['error' => 'The two new passwords are not the same.'], 400);
    az_update('admin', function ($x) use ($p, $step) {
        $x['pass_hash'] = password_hash($p, PASSWORD_DEFAULT);
        $x['totp_last'] = $step;
        $x['session_gen'] = (int) ($x['session_gen'] ?? 0) + 1;   // signs out every other device
        return $x;
    });
    az_sign_in();
    az_log('changed the password (other sessions signed out)');
    az_json(['ok' => true, 'csrf' => $_SESSION['csrf']]);

case 'signout_all':
    az_update('admin', function ($x) { $x['session_gen'] = (int) ($x['session_gen'] ?? 0) + 1; return $x; });
    az_sign_in();
    az_log('signed out all other sessions');
    az_json(['ok' => true, 'csrf' => $_SESSION['csrf']]);
}
az_json(['error' => 'Unknown action'], 400);
