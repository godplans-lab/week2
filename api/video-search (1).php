<?php
// api/video-search.php  —  Video search for the agents.
// Input  (POST JSON): {"query":"...", "platforms":["youtube","tiktok","instagram","x","facebook"], "per":5}
// Output (JSON): {"ok":true,"query":..,"count":N,"videos":[{platform,url,title,author,views,published,thumbnail}],"errors":{}}
//
// This endpoint ONLY searches and returns candidate videos (cheap: no download, no transcription).
// Deep analysis of a chosen video — speech via Whisper, frames via the vision model, comments —
// is still done by api/link.php on a single URL. The agent flow is: search here, then read the best few.
//
// YouTube uses the free YouTube Data API (youtube_key). TikTok, Instagram, X and Facebook use Apify
// search actors (apify_token) and count against the shared daily social limit.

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

// At most 15 searches per 10 minutes per visitor.
$ip = $_SERVER['REMOTE_ADDR'] ?? 'x';
if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) && ($b6 = @inet_pton($ip)) !== false) $ip = bin2hex(substr($b6, 0, 8)) . '::/64';
$rl = sys_get_temp_dir() . '/andaluz_vsearch_' . md5($ip);
$now = time();
$hits = is_file($rl) ? array_filter(json_decode((string) @file_get_contents($rl), true) ?: [], fn($t) => $t > $now - 600) : [];
if (count($hits) >= 15) out(['error' => 'too_many'], 429);
$hits[] = $now;
@file_put_contents($rl, json_encode(array_values($hits)), LOCK_EX);

$in = json_decode((string) file_get_contents('php://input'), true) ?: [];
$query = trim((string) ($in['query'] ?? ''));
if ($query === '' || mb_strlen($query) > 300) out(['error' => 'bad_query']);
$want = array_map('strtolower', (array) ($in['platforms'] ?? ['youtube', 'tiktok', 'instagram', 'x']));
$per = max(1, min(8, (int) ($in['per'] ?? 5)));

$apify = trim((string) az_setting('apify_token', $config['apify_token'] ?? ''));
$ytKey = trim((string) az_setting('youtube_key', $config['youtube_api_key'] ?? ''));
$today = date('Ymd');
$used = (int) (az_get('social-usage')[$today] ?? 0);
$dailyCap = (int) az_setting('social_daily_limit', 150);

function httpjson($url, $headers = [], $post = null, $timeout = 15) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => $timeout, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_HTTPHEADER => $headers]);
    if ($post !== null) { curl_setopt($ch, CURLOPT_POST, true); curl_setopt($ch, CURLOPT_POSTFIELDS, $post); }
    $b = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return [$code, json_decode((string) $b, true)];
}

// Run several Apify search actors at once (one shared time budget).
function apify_search($token, $jobs, $timeout = 45) {
    $mh = curl_multi_init();
    $hs = [];
    foreach ($jobs as $k => [$actor, $input]) {
        $ch = curl_init('https://api.apify.com/v2/acts/' . $actor . '/run-sync-get-dataset-items?format=json&clean=true&timeout=' . $timeout . '&maxTotalChargeUsd=0.3');
        curl_setopt_array($ch, [
            CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => $timeout + 15, CURLOPT_CONNECTTIMEOUT => 8,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $token],
            CURLOPT_POSTFIELDS => json_encode($input),
        ]);
        curl_multi_add_handle($mh, $ch);
        $hs[$k] = $ch;
    }
    do { $st = curl_multi_exec($mh, $run); if ($run) curl_multi_select($mh, 1.0); } while ($run && $st === CURLM_OK);
    $res = [];
    foreach ($hs as $k => $ch) {
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $body = curl_multi_getcontent($ch);
        $j = json_decode((string) $body, true);
        if ($code < 200 || $code >= 300 || !is_array($j)) {
            error_log('video-search Apify ' . $jobs[$k][0] . ' ' . $code . ': ' . substr((string) $body, 0, 200));
            $j = [];
        }
        $res[$k] = array_values(array_filter($j, fn($i) => is_array($i) && empty($i['error']) && empty($i['noResults'])));
        curl_multi_remove_handle($mh, $ch);
    }
    curl_multi_close($mh);
    return $res;
}

$videos = [];
$errors = [];

