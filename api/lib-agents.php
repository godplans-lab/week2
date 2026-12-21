<?php
/**
 * Andaluz AI – agent management used by BOTH the administrator dashboard (admin-api.php) and the
 * God Plan Team Leader chat (admin-agent.php), so every change made in one appears in the other at once.
 * An agent = its instructions file "<key>-prompt.md" (+ optional "<key>-lite-prompt.md") and its settings
 * in private/agents.php. Agents do not run in the background: they answer when someone chats with them.
 */
require_once __DIR__ . '/lib-store.php';

const AZ_PROTECTED = ['assistant']; // the God Plan Team Leader runs the administrator chat; every other agent can be deleted

function az_agent_key_from_name($name) {
    $ascii = function_exists('iconv') ? (@iconv('UTF-8', 'ASCII//TRANSLIT', $name) ?: $name) : $name;
    return trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($ascii)), '-');
}

// Finds an agent by key, name or label (case-insensitive), so "God Plan", "god-plan" and "God plan" all work.
function az_find_agent($ref) {
    $agents = az_agents();
    $ref = trim((string) $ref);
    if (isset($agents[$ref])) return $agents[$ref];
    $low = mb_strtolower($ref);
    foreach ($agents as $a) {
        if (mb_strtolower($a['name']) === $low || mb_strtolower($a['label']) === $low || $a['key'] === az_agent_key_from_name($ref)) return $a;
    }
    return null;
}

function az_agent_public($a) {
    return ['key' => $a['key'], 'name' => $a['label'], 'enabled' => $a['enabled'], 'in_assistant' => $a['routed'],
        'protected' => in_array($a['key'], AZ_PROTECTED, true), 'created' => $a['created'] ? date('Y-m-d H:i', $a['created']) : null];
}

function az_backup_file($file) {
    if (!is_file($file)) return;
    $dir = az_private_dir('backups');
    @copy($file, $dir . '/' . basename($file) . '.' . time() . '.bak');
    $old = glob($dir . '/' . basename($file) . '.*.bak') ?: [];
    rsort($old);
    foreach (array_slice($old, 30) as $o) @unlink($o);
}

function az_agent_create($name, $text) {
    $name = trim((string) $name);
    $key = az_agent_key_from_name($name);
    $text = (string) $text;
    if ($name === '' || mb_strlen($name) > 40 || !preg_match('/^[a-z0-9-]{2,30}$/', $key)) return [false, 'Please give the agent a short name (letters and numbers).'];
    if (isset(az_agents()[$key])) return [false, 'An agent with this name already exists.'];
    if (mb_strlen(trim($text)) < 20) return [false, 'The agent needs instructions (at least a few sentences).'];
    if (strlen($text) > 200000) return [false, 'The instructions are too long.'];
    if (@file_put_contents(__DIR__ . '/' . $key . '-prompt.md', $text, LOCK_EX) === false) return [false, 'Could not save the agent file.'];
    az_update('agents', function ($st) use ($key, $name) { $st[$key] = ['name' => $name, 'label' => $name, 'enabled' => true, 'created' => time()]; return $st; });
    return [true, $key];
}

function az_agent_delete($ref) {
    $a = az_find_agent($ref);
    if (!$a) return [false, 'Agent not found.'];
    if (in_array($a['key'], AZ_PROTECTED, true)) return [false, $a['label'] . ' cannot be deleted: the homepage needs it. You can pause it instead.'];
    $dir = az_private_dir('deleted');
    foreach (array_filter([$a['prompt'], $a['lite'], is_file(__DIR__ . '/' . $a['key'] . '-knowledge.md') ? $a['key'] . '-knowledge.md' : null]) as $f) {
        $src = __DIR__ . '/' . basename($f);
        if (is_file($src) && !@rename($src, $dir . '/' . basename($f) . '.' . time())) return [false, 'Could not remove the agent file.'];
    }
    az_update('agents', function ($st) use ($a) { unset($st[$a['key']]); return $st; });
    return [true, $a['label']];
}

function az_agent_rename($ref, $newName) {
    $a = az_find_agent($ref);
    $newName = trim((string) $newName);
    if (!$a) return [false, 'Agent not found.'];
    if ($newName === '' || mb_strlen($newName) > 40) return [false, 'Please give a name of up to 40 characters.'];
    az_update('agents', function ($st) use ($a, $newName) { $st[$a['key']]['name'] = $newName; $st[$a['key']]['label'] = $newName; return $st; });
    return [true, $newName];
}

