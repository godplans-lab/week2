<?php
/**
 * Andaluz AI – hands a video that the link reader downloaded (TikTok, Instagram, Facebook, X) to the
 * visitor's browser for a few minutes, so the chat can take pictures from it for the agent to look at.
 * Only random one-time names made by link.php work; files are deleted after 20 minutes.
 */
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
$t = (string) ($_GET['t'] ?? '');
$f = __DIR__ . '/private/media/' . $t . '.mp4';
if (!preg_match('/^[a-f0-9]{32}$/', $t) || !is_file($f) || filemtime($f) < time() - 1200) {
    http_response_code(404);
    exit;
}
$fetchSite = $_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin';
if (!in_array($fetchSite, ['same-origin', 'none'], true)) { http_response_code(403); exit; }
header('Content-Type: video/mp4');
header('Content-Length: ' . filesize($f));
header('Content-Disposition: inline; filename="video.mp4"');
readfile($f);
