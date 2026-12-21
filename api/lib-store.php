<?php
/**
 * Andaluz AI – private storage shared by the agents, the link reader and the administrator window.
 * Everything lives in api/private/, which the web server refuses to serve (.htaccess) and whose
 * files start with a PHP line that stops any direct request, so the data is never shown to visitors.
 */
if (defined('AZ_STORE')) return;
define('AZ_STORE', 1);
define('AZ_PRIVATE', __DIR__ . '/private');

function az_private_dir($sub = '') {
    $d = AZ_PRIVATE . ($sub !== '' ? '/' . $sub : '');
    if (!is_dir($d)) @mkdir($d, 0700, true);
    if (!is_file(AZ_PRIVATE . '/.htaccess')) {
        @file_put_contents(AZ_PRIVATE . '/.htaccess', "Require all denied\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\nOptions -Indexes\n");
    }
    if (!is_file(AZ_PRIVATE . '/index.php')) @file_put_contents(AZ_PRIVATE . '/index.php', "<?php http_response_code(404);\n");
    return $d;
}

// Data files: a PHP stop line + JSON, so a direct request shows nothing even if the folder rule failed.
const AZ_GUARD = "<?php http_response_code(404); exit; ?>\n";
function az_get($name, $default = []) {
    $f = AZ_PRIVATE . '/' . basename($name) . '.php';
    if (!is_file($f)) return $default;
    $raw = (string) @file_get_contents($f);
    if (strncmp($raw, AZ_GUARD, strlen(AZ_GUARD)) === 0) $raw = substr($raw, strlen(AZ_GUARD));
    $v = json_decode($raw, true);
    return is_array($v) ? $v : $default;
}
function az_put($name, $data) {
    az_private_dir();
    $f = AZ_PRIVATE . '/' . basename($name) . '.php';
    $tmp = $f . '.' . bin2hex(random_bytes(4)) . '.tmp';
    $ok = @file_put_contents($tmp, AZ_GUARD . json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX) !== false;
    if ($ok) { @chmod($tmp, 0600); $ok = @rename($tmp, $f); }
    if (!$ok) @unlink($tmp);
    return $ok;
}
// Read-modify-write under a lock (counters, lockouts).
function az_update($name, callable $fn, $default = []) {
    az_private_dir();
    $lock = fopen(AZ_PRIVATE . '/.' . basename($name) . '.lock', 'c');
    if ($lock) flock($lock, LOCK_EX);
    $v = $fn(az_get($name, $default));
    az_put($name, $v);
    if ($lock) { flock($lock, LOCK_UN); fclose($lock); }
    return $v;
}

// ---- Settings (API keys entered by the administrator; never sent back to any browser) ----
function az_settings() {
    static $s = null;
    if ($s === null) $s = az_get('settings');
    return $s;
}
function az_setting($key, $default = '') {
    $s = az_settings();
    return isset($s[$key]) && $s[$key] !== '' ? $s[$key] : $default;
}

// ---- Agents: every "<key>-prompt.md" in this folder is an agent (existing and future ones) ----
function az_agents() {
    $state = az_get('agents');
    $names = ['naturopath' => 'Naturopath', 'chemist' => 'Chemist', 'lawyer' => 'Lawyer', 'assistant' => 'God Plan Team Leader'];
    $labels = ['lawyer' => 'Legal Advocate', 'assistant' => 'God Plan Team Leader'];
    $out = [];
    foreach (glob(__DIR__ . '/*-prompt.md') ?: [] as $f) {
        $b = basename($f);
        if (substr($b, -15) === '-lite-prompt.md') continue;
        $key = substr($b, 0, -10);
        if (!preg_match('/^[a-z0-9-]{2,30}$/', $key)) continue;
        $out[$key] = [
            'key'     => $key,
            'name'    => $state[$key]['name'] ?? ($names[$key] ?? ucfirst(str_replace('-', ' ', $key))),
            'label'   => $state[$key]['label'] ?? ($labels[$key] ?? ($names[$key] ?? ucfirst(str_replace('-', ' ', $key)))),
            'prompt'  => $b,
            'lite'    => is_file(__DIR__ . '/' . $key . '-lite-prompt.md') ? $key . '-lite-prompt.md' : null,
            'enabled' => ($state[$key]['enabled'] ?? true) !== false,
            'created' => $state[$key]['created'] ?? null,
            'routed'  => az_routed($key, $state),
            'knowledge' => is_file(__DIR__ . '/' . $key . '-knowledge.md') ? preg_match_all('/^## /m', (string) file_get_contents(__DIR__ . '/' . $key . '-knowledge.md')) : 0,
        ];
    }
    return $out;
}
// May the homepage Personal Assistant hand questions to this expert? (Set in the administrator window.)
function az_routed($key, $state = null) {
    if ($key === 'assistant') return true;
    $state = $state ?? az_get('agents');
    return (bool) ($state[$key]['routed'] ?? in_array($key, ['naturopath', 'chemist'], true));
}
function az_agent_by_prompt($promptFile) {
    foreach (az_agents() as $a) if ($a['prompt'] === basename($promptFile)) return $a;
    return null;
}

