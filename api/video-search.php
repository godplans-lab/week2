<?php
// api/video-search.php  —  Video search for the agents (two-phase, so it never hits the host's ~60s limit).
//
// Phase 1  POST {"action":"start","query":"...","platforms":["youtube","tiktok","instagram","x","facebook"],"per":5}
//          -> {"ok":true,"token":"...","pending":["tiktok",..],"ready":[<youtube videos if a Data API key is set>],"errors":{}}
// Phase 2  POST {"action":"poll","token":"..."}
//          -> {"ok":true,"done":false,"videos":[...ranked so far...],"pending":["tiktok"],"errors":{}}
//          Call poll every few seconds until "done":true (or "pending" is empty).
//
// Each platform's Apify run is started in the background and polled, so no single request runs long.
// This endpoint ONLY finds candidate videos. Deep analysis of a chosen video — speech via Whisper,
// frames via the vision model, comments — is still done by api/link.php on a single URL.
//
// YouTube uses the free YouTube Data API (youtube_key) when set — instant and free. Otherwise, and for
// TikTok, Instagram, X and Facebook, it uses Apify actors (apify_token), which bill ~$0.50+ per search
// each and count against the shared daily social limit.

header('Content-Type: application/json; charset=utf-8');
function out($a, $code = 200) {
    http_response_code($code);
    echo json_encode($a, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$config = require __DIR__ . '/config.php';
require_once __DIR__ . '/lib-store.php';

// Only this site (and local dev) may call it — same rule as the chat and link reader.
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && !preg_match('#^https://(www\.)?andaluzai\.com$#i', $origin)
    && !preg_match('#^http://(localhost|127\.0\.0\.1)(:\d+)?$#', $origin)) out(['error' => 'forbidden'], 403);

$in = json_decode((string) file_get_contents('php://input'), true) ?: [];
$action = ($in['action'] ?? 'start') === 'poll' ? 'poll' : 'start';
$apify = trim((string) az_setting('apify_token', $config['apify_token'] ?? ''));

// ---- Apify helpers (short calls only; nothing here blocks for a whole scrape) ----
function apify_req($method, $url, $token, $body = null, $timeout = 20) {
    $ch = curl_init($url);
    $h = ['Authorization: Bearer ' . $token];
    curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => $timeout, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_HTTPHEADER => $h]);
    if ($body !== null) { $h[] = 'Content-Type: application/json'; curl_setopt($ch, CURLOPT_HTTPHEADER, $h); curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body)); }
    $b = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return [$code, json_decode((string) $b, true), (string) $b];
}
function httpjson($url, $timeout = 15) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => $timeout, CURLOPT_CONNECTTIMEOUT => 8]);
    $b = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return [$code, json_decode((string) $b, true)];
}

