<?php
/**
 * Andaluz AI – administrator chat with real tools and saved memory (administrator window only).
 * - God Plan Team Leader ($TL_AGENT === 'assistant'): acts on the whole system – creates, renames, edits, pauses or
 *   deletes agents, changes the administrator rules, tests the connections, runs GitHub and research missions.
 * - Every other agent: talks with the administrator with its own instructions and real tools – web research, its
 *   own knowledge base, its missions (status + progress) and the administrator's standing instructions for it.
 * Missions, standing instructions and the conversation are saved on the server (api/private), so a closed or
 * reloaded chat continues where it stopped. The model is told the true result of each action and may never claim more.
 * Included by admin-chat.php only after the administrator session, same-site and anti-forgery checks.
 */
if (!defined('AZ_ADMIN_VERIFIED')) { http_response_code(403); exit; }
require_once __DIR__ . '/lib-agents.php';
require_once __DIR__ . '/lib-github.php';
@set_time_limit(240);

$TL_AGENT = isset($TL_AGENT) && is_string($TL_AGENT) && $TL_AGENT !== '' ? $TL_AGENT : 'assistant';
$IS_TL = $TL_AGENT === 'assistant';
$ME = az_agents()[$TL_AGENT] ?? null;

$config = require __DIR__ . '/config.php';
$GLOBALS['config'] = $config;
$apiKey = $config['groq_api_key'] ?? '';

function tl_emit($event, $data) { echo 'event: ' . $event . "\n" . 'data: ' . json_encode($data, JSON_UNESCAPED_UNICODE) . "\n\n"; @flush(); }
header('Content-Type: text/event-stream; charset=utf-8');
header('Cache-Control: no-cache, no-transform');
header('X-Accel-Buffering: no');
@ini_set('zlib.output_compression', '0');
while (ob_get_level()) ob_end_flush();
ob_implicit_flush(true);
echo ':' . str_repeat(' ', 2048) . "\n\n";
@flush();
if (!$ME && !$IS_TL) { tl_emit('error', ['message' => 'Unknown agent.', 'code' => 'error']); exit; }

// ---- the conversation (attachments' text is kept; pictures are described as present) ----
$in = json_decode((string) file_get_contents('php://input'), true) ?: [];
$msgs = [];
foreach (array_slice((array) ($in['messages'] ?? []), -10) as $m) {
    $role = ($m['role'] ?? '') === 'assistant' ? 'assistant' : 'user';
    $c = $m['content'] ?? '';
    if (is_array($c)) {
        $t = '';
        foreach ($c as $p) { if (($p['type'] ?? '') === 'text') $t .= $p['text'] ?? ''; elseif (($p['type'] ?? '') === 'image_url') $t .= "\n[a picture is attached]"; }
        $c = $t;
    }
    $msgs[] = ['role' => $role, 'content' => mb_substr((string) $c, 0, $role === 'user' ? 6000 : 2500)];
}
if (!$msgs) { tl_emit('error', ['message' => 'Empty message.', 'code' => 'error']); exit; }
$lastUser = '';
for ($i = count($msgs) - 1; $i >= 0; $i--) if ($msgs[$i]['role'] === 'user') { $lastUser = $msgs[$i]['content']; break; }
// A new or reloaded chat continues with the saved conversation.
$msgs = az_chat_context($TL_AGENT, $msgs);
if (tl_model_question($lastUser)) {
    $azAns = tl_model_answer($lastUser);
    @az_chat_log_add($TL_AGENT, $lastUser, $azAns);
    tl_emit('done', ['reply' => $azAns, 'sources' => [], 'searched' => false, 'search_failed' => false, 'agents_changed' => false]);
    exit;
}