// ---- Administrator rules: obeyed first by every agent ----
function az_admin_rules() {
    $r = az_get('rules');
    return trim((string) ($r['text'] ?? ''));
}

// ---- Usage counters per day and agent (shown in the administrator window) ----
function az_count($agent, $field = 'messages') {
    $day = date('Ymd');
    az_update('usage', function ($u) use ($day, $agent, $field) {
        $u[$day][$agent][$field] = ($u[$day][$agent][$field] ?? 0) + 1;
        if (count($u) > 40) { ksort($u); $u = array_slice($u, -31, null, true); }
        return $u;
    });
}

// =====================================================================================================
// MEMORY saved on the server (Claude, Dec 2026): missions + research status, the administrator's standing
// instructions per agent, and the administrator's conversation with each agent. Shown to the agents every time,
// so nothing has to be repeated and a closed or reloaded chat continues where it stopped.
// =====================================================================================================
function az_mkey($k) { return substr(preg_replace('/[^a-z0-9-]/', '', strtolower((string) $k)), 0, 40); }

// ---- Missions: [{id, agent, title, details, status, progress:[{t,note}], next, created, updated}] ----
const AZ_MISSION_STATUS = ['pending', 'in_progress', 'blocked', 'done', 'cancelled'];
function az_missions($agent = null) {
    $all = az_get('missions');
    if ($agent === null) return array_values($all);
    $agent = az_mkey($agent);
    return array_values(array_filter($all, fn($m) => ($m['agent'] ?? '') === $agent));
}
function az_mission_update($a) {
    $id = preg_replace('/[^a-z0-9]/', '', strtolower((string) ($a['id'] ?? '')));
    $agent = az_mkey($a['agent'] ?? '');
    $out = null; $err = null;
    az_update('missions', function ($all) use ($a, $id, $agent, &$out, &$err) {
        $now = time(); $idx = null;
        if ($id !== '') foreach ($all as $i => $m) if (($m['id'] ?? '') === $id) { $idx = $i; break; }
        if ($id !== '' && $idx === null) { $err = 'There is no mission with the id ' . $id . '. Use list_missions to see the ids.'; return $all; }
        if ($idx === null) {
            $title = trim((string) ($a['title'] ?? ''));
            if ($title === '') { $err = 'A new mission needs a title.'; return $all; }
            if ($agent === '') { $err = 'Say which agent the mission is for.'; return $all; }
            $all[] = ['id' => bin2hex(random_bytes(3)), 'agent' => $agent, 'title' => '', 'details' => '', 'status' => 'in_progress',
                'progress' => [], 'next' => '', 'created' => $now, 'updated' => $now];
            $idx = count($all) - 1;
        }
        $m = $all[$idx];
        if (trim((string) ($a['title'] ?? '')) !== '') $m['title'] = mb_substr(trim((string) $a['title']), 0, 160);
        if (trim((string) ($a['details'] ?? '')) !== '') $m['details'] = mb_substr(trim((string) $a['details']), 0, 4000);
        if (in_array($a['status'] ?? '', AZ_MISSION_STATUS, true)) $m['status'] = $a['status'];
        if (trim((string) ($a['progress_note'] ?? '')) !== '') {
            $m['progress'][] = ['t' => $now, 'note' => mb_substr(trim((string) $a['progress_note']), 0, 2000)];
            $m['progress'] = array_slice($m['progress'], -30);
        }
        if (array_key_exists('next_step', $a)) $m['next'] = mb_substr(trim((string) $a['next_step']), 0, 800);
        $m['updated'] = $now;
        $all[$idx] = $m;
        $out = $m;
        // keep every open mission and the 150 most recently finished ones
        $fin = array_keys(array_filter($all, fn($x) => in_array($x['status'] ?? '', ['done', 'cancelled'], true)));
        if (count($fin) > 150) {
            usort($fin, fn($p, $q) => ($all[$p]['updated'] ?? 0) <=> ($all[$q]['updated'] ?? 0));
            foreach (array_slice($fin, 0, count($fin) - 150) as $k) unset($all[$k]);
            $all = array_values($all);
        }
        return $all;
    });
    return $err ? ['ok' => false, 'error' => $err] : ['ok' => true, 'mission' => $out];
}
function az_mission_line($m, $withAgent = false, $short = false) {
    $p = $m['progress'] ?? [];
    $last = $p ? $p[count($p) - 1] : null;
    $s = '- [' . ($m['id'] ?? '?') . '] ' . ($withAgent ? '(' . ($m['agent'] ?? '?') . ') ' : '') . ($m['title'] ?? '') . ' - ' . strtoupper((string) ($m['status'] ?? ''))
        . ' (updated ' . date('Y-m-d H:i', (int) ($m['updated'] ?? 0)) . ')';
    if ($short) return $s;
    if (($m['details'] ?? '') !== '') $s .= "\n  Details: " . mb_substr($m['details'], 0, 500);
    if ($last) $s .= "\n  Last progress (" . date('Y-m-d H:i', (int) $last['t']) . '): ' . mb_substr($last['note'], 0, 700);
    if (($m['next'] ?? '') !== '') $s .= "\n  Next step: " . $m['next'];
    return $s;
}