// Map one raw Apify/YouTube item to our common video shape (or null to skip).
function map_item($platform, $v) {
    switch ($platform) {
        case 'youtube':
            $u = $v['url'] ?? (!empty($v['id']) ? 'https://www.youtube.com/watch?v=' . $v['id'] : '');
            if (!$u) return null;
            return ['platform' => 'youtube', 'url' => $u, 'title' => (string) ($v['title'] ?? ''),
                'author' => $v['channelName'] ?? ($v['channelUsername'] ?? ''), 'published' => $v['date'] ?? '',
                'views' => (int) ($v['viewCount'] ?? 0), 'thumbnail' => $v['thumbnailUrl'] ?? ''];
        case 'tiktok':
            $u = $v['webVideoUrl'] ?? '';
            if (!$u) return null;
            return ['platform' => 'tiktok', 'url' => $u, 'title' => mb_substr(trim((string) ($v['text'] ?? '')), 0, 140),
                'author' => $v['authorMeta']['nickName'] ?? ($v['authorMeta']['name'] ?? ''), 'published' => $v['createTimeISO'] ?? '',
                'views' => (int) ($v['playCount'] ?? 0), 'thumbnail' => $v['videoMeta']['coverUrl'] ?? ($v['covers'][0] ?? '')];
        case 'instagram':
            $u = $v['url'] ?? '';
            if (!$u) return null;
            if (($v['type'] ?? '') !== 'Video' && empty($v['videoUrl'])) return null; // reels/videos only
            return ['platform' => 'instagram', 'url' => $u, 'title' => mb_substr(trim((string) ($v['caption'] ?? '')), 0, 140),
                'author' => $v['ownerUsername'] ?? '', 'published' => $v['timestamp'] ?? '',
                'views' => (int) ($v['videoViewCount'] ?? ($v['videoPlayCount'] ?? 0)), 'thumbnail' => $v['displayUrl'] ?? ''];
        case 'x':
            $u = $v['url'] ?? ($v['twitterUrl'] ?? '');
            if (!$u) return null;
            return ['platform' => 'x', 'url' => $u, 'title' => mb_substr(trim((string) ($v['text'] ?? ($v['full_text'] ?? ''))), 0, 140),
                'author' => $v['author']['userName'] ?? ($v['author']['name'] ?? ''), 'published' => $v['createdAt'] ?? '',
                'views' => (int) ($v['viewCount'] ?? 0), 'thumbnail' => $v['extendedEntities']['media'][0]['media_url_https'] ?? ''];
        case 'facebook':
            $u = $v['url'] ?? ($v['postUrl'] ?? ($v['facebookUrl'] ?? ''));
            if (!$u) return null;
            return ['platform' => 'facebook', 'url' => $u, 'title' => mb_substr(trim((string) ($v['text'] ?? ($v['message'] ?? ''))), 0, 140),
                'author' => $v['pageName'] ?? ($v['user']['name'] ?? ''), 'published' => $v['time'] ?? '',
                'views' => (int) ($v['viewsCount'] ?? 0), 'thumbnail' => $v['thumbnail'] ?? ''];
    }
    return null;
}

// ============================ POLL ============================
if ($action === 'poll') {
    $token = preg_replace('/[^a-f0-9]/', '', (string) ($in['token'] ?? ''));
    if ($token === '') out(['error' => 'bad_token']);
    $job = az_get('vsearch-' . $token);
    if (!is_array($job) || empty($job['runs'])) out(['error' => 'unknown_token'], 404);

    $changed = false;
    foreach ($job['runs'] as $k => &$run) {
        if (!empty($run['done'])) continue;
        [$c, $j] = apify_req('GET', 'https://api.apify.com/v2/actor-runs/' . $run['runId'], $apify);
        $status = $j['data']['status'] ?? '';
        if ($status === 'SUCCEEDED') {
            $dsId = $run['datasetId'] ?: ($j['data']['defaultDatasetId'] ?? '');
            [$dc, $items] = apify_req('GET', 'https://api.apify.com/v2/datasets/' . $dsId . '/items?clean=true&format=json', $apify, null, 25);
            $vids = [];
            foreach ((is_array($items) ? $items : []) as $it) {
                if (!is_array($it) || !empty($it['error']) || !empty($it['noResults'])) continue;
                $m = map_item($run['platform'], $it);
                if ($m) $vids[] = $m;
            }
            $run['videos'] = $vids;
            $run['done'] = true;
            $changed = true;
        } elseif (in_array($status, ['FAILED', 'ABORTED', 'TIMED-OUT', 'TIMED_OUT'], true)) {
            $run['videos'] = [];
            $run['done'] = true;
            $run['error'] = strtolower($status);
            $changed = true;
        }
        // READY / RUNNING -> leave pending
    }
    unset($run);

    // Age-out a job stuck too long (3 min) so the UI stops polling.
    $expired = (time() - (int) ($job['created'] ?? 0)) > 180;

    $videos = $job['ready'] ?? [];
    $pending = [];
    $errors = $job['errors'] ?? [];
    foreach ($job['runs'] as $run) {
        if (!empty($run['done'])) {
            foreach (($run['videos'] ?? []) as $v) $videos[] = $v;
            if (!empty($run['error'])) $errors[$run['platform']] = $run['error'];
        } elseif ($expired) {
            $errors[$run['platform']] = 'timed out';
        } else {
            $pending[] = $run['platform'];
        }
    }

    if ($changed) az_put('vsearch-' . $token, $job);
    usort($videos, fn($a, $b) => ($b['views'] <=> $a['views']));
    out(['ok' => true, 'done' => (count($pending) === 0) || $expired, 'query' => $job['query'] ?? '', 'count' => count($videos), 'videos' => $videos, 'pending' => $expired ? [] : $pending, 'errors' => $errors]);
}

