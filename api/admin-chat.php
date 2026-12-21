<?php
/**
 * Andaluz AI – the administrator's direct chat with any agent (text, voice, photos, video, documents, links).
 * Only a signed-in administrator (password + authenticator code, same-site request, anti-forgery token)
 * gets through; the agent is then told it is talking to the verified administrator.
 * Every agent – not only the God Plan Team Leader – answers with real tools and saved memory (admin-agent.php):
 * missions and research status, the administrator's standing instructions and the conversation are kept on
 * the server. A message with a picture goes to the vision engine (chemist.php) with the same saved memory.
 */
header('X-Robots-Tag: noindex, nofollow');
require __DIR__ . '/lib-admin.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') az_json(['error' => 'Method not allowed'], 405);
az_require_admin();

$agents = az_agents();
$key = (string) ($_GET['agent'] ?? '');
if (!isset($agents[$key])) az_json(['error' => 'Unknown agent.', 'code' => 'error'], 404);
session_write_close();   // the answer can take a while; do not hold the session

define('AZ_ADMIN_VERIFIED', true);
$TL_AGENT = $key;

// Does the newest message carry a picture? Then the vision engine answers (it can look at images).
$azIn = json_decode((string) file_get_contents('php://input'), true) ?: [];
$azMsgs = array_values((array) ($azIn['messages'] ?? []));
$azLast = $azMsgs ? $azMsgs[count($azMsgs) - 1] : [];
$azHasPicture = false;
$azText = '';
if (is_array($azLast['content'] ?? null)) {
    foreach ($azLast['content'] as $p) {
        if (($p['type'] ?? '') === 'image_url') $azHasPicture = true;
        elseif (($p['type'] ?? '') === 'text') $azText .= (string) ($p['text'] ?? '');
    }
} else {
    $azText = (string) ($azLast['content'] ?? '');
}

if ($key === 'assistant' || !$azHasPicture) {
    require __DIR__ . '/admin-agent.php';
    exit;
}

$ADMIN_MODE = true;
$AGENT_PROMPT = $agents[$key]['prompt'];
$AGENT_NAME = $agents[$key]['name'];
$AZ_ADMIN_EXTRA = az_memory_brief($key, false);
register_shutdown_function(function () use ($key, $azText) {
    if (!empty($GLOBALS['AZ_LAST_REPLY'])) @az_chat_log_add($key, trim($azText . ' [picture attached]'), $GLOBALS['AZ_LAST_REPLY']);
});
require __DIR__ . '/chemist.php';
