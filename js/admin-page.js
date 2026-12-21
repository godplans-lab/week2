/* Agents on the website: the homepage and the Agents page show the same agents as the agent list. Here the administrator
   creates an agent in one step (name + picture + ONE document that defines its behaviour – the system writes the English
   category, short description and 4 SEO keywords and puts it on the website), switches agents on/off for visitors, moves,
   edits, hides and deletes them. Texts are translated into every site language automatically.
   (api/admin-api.php: page_list, agent_build, agent_document, agent_toggle, page_save, page_order, page_hide, agent_delete) */
$(function () {
  var A = window.AZ_ADMIN || {}, picture = '', newPicture = '', newDoc = '', editDoc = '', cards = [], editing = '';

  // ---- Fine-tuning screen: shown while an agent learns a new document (create, edit or re-fine-tune) ----
  function tuneOverlay(on, heading) {
    var $o = $('#azTune');
    if (!$o.length) {
      $('head').append('<style>#azTune{position:fixed;inset:0;z-index:100000;background:rgba(11,26,69,.55);display:flex;align-items:center;justify-content:center}' +
        '#azTune[hidden]{display:none}#azTune .azt-box{background:#fff;border-radius:18px;padding:28px 30px;max-width:420px;width:90%;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.25)}' +
        '#azTune .azt-spin{width:54px;height:54px;border:5px solid #E3F5EA;border-top-color:#00C853;border-radius:50%;margin:0 auto 16px;animation:aztspin 1s linear infinite}' +
        '@keyframes aztspin{to{transform:rotate(360deg)}}#azTune .azt-bar{height:6px;background:#E3F5EA;border-radius:6px;overflow:hidden;margin-top:16px}' +
        '#azTune .azt-bar i{display:block;height:100%;width:0;background:#00C853;transition:width .6s}</style>');
      $o = $('<div id="azTune" hidden role="status" aria-live="polite"><div class="azt-box"><div class="azt-spin"></div>' +
        '<strong id="azTuneTitle" style="font-size:1.15rem"></strong><div id="azTuneStep" class="adm-muted" style="margin-top:6px"></div>' +
        '<div class="azt-bar"><i id="azTuneBar"></i></div></div></div>').appendTo('body');
    }
    clearInterval(tuneOverlay.t);
    if (!on) { $('#azTuneBar').css('width', '100%'); setTimeout(function () { $o.prop('hidden', true); }, 400); return; }
    var steps = ['Reading the document…', 'Learning the instructions and tone…', 'Fine-tuning the agent…', 'Applying the new behaviour…'], n = 0;
    $('#azTuneTitle').text(heading || 'Fine-tuning the agent');
    $('#azTuneStep').text(steps[0]); $('#azTuneBar').css('width', '8%'); $o.prop('hidden', false);
    tuneOverlay.t = setInterval(function () { n = Math.min(n + 1, steps.length - 1); $('#azTuneStep').text(steps[n]); $('#azTuneBar').css('width', (8 + n * 28) + '%'); }, 1600);
  }
  // Keeps the fine-tuning screen up for at least 5 seconds so it can be read.
  function tuned(p) {
    var t0 = Date.now();
    function later(fn) { return new Promise(function (ok) { setTimeout(ok, Math.max(0, 5000 - (Date.now() - t0))); }).then(fn); }
    return p.then(function (r) { return later(function () { return r; }); }, function (e) { return later(function () { throw e; }); });
  }
  // Re-fine-tune: upload a new document; the agent follows it from now on (the previous document is kept as a backup).
  function refine(c) {
    var $f = $('<input type="file" accept=".pdf,.docx,.txt,.md,application/pdf,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden>').appendTo('body');
    $f.on('change', function () {
      var f = this.files && this.files[0]; $f.remove(); if (!f) return;
      tuneOverlay(true, 'Re-fine-tuning ' + title(c));
      tuned(readDoc(f).then(function (t) {
        t = String(t || '');
        if (t.trim().length < 50) throw new Error('No text found in this document (a scanned PDF has no text). Please use a text PDF, .docx or .txt.');
        return call('agent_document', { agent: c.agent, document: t });
      })).then(function () {
        tuneOverlay(false);
        msg(title(c) + ' was re-fine-tuned with "' + f.name + '" and now follows the new document (the previous one is kept as a backup).');
      }, function (e) { tuneOverlay(false); msg(e.message, true); });
    });
    $f.trigger('click');
  }
  // Re-fine-tune any agent from the Instructions window (admin.js): pick a document, the agent learns it, resolves with the file name.
  window.AZ_refineAgent = function (key, label) {
    return new Promise(function (resolve, reject) {
      var $f = $('<input type="file" accept=".pdf,.docx,.txt,.md,application/pdf,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden>').appendTo('body');
      $f.on('change', function () {
        var f = this.files && this.files[0]; $f.remove(); if (!f) return reject(null);
        tuneOverlay(true, 'Re-fine-tuning ' + (label || 'the agent'));
        tuned(readDoc(f).then(function (t) {
          t = String(t || '');
          if (t.trim().length < 50) throw new Error('No text found in this document (a scanned PDF has no text). Please use a text PDF, .docx or .txt.');
          return call('agent_document', { agent: key, document: t });
        })).then(function () { tuneOverlay(false); resolve(f.name); }, function (e) { tuneOverlay(false); reject(e); });
      });
      $f.trigger('click');
    });
  };
  function call(action, data) {
    return fetch('api/admin-api.php', { method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-AZ-CSRF': A.csrf || '' },
      body: JSON.stringify($.extend({ action: action }, data || {})) })
      .then(function (r) { return r.json().catch(function () { return { error: 'The server did not answer correctly (' + r.status + ').' }; }); })
      .then(function (j) {
        if (j && j.csrf) { A.csrf = j.csrf; if (window.AZ_setCsrf) window.AZ_setCsrf(j.csrf); }
        if (!j || j.error) throw new Error((j && j.error) || 'Error');
        return j;
      });
  }
  var $card = $('#pgCard');
  if (!$card.length) return;
  $('#naCreate').closest('.adm-card').remove();   // the old "New agent" box: agents are now created here (or in the chat)
  $card.html(
    '<h2>Agents on the website</h2>' +
    '<p class="adm-muted">The homepage and the Agents page show the same agents as your agent list. A new agent (also one created in the chat) ' +
    'appears here and on the website at once; a deleted agent disappears. Use the switch to turn an agent on or off for visitors, ▲ ▼ to change ' +
    'the order, <b>Edit</b> to change the name, category, description, keywords, picture or instructions document, <b>Hide</b> to keep it off ' +
    'the website and <b>Delete</b> to remove it. Texts are translated into every site language automatically.</p>' +
    '<div class="adm-row" style="margin:6px 0 10px"><button type="button" class="adm-btn" id="pgNew">+ Create a new agent</button></div>' +
    '<div id="pgNewForm" hidden style="border:1px solid #dfe7e2;border-radius:12px;padding:14px;margin:0 0 14px">' +
    '<h2 style="margin-top:0">Create a new agent</h2>' +
    '<p class="adm-muted">Give the name, a picture and ONE document that defines how the agent behaves, which instructions it follows and how it ' +
    'responds in each situation. The system uses the document as the agent\'s guideline and writes the English category, short description and ' +
    '4 SEO keywords automatically – all in one step.</p>' +
    '<label for="nwName">Agent name</label><input type="text" id="nwName" maxlength="40" placeholder="e.g. Contact Finder">' +
    '<label for="nwImg">Picture</label><input type="file" id="nwImg" accept="image/jpeg,image/png,image/webp">' +
    '<img id="nwPreview" alt="" style="display:none;max-width:160px;border-radius:10px;margin:8px 0">' +
    '<label for="nwDoc">Behaviour & instructions document (PDF, Word .docx, TXT or MD)</label><input type="file" id="nwDoc" accept=".pdf,.docx,.txt,.md,.markdown,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document">' +
    '<p class="adm-muted" id="nwDocInfo" style="margin:6px 0"></p>' +
    '<div class="adm-row"><button type="button" class="adm-btn" id="nwCreate">Create agent</button>' +
    '<button type="button" class="adm-btn adm-btn--ghost" id="nwCancel">Cancel</button></div>' +
    '</div>' +
    '<div id="pgList" class="adm-list"></div>' +
    '<div id="pgForm" hidden>' +
    '<h2 style="margin-top:18px" id="pgFormTitle">Edit</h2>' +
    '<label for="pgName">Name on the website</label><input type="text" id="pgName" maxlength="40" placeholder="e.g. Body Detox">' +
    '<label for="pgLabel">Category (small green text above the name)</label><input type="text" id="pgLabel" maxlength="40" placeholder="e.g. Health &amp; wellness">' +
    '<label for="pgDesc">Short description</label><input type="text" id="pgDesc" maxlength="220" placeholder="What this agent helps with">' +
    '<label for="pgKw">SEO keywords (comma-separated)</label><input type="text" id="pgKw" maxlength="300" placeholder="e.g. detox, herbs, natural health, wellbeing">' +
    '<label for="pgImg">Picture</label><input type="file" id="pgImg" accept="image/jpeg,image/png,image/webp">' +
    '<img id="pgPreview" alt="" style="display:none;max-width:180px;border-radius:10px;margin:8px 0">' +
    '<label for="pgDoc">Replace the instructions document (optional – PDF, .docx, TXT or MD)</label><input type="file" id="pgDoc" accept=".pdf,.docx,.txt,.md,.markdown,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document">' +
    '<p class="adm-muted" id="pgDocInfo" style="margin:6px 0"></p>' +
    '<div class="adm-row"><button type="button" class="adm-btn" id="pgAdd">Save changes</button>' +
    '<button type="button" class="adm-btn adm-btn--ghost" id="pgCancel">Cancel</button>' +
    '<button type="button" class="adm-btn adm-btn--ghost" id="pgReset" hidden>Back to the original texts and picture</button></div>' +
    '</div><p class="adm-ok" id="pgMsg" style="margin-top:10px"></p>');

  function msg(t, bad) { $('#pgMsg').text(t || '').css('color', bad ? '#C62828' : ''); }
  function title(c) { return c.name || c.default || c.id; }

  // ---- reading files in the browser (the server only receives the text / a resized picture) ----
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.onload = res;
      s.onerror = function () { rej(new Error('The document reader could not be loaded. Please try again.')); };
      document.head.appendChild(s);
    });
  }
  function readDoc(file) {
    var ext = String(file.name.split('.').pop() || '').toLowerCase();
    if (ext === 'pdf') {
      var base = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/';
      return (window.pdfjsLib ? Promise.resolve() : loadScript(base + 'pdf.min.js')).then(function () {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
        return file.arrayBuffer();
      }).then(function (buf) { return window.pdfjsLib.getDocument({ data: buf, isEvalSupported: false, enableXfa: false }).promise; })
        .then(function (pdf) {
          var pages = [];
          for (var i = 1; i <= pdf.numPages; i++) pages.push(pdf.getPage(i).then(function (p) { return p.getTextContent(); }).then(function (tc) {
            return tc.items.map(function (it) { return it.str + (it.hasEOL ? '\n' : ' '); }).join('');
          }));
          return Promise.all(pages).then(function (a) { return a.join('\n\n'); });
        });
    }
    if (ext === 'docx') {
      return (window.mammoth ? Promise.resolve() : loadScript('https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js'))
        .then(function () { return file.arrayBuffer(); })
        .then(function (buf) { return window.mammoth.extractRawText({ arrayBuffer: buf }); })
        .then(function (r) { return r.value || ''; });
    }
    if (/^(txt|md|markdown|text)$/.test(ext) || /^text\//.test(file.type)) return file.text();
    return Promise.reject(new Error('Please upload a PDF, Word (.docx), TXT or MD document.'));
  }
  function readPicture(file, done) {
    var rd = new FileReader();
    rd.onload = function () {
      var img = new Image();
      img.onload = function () {
        var w = img.width, h = img.height, max = 900;
        if (w > max) { h = Math.round(h * max / w); w = max; }
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        var x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
        done(c.toDataURL('image/jpeg', 0.88));
      };
      img.onerror = function () { msg('This picture could not be read. Please choose a JPG, PNG or WebP image.', true); };
      img.src = rd.result;
    };
    rd.readAsDataURL(file);
  }
  function docInfo(sel, text) {
    var n = text.trim().length;
    $(sel).text(n ? 'Document read: ' + n.toLocaleString() + ' characters.' + (n > 60000 ? ' (Long document – answers may be slower and cost more.)' : '') : '')
      .css('color', '');
  }

  // ---- create in one step ----
  function clearNew() {
    newPicture = ''; newDoc = '';
    $('#nwName,#nwImg,#nwDoc').val(''); $('#nwPreview').hide(); $('#nwDocInfo').text('');
  }
  $card.on('click', '#pgNew', function () { clearForm(); $('#pgNewForm').prop('hidden', false); $('#nwName').trigger('focus'); });
  $card.on('click', '#nwCancel', function () { clearNew(); $('#pgNewForm').prop('hidden', true); });
  $card.on('change', '#nwImg', function () {
    newPicture = ''; var f = this.files && this.files[0]; if (!f) return;
    readPicture(f, function (d) { newPicture = d; $('#nwPreview').attr('src', d).show(); });
  });
  $card.on('change', '#nwDoc', function () {
    newDoc = ''; var f = this.files && this.files[0]; if (!f) return;
    $('#nwDocInfo').text('Reading the document…').css('color', '');
    readDoc(f).then(function (t) { newDoc = String(t || ''); docInfo('#nwDocInfo', newDoc); if (!newDoc.trim()) $('#nwDocInfo').text('No text found in this document (a scanned PDF has no text). Please use a text PDF, .docx or .txt.').css('color', '#C62828'); })
      .catch(function (e) { $('#nwDocInfo').text(e.message).css('color', '#C62828'); });
  });
  $card.on('click', '#nwCreate', function () {
    var name = $.trim($('#nwName').val());
    if (!name) { msg('Please give the agent a name.', true); return; }
    if (newDoc.trim().length < 50) { msg('Please choose the instructions document (PDF, .docx, TXT or MD).', true); return; }
    var $b = $(this).prop('disabled', true);
    msg('Creating the agent, writing its card and translating it… (about 20 seconds)');
    var hadPicture = !!newPicture;
    tuneOverlay(true, 'Fine-tuning ' + name);
    tuned(call('agent_build', { name: name, document: newDoc, image: newPicture })).then(function (r) { tuneOverlay(false); return r; }, function (e) { tuneOverlay(false); throw e; })
      .then(function (j) {
        A.agents = j.agents; $('#agRefresh').trigger('click');
        render(j.cards); clearNew(); $('#pgNewForm').prop('hidden', true);
        var p = j.profile || {};
        msg(name + ' was created and is on the website now.' + (p.keywords && p.keywords.length ? ' Keywords: ' + p.keywords.join(', ') + '.' : '') +
          (hadPicture ? '' : ' Tip: add a picture with Edit.'));
      })
      .catch(function (e) { msg(e.message, true); })
      .then(function () { $b.prop('disabled', false); });
  });

  // ---- edit ----
  function clearForm() {
    editing = ''; picture = ''; editDoc = '';
    $('#pgImg,#pgDoc').val(''); $('#pgPreview').hide(); $('#pgName,#pgLabel,#pgDesc,#pgKw').val(''); $('#pgDocInfo').text('');
    $('#pgForm').prop('hidden', true);
  }
  function edit(c) {
    clearForm(); $('#pgNewForm').prop('hidden', true);
    editing = c.id;
    $('#pgForm').prop('hidden', false);
    $('#pgFormTitle').text('Edit: ' + title(c));
    $('#pgName').val(title(c)); $('#pgLabel').val(c.label || ''); $('#pgDesc').val(c.description || ''); $('#pgKw').val((c.seo || []).join(', '));
    if (c.image) $('#pgPreview').attr('src', c.image).show();
    $('#pgDoc, label[for="pgDoc"]').prop('hidden', !c.agent);
    $('#pgReset').prop('hidden', !c.original);
    msg(c.original ? 'Leave a field empty to keep the original text.' : '');
    $('html,body').animate({ scrollTop: $('#pgFormTitle').offset().top - 20 }, 200);
  }
  $card.on('change', '#pgImg', function () {
    picture = ''; var f = this.files && this.files[0]; if (!f) return;
    readPicture(f, function (d) { picture = d; $('#pgPreview').attr('src', d).show(); msg(''); });
  });
  $card.on('change', '#pgDoc', function () {
    editDoc = ''; var f = this.files && this.files[0]; if (!f) return;
    $('#pgDocInfo').text('Reading the document…').css('color', '');
    readDoc(f).then(function (t) { editDoc = String(t || ''); docInfo('#pgDocInfo', editDoc); })
      .catch(function (e) { $('#pgDocInfo').text(e.message).css('color', '#C62828'); });
  });
  function save(extra) {
    var id = editing;
    if (!id) return;
    var cur = cards.filter(function (x) { return x.id === id; })[0], nm = $.trim($('#pgName').val());
    if (cur && cur.original && nm === cur.default) nm = '';   // the original name stays translated into every site language
    var $b = $('#pgAdd').prop('disabled', true);
    msg('Saving and translating…');
    var doc = editDoc.trim().length >= 50 && cur && cur.agent ? (tuneOverlay(true, 'Re-fine-tuning ' + title(cur)), tuned(call('agent_document', { agent: cur.agent, document: editDoc })).then(function (r) { tuneOverlay(false); return r; }, function (e) { tuneOverlay(false); throw e; })) : Promise.resolve();
    doc.then(function () {
      return call('page_save', $.extend({ id: id, name: nm, label: $.trim($('#pgLabel').val()), description: $.trim($('#pgDesc').val()),
        keywords: $.trim($('#pgKw').val()), image: picture }, extra || {}));
    }).then(function (j) {
      if (j.agents) { A.agents = j.agents; $('#agRefresh').trigger('click'); }
      render(j.cards); clearForm();
      msg('Saved – the homepage and the Agents page show it now, in every language.');
    })
      .catch(function (e) { msg(e.message, true); })
      .then(function () { $b.prop('disabled', false); });
  }
  $card.on('click', '#pgAdd', function () { save(); });
  $card.on('click', '#pgReset', function () { if (confirm('Use the original name, texts and picture for this card again?')) save({ reset: true }); });
  $card.on('click', '#pgCancel', function () { clearForm(); msg(''); });

  // ---- list ----
  function move(i, d) {
    var j = i + d;
    if (j < 0 || j >= cards.length) return;
    var order = cards.map(function (c) { return c.id; });
    var t = order[i]; order[i] = order[j]; order[j] = t;
    call('page_order', { order: order }).then(function (r) { render(r.cards); msg('New order saved – the website shows it now.'); })
      .catch(function (e) { msg(e.message, true); });
  }
  function render(list) {
    cards = list || [];
    var $l = $('#pgList').empty();
    if (!cards.length) $l.append($('<p class="adm-muted">').text('No agents yet.'));
    cards.forEach(function (c, i) {
      var $img = $('<img>').attr({ src: c.image || (c.original ? 'images/' + (c.default || 'logo').toLowerCase() + '.jpg' : 'images/logo.png'), alt: '' })
        .css({ width: 56, height: 56, objectFit: 'cover', borderRadius: 8 }).on('error', function () { this.src = 'images/logo.png'; });
      var state = c.hidden ? 'hidden from the website' : (c.enabled === false ? 'off – on the website, visitors see the maintenance message' : 'on the website');
      var $sw = $('<label class="adm-switch" title="On / off for visitors"><input type="checkbox"><span></span></label>');
      $sw.find('input').prop('checked', c.enabled !== false).prop('disabled', !c.agent).on('change', function () {
        var on = this.checked, el = this;
        call('agent_toggle', { agent: c.agent, enabled: on }).then(function (j) {
          A.agents = j.agents; $('#agRefresh').trigger('click'); load();
          msg(title(c) + (on ? ' is on – visitors can use it.' : ' is off – it stays on the website and visitors see the maintenance message when they write to it (you can still use it here).'));
        }).catch(function (e) { el.checked = !on; msg(e.message, true); });
      });
      var $row = $('<div class="adm-row">').css({ justifyContent: 'flex-start', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }).append(
        $('<b>').css({ minWidth: '22px' }).text((i + 1) + '.'), $img.css({ opacity: (c.hidden || c.enabled === false) ? 0.5 : 1 }),
        $('<span>').css({ flex: '1 1 180px', textAlign: 'left' }).append($('<b>').text(title(c)), ' ',
          $('<span class="adm-muted">').text('(' + state + (c.image ? '' : ' · no picture yet') + ')'),
          (c.seo && c.seo.length) ? $('<div class="adm-muted" style="font-size:.85em">').text('Keywords: ' + c.seo.join(', ')) : ''),
        $sw,
        $('<button type="button" class="adm-btn adm-btn--ghost" title="Move up">').text('▲').prop('disabled', i === 0).on('click', function () { move(i, -1); }),
        $('<button type="button" class="adm-btn adm-btn--ghost" title="Move down">').text('▼').prop('disabled', i === cards.length - 1).on('click', function () { move(i, 1); }),
        $('<button type="button" class="adm-btn adm-btn--ghost">').text('Edit').on('click', function () { edit(c); }),
        $('<button type="button" class="adm-btn adm-btn--ghost" title="Upload a new document: the agent learns it and changes its behaviour">').text('Re-fine-tune').prop('disabled', !c.agent).on('click', function () { refine(c); }),
        $('<button type="button" class="adm-btn adm-btn--ghost">').text(c.hidden ? 'Show' : 'Hide').on('click', function () {
          call('page_hide', { id: c.id, hidden: !c.hidden }).then(function (r) { render(r.cards); msg(title(c) + (c.hidden ? ' is on the website again.' : ' is hidden from the website.')); })
            .catch(function (e) { msg(e.message, true); });
        }));
      if (c.agent) $row.append($('<button type="button" class="adm-btn adm-btn--ghost adm-btn--danger">').text('Delete').on('click', function () {
        if (!confirm('Delete the agent "' + title(c) + '"? It disappears from the agent list and from the website (a backup copy of its instructions is kept).')) return;
        call('agent_delete', { agent: c.agent }).then(function (j) { A.agents = j.agents; $('#agRefresh').trigger('click'); load(); msg(title(c) + ' was deleted.'); })
          .catch(function (e) { msg(e.message, true); });
      }));
      $l.append($row);
    });
  }
  function load() {
    call('page_list').then(function (j) { render(j.cards); }).catch(function (e) { msg(e.message, true); });
  }
  $(document).on('click', '.adm-tabs button[data-tab="agents"], #agRefresh', function () { setTimeout(load, 300); });
  $(document).on('click', '#agList .adm-btn, #agList input', function () { setTimeout(load, 1500); });   // rename / delete / on-off in the agent list
  // An agent created, renamed or deleted in the chat appears here when the chat answer arrives.
  var chat = document.getElementById('chatBody');
  if (chat && window.MutationObserver) { var tm; new MutationObserver(function () { clearTimeout(tm); tm = setTimeout(load, 4000); }).observe(chat, { childList: true, subtree: true }); }
});

