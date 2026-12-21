<?php
/**
 * Copy this file to mail-config.php and fill in your Hostinger mailbox password.
 * mail-config.php should not be committed if it contains secrets.
 */
return [
  'to'       => 'support@andaluzai.com',
  'from'     => 'support@andaluzai.com',
  'fromName' => 'Andaluz AI Agents',

  // Hostinger SMTP (hPanel → Emails → Email accounts)
  'smtp' => [
    'host'       => 'smtp.hostinger.com',
    'port'       => 465,
    'encryption' => 'ssl', // ssl for 465, tls for 587
    'username'   => 'support@andaluzai.com',
    'password'   => 'YOUR_EMAIL_PASSWORD',
  ],
];
