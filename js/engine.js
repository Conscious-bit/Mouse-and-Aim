/* Arena (canvas + input) and Run (briefing -> countdown -> drill -> results). */
(function () {
  'use strict';
  const MA = window.MA, u = MA.u, C = MA.colors;
  const LEVELS = ['Gentle', 'Steady', 'Sharp', 'Tight', 'Pro'];
  MA.LEVELS = LEVELS;

  class Arena {
    constructor(canvas) {
      this.canvas = canvas;
      this.g = canvas.getContext('2d');
      this.w = 800; this.h = 500;
      this.x = 400; this.y = 250; this.px = 400; this.py = 250;
      this.speed = 0; this.hasPos = false; this.down = false;
      this.locked = false; this.sens = 1;
      this.fx = []; this.pausedTotal = 0;
    }
    now() { return performance.now() - this.pausedTotal; }
    resize() {
      const r = this.canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      this.w = r.width; this.h = r.height;
      this.canvas.width = Math.max(1, Math.round(r.width * dpr));
      this.canvas.height = Math.max(1, Math.round(r.height * dpr));
      this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    ring(x, y, color, max) { this.fx.push({ x, y, color, max: max || 34, t: performance.now() }); }
    drawFx(g) {
      const t = performance.now();
      this.fx = this.fx.filter((f) => t - f.t < 380);
      for (const f of this.fx) {
        const p = (t - f.t) / 380;
        g.globalAlpha = 1 - p; g.strokeStyle = f.color; g.lineWidth = 2;
        g.beginPath(); g.arc(f.x, f.y, 6 + f.max * p, 0, Math.PI * 2); g.stroke();
      }
      g.globalAlpha = 1;
    }
  }

  class Run {
    /** o: {stage, canvas, overlay, hud:{mid,right}, def, level, device, session, onAction} */
    constructor(o) {
      this.o = o; this.def = o.def; this.level = o.level; this.device = o.device;
      this.canvas = o.canvas; this.overlay = o.overlay; this.hud = o.hud;
      this.a = new Arena(this.canvas);
      this.a.sens = MA.Store.state.settings.sens;
      this.state = 'brief'; this.drill = null; this.destroyed = false;
      this.wantLock = !!(this.def.lockable && MA.Store.state.settings.lock[this.def.id]);
      this._listeners = [];
      this._bind();
      this.a.resize();
      this.last = performance.now();
      this.loop = this.loop.bind(this);
      this.raf = requestAnimationFrame(this.loop);
      this.showBrief();
    }

    on(target, type, fn, opts) { target.addEventListener(type, fn, opts); this._listeners.push([target, type, fn, opts]); }

    _bind() {
      const c = this.canvas, a = this.a;
      this.on(c, 'pointermove', (e) => this.onMove(e));
      this.on(c, 'pointerdown', (e) => this.onDown(e));
      this.on(c, 'pointerup', (e) => this.onUp(e));
      this.on(c, 'pointercancel', (e) => this.onUp(e));
      this.on(c, 'pointerleave', () => { if (!a.locked) a.hasPos = false; });
      this.on(c, 'contextmenu', (e) => e.preventDefault());
      this.on(c, 'dblclick', (e) => e.preventDefault());
      this.on(c, 'wheel', (e) => {
        if (this.state !== 'run' || !this.drill || !this.drill.wheel) return;
        e.preventDefault();
        const px = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * a.h : e.deltaY;
        this.drill.wheel(px);
      }, { passive: false });
      this.on(window, 'keydown', (e) => {
        if (this.state === 'run' && this.drill && this.drill.key && this.drill.key(e)) e.preventDefault();
      });
      this.on(document, 'pointerlockchange', () => {
        a.locked = document.pointerLockElement === c;
        if (a.locked) { a.x = a.w / 2; a.y = a.h / 2; a.hasPos = true; }
        else if (this.state === 'run' && this.wantLock && this.lockedOnce) this.pause();
      });
      this.on(document, 'visibilitychange', () => { if (document.hidden) this.pause(); });
      this.on(this.overlay, 'change', (e) => this.onSet(e));
      this.on(this.overlay, 'click', (e) => {
        const b = e.target.closest('[data-act]');
        if (b) this.act(b.dataset.act, b.dataset.arg);
      });
      if (window.ResizeObserver) {
        this.ro = new ResizeObserver(() => a.resize());
        this.ro.observe(c);
      } else this.on(window, 'resize', () => a.resize());
    }

    destroy() {
      this.destroyed = true;
      cancelAnimationFrame(this.raf);
      this._listeners.forEach(([t, ty, fn, op]) => t.removeEventListener(ty, fn, op));
      if (this.ro) this.ro.disconnect();
      this.exitLock();
    }

    exitLock() { try { if (document.pointerLockElement === this.canvas) document.exitPointerLock(); } catch (e) { /* ignore */ } }
    async requestLock() {
      const c = this.canvas;
      if (!c.requestPointerLock) return;
      try {
        let p;
        try { p = c.requestPointerLock({ unadjustedMovement: true }); } catch (e) { p = c.requestPointerLock(); }
        if (p && p.catch) await p.catch(() => { try { c.requestPointerLock(); } catch (e) { /* ignore */ } });
      } catch (e) { /* unsupported */ }
    }

    /* ----------------------------------------------------------- input */
    _pos(e) {
      const a = this.a;
      if (a.locked) {
        return { x: u.clamp(a.x + (e.movementX || 0) * a.sens, 0, a.w), y: u.clamp(a.y + (e.movementY || 0) * a.sens, 0, a.h) };
      }
      const r = this.canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    onMove(e) {
      const a = this.a, p = this._pos(e);
      const dx = a.hasPos ? p.x - a.x : 0, dy = a.hasPos ? p.y - a.y : 0;
      a.x = p.x; a.y = p.y; a.hasPos = true;
      if (this.state === 'run' && this.drill && this.drill.pointerMove) this.drill.pointerMove(p.x, p.y, dx, dy);
    }
    onDown(e) {
      if (e.pointerType === 'mouse' && e.button > 2) return;
      e.preventDefault();
      try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      const a = this.a;
      if (!a.locked) { const p = this._pos(e); a.x = p.x; a.y = p.y; a.hasPos = true; }
      a.down = true;
      if (this.state === 'run' && this.drill && this.drill.pointerDown) this.drill.pointerDown(a.x, a.y, e.button, e);
    }
    onUp(e) {
      const a = this.a;
      if (!a.locked) { const p = this._pos(e); a.x = p.x; a.y = p.y; }
      a.down = false;
      if (this.state === 'run' && this.drill && this.drill.pointerUp) this.drill.pointerUp(a.x, a.y, e.button, e);
    }

    /* ----------------------------------------------------------- states */
    act(name, arg) {
      MA.audio._ensure();
      if (name === 'level') { this.level = Number(arg); this.showBrief(); }
      else if (name === 'lock') { this.wantLock = !this.wantLock; MA.Store.state.settings.lock[this.def.id] = this.wantLock; MA.Store.save(); this.showBrief(); }
      else if (name === 'start') this.startCountdown();
      else if (name === 'resume') this.resume();
      else if (name === 'retry') { this.drill = null; this.a.fx = []; this.startCountdown(); }
      else if (this.o.onAction) this.o.onAction(name, arg, this);
    }

    onSet(e) {
      const k = e.target.dataset && e.target.dataset.set, st = MA.Store.state.settings;
      if (!k) return;
      if (k === 'sens') { st.sens = u.clamp(Number(e.target.value) || 1, 0.2, 4); this.a.sens = st.sens; const b = e.target.parentNode.querySelector('b'); if (b) b.textContent = st.sens.toFixed(2) + '×'; }
      else if (k === 'configUrl') {
        const url = MA.cleanUrl(e.target.value);
        if (!url) { MA.toast('Enter a full http(s) link.'); e.target.value = st.configUrl; return; }
        st.configUrl = url; e.target.value = url;
        const a = this.overlay.querySelector('.cfg a'); if (a) a.href = url;
      }
      MA.Store.save();
    }

    showOverlay(html) { this.overlay.innerHTML = html; this.overlay.classList.remove('hidden'); }
    hideOverlay() { this.overlay.classList.add('hidden'); }

    showBrief() {
      this.state = 'brief';
      const S = MA.Store, d = this.def;
      const best = S.best(d.id, this.device, this.level), avg = S.avgRecent(d.id, this.device, this.level);
      const chips = LEVELS.map((n, i) =>
        `<button class="chip ${i + 1 === this.level ? 'on' : ''}" data-act="level" data-arg="${i + 1}" aria-pressed="${i + 1 === this.level}">${i + 1} · ${n}</button>`).join('');
      const lock = d.lockable
        ? `<label class="check"><input type="checkbox" data-act="lock" ${this.wantLock ? 'checked' : ''}> Capture cursor (aim mode) <small>Raw, unlimited movement — Esc releases it. Sensitivity is set in Settings.</small></label>` : '';
      const steps = d.how.map((s) => `<li>${u.esc(s)}</li>`).join('');
      this.showOverlay(`
        <div class="panel">
          <p class="eyebrow">${u.esc(d.skill)}</p>
          <h2>${u.esc(d.name)}</h2>
          <p class="lede">${u.esc(d.blurb)}</p>
          <ul class="how">${steps}</ul>
          <div class="chips" role="group" aria-label="Difficulty">${chips}</div>
          ${lock}
          <p class="muted small">Playing as <b class="dev ${this.device}">${MA.deviceName(this.device)}</b> ·
            ${best != null ? `best ${u.fmtNum(best)} · last 5 avg ${u.fmtNum(avg)}` : 'no runs at this level yet'}</p>
          <div class="row"><button class="btn primary" data-act="start" autofocus>Start</button>
          <button class="btn" data-act="back">${this.o.session ? 'Exit session' : 'All drills'}</button></div>
        </div>`);
      this.setHud('', '');
    }

    startCountdown() {
      this.state = 'count';
      this.countStart = performance.now();
      this.lastCount = 4;
      this.hideOverlay();
      if (this.wantLock) this.requestLock();
    }

    begin() {
      const a = this.a;
      this.lockedOnce = a.locked;
      this.fallback = this.wantLock && !a.locked;
      this.pausedTotal = 0; a.pausedTotal = 0;
      this.drill = this.def.create(a, this.level);
      this.t0 = a.now();
      this.state = 'run';
      MA.audio.go();
    }

    pause() {
      if (this.state !== 'run') return;
      this.state = 'paused';
      this.pauseAt = performance.now();
      this.showOverlay(`<div class="panel small"><h2>Paused</h2><p class="lede">Click resume when your hand is ready. The timer was stopped.</p>
        <div class="row"><button class="btn primary" data-act="resume" autofocus>Resume</button><button class="btn" data-act="retry">Restart</button></div></div>`);
    }
    resume() {
      if (this.state !== 'paused') return;
      this.a.pausedTotal += performance.now() - this.pauseAt;
      this.state = 'run';
      this.hideOverlay();
      if (this.wantLock && this.lockedOnce && !this.a.locked) this.requestLock();
    }

    finish() {
      this.state = 'done';
      this.exitLock();
      const res = this.drill.result();
      const S = MA.Store, d = this.def;
      const prevBest = S.best(d.id, this.device, this.level);
      const baseDev = S.state.settings.base;
      const others = MA.deviceIds().filter((x) => x !== this.device).map((x) => ({ id: x, avg: S.avgRecent(d.id, x, this.level) })).filter((x) => x.avg);
      const baseAvg = this.device === baseDev ? null : S.avgRecent(d.id, baseDev, this.level);
      const metrics = {};
      res.metrics.forEach((m) => { metrics[m.key] = Number(m.value.toFixed(3)); });
      const rec = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        t: Date.now(), drill: d.id, level: this.level, device: this.device,
        score: res.score, dur: Math.round((this.a.now() - this.t0) / 100) / 10, metrics
      };
      S.addRun(rec);
      MA.audio.done();
      this.showResult(res, rec, prevBest, baseAvg, others);
      if (this.o.onFinished) this.o.onFinished(rec);
    }

    showResult(res, rec, prevBest, baseAvg, others) {
      const d = this.def, pb = prevBest == null || rec.score > prevBest;
      let vs = '';
      if (baseAvg) {
        vs = `<p class="vs">This run = <b>${Math.round((rec.score / baseAvg) * 100)}%</b> of your ${u.esc(MA.deviceNoun(MA.Store.state.settings.base))} average (${u.fmtNum(baseAvg)}) at this level.</p>`;
      } else if (others.length) {
        vs = others.map((o) => `<p class="vs">Your ${u.esc(MA.deviceNoun(o.id))} average (${u.fmtNum(o.avg)}) is <b>${Math.round((o.avg / rec.score) * 100)}%</b> of this baseline run.</p>`).join('');
      } else {
        vs = `<p class="vs muted">${this.device === MA.Store.state.settings.base ? 'Baseline recorded.' : 'No baseline data at this level yet'}, so there's nothing to compare against.</p>`;
      }
      const grid = res.metrics.map((m) =>
        `<div class="metric"><span>${u.esc(m.label)}</span><b>${u.fmtNum(m.value, m.digits)}<small>${u.esc(m.unit || '')}</small></b></div>`).join('');
      const tips = (d.coach ? d.coach(rec.metrics, this.device) : []).map((t) => `<li>${u.esc(t)}</li>`).join('');
      const s = this.o.session;
      const nextLabel = s ? (s.i + 1 < s.queue.length ? 'Next drill' : 'Finish day') : (this.level < 5 ? 'Level up' : null);
      const nextAct = s ? 'next' : 'levelup';
      this.showOverlay(`
        <div class="panel wide">
          <p class="eyebrow">${u.esc(d.name)} · ${LEVELS[this.level - 1]} · <span class="dev ${this.device}">${MA.deviceName(this.device)}</span></p>
          <div class="score"><b>${u.fmtNum(rec.score)}</b><span>score ${pb ? '<em>new best</em>' : `· best ${u.fmtNum(prevBest)}`}</span></div>
          ${vs}
          <div class="metrics">${grid}</div>
          ${tips ? `<h3>Coach</h3><ul class="how">${tips}</ul>` : ''}
          ${MA.tuneHTML(d, rec.metrics, this.device, MA.Store.state.settings)}
          <div class="row">
            ${nextLabel ? `<button class="btn primary" data-act="${nextAct}" autofocus>${nextLabel}</button>` : ''}
            <button class="btn" data-act="retry">Retry</button>
            <button class="btn" data-act="back">${s ? 'Exit session' : 'All drills'}</button>
          </div>
        </div>`);
    }

    setHud(mid, right) {
      if (this._hm !== mid) { this.hud.mid.textContent = mid; this._hm = mid; }
      if (this._hr !== right) { this.hud.right.textContent = right; this._hr = right; }
    }

    /* ----------------------------------------------------------- loop */
    loop() {
      if (this.destroyed) return;
      this.raf = requestAnimationFrame(this.loop);
      const t = performance.now(), dt = Math.min(50, t - this.last);
      this.last = t;
      const a = this.a, g = a.g;
      const inst = dt > 0 ? Math.hypot(a.x - a.px, a.y - a.py) / (dt / 1000) : 0;
      a.speed = a.speed * 0.6 + inst * 0.4; a.px = a.x; a.py = a.y;
      g.clearRect(0, 0, a.w, a.h);

      if (this.state === 'count') {
        const el = t - this.countStart, n = 3 - Math.floor(el / 700);
        if (n <= 0) this.begin();
        else {
          if (n !== this.lastCount) { this.lastCount = n; MA.audio.tick(); }
          g.fillStyle = C.text; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.font = '700 96px system-ui, sans-serif'; g.fillText(String(n), a.w / 2, a.h / 2 - 10);
          g.font = '500 16px system-ui, sans-serif'; g.fillStyle = C.muted;
          g.fillText({ trackball: 'Rest your hand. Relax your grip on the ball.', trackpad: 'Rest your hand. Keep a light touch on the pad.' }[this.device] || 'Rest your hand. Relax your grip.', a.w / 2, a.h / 2 + 56);
        }
      } else if (this.state === 'run' || this.state === 'paused') {
        if (this.state === 'run') {
          this.drill.update(a.now(), dt);
          const h = this.drill.hud();
          this.setHud(h.mid, h.right);
        }
        this.drill.draw(g);
        if (this.fallback && this.state === 'run') {
          g.fillStyle = C.muted; g.font = '500 12px system-ui'; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
          g.fillText('Cursor capture unavailable here — using the normal cursor', a.w - 12, a.h - 12);
        }
      }
      a.drawFx(g);
      if (a.locked && (this.state === 'run' || this.state === 'count')) {
        g.strokeStyle = C.text; g.lineWidth = 2; g.beginPath();
        g.moveTo(a.x - 10, a.y); g.lineTo(a.x + 10, a.y); g.moveTo(a.x, a.y - 10); g.lineTo(a.x, a.y + 10); g.stroke();
      }
      if (this.state === 'run' && this.drill.finished) this.finish();
    }
  }

  MA.Run = Run;
  MA.Arena = Arena;
})();
