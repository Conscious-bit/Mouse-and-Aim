/* Views: train, plan, progress, learn, settings, drill. */
(function () {
  'use strict';
  const MA = window.MA, u = MA.u, C = MA.colors, S = MA.Store;
  const dev = (d) => `<span class="dev ${d}">${MA.deviceName(d)}</span>`;
  const pct = (v) => Math.round(v * 100) + '%';
  const verdict = (r) => (r == null ? '' : r < 0.6 ? 'Adapting' : r < 0.85 ? 'Getting there' : r < 1 ? 'Near baseline level' : 'On par or better');

  function ring(r) {
    const R = 46, circ = 2 * Math.PI * R, f = r == null ? 0 : u.clamp(r, 0, 1);
    return `<svg class="ring" viewBox="0 0 120 120" role="img" aria-label="${r == null ? 'No transition score yet' : 'Transition score ' + pct(r)}">
      <circle cx="60" cy="60" r="${R}" fill="none" style="stroke:var(--line)" stroke-width="10"/>
      <circle cx="60" cy="60" r="${R}" fill="none" style="stroke:var(--ball)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(circ * f).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 60 60)"/>
      <text x="60" y="60" text-anchor="middle" dominant-baseline="central" class="ring-n">${r == null ? '—' : pct(r)}</text></svg>`;
  }

  /* ---------------------------------------------------------------- train */
  function train(root) {
    const cmp = S.compare(), day = S.currentDay(), d = MA.plan[day - 1], device = S.state.settings.device;
    // The headline and score follow the device in use now, unless that is the baseline (then the device being learned).
    const tgt = device !== cmp.base ? device : S.state.settings.target, tov = cmp.overall[tgt] || { ratio: null, covered: 0 };
    const cards = MA.drills.map((def) => {
      const best = S.best(def.id, device);
      return `<a class="drill-card" href="#drill-${def.id}"><span class="ico">${def.icon}</span>
        <span class="dc-body"><b>${u.esc(def.name)}</b><small>${u.esc(def.tagline)}</small></span>
        <span class="dc-meta"><em>${u.esc(def.skill)}</em><i>${best != null ? 'best ' + u.fmtNum(best) : def.dur}</i></span></a>`;
    }).join('');
    root.innerHTML = `
      <section class="hero">
        <div>
          <p class="eyebrow">Aim training for everyday work</p>
          <h1>Get as fast and accurate on your ${u.esc(MA.deviceNoun(tgt))} as you are on your ${u.esc(MA.deviceNoun(cmp.base))}.</h1>
          <p class="lede">Short aim-trainer drills built from real office and web tasks: clicking small links, dragging files, selecting text, scrolling an inbox and steering menus. Practise on your mouse, laptop trackpad or Keychron trackball with the toggle at the top right; every run is tagged by device so you can compare them side by side.</p>
        </div>
        <div class="score-card card">${ring(tov.ratio)}
          <div><p class="eyebrow">Transition score</p>
          <b>${tov.ratio == null ? 'No comparison yet' : verdict(tov.ratio)}</b>
          <p class="muted small">${tov.ratio == null ? `Play drills on ${u.esc(MA.deviceNoun(tgt))} and on your baseline (${u.esc(MA.deviceNoun(cmp.base))}) at the same level to compare.` : `${u.esc(MA.deviceNoun(tgt))} vs ${u.esc(MA.deviceNoun(cmp.base))} across ${tov.covered} of ${MA.drills.length} drills.`}</p></div>
        </div>
      </section>
      <section class="card today">
        <div><p class="eyebrow">Day ${day} of ${MA.plan.length}${S.state.plan.done.includes(day) ? ' · done' : ''}</p>
          <h2>${u.esc(d.title)}</h2><p class="muted">${u.esc(d.focus)} · ${d.drills.length} drills · plays as ${dev(MA.planDevice(d))}</p></div>
        <div class="row"><button class="btn primary" data-act="start-day" data-day="${day}">Start today's session</button><a class="btn" href="#plan">Full plan</a></div>
      </section>
      <h2 class="sect">Drills <small class="muted">· playing as ${dev(device)}</small></h2>
      <div class="grid">${cards}</div>`;
  }

  /* ---------------------------------------------------------------- plan */
  function plan(root) {
    const cur = S.currentDay(), done = new Set(S.state.plan.done);
    root.innerHTML = `<h1>10-day plan</h1>
      <p class="lede">Day 1 sets your baseline; day 2 onward builds skill on the device you are learning (both are chosen in Settings; the defaults are mouse and Keychron trackball). Checkpoint days repeat the same levels so the comparison is fair. Skip around freely.</p>
      <ol class="plan">${MA.plan.map((d, i) => {
        const n = i + 1;
        return `<li class="card ${done.has(n) ? 'done' : ''} ${n === cur ? 'current' : ''}">
          <span class="dayn">${done.has(n) ? '✓' : n}</span>
          <div class="pl-body"><h3>${u.esc(d.title)} <small>${dev(MA.planDevice(d))}</small></h3>
          <p class="muted">${u.esc(d.focus)}</p><p>${u.esc(d.tip)}</p>
          <p class="chips-ro">${d.drills.map((x) => `<span class="chip ro">${u.esc(MA.drillById(x.id).name)} · L${x.level}</span>`).join('')}</p></div>
          <button class="btn ${n === cur ? 'primary' : ''}" data-act="start-day" data-day="${n}">${done.has(n) ? 'Repeat' : 'Start'}</button></li>`;
      }).join('')}</ol>`;
  }

  /* ---------------------------------------------------------------- progress */
  const DASH = { mouse: '6 4', trackpad: '2 4', trackball: '' };
  function marker(d, cx, cy, col, title) {
    if (d === 'mouse') return `<circle cx="${cx}" cy="${cy}" r="4" style="fill:${col}"><title>${title}</title></circle>`;
    if (d === 'trackpad') return `<polygon points="${cx},${cy - 5} ${cx + 5},${cy + 4} ${cx - 5},${cy + 4}" style="fill:${col}"><title>${title}</title></polygon>`;
    return `<rect x="${cx - 4}" y="${cy - 4}" width="8" height="8" transform="rotate(45 ${cx} ${cy})" style="fill:${col}"><title>${title}</title></rect>`;
  }
  function chartSVG(runs) {
    if (runs.length < 2) return '<p class="muted pad">Play this drill at least twice to see a trend.</p>';
    const W = 760, H = 240, L = 44, R = 14, T = 14, B = 26;
    const max = Math.max(...runs.map((r) => r.score)) * 1.1 || 1;
    const x = (i) => L + (i / (runs.length - 1)) * (W - L - R), y = (v) => T + (1 - v / max) * (H - T - B);
    let g = '';
    for (let k = 0; k <= 4; k++) { const v = (max * k) / 4, yy = y(v); g += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" style="stroke:var(--line)"/><text x="${L - 8}" y="${yy + 4}" text-anchor="end" class="ax">${Math.round(v)}</text>`; }
    for (const d of MA.deviceIds()) {
      const pts = runs.map((r, i) => ({ r, i })).filter((p) => p.r.device === d), col = MA.deviceVar(d);
      if (pts.length > 1) g += `<polyline fill="none" style="stroke:${col}" stroke-width="2" ${DASH[d] ? `stroke-dasharray="${DASH[d]}"` : ''} points="${pts.map((p) => x(p.i).toFixed(1) + ',' + y(p.r.score).toFixed(1)).join(' ')}"/>`;
      pts.forEach((p) => { g += marker(d, x(p.i), y(p.r.score), col, `${u.esc(MA.deviceName(d))} · ${p.r.score}`); });
    }
    g += `<text x="${L}" y="${H - 6}" class="ax">oldest</text><text x="${W - R}" y="${H - 6}" text-anchor="end" class="ax">latest</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Score history for the selected drill">${g}</svg>`;
  }

  function progress(root) {
    const cmp = S.compare(), runs = S.state.runs;
    const totalSec = runs.reduce((s, r) => s + (r.dur || 0), 0);
    let sel = progress.sel && MA.drillById(progress.sel) ? progress.sel : MA.drills[0].id, lvl = progress.lvl || 0;
    const baseName = MA.deviceNoun(cmp.base);
    const legendIcon = { mouse: '●', trackpad: '▲', trackball: '◆' };
    const rows = cmp.rows.map((r) => {
      const bars = cmp.devices.map((dv) => {
        const c = r.per[dv], w = c.ratio == null ? 0 : u.clamp(c.ratio / 1.25, 0, 1) * 100;
        const note = c.ratio != null ? pct(c.ratio) : !r.hasBase ? `needs ${baseName} run` : !c.has ? 'no runs yet' : 'play both at one level';
        return `<div class="cmp-bar"><span class="dev ${dv}">${u.esc(MA.DEVICES.find((x) => x.id === dv).short)}</span>
          <div class="bar" title="100% = your ${u.esc(baseName)} average"><i style="width:${w}%;background:${MA.deviceVar(dv)}"></i><u style="background:${MA.deviceVar(cmp.base)}"></u></div>
          <b class="${c.ratio == null ? 'muted' : ''}">${note}</b></div>`;
      }).join('');
      return `<div class="cmp-row"><span>${u.esc(r.def.name)}</span><div class="cmp-bars">${bars}</div></div>`;
    }).join('');
    const tiles = cmp.devices.map((dv) => {
      const o = cmp.overall[dv];
      return `<div class="card tile"><span>${u.esc(MA.DEVICES.find((x) => x.id === dv).short)} vs ${u.esc(baseName)}</span><b class="dev ${dv}">${o.ratio == null ? '—' : pct(o.ratio)}</b></div>`;
    }).join('');
    const draw = () => {
      const f = runs.filter((r) => r.drill === sel && (!lvl || r.level === lvl)).slice(-40);
      root.querySelector('#chart').innerHTML = chartSVG(f);
    };
    root.innerHTML = `<h1>Progress</h1>
      <div class="tiles">
        <div class="card tile"><span>Runs</span><b>${runs.length}</b></div>
        <div class="card tile"><span>Time trained</span><b>${u.fmtDuration(totalSec)}</b></div>
        <div class="card tile"><span>Day streak</span><b>${S.streak()}</b></div>
        ${tiles}
      </div>
      <section class="card"><div class="row between"><h2>Compare devices</h2>
        <label class="inline">Baseline <select id="sel-base" aria-label="Baseline device">${MA.DEVICES.map((d) => `<option value="${d.id}" ${d.id === cmp.base ? 'selected' : ''}>${u.esc(d.name)}</option>`).join('')}</select></label></div>
        <p class="muted">Average of your latest 5 runs per level, compared only at levels you've played on both devices. 100% = parity with your ${u.esc(baseName)}.</p>
        <div class="cmp">${rows}</div></section>
      <section class="card"><div class="row between"><h2>Score history</h2>
        <div class="row"><select id="sel-d" aria-label="Drill">${MA.drills.map((d) => `<option value="${d.id}" ${d.id === sel ? 'selected' : ''}>${u.esc(d.name)}</option>`).join('')}</select>
        <select id="sel-l" aria-label="Level"><option value="0">All levels</option>${[1, 2, 3, 4, 5].map((l) => `<option value="${l}" ${l === lvl ? 'selected' : ''}>Level ${l}</option>`).join('')}</select></div></div>
        <p class="legend">${MA.deviceIds().map((d) => `<span class="dev ${d}">${legendIcon[d]} ${u.esc(MA.DEVICES.find((x) => x.id === d).short)}</span>`).join(' ')}</p>
        <div id="chart"></div></section>
      <section class="card"><h2>Recent runs</h2>${runs.length ? `<div class="tbl-wrap"><table><thead><tr><th>When</th><th>Drill</th><th>Level</th><th>Device</th><th class="r">Score</th></tr></thead><tbody>${
        runs.slice(-12).reverse().map((r) => `<tr><td>${new Date(r.t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td><td>${u.esc((MA.drillById(r.drill) || { name: r.drill }).name)}</td><td>${r.level}</td><td>${dev(r.device)}</td><td class="r">${u.fmtNum(r.score)}</td></tr>`).join('')
      }</tbody></table></div>` : '<p class="muted">No runs yet. Start with the Day 1 baseline.</p>'}</section>`;
    root.querySelector('#sel-base').onchange = (e) => { setBase(e.target.value); progress(root); };
    root.querySelector('#sel-d').onchange = (e) => { sel = progress.sel = e.target.value; draw(); };
    root.querySelector('#sel-l').onchange = (e) => { lvl = progress.lvl = Number(e.target.value); draw(); };
    draw();
  }

  /** Change the baseline; keeps the learning target different from it. */
  function setBase(id) {
    const st = S.state.settings;
    if (!MA.deviceIds().includes(id)) return;
    st.base = id;
    if (st.target === id) st.target = MA.targetFor(id);
    S.save();
  }

  /* ---------------------------------------------------------------- learn */
  function learn(root) {
    const L = MA.learn, ck = S.state.checklist;
    const tab = MA.learnTab && L.devices[MA.learnTab] ? MA.learnTab : S.state.settings.device, D = L.devices[tab];
    const tabs = MA.DEVICES.map((d) => `<button class="chip ${d.id === tab ? 'on' : ''}" data-act="learn-tab" data-tab="${d.id}" aria-pressed="${d.id === tab}">${u.esc(d.name)}</button>`).join('');
    root.innerHTML = `<h1>Learn</h1><p class="lede">Setup and technique tips for each device, plus how every drill maps to a real task.</p>
      <div class="chips" role="group" aria-label="Device">${tabs}</div>
      <div class="two"><section class="card"><h2>${u.esc(D.heading)}</h2>${D.grips.map((g) => `<h3>${u.esc(g.name)}</h3><p>${u.esc(g.body)}</p>`).join('')}
        <p class="muted small">${u.esc(D.note)}</p></section>
      <section class="card"><h2>Habits to unlearn</h2>${D.habits.map((h) => `<h3>${u.esc(h[0])}</h3><p>${u.esc(h[1])}</p>`).join('')}</section></div>
      <section class="card"><h2>Setup checklist</h2><ul class="checks">${D.checklist.map((c) => `<li><label class="check"><input type="checkbox" data-ck="${c[0]}" ${ck[c[0]] ? 'checked' : ''}> ${u.esc(c[1])}</label></li>`).join('')}</ul></section>
      <section class="card"><h2>Which drill trains what</h2><dl class="map">${L.map.map((m) => `<dt>${u.esc(m[0])}</dt><dd>${u.esc(m[1])}</dd>`).join('')}</dl></section>`;
    root.onchange = (e) => { const k = e.target.dataset && e.target.dataset.ck; if (k) { ck[k] = e.target.checked; S.save(); } };
  }

  /* ---------------------------------------------------------------- settings */
  function themeCard(t, cur) {
    const c = t.c, sw = [c.bg, c.surface, c.accent, c.mouse, c.pad, c.ball].map((x) => `<i style="background:${x}"></i>`).join('');
    return `<button class="theme-card" data-act="theme" data-id="${t.id}" aria-pressed="${t.id === cur}"><span class="sw" aria-hidden="true">${sw}</span><b>${u.esc(t.name)}</b><small>${t.scheme === 'light' ? 'Light' : 'Dark'}${t.lib === 'Built-in' ? '' : ' · ' + u.esc(t.lib)}</small></button>`;
  }
  function themeGallery(cur) {
    const d = MA.themeById('default'), l = MA.themeById('light');
    const auto = `<button class="theme-card" data-act="theme" data-id="auto" aria-pressed="${cur === 'auto'}"><span class="sw" aria-hidden="true">${[d.c.bg, d.c.surface, l.c.surface, l.c.bg].map((x) => `<i style="background:${x}"></i>`).join('')}</span><b>System</b><small>Follows your device</small></button>`;
    const groups = MA.themeGroups().map(([g, ts], i) => `<h3 class="themes-h">${g}</h3><div class="themes">${(i === 0 ? auto : '') + ts.map((t) => themeCard(t, cur)).join('')}</div>`).join('');
    return `<section class="card"><h2>Appearance</h2><p class="muted">Pick a look. Themes come from the daisyUI and Catppuccin libraries (MIT licensed); the drills and charts follow the theme too.</p>${groups}</section>`;
  }

  function settings(root) {
    const st = S.state.settings;
    root.innerHTML = `<h1>Settings</h1>${themeGallery(st.theme)}
      <section class="card form"><label class="check"><input type="checkbox" id="s-sound" ${st.sound ? 'checked' : ''}> Sound effects</label>
        <label>Baseline device (what you are comparing against)
          <select id="s-base">${MA.DEVICES.map((d) => `<option value="${d.id}" ${d.id === st.base ? 'selected' : ''}>${u.esc(d.name)}</option>`).join('')}</select></label>
        <label>Device you are learning (used by the plan and the transition score)
          <select id="s-target">${MA.DEVICES.filter((d) => d.id !== st.base).map((d) => `<option value="${d.id}" ${d.id === st.target ? 'selected' : ''}>${u.esc(d.name)}</option>`).join('')}</select></label>
        <label>Aim-mode sensitivity <b id="s-sens-v">${st.sens.toFixed(2)}×</b>
          <input type="range" id="s-sens" min="0.2" max="3" step="0.05" value="${st.sens}"></label>
        <label>Keychron trackball settings app link (used on trackball runs) <input type="url" id="s-cfg" value="${u.esc(st.configUrl)}" spellcheck="false"></label>
        <p class="muted small">Only applies when "Capture cursor" is enabled in a drill briefing. Otherwise your OS pointer speed is used, which is what you want for realistic office practice.</p></section>
      <section class="card"><h2>Your data</h2><p class="muted">Saved in this browser${S.persistent() ? '' : ' (storage is blocked, so progress will be lost on reload)'}. Export a backup before clearing browser data.</p>
        <div class="row"><button class="btn" data-act="export">Export JSON</button><button class="btn" data-act="copy">Copy JSON</button><label class="btn">Import JSON<input type="file" id="s-import" accept="application/json" hidden></label><button class="btn danger" data-act="reset">Reset all data</button></div></section>`;
    root.querySelector('#s-base').onchange = (e) => { setBase(e.target.value); settings(root); };
    root.querySelector('#s-target').onchange = (e) => { st.target = e.target.value; S.save(); };
    root.querySelector('#s-sound').onchange = (e) => { st.sound = MA.audio.enabled = e.target.checked; S.save(); };
    root.querySelector('#s-sens').oninput = (e) => { st.sens = Number(e.target.value); root.querySelector('#s-sens-v').textContent = st.sens.toFixed(2) + '×'; S.save(); };
    root.querySelector('#s-cfg').onchange = (e) => {
      const url = MA.cleanUrl(e.target.value);
      if (!url) { MA.toast('Enter a full http(s) link.'); e.target.value = st.configUrl; return; }
      st.configUrl = e.target.value = url; S.save(); MA.toast('Link saved.');
    };
    root.querySelector('#s-import').onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onload = () => { try { S.importJSON(String(rd.result)); MA.toast('Imported ' + S.state.runs.length + ' runs.'); MA.syncDevice(); MA.render(); } catch (err) { MA.toast(err.message || 'Import failed.'); } };
      rd.readAsText(f);
    };
  }

  /* ---------------------------------------------------------------- drill */
  function drill(root, params) {
    const sess = MA.session;
    const inSession = params.session && sess;
    let id = params.id, level = params.level;
    if (inSession) { const it = sess.queue[sess.i]; id = it.id; level = it.level; }
    const def = MA.drillById(id);
    if (!def) { location.hash = '#train'; return; }
    root.innerHTML = `<div class="drill-top"><a class="btn small" href="${inSession ? '#plan' : '#train'}">← ${inSession ? 'Plan' : 'Drills'}</a>
      <div class="dt-title"><b>${u.esc(def.name)}</b>${inSession ? `<small class="muted"> · Day ${sess.day}, drill ${sess.i + 1}/${sess.queue.length}</small>` : ''}</div>
      <div class="dt-hud"><span id="hud-mid"></span><b id="hud-right"></b></div></div>
      <div class="stage"><canvas id="cv" aria-label="${u.esc(def.name)} training arena"></canvas><div class="overlay" id="ov"></div></div>`;
    const run = new MA.Run({
      def, level: level || 2, device: S.state.settings.device, session: inSession ? sess : null,
      canvas: root.querySelector('#cv'), overlay: root.querySelector('#ov'),
      hud: { mid: root.querySelector('#hud-mid'), right: root.querySelector('#hud-right') },
      onAction(act) {
        if (act === 'back') location.hash = inSession ? '#plan' : '#train';
        else if (act === 'levelup') { run.destroy(); MA.pendingLevel = Math.min(5, run.level + 1); MA.navigate('#drill-' + id); }
        else if (act === 'next') {
          if (sess.i + 1 < sess.queue.length) { sess.i++; run.destroy(); MA.render(); }
          else { S.completeDay(sess.day); MA.session = null; MA.toast('Day ' + sess.day + ' complete — nice work.'); location.hash = '#progress'; }
        }
      }
    });
    MA.activeRun = run;
    return () => { run.destroy(); MA.activeRun = null; };
  }

  MA.views = { train, plan, progress, learn, settings, drill };
})();