function az_agent_set($ref, $field, $value) {
    $a = az_find_agent($ref);
    if (!$a) return [false, 'Agent not found.'];
    if (!in_array($field, ['enabled', 'routed'], true)) return [false, 'Unknown setting.'];
    if ($field === 'routed' && $a['key'] === 'assistant') return [false, 'The Team Leader is always part of the assistant.'];
    az_update('agents', function ($st) use ($a, $field, $value) { $st[$a['key']][$field] = (bool) $value; return $st; });
    return [true, $a['label']];
}

function az_agent_prompt_file($a, $which = 'main') {
    $f = $which === 'lite' ? $a['lite'] : $a['prompt'];
    return $f ? __DIR__ . '/' . basename($f) : null;
}

function az_agent_save_prompt($ref, $text, $which = 'main') {
    $a = az_find_agent($ref);
    if (!$a) return [false, 'Agent not found.'];
    $f = az_agent_prompt_file($a, $which);
    if (!$f) return [false, 'This agent has no short instructions file.'];
    if (mb_strlen(trim($text)) < 20) return [false, 'The instructions cannot be empty.'];
    if (strlen($text) > 300000) return [false, 'The instructions are too long.'];
    az_backup_file($f);
    $tmp = $f . '.tmp';
    if (@file_put_contents($tmp, $text, LOCK_EX) === false || !@rename($tmp, $f)) return [false, 'Could not save the file.'];
    clearstatcache();
    return [true, $a['label']];
}

function az_rules_save($text) {
    $text = trim((string) $text);
    if (mb_strlen($text) > 6000) return [false, 'Please keep the administrator rules under 6,000 characters.'];
    $old = az_get('rules');
    if (!empty($old['text'])) { $h = az_get('rules-history'); $h[] = $old; az_put('rules-history', array_slice($h, -30)); }
    az_put('rules', ['text' => $text, 'updated' => time()]);
    return [true, 'saved'];
}

// ---- Connection checks: is each key valid and answering? (quick, no social posts are bought) ----
function az_http_json($url, $headers = [], $timeout = 12) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => $timeout, CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_HTTPHEADER => array_merge(['Accept: application/json', 'User-Agent: AndaluzAI/1.0'], $headers)]);
    $body = curl_exec($ch);
    $st = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return [$st, json_decode((string) $body, true)];
}
function az_test_connections() {
    $config = require __DIR__ . '/config.php';
    $out = [];
    $groq = $config['groq_api_key'] ?? '';
    if ($groq) { [$st] = az_http_json('https://api.groq.com/openai/v1/models', ['Authorization: Bearer ' . $groq]);
        $out['AI models'] = $st === 200 ? ['ok' => true, 'info' => 'connected'] : ['ok' => false, 'info' => 'answer ' . $st]; }
    $apify = az_setting('apify_token', $config['apify_token'] ?? '');
    if ($apify === '') $out['Social media reader (Apify)'] = ['ok' => false, 'info' => 'no Apify token yet'];
    else {
        [$st, $j] = az_http_json('https://api.apify.com/v2/users/me', ['Authorization: Bearer ' . $apify]);
        $info = $st === 200 ? 'connected as ' . ($j['data']['username'] ?? '?') . ', plan ' . ($j['data']['plan']['id'] ?? '?') : 'answer ' . $st . ' (token wrong or expired)';
        if ($st === 200) {
            [$s2, $u] = az_http_json('https://api.apify.com/v2/users/me/limits', ['Authorization: Bearer ' . $apify]);
            if ($s2 === 200 && isset($u['data']['current']['monthlyUsageUsd'])) {
                $info .= sprintf(', used $%.2f of $%.2f this month', $u['data']['current']['monthlyUsageUsd'], $u['data']['limits']['maxMonthlyUsageUsd'] ?? 0);
            }
        }
        $out['Social media reader (Apify)'] = ['ok' => $st === 200, 'info' => $info];
    }
    $yt = az_setting('youtube_key', $config['youtube_api_key'] ?? '');
    if ($yt === '') $out['YouTube comments'] = ['ok' => false, 'info' => 'no YouTube key yet (videos are still read without it)'];
    else { [$st] = az_http_json('https://www.googleapis.com/youtube/v3/videos?part=id&id=jNQXAC9IVRw&key=' . rawurlencode($yt));
        $out['YouTube comments'] = ['ok' => $st === 200, 'info' => $st === 200 ? 'connected' : 'answer ' . $st . ' (key wrong or API not enabled)']; }
    $gh = az_setting('github_token', $config['github_token'] ?? '');
    [$st, $j] = az_http_json('https://api.github.com/rate_limit', $gh ? ['Authorization: Bearer ' . $gh] : []);
    $out['GitHub'] = ['ok' => $st === 200, 'info' => $st === 200 ? ($gh ? 'connected with token' : 'connected without token (limited searches)') . ', searches left this minute: ' . ($j['resources']['search']['remaining'] ?? '?') : 'answer ' . $st];
    $vt = az_setting('virustotal_key', '');
    $out['VirusTotal'] = $vt === '' ? ['ok' => false, 'info' => 'not set (optional – the other security checks still run)']
        : (function () use ($vt) { [$st] = az_http_json('https://www.virustotal.com/api/v3/files/275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f', ['x-apikey: ' . $vt]);
            return ['ok' => in_array($st, [200, 404], true), 'info' => in_array($st, [200, 404], true) ? 'connected' : 'answer ' . $st]; })();
    return $out;
}

