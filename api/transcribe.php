<?php
/**
 * Andaluz AI – voice input for the chat mic.
 * Receives a short audio recording from the browser and turns it into text
 * with Groq Whisper (understands English, Urdu, Arabic, Spanish and many more).
 */
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
@set_time_limit(170);

function fail($code, $msg) {
    http_response_code($code);
    echo json_encode(['error' => $msg]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail(405, 'Method not allowed');

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && !preg_match('#^https?://(www\.)?andaluzai\.com$#i', $origin)
    && !preg_match('#^http://(localhost|127\.0\.0\.1)(:\d+)?$#', $origin)) {
    fail(403, 'Forbidden');
}

$config = require __DIR__ . '/config.php';
$apiKey = $config['groq_api_key'] ?? '';
if (!$apiKey) fail(500, 'Server is not configured.');

// Per-IP limit: 30 voice messages per 10 minutes
$ip = $_SERVER['REMOTE_ADDR'] ?? 'x';
if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) && ($b = @inet_pton($ip)) !== false) $ip = bin2hex(substr($b, 0, 8)) . '::/64';
$rlFile = sys_get_temp_dir() . '/andaluz_rl_voice_' . md5($ip);
$now = time();
$hits = is_file($rlFile) ? array_filter(json_decode(@file_get_contents($rlFile), true) ?: [], fn($t) => $t > $now - 600) : [];
if (count($hits) >= 30) fail(429, 'Too many voice messages. Please wait a few minutes.');
$hits[] = $now;
@file_put_contents($rlFile, json_encode(array_values($hits)), LOCK_EX);

$f = $_FILES['audio'] ?? null;
if (!$f || $f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) fail(400, 'No audio received.');
if ($f['size'] > 24 * 1024 * 1024) fail(413, 'Recording is too long.');
// Security: the file must really be audio (WebM, Ogg, WAV, MP4/M4A or MP3), whatever its name says.
$head = (string) @file_get_contents($f['tmp_name'], false, null, 0, 16);
$isAudio = strncmp($head, "\x1A\x45\xDF\xA3", 4) === 0 || strncmp($head, 'OggS', 4) === 0
    || (substr($head, 0, 4) === 'RIFF' && substr($head, 8, 4) === 'WAVE') || substr($head, 4, 4) === 'ftyp'
    || strncmp($head, 'ID3', 3) === 0 || strncmp($head, 'fLaC', 4) === 0 || (strlen($head) > 1 && ord($head[0]) === 0xFF && (ord($head[1]) & 0xE0) === 0xE0);
if (!$isAudio) fail(415, 'This is not an audio recording.');

$mime = strtolower($f['type'] ?: 'audio/webm');
$ext = 'webm';
if (strpos($mime, 'video/mp4') !== false) $ext = 'mp4';
elseif (strpos($mime, 'flac') !== false) $ext = 'flac';
elseif (strpos($mime, 'mp4') !== false || strpos($mime, 'm4a') !== false || strpos($mime, 'aac') !== false) $ext = 'm4a';
elseif (strpos($mime, 'ogg') !== false) $ext = 'ogg';
elseif (strpos($mime, 'wav') !== false) $ext = 'wav';
elseif (strpos($mime, 'mpeg') !== false || strpos($mime, 'mp3') !== false) $ext = 'mp3';

$ch = curl_init(($config['api_base'] ?? 'https://api.groq.com/openai/v1') . '/audio/transcriptions');
curl_setopt_array($ch, [
    CURLOPT_POST           => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT        => 150,
    CURLOPT_HTTPHEADER     => ['Authorization: Bearer ' . $apiKey],
    CURLOPT_POSTFIELDS     => [
        'file'            => new CURLFile($f['tmp_name'], $mime, 'voice.' . $ext),
        'model'           => $config['voice_model'] ?? 'whisper-large-v3-turbo',
        'response_format' => 'json',
        'temperature'     => '0',
    ],
]);
$body = curl_exec($ch);
$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

$data = json_decode($body, true);
if ($status !== 200 || !isset($data['text'])) {
    error_log('Chemist voice error: ' . substr((string) $body, 0, 300));
    fail($status === 429 ? 429 : 502, 'Could not understand the recording. Please try again.');
}
echo json_encode(['text' => trim($data['text'])], JSON_UNESCAPED_UNICODE);
