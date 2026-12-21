<?php
/**
 * Andaluz AI – Scientist agent endpoint.
 * Same engine as the Chemist (chemist.php), with the Matematico agent's instructions.
 */
$AGENT_PROMPT = 'matematico-prompt.md';
$AGENT_NAME   = 'Scientist';
require __DIR__ . '/chemist.php';