// ============================ START ============================
// At most 15 searches per 10 minutes per visitor.
$ip = $_SERVER['REMOTE_ADDR'] ?? 'x';
if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) && ($b6 = @inet_pton($ip)) !== false) $ip = bin2hex(substr($b6, 0, 8)) . '::/64';
$rl = sys_get_temp_dir() . '/andaluz_vsearch_' . md5($ip);
$now = time();
$hits = is_file($rl) ? array_filter(json_decode((string) @file_get_contents($rl), true) ?: [], fn($t) => $t > $now - 600) : [];
if (count($hits) >= 15) out(['error' => 'too_many'], 429);
$hits[] = $now;
@file_put_contents($rl, json_encode(array_values($hits)), LOCK_EX);

$query = trim((string) ($in['query'] ?? ''));
if ($query === '' || mb_strlen($query) > 300) out(['error' => 'bad_query']);
$want = array_map('strtolower', (array) ($in['platforms'] ?? ['youtube', 'tiktok', 'instagram', 'x', 'facebook']));
$per = max(1, min(8, (int) ($in['per'] ?? 5)));

$ytKey = trim((string) az_setting('youtube_key', $config['youtube_api_key'] ?? ''));
$today = date('Ymd');
$used = (int) (az_get('social-usage')[$today] ?? 0);
$dailyCap = (int) az_setting('social_daily_limit', 150);

$ready = [];     // results available immediately (YouTube Data API)
$errors = [];
$runs = [];      // background Apify runs to poll

// ---------- YouTube via the free Data API when a key is set ----------
$ytViaApify = false;
if (in_array('youtube', $want)) {
    if ($ytKey === '') {
        $ytViaApify = true;
    } else {
        [$c, $j] = httpjson('https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=' . $per . '&q=' . rawurlencode($query) . '&key=' . rawurlencode($ytKey));
        if ($c === 200 && !empty($j['items'])) {
            $ids = [];
            foreach ($j['items'] as $it) { if (!empty($it['id']['videoId'])) $ids[] = $it['id']['videoId']; }
            $stats = [];
            if ($ids) {
                [$sc, $sj] = httpjson('https://www.googleapis.com/youtube/v3/videos?part=statistics&id=' . implode(',', $ids) . '&key=' . rawurlencode($ytKey));
                foreach (($sj['items'] ?? []) as $v) $stats[$v['id']] = $v;
            }
            foreach ($j['items'] as $it) {
                $vid = $it['id']['videoId'] ?? '';
                if (!$vid) continue;
                $sn = $it['snippet'] ?? [];
                $ready[] = ['platform' => 'youtube', 'url' => 'https://www.youtube.com/watch?v=' . $vid,
                    'title' => $sn['title'] ?? '', 'author' => $sn['channelTitle'] ?? '', 'published' => $sn['publishedAt'] ?? '',
                    'views' => (int) ($stats[$vid]['statistics']['viewCount'] ?? 0),
                    'thumbnail' => $sn['thumbnails']['medium']['url'] ?? ($sn['thumbnails']['default']['url'] ?? '')];
            }
        } elseif ($c !== 200) {
            $errors['youtube'] = 'API ' . $c;
        }
    }
}

