/* Drill implementations. Each drill: update(now,dt) draw(g) hud() result() + optional pointer/wheel/key handlers. */
(function () {
  'use strict';
  const MA = window.MA, u = MA.u, C = MA.colors;
  const M = (key, label, value, unit, digits) => ({ key, label, value: Number.isFinite(value) ? value : 0, unit: unit || '', digits: digits || 0 });
  const secs = (ms) => (ms / 1000).toFixed(1) + 's';

  function disc(g, x, y, r, fill, stroke, lw) {
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.lineWidth = lw || 2; g.strokeStyle = stroke; g.stroke(); }
  }
  function rrect(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function label(g, s, x, y, size, color, align, weight, font) {
    g.font = `${weight || 600} ${size}px ${font || 'system-ui, sans-serif'}`;
    g.fillStyle = color; g.textAlign = align || 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y);
  }
  const place = (a, prev, minD, maxD, mx, my) => {
    let x = prev.x, y = prev.y, ok = false;
    for (let i = 0; i < 80 && !ok; i++) {
      const D = u.rand(minD, maxD), ang = u.rand(0, Math.PI * 2);
      x = prev.x + Math.cos(ang) * D; y = prev.y + Math.sin(ang) * D;
      ok = x >= mx && x <= a.w - mx && y >= my && y <= a.h - my;
    }
    return { x: u.clamp(x, mx, Math.max(mx, a.w - mx)), y: u.clamp(y, my, Math.max(my, a.h - my)) };
  };

  /* ===================================================== Pointing family
     Web Buttons, Tiny Links, Click Types. Throughput (Fitts) based scoring. */
  const KIND_COL = { get left() { return C.teal; }, get double() { return C.amber; }, get right() { return C.violet; } };
  const KIND_LABEL = { left: 'Click', double: 'Double', right: 'Right' };
  const BTN_LABELS = ['Save', 'Send', 'Next', 'Submit', 'Buy', 'OK', 'Reply', 'Open', 'Apply'];
  const LINK_LABELS = ['pricing', 'docs', 'log in', 'cart', 'reply', 'share', 'menu', 'settings', 'download', 'forgot password?', 'terms', 'unsubscribe'];

  class Pointing {
    constructor(a, level, cfg) {
      this.a = a; this.cfg = cfg; this.d = cfg.sizes[level - 1];
      Object.assign(this, { hits: 0, misses: 0, clean: 0, sumID: 0, sumMT: 0, drifts: [], over: 0, finished: false, press: null, start: a.now() });
      this.prev = { x: a.x, y: a.y };
      this.spawn();
    }
    spawn() {
      const a = this.a, c = this.cfg, d = u.rand(this.d[0], this.d[1]);
      const skin = c.skin === 'ui' ? u.pick(['button', 'check', 'close', 'link'])
        : c.skin === 'tiny' ? u.pick(['link', 'link', 'check', 'close']) : c.skin;
      const kind = c.kinds ? u.pick(c.kinds) : 'left';
      const T = { skin, kind, t0: a.now(), inside: false, first: null, firstT: 0, text: '', fs: 12 };
      const g = a.g;
      if (skin === 'button') {
        T.text = c.kinds ? KIND_LABEL[kind] : u.pick(BTN_LABELS);
        T.hh = Math.max(5, d * 0.34); T.fs = Math.max(8, T.hh * 1.15);
        g.font = `600 ${T.fs}px system-ui`;
        T.hw = Math.max(T.hh * 2, g.measureText(T.text).width / 2 + T.hh * 0.9);
      } else if (skin === 'link') {
        T.text = u.pick(LINK_LABELS); T.fs = Math.max(9, d * 0.9);
        g.font = `500 ${T.fs}px system-ui`;
        T.hw = g.measureText(T.text).width / 2 + 2; T.hh = T.fs * 0.62;
      } else if (skin === 'check') { T.hw = T.hh = Math.max(5, d * 0.3); }
      else { T.hw = T.hh = Math.max(5, d * 0.32); }
      const p = place(a, this.prev, c.minDist, c.maxDist, T.hw + 14, T.hh + 14);
      T.x = p.x; T.y = p.y;
      T.inside = this.hitTest(a.x, a.y, T);
      this.T = T;
    }
    hitTest(x, y, T) {
      T = T || this.T;
      if (T.skin === 'close') return Math.hypot(x - T.x, y - T.y) <= T.hw;
      return Math.abs(x - T.x) <= T.hw && Math.abs(y - T.y) <= T.hh;
    }
    fail(x, y) { this.misses++; this.T.firstT = 0; this.a.ring(x, y, C.red, 24); MA.audio.miss(); }
    pointerMove(x, y, dx, dy) {
      if (this.press) this.press.drift += Math.hypot(dx, dy);
      const ins = this.hitTest(x, y);
      if (this.T.inside && !ins) this.over++;
      this.T.inside = ins;
    }
    pointerDown(x, y, btn) {
      const need = this.T.kind === 'right' ? 2 : 0;
      const ok = this.hitTest(x, y) && btn === need;
      this.press = { ok, drift: 0, x, y, t: this.a.now() };
      if (!ok) this.fail(x, y);
    }
    pointerUp(x, y) {
      const p = this.press; this.press = null;
      if (!p || !p.ok) return;
      const T = this.T;
      if (!this.hitTest(x, y)) { this.fail(x, y); return; }
      if (T.kind === 'double') {
        if (!T.firstT || p.t - T.firstT > 450 || Math.hypot(p.x - T.first.x, p.y - T.first.y) > 8) {
          T.firstT = p.t; T.first = { x: p.x, y: p.y }; T.firstDrift = p.drift;
          this.a.ring(p.x, p.y, C.amber, 14);
          return;
        }
        p.drift = Math.max(p.drift, T.firstDrift);
      }
      const W = Math.min(T.hw, T.hh) * 2, D = Math.hypot(T.x - this.prev.x, T.y - this.prev.y);
      this.hits++;
      this.sumID += Math.log2(D / W + 1);
      this.sumMT += Math.max(150, p.t - T.t0);
      this.drifts.push(p.drift);
      if (p.drift <= this.cfg.cleanPx) this.clean++;
      this.a.ring(T.x, T.y, KIND_COL[T.kind]); MA.audio.hit();
      this.prev = { x: p.x, y: p.y };
      if (this.hits >= this.cfg.count) { this.finished = true; this.end = this.a.now(); } else this.spawn();
    }
    update() {}
    hud() { return { mid: `${this.hits} / ${this.cfg.count}`, right: secs(this.a.now() - this.start) }; }
    draw(g) {
      const T = this.T, a = this.a, col = KIND_COL[T.kind], settled = T.inside && a.speed < 60;
      if (T.skin === 'button') {
        rrect(g, T.x - T.hw, T.y - T.hh, T.hw * 2, T.hh * 2, T.hh * 0.45);
        g.fillStyle = settled ? col + '66' : T.inside ? col + '33' : C.surface2; g.fill();
        g.lineWidth = 2; g.strokeStyle = col; g.stroke();
        label(g, T.text, T.x, T.y + 0.5, T.fs, C.text);
      } else if (T.skin === 'link') {
        if (T.inside) { g.fillStyle = settled ? C.a(C.blue, 0.35) : C.a(C.blue, 0.16); g.fillRect(T.x - T.hw, T.y - T.hh, T.hw * 2, T.hh * 2); }
        label(g, T.text, T.x, T.y, T.fs, C.blue, 'center', 500);
        g.strokeStyle = C.blue; g.lineWidth = 1; g.beginPath();
        g.moveTo(T.x - T.hw + 2, T.y + T.fs * 0.55); g.lineTo(T.x + T.hw - 2, T.y + T.fs * 0.55); g.stroke();
      } else if (T.skin === 'check') {
        rrect(g, T.x - T.hw, T.y - T.hh, T.hw * 2, T.hh * 2, 3);
        g.fillStyle = settled ? col + '66' : C.surface2; g.fill(); g.lineWidth = 2; g.strokeStyle = col; g.stroke();
      } else {
        disc(g, T.x, T.y, T.hw, settled ? C.a(C.red, 0.45) : C.surface2, C.red, 2);
        g.strokeStyle = C.text; g.lineWidth = 2; g.beginPath(); const k = T.hw * 0.4;
        g.moveTo(T.x - k, T.y - k); g.lineTo(T.x + k, T.y + k); g.moveTo(T.x + k, T.y - k); g.lineTo(T.x - k, T.y + k); g.stroke();
      }
      if (T.kind === 'double' && T.firstT) {
        const left = 450 - (a.now() - T.firstT);
        if (left > 0) { g.strokeStyle = C.amber; g.lineWidth = 3; g.beginPath(); g.arc(T.x, T.y - T.hh - 12, 6, -Math.PI / 2, -Math.PI / 2 + (left / 450) * Math.PI * 2); g.stroke(); }
      }
    }
    result() {
      const att = this.hits + this.misses, acc = att ? this.hits / att : 0;
      const tp = this.sumMT ? this.sumID / (this.sumMT / 1000) : 0;
      const cleanRate = this.hits ? this.clean / this.hits : 0;
      let score = 100 * tp * acc;
      if (this.cfg.penalizeSlip) score *= cleanRate;
      return {
        score: Math.round(score),
        metrics: [
          M('tp', 'Throughput', tp, 'bits/s', 2), M('acc', 'Accuracy', acc * 100, '%'),
          M('mt', 'Avg time / target', this.sumMT / Math.max(1, this.hits), 'ms'),
          M('drift', 'Click drift', u.mean(this.drifts), 'px', 1),
          M('over', 'Overshoots / target', this.over / Math.max(1, this.hits), '', 2),
          M('clean', 'Clean clicks', cleanRate * 100, '%')
        ]
      };
    }
  }

  /* ===================================================== Window Chase */
  class Chase {
    constructor(a, level) {
      this.a = a; this.speed = [150, 210, 280, 350, 430][level - 1]; this.r = [46, 38, 30, 24, 19][level - 1];
      this.turn = 1.4 + level * 0.25;
      this.T = { x: a.w / 2, y: a.h / 2 }; this.ang = u.rand(0, 6.28); this.ph = u.rand(0, 10); this.p2 = u.rand(0, 10);
      this.dur = 21500; this.warm = 1500; this.start = a.now(); this.on = 0; this.tot = 0; this.err = 0; this.finished = false; this.el = 0;
    }
    update(now, dt) {
      const a = this.a, s = dt / 1000, T = this.T;
      this.el = now - this.start; this.ph += s;
      this.ang += (Math.sin(this.ph * 0.9) + Math.sin(this.ph * 2.1 + this.p2) * 0.7) * s * this.turn;
      const m = this.r + 24;
      if (T.x < m + 40 || T.x > a.w - m - 40 || T.y < m + 40 || T.y > a.h - m - 40) {
        const want = Math.atan2(a.h / 2 - T.y, a.w / 2 - T.x);
        const diff = Math.atan2(Math.sin(want - this.ang), Math.cos(want - this.ang));
        this.ang += u.clamp(diff, -1, 1) * s * 5;
      }
      T.x = u.clamp(T.x + Math.cos(this.ang) * this.speed * s, m, a.w - m);
      T.y = u.clamp(T.y + Math.sin(this.ang) * this.speed * s, m, a.h - m);
      if (this.el >= this.warm) {
        const d = Math.hypot(a.x - T.x, a.y - T.y);
        this.tot += dt; this.err += d * dt; if (d <= this.r) this.on += dt;
      }
      if (this.el >= this.dur) this.finished = true;
    }
    hud() {
      const w = this.el < this.warm;
      return { mid: w ? 'Get on the window…' : `On target ${Math.round((this.on / Math.max(1, this.tot)) * 100)}%`, right: secs(Math.max(0, this.dur - this.el)) };
    }
    draw(g) {
      const T = this.T, a = this.a, on = Math.hypot(a.x - T.x, a.y - T.y) <= this.r;
      const r = this.r;
      disc(g, T.x, T.y, r, on ? C.a(C.teal, 0.28) : C.a(C.teal, 0.1), on ? C.teal : C.dim, 2);
      rrect(g, T.x - r * 0.55, T.y - r * 0.45, r * 1.1, r * 0.9, 4);
      g.strokeStyle = on ? C.teal : C.dim; g.lineWidth = 2; g.stroke();
      g.beginPath(); g.moveTo(T.x - r * 0.55, T.y - r * 0.2); g.lineTo(T.x + r * 0.55, T.y - r * 0.2); g.stroke();
    }
    result() {
      const f = this.on / Math.max(1, this.tot);
      return { score: Math.round(1000 * f), metrics: [
        M('on', 'Time on target', f * 100, '%'), M('err', 'Avg distance off', this.err / Math.max(1, this.tot), 'px'),
        M('speed', 'Target speed', this.speed, 'px/s')] };
    }
  }

  /* ===================================================== Menu Steer */
  const STEP = 3;
  function catmull(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
    return { x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) };
  }
  function buildPath(ctrl) {
    const dense = [];
    for (let i = 0; i < ctrl.length - 1; i++) {
      const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
      for (let k = 0; k < 24; k++) dense.push(catmull(p0, p1, p2, p3, k / 24));
    }
    dense.push(ctrl[ctrl.length - 1]);
    const out = [dense[0]]; let acc = 0, pos = dense[0];
    for (let i = 1; i < dense.length; i++) {
      const b = dense[i]; let rem = Math.hypot(b.x - pos.x, b.y - pos.y);
      while (acc + rem >= STEP) {
        const need = STEP - acc, f = need / rem;
        pos = { x: pos.x + (b.x - pos.x) * f, y: pos.y + (b.y - pos.y) * f };
        out.push(pos); rem -= need; acc = 0;
      }
      acc += rem; pos = b;
    }
    return out;
  }

  class Steer {
    constructor(a, level) {
      this.a = a; this.hw = [26, 20, 15, 11, 8][level - 1]; this.total = 3; this.k = 0;
      this.inside = 0; this.tot = 0; this.len = 0; this.finished = false; this.start = a.now(); this.times = [];
      this.newPath();
    }
    newPath() {
      const a = this.a, n = 7, mx = 70, ctrl = [];
      for (let i = 0; i < n; i++) {
        const x = mx + ((a.w - 2 * mx) * i) / (n - 1);
        const y = i === 0 || i === n - 1 ? a.h * u.rand(0.42, 0.58) : a.h * (i % 2 ? u.rand(0.2, 0.36) : u.rand(0.64, 0.8));
        ctrl.push({ x, y });
      }
      if (this.k % 2 === 1) ctrl.reverse();
      const pts = buildPath(ctrl);
      this.P = { pts, p: 0, started: this.k > 0, t0: this.k > 0 ? this.a.now() : 0 };
      this.len += (pts.length - 1) * STEP;
    }
    update(now, dt) {
      const a = this.a, P = this.P, pts = P.pts;
      if (!P.started) {
        if (Math.hypot(a.x - pts[0].x, a.y - pts[0].y) <= this.hw + 10) { P.started = true; P.t0 = now; this.begun = this.begun || now; }
        return;
      }
      const hi = Math.min(pts.length - 1, P.p + Math.ceil(110 / STEP));
      let best = P.p, bd = Infinity;
      for (let i = P.p; i <= hi; i++) {
        const d = Math.hypot(a.x - pts[i].x, a.y - pts[i].y);
        if (d < bd) { bd = d; best = i; }
      }
      this.tot += dt;
      this.ok = bd <= this.hw;
      if (this.ok) { P.p = best; this.inside += dt; }
      if (P.p >= pts.length - 3) {
        this.times.push(now - P.t0); MA.audio.hit(); a.ring(pts[pts.length - 1].x, pts[pts.length - 1].y, C.teal, 30);
        this.k++;
        if (this.k >= this.total) { this.finished = true; this.endT = now; } else this.newPath();
      }
    }
    hud() { return { mid: `Path ${Math.min(this.k + 1, this.total)} / ${this.total}`, right: this.P.started ? secs(this.tot) : 'Enter the start' }; }
    draw(g) {
      const P = this.P, pts = P.pts, hw = this.hw, a = this.a;
      const trace = (to) => { g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (let i = 1; i <= to; i++) g.lineTo(pts[i].x, pts[i].y); };
      g.lineCap = 'round'; g.lineJoin = 'round';
      trace(pts.length - 1); g.lineWidth = hw * 2 + 4; g.strokeStyle = C.line; g.stroke();
      g.lineWidth = hw * 2; g.strokeStyle = C.bg2; g.stroke();
      if (P.p > 0) { trace(P.p); g.lineWidth = hw * 2; g.strokeStyle = C.a(C.teal, 0.2); g.stroke(); }
      g.setLineDash([2, 8]); trace(pts.length - 1); g.lineWidth = 1; g.strokeStyle = C.guide; g.stroke(); g.setLineDash([]);
      const s = pts[0], e = pts[pts.length - 1];
      disc(g, s.x, s.y, hw + 6, C.a(C.teal, 0.18), C.teal, 2);
      label(g, 'START', s.x, s.y - hw - 18, 11, C.teal);
      disc(g, e.x, e.y, hw + 6, C.a(C.amber, 0.12), C.amber, 2);
      label(g, 'END', e.x, e.y - hw - 18, 11, C.amber);
      if (P.started) disc(g, a.x, a.y, 5, null, this.ok === false ? C.red : C.teal, 2);
    }
    result() {
      const totalT = this.times.reduce((s, t) => s + t, 0), f = this.inside / Math.max(1, this.tot);
      const ideal = (this.len / 350) * 1000;
      return { score: Math.round(1000 * f * f * Math.min(1, ideal / Math.max(1, totalT))), metrics: [
        M('inside', 'Time inside the lane', f * 100, '%'), M('time', 'Total time', totalT / 1000, 's', 1),
        M('speed', 'Avg speed', this.len / Math.max(0.1, totalT / 1000), 'px/s')] };
    }
  }

  /* ===================================================== File Drag */
  const FOLDERS = [
    { name: 'Documents', exts: ['.docx', '.pdf', '.txt'], get col() { return C.teal; } },
    { name: 'Sheets', exts: ['.xlsx', '.csv'], get col() { return C.amber; } },
    { name: 'Images', exts: ['.png', '.jpg', '.gif'], get col() { return C.violet; } },
    { name: 'Slides', exts: ['.pptx', '.key'], get col() { return C.pink; } }
  ];

  class FileDrag {
    constructor(a, level) {
      this.a = a; this.r = [30, 26, 22, 19, 16][level - 1]; this.nb = [2, 2, 3, 3, 4][level - 1];
      this.bs = [150, 130, 120, 105, 92][level - 1]; this.count = 10;
      Object.assign(this, { n: 0, lost: 0, wrong: 0, times: [], finished: false, start: a.now() });
      this.layout(); this.spawn();
    }
    layout() {
      const a = this.a, s = this.bs, m = s / 2 + 18, n = this.nb;
      const pos = n === 2 ? [[m, a.h / 2], [a.w - m, a.h / 2]]
        : n === 3 ? [[m, a.h / 2], [a.w - m, a.h / 2], [a.w / 2, m]]
        : [[m, m], [a.w - m, m], [m, a.h - m], [a.w - m, a.h - m]];
      this.bins = pos.map((p, i) => { const f = FOLDERS[i]; return { x: p[0], y: p[1], s, name: f.name, exts: f.exts, get col() { return f.col; } }; });
    }
    spawn() {
      const a = this.a, k = u.randInt(0, this.nb - 1), x = u.rand(a.w * 0.4, a.w * 0.6), y = u.rand(a.h * 0.5, a.h * 0.68);
      this.tok = { x, y, hx: x, hy: y, k, ext: u.pick(this.bins[k].exts), held: false, t0: a.now(), ox: 0, oy: 0 };
    }
    binAt(x, y) { return this.bins.findIndex((b) => Math.abs(x - b.x) <= b.s / 2 && Math.abs(y - b.y) <= b.s / 2); }
    pointerDown(x, y) {
      const t = this.tok;
      if (!t.held && Math.hypot(x - t.x, y - t.y) <= this.r * 1.2 + 8) { t.held = true; t.ox = t.x - x; t.oy = t.y - y; }
    }
    pointerMove(x, y) {
      const t = this.tok, a = this.a;
      if (t.held) { t.x = u.clamp(x + t.ox, this.r, a.w - this.r); t.y = u.clamp(y + t.oy, this.r, a.h - this.r); }
    }
    pointerUp() {
      const t = this.tok, a = this.a;
      if (!t.held) return;
      t.held = false;
      const b = this.binAt(t.x, t.y);
      if (b === t.k) {
        this.times.push(a.now() - t.t0); a.ring(this.bins[b].x, this.bins[b].y, C.teal, 50); MA.audio.hit();
        this.n++; if (this.n >= this.count) this.finished = true; else this.spawn();
      } else if (b >= 0) { this.wrong++; a.ring(t.x, t.y, C.red, 30); MA.audio.miss(); t.x = t.hx; t.y = t.hy; }
      else { this.lost++; a.ring(t.x, t.y, C.red, 30); MA.audio.miss(); }
    }
    update() {}
    hud() { return { mid: `${this.n} / ${this.count} files`, right: `${this.lost} dropped · ${this.wrong} wrong` }; }
    draw(g) {
      const a = this.a, t = this.tok;
      const hover = t.held ? this.binAt(t.x, t.y) : -1;
      this.bins.forEach((b, i) => {
        const x = b.x - b.s / 2, y = b.y - b.s / 2 + 8;
        g.fillStyle = b.col + (hover === i ? '44' : '1c'); g.strokeStyle = b.col; g.lineWidth = 2;
        g.beginPath(); g.moveTo(x, y + 14); g.lineTo(x, y + b.s - 16); g.arcTo(x, y + b.s - 16 + 14, x + 14, y + b.s - 2, 8); g.lineTo(x + b.s - 14, y + b.s - 2);
        g.arcTo(x + b.s, y + b.s - 2, x + b.s, y + b.s - 16, 8); g.lineTo(x + b.s, y + 10); g.lineTo(x + b.s * 0.42, y + 10); g.lineTo(x + b.s * 0.36, y); g.lineTo(x + 8, y); g.arcTo(x, y, x, y + 10, 8); g.closePath();
        g.fill(); g.stroke();
        label(g, b.name, b.x, b.y + 8, Math.max(12, b.s * 0.13), C.text);
        label(g, b.exts.join(' '), b.x, b.y + 8 + b.s * 0.16, Math.max(10, b.s * 0.095), C.muted, 'center', 500);
      });
      const r = this.r, col = this.bins[t.k].col, w = r * 1.5, h = r * 1.9;
      if (t.held) { g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 14; }
      g.fillStyle = C.text; g.beginPath(); g.moveTo(t.x - w / 2, t.y - h / 2); g.lineTo(t.x + w / 2 - r * 0.4, t.y - h / 2);
      g.lineTo(t.x + w / 2, t.y - h / 2 + r * 0.4); g.lineTo(t.x + w / 2, t.y + h / 2); g.lineTo(t.x - w / 2, t.y + h / 2); g.closePath(); g.fill();
      g.shadowBlur = 0;
      g.fillStyle = col; g.fillRect(t.x - w / 2, t.y + h / 2 - r * 0.7, w, r * 0.7);
      label(g, t.ext, t.x, t.y + h / 2 - r * 0.35, Math.max(8, r * 0.38), C.bg, 'center', 700);
      if (!t.held && a.speed < 50 && Math.hypot(a.x - t.x, a.y - t.y) <= r * 1.2 + 8) { g.strokeStyle = C.teal; g.lineWidth = 2; g.strokeRect(t.x - w / 2 - 4, t.y - h / 2 - 4, w + 8, h + 8); }
    }
    result() {
      const avg = u.mean(this.times), errs = this.lost + this.wrong, accF = this.count / (this.count + errs);
      return { score: Math.round(100 * (3000 / Math.max(300, avg)) * accF), metrics: [
        M('time', 'Avg time / file', avg, 'ms'), M('lost', 'Dropped mid-air', this.lost), M('wrong', 'Wrong folder', this.wrong),
        M('acc', 'Clean drops', accF * 100, '%')] };
    }
  }

  /* ===================================================== Text Select */
  const WORDS = ('meeting agenda quarterly budget review attached invoice customer update schedule project deadline report summary draft approve ' +
    'feedback roadmap deploy release ticket support account password settings profile download upload folder document spreadsheet presentation ' +
    'reminder calendar contract proposal estimate payment receipt shipping order refund policy team manager client vendor launch design ' +
    'research survey results metrics dashboard export import archive restore backup server network browser extension notification').split(' ');

  class TextSelect {
    constructor(a, level) {
      this.a = a; this.tol = [3, 2, 1, 1, 0][level - 1]; this.fs = [20, 17, 15, 14, 13][level - 1]; this.level = level;
      this.count = 8; Object.assign(this, { n: 0, misses: 0, times: [], errs: [], finished: false, start: a.now(), sel: null });
      const g = a.g; this.font = `${this.fs}px ui-monospace, Menlo, Consolas, monospace`; g.font = this.font;
      this.cw = g.measureText('M').width; this.lh = Math.round(this.fs * 1.75);
      this.cols = Math.max(24, Math.floor(Math.min(a.w - 72, 860) / this.cw)); this.y0 = 74;
      this.rows = u.clamp(Math.floor((a.h - this.y0 - 24) / this.lh), 3, 10);
      this.lines = []; this.wordPos = [];
      for (let r = 0; r < this.rows; r++) {
        let line = ''; const pos = [];
        for (;;) {
          const w = u.pick(WORDS);
          if (line.length + w.length + (line ? 1 : 0) > this.cols) break;
          if (line) line += ' ';
          pos.push({ s: line.length, e: line.length + w.length }); line += w;
        }
        this.lines.push(line); this.wordPos.push(pos);
      }
      this.newPhrase();
    }
    x0() { return (this.a.w - this.cols * this.cw) / 2; }
    newPhrase() {
      let r, i, j, r2, s, e;
      for (let tries = 0; tries < 20; tries++) {
        r = u.randInt(0, this.rows - 1); const wp = this.wordPos[r];
        if (wp.length < 4) continue;
        const span = this.level >= 3 && r < this.rows - 1 && Math.random() < 0.5;
        if (span) {
          const wp2 = this.wordPos[r + 1]; if (wp2.length < 3) continue;
          i = u.randInt(wp.length - 3, wp.length - 1); j = u.randInt(1, 2); r2 = r + 1;
          s = r * this.cols + wp[i].s; e = r2 * this.cols + wp2[j].e;
        } else {
          i = u.randInt(0, wp.length - 2); j = Math.min(wp.length - 1, i + u.randInt(1, 3)); r2 = r;
          s = r * this.cols + wp[i].s; e = r * this.cols + wp[j].e;
        }
        if (!this.phrase || Math.abs(s - this.phrase.s) > 30) break;
      }
      this.phrase = { s, e }; this.t0 = this.a.now(); this.sel = null;
    }
    caret(x, y) {
      const row = u.clamp(Math.floor((y - this.y0) / this.lh), 0, this.rows - 1);
      const col = u.clamp(Math.round((x - this.x0()) / this.cw), 0, this.lines[row].length);
      return row * this.cols + col;
    }
    pointerDown(x, y, btn) { if (btn !== 0) return; const c = this.caret(x, y); this.sel = { a: c, b: c, t: this.a.now() }; }
    pointerMove(x, y) { if (this.sel) this.sel.b = this.caret(x, y); }
    pointerUp(x, y) {
      const S = this.sel; if (!S) return; this.sel = null;
      const s = Math.min(S.a, S.b), e = Math.max(S.a, S.b), P = this.phrase;
      const err = Math.abs(s - P.s) + Math.abs(e - P.e);
      if (Math.abs(s - P.s) <= this.tol && Math.abs(e - P.e) <= this.tol) {
        this.times.push(this.a.now() - this.t0); this.errs.push(err); MA.audio.hit(); this.a.ring(x, y, C.teal, 30);
        this.n++; if (this.n >= this.count) this.finished = true; else this.newPhrase();
      } else { this.misses++; MA.audio.miss(); this.a.ring(x, y, C.red, 26); }
    }
    update() {}
    hud() { return { mid: `${this.n} / ${this.count} selections`, right: `${this.misses} missed` }; }
    spans(s, e) {
      const out = [];
      for (let r = 0; r < this.rows; r++) {
        const a = Math.max(s, r * this.cols), b = Math.min(e, r * this.cols + this.lines[r].length);
        if (b > a) out.push({ r, c0: a - r * this.cols, c1: b - r * this.cols });
      }
      return out;
    }
    draw(g) {
      const x0 = this.x0(), P = this.phrase;
      label(g, 'Select the outlined phrase exactly — press at its first letter, release after its last.', this.a.w / 2, 34, 14, C.muted, 'center', 500);
      rrect(g, x0 - 20, this.y0 - 14, this.cols * this.cw + 40, this.rows * this.lh + 20, 10);
      g.fillStyle = C.bg2; g.fill(); g.strokeStyle = C.line; g.lineWidth = 1; g.stroke();
      if (this.sel) {
        g.fillStyle = C.a(C.blue, 0.45);
        this.spans(Math.min(this.sel.a, this.sel.b), Math.max(this.sel.a, this.sel.b)).forEach((p) =>
          g.fillRect(x0 + p.c0 * this.cw, this.y0 + p.r * this.lh, (p.c1 - p.c0) * this.cw, this.lh));
      }
      g.setLineDash([4, 3]); g.strokeStyle = C.teal; g.lineWidth = 1.5;
      this.spans(P.s, P.e).forEach((p) => g.strokeRect(x0 + p.c0 * this.cw - 1, this.y0 + p.r * this.lh + 1, (p.c1 - p.c0) * this.cw + 2, this.lh - 2));
      g.setLineDash([]);
      g.font = this.font; g.fillStyle = C.text; g.textAlign = 'left'; g.textBaseline = 'middle';
      this.lines.forEach((ln, r) => g.fillText(ln, x0, this.y0 + r * this.lh + this.lh / 2));
    }
    result() {
      const acc = this.count / (this.count + this.misses);
      return { score: Math.round(100 * (5000 / Math.max(500, u.mean(this.times))) * acc), metrics: [
        M('time', 'Avg time / selection', u.mean(this.times), 'ms'), M('acc', 'First-try rate', acc * 100, '%'),
        M('err', 'Avg edge error', u.mean(this.errs), 'chars', 1)] };
    }
  }

  /* ===================================================== Inbox Scroll */
  const SENDERS = ['Maya Chen', 'Jordan Ellis', 'Priya Nair', 'Sam Okafor', 'Lena Fischer', 'Diego Ruiz', 'Aiko Tanaka', 'Omar Haddad', 'Grace Liu', 'Tom Becker'];
  const SUBJECTS = ['Invoice attached', 'Re: Q3 roadmap', 'Meeting notes', 'Quick question', 'Your order shipped', 'Weekly digest', 'Action required', 'Fwd: contract draft', 'Lunch Thursday?', 'Design review'];

  class InboxScroll {
    constructor(a, level) {
      this.a = a; this.rowH = 44; this.N = 260; this.count = 8; this.top = 78;
      this.range = [[12, 25], [25, 50], [40, 80], [60, 120], [80, 170]][level - 1];
      Object.assign(this, { n: 0, off: 0, misses: 0, rev: 0, lastDir: 0, times: [], finished: false, start: a.now() });
      this.next();
    }
    viewH() { return this.a.h - this.top - 10; }
    centerRow() { return Math.round((this.off + this.viewH() / 2) / this.rowH); }
    next() {
      const c = this.centerRow(), d = u.randInt(this.range[0], this.range[1]) * (Math.random() < 0.5 ? -1 : 1);
      let t = c + d; if (t < 1 || t > this.N) t = c - d;
      this.target = u.clamp(t, 1, this.N); this.t0 = this.a.now();
    }
    scrollBy(px) {
      const max = this.N * this.rowH - this.viewH();
      this.off = u.clamp(this.off + px, 0, Math.max(0, max));
      const dir = Math.sign(px);
      if (dir && this.lastDir && dir !== this.lastDir) this.rev++;
      if (dir) this.lastDir = dir;
    }
    wheel(px) { this.scrollBy(px); }
    key(e) {
      const m = { ArrowDown: 44, ArrowUp: -44, PageDown: this.viewH() * 0.9, PageUp: -this.viewH() * 0.9 }[e.key];
      if (m == null) return false; this.scrollBy(m); return true;
    }
    rowAt(y) { const i = Math.floor((y - this.top + this.off) / this.rowH) + 1; return y >= this.top && y <= this.a.h - 10 && i >= 1 && i <= this.N ? i : 0; }
    pointerDown(x, y, btn) {
      if (btn !== 0) return;
      const i = this.rowAt(y), a = this.a;
      if (i === this.target) {
        this.times.push(a.now() - this.t0); MA.audio.hit(); a.ring(x, y, C.teal, 26);
        this.n++; if (this.n >= this.count) this.finished = true; else this.next();
      } else { this.misses++; MA.audio.miss(); a.ring(x, y, C.red, 22); }
    }
    update() {}
    hud() { return { mid: `${this.n} / ${this.count} messages`, right: `${this.misses} wrong · ${this.rev} reversals` }; }
    draw(g) {
      const a = this.a, w = Math.min(560, a.w - 40), x0 = (a.w - w) / 2, hov = this.rowAt(a.y);
      label(g, `Open message #${this.target}`, a.w / 2, 30, 22, C.text, 'center', 700);
      const first = Math.floor(this.off / this.rowH) + 1, last = Math.min(this.N, Math.ceil((this.off + this.viewH()) / this.rowH) + 1);
      const visible = this.target >= first && this.target <= last - 1;
      const cr = this.centerRow();
      label(g, visible ? 'It is on screen — click it' : this.target < cr ? '▲ scroll up' : '▼ scroll down', a.w / 2, 56, 13, visible ? C.teal : C.amber, 'center', 600);
      g.save(); g.beginPath(); g.rect(x0, this.top, w, this.viewH()); g.clip();
      g.fillStyle = C.bg2; g.fillRect(x0, this.top, w, this.viewH());
      for (let i = first; i <= last; i++) {
        const y = this.top + (i - 1) * this.rowH - this.off;
        g.fillStyle = i === hov ? C.a(C.teal, 0.16) : i % 2 ? C.row : C.bg2; g.fillRect(x0, y, w, this.rowH);
        label(g, '#' + String(i).padStart(3, '0'), x0 + 14, y + this.rowH / 2, 14, i === this.target && visible ? C.teal : C.muted, 'left', 700, 'ui-monospace, Menlo, monospace');
        label(g, SENDERS[(i * 7) % SENDERS.length], x0 + 76, y + this.rowH / 2, 14, C.text, 'left', 600);
        label(g, SUBJECTS[(i * 5) % SUBJECTS.length] + ' · ' + (1000 + i * 13), x0 + 200, y + this.rowH / 2, 14, C.muted, 'left', 400);
        g.fillStyle = C.line; g.fillRect(x0, y + this.rowH - 1, w, 1);
      }
      g.restore();
      const max = this.N * this.rowH - this.viewH(), th = Math.max(30, this.viewH() * this.viewH() / (this.N * this.rowH));
      g.fillStyle = C.line; rrect(g, x0 + w + 8, this.top + (this.off / max) * (this.viewH() - th), 5, th, 3); g.fill();
    }
    result() {
      const avg = u.mean(this.times), acc = this.count / (this.count + this.misses);
      return { score: Math.round(100 * (8000 / Math.max(800, avg)) * acc), metrics: [
        M('time', 'Avg time / message', avg, 'ms'), M('wrong', 'Wrong clicks', this.misses),
        M('rev', 'Direction reversals', this.rev), M('revp', 'Reversals / message', this.rev / this.count, '', 1)] };
    }
  }

  /* ===================================================== Aim Flick */
  class Flick {
    constructor(a, level) {
      this.a = a; this.r = [34, 28, 22, 17, 13][level - 1]; this.dur = 30000; this.start = a.now(); this.lastHit = this.start;
      Object.assign(this, { hits: 0, misses: 0, times: [], streak: 0, best: 0, finished: false, el: 0, ts: [] });
      for (let i = 0; i < 3; i++) this.spawn();
    }
    spawn() {
      const a = this.a, r = this.r, m = r + 12; let x, y, ok = false;
      for (let i = 0; i < 60 && !ok; i++) {
        x = u.rand(m, a.w - m); y = u.rand(m, a.h - m);
        ok = this.ts.every((t) => Math.hypot(t.x - x, t.y - y) > r * 4) && Math.hypot(a.x - x, a.y - y) > r + 80;
      }
      this.ts.push({ x, y });
    }
    pointerDown(x, y, btn) {
      if (btn !== 0) return;
      const i = this.ts.findIndex((t) => Math.hypot(t.x - x, t.y - y) <= this.r), a = this.a, now = a.now();
      if (i >= 0) {
        this.hits++; this.streak++; this.best = Math.max(this.best, this.streak);
        this.times.push(now - this.lastHit); this.lastHit = now; a.ring(this.ts[i].x, this.ts[i].y, C.teal, 30); MA.audio.hit();
        this.ts.splice(i, 1); this.spawn();
      } else { this.misses++; this.streak = 0; a.ring(x, y, C.red, 20); MA.audio.miss(); }
    }
    update(now) { this.el = now - this.start; if (this.el >= this.dur) this.finished = true; }
    hud() { return { mid: `${this.hits} hits`, right: secs(Math.max(0, this.dur - this.el)) }; }
    draw(g) {
      this.ts.forEach((t) => {
        disc(g, t.x, t.y, this.r, C.a(C.teal, 0.14), C.teal, 2);
        disc(g, t.x, t.y, this.r * 0.55, C.a(C.teal, 0.25));
        disc(g, t.x, t.y, Math.max(2, this.r * 0.14), C.teal);
      });
    }
    result() {
      const att = this.hits + this.misses, acc = att ? this.hits / att : 0;
      return { score: Math.round(this.hits * 10 * acc), metrics: [
        M('hits', 'Targets hit', this.hits), M('acc', 'Accuracy', acc * 100, '%'),
        M('mt', 'Avg time / hit', u.mean(this.times), 'ms'), M('streak', 'Best streak', this.best)] };
    }
  }

  /* ===================================================== Registry + coaching */
  const ico = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  /** Pick the wording for the device the run was played on. */
  const by = (dv, o) => o[dv] || o.mouse;
  const driftTip = (m, dv) => m.drift > 3
    ? `Your pointer moved ${m.drift.toFixed(1)} px between pressing and releasing. ` + by(dv, {
      trackball: 'That\'s the ball nudging as you click. Keep the rolling digits relaxed and still, and press with the button finger only.',
      trackpad: 'That\'s your finger shifting as you click. Stop the finger first, then use the physical click (or a second finger) instead of tapping while still moving.',
      mouse: 'Loosen your grip and press with the clicking finger only, without letting the mouse move.' }) : null;
  const overTip = (m, dv) => m.over > 0.7
    ? 'You often slide past the target and come back. ' + by(dv, {
      trackball: 'Roll in two phases: one confident roll to get close, then tiny fingertip corrections.',
      trackpad: 'Swipe in two phases: one confident swipe to get close, then tiny finger corrections.',
      mouse: 'Move in two phases: one confident move to get close, then tiny wrist corrections.' }) : null;
  const accTip = (m) => m.acc < 85 ? 'Accuracy dipped. Ease off about 10% speed. Consistent misses cost more time than moving slower.' : null;
  const good = (m, s) => s;

  MA.drills = [
    {
      id: 'target', name: 'Web Buttons', skill: 'Point & click', tagline: 'Buttons, checkboxes, close icons and links',
      blurb: 'Click buttons, checkboxes, ✕ icons and links as they appear — the basic grind of every web page. Scored by throughput (bits/s), the standard HCI pointing measure.',
      how: ['Click each target as it appears; misses cost accuracy.', '20 targets per run.'], dur: '≈ 30 s',
      icon: ico('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>'),
      create: (a, l) => new Pointing(a, l, { count: 20, skin: 'ui', sizes: [[56, 90], [42, 70], [30, 52], [20, 38], [12, 26]], minDist: 140, maxDist: 520, cleanPx: 3 }),
      coach: (m, dv) => [driftTip(m, dv), overTip(m, dv), accTip(m)].filter(Boolean),
    },
    {
      id: 'links', name: 'Tiny Links', skill: 'Precision & click stability', tagline: 'Small links and checkboxes, clicked cleanly',
      blurb: 'Small text links, tiny checkboxes and close icons. A click only counts as clean if the pointer stays put between press and release — the classic slip where pressing the button nudges the pointer.',
      how: ['Settle on the target (it glows when you are still), then click.', 'Slipping while clicking lowers your score.', '12 targets.'], dur: '≈ 25 s',
      icon: ico('<path d="M4 8h16M4 12h8"/><path d="M4 17h9" stroke-dasharray="1 3"/><path d="M15 16l5 5M15 16v5h5" />'),
      create: (a, l) => new Pointing(a, l, { count: 12, skin: 'tiny', sizes: [[22, 22], [18, 18], [15, 15], [12, 12], [10, 10]], minDist: 90, maxDist: 340, cleanPx: 2, penalizeSlip: true }),
      coach: (m, dv) => [m.clean < 80 ? `Only ${Math.round(m.clean)}% of clicks were clean. ` + by(dv, {
          trackball: 'Brake the ball with a fingertip pad, let it stop, then press, and release without squeezing the ball hand.',
          trackpad: 'Stop the finger completely, then use the physical click. Tap-to-click lifts can shift the pointer.',
          mouse: 'Stop the mouse, loosen your grip, and press with the clicking finger only.' }) : null,
        m.mt > 1500 ? 'Settling is slow. Make one decisive move to the target, then only micro-adjust the last few pixels instead of hunting back and forth.' : null, overTip(m, dv)].filter(Boolean),
    },
    {
      id: 'clicks', name: 'Click Types', skill: 'Buttons & chording', tagline: 'Left, double and right click',
      blurb: 'Teal = click, amber = double-click, violet = right-click. Learn where each button or gesture lives without looking down, and keep the pointer still while you press.',
      how: ['Match the click to the colour and label.', 'Double-click needs two presses within 0.45 s without moving.', '15 targets.'], dur: '≈ 40 s',
      icon: ico('<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 3v7M7 10h10"/>'),
      create: (a, l) => new Pointing(a, l, { count: 15, skin: 'button', kinds: ['left', 'double', 'right'], sizes: [[56, 70], [46, 60], [38, 50], [30, 42], [24, 34]], minDist: 140, maxDist: 480, cleanPx: 4 }),
      coach: (m, dv) => [m.acc < 85 ? 'Wrong-click types add up. Slow down, name the click in your head ("double", "right"), and use one fixed finger or gesture for each so it becomes muscle memory.' : null,
        driftTip(m, dv)].filter(Boolean),
    },
    {
      id: 'drag', name: 'File Drag', skill: 'Hold & move', tagline: 'Drag files into the right folder',
      blurb: 'Press and hold on a file, move to the matching folder, release. Holding a click while moving the pointer is one of the hardest things to learn on a new device.',
      how: ['Match the file extension to the folder label.', 'Dropping in empty space or the wrong folder costs you.', '10 files.'], dur: '≈ 40 s',
      icon: ico('<path d="M3 7h6l2 2h10v10H3z"/><path d="M12 12v5m-2-2 2 2 2-2"/>'),
      create: (a, l) => new FileDrag(a, l),
      coach: (m, dv) => [m.lost > 0 ? `You dropped files mid-air ${m.lost}×. ` + by(dv, {
          trackball: 'Your button finger let go. Press firmly and keep it down; roll using the other digits and the ball only.',
          trackpad: 'The dragging finger lifted. Keep it in contact with the pad, or turn on three-finger drag / drag lock in your OS trackpad settings.',
          mouse: 'Your button finger let go. Press firmly and keep it down while you move.' }) : null,
        m.wrong > 0 ? 'A few wrong-folder drops: read the extension before you grab, not while you move.' : null].filter(Boolean),
    },
    {
      id: 'select', name: 'Text Select', skill: 'Drag precision', tagline: 'Select an exact phrase in a document',
      blurb: 'Press at the first letter of the outlined phrase, drag, release after its last letter. Copy-paste editing in emails and docs lives or dies by this.',
      how: ['Phrase edges must match within the level\'s tolerance.', 'Higher levels use smaller text and phrases that wrap onto the next line.', '8 selections.'], dur: '≈ 35 s',
      icon: ico('<path d="M4 6h16M4 11h16M4 16h8"/><path d="M16 14v6m-2-6h4m-4 6h4"/>'),
      create: (a, l) => new TextSelect(a, l),
      coach: (m) => [m.acc < 70 ? 'Many selections missed an edge. Move slowly through the last few letters, and check the highlight before releasing.' : null,
        m.err > 1.5 ? `On average you were ${m.err.toFixed(1)} characters off. Park the pointer on the starting letter before pressing instead of pressing on the move.` : null].filter(Boolean),
    },
    {
      id: 'scroll', name: 'Inbox Scroll', skill: 'Scrolling control', tagline: 'Find the right message in a long list',
      blurb: 'Scroll a long inbox with your device\'s scroll method (wheel, two-finger scroll, trackball ring or button + ball) and click the requested message. Arrow keys and Page Up/Down also work.',
      how: ['Open the message number shown at the top.', 'Watch for direction reversals: they mean you overshot.', '8 messages.'], dur: '≈ 45 s',
      icon: ico('<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>'),
      create: (a, l) => new InboxScroll(a, l),
      coach: (m) => [m.revp > 1.5 ? 'You overshoot and reverse a lot. Scroll in short bursts and let it stop fully before correcting.' : null,
        m.wrong > 1 ? 'Check the highlighted row number before clicking — several clicks landed on neighbouring rows.' : null].filter(Boolean),
    },
    {
      id: 'track', name: 'Window Chase', skill: 'Smooth tracking', tagline: 'Follow a moving window, slider or video playhead',
      blurb: 'Keep the pointer on a drifting window for 20 seconds. Trains continuous, small movements, which is what you need for sliders, scrubbing and moving elements.',
      how: ['Stay inside the circle; time on target is your score.', 'Move constantly instead of stop-and-go.'], dur: '≈ 25 s',
      icon: ico('<rect x="4" y="5" width="12" height="10" rx="2"/><path d="M4 8h12M16 19l5-5m0 0h-4m4 0v4"/>'),
      lockable: true,
      create: (a, l) => new Chase(a, l),
      coach: (m, dv) => [m.on < 50 ? 'Try anticipating where the window is going instead of chasing where it is. ' + by(dv, { trackball: 'Keep your fingers moving in small continuous rolls.', trackpad: 'Keep one finger gliding in small continuous motions.', mouse: 'Keep making small continuous corrections.' }) : m.on < 75 ? 'Good start — you lose it on turns. Slow your corrections slightly; over-correcting causes wobble.' : 'Strong tracking. Move up a level.'],
    },
    {
      id: 'steer', name: 'Menu Steer', skill: 'Steering', tagline: 'Glide through dropdown menus and sliders',
      blurb: 'Trace the lane from START to END without leaving it — like moving through a nested dropdown or dragging a slider along a track.',
      how: ['Move your pointer into the START circle to begin.', 'Leaving the lane stops progress; stay inside for a high score.', '3 lanes.'], dur: '≈ 30 s',
      icon: ico('<path d="M3 16c4-10 6 6 10-4s6 2 8-3"/>'),
      create: (a, l) => new Steer(a, l),
      coach: (m, dv) => [m.inside < 75 ? 'Slow down on the bends. ' + by(dv, { trackball: 'Smooth, constant fingertip rolling beats short jerky strokes, especially around curves.', trackpad: 'A smooth, light finger glide beats short jerky strokes, especially around curves.', mouse: 'Smooth, constant movement beats short jerky strokes, especially around curves.' }) : m.speed < 120 ? 'Very accurate but slow — try pushing the pace by 10–15%.' : 'Clean and quick. Tighten the lane next level.'],
    },
    {
      id: 'flick', name: 'Aim Flick', skill: 'Speed & aim', tagline: 'Jump between windows and monitors',
      blurb: 'Three targets on screen at once. Flick to each and click. Trains the big fast moves for multi-monitor work and games. Optional cursor capture removes screen-edge limits.',
      how: ['Hit as many targets as you can in 30 seconds.', 'Misses reset your streak and hurt accuracy.'], dur: '30 s',
      icon: ico('<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>'),
      lockable: true,
      create: (a, l) => new Flick(a, l),
      coach: (m, dv) => [m.acc < 70 ? 'Aim is outrunning control. Aim for 85%+ accuracy before pushing speed.' : null,
        m.mt > 1100 ? 'Long gaps between hits: let one sharp ' + by(dv, { trackball: 'roll', trackpad: 'swipe', mouse: 'move' }) + ' carry you most of the way, then correct.' : null].filter(Boolean),
    }
  ];
  MA.drillById = (id) => MA.drills.find((d) => d.id === id);
})();
