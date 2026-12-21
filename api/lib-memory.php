<?php
/**
 * Andaluz AI – visitor memory (Task 4: persistent memory and conversation continuity).
 *
 * Only for visitors who said yes to "Remember my conversations?" in the chat (api/memory.php sets an anonymous,
 * random ID in the cookie __Host-azvid; nothing else identifies the visitor). For each visitor the server keeps,
 * in api/private/visitors/ (never served to anyone):
 *   - the last turns of their conversation with each agent, so a chat continues where it stopped, even after the
 *     browser was cleared or the chat was reset;
 *   - a short summary of earlier conversations and the tasks still open, per agent, so an agent can carry on a task
 *     without starting again and without resending the whole history to the AI (fewer tokens, lower cost);
 *   - the visitor's own preferences and standing instructions, shared by every agent, so they never repeat them.
 * Everything is deleted 7 days after the visitor's last message, or at once with "Forget me".
 * The administrator's chats are separate (lib-store.php) and are kept forever.
 */
require_once __DIR__ . '/lib-store.php';
if (defined('AZ_MEMORY')) return;
define('AZ_MEMORY', 1);

const AZ_MEM_DAYS     = 7;               // visitor memory is deleted 7 days after the last message
const AZ_MEM_COOKIE   = '__Host-azvid';  // anonymous random ID, only set after the visitor agrees
const AZ_MEM_TURNS    = 20;              // saved messages per agent (the newest ones)
const AZ_MEM_RESUME   = 6;               // saved messages put back when a chat starts fresh
const AZ_MEM_RECENT   = 6;               // with a summary, only the newest 6 messages are sent to the AI
const AZ_MEM_SUMMARY_EVERY = 3;          // the summary is refreshed after every 3 exchanges

function az_mem_id() {
    $v = (string) ($_COOKIE[AZ_MEM_COOKIE] ?? '');
    return preg_match('/^[a-f0-9]{32}$/', $v) ? $v : '';
}
function az_mem_dir() { return az_private_dir('visitors'); }
function az_mem_file($id) { return az_mem_dir() . '/' . $id . '.php'; }

