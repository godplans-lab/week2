<?php
/**
 * Andaluz AI – Legal Advocate agent endpoint.
 * Same engine as the Chemist and the Naturopath (chemist.php), with the Legal Advocate's own instructions
 * (lawyer-prompt.md / lawyer-lite-prompt.md). The client's guidelines go into those two files.
 * The homepage card stays "Coming soon"; the chat uses this endpoint only in test mode (?legaltest=1).
 */
$AGENT_PROMPT = 'lawyer-prompt.md';
$AGENT_NAME   = 'Lawyer';
require __DIR__ . '/chemist.php';
