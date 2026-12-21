/*
 * js/video-search.js  —  "Find videos about X" for the live agents.
 *
 * Self-contained: it does NOT touch the main chat engine. When the user asks an
 * agent to find/search videos, it intercepts that one message, calls
 * api/video-search.php (start + poll), and shows the ranked candidate videos as
 * cards in the chat. Tapping "Analyze" on a card drops that video's URL into the
 * normal chat flow, so the existing link reader (api/link.php) transcribes the
 * audio, looks at the frames and reads the comments — exactly as a pasted link does.
 *
 * Self-sufficient: it needs no change to main.js. It only reads the chat DOM
 * (#chatForm, #chatMessage, #chatBody). If main.js ever exposes
 * window.AZ_CHAT.liveEndpoint() it will use it to be more precise; otherwise it
 * acts whenever a clear video-search request is typed into the chat.
 */
(function () {
  'use strict';
  if (window.__azVideoSearch) return;
  window.__azVideoSearch = true;

  var ALL = ['youtube', 'tiktok', 'instagram', 'x', 'facebook'];
  var PER = 3; // videos per platform

  var VIDEO = /\b(videos?|clips?|reels?|shorts|tiktoks?)\b/i;   // "shorts" only: "short answers" is not a video request
  var VERB = /\b(find|search|searching|look|looking|show|get|fetch|recommend|suggest)\b/i;
  var PLATWORD = /\b(youtube|tiktok|instagram|facebook)\b/i;

  function hasUrl(t) { return /https?:\/\//i.test(t); }

  function isVideoSearch(t) {
    if (!t || hasUrl(t)) return false;
    if (VIDEO.test(t) && (VERB.test(t) || /\b(about|on|for)\b/i.test(t))) return true;
    if (PLATWORD.test(t) && VERB.test(t)) return true;
    return false;
  }

  function pickPlatforms(t) {
    var p = [];
    if (/\byoutube\b/i.test(t)) p.push('youtube');
    if (/\btiktok\b/i.test(t)) p.push('tiktok');
    if (/\b(instagram|insta)\b/i.test(t)) p.push('instagram');
    if (/\b(twitter|x\.com|\btweets?\b)\b/i.test(t)) p.push('x');
    if (/\b(facebook|fb)\b/i.test(t)) p.push('facebook');
    return p.length ? p : ALL.slice();
  }

  function extractQuery(t) {
    var q = t.trim();
    // Drop platform phrases first, along with any "on/from" before and "and/or" joining them.
    q = q.replace(/\b(?:on|from|in|via)?\s*(?:youtube|tiktok|instagram|insta|facebook|fb|twitter|x\.com)\b(?:\s*(?:and|or|,|&)\s*)?/ig, ' ');
    q = q.replace(/^\s*(?:please\s+|can you\s+|could you\s+|i (?:want|need)(?: you)?(?: to)?\s+)+/i, '');
    q = q.replace(/\b(?:find|search(?:ing)?|look(?:ing)?|show|get|fetch|recommend|suggest|pull up)\b/ig, ' ');
    q = q.replace(/\b(?:some|a few|me|any)\b/ig, ' ');
    q = q.replace(/\b(?:videos?|clips?|reels?|shorts|tiktoks?)\b/ig, ' ');
    q = q.replace(/[?!.]+\s*$/, '').replace(/\s+/g, ' ').trim();
    // Strip only a LEADING connector (so "about X" -> "X" but "remedies for X" is kept whole),
    // and any dangling conjunction left at the ends.
    q = q.replace(/^(?:about|for|on|of|regarding)\s+/i, '');
    q = q.replace(/^(?:and|or|the)\s+/i, '').replace(/\s+(?:and|or|on|of|for)$/i, '').trim();
    return q || t.trim();
  }

  var PLAT_LABEL = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', x: 'X', facebook: 'Facebook' };
  var PLAT_COLOR = { youtube: '#ff0000', tiktok: '#111', instagram: '#c13584', x: '#111', facebook: '#1877f2' };

  function fmtViews(n) {
    n = +n || 0;
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K';
    return String(n);
  }

  function esc(s) { var d = document.createElement('div'); d.textContent = String(s == null ? '' : s); return d.innerHTML; }

  var style = document.createElement('style');
  style.textContent =
    '.az-vs{align-self:stretch;margin:6px 0 6px 44px;max-width:560px}' +
    '.az-vs__head{font-size:.82rem;color:#5B6478;margin:0 0 6px 2px}' +
    '.az-vs__grid{display:flex;flex-direction:column;gap:8px}' +
    '.az-vc{display:flex;gap:10px;align-items:center;background:#fff;border:1px solid rgba(11,26,69,.12);border-radius:12px;padding:8px;animation:azFade .25s ease}' +
    '.az-vc__thumb{flex:none;width:92px;height:62px;border-radius:8px;object-fit:cover;background:#eef1f4}' +
    '.az-vc__body{min-width:0;flex:1}' +
    '.az-vc__title{font-size:.86rem;font-weight:600;color:#0B1A45;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
    '.az-vc__meta{display:flex;align-items:center;gap:8px;margin-top:3px;font-size:.72rem;color:rgba(11,26,69,.6)}' +
    '.az-vc__badge{color:#fff;border-radius:5px;padding:1px 6px;font-size:.66rem;font-weight:700;letter-spacing:.3px}' +
    '.az-vc__btn{flex:none;align-self:center;border:0;border-radius:9px;background:#0B1A45;color:#fff;font-size:.78rem;font-weight:600;padding:8px 12px;cursor:pointer;white-space:nowrap}' +
    '.az-vc__btn:hover{background:#15265f}' +
    '.az-vc__btn[disabled]{opacity:.55;cursor:default}' +
    '.az-vs__note{font-size:.78rem;color:#5B6478;margin:4px 2px 0}';
  document.head.appendChild(style);

  function apiHeaders() {
    var h = { 'Content-Type': 'application/json' };
    try { if (window.AZ_ADMIN && window.AZ_ADMIN.csrf) h['X-AZ-CSRF'] = window.AZ_ADMIN.csrf; } catch (e) {}
    return h;
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function scrollDown() {
    var b = document.getElementById('chatBody');
    if (b) b.scrollTop = b.scrollHeight;
  }

  function analyze(url, btn) {
    var box = document.getElementById('chatMessage');
    var form = document.getElementById('chatForm');
    if (!box || !form) return;
    if (btn) { btn.disabled = true; btn.textContent = 'Analyzing…'; }
    box.value = 'Analyze this video: ' + url;
    try { box.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }

  function renderCards(wrap, videos, note) {
    wrap.innerHTML = '';
    var head = document.createElement('p');
    head.className = 'az-vs__head';
    head.textContent = note || ('Found ' + videos.length + ' video' + (videos.length === 1 ? '' : 's') + ' — tap Analyze to have me watch one:');
    wrap.appendChild(head);
    var grid = document.createElement('div');
    grid.className = 'az-vs__grid';
    videos.forEach(function (v) {
      var card = document.createElement('div');
      card.className = 'az-vc';
      var thumbHtml = v.thumbnail ? '<img class="az-vc__thumb" src="' + esc(v.thumbnail) + '" alt="" referrerpolicy="no-referrer">' : '<div class="az-vc__thumb"></div>';
      card.innerHTML =
        thumbHtml +
        '<div class="az-vc__body">' +
        '<div class="az-vc__title">' + esc(v.title || '(untitled)') + '</div>' +
        '<div class="az-vc__meta">' +
        '<span class="az-vc__badge" style="background:' + (PLAT_COLOR[v.platform] || '#555') + '">' + esc(PLAT_LABEL[v.platform] || v.platform) + '</span>' +
        (v.author ? '<span>@' + esc(v.author) + '</span>' : '') +
        (v.views ? '<span>' + fmtViews(v.views) + ' views</span>' : '') +
        '</div></div>';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'az-vc__btn';
      btn.textContent = 'Analyze';
      btn.addEventListener('click', function () { analyze(v.url, btn); });
      card.appendChild(btn);
      var thumbImg = card.querySelector('img.az-vc__thumb'); // hide broken thumbnails (CSP-safe, no inline handler)
      if (thumbImg) thumbImg.addEventListener('error', function () { this.style.visibility = 'hidden'; });
      grid.appendChild(card);
    });
    wrap.appendChild(grid);
    scrollDown();
  }

  function setNote(wrap, text) {
    var head = wrap.querySelector('.az-vs__head');
    if (!head) { head = document.createElement('p'); head.className = 'az-vs__head'; wrap.appendChild(head); }
    head.textContent = text;
  }

  async function runSearch(query, platforms) {
    var body = document.getElementById('chatBody');
    if (!body) return;

    // User's message bubble.
    var ub = document.createElement('div');
    ub.className = 'bubble bubble--user';
    ub.textContent = query && query !== '' ? ('Find videos about: ' + query) : 'Find videos';
    body.appendChild(ub);

    var wrap = document.createElement('div');
    wrap.className = 'az-vs';
    setNote(wrap, 'Searching ' + platforms.map(function (p) { return PLAT_LABEL[p] || p; }).join(', ') + ' for “' + query + '”…');
    body.appendChild(wrap);
    scrollDown();

    var res;
    try {
      res = await fetch('api/video-search.php', {
        method: 'POST', credentials: 'same-origin', headers: apiHeaders(),
        body: JSON.stringify({ action: 'start', query: query, platforms: platforms, per: PER })
      }).then(function (r) { return r.json(); });
    } catch (e) { setNote(wrap, 'Sorry — the video search could not start. Please try again.'); return; }

    if (!res || !res.ok) { setNote(wrap, 'Sorry — the video search could not start.'); return; }

    if (res.videos && res.videos.length) renderCards(wrap, res.videos, 'Searching… ' + res.videos.length + ' so far:');

    var token = res.token;
    if (!token || res.done) {
      finish(wrap, res.videos || [], res.errors);
      return;
    }

    // Poll until all platforms are done (backend ages the job out at ~3 min).
    for (var i = 0; i < 45; i++) {
      await sleep(4000);
      var p;
      try {
        p = await fetch('api/video-search.php', {
          method: 'POST', credentials: 'same-origin', headers: apiHeaders(),
          body: JSON.stringify({ action: 'poll', token: token })
        }).then(function (r) { return r.json(); });
      } catch (e) { continue; }
      if (!p || !p.ok) continue;
      if (p.videos && p.videos.length) {
        renderCards(wrap, p.videos, p.done ? null : ('Searching… ' + p.videos.length + ' so far:'));
      } else if (!p.done) {
        setNote(wrap, 'Searching… (' + (p.pending || []).map(function (x) { return PLAT_LABEL[x] || x; }).join(', ') + ')');
      }
      if (p.done) { finish(wrap, p.videos || [], p.errors); return; }
    }
    finish(wrap, [], null);
  }

  function finish(wrap, videos, errors) {
    if (videos && videos.length) {
      renderCards(wrap, videos, null);
    } else {
      setNote(wrap, 'I couldn’t find matching videos for that. Try different words, or name a platform (e.g. “on YouTube”).');
    }
  }

  function liveActive() {
    // If main.js exposes the hook, trust it. Otherwise act whenever the chat is present —
    // a video-search request is only intercepted on an explicit match anyway.
    try {
      if (window.AZ_CHAT && typeof window.AZ_CHAT.liveEndpoint === 'function') return !!window.AZ_CHAT.liveEndpoint();
    } catch (e) {}
    return !!document.getElementById('chatBody');
  }

  function onSubmitCapture(e) {
    var box = document.getElementById('chatMessage');
    if (!box) return;
    var text = (box.value || '').trim();
    if (!text || !liveActive() || !isVideoSearch(text)) return; // let the normal chat handle it
    e.preventDefault();
    e.stopImmediatePropagation();
    box.value = '';
    try { box.dispatchEvent(new Event('input', { bubbles: true })); } catch (ev) {}
    var platforms = pickPlatforms(text);
    var query = extractQuery(text);
    runSearch(query, platforms);
  }

  function bind() {
    var form = document.getElementById('chatForm');
    if (!form || form.__azVsBound) return;
    form.__azVsBound = true;
    form.addEventListener('submit', onSubmitCapture, true); // capture: runs before main.js's handler
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
  // In case the form is enhanced later.
  setTimeout(bind, 1500);
})();