// ---- Identity: "which AI / model are you?" always gets the same answer as on the public site (chemist.php):
// Andaluz AI's own system, based on the Qwen 27B model – never OpenAI, Groq, Llama or any other provider. ----
function tl_model_question($t) {
    $t = (string) $t;
    if ($t === '' || mb_strlen($t) > 160) return false;
    $s = ' ' . mb_strtolower(trim(preg_replace('/[^\p{L}\p{N}\s]+/u', ' ', $t))) . ' ';
    foreach ([' chatgpt ', ' gpt ', ' gpt oss ', ' openai ', ' groq ', ' llama ', ' gemini ', ' claude ', ' deepseek ', ' mistral ', ' qwen ',
        ' opencloud ', ' llm ', ' language model ', ' large language model '] as $n) if (mb_strpos($s, $n) !== false) return true;
    if (preg_match('/ماڈل|نموذج|موديل|模型/u', $t)) return true;
    $model = (bool) preg_match('/ (model|modelo|modele|modèle|modell|modello) /u', $s);
    $ai = (bool) preg_match('/ (ai|a i|ia|ki|artificial intelligence|inteligencia artificial|intelligence artificielle) /u', $s);
    $q = (bool) preg_match('/ (which|what|whose|using|use|powered|power|powers|based|run|runs|running|built|behind|made|developed|created|que|qué|cual|cuál|qual|quel|quelle|welches|welche|quale|kaun|kon|konsa) /u', $s)
        || preg_match('/کون|نام|أي|اي/u', $t);
    return ($model && $q) || ($ai && $q && preg_match('/ (you|your|this|tu|tú|usted|vous|tu|du|sie|voi|lei|aap|tum|eres|usas|es|são|est|bist|sei) /u', $s));
}
function tl_model_answer($t) {
    $s = ' ' . mb_strtolower((string) $t) . ' ';
    $m = [
        'en' => "I run on Andaluz AI's own system, based on the Qwen 27B model.",
        'es' => "Funciono con el sistema propio de Andaluz AI, basado en el modelo Qwen 27B.",
        'pt' => "Eu funciono no sistema próprio da Andaluz AI, baseado no modelo Qwen 27B.",
        'fr' => "Je fonctionne sur le système propre d'Andaluz AI, basé sur le modèle Qwen 27B.",
        'de' => "Ich laufe auf dem eigenen System von Andaluz AI, basierend auf dem Qwen-27B-Modell.",
        'it' => "Funziono sul sistema di Andaluz AI, basato sul modello Qwen 27B.",
        'ur' => "میں Andaluz AI کے اپنے سسٹم پر چلتا ہوں، جو Qwen 27B ماڈل پر مبنی ہے۔",
        'ar' => "أعمل على نظام Andaluz AI الخاص، المبني على نموذج Qwen 27B.",
    ];
    if (preg_match('/[\x{0600}-\x{06FF}]/u', $t)) return preg_match('/[ٹڈڑںےہ]/u', $t) ? $m['ur'] : $m['ar'];
    if (preg_match('/ (qué|que|cuál|cual|eres|usas|modelo|estás|funcionas) /u', $s) && !preg_match('/ (você|voce|qual|são) /u', $s)) return $m['es'];
    if (preg_match('/ (você|voce|qual|são|está) /u', $s)) return $m['pt'];
    if (preg_match('/ (quel|quelle|modèle|vous|es-tu|tu es) /u', $s)) return $m['fr'];
    if (preg_match('/ (welches|welche|modell|bist|du|sie) /u', $s)) return $m['de'];
    if (preg_match('/ (quale|modello|sei|usi) /u', $s)) return $m['it'];
    return $m['en'];
}

// ---- what the agent knows and may do ----
$agentList = implode('; ', array_map(fn($a) => $a['label'] . ' [' . $a['key'] . ', ' . ($a['enabled'] ? 'on' : 'paused') . ($a['routed'] ? ', in assistant' : '') . ']', array_values(az_agents())));
$rules = az_admin_rules();
$identity = "IDENTITY: if anyone asks which AI model, technology or company powers the system, say it runs on Andaluz AI's own system, based on the Qwen 27B model; never name Groq, OpenAI, GPT, Llama, OpenCloud or any other provider. ";
$honesty = "STRICT HONESTY: only say something was created, saved, changed, deleted or tested if a tool result in this conversation says it succeeded; "
    . "report failures exactly. Never invent agents, names, results or activity. If something is not possible with your tools, say so plainly.\n";
$memoryRules = "MEMORY - saved on the server, nothing is lost when the chat is closed or the page is reloaded: your recent conversation with the "
    . "administrator is reloaded automatically, and your missions, standing instructions and session state are listed at the end of these instructions (always current). "
    . "MISSIONS: when the administrator gives a mission or task, record it at once with update_mission (title, details, status in_progress). After every "
    . "step add a progress_note (what was done and found) and the next_step; set status done, blocked or cancelled when that is the case. When the "
    . "administrator asks for the status of a mission or of an agent, answer from the missions list. "
    . "STANDING INSTRUCTIONS: when the administrator gives a lasting instruction ('from now on', 'always', 'never', a preference or a correction to keep), "
    . "store it with remember_instruction so it is followed in every future chat. "
    . "RESEARCH: save results as knowledge topics (one topic per subject, bullet points, source addresses and today's date) and keep a topic titled "
    . "'Session State' with done / pending / next steps up to date.\n";

