/* Router, device toggle, session start. */
(function () {
  'use strict';
  const MA = window.MA, S = MA.Store;
  const root = () => document.getElementById('view');
  let cleanup = null;

  MA.navigate = (h) => { if (location.hash === h) MA.render(); else location.hash = h; };

  /** Theme picker helpers: the header <select> and the gallery cards in Settings. */
  const themeGroups = () => [
    ['Built-in', MA.THEMES.filter((t) => t.lib === 'Built-in')],
    ['Light', MA.THEMES.filter((t) => t.lib === 'daisyUI' && t.scheme === 'light')],
    ['Dark', MA.THEMES.filter((t) => t.lib === 'daisyUI' && t.scheme === 'dark')],
    ['Catppuccin', MA.THEMES.filter((t) => t.lib === 'Catppuccin')]
  ];
  MA.themeGroups = themeGroups;
  function buildThemeSelect() {
    const sel = document.getElementById('theme-quick');
    sel.innerHTML = '<option value="auto">System (auto)</option>' + themeGroups().map(([g, ts]) =>
      `<optgroup label="${g}">${ts.map((t) => `<option value="${t.id}">${MA.u.esc(t.name)}</option>`).join('')}</optgroup>`).join('');
    sel.addEventListener('change', () => MA.setTheme(sel.value));
  }
  MA.syncTheme = function () {
    const cur = S.state.settings.theme;
    if (MA.themeId !== cur) MA.applyTheme(cur);
    const sel = document.getElementById('theme-quick');
    if (sel) sel.value = cur;
    document.querySelectorAll('.theme-card').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === cur));
  };
  MA.setTheme = function (id) {
    S.state.settings.theme = id; S.save(); MA.applyTheme(id); MA.syncTheme();
  };

  MA.syncDevice = function () {
    const d = S.state.settings.device;
    document.querySelectorAll('[data-device]').forEach((b) => {
      const on = b.dataset.device === d; b.setAttribute('aria-checked', on); b.classList.toggle('on', on);
    });
    MA.audio.enabled = S.state.settings.sound;
    MA.syncTheme();
  };

  function parse() {
    // Plain "#name" routes only (they survive being embedded in a sandboxed frame): #plan, #prefs, #drill-target ...
    const h = (location.hash || '').replace(/^#\/?/, '');
    const level = MA.pendingLevel || 2; MA.pendingLevel = null;
    if (h.startsWith('drill-')) return { name: 'drill', id: h.slice(6), level };
    return { name: h === 'prefs' ? 'settings' : h || 'train', level };
  }

  MA.render = function () {
    if (typeof cleanup === 'function') { cleanup(); cleanup = null; }
    if (MA.activeRun) { MA.activeRun.destroy(); MA.activeRun = null; }
    const r = parse(), el = root();
    el.onchange = null; el.onclick = null;
    let view = r.name;
    if (view === 'session') { if (!MA.session) { location.hash = '#plan'; return; } view = 'drill'; }
    if (!MA.views[view]) view = 'train';
    document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.nav === (view === 'drill' ? 'train' : view)));
    document.body.classList.toggle('in-drill', view === 'drill');
    el.innerHTML = '';
    cleanup = MA.views[view](el, { id: r.id, level: r.level, session: r.name === 'session' });
    el.onclick = onAct;
    window.scrollTo(0, 0);
  };

  function onAct(e) {
    const b = e.target.closest('[data-act]');
    if (!b || b.closest('.overlay')) return;
    const a = b.dataset.act;
    if (a === 'start-day') startDay(Number(b.dataset.day));
    else if (a === 'theme') MA.setTheme(b.dataset.id);
    else if (a === 'learn-tab') { MA.learnTab = b.dataset.tab; MA.render(); }
    else if (a === 'export') {
      const url = URL.createObjectURL(new Blob([S.exportJSON()], { type: 'application/json' }));
      const l = document.createElement('a'); l.href = url; l.download = 'mouse-and-aim-' + MA.u.dayKey(Date.now()) + '.json'; l.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else if (a === 'copy') {
      const fail = () => MA.toast('Clipboard blocked. Use Export JSON instead.');
      try { navigator.clipboard.writeText(S.exportJSON()).then(() => MA.toast('Backup copied to clipboard.'), fail); } catch (err) { fail(); }
    } else if (a === 'reset') {
      // two-step confirm without confirm(), which sandboxed frames refuse
      if (b.dataset.armed) { S.reset(); MA.syncDevice(); MA.toast('All data cleared.'); MA.render(); }
      else { b.dataset.armed = '1'; b.textContent = 'Click again to delete everything'; setTimeout(() => { delete b.dataset.armed; b.textContent = 'Reset all data'; }, 4000); }
    }
  }

  function startDay(n) {
    const d = MA.plan[n - 1];
    const want = MA.planDevice(d);
    if (S.state.settings.device !== want) {
      S.state.settings.device = want; S.save(); MA.syncDevice();
      MA.toast('Device set to ' + MA.deviceName(want) + ' for this session.');
    }
    MA.session = { day: n, queue: d.drills.map((x) => Object.assign({}, x)), i: 0 };
    MA.navigate('#session');
  }

  document.addEventListener('DOMContentLoaded', () => {
    S.load(); buildThemeSelect(); MA.syncDevice();
    document.querySelectorAll('[data-device]').forEach((b) => b.addEventListener('click', () => {
      if (MA.activeRun && MA.activeRun.state !== 'brief' && MA.activeRun.state !== 'done') return;
      S.state.settings.device = b.dataset.device; S.save(); MA.syncDevice(); MA.render();
    }));
    window.addEventListener('hashchange', MA.render);
    if (window.matchMedia && matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches)
      document.getElementById('touch-note').hidden = false;
    MA.render();
  });
})();
