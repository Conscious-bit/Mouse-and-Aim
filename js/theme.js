/* Theme runtime: applies a theme from MA.THEMES (js/themes-data.js) to the CSS variables and to the
   canvas palette (MA.colors) used by the drills. Runs in <head> so the saved theme is applied before first paint. */
(function () {
  'use strict';
  const MA = (window.MA = window.MA || {});
  const KEY = 'mouse-and-aim.v1';

  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = (a) => '#' + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  /** t of colour a, (1 - t) of colour b. */
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v * t + y[i] * (1 - t))); };

  /** Canvas palette. One mutable object so drills that hold a reference always see the active theme. */
  const C = (MA.colors = {});
  C.a = (h, alpha) => { const [r, g, b] = rgb(h); return `rgba(${r},${g},${b},${alpha})`; };

  MA.themeById = (id) => MA.THEMES.find((t) => t.id === id);
  MA.resolveTheme = (id) => {
    if (id === 'auto') {
      const dark = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches;
      return MA.themeById(dark ? 'default' : 'light') || MA.THEMES[0];
    }
    return MA.themeById(id) || MA.THEMES[0];
  };

  MA.applyTheme = function (id) {
    const t = MA.resolveTheme(id), c = t.c, st = document.documentElement.style;
    MA.themeId = id === 'auto' ? 'auto' : t.id;
    const vars = {
      bg: c.bg, surface: c.surface, surface2: c.surface2, text: c.text, accent: c.accent, ink: c.accentInk,
      mouse: c.mouse, 'mouse-ink': c.mouseInk, pad: c.pad, 'pad-ink': c.padInk, ball: c.ball, 'ball-ink': c.ballInk,
      bad: c.bad, good: c.good, pink: c.pink,
      muted: c.muted || mix(c.text, c.surface, 0.7), 'accent-t': c.accentT, 'mouse-t': c.mouseT, 'pad-t': c.padT, 'ball-t': c.ballT, 'good-t': c.goodT
    };
    Object.keys(vars).forEach((k) => st.setProperty('--' + k, vars[k]));
    st.setProperty('--r', t.r + 'px');
    st.setProperty('--rf', t.rf + 'px');
    st.colorScheme = t.scheme;

    Object.assign(C, {
      teal: c.accent, amber: c.ball, blue: c.mouse, violet: c.pad, red: c.bad, pink: c.pink, green: c.good,
      text: c.text, bg: c.bg, surface: c.surface, surface2: c.surface2,
      muted: vars.muted, line: mix(c.text, c.surface, 0.16), guide: mix(c.text, c.surface, 0.28),
      bg2: mix(c.bg, c.surface, 0.5), dim: mix(c.accent, c.bg, 0.6)
    });
    C.row = mix(C.bg2, c.surface, 0.65);
    C.panel = C.bg2;
    window.dispatchEvent(new Event('themechange'));
    return t;
  };

  /* Apply the saved theme immediately (before the page paints). */
  let saved = 'default';
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.settings && typeof s.settings.theme === 'string') saved = s.settings.theme;
  } catch (e) { /* storage blocked or empty */ }
  MA.applyTheme(saved);
  if (window.matchMedia) {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => { if (MA.themeId === 'auto') MA.applyTheme('auto'); };
    if (mq.addEventListener) mq.addEventListener('change', on);
  }
})();