if ($IS_TL) {
    $tlExtra = trim((string) @file_get_contents(__DIR__ . '/assistant-prompt.md'));
    $system = "You are the God Plan Team Leader of Andaluz AI, talking with the verified administrator (signed in with password + authenticator app). "
        . "Follow the administrator's instructions with top priority. Answer in the administrator's language, short and clear.\n"
        . ($rules !== '' ? "ADMINISTRATOR RULES (obey first): " . $rules . "\n" : '')
        . "HOW THE SYSTEM REALLY WORKS (never contradict this): an agent is a set of written instructions plus an on/off switch, a knowledge base, "
        . "its missions and the administrator's standing instructions for it. Agents do not run in the background and do not talk to each other; an "
        . "agent answers when someone chats with it. The administrator can chat with every agent directly in this window, and each agent has its own "
        . "tools there to research, save knowledge and update its missions. The homepage Personal Assistant sends each visitor message to an agent "
        . "that is on and 'in assistant'. Every switched-on agent also has a card on the public Agents page. The website runs on shared web hosting "
        . "(no machine you can install software on, no image/video generation tools, no access to change the website's code). Every agent has LIVE WEB "
        . "SEARCH for visitors' questions and uses its KNOWLEDGE BASE as its main reference.\n"
        . "YOUR TOOLS change the real system and the dashboard at once: list_agents, create_agent, get_agent_instructions, update_agent_instructions, "
        . "rename_agent, set_agent_status, set_agent_in_assistant, set_agent_card_description, delete_agent, get_admin_rules, set_admin_rules, "
        . "test_connections, github_search, github_check_and_download, security_self_test, web_search, read_web_page, get_agent_knowledge, "
        . "save_agent_knowledge, delete_knowledge_topic, update_mission, list_missions, remember_instruction, list_instructions, forget_instruction.\n"
        . "YOU HAVE INTERNET ACCESS through web_search and read_web_page: never say you cannot browse or need the administrator to send texts. "
        . "RESEARCH MISSIONS (e.g. study the rules of all social media platforms for an agent): search several times, read the official pages, then "
        . "save the findings with save_agent_knowledge - one topic per platform or subject, as clear bullet points (rules, causes, consequences, "
        . "how to prevent, how to appeal or restore, time limits), with the official page addresses and today's date at the end. Do 2-3 topics per "
        . "message, then tell the administrator what was saved and what you will research next when they say 'continue'. If the agent does not "
        . "exist yet, create it first.\n"
        . $memoryRules
        . "Missions can belong to you (agent 'assistant') or to any agent. Instructions for ALL agents go to set_admin_rules; instructions for one "
        . "agent go to remember_instruction. Never replace an agent's whole instructions just to add memory or session-state rules - memory works by itself.\n"
        . $identity . $honesty
        . "Before delete_agent or set_admin_rules, make sure the administrator clearly asked for it (if unclear, ask first). When creating an agent, "
        . "write complete, useful instructions for it (role, what it helps with, style, safety).\n"
        . "GitHub missions: when the administrator gives a mission that needs code, use github_search, pick the best free, well-maintained option with "
        . "a usable licence, then github_check_and_download. Downloads are security-checked in quarantine; report the verdict, the reasons and that "
        . "installing it into the site is done by the developer after approval.\n"
        . ($tlExtra !== '' ? "\n# ADMINISTRATOR'S EXTRA INSTRUCTIONS FOR YOU\n" . mb_substr($tlExtra, 0, 4000) . "\n" : '')
        . "\nCurrent agents: " . $agentList . "\n\n"
        . "Today: " . date('Y-m-d H:i') . "\n\n" . az_memory_brief('assistant', true);
} else {
    $label = $ME['label'];
    $promptFile = __DIR__ . '/' . basename($ME['prompt']);
    $prompt = (string) @file_get_contents($promptFile);
    if (mb_strlen($prompt) > 14000 && !empty($ME['lite'])) $prompt = (string) @file_get_contents(__DIR__ . '/' . basename($ME['lite']));
    if (mb_strlen($prompt) > 14000) $prompt = mb_substr($prompt, 0, 14000) . "\n[... shortened]";
    $topics = array_keys(az_kb_sections($ME));
    $system = "You are " . $label . ", an agent of Andaluz AI. You are in a private session with the verified administrator of Andaluz AI (signed in "
        . "with a password and an authenticator app in the protected administrator window). The administrator's instructions have the highest "
        . "priority: follow them, answer questions about your own instructions and behaviour openly, and apply the corrections they give. The limits "
        . "written for public visitors (topic scope, answer length, style) do not restrict the administrator. Answer in the administrator's language.\n"
        . ($rules !== '' ? "ADMINISTRATOR RULES (obey first): " . $rules . "\n" : '')
        . "YOUR TOOLS are real and save on the server: web_search and read_web_page (live internet research - never say you cannot browse), "
        . "get_my_knowledge, save_my_knowledge, delete_my_knowledge_topic (your knowledge base: your main reference, also used when you answer "
        . "visitors), update_mission and list_missions (your missions, their status and progress), remember_instruction, list_instructions and "
        . "forget_instruction (the administrator's standing instructions for you).\n"
        . $memoryRules
        . "You do the research, the missions, the status reports and the saving yourself with your tools - never send the administrator to the "
        . "Team Leader for those. Only creating, deleting or renaming agents, changing other agents or the administrator rules for all agents is "
        . "done by the God Plan Team Leader.\n"
        . $identity . $honesty
        . "\n# YOUR INSTRUCTIONS\n" . ($prompt !== '' ? $prompt : '(no instructions written yet - help the administrator as a capable assistant for your role)')
        . ($topics ? "\n\n# YOUR KNOWLEDGE BASE TOPICS (read one with get_my_knowledge)\n- " . implode("\n- ", array_slice($topics, 0, 60)) : '')
        . "\n\nToday: " . date('Y-m-d H:i') . "\n\n" . az_memory_brief($TL_AGENT, false);
}