// ---- Knowledge base of an agent: <key>-knowledge.md, one "## Title" section per topic (read by chemist.php) ----
function az_kb_file($a) { return __DIR__ . '/' . $a['key'] . '-knowledge.md'; }
function az_kb_sections($a) {
    $f = az_kb_file($a);
    if (!is_file($f)) return [];
    $out = [];
    foreach (preg_split('/^(?=## )/m', (string) file_get_contents($f)) as $sec) {
        if (strpos($sec, '## ') !== 0) continue;
        $out[trim(substr(strtok($sec, "\n"), 3))] = rtrim($sec) . "\n";
    }
    return $out;
}
function az_kb_save_section($ref, $title, $text) {
    $a = az_find_agent($ref);
    $title = trim(preg_replace('/\s+/', ' ', str_replace('#', '', (string) $title)));
    $text = trim((string) $text);
    if (!$a) return [false, 'Agent not found.'];
    if ($title === '' || mb_strlen($title) > 120) return [false, 'Give the topic a short title.'];
    if (mb_strlen($text) < 40) return [false, 'The knowledge text is too short.'];
    if (mb_strlen($text) > 20000) return [false, 'One topic can hold up to 20,000 characters; split it into several topics.'];
    $f = az_kb_file($a);
    $intro = '';
    if (is_file($f)) { $all = (string) file_get_contents($f); $p = strpos($all, "\n## "); $intro = strpos($all, '## ') === 0 ? '' : ($p === false ? $all : substr($all, 0, $p + 1)); }
    else $intro = '# Knowledge base of ' . $a['label'] . "\nResearched information this agent uses as its main reference. Each section is one topic.\n";
    $secs = az_kb_sections($a);
    $text = preg_replace('/^#{1,2} /m', '### ', $text);
    $secs[$title] = '## ' . $title . "\nUpdated: " . date('Y-m-d') . "\n" . $text . "\n";
    if (strlen(implode("\n", $secs)) > 600000) return [false, 'The knowledge base is full (600,000 characters).'];
    az_backup_file($f);
    if (@file_put_contents($f, rtrim($intro) . "\n\n" . implode("\n", $secs), LOCK_EX) === false) return [false, 'Could not save the knowledge base.'];
    return [true, $a['label']];
}
function az_kb_delete_section($ref, $title) {
    $a = az_find_agent($ref);
    if (!$a) return [false, 'Agent not found.'];
    $secs = az_kb_sections($a);
    if (!isset($secs[$title])) return [false, 'No topic with this title.'];
    unset($secs[$title]);
    $f = az_kb_file($a);
    $all = (string) file_get_contents($f);
    $p = strpos($all, "\n## ");
    $intro = $p === false ? '' : substr($all, 0, $p + 1);
    az_backup_file($f);
    file_put_contents($f, rtrim($intro) . "\n\n" . implode("\n", $secs), LOCK_EX);
    return [true, $a['label']];
}

