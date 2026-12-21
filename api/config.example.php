<?php
// Copy this file to config.php and put your Groq key in it.
return [
    'groq_api_key' => 'YOUR_GROQ_API_KEY',
    // Text questions use the text model; photos/videos/scanned documents use the vision model.
    // Each one is the backup for the other.
    'text_model'   => 'openai/gpt-oss-120b',
    'backup_model' => 'openai/gpt-oss-20b',
    'vision_model' => 'qwen/qwen3.8-27b',
    'rate_limit'  => 40,
    'rate_window' => 600,
];
