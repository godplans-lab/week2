<?php
/**
 * Andaluz AI – Personal Assistant: the one chat on the homepage.
 * Each message is sent, behind the scenes, to the expert that fits it best (Naturopath, Chemist, … or the
 * general assistant). The visitor never chooses an agent; the answer always comes from "Andaluz AI".
 * The administrator chooses in the administrator window which experts the assistant may use.
 */
require_once __DIR__ . '/lib-store.php';
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || ($origin !== '' && !preg_match('#^https?://(www\.)?andaluzai\.com$#i', $origin)
    && !preg_match('#^http://(localhost|127\.0\.0\.1)(:\d+)?$#', $origin))) {
    http_response_code(403);
    header('Content-Type: application/json');
    echo '{"error":"Forbidden"}';
    exit;
}

$raw = file_get_contents('php://input');
$in = json_decode((string) $raw, true);

// ---- Global "Server off" / maintenance switch (blocks the home assistant before any Groq/Tavily call) ----
// Signed-in administrators keep full access; only regular visitors are blocked.
$azIsAdmin = false;
if (!empty($_COOKIE['__Host-azadm'])) {
    require_once __DIR__ . '/lib-admin.php';
    $azIsAdmin = az_is_admin();
    @session_write_close();
}
$azMaint = @include __DIR__ . '/private/maintenance.php';
if (!$azIsAdmin && is_array($azMaint) && !empty($azMaint['on'])) {
    $azMsg = !empty($azMaint['message']) ? $azMaint['message'] : 'Andaluz AI is currently offline. Please check back soon.';
    if (!empty($in['stream'])) {
        header('Content-Type: text/event-stream; charset=utf-8');
        header('Cache-Control: no-cache, no-transform');
        header('X-Accel-Buffering: no');
        echo 'event: error' . "\n" . 'data: ' . json_encode(['message' => $azMsg, 'code' => 'paused'], JSON_UNESCAPED_UNICODE) . "\n\n";
    } else {
        http_response_code(503);
        header('Content-Type: application/json');
        echo json_encode(['error' => $azMsg, 'code' => 'paused'], JSON_UNESCAPED_UNICODE);
    }
    exit;
}

// ---- Super Agent switch (administrator window, Agents tab): when it is off, only signed-in administrators can use it ----
$azSuper = @include __DIR__ . '/private/super-agent.php';
if (!$azIsAdmin && is_array($azSuper) && empty($azSuper['on'])) {
    $azMsg = 'The Andaluz AI Super Agent is not available right now. Please choose one of our agents below.';
    if (!empty($in['stream'])) {
        header('Content-Type: text/event-stream; charset=utf-8');
        header('Cache-Control: no-cache, no-transform');
        header('X-Accel-Buffering: no');
        echo 'event: error' . "\n" . 'data: ' . json_encode(['message' => $azMsg, 'code' => 'paused'], JSON_UNESCAPED_UNICODE) . "\n\n";
    } else {
        http_response_code(503);
        header('Content-Type: application/json');
        echo json_encode(['error' => $azMsg, 'code' => 'paused'], JSON_UNESCAPED_UNICODE);
    }
    exit;
}

// ---- Which experts may answer ----
$agents = az_agents();
$experts = [];
foreach ($agents as $k => $a) if ($a['enabled'] && az_routed($k)) $experts[$k] = $a;
if (!isset($experts['assistant']) && isset($agents['assistant'])) $experts['assistant'] = $agents['assistant'];

// ---- The newest user words (attachments' contents are left out) and the expert used last time ----
$texts = [];
foreach (array_reverse(array_slice((array) ($in['messages'] ?? []), -6)) as $m) {
    if (($m['role'] ?? '') !== 'user') continue;
    $c = $m['content'] ?? '';
    $t = is_string($c) ? $c : implode(' ', array_map(fn($p) => $p['text'] ?? '', array_filter((array) $c, 'is_array')));
    $t = preg_replace('/\n\n(Content of (document|file|spreadsheet|presentation) "|\[Analyse the shared).*$/su', ' [shared content]', $t);
    $texts[] = mb_substr(trim($t), 0, 600);
    if (count($texts) >= 3) break;
}
$prev = preg_replace('/[^a-z0-9-]/', '', (string) ($in['expert'] ?? ''));

$pick = az_route($experts, $texts, $prev);
$AGENT_PROMPT = $experts[$pick]['prompt'] ?? 'assistant-prompt.md';
$AGENT_NAME   = $experts[$pick]['name'] ?? 'Assistant';
$ROUTED_FROM_ASSISTANT = true;
// Super Agent: the brain of all agents may recommend the agent on the website that fits the question.
require_once __DIR__ . '/lib-agents.php';
if (function_exists('az_page_cards')) {
    $azNames = [];
    foreach (az_page_cards(true) as $azCard) if (!empty($azCard['name']) && !empty($azCard['enabled'])) $azNames[] = $azCard['name'];
    unset($azCard);
    $GLOBALS['AZ_SUPER_AGENTS'] = implode(', ', array_slice($azNames, 0, 30));
}
require __DIR__ . '/chemist.php';