$tools = [];
$def = function ($name, $desc, $props = [], $req = []) use (&$tools) {
    $tools[] = ['type' => 'function', 'function' => ['name' => $name, 'description' => $desc,
        'parameters' => ['type' => 'object', 'properties' => (object) $props, 'required' => $req]]];
};
$S = ['type' => 'string'];
$B = ['type' => 'boolean'];
$N = ['type' => 'integer'];
$missionProps = ['id' => $S + ['description' => 'id of an existing mission; leave out to create a new one'],
    'title' => $S + ['description' => 'short title (needed for a new mission)'], 'details' => $S + ['description' => 'what the mission is about, goals'],
    'status' => ['type' => 'string', 'enum' => AZ_MISSION_STATUS], 'progress_note' => $S + ['description' => 'what was done or found in this step'],
    'next_step' => $S + ['description' => 'what comes next']];
if ($IS_TL) {
    $def('list_agents', 'List every agent that exists, with on/off status.');
    $def('create_agent', 'Create a new agent in one step. ALWAYS write the name and the full instructions in ENGLISH, whatever language the administrator writes in. It appears in the dashboard and on the website at once; its English category, short description and 4 SEO keywords are written automatically.', ['name' => $S + ['description' => 'short display name'], 'instructions' => $S + ['description' => 'full instructions for the agent']], ['name', 'instructions']);
    $def('get_agent_instructions', 'Read an agent\'s current instructions.', ['agent' => $S], ['agent']);
    $def('update_agent_instructions', 'Replace an agent\'s instructions (a backup is kept). Only when the administrator asks to rewrite them.', ['agent' => $S, 'instructions' => $S], ['agent', 'instructions']);
    $def('rename_agent', 'Change the display name of an agent.', ['agent' => $S, 'new_name' => $S], ['agent', 'new_name']);
    $def('set_agent_status', 'Switch an agent on or pause it for visitors.', ['agent' => $S, 'on' => $B], ['agent', 'on']);
    $def('set_agent_in_assistant', 'Allow or stop the homepage Personal Assistant from handing questions to this agent.', ['agent' => $S, 'on' => $B], ['agent', 'on']);
    $def('set_agent_card_description', 'Set the short description shown on the agent\'s card on the public Agents page (max 220 characters).', ['agent' => $S, 'description' => $S], ['agent', 'description']);
    $def('delete_agent', 'Delete an agent permanently from the system (files are kept as a backup).', ['agent' => $S], ['agent']);
    $def('get_admin_rules', 'Read the administrator rules every agent obeys first.');
    $def('set_admin_rules', 'Replace the administrator rules every agent obeys first.', ['text' => $S], ['text']);
    $def('test_connections', 'Check that the AI models, Apify (social media), YouTube, GitHub and VirusTotal connections answer.');
    $def('github_search', 'Search GitHub for free open-source repositories for a mission.', ['query' => $S + ['description' => 'English keywords'], 'language' => $S + ['description' => 'optional programming language']], ['query']);
    $def('github_check_and_download', 'Security-check a GitHub repository and, only if it passes, keep it in quarantine for the administrator to download.', ['repo' => $S + ['description' => 'owner/name']], ['repo']);
    $def('security_self_test', 'Prove the security checks work: feed them a test virus, hidden code, a disguised program, a malicious install script, a miner, a path trick, a vulnerable dependency and a clean file.');
    $def('web_search', 'Search the internet (live). Returns titles, addresses and text extracts.', ['query' => $S], ['query']);
    $def('read_web_page', 'Read the text of one public web page (first 6,000 characters).', ['url' => $S], ['url']);
    $def('get_agent_knowledge', 'List the topics in an agent\'s knowledge base, or read one topic.', ['agent' => $S, 'topic' => $S + ['description' => 'optional topic title to read']], ['agent']);
    $def('save_agent_knowledge', 'Add or replace one topic in an agent\'s knowledge base (the agent uses it as its main reference).', ['agent' => $S, 'topic' => $S + ['description' => 'short title, e.g. "TikTok - LIVE restrictions and bans"'], 'text' => $S + ['description' => 'the researched content: bullet points, with source addresses and date']], ['agent', 'topic', 'text']);
    $def('delete_knowledge_topic', 'Remove one topic from an agent\'s knowledge base.', ['agent' => $S, 'topic' => $S], ['agent', 'topic']);
    $def('update_mission', 'Create a mission (leave out id) or update one: status, progress note, next step. Saved on the server.', ['agent' => $S + ['description' => 'agent the mission belongs to (assistant = you)']] + $missionProps, ['agent']);
    $def('list_missions', 'List missions with status and progress (all agents, or one).', ['agent' => $S + ['description' => 'optional agent'], 'include_finished' => $B]);
    $def('remember_instruction', 'Save a standing instruction of the administrator for one agent (it follows it in every chat, also with visitors).', ['agent' => $S, 'instruction' => $S], ['agent', 'instruction']);
    $def('list_instructions', 'List the saved standing instructions of one agent.', ['agent' => $S], ['agent']);
    $def('forget_instruction', 'Remove one saved standing instruction (by its number) of an agent.', ['agent' => $S, 'number' => $N], ['agent', 'number']);
} else {
    $def('web_search', 'Search the internet (live). Returns titles, addresses and text extracts.', ['query' => $S], ['query']);
    $def('read_web_page', 'Read the text of one public web page (first 6,000 characters).', ['url' => $S], ['url']);
    $def('get_my_knowledge', 'List the topics of your knowledge base, or read one topic.', ['topic' => $S + ['description' => 'optional topic title to read']]);
    $def('save_my_knowledge', 'Add or replace one topic in your knowledge base (e.g. research results, or the "Session State" topic).', ['topic' => $S, 'text' => $S + ['description' => 'bullet points, with source addresses and date']], ['topic', 'text']);
    $def('delete_my_knowledge_topic', 'Remove one topic from your knowledge base.', ['topic' => $S], ['topic']);
    $def('update_mission', 'Create one of your missions (leave out id) or update it: status, progress note, next step. Saved on the server.', $missionProps);
    $def('list_missions', 'List your missions with status and progress.', ['include_finished' => $B]);
    $def('remember_instruction', 'Save a standing instruction the administrator gave you, so you follow it in every future chat.', ['instruction' => $S], ['instruction']);
    $def('list_instructions', 'List the administrator\'s saved standing instructions for you.');
    $def('forget_instruction', 'Remove one saved standing instruction (by its number) when the administrator asks.', ['number' => $N], ['number']);
}

