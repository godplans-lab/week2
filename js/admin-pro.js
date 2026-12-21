/* Andaluz AI – administrator window: page headers and agent status badges (looks only; no change to how anything works) */
(function () {
  var HEAD = {
    chat: ['Chat', 'Talk to any agent to test it, correct it or give it new rules. Your instructions have top priority.'],
    agents: ['Agents', 'Switch agents on or off for visitors, edit their instructions and choose what appears on the website.'],
    rules: ['Admin rules', 'Rules every current and future agent follows with every message.'],
    github: ['GitHub', 'Missions that search GitHub, and the files checked before they are used.'],
    settings: ['Settings', 'Public access, connected services, administrators and your password.'],
    status: ['Status', 'Usage, connections, security checks and recent errors.']
  };
  function heads() {
    document.querySelectorAll('.adm-pane[data-pane]').forEach(function (p) {
      var h = HEAD[p.getAttribute('data-pane')];
      if (!h || p.querySelector(':scope > .adm-head')) return;
      var d = document.createElement('div'); d.className = 'adm-head';
      var t = document.createElement('div');
      var h1 = document.createElement('h1'); h1.textContent = h[0];
      var s = document.createElement('p'); s.textContent = h[1];
      t.appendChild(h1); t.appendChild(s); d.appendChild(t);
      p.insertBefore(d, p.firstChild);
    });
  }
  function topRight() {
    var top = document.querySelector('.adm-top'), out = document.getElementById('admLogout');
    if (!top || !out || out.parentNode.classList.contains('adm-topr')) return;
    var w = document.createElement('div'); w.className = 'adm-topr';
    top.insertBefore(w, out); w.appendChild(out);
  }
  function pills() {
    document.querySelectorAll('#agList .adm-item').forEach(function (it) {
      var sw = it.querySelector('.adm-switch input'), name = it.querySelector('b');
      if (!sw || !name) return;
      var p = it.querySelector('.adm-pillst');
      if (!p) { p = document.createElement('span'); p.className = 'adm-pillst'; name.insertAdjacentElement('afterend', p); }
      var on = !!sw.checked;
      p.classList.toggle('is-live', on);
      var txt = on ? 'Live' : 'Paused';
      if (p.textContent !== txt) p.textContent = txt;
    });
  }
  function start() {
    heads(); topRight(); pills();
    document.addEventListener('change', function (e) { if (e.target.closest && e.target.closest('#agList')) setTimeout(pills, 0); });
    var list = document.getElementById('agList');
    if (list && window.MutationObserver) new MutationObserver(function () { setTimeout(pills, 0); }).observe(list, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