// ---- Web research for the Team Leader (Tavily search + reading one public page) ----
function az_web_search($query) {
    $config = require __DIR__ . '/config.php';
    $key = trim($config['tavily_api_key'] ?? '');
    if ($key === '') return ['ok' => false, 'error' => 'No web search key configured.'];
    $ch = curl_init('https://api.tavily.com/search');
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 25,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $key],
        CURLOPT_POSTFIELDS => json_encode(['query' => mb_substr((string) $query, 0, 380), 'search_depth' => 'advanced', 'max_results' => 6])]);
    $j = json_decode((string) curl_exec($ch), true);
    $st = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($st !== 200 || empty($j['results'])) return ['ok' => false, 'error' => 'Web search failed (answer ' . $st . ').'];
    return ['ok' => true, 'results' => array_map(fn($r) => ['title' => $r['title'] ?? '', 'url' => $r['url'] ?? '',
        'text' => mb_substr(trim(preg_replace('/\s+/u', ' ', $r['content'] ?? '')), 0, 700)], array_slice($j['results'], 0, 6))];
}
function az_read_page($url) {
    $url = trim((string) $url);
    if (!preg_match('#^https?://[^/\s]+#i', $url)) return ['ok' => false, 'error' => 'Not a web address.'];
    $host = parse_url($url, PHP_URL_HOST);
    $ip = gethostbyname($host);
    if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) return ['ok' => false, 'error' => 'This address cannot be opened.'];
    $ch = curl_init($url);
    $size = 0; $buf = '';
    curl_setopt_array($ch, [CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 4, CURLOPT_TIMEOUT => 20, CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS, CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
        CURLOPT_HTTPHEADER => ['User-Agent: Mozilla/5.0 (compatible; AndaluzAI-Research/1.0)', 'Accept-Language: en'],
        CURLOPT_WRITEFUNCTION => function ($c, $d) use (&$buf, &$size) { $size += strlen($d); if ($size > 3000000) return 0; $buf .= $d; return strlen($d); }]);
    curl_exec($ch);
    $st = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($st !== 200 || $buf === '') return ['ok' => false, 'error' => 'The page could not be read (answer ' . $st . '). Try another page or use web_search.'];
    $buf = preg_replace('#<(script|style|noscript|svg|nav|footer|header)\b[\s\S]*?</\1>#i', ' ', $buf);
    $buf = preg_replace('#<(br|p|div|li|h[1-6]|tr)\b[^>]*>#i', "\n", $buf);
    $text = html_entity_decode(strip_tags($buf), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $text = trim(preg_replace("/\n\s*\n+/", "\n", preg_replace('/[ \t]+/', ' ', $text)));
    if (mb_strlen($text) < 200) return ['ok' => false, 'error' => 'The page shows almost no text (it may need a browser). Use web_search instead.'];
    return ['ok' => true, 'url' => $url, 'characters' => mb_strlen($text), 'text' => mb_substr($text, 0, 6000) . (mb_strlen($text) > 6000 ? "\n[... page continues]" : '')];
}

// ---- Agent cards on the homepage and the Agents page (admin window → Agents → Agents on the website) ----
// The website shows the same agents as the administrator's agent list: every agent appears automatically (except the
// God Plan Team Leader), a deleted agent disappears, a paused agent is hidden. The administrator can move, rename and
// re-describe every card, give it a picture, or hide it from the website. The Naturopath card ("o:naturopath") is the
// agent "naturopath" with its own card in index.html / agents.html; its name is that agent's name.
// Names, categories and descriptions are translated into every site language automatically (cached, see az_page_i18n).
const AZ_PAGE_ORIGINALS = [
    'o:naturopath' => ['name' => 'Naturopath', 'agent' => 'naturopath'],
];
const AZ_PAGE_LANGS = ['en', 'pt', 'es', 'fr', 'de', 'it'];

function az_page_cards($publicOnly = false) {
    $agents = az_agents();
    $st = az_get('agents');
    $lay = az_get('page-layout');
    $all = [];
    foreach (AZ_PAGE_ORIGINALS as $id => $o) {
        if ($o['agent'] && !isset($agents[$o['agent']])) continue;
        $c = $lay['cards'][$id] ?? [];
        $lbl = $o['agent'] ? trim((string) $agents[$o['agent']]['label']) : '';
        $name = ($lbl === '' || $lbl === $o['name']) ? '' : $lbl;
        $on = $o['agent'] ? (bool) $agents[$o['agent']]['enabled'] : true;
        $hidden = !empty($c['hidden']);
        if ($publicOnly && $hidden) continue; // a switched-off agent stays on the website; its chat shows the maintenance message
        $all[$id] = ['id' => $id, 'original' => true, 'default' => $o['name'], 'agent' => $o['agent'], 'name' => $name, 'enabled' => $on, 'hidden' => $hidden,
            'label' => (string) ($c['label'] ?? ''), 'description' => (string) ($c['description'] ?? ''), 'image' => (string) ($c['image'] ?? ''), 'added' => 0, 'seo' => array_values((array) ($c['keywords'] ?? []))];
    }
    $added = [];
    foreach ($agents as $a) {
        $k = $a['key'];
        if ($k === 'assistant' || isset($all['o:' . $k]) || isset(AZ_PAGE_ORIGINALS['o:' . $k])) continue;
        $p = $st[$k]['page'] ?? [];
        $hidden = !empty($p['hidden']);
        if ($publicOnly && $hidden) continue; // a switched-off agent stays on the website; its chat shows the maintenance message
        $added[$k] = ['id' => $k, 'original' => false, 'agent' => $k, 'enabled' => (bool) $a['enabled'], 'hidden' => $hidden,
            'name' => (string) $a['label'], 'label' => (string) ($p['label'] ?? ''), 'description' => (string) ($p['description'] ?? ''),
            'image' => (string) ($p['image'] ?? ''), 'added' => (int) ($p['added'] ?? ($a['created'] ?: 0)), 'seo' => array_values((array) ($p['keywords'] ?? []))];
    }
    uasort($added, function ($x, $y) { return $x['added'] <=> $y['added']; });
    $all += $added;
    $out = [];
    foreach ((array) ($lay['order'] ?? []) as $id) if (is_string($id) && isset($all[$id])) { $out[] = $all[$id]; unset($all[$id]); }
    foreach ($all as $c) $out[] = $c;
    return $out;
}

