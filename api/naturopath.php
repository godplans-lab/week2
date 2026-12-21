<?php
/**
 * Andaluz AI – Naturopath agent endpoint.
 * Same engine as the Chemist (chemist.php), with the Naturopath's own instructions,
 * built from the client's Master Blueprint and additional research areas.
 */
// Switched off in the administrator window: the card stays on the website and visitors get the maintenance message.
require_once __DIR__ . '/lib-store.php';
$azAgentsN = az_agents();
if (isset($azAgentsN['naturopath']) && empty($azAgentsN['naturopath']['enabled'])) {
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
$AGENT_PROMPT = 'naturopath-prompt.md';
$AGENT_NAME   = 'Naturopath';
require __DIR__ . '/chemist.php';