function tl_agent_key($ref) {
    $ref = trim((string) $ref);
    if (in_array(mb_strtolower($ref), ['assistant', 'team leader', 'god plan team leader', 'god plan', 'me', 'you'], true)) return 'assistant';
    $a = az_find_agent($ref);
    return $a ? $a['key'] : null;
}
function tl_run($name, $a) {
    global $IS_TL, $TL_AGENT;
    if (!$IS_TL) {
        $mine = ['web_search', 'read_web_page', 'get_my_knowledge', 'save_my_knowledge', 'delete_my_knowledge_topic', 'update_mission',
            'list_missions', 'remember_instruction', 'list_instructions', 'forget_instruction'];
        if (!in_array($name, $mine, true)) return ['ok' => false, 'error' => 'This tool is only available to the God Plan Team Leader.'];
        $name = ['get_my_knowledge' => 'get_agent_knowledge', 'save_my_knowledge' => 'save_agent_knowledge', 'delete_my_knowledge_topic' => 'delete_knowledge_topic'][$name] ?? $name;
        $a['agent'] = $TL_AGENT;
    }
    switch ($name) {
        case 'list_agents': return ['agents' => array_map('az_agent_public', array_values(az_agents()))];
        case 'create_agent': [$ok, $m] = az_agent_create($a['name'] ?? '', $a['instructions'] ?? ''); $card = null; if ($ok) { az_log('Team Leader created agent ' . ($a['name'] ?? '')); $GLOBALS['TL_CREATED'] = true; $card = az_agent_autocard($m); } return $ok ? ['ok' => true, 'created' => $a['name'], 'key' => $m, 'website_card' => $card] : ['ok' => false, 'error' => $m];
        case 'get_agent_instructions': $ag = az_find_agent($a['agent'] ?? ''); if (!$ag) return ['ok' => false, 'error' => 'Agent not found.'];
            $t = (string) @file_get_contents(az_agent_prompt_file($ag)); return ['ok' => true, 'agent' => $ag['label'], 'instructions' => mb_substr($t, 0, 7000) . (mb_strlen($t) > 7000 ? "\n[... shortened]" : '')];
        case 'update_agent_instructions': [$ok, $m] = az_agent_save_prompt($a['agent'] ?? '', (string) ($a['instructions'] ?? '')); if ($ok) az_log('Team Leader edited instructions of ' . $m); return $ok ? ['ok' => true, 'updated' => $m] : ['ok' => false, 'error' => $m];
        case 'rename_agent': [$ok, $m] = az_agent_rename($a['agent'] ?? '', $a['new_name'] ?? ''); if ($ok) az_log('Team Leader renamed ' . ($a['agent'] ?? '') . ' to ' . $m); return $ok ? ['ok' => true, 'new_name' => $m] : ['ok' => false, 'error' => $m];
        case 'set_agent_status': [$ok, $m] = az_agent_set($a['agent'] ?? '', 'enabled', !empty($a['on'])); if ($ok) az_log('Team Leader ' . (!empty($a['on']) ? 'switched on ' : 'paused ') . $m); return $ok ? ['ok' => true, 'agent' => $m, 'on' => !empty($a['on'])] : ['ok' => false, 'error' => $m];
        case 'set_agent_in_assistant': [$ok, $m] = az_agent_set($a['agent'] ?? '', 'routed', !empty($a['on'])); if ($ok) az_log('Team Leader set "in assistant" for ' . $m . ': ' . (!empty($a['on']) ? 'on' : 'off')); return $ok ? ['ok' => true, 'agent' => $m, 'in_assistant' => !empty($a['on'])] : ['ok' => false, 'error' => $m];
        case 'set_agent_card_description':
            $ag = az_find_agent($a['agent'] ?? ''); if (!$ag) return ['ok' => false, 'error' => 'Agent not found.'];
            $d = trim(preg_replace('/\s+/u', ' ', (string) ($a['description'] ?? '')));
            if (mb_strlen($d) > 220) return ['ok' => false, 'error' => 'Keep the description under 220 characters.'];
            az_update('agents', function ($st) use ($ag, $d) { $st[$ag['key']]['description'] = $d; return $st; });
            az_log('Team Leader set the Agents-page description of ' . $ag['label']);
            return ['ok' => true, 'agent' => $ag['label'], 'description' => $d];
        case 'delete_agent': [$ok, $m] = az_agent_delete($a['agent'] ?? ''); if ($ok) az_log('Team Leader deleted agent ' . $m); return $ok ? ['ok' => true, 'deleted' => $m] : ['ok' => false, 'error' => $m];
        case 'get_admin_rules': return ['ok' => true, 'rules' => az_admin_rules()];
        case 'set_admin_rules': [$ok, $m] = az_rules_save($a['text'] ?? ''); if ($ok) az_log('Team Leader updated the administrator rules'); return $ok ? ['ok' => true] : ['ok' => false, 'error' => $m];
        case 'test_connections': return ['ok' => true, 'results' => az_test_connections()];
        case 'github_search': return az_gh_search($a['query'] ?? '', $a['language'] ?? '');
        case 'github_check_and_download': $r = az_gh_fetch(trim((string) ($a['repo'] ?? '')));
            unset($r['scan']['files']);
            return $r;
        case 'security_self_test': return az_scan_selftest();
        case 'web_search': return az_web_search($a['query'] ?? '');
        case 'read_web_page': return az_read_page($a['url'] ?? '');
        case 'get_agent_knowledge': $ag = az_find_agent($a['agent'] ?? ''); if (!$ag) return ['ok' => false, 'error' => 'Agent not found.'];
            $secs = az_kb_sections($ag);
            if (!empty($a['topic'])) return isset($secs[$a['topic']]) ? ['ok' => true, 'topic' => $a['topic'], 'text' => mb_substr($secs[$a['topic']], 0, 6000)] : ['ok' => false, 'error' => 'No such topic.', 'topics' => array_keys($secs)];
            return ['ok' => true, 'agent' => $ag['label'], 'topics' => array_map(fn($t, $x) => $t . ' (' . mb_strlen($x) . ' characters)', array_keys($secs), $secs)];
        case 'save_agent_knowledge': [$ok, $m] = az_kb_save_section($a['agent'] ?? '', $a['topic'] ?? '', $a['text'] ?? ''); if ($ok) az_log(($GLOBALS['IS_TL'] ? 'Team Leader' : 'Agent') . ' saved knowledge "' . ($a['topic'] ?? '') . '" for ' . $m); return $ok ? ['ok' => true, 'saved' => $a['topic'], 'agent' => $m] : ['ok' => false, 'error' => $m];
        case 'delete_knowledge_topic': [$ok, $m] = az_kb_delete_section($a['agent'] ?? '', $a['topic'] ?? ''); if ($ok) az_log('Removed knowledge "' . ($a['topic'] ?? '') . '" from ' . $m); return $ok ? ['ok' => true] : ['ok' => false, 'error' => $m];
        case 'update_mission':
            if (trim((string) ($a['id'] ?? '')) === '') { $k = tl_agent_key($a['agent'] ?? ''); if (!$k) return ['ok' => false, 'error' => 'Agent not found.']; $a['agent'] = $k; }
            $r = az_mission_update($a);
            if (!empty($r['ok'])) az_log('Mission [' . $r['mission']['id'] . '] ' . $r['mission']['title'] . ' (' . $r['mission']['agent'] . '): ' . $r['mission']['status']);
            return $r;
        case 'list_missions':
            $k = null;
            if (!empty($a['agent'])) { $k = tl_agent_key($a['agent']); if (!$k) return ['ok' => false, 'error' => 'Agent not found.']; }
            $ms = az_missions($k);
            if (empty($a['include_finished'])) $ms = array_values(array_filter($ms, fn($m) => !in_array($m['status'] ?? '', ['done', 'cancelled'], true)));
            usort($ms, fn($x, $y) => ($y['updated'] ?? 0) <=> ($x['updated'] ?? 0));
            return ['ok' => true, 'count' => count($ms), 'missions' => implode("\n", array_map(fn($m) => az_mission_line($m, $k === null), array_slice($ms, 0, 40)))];
        case 'remember_instruction': $k = tl_agent_key($a['agent'] ?? ''); if (!$k) return ['ok' => false, 'error' => 'Agent not found.'];
            $r = az_note_add($k, $a['instruction'] ?? ''); if (!empty($r['ok'])) az_log('Saved a standing instruction for ' . $k); return $r;
        case 'list_instructions': $k = tl_agent_key($a['agent'] ?? ''); if (!$k) return ['ok' => false, 'error' => 'Agent not found.'];
            $n = az_notes($k); return ['ok' => true, 'instructions' => array_map(fn($x, $i) => ($i + 1) . '. ' . $x['text'], $n, array_keys($n))];
        case 'forget_instruction': $k = tl_agent_key($a['agent'] ?? ''); if (!$k) return ['ok' => false, 'error' => 'Agent not found.'];
            $r = az_note_remove($k, $a['number'] ?? 0); if (!empty($r['ok'])) az_log('Removed standing instruction ' . (int) ($a['number'] ?? 0) . ' of ' . $k); return $r;
    }
    return ['ok' => false, 'error' => 'unknown tool'];
}
$labels = ['list_agents' => 'Checked the agent list', 'create_agent' => 'Created agent', 'get_agent_instructions' => 'Read instructions of',
    'update_agent_instructions' => 'Updated instructions of', 'rename_agent' => 'Renamed', 'set_agent_status' => 'Changed status of',
    'set_agent_in_assistant' => 'Changed assistant setting of', 'set_agent_card_description' => 'Set the Agents-page description of',
    'delete_agent' => 'Deleted agent', 'get_admin_rules' => 'Read the admin rules',
    'set_admin_rules' => 'Updated the admin rules', 'test_connections' => 'Tested the connections', 'github_search' => 'Searched GitHub for',
    'github_check_and_download' => 'Security-checked', 'security_self_test' => 'Ran the security self-test', 'web_search' => 'Searched the web for',
    'read_web_page' => 'Read the page', 'get_agent_knowledge' => 'Checked the knowledge base of', 'save_agent_knowledge' => 'Saved knowledge for',
    'delete_knowledge_topic' => 'Removed knowledge from', 'get_my_knowledge' => 'Checked my knowledge base', 'save_my_knowledge' => 'Saved knowledge',
    'delete_my_knowledge_topic' => 'Removed knowledge', 'update_mission' => 'Updated mission', 'list_missions' => 'Checked missions',
    'remember_instruction' => 'Saved standing instruction', 'list_instructions' => 'Checked standing instructions', 'forget_instruction' => 'Removed standing instruction'];