// Translations of the administrator's own texts (name, category, description) into en/pt/es/fr/de/it, plus search
// keywords in all six languages. One AI call for all new or changed cards; the result is cached until the text changes.
function az_page_i18n(array $cards) {
    $cache = az_get('page-i18n');
    $need = [];
    foreach ($cards as $i => $c) {
        $src = array_filter(['name' => $c['name'], 'label' => $c['label'], 'description' => $c['description']], 'strlen');
        if (!$src) continue;
        $h = md5(json_encode($src, JSON_UNESCAPED_UNICODE));
        $cards[$i]['i18n_hash'] = $h;
        if (isset($cache['items'][$h])) { $cards[$i]['i18n'] = $cache['items'][$h]['t']; $cards[$i]['keywords'] = $cache['items'][$h]['k']; }
        else $need[$h] = $src + ['agent' => $c['agent'] ?: $c['id']];
    }
    if (!$need || (int) ($cache['fail'] ?? 0) > time() - 300) return $cards;
    $config = require __DIR__ . '/config.php';
    $key = $config['groq_api_key'] ?? '';
    if ($key === '') return $cards;
    $items = [];
    foreach (array_slice($need, 0, 8, true) as $h => $src) {
        $ag = az_agents()[$src['agent']] ?? null;
        $about = $ag && $ag['prompt'] ? mb_substr(trim(preg_replace('/\s+/u', ' ', (string) @file_get_contents(__DIR__ . '/' . basename($ag['prompt'])))), 0, 500) : '';
        unset($src['agent']);
        $items[] = ['id' => $h, 'texts' => $src, 'about' => $about];
    }
    $sys = 'You translate the texts of AI-agent cards for a website in English, Portuguese (Portugal), Spanish, French, German and Italian. '
        . 'For every item return the texts in all six languages: en, pt, es, fr, de, it. Translate titles naturally so a visitor understands them; '
        . 'keep brand names and names that are clearly proper names as they are. Keep the meaning, length and tone; never add information. '
        . 'Also return "keywords": 15-30 short lowercase search words (no punctuation) in all six languages about what the agent does, using the texts and the "about" note. '
        . 'Answer only with JSON: {"items":[{"id":"...","en":{"name":"...","label":"...","description":"..."},"pt":{...},"es":{...},"fr":{...},"de":{...},"it":{...},"keywords":"..."}]}. '
        . 'Include only the fields (name, label, description) that the item has.';
    $ch = curl_init($config['api_url'] ?? 'https://api.groq.com/openai/v1/chat/completions');
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 25, CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $key],
        CURLOPT_POSTFIELDS => json_encode(['model' => $config['text_model'] ?? 'openai/gpt-oss-120b', 'temperature' => 0.2, 'max_tokens' => 4000,
            'response_format' => ['type' => 'json_object'],
            'messages' => [['role' => 'system', 'content' => $sys], ['role' => 'user', 'content' => json_encode(['items' => $items], JSON_UNESCAPED_UNICODE)]]], JSON_UNESCAPED_UNICODE)]);
    $body = curl_exec($ch);
    $st = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $j = json_decode((string) $body, true);
    $res = json_decode((string) ($j['choices'][0]['message']['content'] ?? ''), true);
    if ($st !== 200 || !is_array($res['items'] ?? null)) {
        error_log('Card translation failed: ' . $st . ' ' . substr((string) $body, 0, 200));
        az_update('page-i18n', function ($s) { $s['fail'] = time(); return $s; });
        return $cards;
    }
    $new = [];
    foreach ($res['items'] as $it) {
        $h = (string) ($it['id'] ?? '');
        if (!isset($need[$h])) continue;
        $t = [];
        foreach (AZ_PAGE_LANGS as $l) foreach (['name', 'label', 'description'] as $f) {
            if (!isset($need[$h][$f])) continue;
            $v = trim((string) ($it[$l][$f] ?? ''));
            $t[$l][$f] = $v !== '' ? mb_substr($v, 0, $f === 'description' ? 300 : 60) : $need[$h][$f];
        }
        $k = mb_substr(trim(preg_replace('/[^\p{L}\p{N}\s-]+/u', ' ', mb_strtolower((string) ($it['keywords'] ?? '')))), 0, 800);
        $new[$h] = ['t' => $t, 'k' => $k];
    }
    $keep = array_flip(array_filter(array_column($cards, 'i18n_hash')));
    az_update('page-i18n', function ($s) use ($new, $keep) {
        $items = array_intersect_key((array) ($s['items'] ?? []), $keep) + $new;
        return ['items' => $items, 'fail' => 0];
    });
    foreach ($cards as $i => $c) if (isset($c['i18n_hash'], $new[$c['i18n_hash']])) { $cards[$i]['i18n'] = $new[$c['i18n_hash']]['t']; $cards[$i]['keywords'] = $new[$c['i18n_hash']]['k']; }
    return $cards;
}