/* Administrators: the main administrator invites other people (Settings → Administrators). An invited person uses
   "Have an invitation code?" on the sign-in screen to set up their own password and authenticator app. */
$(function () {
  var A = window.AZ_ADMIN || {};
  function call(action, data) {
    return fetch('api/admin-api.php', { method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-AZ-CSRF': A.csrf || '' },
      body: JSON.stringify($.extend({ action: action }, data || {})) })
      .then(function (r) { return r.json().catch(function () { return { error: 'The server did not answer correctly (' + r.status + ').' }; }); })
      .then(function (j) {
        if (j && j.csrf) { A.csrf = j.csrf; if (window.AZ_setCsrf) window.AZ_setCsrf(j.csrf); }
        if (!j || j.error) throw new Error((j && j.error) || 'Error');
        return j;
      });
  }
  // Sign-in screen: link to the invitation setup (reuses the first-setup screens).
  $('<p class="adm-hint" style="margin-top:14px">').append($('<a href="#">').text('Have an invitation code? Set up your own sign-in').on('click', function (e) {
    e.preventDefault();
    $('#scrLogin').prop('hidden', true);
    var $s = $('#scrSetup1').prop('hidden', false);
    $s.find('h1').text('Set up your administrator sign-in');
    $s.find('.adm-muted').first().text('Enter the invitation code you received from the main administrator. It works only once.');
    $('label[for="suCode"]').text('Invitation code');
    $('#suCode').trigger('focus');
  })).appendTo('#frmLogin');

  function msg(t, bad) { $('#amMsg').text(t || '').css('color', bad ? '#C62828' : ''); }
  function when(t) { return t ? new Date(t * 1000).toLocaleString() : ''; }
  function load() {
    if (!$('#amCard').length) return;
    call('admins_list').then(function (j) {
      $('#amName,#amInvite').prop('disabled', !j.main);
      if (!j.main) msg('Only the main administrator can invite or remove administrators.');
      $('#pwSave').closest('.adm-card').prop('hidden', !j.main);   // the main password and 'sign out all' belong to the main administrator
      var $l = $('#amList').empty();
      if (!j.admins.length) { $l.append($('<p class="adm-muted">').text('No extra administrators yet.')); return; }
      j.admins.forEach(function (x) {
        var $row = $('<div class="adm-row">').append(
          $('<b>').text(x.name),
          $('<span class="adm-muted">').text(x.active ? 'active since ' + when(x.activated) : 'invitation not used yet (valid until ' + when(x.expires) + ')'));
        if (j.main) $row.append($('<button type="button" class="adm-btn adm-btn--ghost">').text('Remove').on('click', function () {
          call('admin_remove', { id: x.id }).then(function () { msg(x.name + ' was removed and signed out.'); load(); }).catch(function (e) { msg(e.message, true); });
        }));
        if (x.id === j.me) $row.append($('<span class="adm-key">').text('you'));
        $l.append($row);
      });
    }).catch(function (e) { msg(e.message, true); });
  }
  $('#amInvite').on('click', function () {
    var name = $.trim($('#amName').val()), $b = $(this).prop('disabled', true);
    msg('Creating…');
    call('admin_invite', { name: name }).then(function (j) {
      msg('');
      $('#amName').val('');
      $('#amCode').text('Invitation code for ' + name + ': ' + j.code + ' (valid until ' + when(j.expires) + '). Send it privately – it is shown only now. ' +
        'They open this page, click "Have an invitation code?", and choose their own password and authenticator app.').prop('hidden', false);
      load();
    }).catch(function (e) { msg(e.message, true); }).then(function () { $b.prop('disabled', false); });
  });
  $(document).on('click', '.adm-tabs button[data-tab="settings"]', function () { $('#amCode').prop('hidden', true).text(''); setTimeout(load, 300); });
});

