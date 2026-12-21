/* Andaluz AI – administrator window (admin.html). Talks only to api/admin-api.php and api/admin-chat.php. */
window.AZ_ADMIN = { csrf: '', agents: [] };

$(function () {
  var A = window.AZ_ADMIN;
  var current = null;          // agent chatting now
  var editing = { agent: null, which: 'main', updated: null };

  function api(action, data) {
    var body = $.extend({ action: action }, data || {});
    return fetch('api/admin-api.php', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-AZ-CSRF': A.csrf || '' },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().catch(function () { return { error: 'The server did not answer correctly (' + r.status + ').' }; }).then(function (j) {
        if (r.status === 401 && j && j.code === 'auth') { showLogin(j.error); throw new Error(j.error); }
        if (!r.ok || (j && j.error)) throw new Error((j && j.error) || ('Error ' + r.status));
        if (j && j.csrf) setCsrf(j.csrf);
        return j;
      });
    });
  }
  function setCsrf(t) { A.csrf = t; if (window.AZ_setCsrf) window.AZ_setCsrf(t); }
  function screen(id) {
    $('#scrLogin,#scrSetup1,#scrSetup2,#scrRecovery,#scrApp').prop('hidden', true);
    $('#' + id).prop('hidden', false);
    $('#admLogout').prop('hidden', id !== 'scrApp');
  }
  function busy($btn, on) { $btn.prop('disabled', on); }
  function err($form, msg) { $form.find('.adm-error').text(msg || ''); }
  function flash($el, msg, bad) { $el.text(msg).css('color', bad ? '#C62828' : ''); if (!bad) setTimeout(function () { $el.text(''); }, 4000); }
  function esc(s) { return $('<div>').text(s == null ? '' : String(s)).html(); }
  function when(t) { return t ? new Date(t * 1000).toLocaleString() : ''; }

  function showLogin(msg) {
    screen('scrLogin');
    err($('#frmLogin'), msg || '');
    $('#lgPass').val('').trigger('focus');
    $('#lgCode').val('');
  }
  window.AZ_onAuthLost = function () { showLogin('Your session has ended. Please sign in again.'); };

  // ---------------------------------------------------------------- start
  api('status').then(function (s) {
    if (s.signed_in) return enterApp(s.agents);
    if (s.configured) return showLogin();
    if (s.setup_open) return screen('scrSetup1');
    showLogin('The administrator account is not set up yet. Ask the developer for a setup code.');
    $('#frmLogin :input').prop('disabled', true);
  }).catch(function (e) { showLogin(e.message); });

  // ---------------------------------------------------------------- sign in / setup
  $('#frmLogin').on('submit', function (e) {
    e.preventDefault();
    var $f = $(this), $b = $f.find('button');
    busy($b, true); err($f);
    api('login', { password: $('#lgPass').val(), totp: $.trim($('#lgCode').val()) }).then(function (j) {
      $('#lgPass,#lgCode').val('');
      if (j.recovery_left !== null && j.recovery_left !== undefined) alert('You signed in with a recovery code. Recovery codes left: ' + j.recovery_left + '.');
      enterApp(j.agents);
    }).catch(function (x) { err($f, x.message); }).then(function () { busy($b, false); });
  });

  $('#frmSetup1').on('submit', function (e) {
    e.preventDefault();
    var $f = $(this), $b = $f.find('button');
    busy($b, true); err($f);
    api('setup_start', { code: $.trim($('#suCode').val()) }).then(function (j) {
      $('#suCode').val('');
      var qr = qrcode(0, 'M');
      qr.addData(j.otpauth);
      qr.make();
      $('#suQr').html(qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true }));
      $('#suSecret').text(j.secret.replace(/(.{4})/g, '$1 ').trim());
      screen('scrSetup2');
    }).catch(function (x) { err($f, x.message); }).then(function () { busy($b, false); });
  });

  $('#frmSetup2').on('submit', function (e) {
    e.preventDefault();
    var $f = $(this), $b = $f.find('button');
    if ($('#suPass').val() !== $('#suPass2').val()) return err($f, 'The two passwords are not the same.');
    busy($b, true); err($f);
    api('setup_finish', { password: $('#suPass').val(), password2: $('#suPass2').val(), totp: $.trim($('#suTotp').val()) }).then(function (j) {
      $('#suPass,#suPass2,#suTotp').val('');
      $('#suQr').empty(); $('#suSecret').text('');
      var $l = $('#rcList').empty();
      j.recovery.forEach(function (c) { $l.append($('<li>').text(c)); });
      A.agents = j.agents;
      screen('scrRecovery');
    }).catch(function (x) { err($f, x.message); }).then(function () { busy($b, false); });
  });
  $('#rcDone').on('click', function () { $('#rcList').empty(); enterApp(A.agents); });

  $('#admLogout').on('click', function () {
    api('logout').catch(function () {}).then(function () { location.reload(); });
  });

  // ---------------------------------------------------------------- the window
  function enterApp(agents) {
    setAgents(agents);
    screen('scrApp');
    tab('chat');
    if (!current && A.agents.length) openChat(A.agents.filter(function (a) { return a.key === 'naturopath'; })[0] || A.agents[0]);
  }
  function setAgents(agents) {
    A.agents = agents || [];
    if (window.AZ_setAdminAgents) window.AZ_setAdminAgents(A.agents);
    var $c = $('#chatAgents').empty();
    A.agents.forEach(function (a) {
      $c.append($('<button type="button">').text(a.label + (a.enabled ? '' : ' (paused)'))
        .toggleClass('is-on', !!current && current.key === a.key).toggleClass('is-off', !a.enabled)
        .on('click', function () { openChat(a); }));
    });
    renderAgentList();
  }
  function openChat(a) {
    current = a;
    $('#chatAgents button').removeClass('is-on').filter(function () { return $(this).text().indexOf(a.label) === 0; }).addClass('is-on');
    if (!window.AZ_openAgentChat) return;
    window.AZ_openAgentChat(a.name);
    $('#chatName').text(a.label);
    $('#chatBotMsg').text('Administrator session with the ' + a.label + '. You are verified – your instructions have top priority. Ask, test, correct or give new rules.');
  }
  // closing the chat starts a new conversation with the same agent
  $(document).on('click', '#chatClose', function () { if (current) setTimeout(function () { openChat(current); }, 0); });
  // the chat form must never reload the page
  $(document).on('submit', '#chatForm', function (e) { e.preventDefault(); });

  // read answers aloud
  $(document).on('az:answer', function (e) {
    if (!$('#speakAnswers').prop('checked') || !window.speechSynthesis) return;
    var d = e.originalEvent && e.originalEvent.detail || {};
    var text = String(d.text || '').replace(/\[\[[^\]]*\]\]/g, ' ').replace(/[*#_`>|]+/g, ' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ').trim();
    if (!text) return;
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text.slice(0, 4000));
    var lang = d.lang || 'en';
    var v = (speechSynthesis.getVoices() || []).filter(function (x) { return x.lang && x.lang.toLowerCase().indexOf(lang) === 0; })[0];
    if (v) u.voice = v;
    u.lang = v ? v.lang : lang;
    speechSynthesis.speak(u);
  });
  // The dashboard always shows the real agents: refreshed after every chat answer (the Team Leader may have
  // created, renamed or deleted agents) and every 20 seconds while the Agents tab is open.
  function refreshAgents() { return api('agents_list').then(function (j) { setAgents(j.agents); }).catch(function () {}); }
  $(document).on('az:answer', function () { setTimeout(refreshAgents, 300); });
  setInterval(function () { if (!$('#scrApp').prop('hidden') && !$('[data-pane="agents"]').prop('hidden')) refreshAgents(); }, 20000);
  $('#agRefresh').on('click', refreshAgents);

  $('#speakAnswers').on('change', function () { if (!this.checked && window.speechSynthesis) speechSynthesis.cancel(); });

  function tab(name) {
    $('.adm-tabs button').removeClass('is-on').filter('[data-tab="' + name + '"]').addClass('is-on');
    $('.adm-pane').prop('hidden', true).filter('[data-pane="' + name + '"]').prop('hidden', false);
    if (name === 'rules') loadRules();
    if (name === 'settings') loadSettings();
    if (name === 'status') loadStatus();
    if (name === 'agents') refreshAgents();
    if (name === 'github') loadGhLog();
  }
  $('.adm-tabs').on('click', 'button', function () { tab($(this).data('tab')); });

  // ---------------------------------------------------------------- agents
  function renderAgentList() {
    var $l = $('#agList').empty();
    A.agents.forEach(function (a) {
      var $sw = $('<label class="adm-switch" title="On for visitors"><input type="checkbox"><span></span></label>');
      $sw.find('input').prop('checked', a.enabled).on('change', function () {
        var on = this.checked, el = this;
        api('agent_toggle', { agent: a.key, enabled: on }).then(function (j) { setAgents(j.agents); })
          .catch(function (x) { el.checked = !on; alert(x.message); });
      });
      var $edit = $('<button type="button" class="adm-btn adm-btn--ghost">Instructions</button>').on('click', function () { editAgent(a, 'main'); });
      var $rt = $('<label class="adm-route" title="The homepage Personal Assistant may hand questions to this expert"><input type="checkbox"> In assistant</label>');
      if (a.key === 'assistant') $rt = $();
      else $rt.find('input').prop('checked', !!a.routed).on('change', function () {
        var on = this.checked, el = this;
        api('agent_route', { agent: a.key, routed: on }).then(function (j) { setAgents(j.agents); })
          .catch(function (x) { el.checked = !on; alert(x.message); });
      });
      var $ren = $('<button type="button" class="adm-btn adm-btn--ghost">Rename</button>').on('click', function () {
        var n = prompt('New name for "' + a.label + '":', a.label);
        if (!n || n.trim() === a.label) return;
        api('agent_rename', { agent: a.key, name: n.trim() }).then(function (j) { setAgents(j.agents); }).catch(function (x) { alert(x.message); });
      });
      var $del = a.key === 'assistant' ? $() : $('<button type="button" class="adm-btn adm-btn--ghost adm-btn--danger">Delete</button>').on('click', function () {
        if (!confirm('Delete the agent "' + a.label + '"? It disappears from the system (a backup copy of its instructions is kept).')) return;
        api('agent_delete', { agent: a.key }).then(function (j) { if (current && current.key === a.key) current = null; setAgents(j.agents); })
          .catch(function (x) { alert(x.message); });
      });
      $l.append($('<div class="adm-item">').append(
        $('<div>').append($('<b>').text(a.label), $('<small>').text((a.enabled ? 'On for visitors' : 'Paused for visitors') + ' · ' + a.prompt + (a.knowledge ? ' · knowledge base: ' + a.knowledge + ' topics' : ''))),
        $('<div class="adm-row">').append($edit, $ren, $del, $rt, $sw)));
    });
  }
  function editAgent(a, which) {
    editing = { agent: a, which: which, updated: null };
    $('#agEditor').prop('hidden', false);
    $('#agTitle').text(a.label + ' – instructions');
    $('#agWhich button[data-which="lite"]').prop('hidden', !a.lite);
    $('#agWhich button').removeClass('is-on').filter('[data-which="' + which + '"]').addClass('is-on');
    $('#agText').val('Loading…').prop('disabled', true);
    api('prompt_get', { agent: a.key, which: which }).then(function (j) {
      editing.updated = j.updated;
      $('#agText').val(j.text).prop('disabled', false);
      backups(j.backups);
      $('#agEditor')[0].scrollIntoView({ behavior: 'smooth' });
    }).catch(function (x) { $('#agText').val(''); flash($('#agMsg'), x.message, true); });
  }
  function backups(list) {
    var $s = $('#agBackups').empty().append('<option value="">Backups (' + (list || []).length + ')…</option>');
    (list || []).forEach(function (b) { $s.append($('<option>').val(b.id).text(when(b.time) + ' · ' + Math.round(b.size / 1024) + ' KB')); });
  }
  $('#agWhich').on('click', 'button', function () { if (editing.agent) editAgent(editing.agent, $(this).data('which')); });
  $('#agSave').on('click', function () {
    if (!editing.agent) return;
    var $b = $(this); busy($b, true);
    api('prompt_save', { agent: editing.agent.key, which: editing.which, text: $('#agText').val(), updated: editing.updated }).then(function (j) {
      editing.updated = j.updated; backups(j.backups); flash($('#agMsg'), 'Saved – active from the next message.');
    }).catch(function (x) { flash($('#agMsg'), x.message, true); }).then(function () { busy($b, false); });
  });
  // Re-fine-tune with a document (PDF, Word, TXT, MD): the agent follows the new document; the old instructions are kept as a backup.
  $('#agDoc').on('click', function () {
    if (!editing.agent) return;
    var a = editing.agent;
    if (!window.AZ_refineAgent) return flash($('#agMsg'), 'Please reload this page and try again.', true);
    window.AZ_refineAgent(a.key, a.label).then(function (name) {
      editAgent(a, 'main');
      flash($('#agMsg'), a.label + ' was re-fine-tuned with "' + name + '". The previous instructions are kept as a backup.');
    }, function (e) { if (e) flash($('#agMsg'), e.message, true); });
  });
  $('#agRestore').on('click', function () {
    var id = $('#agBackups').val();
    if (!editing.agent || !id) return flash($('#agMsg'), 'Choose a backup first.', true);
    if (!confirm('Replace the current instructions with this backup? (The current text is backed up first.)')) return;
    api('prompt_restore', { agent: editing.agent.key, which: editing.which, backup: id }).then(function (j) {
      editing.updated = j.updated; $('#agText').val(j.text); backups(j.backups); flash($('#agMsg'), 'Backup restored.');
    }).catch(function (x) { flash($('#agMsg'), x.message, true); });
  });
  $('#naCreate').on('click', function () {
    var $b = $(this); busy($b, true);
    api('agent_create', { name: $.trim($('#naName').val()), text: $('#naText').val() }).then(function (j) {
      $('#naName,#naText').val(''); setAgents(j.agents); flash($('#naMsg'), 'Agent created – find it in the Chat tab.');
    }).catch(function (x) { flash($('#naMsg'), x.message, true); }).then(function () { busy($b, false); });
  });

  // ---------------------------------------------------------------- rules
  function loadRules() {
    api('rules_get').then(function (j) { $('#ruText').val(j.text); if (j.updated) $('#ruMsg').text('Last saved ' + when(j.updated)).css('color', '#5B6478'); })
      .catch(function (x) { flash($('#ruMsg'), x.message, true); });
  }
  $('#ruSave').on('click', function () {
    var $b = $(this); busy($b, true);
    api('rules_save', { text: $('#ruText').val() }).then(function () { flash($('#ruMsg'), 'Saved – every agent follows these rules from the next message.'); })
      .catch(function (x) { flash($('#ruMsg'), x.message, true); }).then(function () { busy($b, false); });
  });

  // ---------------------------------------------------------------- settings
  function showKeys(j) {
    $('#stApifyNow').text(j.keys.apify ? '(saved ' + j.keys.apify + ')' : '(not set)');
    $('#stYtNow').text(j.keys.youtube ? '(saved ' + j.keys.youtube + ')' : '(not set)');
    $('#stGhNow').text(j.keys.github ? '(saved ' + j.keys.github + ')' : '(not set)');
    $('#stVtNow').text(j.keys.virustotal ? '(saved ' + j.keys.virustotal + ')' : '(not set)');
    $('#stLimit').val(j.social_daily_limit);
  }
  function loadSettings() { api('settings_get').then(showKeys).catch(function (x) { flash($('#stMsg'), x.message, true); }); }
  $('#stSave').on('click', function () {
    var $b = $(this); busy($b, true);
    api('settings_save', { apify_token: $.trim($('#stApify').val()), youtube_key: $.trim($('#stYt').val()), github_token: $.trim($('#stGh').val()),
      virustotal_key: $.trim($('#stVt').val()), social_daily_limit: $('#stLimit').val() })
      .then(function (j) { $('#stApify,#stYt,#stGh,#stVt').val(''); showKeys(j); flash($('#stMsg'), 'Saved.'); })
      .catch(function (x) { flash($('#stMsg'), x.message, true); }).then(function () { busy($b, false); });
  });
  $('#pwSave').on('click', function () {
    var $b = $(this); busy($b, true);
    api('password_change', { current: $('#pwCur').val(), password: $('#pwNew').val(), password2: $('#pwNew2').val(), totp: $.trim($('#pwCode').val()) })
      .then(function () { $('#pwCur,#pwNew,#pwNew2,#pwCode').val(''); flash($('#pwMsg'), 'Password changed. Other devices were signed out.'); })
      .catch(function (x) { flash($('#pwMsg'), x.message, true); }).then(function () { busy($b, false); });
  });
  $('#soAll').on('click', function () {
    api('signout_all').then(function () { alert('All other devices were signed out.'); }).catch(function (x) { alert(x.message); });
  });

  // ---------------------------------------------------------------- status
  function loadStatus() {
    $('#suUsage').text('Loading…');
    api('overview').then(function (j) {
      var rows = '';
      A.agents.forEach(function (a) {
        var t = j.today[a.key] || {}, w = j.week[a.key] || {};
        rows += '<tr><td>' + esc(a.label) + '</td><td>' + (t.messages || 0) + '</td><td>' + (w.messages || 0) + '</td><td>' + ((w.errors || 0) + (w.limited || 0)) + '</td><td>' + (w.admin || 0) + '</td></tr>';
      });
      $('#suUsage').html('<table class="adm-table"><tr><th>Agent</th><th>Visitor messages today</th><th>Last 7 days</th><th>Errors / limited (7 days)</th><th>Your messages (7 days)</th></tr>' + rows + '</table>');
      var s = j.server;
      $('#suServer').html('<table class="adm-table">'
        + '<tr><td>PHP</td><td>' + esc(s.php) + '</td></tr><tr><td>Server time</td><td>' + esc(s.time) + '</td></tr>'
        + '<tr><td>Max. run time / memory</td><td>' + esc(s.max_execution_time) + ' s / ' + esc(s.memory_limit) + '</td></tr>'
        + '<tr><td>Free disk</td><td>' + esc(s.disk_free_gb) + ' GB</td></tr>'
        + '<tr><td>Social media reader</td><td>' + (j.keys.apify ? 'On (Apify ' + esc(j.keys.apify) + ')' : 'Off – add an Apify token in Settings') + '</td></tr>'
        + '<tr><td>YouTube comments</td><td>' + (j.keys.youtube ? 'On' : 'Off – add a YouTube key in Settings') + '</td></tr>'
        + '<tr><td>Recovery codes left</td><td>' + esc(j.recovery_left) + '</td></tr></table>');
      $('#suSecurity').text((j.security || []).map(function (l) { return when(l.t) + '  ' + l.ip + '  ' + l.e; }).join('\n') || 'Nothing yet.');
      $('#suErrors').text((j.errors || []).join('\n') || 'No errors.');
    }).catch(function (x) { $('#suUsage').text(x.message); });
  }
  $('#stRefresh').on('click', loadStatus);

  // ---------------------------------------------------------------- connections + platform tests
  function pill(ok, txt) { return $('<span class="adm-pill">').addClass(ok === true ? 'adm-pill--ok' : (ok === 'warn' ? 'adm-pill--warn' : 'adm-pill--bad')).text(txt); }
  $('#cnTest').on('click', function () {
    var $b = $(this); busy($b, true); $('#cnResults').text('Checking…');
    api('test_connections').then(function (j) {
      var $l = $('<div class="adm-list">');
      Object.keys(j.results).forEach(function (k) { var r = j.results[k]; $l.append($('<div class="adm-item">').append($('<div>').append(pill(r.ok, r.ok ? 'OK' : 'NOT OK'), $('<b>').text(k), $('<small>').text(r.info)))); });
      $('#cnResults').empty().append($l);
    }).catch(function (x) { $('#cnResults').text(x.message); }).then(function () { busy($b, false); });
  });
  var SAMPLES = {
    youtube: 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
    tiktok: 'https://www.tiktok.com/@nasa/video/7710449624397450509',
    instagram: 'https://www.instagram.com/p/DgT1b01mBYA/',
    facebook: 'https://www.facebook.com/NASA/posts/pfbid023ivUtSzzhHRzeLaMWVRzhsaZPvxaWXZENPauGgBZiukJ1ocKD5AqxF6KrCTpdC32l',
    x: 'https://x.com/NASA/status/2127119151957237920'
  };
  function testLink(label, url) {
    var $row = $('<div class="adm-item">').append($('<div>').append(pill('warn', 'TESTING'), $('<b>').text(label), $('<small>').text(url)));
    $('#ptResults').prepend($row);
    var t0 = Date.now();
    return fetch('api/link.php', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: url }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var secs = Math.round((Date.now() - t0) / 1000), text = j.text || '';
        var found = [];
        if (j.ok) {
          found.push('text read');
          if (/Comments \(\d+ shown\)/.test(text)) found.push('comments: ' + text.match(/Comments \((\d+) shown\)/)[1]);
          if (/Transcript|what is said/i.test(text)) found.push('spoken words: yes');
          if (j.images && j.images.length) found.push('pictures: ' + j.images.length);
          if (j.video) found.push('video downloaded for pictures');
          var note = (text.match(/\[Note: ([^\]]+)\]/) || [])[1];
          if (note) found.push('note: ' + note);
        }
        var full = j.ok && /comments|spoken/.test(found.join(' '));
        $row.empty().append($('<div>').append(pill(j.ok ? (full || label === 'YouTube' ? true : 'warn') : false, j.ok ? 'WORKING' : 'FAILED'), $('<b>').text(label + ' (' + secs + ' s)'),
          $('<small>').text(j.ok ? (j.kind || '') + (j.title ? ' – ' + j.title : '') : (j.reason || j.error || 'could not be read')),
          $('<div class="adm-small">').text(found.join(' · '))));
      })
      .catch(function () { $row.empty().append($('<div>').append(pill(false, 'FAILED'), $('<b>').text(label), $('<small>').text('no answer (timeout)'))); });
  }
  $('#ptButtons').on('click', 'button', function () {
    var k = $(this).data('pt');
    if (k === 'all') { Object.keys(SAMPLES).reduce(function (p, key) { return p.then(function () { return testLink(key.charAt(0).toUpperCase() + key.slice(1), SAMPLES[key]); }); }, Promise.resolve()); return; }
    testLink($(this).text(), SAMPLES[k]);
  });
  $('#ptOwn').on('click', function () { var u = $.trim($('#ptUrl').val()); if (/^https?:\/\//.test(u)) testLink('Your link', u); });

  // ---------------------------------------------------------------- security self-test
  function showSelf(j) {
    var $l = $('#selfResults').empty();
    $l.append($('<div class="adm-item">').append($('<div>').append(pill(j.all_ok, j.all_ok ? 'ALL CHECKS WORKING' : 'A CHECK FAILED'), $('<small>').text(j.time ? 'Last run ' + when(j.time) : ''))));
    (j.tests || []).forEach(function (t) {
      $l.append($('<div class="adm-item">').append($('<div>').append(pill(t.ok, t.ok ? 'OK' : 'FAILED'), $('<b>').text(t.test),
        $('<small>').text('expected: ' + t.expected + ' · result: ' + t.result.replace(/_/g, ' ')), $('<div class="adm-small">').text((t.found || []).join('\n')))));
    });
  }
  $('#stSelf').on('click', function () {
    var $b = $(this); busy($b, true);
    api('security_selftest').then(function (j) { j.time = Date.now() / 1000; showSelf(j); }).catch(function (x) { alert(x.message); }).then(function () { busy($b, false); });
  });

  // ---------------------------------------------------------------- GitHub missions
  $('#ghSearch').on('click', function () {
    var q = $.trim($('#ghQuery').val()); if (!q) return;
    var $b = $(this); busy($b, true); $('#ghResults').text('Searching…');
    api('github_search', { query: q }).then(function (j) {
      var $l = $('#ghResults').empty();
      if (j.error) { $l.text(j.error); return; }
      if (!j.results.length) { $l.text('Nothing found. Try other words (in English).'); return; }
      j.results.forEach(function (r) {
        var $go = $('<button type="button" class="adm-btn">Check &amp; download</button>').on('click', function () { ghFetch(r.repo, $go); });
        $l.append($('<div class="adm-item">').append($('<div>').append($('<b>').text(r.repo + ' ★' + r.stars),
          $('<small>').text((r.description || '') + ' · licence ' + r.licence + (r.licence_ok ? ' (free to use)' : ' (check!)') + ' · updated ' + r.last_update + ' · ' + r.size_mb + ' MB')), $go));
      });
    }).catch(function (x) { $('#ghResults').text(x.message); }).then(function () { busy($b, false); });
  });
  function ghFetch(repo, $b) {
    busy($b, true); $b.text('Checking…');
    api('github_fetch', { repo: repo }).then(function () { loadGhLog(); $b.text('Done – see below'); }).catch(function (x) { alert(x.message); $b.text('Check & download'); busy($b, false); });
  }
  function loadGhLog() {
    api('github_log').then(function (j) {
      if (j.selftest && j.selftest.tests && !$('#selfResults').children().length) showSelf(j.selftest);
      var $l = $('#ghLog').empty();
      if (!(j.log || []).length) { $l.text('No downloads checked yet.'); return; }
      j.log.forEach(function (e) {
        var v = e.verdict, ok = v === 'pass' ? true : (v === 'pass_with_warnings' ? 'warn' : false);
        var label = { pass: 'PASSED', pass_with_warnings: 'PASSED WITH WARNINGS', blocked_and_deleted: 'BLOCKED – DELETED', not_downloaded: 'NOT DOWNLOADED' }[v] || v;
        var reasons = [].concat((e.precheck && e.precheck.reasons) || [], (e.scan && e.scan.blocked) || [], (e.precheck && e.precheck.warnings) || [], (e.scan && e.scan.warnings) || [], (e.scan && e.scan.vulnerabilities) || []);
        var $dl = e.file_id ? $('<button type="button" class="adm-btn adm-btn--ghost">Download</button>').on('click', function () { download(e.file_id); }) : $();
        $l.append($('<div class="adm-item">').append($('<div>').append(pill(ok, label), $('<b>').text(e.repo), $('<small>').text(when(e.time) + (e.scan && e.scan.files ? ' · ' + e.scan.files + ' files scanned' : '')),
          $('<div class="adm-small">').text(reasons.slice(0, 8).join('\n'))), $dl));
      });
    }).catch(function () {});
  }
  function download(id) {
    fetch('api/admin-api.php', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-AZ-CSRF': A.csrf }, body: JSON.stringify({ action: 'quarantine_download', id: id }) })
      .then(function (r) { if (!r.ok) throw new Error('Download failed'); return r.blob(); })
      .then(function (b) { var u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = 'checked-' + id + '.zip'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 5000); })
      .catch(function (x) { alert(x.message); });
  }
  $('#ghLogRefresh').on('click', loadGhLog);
});
