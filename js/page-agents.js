/* Andaluz AI – agents on the homepage and the Agents page.
   1) Cards for the agents the administrator put on the page (admin window → Agents → Agents page), in the same design.
   2) Search in every site language: capital letters and accents are ignored ("quimico" finds "Químico"), the visitor can
      type in the page language or in English, and topic words ("impuestos", "chemistry", "plantas") find the right agent. */
(function () {
  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  // Topic words of the original agents, in English, Spanish, Portuguese, French, German and Italian.
  var TOPICS = {
    naturopath: 'naturopath naturopathy natural health wellness wellbeing herbs herbal plants nutrition diet food remedies detox prevention ' +
      'holistic integrative body stress sleep naturopata naturopatia salud bienestar hierbas plantas medicinales nutricion dieta alimentacion ' +
      'remedios naturales prevencion saude bem estar ervas nutricao alimentacao naturopathe naturopathie sante bien etre plantes ' +
      'alimentation remedes naturheilkunde naturheilkundlerin gesundheit wohlbefinden krauter pflanzen ernahrung salute benessere erbe ' +
      'piante nutrizione alimentazione rimedi prevencao vorbeugung pravention praevention prevenzione',
    accountant: 'accountant accounting finance financial money taxes tax invoice invoices budget bookkeeping balance payroll vat expenses ' +
      'income business company contador contable contabilidad finanzas dinero impuestos factura facturas presupuesto nomina iva gastos ' +
      'ingresos empresa contabilista contabilidade financas dinheiro impostos fatura faturas orcamento despesas receitas comptable ' +
      'comptabilite finances argent impots facture budget paie tva depenses revenus entreprise buchhalter buchhaltung finanzen geld ' +
      'steuern rechnung haushalt lohn mwst ausgaben einnahmen firma contabile contabilita finanza soldi tasse fattura bilancio stipendi ' +
      'spese entrate azienda',
    scientist: 'scientist science research study studies experiment hypothesis data analysis physics biology math method paper ' +
      'cientifico cientifica ciencia investigacion estudio experimento hipotesis datos analisis fisica biologia matematicas cientista ' +
      'investigacao pesquisa estudo hipotese dados analise scientifique recherche etude experience hypothese donnees analyse physique ' +
      'wissenschaftler wissenschaftlerin wissenschaft forschung studie experiment hypothese daten analyse physik biologie scienziato ' +
      'scienziata scienza ricerca studio esperimento ipotesi dati analisi fisica',
    chemist: 'chemist chemistry chemical chemicals molecule molecules formula formulation reaction lab laboratory materials compound ' +
      'elements quimico quimica sustancias molecula moleculas formula formulacion reaccion laboratorio materiales compuesto elementos ' +
      'substancias reacao materiais composto chimiste chimie chimique molecule reaction laboratoire materiaux compose chemiker chemie ' +
      'chemisch molekul reaktion labor materialien verbindung chimico chimica molecola reazione laboratorio materiali composto'
  };
  // The card's texts in every site language (the card may currently show any of them).
  function translations(text) {
    var T = window.AZ_I18N, out = [];
    if (!T || !T.pt) return '';
    var langs = Object.keys(T), nt = ' ' + norm(text) + ' ';
    Object.keys(T.pt).forEach(function (en) {
      var forms = [en].concat(langs.map(function (l) { return T[l][en] || ''; }));
      for (var i = 0; i < forms.length; i++) {
        var f = norm(forms[i]);
        if (f.length > 2 && nt.indexOf(' ' + f + ' ') > -1) { out.push(forms.join(' ')); break; }
      }
    });
    return out.join(' ');
  }
  function index(card) {
    var txt = card.textContent || '';
    if (card._azTxt === txt && card._azIdx) return card._azIdx;
    var btn = card.querySelector('[data-agent]');
    var key = String(card.getAttribute('data-key') || (btn && btn.getAttribute('data-agent')) || '').toLowerCase();
    card._azTxt = txt;
    card._azIdx = ' ' + norm(txt + ' ' + translations(txt) + ' ' + (TOPICS[key] || '') + ' ' + (card.getAttribute('data-keywords') || '')) + ' ';
    return card._azIdx;
  }
  // Used by the search box (js/main.js): every word typed must be found on the card, in any of the site languages.
  window.AZ_searchMatch = function (card, query) {
    var words = norm(query).split(' ').filter(Boolean);
    if (!words.length) return true;
    var idx = index(card);
    return words.every(function (w) { return idx.indexOf(w) > -1; });
  };

  // Agent cards = the agents of the administrator's agent list, in the administrator's order, with the names, texts and
  // pictures given in the admin window, translated into the visitor's language (api/agent.php?list=1).
  var ORIGINALS = { naturopath: 1, accountant: 1, scientist: 1, chemist: 1 };
  function setText($el, text) {
    if (!$el.length || !text) return;
    $el.each(function () { this.textContent = text; });   // a new text node: the site translator leaves the agent's own words alone
  }
  function lang() { return window.AZ_LANG || document.documentElement.getAttribute('lang') || 'en'; }
  // Writes the administrator's texts in the page language (their translations come from the server).
  function paint(el) {
    var c = el._azCard;
    if (!c) return;
    var tr = (c.i18n && (c.i18n[lang()] || c.i18n.en)) || {}, $el = $(el);
    var name = tr.name || c.name, label = tr.label || c.label, desc = tr.description || c.description;
    setText($el.find('.card-title'), name);
    setText($el.find('.card-label'), label);
    setText($el.find('.card-text'), desc);
    if (name) $el.find('.service-card__media img').attr('alt', name);
  }
  $(function () {
    var $grid = $('[data-extra-agents]').first();
    if (!$grid.length || !window.fetch) return;
    var originals = {};
    $grid.children('[data-category]').each(function () {
      var k = String($(this).find('[data-agent]').first().attr('data-agent') || '').toLowerCase();
      if (ORIGINALS[k]) { originals['o:' + k] = this; $(this).attr('data-key', k); }
    });
    // The chat window shows the name the card shows.
    var chatCard = null;
    $grid.on('click', '[data-agent]', function () {
      chatCard = $(this).closest('[data-category]')[0];
      var t = $.trim($(chatCard).find('.card-title').first().text());
      var $img = $(chatCard).find('.service-card__media img, img').first();
      var pic = $img.attr('src') || '';
      setTimeout(function () {
        if (t) $('#chatName').text(t);
        if (pic && window.AZ_setAvatar) window.AZ_setAvatar(pic);   // the agent's own picture from the administrator
        if (window.AZ_greet) window.AZ_greet();
      }, 0);
    });
    $(document).on('az:lang', function () {
      setTimeout(function () {
        $grid.children('[data-category]').each(function () { paint(this); });
        if (window.AZ_homeSearchRun) window.AZ_homeSearchRun();
        // An open chat takes the card's name and greeting in the new language.
        var t = chatCard ? $.trim($(chatCard).find('.card-title').first().text()) : '';
        if (t && !$('#chat').prop('hidden')) { $('#chatName').text(t); if (window.AZ_greet) window.AZ_greet(); }
      }, 0);
    });
    fetch('api/agent.php?list=1', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.cards) return;
      var used = {};
      j.cards.forEach(function (c) {
        var el;
        if (c.original) {
          el = originals[c.id];
          if (!el) return;
          used[c.id] = 1;
          if (c.image) $(el).find('.service-card__media img').attr('src', c.image).addClass('az-custom-img');
        } else {
          if (window.AZ_addLiveAgent) window.AZ_addLiveAgent(c.name, 'api/agent.php?agent=' + encodeURIComponent(c.key));
          var $btn = $('<button type="button" class="btn btn-primary agent-btn mt-auto">').attr('data-agent', c.name).text('Talk to the agent')
            .on('click', function () { if (window.AZ_openPublicAgent) window.AZ_openPublicAgent(c.name); });
          var $body = $('<div class="card-body d-flex flex-column">')
            .append($('<span class="card-label">').text('AI agent'))
            .append($('<h3 class="card-title">').text(c.name))
            .append($('<p class="card-text">').text('Specialized AI agent of Andaluz AI.'))
            .append($btn);
          el = $('<div class="col-12 col-sm-6 col-xl-3" data-category="more">').attr('data-key', c.key)
            .append($('<article class="card service-card h-100">').append(
              $('<div class="service-card__media">').append($('<img>').attr({ src: c.image || 'images/logo.png', alt: c.name, loading: 'lazy' })), $body))[0];
        }
        // Search: the agent's words in every language + its keywords
        var words = [c.name, c.label, c.description, c.keywords, String(c.key).replace(/-/g, ' ')];
        $.each(c.i18n || {}, function (l, t) { words.push(t.name, t.label, t.description); });
        $(el).attr('data-keywords', words.filter(Boolean).join(' '));
        el._azCard = c;
        paint(el);
        $grid.append(el);   // appending in list order puts every card in the administrator's order
      });
      // Original cards the administrator removed or hid are taken off the page.
      $.each(originals, function (id, el) { if (!used[id]) $(el).remove(); });
      if (window.AZ_applyLang && window.AZ_LANG) window.AZ_applyLang(window.AZ_LANG); // default texts follow the page language
      if (window.AZ_refreshCards) window.AZ_refreshCards();
      if (window.AZ_homeSearchRun) window.AZ_homeSearchRun();
    }).catch(function () {});
  });
})();