// Saves an uploaded picture (data URL) as images/agents/<base>.jpg, max 900 px wide. Returns [true, path] or [false, error].
function az_page_image($data, $base) {
    if (!preg_match('#^data:image/(png|jpe?g|webp);base64,([A-Za-z0-9+/=]+)$#', (string) $data, $mm)) return [false, 'The picture must be a JPG, PNG or WebP image.'];
    $bin = base64_decode($mm[2], true);
    if ($bin === false || strlen($bin) > 6 * 1024 * 1024) return [false, 'The picture is too large (max 6 MB).'];
    $info = @getimagesizefromstring($bin);
    $src = ($info && $info[0] > 0 && $info[1] > 0 && $info[0] * $info[1] <= 40000000) ? @imagecreatefromstring($bin) : false;
    if (!$src) return [false, 'This picture could not be read. Please try another one.'];
    $w = imagesx($src); $h = imagesy($src);
    $nw = min($w, 900); $nh = max(1, (int) round($h * $nw / $w));
    $im = imagecreatetruecolor($nw, $nh);
    imagefill($im, 0, 0, imagecolorallocate($im, 255, 255, 255));
    imagecopyresampled($im, $src, 0, 0, 0, 0, $nw, $nh, $w, $h);
    imagedestroy($src);
    $dir = dirname(__DIR__) . '/images/agents';
    if (!is_dir($dir)) @mkdir($dir, 0755, true);
    $base = preg_replace('/[^a-z0-9-]+/', '-', strtolower($base));
    $ok = @imagejpeg($im, $dir . '/' . $base . '.jpg', 86);
    imagedestroy($im);
    if (!$ok) return [false, 'Could not save the picture.'];
    return [true, 'images/agents/' . $base . '.jpg?v=' . time()];
}