// ---- Standing instructions the administrator gave one agent: {agentKey: [{text, t}]} ----
function az_notes($agent) { return az_get('agent-notes')[az_mkey($agent)] ?? []; }
function az_note_add($agent, $text) {
    $k = az_mkey($agent);
    $text = trim((string) $text);
    if ($k === '') return ['ok' => false, 'error' => 'Say which agent the instruction is for.'];
    if (mb_strlen($text) < 3) return ['ok' => false, 'error' => 'The instruction is empty.'];
    $text = mb_substr($text, 0, 1500);
    $n = az_update('agent-notes', function ($all) use ($k, $text) {
        $all[$k] = array_values(array_filter($all[$k] ?? [], fn($x) => ($x['text'] ?? '') !== $text));
        $all[$k][] = ['text' => $text, 't' => time()];
        $all[$k] = array_slice($all[$k], -60);
        return $all;
    });
    return ['ok' => true, 'saved' => $text, 'instructions_now' => count($n[$k])];
}
function az_note_remove($agent, $num) {
    $k = az_mkey($agent);
    $num = (int) $num;
    $err = null;
    az_update('agent-notes', function ($all) use ($k, $num, &$err) {
        if ($num < 1 || $num > count($all[$k] ?? [])) { $err = 'There is no instruction number ' . $num . '.'; return $all; }
        array_splice($all[$k], $num - 1, 1);
        return $all;
    });
    return $err ? ['ok' => false, 'error' => $err] : ['ok' => true, 'removed' => $num];
}
function az_notes_prompt($agent) {
    $n = az_notes($agent);
    if (!$n) return '';
    $s = "STANDING INSTRUCTIONS FROM THE ADMINISTRATOR FOR THIS AGENT (saved; always follow them, after the administrator rules):\n";
    foreach ($n as $i => $x) $s .= ($i + 1) . '. ' . $x['text'] . "\n";
    return trim($s);
}

