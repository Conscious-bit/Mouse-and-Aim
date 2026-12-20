/* Router, device toggle, session start. */
(function () {
  'use strict';
  const MA = window.MA, S = MA.Store;
  const root = () => document.getElementById('view');
  let cleanup = null;

  MA.navigate = (h) => { if (location.hash === h) MA.render(); else location.hash = h; };

  MA.syncDevice = function () {
    const d = S.state.settings.device;
    document.querySelectorAll('[data-device]').forEach((b) => {
      const on = b.dataset.device === d; b.setAttribute('aria-checked', on); b.classList.toggle('on', on);
    });
    MA.audio.enabled = S.state.settings.sound;
  };

  function parse() {
    const h = (location.hash || '#/').slice(1), [path, qs] = h.split('?'), parts = path.split('/').filter(Boolean);
    const q = new URLSearchParams(qs || '');
    return { name: parts[0] || 'train', id: parts[1], level: Number(q.get('l')) || 2 };
  }

  MA.render = function () {
    if (typeof cleanup === 'function') { cleanup(); cleanup = null; }
    if (MA.activeRun) { MA.activeRun.destroy(); MA.activeRun = null; }
    const r = parse(), el = root();
    el.onchange = null; el.onclick = null;
    let view = r.name;
    if (view === 'session') { if (!MA.session) { location.hash = '#/plan'; return; } view = 'drill'; }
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
    else if (a === 'export') {
      const url = URL.createObjectURL(new Blob([S.exportJSON()], { type: 'application/json' }));
      const l = document.createElement('a'); l.href = url; l.download = 'mouse-and-aim-' + MA.u.dayKey(Date.now()) + '.json'; l.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else if (a === 'reset' && confirm('Delete all runs, plan progress and settings? This cannot be undone.')) {
      S.reset(); MA.syncDevice(); MA.toast('All data cleared.'); MA.render();
    }
  }

  function startDay(n) {
    const d = MA.plan[n - 1];
    if (S.state.settings.device !== d.device) {
      S.state.settings.device = d.device; S.save(); MA.syncDevice();
      MA.toast('Device set to ' + MA.deviceName(d.device) + ' for this session.');
    }
    MA.session = { day: n, queue: d.drills.map((x) => Object.assign({}, x)), i: 0 };
    MA.navigate('#/session');
  }

  document.addEventListener('DOMContentLoaded', () => {
    S.load(); MA.syncDevice();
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
