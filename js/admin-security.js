/* Andaluz AI – administrator window, Status page: "Hacker attacks" (shown after "Recent errors").
 * Reads api/admin-api.php?action=attacks: wrong sign-ins from addresses that never signed in correctly, which addresses are
 * blocked right now, and whether sign-in is closed for everyone. The text follows the administrator's country (IP),
 * like the website: Portuguese, Spanish, French, German, Italian or English. */
(function () {
  'use strict';
  if (window.__azAttacks) return;
  window.__azAttacks = true;

  var T = {
    en: { title: 'Hacker attacks', none: 'No hacker attacks so far.', desc: 'If anyone tries to break into the administrator window, Andaluz Brain blocks them automatically and identifies them here: their IP address, how many times they tried and when. After 5 wrong sign-ins an address is blocked for 15 minutes; after 30 wrong sign-ins in one hour, sign-in is closed for everyone for one hour.', found: 'Attempts to break in', ip: 'IP address', n: 'Attempts', first: 'First', last: 'Last', status: 'Status', blocked: 'Blocked now', watched: 'Watched', lock: 'Sign-in is closed for one hour because of too many wrong attempts.', checked: 'Last checked', refresh: 'Check again' },
    pt: { title: 'Ataques de hackers', none: 'Nenhum ataque de hackers até agora.', desc: 'Se alguém tentar entrar na janela do administrador, o Andaluz Brain bloqueia-o automaticamente e identifica-o aqui: o endereço IP, quantas vezes tentou e quando. Após 5 inícios de sessão errados, o endereço fica bloqueado durante 15 minutos; após 30 tentativas erradas numa hora, o início de sessão fica fechado para todos durante uma hora.', found: 'Tentativas de intrusão', ip: 'Endereço IP', n: 'Tentativas', first: 'Primeira', last: 'Última', status: 'Estado', blocked: 'Bloqueado agora', watched: 'Em observação', lock: 'O início de sessão está fechado durante uma hora devido a demasiadas tentativas erradas.', checked: 'Última verificação', refresh: 'Verificar novamente' },
    es: { title: 'Ataques de hackers', none: 'No ha habido ataques de hackers hasta ahora.', desc: 'Si alguien intenta entrar en la ventana del administrador, Andaluz Brain lo bloquea automáticamente y lo identifica aquí: su dirección IP, cuántas veces lo intentó y cuándo. Tras 5 inicios de sesión erróneos, la dirección queda bloqueada 15 minutos; tras 30 intentos erróneos en una hora, el inicio de sesión se cierra para todos durante una hora.', found: 'Intentos de intrusión', ip: 'Dirección IP', n: 'Intentos', first: 'Primero', last: 'Último', status: 'Estado', blocked: 'Bloqueado ahora', watched: 'En vigilancia', lock: 'El inicio de sesión está cerrado durante una hora por demasiados intentos erróneos.', checked: 'Última comprobación', refresh: 'Comprobar de nuevo' },
    fr: { title: 'Attaques de pirates', none: 'Aucune attaque de pirates pour l’instant.', desc: 'Si quelqu’un tente de pénétrer dans la fenêtre administrateur, Andaluz Brain le bloque automatiquement et l’identifie ici : son adresse IP, le nombre de tentatives et leur date. Après 5 connexions erronées, l’adresse est bloquée 15 minutes ; après 30 tentatives erronées en une heure, la connexion est fermée pour tous pendant une heure.', found: 'Tentatives d’intrusion', ip: 'Adresse IP', n: 'Tentatives', first: 'Première', last: 'Dernière', status: 'État', blocked: 'Bloqué', watched: 'Sous surveillance', lock: 'La connexion est fermée pendant une heure à cause de trop de tentatives erronées.', checked: 'Dernière vérification', refresh: 'Vérifier à nouveau' },
    de: { title: 'Hackerangriffe', none: 'Bisher keine Hackerangriffe.', desc: 'Wenn jemand versucht, in das Administratorfenster einzudringen, sperrt Andaluz Brain ihn automatisch und zeigt ihn hier an: seine IP-Adresse, wie oft und wann er es versucht hat. Nach 5 falschen Anmeldungen wird die Adresse 15 Minuten gesperrt; nach 30 falschen Anmeldungen in einer Stunde ist die Anmeldung für alle eine Stunde lang geschlossen.', found: 'Einbruchsversuche', ip: 'IP-Adresse', n: 'Versuche', first: 'Erster', last: 'Letzter', status: 'Status', blocked: 'Jetzt gesperrt', watched: 'Beobachtet', lock: 'Die Anmeldung ist wegen zu vieler falscher Versuche eine Stunde lang geschlossen.', checked: 'Zuletzt geprüft', refresh: 'Erneut prüfen' },
    it: { title: 'Attacchi hacker', none: 'Nessun attacco hacker finora.', desc: 'Se qualcuno prova a entrare nella finestra dell’amministratore, Andaluz Brain lo blocca automaticamente e lo identifica qui: il suo indirizzo IP, quante volte ha provato e quando. Dopo 5 accessi errati l’indirizzo viene bloccato per 15 minuti; dopo 30 tentativi errati in un’ora l’accesso viene chiuso per tutti per un’ora.', found: 'Tentativi di intrusione', ip: 'Indirizzo IP', n: 'Tentativi', first: 'Primo', last: 'Ultimo', status: 'Stato', blocked: 'Bloccato ora', watched: 'Sotto osservazione', lock: 'L’accesso è chiuso per un’ora a causa di troppi tentativi errati.', checked: 'Ultimo controllo', refresh: 'Controlla di nuovo' }
  };
  var C = {
    pt: 'PT BR AO MZ CV GW ST TL', es: 'ES MX AR CO CL PE VE EC GT CU BO DO HN PY SV NI CR PA UY PR GQ',
    fr: 'FR MC SN CI ML BF NE TG BJ GN CM GA CG CD MG HT', de: 'DE AT LI', it: 'IT SM VA'
  };
  var MULTI = ' BE CH LU CA ';
  var lang = 'en';
  function browserLang() { var l = String(navigator.language || 'en').slice(0, 2).toLowerCase(); return T[l] ? l : 'en'; }
  function fromCountry(cc) {
    cc = String(cc || '').toUpperCase();
    if (!cc) return browserLang();
    if (MULTI.indexOf(' ' + cc + ' ') >= 0) return browserLang();
    for (var l in C) if ((' ' + C[l] + ' ').indexOf(' ' + cc + ' ') >= 0) return l;
    return 'en';
  }
  var langReady = (function () {
    try { var c = JSON.parse(localStorage.getItem('az_geo') || 'null'); if (c && c.c) { lang = fromCountry(c.c); return Promise.resolve(); } } catch (e) {}
    return fetch('api/geo.php', { credentials: 'same-origin' }).then(function (r) { return r.json(); })
      .then(function (j) { lang = fromCountry(j && j.country); }).catch(function () { lang = browserLang(); });
  })();

  function t(k) { return (T[lang] || T.en)[k]; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function when(ts) { try { return new Date(ts * 1000).toLocaleString(lang === 'en' ? undefined : lang); } catch (e) { return String(ts); } }

  function card() {
    var c = document.getElementById('azAttacks');
    if (c) return c;
    var errors = document.getElementById('suErrors');
    if (!errors) return null;
    c = document.createElement('div');
    c.className = 'adm-card az-attacks';
    c.id = 'azAttacks';
    var after = errors.closest('.adm-card') || errors.parentNode;
    after.parentNode.insertBefore(c, after.nextSibling);
    var st = document.createElement('style');
    st.textContent = '.az-attacks__ok{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-radius:12px;background:#E9F7EE;border:1px solid #B8E2C5;color:#0B1A45;margin-top:6px}'
      + '.az-attacks__ok b{display:block;font-size:1rem;margin-bottom:4px}.az-attacks__ic{font-size:1.6rem;line-height:1}'
      + '.az-attacks__bad{padding:12px 14px;border-radius:12px;background:#FDECEC;border:1px solid #F3C1C1;color:#8A1C1C;font-weight:600;margin:6px 0}'
      + '.az-attacks__desc{color:#4A5568;font-size:.9rem;margin:8px 0 0}.az-attacks__meta{color:#7A8499;font-size:.8rem;margin-top:8px}'
      + '.az-attacks table{width:100%;border-collapse:collapse;margin-top:8px;font-size:.88rem}.az-attacks th,.az-attacks td{text-align:left;padding:7px 8px;border-bottom:1px solid #E3E8EF}'
      + '.az-attacks .is-blocked{color:#C0392B;font-weight:700}.az-attacks .is-watched{color:#B26A00;font-weight:600}';
    document.head.appendChild(st);
    return c;
  }

  var loading = false;
  function load() {
    var c = card();
    if (!c || loading) return;
    var csrf = (window.AZ_ADMIN && window.AZ_ADMIN.csrf) || '';
    if (!csrf) return;
    loading = true;
    langReady.then(function () {
      return fetch('api/admin-api.php', { method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-AZ-CSRF': csrf }, body: JSON.stringify({ action: 'attacks' }) })
        .then(function (r) { return r.json(); });
    }).then(function (j) {
      if (!j || j.error) return;
      var list = j.attacks || [], h = '<div class="adm-row"><h2>' + esc(t('title')) + '</h2><button type="button" class="adm-btn adm-btn--ghost" id="azAttacksRefresh">' + esc(t('refresh')) + '</button></div>';
      if (j.global_lock) h += '<div class="az-attacks__bad">' + esc(t('lock')) + '</div>';
      if (!list.length) {
        h += '<div class="az-attacks__ok"><span class="az-attacks__ic" aria-hidden="true">&#128737;&#65039;</span><div><b>' + esc(t('none')) + '</b>' + esc(t('desc')) + '</div></div>';
      } else {
        h += '<div class="az-attacks__bad">' + esc(t('found')) + ': ' + list.length + '</div><table><tr><th>' + esc(t('ip')) + '</th><th>' + esc(t('n')) + '</th><th>'
          + esc(t('first')) + '</th><th>' + esc(t('last')) + '</th><th>' + esc(t('status')) + '</th></tr>';
        list.sort(function (a, b) { return (b.last || 0) - (a.last || 0); }).forEach(function (a) {
          h += '<tr><td>' + esc(a.ip) + '</td><td>' + esc(a.n) + '</td><td>' + esc(when(a.first)) + '</td><td>' + esc(when(a.last)) + '</td><td class="'
            + (a.blocked_for > 0 ? 'is-blocked">' + esc(t('blocked')) : 'is-watched">' + esc(t('watched'))) + '</td></tr>';
        });
        h += '</table><p class="az-attacks__desc">' + esc(t('desc')) + '</p>';
      }
      h += '<div class="az-attacks__meta">' + esc(t('checked')) + ': ' + esc(when(Math.floor(Date.now() / 1000))) + '</div>';
      c.innerHTML = h;
    }).catch(function () {}).then(function () { loading = false; });
  }

  // Load when the Status page opens, when it is refreshed, and once after sign-in.
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-tab="status"], #stRefresh, #azAttacksRefresh') : null;
    if (el) setTimeout(load, el.id === 'azAttacksRefresh' ? 0 : 600);
  });
  var tries = 0;
  (function wait() {
    if ((window.AZ_ADMIN && window.AZ_ADMIN.csrf) || tries > 40) { load(); return; }
    tries++; setTimeout(wait, 500);
  })();
})();