// Homepage search bar (banner of index.html): filters the agent cards below it, in every site language.
(function () {
  function start() {
    var form = document.getElementById('homeSearchForm'), input = document.getElementById('homeSearch'),
        grid = document.getElementById('homeAgents'), none = document.getElementById('homeNoResults');
    if (!form || !input || !grid) return;
    var timer = null;
    // The banner clips its decorations (overflow hidden); never let the browser scroll it when the search box gets focus.
    var banner = form.closest('.explore-banner');
    if (banner) banner.addEventListener('scroll', function () { if (banner.scrollTop || banner.scrollLeft) { banner.scrollTop = 0; banner.scrollLeft = 0; } });
    function run() {
      var q = input.value, shown = 0, cards = grid.querySelectorAll(':scope > [data-category]');
      for (var i = 0; i < cards.length; i++) {
        var ok = !window.AZ_searchMatch || window.AZ_searchMatch(cards[i], q);
        cards[i].style.display = ok ? '' : 'none';
        if (ok) shown++;
      }
      if (none) none.hidden = shown > 0 || !cards.length;
      var chips = document.querySelectorAll('.eb-ex');
      for (var j = 0; j < chips.length; j++) chips[j].classList.toggle('is-on', !!q.trim() && chips[j].textContent.trim() === q.trim());
    }
    function go() {
      run();
      if (!input.value.trim()) return;   // keep the search box in view, with the results right under it
      var hd = document.querySelector('header'), off = hd ? hd.getBoundingClientRect().height : 0;
      window.scrollTo({ top: form.getBoundingClientRect().top + window.pageYOffset - off - 16, behavior: 'smooth' });
    }
    window.AZ_homeSearchRun = run;
    input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 120); });
    form.addEventListener('submit', function (e) { e.preventDefault(); input.blur(); go(); });
    document.querySelectorAll('.eb-ex').forEach(function (b) {
      b.addEventListener('click', function () { input.value = b.textContent.trim(); go(); });
    });
    document.addEventListener('az:lang', function () { setTimeout(run, 0); });
    if (window.MutationObserver) new MutationObserver(function () { setTimeout(run, 0); }).observe(grid, { childList: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

/* ---- Launch countdown pop-up (homepage and Agents page) ----
   Launch: 21 January 2027, 10:00 Portugal time (WET = UTC+0).
   Texts follow the site language (visitor's country by IP or the language picked in the menu);
   the launch time is also shown in the visitor's own local time. Shown once per visit (browser session),
   never after the launch. */
(function () {
  var LAUNCH = Date.UTC(2027, 0, 21, 10, 0, 0);
  if (Date.now() >= LAUNCH) return;
  // Shown on every visit until the launch (client request).

  var T = {
    en: { kicker: 'Launch countdown', t1: 'Our AI agents', t2: 'are launching', t3: 'soon',
      sub: 'Be part of the next generation of intelligent, autonomous agents.',
      d: 'Days', h: 'Hours', m: 'Minutes', s: 'Seconds', local: 'your local time', pt: 'Portugal time',
      btn: 'Explore the agents', close: 'Close' },
    pt: { kicker: 'Contagem decrescente', t1: 'Os nossos agentes de IA', t2: 'estão a chegar', t3: 'em breve',
      sub: 'Faça parte da próxima geração de agentes inteligentes e autónomos.',
      d: 'Dias', h: 'Horas', m: 'Minutos', s: 'Segundos', local: 'a sua hora local', pt: 'hora de Portugal',
      btn: 'Explorar os agentes', close: 'Fechar' },
    es: { kicker: 'Cuenta atrás', t1: 'Nuestros agentes de IA', t2: 'se lanzan', t3: 'muy pronto',
      sub: 'Forma parte de la próxima generación de agentes inteligentes y autónomos.',
      d: 'Días', h: 'Horas', m: 'Minutos', s: 'Segundos', local: 'tu hora local', pt: 'hora de Portugal',
      btn: 'Explorar los agentes', close: 'Cerrar' },
    fr: { kicker: 'Compte à rebours', t1: 'Nos agents IA', t2: 'arrivent', t3: 'très bientôt',
      sub: 'Faites partie de la prochaine génération d’agents intelligents et autonomes.',
      d: 'Jours', h: 'Heures', m: 'Minutes', s: 'Secondes', local: 'votre heure locale', pt: 'heure du Portugal',
      btn: 'Découvrir les agents', close: 'Fermer' },
    de: { kicker: 'Countdown zum Start', t1: 'Unsere KI-Agenten', t2: 'starten', t3: 'bald',
      sub: 'Seien Sie Teil der nächsten Generation intelligenter, autonomer Agenten.',
      d: 'Tage', h: 'Stunden', m: 'Minuten', s: 'Sekunden', local: 'Ihre Ortszeit', pt: 'Uhrzeit in Portugal',
      btn: 'Agenten entdecken', close: 'Schließen' },
    it: { kicker: 'Conto alla rovescia', t1: 'I nostri agenti IA', t2: 'arrivano', t3: 'presto',
      sub: 'Fai parte della prossima generazione di agenti intelligenti e autonomi.',
      d: 'Giorni', h: 'Ore', m: 'Minuti', s: 'Secondi', local: 'la tua ora locale', pt: 'ora del Portogallo',
      btn: 'Scopri gli agenti', close: 'Chiudi' }
  };
  var LOCALE = { en: 'en-US', pt: 'pt-PT', es: 'es-ES', fr: 'fr-FR', de: 'de-DE', it: 'it-IT' };

  function lang() {
    var l = window.AZ_LANG || '';
    if (!T[l]) { try { l = localStorage.getItem('az_lang') || ''; } catch (e) { l = ''; } }
    if (!T[l]) l = String(navigator.language || 'en').slice(0, 2).toLowerCase();
    return T[l] ? l : 'en';
  }
  function fmt(opts, l) {
    try { return new Intl.DateTimeFormat(LOCALE[l], opts).format(new Date(LAUNCH)); } catch (e) { return ''; }
  }
  function myZone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; }
  }

  var css = '#azLaunch{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;' +
    'background:rgba(11,26,69,.62);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);opacity:0;transition:opacity .25s}' +
    '#azLaunch.is-on{opacity:1}' +
    '#azLaunch .azl-card{position:relative;width:100%;max-width:470px;max-height:calc(100vh - 32px);overflow:auto;border-radius:24px;' +
    'background:linear-gradient(180deg,#F3FBF6 0%,#fff 55%,#EAF8EF 100%);box-shadow:0 30px 80px rgba(0,0,0,.35);' +
    'font-family:inherit;color:#0B1A45;text-align:center;transform:translateY(14px) scale(.98);transition:transform .3s}' +
    '#azLaunch.is-on .azl-card{transform:none}' +
    '#azLaunch .azl-top{position:relative;height:170px;background:#8fb4dc url(images/founder-sky-sm.jpg) 100% 0/230% auto no-repeat;overflow:hidden;border-radius:24px 24px 0 0}' +
    '#azLaunch .azl-photo{position:absolute;right:0;bottom:0;height:100%;width:62%;object-fit:cover;object-position:50% 28%;' +
    '-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 30%);mask-image:linear-gradient(90deg,transparent 0,#000 30%)}' +
    '#azLaunch .azl-logo{position:absolute;left:18px;top:18px;height:46px;width:auto}' +
    '#azLaunch .azl-kicker{position:absolute;left:18px;bottom:16px;background:#00C853;color:#fff;font-weight:700;font-size:.72rem;' +
    'letter-spacing:.08em;text-transform:uppercase;padding:6px 11px;border-radius:999px;animation:azlPulse 1.6s infinite}' +
    '@keyframes azlPulse{0%,100%{box-shadow:0 0 0 0 rgba(0,200,83,.55)}50%{box-shadow:0 0 0 8px rgba(0,200,83,0)}}' +
    '#azLaunch .azl-x{position:absolute;top:10px;right:10px;z-index:2;width:36px;height:36px;border:0;border-radius:50%;' +
    'background:rgba(255,255,255,.92);color:#0B1A45;font-size:1.4rem;line-height:1;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.15)}' +
    '#azLaunch .azl-body{padding:18px 20px 22px}' +
    '#azLaunch .azl-title{margin:0;font-weight:800;line-height:1.05;letter-spacing:-.01em;text-transform:uppercase}' +
    '#azLaunch .azl-t1{display:block;font-size:1.45rem}' +
    '#azLaunch .azl-t2{display:block;font-size:1.45rem;color:#00A846}' +
    '#azLaunch .azl-t3{display:block;font-size:2.4rem}' +
    '#azLaunch .azl-sub{margin:10px auto 16px;max-width:340px;font-size:.95rem;color:#3A4660}' +
    '#azLaunch .azl-count{display:grid;grid-template-columns:repeat(4,1fr);background:#fff;border-radius:18px;' +
    'box-shadow:0 8px 26px rgba(0,168,70,.18);border:1px solid #D7EFE0;padding:12px 4px}' +
    '#azLaunch .azl-cell{border-left:1px solid #E1E7EF}#azLaunch .azl-cell:first-child{border-left:0}' +
    '#azLaunch .azl-num{display:block;font-size:2rem;font-weight:800;line-height:1.1;font-variant-numeric:tabular-nums}' +
    '#azLaunch .azl-lab{display:block;font-size:.68rem;letter-spacing:.06em;text-transform:uppercase;color:#4B5B7A;margin-top:2px}' +
    '#azLaunch .azl-date{margin:16px 0 2px;font-size:1.25rem;font-weight:800;text-transform:uppercase}' +
    '#azLaunch .azl-time{margin:0;font-size:.92rem;font-weight:600}' +
    '#azLaunch .azl-pt{margin:2px 0 0;font-size:.8rem;color:#5B6478}' +
    '#azLaunch .azl-btn{margin-top:16px;border:0;border-radius:999px;background:#26364A;color:#FFFFFF;font-weight:700;' +
    'padding:12px 22px;font-size:1rem;cursor:pointer;box-shadow:0 8px 20px rgba(38,54,74,.3)}' +
    '#azLaunch .azl-btn:hover{background:#1C2938}' +
    '#azLaunch .azl-tags{margin:14px 0 0;font-size:.66rem;letter-spacing:.22em;color:#0B1A45;opacity:.75}' +
    '@media (max-width:420px){#azLaunch .azl-top{height:140px}#azLaunch .azl-logo{height:38px}' +
    '#azLaunch .azl-t1,#azLaunch .azl-t2{font-size:1.2rem}#azLaunch .azl-t3{font-size:2rem}#azLaunch .azl-num{font-size:1.6rem}' +
    '#azLaunch .azl-date{font-size:1.05rem}#azLaunch .azl-body{padding:14px 14px 18px}}';

  var box, timer;
  function render() {
    if (!box) return;
    var l = lang(), t = T[l], q = function (s) { return box.querySelector(s); };
    q('.azl-kicker').textContent = t.kicker;
    q('.azl-t1').textContent = t.t1; q('.azl-t2').textContent = t.t2; q('.azl-t3').textContent = t.t3;
    q('.azl-sub').textContent = t.sub;
    q('[data-u="d"]').textContent = t.d; q('[data-u="h"]').textContent = t.h;
    q('[data-u="m"]').textContent = t.m; q('[data-u="s"]').textContent = t.s;
    q('.azl-btn').textContent = t.btn;
    q('.azl-tags').textContent = (({ en: 'Innovation · Intelligence · Impact', pt: 'Inovação · Inteligência · Impacto',
      es: 'Innovación · Inteligencia · Impacto', fr: 'Innovation · Intelligence · Impact', de: 'Innovation · Intelligenz · Wirkung',
      it: 'Innovazione · Intelligenza · Impatto' })[l] || 'Innovation · Intelligence · Impact').toUpperCase();
    q('.azl-x').setAttribute('aria-label', t.close); q('.azl-x').title = t.close;
    // Date and time in the visitor's own time zone, written in the site language.
    q('.azl-date').textContent = fmt({ day: 'numeric', month: 'long', year: 'numeric' }, l);
    q('.azl-time').textContent = fmt({ hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }, l) + ' · ' + t.local;
    var lisbon = /^(Europe\/Lisbon|Atlantic\/Madeira|Europe\/London|UTC|Etc\/UTC|Etc\/GMT|Atlantic\/Reykjavik)$/.test(myZone());
    q('.azl-pt').textContent = lisbon ? '' : '10:00 · ' + t.pt + ' (WET / UTC+0)';
  }
  function tick() {
    var left = Math.max(0, LAUNCH - Date.now());
    var d = Math.floor(left / 864e5), h = Math.floor(left / 36e5) % 24, m = Math.floor(left / 6e4) % 60, s = Math.floor(left / 1e3) % 60;
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    box.querySelector('[data-n="d"]').textContent = d;
    box.querySelector('[data-n="h"]').textContent = two(h);
    box.querySelector('[data-n="m"]').textContent = two(m);
    box.querySelector('[data-n="s"]').textContent = two(s);
    if (!left) close();
  }
  function close() {
    if (!box) return;
    clearInterval(timer);
    try { sessionStorage.setItem('az_launch_seen', '1'); } catch (e) {}
    box.classList.remove('is-on');
    var b = box; box = null;
    setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 260);
    document.removeEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  function open() {
    if (box || document.getElementById('azLaunch')) return;
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    box = document.createElement('div');
    box.id = 'azLaunch';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    box.innerHTML = '<div class="azl-card"><button type="button" class="azl-x">&times;</button>' +
      '<div class="azl-top"><img class="azl-photo" src="images/founder-sky-sm.jpg" alt="">' +
      '<img class="azl-logo" src="images/logo.png" alt="Andaluz AI Agents"><span class="azl-kicker"></span></div>' +
      '<div class="azl-body"><h2 class="azl-title"><span class="azl-t1"></span><span class="azl-t2"></span><span class="azl-t3"></span></h2>' +
      '<p class="azl-sub"></p><div class="azl-count">' +
      '<div class="azl-cell"><span class="azl-num" data-n="d"></span><span class="azl-lab" data-u="d"></span></div>' +
      '<div class="azl-cell"><span class="azl-num" data-n="h"></span><span class="azl-lab" data-u="h"></span></div>' +
      '<div class="azl-cell"><span class="azl-num" data-n="m"></span><span class="azl-lab" data-u="m"></span></div>' +
      '<div class="azl-cell"><span class="azl-num" data-n="s"></span><span class="azl-lab" data-u="s"></span></div></div>' +
      '<p class="azl-date"></p><p class="azl-time"></p><p class="azl-pt"></p>' +
      '<button type="button" class="azl-btn"></button>' +
      '<p class="azl-tags"></p></div></div>';
    document.body.appendChild(box);
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
    box.querySelector('.azl-x').addEventListener('click', close);
    box.querySelector('.azl-btn').addEventListener('click', function () {
      close();
      var a = document.getElementById('agents') || document.getElementById('grid');
      if (a && a.scrollIntoView) a.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    document.addEventListener('keydown', onKey);
    render(); tick();
    timer = setInterval(tick, 1000);
    requestAnimationFrame(function () { if (box) box.classList.add('is-on'); });
  }
  window.AZ_showLaunch = open;   // can be opened again from the console or another button
  document.addEventListener('az:lang', function () { setTimeout(render, 0); });
  // Wait a moment so the language from the visitor's country (IP) is known first.
  function start() { setTimeout(open, 1400); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