// Edits one card. $id = "o:naturopath" or an agent key. Returns [true, name] or [false, error].
function az_page_save($id, $in) {
    $clean = function ($v) { return trim(preg_replace('/\s+/u', ' ', (string) $v)); };
    $name = $clean($in['name'] ?? ''); $label = $clean($in['label'] ?? ''); $desc = $clean($in['description'] ?? '');
    $data = (string) ($in['image'] ?? '');
    $reset = !empty($in['reset']);
    $kw = null;   // SEO keywords: null = keep the saved ones
    if (isset($in['keywords'])) { $kw = []; foreach (preg_split('/[,;\n]+/u', (string) $in['keywords']) as $k) { $k = trim(preg_replace('/\s+/u', ' ', $k)); if ($k !== '' && count($kw) < 8) $kw[] = mb_substr($k, 0, 40); } }
    if (mb_strlen($name) > 40) return [false, 'Please keep the name under 40 characters.'];
    if (mb_strlen($label) > 40) return [false, 'Please keep the category under 40 characters.'];
    if (mb_strlen($desc) > 220) return [false, 'Please keep the description under 220 characters.'];
    $id = (string) $id;
    if (isset(AZ_PAGE_ORIGINALS['o:' . $id])) $id = 'o:' . $id;   // the Naturopath agent has its own card
    if (isset(AZ_PAGE_ORIGINALS[$id])) {
        $o = AZ_PAGE_ORIGINALS[$id];
        $old = az_get('page-layout')['cards'][$id] ?? [];
        $img = $reset ? '' : (string) ($old['image'] ?? '');
        if ($data !== '' && !$reset) { [$ok, $r] = az_page_image($data, 'card-' . substr(md5($id), 0, 8)); if (!$ok) return [false, $r]; $img = $r; }
        if ($reset) { $name = ''; $label = ''; $desc = ''; }
        [$ok, $r] = az_agent_rename($o['agent'], $name === '' ? $o['name'] : $name);   // same name in the administrator window
        if (!$ok) return [false, $r];
        az_update('page-layout', function ($s) use ($id, $label, $desc, $img, $old, $kw, $reset) {
            $s['cards'][$id] = array_filter(['label' => $label, 'description' => $desc, 'image' => $img, 'hidden' => !empty($old['hidden']),
                'keywords' => $reset ? [] : ($kw === null ? ($old['keywords'] ?? []) : $kw)]);
            return $s;
        });
        return [true, $name !== '' ? $name : $o['name']];
    }
    $agents = az_agents();
    if (!isset($agents[$id])) return [false, 'Agent not found.'];
    if ($id === 'assistant') return [false, 'The God Plan Team Leader is only for the administrator.'];
    if ($name === '') return [false, 'Please give the agent a name (up to 40 characters).'];
    $page = az_get('agents')[$id]['page'] ?? [];
    $img = (string) ($page['image'] ?? '');
    if ($data !== '') { [$ok, $r] = az_page_image($data, $id); if (!$ok) return [false, $r]; $img = $r; }
    if ($name !== $agents[$id]['label']) { [$ok, $r] = az_agent_rename($id, $name); if (!$ok) return [false, $r]; }
    az_update('agents', function ($s) use ($id, $label, $desc, $img, $page, $kw) {
        $s[$id]['page'] = array_filter(['description' => $desc, 'label' => $label, 'image' => $img, 'added' => (int) ($page['added'] ?? time()), 'hidden' => !empty($page['hidden']),
            'keywords' => $kw === null ? ($page['keywords'] ?? []) : $kw]);
        return $s;
    });
    return [true, $name];
}

// Shows or hides one card on the website (the agent itself stays in the administrator window).
function az_page_hide($id, $hide) {
    $id = (string) $id;
    if (isset(AZ_PAGE_ORIGINALS['o:' . $id])) $id = 'o:' . $id;
    if (isset(AZ_PAGE_ORIGINALS[$id])) {
        az_update('page-layout', function ($s) use ($id, $hide) { $s['cards'][$id]['hidden'] = (bool) $hide; return $s; });
        return [true, AZ_PAGE_ORIGINALS[$id]['name']];
    }
    $a = az_agents()[$id] ?? null;
    if (!$a || $id === 'assistant') return [false, 'Agent not found.'];
    az_update('agents', function ($s) use ($id, $hide) { $s[$id]['page']['hidden'] = (bool) $hide; if (empty($s[$id]['page']['added'])) $s[$id]['page']['added'] = time(); return $s; });
    return [true, $a['label']];
}

function az_page_order($ids) {
    $known = array_column(az_page_cards(), 'id');
    $order = [];
    foreach ((array) $ids as $id) if (is_string($id) && in_array($id, $known, true) && !in_array($id, $order, true)) $order[] = $id;
    foreach ($known as $id) if (!in_array($id, $order, true)) $order[] = $id;
    az_update('page-layout', function ($s) use ($order) { $s['order'] = $order; return $s; });
    return $order;
}

// ---- One-step agent creation: name + picture + ONE document (admin window → Agents → "Create a new agent") ----
// The document is the agent's complete guideline (who it is, how it behaves, which instructions it follows, how it
// responds and how it handles each situation); it becomes the agent's instructions, so no fine-tuning is needed.
// The website card (category, short description, 4 SEO keywords) is written automatically, in English.
function az_llm_json($system, $user, $maxTokens = 1200) {
    $config = require __DIR__ . '/config.php';
    $key = $config['groq_api_key'] ?? '';
    if ($key === '') return null;
    $ch = curl_init($config['api_url'] ?? 'https://api.groq.com/openai/v1/chat/completions');
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 40, CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $key],
        CURLOPT_POSTFIELDS => json_encode(['model' => $config['text_model'] ?? 'openai/gpt-oss-120b', 'temperature' => 0.2, 'max_tokens' => $maxTokens,
            'response_format' => ['type' => 'json_object'],
            'messages' => [['role' => 'system', 'content' => $system], ['role' => 'user', 'content' => $user]]], JSON_UNESCAPED_UNICODE)]);
    $body = curl_exec($ch);
    $st = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $j = json_decode((string) $body, true);
    $out = json_decode((string) ($j['choices'][0]['message']['content'] ?? ''), true);
    if ($st !== 200 || !is_array($out)) { error_log('az_llm_json failed: ' . $st . ' ' . substr((string) $body, 0, 200)); return null; }
    return $out;
}