// Picks the expert: a quick look at keywords first, then (if unclear) a small, fast model decides.
function az_route($experts, $texts, $prev) {
    $keys = array_keys($experts);
    if (count($keys) === 1) return $keys[0];
    $now = mb_strtolower($texts[0] ?? '');
    $rules = [
        'naturopath' => '/\b(health|healthy|heal|healing|sick|ill|illness|disease|pain|ache|headache|stomach|digest|sleep|insomnia|stress|anxiety|depress|tired|fatigue|energy|detox|cleanse|diet|food|eat|eating|nutrition|vitamin|herb|herbal|tea|remedy|remedies|natural|immune|cancer|diabetes|blood pressure|skin|hair|weight|fasting|meditat|frequency|chakra|prayer|emotion|grief|sad|lonely|liver|kidney|colon|parasite|inflammation|flu|fever|cough|allergy|baking soda|saúde|saude|dor|sono|ansiedade|doença|doenca|remédio|remedio|alimenta|desintox|detox|limpeza|fígado|figado|rins|intestin|jejum|chá|cura|curar|câncer|cancro|febre|tosse|gripe|oração|oracao|pele|cabelo|salud|dolor|sueño|enfermedad|hígado|higado|riñ|ayuno|té\b|oración|fiebre|tos\b|piel|santé|douleur|sommeil|désintox|foie|jeûne|tisane|prière|fièvre|toux|maladie|gesundheit|schmerz|schlaf|entgift|leber|fasten|gebet|fieber|husten|krankheit|salute|dolore|sonno|disintoss|fegato|digiuno|preghiera|febbre|tosse|malattia|صحة|سرطان|صحت|بیماری|درد|علاج|دعا|ڈیٹاکس)/u',
        'chemist'    => '/\b(chemi|chemical|molecule|compound|formulation|reaction|ph\b|acid|alkaline|solvent|toxic|toxicity|laboratory|química|químico|chimie|chemie|chimica)/u',
        'lawyer'     => '/\b(law|legal|lawyer|attorney|court|contract|lease|tenant|landlord|divorce|visa|immigration|sue|lawsuit|rights|police|fine\b|tax|inheritance|advogado|lei|tribunal|contrato|abogado|ley|avocat|loi|anwalt|gesetz|avvocato|legge)/u',
    ];
    $hits = [];
    foreach ($rules as $k => $re) if (isset($experts[$k]) && preg_match($re, $now)) $hits[] = $k;
    if (count($hits) === 1) return $hits[0];
    // Short follow-ups ("yes", "and for kids?") stay with the same expert.
    if ($prev !== '' && isset($experts[$prev]) && !$hits && mb_strlen($now) < 80) return $prev;

    // Ask a small model (its own free-plan limit, so it does not slow the answer model down).
    $config = $GLOBALS['config'] ?? (require __DIR__ . '/config.php');
    $list = '';
    foreach ($experts as $k => $a) $list .= '- ' . $k . ': ' . az_expert_desc($k, $a) . "\n";
    $prompt = "Choose the ONE expert that should answer the user's latest message. Experts:\n" . $list
        . ($prev !== '' ? "The previous message was answered by: " . $prev . " (keep it if the user continues the same topic).\n" : '')
        . "Latest user message: " . ($texts[0] ?? '') . "\n"
        . (isset($texts[1]) ? "Earlier user messages: " . implode(' | ', array_slice($texts, 1)) . "\n" : '')
        . 'Reply with only the expert key, nothing else.';
    // Groq's free plan no longer includes the small Llama models, so the router uses gpt-oss-20b (low reasoning)
    // unless config.php names another 'router_model'.
    foreach (array_unique([$config['router_model'] ?? 'openai/gpt-oss-20b', 'openai/gpt-oss-20b']) as $model) {
        $body = ['model' => $model, 'temperature' => 0, 'max_tokens' => strpos($model, 'gpt-oss') !== false ? 400 : 10,
            'messages' => [['role' => 'user', 'content' => $prompt]]];
        if (strpos($model, 'gpt-oss') !== false) $body['reasoning_effort'] = 'low';
        $ch = curl_init($config['api_url'] ?? 'https://api.groq.com/openai/v1/chat/completions');
        curl_setopt_array($ch, [
            CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8, CURLOPT_CONNECTTIMEOUT => 4,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . ($config['groq_api_key'] ?? '')],
            CURLOPT_POSTFIELDS => json_encode($body),
        ]);
        $raw = (string) curl_exec($ch);
        $st = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        $j = json_decode($raw, true);
        $ans = strtolower(trim((string) ($j['choices'][0]['message']['content'] ?? '')));
        foreach ($keys as $k) if ($ans !== '' && preg_match('/(^|[^a-z0-9-])' . preg_quote($k, '/') . '($|[^a-z0-9-])/', $ans)) return $k;
        if ($st !== 200) error_log('Assistant router ' . $model . ' ' . $st . ': ' . substr($raw, 0, 200));
    }
    if ($hits) return $hits[0];
    if ($prev !== '' && isset($experts[$prev])) return $prev;
    return isset($experts['assistant']) ? 'assistant' : $keys[0];
}
function az_expert_desc($key, $a) {
    $known = [
        'naturopath' => 'health, wellness, body, mind and emotions, natural remedies, food, detox, sleep, stress, healing frequencies and music',
        'chemist'    => 'chemistry, chemical products and ingredients, formulations, cosmetics, safety of substances, lab questions',
        'lawyer'     => 'legal questions, contracts, rights, courts, immigration, taxes and official procedures',
        'assistant'  => 'everything else: everyday problems, work, money, business, technology, learning, relationships, planning and general questions',
    ];
    return $known[$key] ?? ('questions about ' . $a['label']);
}