// ---------- Apify platforms: start a background run for each ----------
$jobs = [];
$apifyPlatforms = array_merge($ytViaApify ? ['youtube'] : [], array_values(array_intersect(['tiktok', 'instagram', 'x', 'facebook'], $want)));
if ($apifyPlatforms) {
    if ($apify === '') {
        foreach ($apifyPlatforms as $p) $errors[$p] = 'no Apify token set';
    } elseif ($used >= $dailyCap) {
        foreach ($apifyPlatforms as $p) $errors[$p] = 'daily social limit reached';
    } else {
        if ($ytViaApify)
            $jobs['youtube'] = ['streamers~youtube-scraper', ['searchKeywords' => $query, 'maxResults' => $per, 'maxResultsShorts' => 0, 'maxResultStreams' => 0, 'downloadSubtitles' => false]];
        if (in_array('tiktok', $want))
            $jobs['tiktok'] = ['clockworks~tiktok-scraper', ['searchQueries' => [$query], 'resultsPerPage' => $per, 'shouldDownloadVideos' => false, 'shouldDownloadCovers' => false, 'shouldDownloadSubtitles' => false, 'proxyCountryCode' => 'None']];
        if (in_array('instagram', $want))
            $jobs['instagram'] = ['apify~instagram-scraper', ['search' => $query, 'searchType' => 'hashtag', 'searchLimit' => 1, 'resultsType' => 'posts', 'resultsLimit' => $per, 'addParentData' => false]];
        if (in_array('x', $want))
            $jobs['x'] = ['apidojo~tweet-scraper', ['searchTerms' => [$query], 'maxItems' => $per, 'onlyVideo' => true, 'sort' => 'Top']];
        if (in_array('facebook', $want))
            $jobs['facebook'] = ['apify~facebook-search-scraper', ['query' => $query, 'maxResults' => $per, 'searchType' => 'posts']];

        foreach ($jobs as $platform => [$actor, $input]) {
            // Start the run in the background. timeout = max run seconds; maxTotalChargeUsd must be >= 0.5 for these actors.
            $url = 'https://api.apify.com/v2/acts/' . $actor . '/runs?timeout=120&maxTotalChargeUsd=0.6';
            [$c, $j] = apify_req('POST', $url, $apify, $input);
            if (($c === 200 || $c === 201) && !empty($j['data']['id'])) {
                $runs[] = ['platform' => $platform, 'actor' => $actor, 'runId' => $j['data']['id'], 'datasetId' => $j['data']['defaultDatasetId'] ?? '', 'done' => false];
            } else {
                error_log('video-search start ' . $actor . ' ' . $c);
                $errors[$platform] = 'could not start (' . $c . ')';
            }
        }
        if ($runs) {
            // One unit of the daily social budget for this search run.
            az_update('social-usage', function ($u) { $d = date('Ymd'); $u[$d] = ($u[$d] ?? 0) + 1; return array_slice($u, -31, null, true); });
        }
    }
}

usort($ready, fn($a, $b) => ($b['views'] <=> $a['views']));

// Nothing to poll (YouTube-only with a Data API key, or everything errored): answer immediately.
if (!$runs) {
    out(['ok' => true, 'done' => true, 'token' => null, 'query' => $query, 'count' => count($ready), 'videos' => $ready, 'pending' => [], 'errors' => $errors]);
}

$token = bin2hex(random_bytes(16));
az_put('vsearch-' . $token, ['created' => $now, 'query' => $query, 'ready' => $ready, 'runs' => $runs, 'errors' => $errors]);

out(['ok' => true, 'done' => false, 'token' => $token, 'query' => $query, 'count' => count($ready), 'videos' => $ready,
    'pending' => array_map(fn($r) => $r['platform'], $runs), 'errors' => $errors]);
