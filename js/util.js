/* Shared helpers, persistent store and audio for Mouse & Aim. */
(function () {
  'use strict';
  const MA = (window.MA = window.MA || {});

  MA.colors = {
    teal: '#3ddbb4', ink: '#04231b', amber: '#ffb454', blue: '#6ea8ff',
    red: '#ff6b6b', violet: '#b69cff', pink: '#ff8ac6',
    text: '#e8edf3', muted: '#8d99a8', line: '#2a3544', panel: '#121922'
  };

  const u = (MA.u = {
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    rand: (a, b) => a + Math.random() * (b - a),
    randInt: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
    pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
    dist: (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1),
    mean: (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0),
    esc: (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    dayKey(ms) {
      const d = new Date(ms);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    },
    fmtDuration(sec) {
      sec = Math.round(sec);
      if (sec < 60) return sec + 's';
      const m = Math.floor(sec / 60);
      if (m < 60) return m + 'm ' + String(sec % 60).padStart(2, '0') + 's';
      return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm';
    },
    fmtNum(v, digits) {
      return Number(v).toLocaleString(undefined, { minimumFractionDigits: digits || 0, maximumFractionDigits: digits || 0 });
    }
  });

  /* ---------------------------------------------------------------- store */
  const KEY = 'mouse-and-aim.v1';
  const MAX_RUNS = 1500;
  let storageOK = true;

  const defaults = () => ({
    v: 1,
    settings: { device: 'trackball', sound: true, sens: 1, lock: { flick: true }, configUrl: 'https://launcher.keychron.com/' },
    runs: [],
    plan: { done: [] },
    checklist: {}
  });

  function merge(base, saved) {
    if (!saved || typeof saved !== 'object') return base;
    base.settings = Object.assign(base.settings, saved.settings || {});
    base.settings.lock = Object.assign({}, defaults().settings.lock, (saved.settings || {}).lock || {});
    if (!['mouse', 'trackball'].includes(base.settings.device)) base.settings.device = 'trackball';
    base.settings.sens = u.clamp(Number(base.settings.sens) || 1, 0.2, 4);
    base.settings.configUrl = (MA.cleanUrl && MA.cleanUrl(base.settings.configUrl)) || defaults().settings.configUrl;
    base.runs = Array.isArray(saved.runs)
      ? saved.runs.filter((r) => r && typeof r.drill === 'string' && Number.isFinite(r.score) && ['mouse', 'trackball'].includes(r.device))
      : [];
    base.plan = { done: Array.isArray((saved.plan || {}).done) ? saved.plan.done.filter(Number.isInteger) : [] };
    base.checklist = saved.checklist && typeof saved.checklist === 'object' ? saved.checklist : {};
    return base;
  }

  const Store = (MA.Store = {
    state: defaults(),
    persistent() { return storageOK; },
    load() {
      try {
        const raw = localStorage.getItem(KEY);
        this.state = raw ? merge(defaults(), JSON.parse(raw)) : defaults();
      } catch (e) {
        storageOK = false;
        this.state = defaults();
      }
    },
    save() {
      if (!storageOK) return;
      try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (e) { storageOK = false; }
    },
    addRun(run) {
      this.state.runs.push(run);
      if (this.state.runs.length > MAX_RUNS) this.state.runs.splice(0, this.state.runs.length - MAX_RUNS);
      this.save();
    },
    runs(f) {
      f = f || {};
      return this.state.runs.filter((r) =>
        (!f.drill || r.drill === f.drill) && (!f.device || r.device === f.device) && (!f.level || r.level === f.level));
    },
    best(drill, device, level) {
      const rs = this.runs({ drill, device, level });
      return rs.length ? Math.max(...rs.map((r) => r.score)) : null;
    },
    /** Mean of the latest n scores for a drill+device+level, or null. */
    avgRecent(drill, device, level, n) {
      const rs = this.runs({ drill, device, level }).slice(-(n || 5));
      return rs.length ? u.mean(rs.map((r) => r.score)) : null;
    },
    /** Trackball-vs-mouse ratio, computed only across levels both devices have been played at. */
    compare() {
      const rows = MA.drills.map((def) => {
        const levels = [];
        for (let l = 1; l <= 5; l++) {
          const m = this.avgRecent(def.id, 'mouse', l);
          const t = this.avgRecent(def.id, 'trackball', l);
          if (m && t) levels.push({ level: l, mouse: m, ball: t, ratio: t / m });
        }
        return {
          def, levels,
          ratio: levels.length ? u.mean(levels.map((x) => x.ratio)) : null,
          hasMouse: this.runs({ drill: def.id, device: 'mouse' }).length > 0,
          hasBall: this.runs({ drill: def.id, device: 'trackball' }).length > 0
        };
      });
      const rs = rows.filter((r) => r.ratio != null).map((r) => r.ratio);
      return { rows, overall: rs.length ? u.mean(rs) : null, covered: rs.length };
    },
    streak() {
      const days = new Set(this.state.runs.map((r) => u.dayKey(r.t)));
      let d = new Date();
      if (!days.has(u.dayKey(d.getTime()))) d.setDate(d.getDate() - 1);
      let n = 0;
      while (days.has(u.dayKey(d.getTime()))) { n++; d.setDate(d.getDate() - 1); }
      return n;
    },
    currentDay() {
      const done = new Set(this.state.plan.done);
      for (let i = 1; i <= MA.plan.length; i++) if (!done.has(i)) return i;
      return MA.plan.length;
    },
    completeDay(day) {
      if (!this.state.plan.done.includes(day)) this.state.plan.done.push(day);
      this.save();
    },
    exportJSON() { return JSON.stringify(this.state, null, 2); },
    importJSON(text) {
      const data = JSON.parse(text);
      if (!data || typeof data !== 'object' || !Array.isArray(data.runs)) throw new Error('Not a Mouse & Aim export file.');
      this.state = merge(defaults(), data);
      this.save();
    },
    reset() { this.state = defaults(); this.save(); }
  });

  /* ---------------------------------------------------------------- audio */
  MA.audio = {
    ctx: null,
    enabled: true,
    _ensure() {
      if (!this.ctx) {
        try { const C = window.AudioContext || window.webkitAudioContext; if (C) this.ctx = new C(); } catch (e) { /* no audio */ }
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    tone(freq, dur, type, vol, slide) {
      if (!this.enabled) return;
      const c = this._ensure();
      if (!c) return;
      const t = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
      g.gain.setValueAtTime(vol || 0.04, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + dur + 0.02);
    },
    hit() { this.tone(660, 0.07, 'sine', 0.05, 320); },
    miss() { this.tone(150, 0.1, 'square', 0.025); },
    tick() { this.tone(440, 0.05, 'sine', 0.03); },
    go() { this.tone(880, 0.14, 'sine', 0.05); },
    done() { this.tone(523, 0.12, 'sine', 0.05); setTimeout(() => this.tone(784, 0.2, 'sine', 0.05), 120); }
  };

  /* ---------------------------------------------------------------- toast */
  MA.toast = function (msg) {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(MA.toast._t);
    MA.toast._t = setTimeout(() => t.classList.remove('show'), 3200);
  };
})();
