<?php
/**
 * Andaluz AI – the visitor's choice about memory (Task 4).
 * POST {"action":"consent"} → the visitor said "Yes, remember": an anonymous random ID is set in a cookie and their
 *                             conversations, preferences and open tasks are kept on the server for 7 days after
 *                             their last message (lib-memory.php).
 * POST {"action":"forget"}  → "Forget me": everything saved about the visitor is deleted at once and the cookie removed.
 * POST {"action":"status"}  → whether memory is on for this browser.
 */
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
function out($a, $code = 200) { http_response_code($code); echo json_encode($a, JSON_UNESCAPED_UNICODE); exit; }
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') out(['error' => 'Method not allowed'], 405);
// Only our own pages may call this (no other site can switch memory on or off for a visitor).
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin === '' || (!preg_match('#^https://(www\.)?andaluzai\.com$#i', $origin)
    && !preg_match('#^http://(localhost|127\.0\.0\.1)(:\d+)?$#', $origin))) out(['error' => 'Forbidden'], 403);
require_once __DIR__ . '/lib-memory.php';
$in = json_decode((string) file_get_contents('php://input'), true);
$action = is_array($in) ? (string) ($in['action'] ?? '') : '';
$id = az_mem_id();

if ($action === 'consent') {
    if ($id === '') $id = bin2hex(random_bytes(16));
    az_mem_update($id, function ($m) { $m['consent'] = $m['consent'] ?? time(); $m['updated'] = time(); return $m; });
    az_mem_set_cookie($id);
    out(['ok' => true, 'on' => true, 'days' => AZ_MEM_DAYS]);
}
if ($action === 'forget') {
    az_mem_forget($id);
    az_mem_set_cookie('');
    out(['ok' => true, 'on' => false]);
}
if ($action === 'status') {
    $m = $id !== '' ? az_mem_read($id) : null;
    out(['ok' => true, 'on' => $id !== '', 'saved' => $m !== null, 'agents' => $m ? count((array) ($m['agents'] ?? [])) : 0, 'days' => AZ_MEM_DAYS]);
}
out(['error' => 'Unknown action'], 400);