// ---------- YouTube — free Data API when a key is set, otherwise through Apify ----------
$ytViaApify = false;
if (in_array('youtube', $want)) {
    if ($ytKey === '') {
        $ytViaApify = true;   // no Data API key: fall back to the Apify YouTube scraper below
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
                $videos[] = [
                    'platform' => 'youtube', 'url' => 'https://www.youtube.com/watch?v=' . $vid,
                    'title' => $sn['title'] ?? '', 'author' => $sn['channelTitle'] ?? '', 'published' => $sn['publishedAt'] ?? '',
                    'views' => (int) ($stats[$vid]['statistics']['viewCount'] ?? 0),
                    'thumbnail' => $sn['thumbnails']['medium']['url'] ?? ($sn['thumbnails']['default']['url'] ?? ''),
                ];
            }
        } elseif ($c !== 200) {
            $errors['youtube'] = 'API ' . $c;
        }
    }
}

// ---------- Apify platforms (TikTok, Instagram, X, Facebook) ----------
$jobs = [];
$apifyPlatforms = array_merge($ytViaApify ? ['youtube'] : [], array_values(array_intersect(['tiktok', 'instagram', 'x', 'facebook'], $want)));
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
}

if ($jobs) {
    $r = apify_search($apify, $jobs);

    foreach (($r['youtube'] ?? []) as $v) {
        $u = $v['url'] ?? ($v['id'] ? 'https://www.youtube.com/watch?v=' . $v['id'] : '');
        if (!$u) continue;
        $videos[] = ['platform' => 'youtube', 'url' => $u, 'title' => (string) ($v['title'] ?? ''),
            'author' => $v['channelName'] ?? ($v['channelUsername'] ?? ''), 'published' => $v['date'] ?? '',
            'views' => (int) ($v['viewCount'] ?? 0), 'thumbnail' => $v['thumbnailUrl'] ?? ''];
    }
    foreach (($r['tiktok'] ?? []) as $v) {
        $u = $v['webVideoUrl'] ?? '';
        if (!$u) continue;
        $videos[] = ['platform' => 'tiktok', 'url' => $u, 'title' => mb_substr(trim((string) ($v['text'] ?? '')), 0, 140),
            'author' => $v['authorMeta']['nickName'] ?? ($v['authorMeta']['name'] ?? ''), 'published' => $v['createTimeISO'] ?? '',
            'views' => (int) ($v['playCount'] ?? 0), 'thumbnail' => $v['videoMeta']['coverUrl'] ?? ($v['covers'][0] ?? '')];
    }
    foreach (($r['instagram'] ?? []) as $v) {
        $u = $v['url'] ?? '';
        if (!$u) continue;
        if (($v['type'] ?? '') !== 'Video' && empty($v['videoUrl'])) continue; // keep reels/videos only
        $videos[] = ['platform' => 'instagram', 'url' => $u, 'title' => mb_substr(trim((string) ($v['caption'] ?? '')), 0, 140),
            'author' => $v['ownerUsername'] ?? '', 'published' => $v['timestamp'] ?? '',
            'views' => (int) ($v['videoViewCount'] ?? ($v['videoPlayCount'] ?? 0)), 'thumbnail' => $v['displayUrl'] ?? ''];
    }
    foreach (($r['x'] ?? []) as $v) {
        $u = $v['url'] ?? ($v['twitterUrl'] ?? '');
        if (!$u) continue;
        $videos[] = ['platform' => 'x', 'url' => $u, 'title' => mb_substr(trim((string) ($v['text'] ?? ($v['full_text'] ?? ''))), 0, 140),
            'author' => $v['author']['userName'] ?? ($v['author']['name'] ?? ''), 'published' => $v['createdAt'] ?? '',
            'views' => (int) ($v['viewCount'] ?? 0), 'thumbnail' => $v['extendedEntities']['media'][0]['media_url_https'] ?? ''];
    }
    foreach (($r['facebook'] ?? []) as $v) {
        $u = $v['url'] ?? ($v['postUrl'] ?? ($v['facebookUrl'] ?? ''));
        if (!$u) continue;
        $videos[] = ['platform' => 'facebook', 'url' => $u, 'title' => mb_substr(trim((string) ($v['text'] ?? ($v['message'] ?? ''))), 0, 140),
            'author' => $v['pageName'] ?? ($v['user']['name'] ?? ''), 'published' => $v['time'] ?? '',
            'views' => (int) ($v['viewsCount'] ?? 0), 'thumbnail' => $v['thumbnail'] ?? ''];
    }
    // One unit of the daily social budget for this Apify search run.
    az_update('social-usage', function ($u) { $d = date('Ymd'); $u[$d] = ($u[$d] ?? 0) + 1; return array_slice($u, -31, null, true); });
}

// Rank: most-viewed first, across all platforms.
usort($videos, fn($a, $b) => ($b['views'] <=> $a['views']));

out(['ok' => true, 'query' => $query, 'count' => count($videos), 'videos' => $videos, 'errors' => $errors]);
