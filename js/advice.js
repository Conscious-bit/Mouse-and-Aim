/* Post-run tuning advice and handling tips, per device.
   Rules read the numbers from the run that just finished (accuracy, click drift, overshoot, timing). */
(function () {
  'use strict';
  const MA = window.MA, u = MA.u;
  MA.DEFAULT_CONFIG_URL = 'https://launcher.keychron.com/';

  const ACCEL = 'Try switching OS pointer acceleration on or off (Windows: "Enhance pointer precision") and keep whichever makes long moves land more predictably.';

  /* Device-specific wording for the settings that differ. */
  const W = {
    trackball: {
      lower: 'In your trackball\'s settings app (or your OS pointer-speed slider), lower pointer speed / DPI by one step.',
      raise: 'Raise pointer speed / DPI by one step, in your trackball\'s settings app or the OS pointer-speed slider.',
      click: 'If your trackball lets you remap buttons, move primary click to the button your resting finger presses without moving the ball hand.',
      clickLinks: 'Remap primary click to a button that does not shift your ball hand. Also check you are not pressing with the same finger that rolls.',
      types: 'Check which physical button maps to left, right and double-click, and remap so each has a dedicated, easy-to-reach finger.',
      drift: 'Your pressing finger moves the ball. Rest the ball hand more lightly, or move the button you struggle with.',
      drag: 'Press and hold with a finger you can keep steady while rolling. On Windows, ClickLock (Mouse settings) lets you drag without holding the button; remap the drag button if your configuration app allows.',
      scrollLower: 'Lower the scroll step or speed: in Windows Mouse settings reduce "lines to scroll"; if your model has several scroll modes (ring, button + ball), try a gentler one.',
      scrollRaise: 'Raise the scroll step, or use a faster scroll method for long jumps and a gentle one for the last few rows.'
    },
    trackpad: {
      lower: 'Lower the trackpad tracking speed one notch in your OS trackpad settings.',
      raise: 'Raise the trackpad tracking speed one notch in your OS trackpad settings, so you don\'t run out of pad on long moves.',
      click: 'Use the physical click instead of tap-to-click, or lower tap sensitivity. A tap shifts the pointer as your finger lifts.',
      clickLinks: 'Use the physical click for small targets, and stop the finger fully before pressing. Check palm rejection so a resting palm does not nudge the pointer.',
      types: 'Learn your OS gestures for right-click (two-finger click or tap) and double-click, and use exactly one gesture for each.',
      drift: 'The pointer moves as you press. Keep the pointing finger still and press with a second finger or the physical click.',
      drag: 'Enable three-finger drag or drag lock (macOS: Accessibility → Pointer Control; Windows: Touchpad settings) so a drag does not need one finger held down while another moves.',
      scrollLower: 'Lower the two-finger scroll speed in your OS trackpad settings, and keep your fingers on the pad until the list stops.',
      scrollRaise: 'Raise the two-finger scroll speed in your OS trackpad settings, and use Page Down / Space for long jumps.'
    },
    mouse: {
      lower: 'Lower mouse DPI by one step (button on the mouse or its software), or lower the OS pointer speed.',
      raise: 'Raise mouse DPI by one step (button on the mouse or its software), or raise the OS pointer speed.',
      click: 'Use a lighter grip when you click; squeezing the mouse as you press is a common cause of click drift.',
      clickLinks: 'Stop the mouse completely and press with a light grip. Use a lower DPI for precision work.',
      types: 'Check which physical button maps to left, right and double-click, and remap if one is awkward to reach.',
      drift: 'The pointer moves as you press. Loosen your grip and press with the finger only.',
      drag: 'Dropped drags usually come from the pressing finger lifting early. Hold with a relaxed but steady finger and move smoothly.',
      scrollLower: 'Lower the wheel scroll amount in your OS mouse settings (lines per notch), or scroll in shorter bursts.',
      scrollRaise: 'Raise the wheel scroll amount in your OS mouse settings (lines per notch), or use Page Down / Space for long jumps.'
    }
  };

  const HANDLING = {
    trackball: {
      target: ['Rest your palm and roll with fingertips (or thumb) only, not your wrist or arm.', 'Roll once to get near the target, then make tiny corrections. Avoid chasing with repeated flicks.', 'Press buttons with a different finger from the ones that roll the ball.'],
      links: ['Brake the ball with a fingertip pad, count "one", then click.', 'Release the button without squeezing with the ball hand.', 'For tiny links on real pages, keyboard Tab and Enter is a perfectly good fallback.'],
      clicks: ['Give each button one finger and learn them with your eyes on the screen, not the device.', 'On a double-click the second press is where the ball drifts: keep the ball hand still.', 'If a button is awkward to reach, remap it instead of contorting your hand.'],
      drag: ['Hold with the button finger and roll with the others. Don\'t press harder as you roll.', 'Get a firm grab first, move second, release only after the ball has stopped.', 'On Windows, ClickLock (Mouse settings) lets you drag without holding a button.'],
      select: ['Park on the first letter, then press. Don\'t press while the ball is still moving.', 'Shift + arrow keys nudge a selection edge when you miss by a character.', 'Double-click selects a word and triple-click a paragraph, which saves a lot of rolling.'],
      scroll: ['Scroll in short bursts and let it settle before correcting.', 'Try each scroll method your model offers (ring, button + ball, or wheel) and stick with one for a week.', 'Page Up / Page Down and Space are great for long documents.'],
      track: ['Keep rolling continuously in small corrections instead of stop-and-go.', 'Look slightly ahead of the target, not at it.', 'Drop your shoulders and relax your forearm.'],
      steer: ['Slow into bends, smooth out of them.', 'Roll with the pads of your fingers for smoother motion than the tips.', 'Keep your wrist still.'],
      flick: ['Use one big roll to cross the screen and let momentum help, then finish with a micro-correction.', 'Aim for 85%+ accuracy before pushing speed.', 'With cursor capture on, tune sensitivity so a comfortable roll crosses the arena.']
    },
    trackpad: {
      target: ['Move with one finger and keep your palm off the pad so it doesn\'t drift.', 'Lift and reposition for long moves instead of dragging at the pad edge.'],
      links: ['Stop the finger completely before you click; lifting for a tap shifts the pointer.', 'Use a physical click for small targets.'],
      clicks: ['Pick one gesture for right-click (two-finger click or tap) and use it every time.', 'Keep the pointing finger still on the second click of a double-click.'],
      drag: ['Use three-finger drag or drag lock if your OS offers it.', 'Keep the dragging finger in contact with the pad; lifting drops the file.'],
      select: ['Press and slide with one finger; a second finger resting on the pad can jump the selection.', 'Shift + arrow keys nudge a selection edge when you miss by a character.'],
      scroll: ['Use two fingers and short strokes, lifting between them.', 'Page Up / Page Down and Space are great for long jumps.'],
      track: ['Keep the finger moving smoothly with a light touch.', 'Look slightly ahead of the target, not at it.'],
      steer: ['Move slowly through bends with a light touch.', 'Keep your wrist still and move only the finger.'],
      flick: ['Use a quick, light swipe for big jumps and small touches to finish.', 'Aim for 85%+ accuracy before pushing speed.']
    },
    mouse: {
      target: ['Use your wrist and fingers for small targets and your forearm for big jumps.', 'Lift and reposition if you run out of mouse pad.'],
      links: ['Stop the mouse before you click and keep a light grip.', 'A lower DPI helps with precision work.'],
      clicks: ['Keep the mouse still on the second click of a double-click.', 'Give each button one finger.'],
      drag: ['Hold the button steadily and move smoothly.', 'Don\'t release the button until the file is over the folder.'],
      select: ['Park on the first letter, press, then move smoothly along the text.', 'Shift + arrow keys nudge a selection edge when you miss by a character.'],
      scroll: ['Scroll in short bursts of wheel notches and let the list settle.', 'Page Up / Page Down and Space are great for long documents.'],
      track: ['Make small, constant corrections instead of stop-and-go.', 'Look slightly ahead of the target, not at it.'],
      steer: ['Slow into bends, smooth out of them.', 'Keep your wrist steady.'],
      flick: ['Use big arm moves for distance and the wrist to finish.', 'Aim for 85%+ accuracy before pushing speed.']
    }
  };
  MA.handling = (id, device) => ((HANDLING[device] || HANDLING.trackball)[id]) || [];

  /** Returns [{area, text, why}] — most relevant first, max 4. */
  MA.advice = function (id, m, device) {
    const w = W[device] || W.trackball;
    const out = [], add = (area, text, why) => out.push({ area, text, why });
    const f = (v, d) => Number(v).toFixed(d == null ? 1 : d);
    switch (id) {
      case 'target':
        if (m.over > 0.7 || (m.acc < 85 && m.mt < 900)) add('Pointer speed', w.lower, `${f(m.over, 2)} overshoots per target and ${Math.round(m.acc)}% accuracy suggest you are flying past targets.`);
        else if (m.mt > 1300 && m.acc >= 92 && m.over < 0.4) add('Pointer speed', w.raise, `You were accurate (${Math.round(m.acc)}%) but slow (${Math.round(m.mt)} ms per target) with few overshoots, so the pointer probably needs more reach per move.`);
        if (m.drift > 3) add('Buttons', w.click, `The pointer moved ${f(m.drift)} px between press and release.`);
        if (m.over > 0.7 && m.acc < 92) add('Acceleration', ACCEL, 'Overshooting on long moves is often an acceleration mismatch.');
        break;
      case 'links':
        if (m.clean < 80) add('Buttons', w.clickLinks, `Only ${Math.round(m.clean)}% of clicks were clean (pointer stayed put).`);
        if (m.over > 0.7) add('Pointer speed', w.lower, `${f(m.over, 2)} overshoots per target on small targets means speed is working against precision.`);
        else if (m.mt > 1500 && m.over < 0.4) add('Pointer speed', w.raise, `Settling took ${Math.round(m.mt)} ms with few overshoots, so you may be moving a long way for small adjustments.`);
        break;
      case 'clicks':
        if (m.acc < 85) add('Buttons', w.types, `${Math.round(m.acc)}% accuracy: wrong-button and off-target presses are costing time.`);
        if (m.drift > 4) add('Buttons', w.drift, `Click drift was ${f(m.drift)} px.`);
        break;
      case 'drag':
        if (m.lost > 0) add('Buttons', w.drag, `You dropped files mid-air ${m.lost}×.`);
        if (m.wrong > 0) add('Pointer speed', w.lower, `${m.wrong} wrong-folder drop${m.wrong > 1 ? 's' : ''} suggests the pointer ran away from you while holding.`);
        else if (m.lost === 0 && m.time > 2500) add('Pointer speed', w.raise, `No errors but ${Math.round(m.time)} ms per file: you can afford more speed.`);
        break;
      case 'select':
        if (m.acc < 70 || m.err > 1.5) add('Pointer speed', w.lower, `Edges were ${f(m.err)} characters off on average with ${Math.round(m.acc)}% first-try success.`);
        else if (m.time > 3500 && m.acc > 85) add('Pointer speed', w.raise, `Accurate (${Math.round(m.acc)}%) but ${Math.round(m.time)} ms per selection.`);
        if (m.err > 1.5) add('Acceleration', ACCEL, 'Consistent small misses at the edges often come from acceleration changing speed mid-move.');
        break;
      case 'scroll':
        if (m.revp > 1.5) add('Scroll speed', w.scrollLower, `${f(m.revp)} direction reversals per message means you keep overshooting.`);
        else if (m.time > 5000 && m.revp < 0.5) add('Scroll speed', w.scrollRaise, `${Math.round(m.time)} ms per message with almost no overshoot: scrolling is too slow.`);
        if (m.wrong > 1) add('Technique', 'Read the row number once before clicking, and let the list stop first.', `${m.wrong} clicks landed on the wrong row.`);
        break;
      case 'track':
        if (m.on < 50) {
          add('Acceleration', ACCEL + ' Predictable, linear response helps in tracking.', `Only ${Math.round(m.on)}% of the time on target.`);
          add('Pointer speed', 'If you shoot past the window on turns, lower pointer speed; if you fall behind on straights, raise it. Change one step and re-run.', 'Tracking suffers whenever speed is mismatched to how fast you move.');
        }
        break;
      case 'steer':
        if (m.inside < 75) add('Pointer speed', w.lower, `Only ${Math.round(m.inside)}% of the time in the lane; a lower speed gives finer control on bends.`);
        else if (m.speed < 150 && m.inside > 92) add('Pointer speed', w.raise, `Very accurate but only ${Math.round(m.speed)} px/s: you have headroom.`);
        break;
      case 'flick':
        if (m.acc < 70) add('Pointer speed', w.lower, `${Math.round(m.acc)}% accuracy: shots are landing off-target at this speed.`);
        else if (m.mt > 1100 && m.acc >= 85) add('Pointer speed', w.raise, `${Math.round(m.mt)} ms between hits with ${Math.round(m.acc)}% accuracy: you can afford more reach per move.`);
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
    const E = u.esc, name = MA.deviceName(device);
    const adv = MA.advice(def.id, m, device);
    const items = adv.length
      ? adv.map((a) => `<li><span class="tag">${E(a.area)}</span><div><p>${E(a.text)}</p><p class="muted small">Why: ${E(a.why)}</p></div></li>`).join('')
      : '<li><span class="tag ok">No change</span><div><p>Nothing here points to a settings problem. Keep practising; don\'t change settings that are working.</p></div></li>';
    const tips = MA.handling(def.id, device).map((t) => `<li>${E(t)}</li>`).join('');
    const sens = def.lockable ? `<label class="field">Aim-mode sensitivity <b>${settings.sens.toFixed(2)}×</b>
        <input type="range" min="0.2" max="3" step="0.05" value="${settings.sens}" data-set="sens"><small class="muted">Applies when "Capture cursor" is on. Takes effect on the next run.</small></label>` : '';
    let cfg;
    if (device === 'trackball') {
      cfg = `<div class="cfg"><a class="btn" href="${E(settings.configUrl)}" target="_blank" rel="noopener noreferrer">Open Keychron settings app ↗</a>
        <label class="field grow">Settings app link
          <input type="url" value="${E(settings.configUrl)}" data-set="configUrl" spellcheck="false">
          <small class="muted">Browser pages can't change your device directly. This link opens the vendor's configuration page. Not every trackball model may be supported there, so check yours and edit the link if needed.</small></label></div>`;
    } else {
      const where = device === 'trackpad' ? 'trackpad' : 'mouse';
      cfg = `<p class="muted small">Browser pages can't change device settings. Adjust these in your operating system's ${where} settings (Windows: Settings → Bluetooth &amp; devices; macOS: System Settings).</p>`;
    }
    return `<details class="tune" open><summary>Tune your ${E(name.toLowerCase())}</summary>
      <ul class="advice">${items}</ul>
      <p class="muted small">Change one setting at a time, then re-run the same drill at the same level to see if it helped.</p>
      <h3>How to handle it</h3><ul class="how">${tips}</ul>
      ${sens}
      ${cfg}
    </details>`;
  };
})();