// ---- The administrator's conversation with each agent (kept forever: newest 80 here, older ones in chat-archive-<agent>) ----
function az_chat_log_add($agent, $userText, $reply) {
    $k = az_mkey($agent);
    if ($k === '') return;
    az_update('chat-' . $k, function ($log) use ($userText, $reply, $k) {
        $t = time();
        if (trim((string) $userText) !== '') $log[] = ['role' => 'user', 'content' => mb_substr((string) $userText, 0, 6000), 't' => $t];
        if (trim((string) $reply) !== '') $log[] = ['role' => 'assistant', 'content' => mb_substr((string) $reply, 0, 6000), 't' => $t];
        // Kept forever: the newest 80 stay here (the agent's context); older messages move to chat-archive-<agent>.
        if (count($log) > 80) {
            $old = array_slice($log, 0, count($log) - 80);
            az_update('chat-archive-' . $k, fn($a) => array_merge($a, $old));
        }
        return array_slice($log, -80);
    });
}
// A new or reloaded chat (only one message from the browser) continues with the saved conversation.
function az_chat_context($agent, $browserMsgs, $keep = 12) {
    if (count($browserMsgs) > 1) return $browserMsgs;
    $log = array_slice(az_get('chat-' . az_mkey($agent)), -$keep);
    if (!$log) return $browserMsgs;
    $prev = [];
    foreach ($log as $m) $prev[] = ['role' => $m['role'] === 'assistant' ? 'assistant' : 'user',
        'content' => ($m['role'] === 'user' ? '[' . date('Y-m-d H:i', (int) ($m['t'] ?? 0)) . '] ' : '') . mb_substr((string) $m['content'], 0, 2500)];
    if ($prev && $prev[0]['role'] === 'assistant') array_shift($prev);
    return array_merge($prev, $browserMsgs);
}

// ---- "Session State" topic of an agent's knowledge base (<key>-knowledge.md) ----
function az_session_state($agent) {
    $f = __DIR__ . '/' . az_mkey($agent) . '-knowledge.md';
    if (!is_file($f)) return '';
    foreach (preg_split('/^(?=## )/m', (string) file_get_contents($f)) as $sec) {
        if (preg_match('/^## +session state/i', $sec)) return trim($sec);
    }
    return '';
}

// ---- Everything an agent must know when the administrator talks to it ----
function az_memory_brief($agent, $all = false) {
    $agent = az_mkey($agent);
    $out = "# STANDING INSTRUCTIONS FROM THE ADMINISTRATOR" . ($all ? ' FOR YOU' : '') . " (saved on the server)\n";
    $notes = az_notes($agent);
    if ($notes) { foreach ($notes as $i => $x) $out .= ($i + 1) . '. ' . $x['text'] . "\n"; }
    else $out .= "(none yet)\n";
    $ms = az_missions($all ? null : $agent);
    usort($ms, fn($x, $y) => ($y['updated'] ?? 0) <=> ($x['updated'] ?? 0));
    $open = array_values(array_filter($ms, fn($m) => !in_array($m['status'] ?? '', ['done', 'cancelled'], true)));
    $fin = array_slice(array_values(array_filter($ms, fn($m) => in_array($m['status'] ?? '', ['done', 'cancelled'], true))), 0, 6);
    $out .= "\n# MISSIONS" . ($all ? ' OF ALL AGENTS' : '') . " (saved on the server - this list is always current)\n";
    if (!$open && !$fin) $out .= "(no missions yet)\n";
    foreach (array_slice($open, 0, 25) as $m) $out .= az_mission_line($m, $all) . "\n";
    if (count($open) > 25) $out .= '(' . (count($open) - 25) . " more open missions - use list_missions)\n";
    if ($fin) { $out .= "Recently finished:\n"; foreach ($fin as $m) $out .= az_mission_line($m, $all, true) . "\n"; }
    $ss = az_session_state($agent);
    if ($ss !== '') $out .= "\n# YOUR SAVED SESSION STATE\n" . mb_substr($ss, 0, 3000) . "\n";
    return trim($out);
}
