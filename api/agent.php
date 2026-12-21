<?php
/**
 * Andaluz AI – the agents on the website (homepage + Agents page) = the agents of the administrator's agent list.
 * GET  api/agent.php?list=1        → every visible agent card in the administrator's order, with its name, description,
 *                                    picture, translations (en/pt/es/fr/de/it) and search keywords
 * POST api/agent.php?agent=<key>   → chat with one of these agents (same engine as chemist.php)
 */
require_once __DIR__ . '/lib-store.php';
require_once __DIR__ . '/lib-agents.php';
$azAgents = az_agents();
$azState = az_get('agents');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'GET' && isset($_GET['list'])) {
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: no-cache');
    $cards = [];
    $list = [];
    foreach (az_page_i18n(az_page_cards(true)) as $c) {
        $cards[] = ['id' => $c['id'], 'original' => $c['original'], 'key' => $c['original'] ? substr($c['id'], 2) : $c['id'],
            'name' => $c['name'], 'label' => $c['label'], 'description' => $c['description'], 'image' => $c['image'],
            'i18n' => $c['i18n'] ?? null, 'keywords' => trim(implode(' ', $c['seo'] ?? []) . ' ' . ($c['keywords'] ?? ''))];
        if (!$c['original']) $list[] = ['key' => $c['id'], 'name' => $c['name'], 'description' => $c['description'], 'image' => $c['image']];
    }
    echo json_encode(['agents' => $list, 'cards' => $cards], JSON_UNESCAPED_UNICODE);
    exit;
}

$azKey = (string) ($_GET['agent'] ?? '');
if ($azKey === 'assistant' || !isset($azAgents[$azKey]) || isset(AZ_PAGE_ORIGINALS['o:' . $azKey])
    || !empty($azState[$azKey]['page']['hidden'])) {
    header('Content-Type: application/json; charset=utf-8');
    http_response_code(404);
    echo json_encode(['error' => 'This agent is not available.', 'code' => 'error']);
    exit;
}
// A switched-off agent stays on the website; visitors get the maintenance message (signed-in administrators can still use it).
if (!$azAgents[$azKey]['enabled']) {
    $azIsAdmin = false;
    if (!empty($_COOKIE['__Host-azadm'])) {
        require_once __DIR__ . '/lib-admin.php';
        $azIsAdmin = az_is_admin();
        @session_write_close();
    }
    if (!$azIsAdmin) {
        $azMaint = @include __DIR__ . '/private/maintenance.php';
        $azMsg = (is_array($azMaint) && !empty($azMaint['message'])) ? $azMaint['message'] : 'This agent is currently offline for maintenance. Please check back soon.';
        $azIn = json_decode((string) file_get_contents('php://input'), true);
        if (!empty($azIn['stream'])) {
            header('Content-Type: text/event-stream; charset=utf-8');
            header('Cache-Control: no-cache, no-transform');
            header('X-Accel-Buffering: no');
            echo 'event: error' . "\n" . 'data: ' . json_encode(['message' => $azMsg, 'code' => 'paused'], JSON_UNESCAPED_UNICODE) . "\n\n";
        } else {
            header('Content-Type: application/json; charset=utf-8');
            http_response_code(503);
            echo json_encode(['error' => $azMsg, 'code' => 'paused'], JSON_UNESCAPED_UNICODE);
        }
        exit;
    }
}
$AGENT_PROMPT = $azAgents[$azKey]['prompt'];
$AGENT_NAME = (string) $azAgents[$azKey]['label'];
require __DIR__ . '/chemist.php';