// English website profile of an agent: category, short description (2-3 sentences) and 4 SEO keywords.
function az_agent_profile($name, $instructions) {
    $p = az_llm_json('You write the public profile card of an AI agent for a website. Always write in English, whatever the language of the input. '
        . 'Return JSON: {"label": "category in 2-4 words", "description": "what the agent helps with, at most 2-3 short sentences and 220 characters", '
        . '"keywords": ["exactly 4 short SEO keywords"]}. Be accurate to the instructions; never invent features; never mention AI model providers.',
        "Agent name: " . $name . "\n\nAgent instructions (excerpt):\n" . mb_substr((string) $instructions, 0, 8000));
    if (!$p) return null;
    $clean = function ($v, $n) { return mb_substr(trim(preg_replace('/\s+/u', ' ', (string) $v)), 0, $n); };
    $kw = [];
    foreach ((array) ($p['keywords'] ?? []) as $k) { $k = $clean($k, 40); if ($k !== '' && count($kw) < 4) $kw[] = $k; }
    return ['label' => $clean($p['label'] ?? '', 40), 'description' => $clean($p['description'] ?? '', 220), 'keywords' => $kw];
}

// Writes the automatic card of an agent (only fields that are still empty; keywords always refreshed when missing).
function az_agent_autocard($key, $image = '') {
    $a = az_agents()[$key] ?? null;
    if (!$a || $key === 'assistant') return null;
    $text = (string) @file_get_contents(__DIR__ . '/' . basename((string) $a['prompt']));
    $p = az_agent_profile($a['label'], $text);
    az_update('agents', function ($s) use ($key, $p, $image) {
        $page = $s[$key]['page'] ?? [];
        if ($p) {
            if (empty($page['description'])) $page['description'] = $p['description'];
            if (empty($page['label'])) $page['label'] = $p['label'];
            if (empty($page['keywords'])) $page['keywords'] = $p['keywords'];
        }
        if ($image !== '') $page['image'] = $image;
        if (empty($page['added'])) $page['added'] = time();
        $s[$key]['page'] = array_filter($page);
        return $s;
    });
    return $p;
}

function az_agent_doc_prompt($name, $doc) {
    return '# ' . $name . "\n\nThe document below is your complete guideline. It defines who you are, how you behave, which instructions you follow, "
        . "how you respond and how you handle each situation. Follow it in every answer. Reply in the language the user writes in.\n\n---\n\n" . trim((string) $doc) . "\n";
}

// Creates the agent from name + document (+ picture) in one step. Returns [true, key, profile] or [false, error].
function az_agent_build($name, $doc, $image = '') {
    $name = trim(preg_replace('/\s+/u', ' ', (string) $name));
    $doc = str_replace("\r\n", "\n", (string) $doc);
    if ($name === '' || mb_strlen($name) > 40) return [false, 'Please give the agent a name (up to 40 characters).'];
    if (mb_strlen(trim($doc)) < 50) return [false, 'The document is empty or too short (the text could not be read).'];
    if (strlen($doc) > 190000) return [false, 'The document is too long (maximum about 190,000 characters).'];
    if ($image !== '' && !preg_match('#^data:image/(png|jpe?g|webp);base64,#', $image)) return [false, 'The picture must be a JPG, PNG or WebP image.'];
    [$ok, $key] = az_agent_create($name, az_agent_doc_prompt($name, $doc));
    if (!$ok) return [false, $key];
    $img = '';
    if ($image !== '') { [$ok2, $r] = az_page_image($image, $key); if ($ok2) $img = $r; }
    $p = az_agent_autocard($key, $img);
    return [true, $key, $p];
}

// Replaces the guideline document of an existing agent (a backup of the old instructions is kept).
function az_agent_set_document($ref, $doc) {
    $a = az_find_agent($ref);
    if (!$a) return [false, 'Agent not found.'];
    $doc = str_replace("\r\n", "\n", (string) $doc);
    if (mb_strlen(trim($doc)) < 50) return [false, 'The document is empty or too short (the text could not be read).'];
    if (strlen($doc) > 190000) return [false, 'The document is too long (maximum about 190,000 characters).'];
    return az_agent_save_prompt($a['key'], az_agent_doc_prompt($a['label'], $doc));
}
