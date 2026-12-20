/* Post-run tuning advice and device-handling tips.
   Rules read the numbers from the run that just finished (accuracy, click drift, overshoot, timing). */
(function () {
  'use strict';
  const MA = window.MA, u = MA.u;
  MA.DEFAULT_CONFIG_URL = 'https://launcher.keychron.com/';

  const LOWER = 'In your trackball\'s settings app (or your OS pointer-speed slider), lower pointer speed / DPI by one step.';
  const RAISE = 'Raise pointer speed / DPI by one step, in your trackball\'s settings app or the OS pointer-speed slider.';
  const ACCEL = 'Try switching OS pointer acceleration on or off (Windows: "Enhance pointer precision") and keep whichever makes long rolls land more predictably.';

  const HANDLING = {
    target: ['Rest your palm and roll with fingertips (or thumb) only, not your wrist or arm.', 'Roll once to get near the target, then make tiny corrections. Avoid chasing with repeated flicks.', 'Press buttons with a different finger from the ones that roll the ball.'],
    links: ['Brake the ball with a fingertip pad, count "one", then click.', 'Release the button without squeezing with the ball hand.', 'For tiny links on real pages, keyboard Tab and Enter is a perfectly good fallback.'],
    clicks: ['Give each button one finger and learn them with your eyes on the screen, not the device.', 'On a double-click the second press is where the ball drifts: keep the ball hand still.', 'If a button is awkward to reach, remap it instead of contorting your hand.'],
    drag: ['Hold with the button finger and roll with the others. Don\'t press harder as you roll.', 'Get a firm grab first, move second, release only after the ball has stopped.', 'On Windows, ClickLock (Mouse settings) lets you drag without holding a button.'],
    select: ['Park on the first letter, then press. Don\'t press while the ball is still moving.', 'Shift + arrow keys nudge a selection edge when you miss by a character.', 'Double-click selects a word and triple-click a paragraph, which saves a lot of rolling.'],
    scroll: ['Scroll in short bursts and let it settle before correcting.', 'Try each scroll method your model offers (ring, button + ball, or wheel) and stick with one for a week.', 'Page Up / Page Down and Space are great for long documents.'],
    track: ['Keep rolling continuously in small corrections instead of stop-and-go.', 'Look slightly ahead of the target, not at it.', 'Drop your shoulders and relax your forearm.'],
    steer: ['Slow into bends, smooth out of them.', 'Roll with the pads of your fingers for smoother motion than the tips.', 'Keep your wrist still.'],
    flick: ['Use one big roll to cross the screen and let momentum help, then finish with a micro-correction.', 'Aim for 85%+ accuracy before pushing speed.', 'With cursor capture on, tune sensitivity so a comfortable roll crosses the arena.']
  };
  MA.handling = (id) => HANDLING[id] || [];

  /** Returns [{area, text, why}] — most relevant first, max 4. Empty for the mouse. */
  MA.advice = function (id, m, device) {
    if (device !== 'trackball') return [];
    const out = [], add = (area, text, why) => out.push({ area, text, why });
    const f = (v, d) => Number(v).toFixed(d == null ? 1 : d);
    switch (id) {
      case 'target':
        if (m.over > 0.7 || (m.acc < 85 && m.mt < 900)) add('Pointer speed', LOWER, `${f(m.over, 2)} overshoots per target and ${Math.round(m.acc)}% accuracy suggest you are flying past targets.`);
        else if (m.mt > 1300 && m.acc >= 92 && m.over < 0.4) add('Pointer speed', RAISE, `You were accurate (${Math.round(m.acc)}%) but slow (${Math.round(m.mt)} ms per target) with few overshoots, so the pointer probably needs more reach per roll.`);
        if (m.drift > 3) add('Buttons', 'If your trackball lets you remap buttons, move primary click to the button your resting finger presses without moving the ball hand.', `The pointer moved ${f(m.drift)} px between press and release.`);
        if (m.over > 0.7 && m.acc < 92) add('Acceleration', ACCEL, 'Overshooting on long rolls is often an acceleration mismatch.');
        break;
      case 'links':
        if (m.clean < 80) add('Buttons', 'Remap primary click to a button that does not shift your ball hand. Also check you are not pressing with the same finger that rolls.', `Only ${Math.round(m.clean)}% of clicks were clean (pointer stayed put).`);
        if (m.over > 0.7) add('Pointer speed', LOWER, `${f(m.over, 2)} overshoots per target on small targets means speed is working against precision.`);
        else if (m.mt > 1500 && m.over < 0.4) add('Pointer speed', RAISE, `Settling took ${Math.round(m.mt)} ms with few overshoots, so you may be rolling a long way for small moves.`);
        break;
      case 'clicks':
        if (m.acc < 85) add('Buttons', 'Check which physical button maps to left, right and double-click, and remap so each has a dedicated, easy-to-reach finger.', `${Math.round(m.acc)}% accuracy: wrong-button and off-target presses are costing time.`);
        if (m.drift > 4) add('Buttons', 'Your pressing finger moves the ball. Rest the ball hand more lightly, or move the button you struggle with.', `Click drift was ${f(m.drift)} px.`);
        break;
      case 'drag':
        if (m.lost > 0) add('Buttons', 'Press and hold with a finger you can keep steady while rolling. On Windows, ClickLock (Mouse settings) lets you drag without holding the button; remap the drag button if your configuration app allows.', `You dropped files mid-air ${m.lost}×.`);
        if (m.wrong > 0) add('Pointer speed', LOWER, `${m.wrong} wrong-folder drop${m.wrong > 1 ? 's' : ''} suggests the pointer ran away from you while holding.`);
        else if (m.lost === 0 && m.time > 2500) add('Pointer speed', RAISE, `No errors but ${Math.round(m.time)} ms per file: you can afford more speed.`);
        break;
      case 'select':
        if (m.acc < 70 || m.err > 1.5) add('Pointer speed', LOWER, `Edges were ${f(m.err)} characters off on average with ${Math.round(m.acc)}% first-try success.`);
        else if (m.time > 3500 && m.acc > 85) add('Pointer speed', RAISE, `Accurate (${Math.round(m.acc)}%) but ${Math.round(m.time)} ms per selection.`);
        if (m.err > 1.5) add('Acceleration', ACCEL, 'Consistent small misses at the edges often come from acceleration changing speed mid-roll.');
        break;
      case 'scroll':
        if (m.revp > 1.5) add('Scroll speed', 'Lower the scroll step or speed: in Windows Mouse settings reduce "lines to scroll"; if your model has several scroll modes (ring, button + ball), try a gentler one.', `${f(m.revp)} direction reversals per message means you keep overshooting.`);
        else if (m.time > 5000 && m.revp < 0.5) add('Scroll speed', 'Raise the scroll step, or use a faster scroll method for long jumps and a gentle one for the last few rows.', `${Math.round(m.time)} ms per message with almost no overshoot: scrolling is too slow.`);
        if (m.wrong > 1) add('Technique', 'Read the row number once before clicking, and let the list stop first.', `${m.wrong} clicks landed on the wrong row.`);
        break;
      case 'track':
        if (m.on < 50) add('Acceleration', ACCEL + ' Predictable, linear response helps in tracking.', `Only ${Math.round(m.on)}% of the time on target.`);
        if (m.on < 50) add('Pointer speed', 'If you shoot past the window on turns, lower pointer speed; if you fall behind on straights, raise it. Change one step and re-run.', 'Tracking suffers whenever speed is mismatched to how fast you roll.');
        break;
      case 'steer':
        if (m.inside < 75) add('Pointer speed', LOWER, `Only ${Math.round(m.inside)}% of the time in the lane; a lower speed gives finer control on bends.`);
        else if (m.speed < 150 && m.inside > 92) add('Pointer speed', RAISE, `Very accurate but only ${Math.round(m.speed)} px/s: you have headroom.`);
        break;
      case 'flick':
        if (m.acc < 70) add('Pointer speed', LOWER, `${Math.round(m.acc)}% accuracy: shots are landing off-target at this speed.`);
        else if (m.mt > 1100 && m.acc >= 85) add('Pointer speed', RAISE, `${Math.round(m.mt)} ms between hits with ${Math.round(m.acc)}% accuracy: you can afford more reach per roll.`);
        break;
      default: break;
    }
    return out.slice(0, 4);
  };

  /** Safe URL (http/https only) or null. */
  MA.cleanUrl = function (s) {
    try { const x = new URL(String(s).trim()); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null; } catch (e) { return null; }
  };

  MA.tuneHTML = function (def, m, device, settings) {
    const E = u.esc;
    if (device !== 'trackball') {
      return `<details class="tune"><summary>Tune your trackball</summary><p class="muted">Switch the device toggle to Trackball to get settings suggestions based on your runs. Mouse runs are used as your baseline.</p></details>`;
    }
    const adv = MA.advice(def.id, m, device);
    const items = adv.length
      ? adv.map((a) => `<li><span class="tag">${E(a.area)}</span><div><p>${E(a.text)}</p><p class="muted small">Why: ${E(a.why)}</p></div></li>`).join('')
      : '<li><span class="tag ok">No change</span><div><p>Nothing here points to a settings problem. Keep practising; don\'t change settings that are working.</p></div></li>';
    const tips = MA.handling(def.id).map((t) => `<li>${E(t)}</li>`).join('');
    const sens = def.lockable ? `<label class="field">Aim-mode sensitivity <b>${settings.sens.toFixed(2)}×</b>
        <input type="range" min="0.2" max="3" step="0.05" value="${settings.sens}" data-set="sens"><small class="muted">Applies when "Capture cursor" is on. Takes effect on the next run.</small></label>` : '';
    return `<details class="tune" open><summary>Tune your trackball</summary>
      <ul class="advice">${items}</ul>
      <p class="muted small">Change one setting at a time, then re-run the same drill at the same level to see if it helped.</p>
      <h3>How to handle it</h3><ul class="how">${tips}</ul>
      ${sens}
      <div class="cfg"><a class="btn" href="${E(settings.configUrl)}" target="_blank" rel="noopener noreferrer">Open Keychron settings app ↗</a>
        <label class="field grow">Settings app link
          <input type="url" value="${E(settings.configUrl)}" data-set="configUrl" spellcheck="false">
          <small class="muted">Browser pages can't change your device directly. This link opens the vendor's configuration page. Not every trackball model may be supported there, so check yours and edit the link if needed.</small></label></div>
    </details>`;
  };
})();
