/* Andaluz AI – voice responses in the chat window.
   Adds the agent's own small picture to the message bar (between "+" and the text box). Tapping it turns
   voice responses on or off; when on, every new agent answer is read aloud in the answer's language.
   A small tip above the picture says whether voice responses are on. Works with js/main.js (chat). */
(function () {
  var TXT = {
    en: { on: 'Voice responses enabled', off: 'Voice responses disabled', tapOff: 'Tap to turn off', tapOn: 'Tap to turn on', label: 'Voice responses' },
    pt: { on: 'Respostas por voz ativadas', off: 'Respostas por voz desativadas', tapOff: 'Toque para desativar', tapOn: 'Toque para ativar', label: 'Respostas por voz' },
    es: { on: 'Respuestas por voz activadas', off: 'Respuestas por voz desactivadas', tapOff: 'Toca para desactivar', tapOn: 'Toca para activar', label: 'Respuestas por voz' },
    fr: { on: 'Réponses vocales activées', off: 'Réponses vocales désactivées', tapOff: 'Touchez pour désactiver', tapOn: 'Touchez pour activer', label: 'Réponses vocales' },
    de: { on: 'Sprachantworten aktiviert', off: 'Sprachantworten deaktiviert', tapOff: 'Zum Ausschalten tippen', tapOn: 'Zum Einschalten tippen', label: 'Sprachantworten' },
    it: { on: 'Risposte vocali attivate', off: 'Risposte vocali disattivate', tapOff: 'Tocca per disattivare', tapOn: 'Tocca per attivare', label: 'Risposte vocali' }
  };
  var LOCALE = { en: 'en-US', pt: 'pt-PT', es: 'es-ES', fr: 'fr-FR', de: 'de-DE', it: 'it-IT' };
  var WORDS = {
    en: ['the', 'and', 'you', 'your', 'is', 'are', 'for', 'with', 'this', 'that', 'can', 'will'],
    pt: ['que', 'não', 'para', 'com', 'uma', 'você', 'seu', 'sua', 'está', 'são', 'também', 'mais'],
    es: ['que', 'para', 'con', 'una', 'tu', 'puedes', 'está', 'son', 'también', 'más', 'el', 'los'],
    fr: ['le', 'les', 'des', 'est', 'vous', 'votre', 'pour', 'avec', 'une', 'pas', 'sont', 'aussi'],
    de: ['der', 'die', 'und', 'ist', 'sie', 'ihr', 'für', 'mit', 'eine', 'nicht', 'sind', 'auch'],
    it: ['che', 'per', 'con', 'una', 'il', 'sono', 'anche', 'più', 'tuo', 'tua', 'puoi', 'gli']
  };
  var synth = window.speechSynthesis;
  function lang() { var l = window.AZ_LANG || document.documentElement.getAttribute('lang') || 'en'; return TXT[l] ? l : 'en'; }
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function enabled() { return get('az_voice') !== '0'; }   // on unless the visitor turned it off

  var css = document.createElement('style');
  css.textContent =
    '.chat__bar .az-vsep{flex:none;width:1px;height:26px;background:rgba(11,26,69,.14)}' +
    '.az-voice{position:relative;flex:none;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:#E8FBF2;cursor:pointer;' +
      'box-shadow:0 0 0 3px #E8FBF2;transition:transform .15s ease}' +
    '.az-voice:hover{transform:scale(1.05)}' +
    '.az-voice img{display:block;width:100%;height:100%;border-radius:50%;object-fit:cover;object-position:top}' +
    '.az-voice__badge{position:absolute;right:-3px;bottom:-3px;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;' +
      'background:#00C853;border:2px solid #fff;color:#fff}' +
    '.az-voice.is-off .az-voice__badge{background:#9AA3B5}' +
    '.az-voice.is-speaking .az-voice__badge{animation:azVoicePulse 1s ease-in-out infinite}' +
    '@keyframes azVoicePulse{0%,100%{box-shadow:0 0 0 0 rgba(0,200,83,.55)}50%{box-shadow:0 0 0 5px rgba(0,200,83,0)}}' +
    '.az-voice-tip{position:absolute;left:.95rem;bottom:calc(100% - .2rem);z-index:6;display:flex;align-items:center;gap:.7rem;' +
      'min-width:230px;max-width:calc(100% - 1.9rem);padding:.65rem .95rem .65rem .8rem;border:1px solid rgba(0,200,83,.22);border-radius:14px;' +
      'background:#F4FCF7;box-shadow:0 10px 26px rgba(11,26,69,.12);color:#0B1A45;opacity:0;transform:translateY(6px);pointer-events:none;' +
      'transition:opacity .2s ease,transform .2s ease}' +
    '.az-voice-tip.is-on{opacity:1;transform:none}' +
    '.az-voice-tip::after{content:"";position:absolute;left:var(--azv-x,58px);bottom:-8px;width:14px;height:14px;background:#F4FCF7;' +
      'border-right:1px solid rgba(0,200,83,.22);border-bottom:1px solid rgba(0,200,83,.22);transform:translateX(-50%) rotate(45deg)}' +
    '.az-voice-tip__ic{flex:none;color:#00C853}' +
    '.az-voice-tip__t{display:block;font-size:.92rem;font-weight:700;line-height:1.25}' +
    '.az-voice-tip__s{display:block;font-size:.82rem;color:rgba(11,26,69,.68);line-height:1.3}' +
    '.az-voice-tip__ic{display:grid;place-items:center}';
  document.head.appendChild(css);

  var ICON_ON = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/></svg>';
  var ICON_OFF = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
  var ICON_TIP = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 9.5v5h3.8l5.2 4.5v-14L7.3 9.5z"/><path d="M15.8 8.8a4.6 4.6 0 0 1 0 6.4M18.8 6a8.6 8.6 0 0 1 0 12"/></svg>';

  var btn, img, badge, tip, tipTimer, form, current = null, queue = [];

  function build() {
    form = document.getElementById('chatForm');
    var add = document.getElementById('chatAttachToggle'), input = document.getElementById('chatMessage'), mic = document.getElementById('chatMic');
    if (!form || !add || !input || document.querySelector('.az-voice')) return false;
    btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'az-voice';
    img = document.createElement('img'); img.alt = '';
    badge = document.createElement('span'); badge.className = 'az-voice__badge';
    btn.appendChild(img); btn.appendChild(badge);
    var sep1 = document.createElement('span'); sep1.className = 'az-vsep'; sep1.setAttribute('aria-hidden', 'true');
    form.insertBefore(btn, input);
    form.insertBefore(sep1, input);
    if (mic) { var sep2 = document.createElement('span'); sep2.className = 'az-vsep'; sep2.setAttribute('aria-hidden', 'true'); form.insertBefore(sep2, mic); }
    tip = document.createElement('div'); tip.className = 'az-voice-tip'; tip.setAttribute('role', 'status');
    tip.innerHTML = '<span class="az-voice-tip__ic">' + ICON_TIP + '</span><div><strong class="az-voice-tip__t"></strong><span class="az-voice-tip__s"></span></div>';
    form.parentNode.appendChild(tip);
    btn.addEventListener('click', function () {
      set('az_voice', enabled() ? '0' : '1');
      if (!enabled()) stop();
      paint(); showTip();
    });
    syncAvatar();
    var head = document.querySelector('#chat .chat__avatar');
    if (head && window.MutationObserver) new MutationObserver(syncAvatar).observe(head, { attributes: true, attributeFilter: ['src'] });
    paint();
    return true;
  }
  // The same small picture as the agent's picture in the chat header.
  function syncAvatar() {
    var head = document.querySelector('#chat .chat__avatar');
    if (img && head && head.getAttribute('src') && img.getAttribute('src') !== head.getAttribute('src')) img.src = head.getAttribute('src');
  }
  function paint() {
    if (!btn) return;
    var t = TXT[lang()], on = enabled();
    btn.classList.toggle('is-off', !on);
    badge.innerHTML = on ? ICON_ON : ICON_OFF;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', t.label + ': ' + (on ? t.on : t.off));
    btn.title = t.label;
    tip.querySelector('.az-voice-tip__t').textContent = on ? t.on : t.off;
    tip.querySelector('.az-voice-tip__s').textContent = on ? t.tapOff : t.tapOn;
  }
  function showTip() {
    if (!tip || !btn) return;
    paint();
    var fr = form.parentNode.getBoundingClientRect(), br = btn.getBoundingClientRect(), tr = tip.getBoundingClientRect();
    var tipLeft = tr.left || (fr.left + 15);
    tip.style.setProperty('--azv-x', Math.max(18, Math.round(br.left + br.width / 2 - tipLeft)) + 'px');
    tip.classList.add('is-on');
    clearTimeout(tipTimer);
    tipTimer = setTimeout(function () { tip.classList.remove('is-on'); }, 3500);
  }

  // ---- reading answers aloud ----
  function detect(text) {
    var words = String(text).toLowerCase().match(/[a-zà-öø-ÿ]+/g) || [], best = lang(), bestN = 0;
    Object.keys(WORDS).forEach(function (l) {
      var n = 0, set = WORDS[l];
      for (var i = 0; i < words.length && i < 400; i++) if (set.indexOf(words[i]) > -1) n++;
      if (n > bestN) { bestN = n; best = l; }
    });
    return best;
  }
  function voiceFor(l) {
    var vs = synth ? synth.getVoices() : [], loc = LOCALE[l].toLowerCase(), code = l;
    var pick = null;
    vs.forEach(function (v) {
      var vl = String(v.lang || '').toLowerCase().replace('_', '-');
      if (!pick && vl === loc) pick = v;
    });
    if (!pick) vs.forEach(function (v) { if (!pick && String(v.lang || '').toLowerCase().indexOf(code) === 0) pick = v; });
    return pick;
  }
  function clean(text) {
    return String(text).replace(/[▶■⏸🎧🙏↧]/g, ' ').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
      .replace(/https?:\/\/\S+/g, ' ').replace(/[*_#`>|]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function chunks(text) {
    var parts = text.match(/[^.!?;:]+[.!?;:]*\s*/g) || [text], out = [], cur = '';
    parts.forEach(function (p) { if ((cur + p).length > 220 && cur) { out.push(cur); cur = p; } else cur += p; });
    if (cur.trim()) out.push(cur);
    return out;
  }
  function stop() {
    queue = [];
    if (synth) { try { synth.cancel(); } catch (e) {} }
    if (btn) btn.classList.remove('is-speaking');
  }
  function speak(text) {
    if (!synth || !window.SpeechSynthesisUtterance || !enabled()) return;
    text = clean(text);
    if (!text) return;
    stop();
    var l = detect(text), v = voiceFor(l);
    queue = chunks(text);
    var next = function () {
      if (!queue.length || !enabled()) { if (btn) btn.classList.remove('is-speaking'); return; }
      var u = new SpeechSynthesisUtterance(queue.shift());
      u.lang = LOCALE[l]; if (v) u.voice = v;
      u.rate = 1; u.pitch = 1;
      u.onend = next; u.onerror = function () { if (btn) btn.classList.remove('is-speaking'); };
      if (btn) btn.classList.add('is-speaking');
      synth.speak(u);
    };
    next();
  }
  if (synth) { try { synth.getVoices(); synth.addEventListener && synth.addEventListener('voiceschanged', function () { synth.getVoices(); }); } catch (e) {} }

  // A new answer has finished when main.js removes its typing cursor ("az-cursor").
  function watch() {
    var body = document.getElementById('chatBody');
    if (!body || !window.MutationObserver) return;
    new MutationObserver(function (list) {
      list.forEach(function (m) {
        if (m.type !== 'attributes' || m.attributeName !== 'class') return;
        var el = m.target;
        if (el.classList && el.classList.contains('az-answer') && !el.classList.contains('az-cursor') &&
            String(m.oldValue || '').indexOf('az-cursor') > -1 && !el.getAttribute('data-az-spoken')) {
          el.setAttribute('data-az-spoken', '1');
          speak(el.innerText || el.textContent || '');
        }
      });
    }).observe(body, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  }

  function start() {
    if (!build()) return;
    watch();
    // The tip shows once each time the chat window opens; speech stops when the chat closes.
    var chat = document.getElementById('chat');
    if (chat && window.MutationObserver) {
      new MutationObserver(function () {
        if (chat.hidden) { stop(); if (tip) tip.classList.remove('is-on'); }
        else { syncAvatar(); setTimeout(showTip, 450); }
      }).observe(chat, { attributes: true, attributeFilter: ['hidden'] });
    }
    // A new message from the visitor stops the answer being read.
    if (form) form.addEventListener('submit', stop, true);
    document.addEventListener('az:lang', paint);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
