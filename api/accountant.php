<?php
/**
 * Andaluz AI – Accountant agent endpoint.
 * Same engine as the Chemist (chemist.php), with the Global Accounting Agent's instructions.
 */
$AGENT_PROMPT = 'global-accounting-agent-prompt.md';
$AGENT_NAME   = 'Accountant';
require __DIR__ . '/chemist.php';