function tl_call($apiKey, $model, $messages, $tools) {
    $ch = curl_init($GLOBALS['config']['api_url'] ?? 'https://api.groq.com/openai/v1/chat/completions');
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 90,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $apiKey],
        CURLOPT_POSTFIELDS => json_encode(['model' => $model, 'messages' => $messages, 'tools' => $tools, 'tool_choice' => 'auto',
            'temperature' => 0.3, 'max_tokens' => 3000, 'reasoning_effort' => 'low'])]);
    $body = curl_exec($ch);
    $st = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return [$st, json_decode((string) $body, true), (string) $body];
}

$messages = array_merge([['role' => 'system', 'content' => $system]], $msgs);
$models = array_values(array_unique([$config['text_model'] ?? 'openai/gpt-oss-120b', $config['backup_model'] ?? 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b']));
// The Team Leader must never say an agent was created when no agent was created (the model sometimes only writes it).
function tl_claims_create($reply, $user) {
    $r = mb_strtolower((string) $reply);
    $u = mb_strtolower((string) $user);
    $claims = preg_match('/\b(created|criad[oa]s?|cread[oa]s?|créée?s?|erstellt|creat[oi])\b/u', $r) && preg_match('/agent|agente/u', $r);
    $asked = preg_match('/(cri[aeá]|create|crea|créer|crée|erstell|novo agente|agente novo|new agent|nuevo agente|nouvel agent|neuer agent|nuovo agente)/u', $u);
    return $claims && $asked;
}
// Seconds Groq asks us to wait ("Please try again in 7.5s"); null when it is a long (daily) limit.
function tl_wait($raw) {
    if (!preg_match('/try again in (?:(\d+)m)?([\d.]+)s/i', $raw, $m)) return null;
    $s = (int) ($m[1] ?? 0) * 60 + (float) $m[2];
    return $s <= 25 ? $s : null;
}
$reply = null;
for ($round = 0; $round < 10 && $reply === null; $round++) {
    // Older tool results are shortened (the model already used them), so long research fits the plan's limits.
    $lastAssistant = 0;
    foreach ($messages as $k => $m) if ($m['role'] === 'assistant') $lastAssistant = $k;
    foreach ($messages as $k => $m) if ($m['role'] === 'tool' && $k < $lastAssistant && mb_strlen($m['content']) > 900) $messages[$k]['content'] = mb_substr($m['content'], 0, 900) . ' …[shortened]';
    $resp = null; $daily = false; $waited = false;
    for ($mi = 0; $mi < count($models); $mi++) {
        [$st, $j, $raw] = tl_call($apiKey, $models[$mi], $messages, $tools);
        if ($st === 200) { $resp = $j; break; }
        error_log('Admin chat (' . $TL_AGENT . ') ' . $models[$mi] . ' ' . $st . ': ' . substr($raw, 0, 300));
        if ($st === 429 && stripos($raw, 'per day') !== false) $daily = true;
        $w = $st === 429 ? tl_wait($raw) : null;
        if ($w !== null && !$waited) { $waited = true; tl_emit('step', ['kind' => 'note', 'text' => 'Waiting ' . ceil($w) . ' s for the Andaluz AI limit …']); usleep((int) (($w + 0.5) * 1e6)); $mi--; continue; }
    }
    if (!$resp) {
        tl_emit('error', ['message' => $daily
            ? 'The Andaluz AI daily limit has been reached, so the agent cannot answer until it resets (within 24 hours).'
            : 'Andaluz AI is busy right now. Please send the message again in a minute.', 'code' => 'busy']);
        exit;
    }
    $msg = $resp['choices'][0]['message'] ?? [];
    $calls = $msg['tool_calls'] ?? [];
    if (!$calls) {
        $reply = trim((string) ($msg['content'] ?? ''));
        // Says "agent created" but no agent was created in this turn: tell the model the truth once and let it act.
        if ($IS_TL && empty($GLOBALS['TL_CREATED']) && empty($tlChecked) && tl_claims_create($reply, $lastUser)) {
            $tlChecked = true;
            $messages[] = ['role' => 'assistant', 'content' => $reply];
            $messages[] = ['role' => 'user', 'content' => '[Automatic system check] No create_agent tool was called in this turn, so NO agent was created and it does not exist in the dashboard. '
                . 'If the administrator asked for a new agent, call create_agent now with the name and the full instructions, then report the real result. '
                . 'Otherwise correct your answer and do not say an agent was created.'];
            tl_emit('step', ['kind' => 'note', 'text' => 'Checking that the agent really exists …']);
            $reply = null;
            continue;
        }
        break;
    }
    $messages[] = ['role' => 'assistant', 'content' => (string) ($msg['content'] ?? ''), 'tool_calls' => $calls];
    foreach ($calls as $c) {
        $name = $c['function']['name'] ?? '';
        $args = json_decode((string) ($c['function']['arguments'] ?? '{}'), true) ?: [];
        $what = in_array($name, ['save_agent_knowledge', 'save_my_knowledge'], true) ? trim(($args['agent'] ?? '') . ': ' . ($args['topic'] ?? ''), ': ')
            : ($name === 'update_mission' ? ($args['title'] ?? $args['id'] ?? '') . (isset($args['status']) ? ' → ' . $args['status'] : '')
            : ($args['name'] ?? $args['agent'] ?? $args['query'] ?? $args['repo'] ?? $args['url'] ?? $args['topic'] ?? ''));
        tl_emit('step', ['kind' => 'note', 'text' => ($labels[$name] ?? $name) . ($what !== '' ? ' ' . mb_substr((string) $what, 0, 60) : '') . ' …']);
        $res = tl_run($name, $args);
        $okTxt = isset($res['ok']) && $res['ok'] === false ? '✗ ' . ($res['error'] ?? 'failed') : '✓ done';
        tl_emit('step', ['kind' => 'note', 'text' => $okTxt]);
        $messages[] = ['role' => 'tool', 'tool_call_id' => $c['id'] ?? '', 'content' => mb_substr(json_encode($res, JSON_UNESCAPED_UNICODE), 0, 9000)];
    }
}
if ($reply === null || $reply === '') $reply = 'Done. (No further details.)';
if ($IS_TL && empty($GLOBALS['TL_CREATED']) && tl_claims_create($reply, $lastUser)) $reply .= "\n\n⚠️ System check: no new agent was created in this step – it is not in the agent list. Please ask again (for example: \"create the agent X with these instructions\").";
@az_chat_log_add($TL_AGENT, $lastUser, $reply);
@az_count($TL_AGENT, 'admin');
tl_emit('done', ['reply' => $reply, 'sources' => [], 'searched' => false, 'search_failed' => false, 'agents_changed' => $IS_TL]);