function az_mem_set_cookie($id, $days = 365) {
    @setcookie(AZ_MEM_COOKIE, $id, ['expires' => $id === '' ? time() - 3600 : time() + $days * 86400,
        'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
}

function az_mem_read($id) {
    $f = az_mem_file($id);
    if (!is_file($f)) return null;
    $raw = (string) @file_get_contents($f);
    if (strncmp($raw, AZ_GUARD, strlen(AZ_GUARD)) === 0) $raw = substr($raw, strlen(AZ_GUARD));
    $m = json_decode($raw, true);
    if (!is_array($m)) return null;
    if ((int) ($m['updated'] ?? 0) < time() - AZ_MEM_DAYS * 86400) { @unlink($f); return null; }   // expired
    return $m;
}
function az_mem_write($id, $m) {
    $f = az_mem_file($id);
    $tmp = $f . '.' . bin2hex(random_bytes(4)) . '.tmp';
    $ok = @file_put_contents($tmp, AZ_GUARD . json_encode($m, JSON_UNESCAPED_UNICODE), LOCK_EX) !== false;
    if ($ok) { @chmod($tmp, 0600); $ok = @rename($tmp, $f); }
    if (!$ok) @unlink($tmp);
    return $ok;
}
// Read-modify-write under a per-visitor lock (two tabs can write at the same time).
function az_mem_update($id, callable $fn) {
    $lock = @fopen(az_mem_dir() . '/.' . $id . '.lock', 'c');
    if ($lock) flock($lock, LOCK_EX);
    $m = az_mem_read($id) ?? ['v' => 1, 'created' => time(), 'updated' => time(), 'prefs' => [], 'agents' => []];
    $m = $fn($m);
    if (is_array($m)) az_mem_write($id, $m);
    if ($lock) { flock($lock, LOCK_UN); fclose($lock); }
    return $m;
}
function az_mem_forget($id) {
    if ($id === '') return;
    @unlink(az_mem_file($id));
    @unlink(az_mem_dir() . '/.' . $id . '.lock');
}
// Deletes expired visitors now and then (about 1 request in 40).
function az_mem_cleanup($force = false) {
    if (!$force && random_int(1, 40) !== 1) return;
    $cut = time() - AZ_MEM_DAYS * 86400;
    foreach (glob(az_mem_dir() . '/*.php') ?: [] as $f) {
        if (basename($f) === 'index.php') continue;
        if (@filemtime($f) < $cut) { @unlink($f); @unlink(dirname($f) . '/.' . basename($f, '.php') . '.lock'); }
    }
    foreach (glob(az_mem_dir() . '/*.tmp') ?: [] as $f) if (@filemtime($f) < time() - 3600) @unlink($f);
}

// The visitor's own words in a message (without the documents, link contents and notes the app adds).
function az_mem_words($content) {
    $t = '';
    if (is_string($content)) $t = $content;
    elseif (is_array($content)) foreach ($content as $p) if (($p['type'] ?? '') === 'text') $t .= (string) ($p['text'] ?? '');
    $t = preg_split('/\n\n(?=Content of (file|document|spreadsheet|presentation) "|\[(The link|Analyse the shared|Pictures taken|The user shared|Attachment))/u', $t)[0] ?? $t;
    return trim(mb_substr($t, 0, 2000));
}
function az_mem_has_attachment($content) {
    $t = is_string($content) ? $content : json_encode($content);
    return (bool) preg_match('/Content of (file|document|spreadsheet|presentation) "|image_url/u', (string) $t);
}

/**
 * Called by chemist.php before the request is built (public chats only).
 * Returns [the conversation to send, the memory text for the agent's instructions].
 * $fresh = the visitor pressed "Start a new conversation": the old messages are not put back, but the summary,
 * the open tasks and the preferences are still known.
 */
function az_mem_begin($agentKey, $history, $fresh = false) {
    $id = az_mem_id();
    $agentKey = az_mkey($agentKey);
    if ($id === '' || $agentKey === '') return [$history, ''];
    az_mem_cleanup();
    $m = az_mem_read($id);
    if ($m === null) {   // agreed earlier, but the memory expired: start a new one
        $m = ['v' => 1, 'created' => time(), 'updated' => time(), 'prefs' => [], 'agents' => []];
        az_mem_write($id, $m);
    }
    $a = $m['agents'][$agentKey] ?? [];
    $turns = (array) ($a['turns'] ?? []);

    // A chat that starts fresh (new tab, cleared browser, "new conversation") continues the saved one.
    $resumed = false;
    if (count($history) <= 1 && $turns && !$fresh) {
        $prev = [];
        foreach (array_slice($turns, -AZ_MEM_RESUME) as $t) {
            $prev[] = ['role' => ($t['role'] ?? '') === 'assistant' ? 'assistant' : 'user',
                'content' => (($t['role'] ?? '') === 'user' ? '[' . date('Y-m-d', (int) ($t['t'] ?? time())) . '] ' : '') . (string) ($t['content'] ?? '')];
        }
        while ($prev && $prev[0]['role'] === 'assistant') array_shift($prev);
        $history = array_merge($prev, $history);
        $resumed = true;
    } elseif (!empty($a['summary']) && count($history) > AZ_MEM_RECENT) {
        // The summary already carries the older part: send only the newest messages (saves tokens on every request).
        $history = array_values(array_slice($history, -AZ_MEM_RECENT));
        while (count($history) > 1 && ($history[0]['role'] ?? '') === 'assistant') array_shift($history);
    }

    // Save this exchange after the answer has been sent (see az_mem_finish).
    $last = $history ? $history[count($history) - 1] : [];
    $userText = az_mem_words($last['content'] ?? '');
    if (az_mem_has_attachment($last['content'] ?? '')) $userText = trim($userText . ' [attachment or link shared]');
    register_shutdown_function('az_mem_finish', $id, $agentKey, $userText);

    // What the agent should know.
    $prefs = array_values(array_filter(array_map(fn($p) => trim((string) ($p['text'] ?? '')), (array) ($m['prefs'] ?? []))));
    $tasks = array_values(array_filter(array_map('strval', (array) ($a['tasks'] ?? []))));
    $summary = trim((string) ($a['summary'] ?? ''));
    if (!$prefs && !$tasks && $summary === '' && !$resumed && !$turns) return [$history, ''];
    $s = "VISITOR MEMORY (saved on the server because this visitor chose \"Remember my conversations\"; kept for " . AZ_MEM_DAYS . " days after their last message):\n"
       . "Use it so the visitor never has to repeat themselves and you can continue earlier work. Do not read it back or list it unless they ask. "
       . "If they ask what you remember, tell them honestly and say they can delete it any time with \"Forget me\" in the chat.\n";
    if ($prefs) {
        $s .= "The visitor's preferences and standing instructions (told to Andaluz AI earlier; follow them in every answer unless they now ask otherwise):\n";
        foreach (array_slice($prefs, -10) as $i => $p) $s .= '- ' . mb_substr($p, 0, 200) . "\n";
    }
    if ($summary !== '') $s .= "Summary of your earlier conversations with this visitor (last message " . date('Y-m-d', (int) ($a['updated'] ?? time())) . "):\n" . mb_substr($summary, 0, 1200) . "\n";
    if ($tasks) {
        $s .= "Unfinished tasks for this visitor (continue them when relevant; do not start from scratch):\n";
        foreach (array_slice($tasks, 0, 6) as $t) $s .= '- ' . mb_substr($t, 0, 200) . "\n";
    }
    if ($resumed) $s .= "The first messages below are from an earlier session with this visitor; continue naturally from there.\n";
    return [$history, trim($s)];
}

// After the answer: save the exchange, and refresh the summary every few exchanges (cheap backup model).
function az_mem_finish($id, $agentKey, $userText) {
    $reply = trim((string) ($GLOBALS['AZ_LAST_REPLY'] ?? ''));
    if ($reply === '' || $userText === '') return;
    // The visitor already has the full answer; finish the response before doing more work.
    if (function_exists('litespeed_finish_request')) @litespeed_finish_request();
    elseif (function_exists('fastcgi_finish_request')) @fastcgi_finish_request();
    $t = time();
    $need = false;
    $snap = az_mem_update($id, function ($m) use ($agentKey, $userText, $reply, $t, &$need) {
        $a = $m['agents'][$agentKey] ?? ['turns' => [], 'summary' => '', 'tasks' => [], 'n' => 0, 'sn' => 0];
        $a['turns'][] = ['role' => 'user', 'content' => mb_substr($userText, 0, 2000), 't' => $t];
        $a['turns'][] = ['role' => 'assistant', 'content' => mb_substr($reply, 0, 2500), 't' => $t];
        $a['turns'] = array_values(array_slice($a['turns'], -AZ_MEM_TURNS));
        $a['n'] = (int) ($a['n'] ?? 0) + 1;
        $a['updated'] = $t;
        $need = ($a['n'] - (int) ($a['sn'] ?? 0)) >= AZ_MEM_SUMMARY_EVERY;
        $m['agents'][$agentKey] = $a;
        $m['updated'] = $t;
        return $m;
    });
    if ($need && is_array($snap)) az_mem_summarize($id, $agentKey, $snap);
}

function az_mem_summarize($id, $agentKey, $m) {
    if (!function_exists('groq_call') || !function_exists('groq_text')) return;
    $apiKey = (string) ($GLOBALS['apiKey'] ?? '');
    if ($apiKey === '') return;
    $model = (string) ($GLOBALS['config']['memory_model'] ?? $GLOBALS['config']['backup_model'] ?? 'openai/gpt-oss-20b');
    $a = $m['agents'][$agentKey] ?? [];
    $conv = '';
    foreach (array_slice((array) ($a['turns'] ?? []), -12) as $x) {
        $conv .= (($x['role'] ?? '') === 'assistant' ? 'AGENT' : 'VISITOR') . ': ' . mb_substr((string) ($x['content'] ?? ''), 0, 900) . "\n";
    }
    $prev = ['summary' => (string) ($a['summary'] ?? ''),
             'preferences' => array_values(array_map(fn($p) => (string) ($p['text'] ?? ''), (array) ($m['prefs'] ?? []))),
             'open_tasks' => array_values((array) ($a['tasks'] ?? []))];
    $sys = "You keep the memory of an AI agent of Andaluz AI (agent: " . $agentKey . ") about one website visitor. Update the memory from the "
         . "previous memory and the newest conversation. Reply with JSON only: {\"summary\": string, \"preferences\": [string], \"open_tasks\": [string]}.\n"
         . "- summary: at most 120 words, in English, third person (\"The visitor ...\"): what was discussed, what was decided or delivered, and what "
         . "the visitor still wants. Keep the important points of the previous summary.\n"
         . "- preferences: only things THE VISITOR clearly asked for about how they want to be answered or treated in future conversations with any "
         . "agent (language, answer length or style, the name to use, things to avoid). Keep earlier ones unless the visitor changed them. Never guess. "
         . "At most 10 short items.\n"
         . "- open_tasks: things the visitor asked for that are not finished yet, one short line each. Remove finished ones. At most 6.\n"
         . "Never include passwords, card or bank numbers, ID numbers, addresses, phone numbers or e-mail addresses.";
    $user = "PREVIOUS MEMORY:\n" . json_encode($prev, JSON_UNESCAPED_UNICODE) . "\n\nNEWEST CONVERSATION:\n" . $conv;
    [$text] = groq_text(groq_call($apiKey, $model, [['role' => 'system', 'content' => $sys], ['role' => 'user', 'content' => $user]], 900,
        ['response_format' => ['type' => 'json_object'], 'temperature' => 0.2]));
    if ($text !== null && preg_match('/\{.*\}/s', $text, $mm)) $text = $mm[0];
    $j = $text !== null ? json_decode($text, true) : null;
    if (!is_array($j)) {   // no summary this time: try again after the next few exchanges (never on every message)
        az_mem_update($id, function ($cur) use ($agentKey) { if (isset($cur['agents'][$agentKey])) $cur['agents'][$agentKey]['sn'] = (int) ($cur['agents'][$agentKey]['n'] ?? 0); return $cur; });
        return;
    }
    $clean = function ($list, $max) {
        $out = [];
        foreach ((array) $list as $x) {
            $x = trim(preg_replace('/\s+/u', ' ', (string) (is_array($x) ? implode(' ', $x) : $x)));
            if ($x !== '' && !in_array($x, $out, true)) $out[] = mb_substr($x, 0, 200);
        }
        return array_slice($out, 0, $max);
    };
    $summary = mb_substr(trim((string) ($j['summary'] ?? '')), 0, 1200);
    $prefs = $clean($j['preferences'] ?? [], 10);
    $tasks = $clean($j['open_tasks'] ?? [], 6);
    az_mem_update($id, function ($cur) use ($agentKey, $summary, $prefs, $tasks) {
        $a = $cur['agents'][$agentKey] ?? [];
        if ($summary !== '') $a['summary'] = $summary;
        $a['tasks'] = $tasks;
        $a['sn'] = (int) ($a['n'] ?? 0);
        $cur['agents'][$agentKey] = $a;
        $old = [];
        foreach ((array) ($cur['prefs'] ?? []) as $p) $old[(string) ($p['text'] ?? '')] = (int) ($p['t'] ?? time());
        $cur['prefs'] = array_map(fn($p) => ['text' => $p, 't' => $old[$p] ?? time()], $prefs);
        return $cur;
    });
}

// For the administrator's Status page: how many visitors have memory, without showing any content.
function az_mem_stats() {
    $n = 0; $bytes = 0;
    foreach (glob(az_mem_dir() . '/*.php') ?: [] as $f) {
        if (basename($f) === 'index.php') continue;
        if (@filemtime($f) >= time() - AZ_MEM_DAYS * 86400) { $n++; $bytes += (int) @filesize($f); }
    }
    return ['visitors' => $n, 'kb' => round($bytes / 1024, 1), 'days' => AZ_MEM_DAYS];
}
