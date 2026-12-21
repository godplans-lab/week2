<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
  http_response_code(405);
  echo json_encode(['ok' => false, 'message' => 'Method not allowed.']);
  exit;
}

$configFile = __DIR__ . '/mail-config.php';
if (!is_file($configFile)) {
  http_response_code(500);
  echo json_encode([
    'ok' => false,
    'message' => 'Mail is not configured. Copy mail-config.example.php to mail-config.php and set your Hostinger email password.',
  ]);
  exit;
}

$config = require $configFile;

// Only from this site's own contact page (blocks other sites from posting through a visitor's browser).
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && !preg_match('#^https://(www\.)?andaluzai\.com$#i', $origin)) {
  http_response_code(403);
  echo json_encode(['ok' => false, 'message' => 'Forbidden.']);
  exit;
}

// Honeypot — bots fill this; humans never see it
if (!empty($_POST['website'])) {
  echo json_encode(['ok' => true, 'message' => 'Thanks — your message was sent successfully.']);
  exit;
}

$name    = trim((string) ($_POST['name'] ?? ''));
$email   = trim((string) ($_POST['email'] ?? ''));
$subject = trim((string) ($_POST['subject'] ?? ''));
$message = trim((string) ($_POST['message'] ?? ''));

if ($name === '' || $email === '' || $subject === '' || $message === '') {
  http_response_code(422);
  echo json_encode(['ok' => false, 'message' => 'Please fill in all fields.']);
  exit;
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
  http_response_code(422);
  echo json_encode(['ok' => false, 'message' => 'Please enter a valid email address.']);
  exit;
}

// Sensible sizes; no line breaks in the name or subject.
$name = str_replace(["\r", "\n"], ' ', $name);
$subject = str_replace(["\r", "\n"], ' ', $subject);
if (mb_strlen($name) > 100 || strlen($email) > 254 || mb_strlen($subject) > 200 || mb_strlen($message) > 5000) {
  http_response_code(422);
  echo json_encode(['ok' => false, 'message' => 'The message is too long. Please shorten it.']);
  exit;
}

// Flood protection: at most 5 messages per hour and 20 per day from one visitor, and 100 per day in total,
// so the form cannot be used to fill the mailbox or get the email account blocked for spam.
$rlIp = $_SERVER['REMOTE_ADDR'] ?? 'x';
if (filter_var($rlIp, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) && ($b6 = @inet_pton($rlIp)) !== false) $rlIp = bin2hex(substr($b6, 0, 8)) . '::/64';
$rlFile = sys_get_temp_dir() . '/andaluz_contact_' . md5($rlIp);
$allFile = sys_get_temp_dir() . '/andaluz_contact_all_' . date('Ymd');
$now = time();
$hits = is_file($rlFile) ? array_values(array_filter(json_decode((string) @file_get_contents($rlFile), true) ?: [], fn($t) => is_int($t) && $t > $now - 86400)) : [];
$hourHits = count(array_filter($hits, fn($t) => $t > $now - 3600));
$allCount = (int) @file_get_contents($allFile);
if ($hourHits >= 5 || count($hits) >= 20 || $allCount >= 100) {
  http_response_code(429);
  echo json_encode(['ok' => false, 'message' => 'Too many messages were sent. Please try again later.']);
  exit;
}
$hits[] = $now;
@file_put_contents($rlFile, json_encode($hits), LOCK_EX);
@file_put_contents($allFile, (string) ($allCount + 1), LOCK_EX);

$autoload = __DIR__ . '/vendor/autoload.php';
if (!is_file($autoload)) {
  http_response_code(500);
  echo json_encode(['ok' => false, 'message' => 'PHPMailer is missing. Run composer install on the server.']);
  exit;
}

require $autoload;

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception;

$mail = new PHPMailer(true);

try {
  $smtp = $config['smtp'];

  $mail->isSMTP();
  $mail->Host       = $smtp['host'];
  $mail->SMTPAuth   = true;
  $mail->Username   = $smtp['username'];
  $mail->Password   = $smtp['password'];
  $mail->SMTPSecure = $smtp['encryption'] === 'tls'
    ? PHPMailer::ENCRYPTION_STARTTLS
    : PHPMailer::ENCRYPTION_SMTPS;
  $mail->Port       = (int) $smtp['port'];
  $mail->CharSet    = 'UTF-8';

  $mail->setFrom($config['from'], $config['fromName']);
  $mail->addAddress($config['to']);
  $mail->addReplyTo($email, $name);

  $mail->Subject = '[Andaluz] ' . $subject;
  $mail->Body    = "New contact form message\n\n"
    . "Name: {$name}\n"
    . "Email: {$email}\n"
    . "Subject: {$subject}\n\n"
    . "Message:\n{$message}\n";

  $mail->send();

  echo json_encode(['ok' => true, 'message' => 'Thanks — your message was sent successfully.']);
} catch (Exception $e) {
  http_response_code(500);
  echo json_encode([
    'ok' => false,
    'message' => 'Could not send email. Check SMTP settings in mail-config.php.',
  ]);
}
