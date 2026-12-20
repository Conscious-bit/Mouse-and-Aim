/* 10-day plan and learn-page content. */
(function () {
  'use strict';
  const MA = window.MA;
  const all = (level) => MA.drills.map((d) => ({ id: d.id, level }));
  const q = (...p) => p.map(([id, level]) => ({ id, level }));

  MA.plan = [
    { title: 'Baseline', device: 'base', focus: 'Measure your starting point',
      tip: 'Use your baseline device (Settings, default mouse) and relax. This is the benchmark every other device is compared against, so give it honest effort.', get drills() { return all(2); } },
    { title: 'Meet the new device', device: 'target', focus: 'Getting a feel for the device',
      tip: 'Rest your hand and move with light, relaxed fingers: fingertips or thumb on a trackball, one fingertip with your palm clear on a trackpad. Keep your arm still. Expect to feel clumsy; that is the point of day 2.', drills: q(['target', 2], ['track', 2], ['steer', 2]) },
    { title: 'Stop & click', device: 'target', focus: 'Click stability',
      tip: 'Stop the pointer, wait a beat, then press. Watch the "click drift" number — aim to drive it under 2 px.', drills: q(['links', 2], ['clicks', 2], ['target', 2]) },
    { title: 'Hold & move', device: 'target', focus: 'Dragging and selecting',
      tip: 'Dragging means holding a button with one finger while another finger or the ball moves. Keep the pressing finger relaxed but firm.', drills: q(['drag', 2], ['select', 2], ['links', 2]) },
    { title: 'Scroll & control', device: 'target', focus: 'Scrolling and steering',
      tip: 'Find the scroll method that feels natural (trackball ring, button + ball, wheel, or two-finger scroll). Short bursts beat long spins.', drills: q(['scroll', 2], ['steer', 3], ['drag', 3]) },
    { title: 'Big moves', device: 'target', focus: 'Flicks and long travel',
      tip: 'Use one confident move to cross the screen, then finish with micro-corrections.', drills: q(['flick', 2], ['target', 3], ['clicks', 3]) },
    { title: 'Checkpoint 1', device: 'target', focus: 'Compare against your baseline',
      tip: 'Same levels as day 1. Open Progress afterwards to see how your new device compares with your baseline, drill by drill.', get drills() { return all(2); } },
    { title: 'Office speed-run', device: 'target', focus: 'Realistic work tasks, a notch harder',
      tip: 'Mix of selecting, dragging, scrolling and different click types at level 3.', drills: q(['select', 3], ['drag', 3], ['scroll', 3], ['clicks', 3]) },
    { title: 'Fine control', device: 'target', focus: 'Precision and smoothness',
      tip: 'Smaller targets and tighter lanes. If your hand tires, stop — short, sharp sessions beat long ones.', drills: q(['links', 3], ['steer', 4], ['track', 3], ['select', 3]) },
    { title: 'Final checkpoint', device: 'target', focus: 'Measure your transition',
      tip: 'Same levels as days 1 and 7. Check Progress for your transition score and pick out any weak drills.', get drills() { return all(2); } }
  ];

  /** The device a plan day should be played on: the baseline, or the device being learned. */
  MA.planDevice = (d) => (d.device === 'base' ? MA.Store.state.settings.base : MA.Store.state.settings.target);

  const breakItem = (id) => [id, 'Take a 1-minute break every 20 minutes of practice. Stop if you feel pain or numbness.'];

  MA.learn = {
    devices: {
      trackball: {
        heading: 'Know your grip',
        grips: [
          { name: 'Thumb-operated ball', body: 'The ball sits where your thumb falls; fingers rest on the buttons. Precise for small moves and easy to learn, but heavy dragging fatigues the thumb if your grip is tense.' },
          { name: 'Finger-operated ball', body: 'The ball sits in the centre and you roll it with fingers or palm; thumb and other fingers press buttons. Great for big sweeping moves; button reach and click stability take practice.' }
        ],
        note: 'Not sure which yours is? Check your Keychron trackball\'s manual; the drills work the same either way.',
        habits: [
          ['Arm swings', 'A mouse moves with your arm; a trackball moves with your fingertips. Keep your arm still.'],
          ['Clicking while moving', 'On a trackball the ball can shift as you press. Stop the ball first, then click.'],
          ['Gripping the ball', 'It does not need pressure. Light contact gives better control and less fatigue.'],
          ['Long scrubs across the screen', 'Use one decisive roll to cover distance; momentum is a feature, not a bug.']
        ],
        checklist: [
          ['hand', 'Rest your hand fully on the body; the ball hand should be loose, not hovering.'],
          ['dpi', 'Set pointer speed so a comfortable roll crosses your screen. Use your Keychron trackball\'s own settings or software (options vary by model) and change one thing at a time.'],
          ['accel', 'Try OS pointer acceleration both on and off for a few days each; keep what feels predictable.'],
          ['buttons', 'Check which physical buttons map to left, right and middle click on your model, and what scroll mode it supports. Re-map if your pressing finger needs a better spot.'],
          ['clean', 'Keep the ball and bearings clean so it rolls smoothly. A gritty roll feels like a precision problem.'],
          ['desk', 'Place it where your forearm stays neutral. Don\'t angle your wrist to reach it.'],
          breakItem('break')
        ]
      },
      trackpad: {
        heading: 'Laptop trackpad technique',
        grips: [
          { name: 'Pointing', body: 'Use one fingertip, lightly, and keep your palm off the pad. For long moves, lift and reposition instead of dragging all the way to the edge.' },
          { name: 'Clicking', body: 'The physical click is the most stable for small targets. Tap-to-click is faster, but a tap can shift the pointer as your finger lifts. Pick one and stick with it.' },
          { name: 'Dragging and scrolling', body: 'Three-finger drag or drag lock lets you drag without holding a click while another finger moves. Two-finger scroll in short strokes beats long swipes.' }
        ],
        note: 'Settings live in your operating system (Windows: Settings → Bluetooth & devices → Touchpad; macOS: System Settings → Trackpad).',
        habits: [
          ['Tapping while moving', 'Stop the finger first, then click. Tapping on the move shifts the pointer.'],
          ['Palm resting on the pad', 'Check palm rejection in your OS settings; a resting palm nudges the pointer.'],
          ['Fast, jerky swipes', 'Use a light, continuous glide. Change tracking speed to change reach rather than swiping harder.'],
          ['Holding a click with one finger while sliding another', 'Turn on three-finger drag or drag lock if you drag a lot.']
        ],
        checklist: [
          ['pad-speed', 'Set tracking speed so one comfortable swipe crosses a good part of the screen.'],
          ['pad-click', 'Choose between the physical click and tap-to-click, and turn off the one you don\'t use.'],
          ['pad-drag', 'Turn on three-finger drag or drag lock if you drag files and select text a lot.'],
          ['pad-scroll', 'Check two-finger scroll direction and speed (natural scrolling on or off).'],
          ['pad-clean', 'Wipe the pad. Dirt and moisture make tracking jumpy.'],
          breakItem('pad-break')
        ]
      },
      mouse: {
        heading: 'Mouse grip and technique',
        grips: [
          { name: 'Palm grip', body: 'Your whole hand rests on the mouse and moves come from the forearm. Stable and comfortable for big moves, less nimble for fine ones.' },
          { name: 'Claw or fingertip grip', body: 'Fingers are arched and the palm is lifted. Gives more finger and wrist control for precision work, at the cost of some stability.' }
        ],
        note: 'Your mouse is a good baseline: run the Day 1 drills on it, then compare other devices against it.',
        habits: [
          ['Over-gripping', 'Squeezing the mouse adds tension and moves it as you click. Keep a light, relaxed grip.'],
          ['Using only the arm', 'Use the wrist and fingers for small targets and the forearm for big jumps.'],
          ['Running out of mouse pad', 'Lift and reposition instead of stretching; a lower DPI also reduces this for fine work.']
        ],
        checklist: [
          ['mouse-dpi', 'Set DPI and OS pointer speed so a comfortable move crosses your screen, and change one thing at a time.'],
          ['mouse-accel', 'Decide on pointer acceleration (Windows: "Enhance pointer precision") and keep it consistent.'],
          ['mouse-surface', 'Use a clean, consistent surface so tracking feels the same every day.'],
          ['mouse-buttons', 'Check which buttons map to left, right and middle click, and remap if one is awkward to reach.'],
          breakItem('mouse-break')
        ]
      }
    },
    map: [
      ['Web Buttons, Tiny Links', 'Everyday clicking: buttons, checkboxes, close icons and small links.'],
      ['Click Types', 'Left, double and right click without looking at the buttons.'],
      ['File Drag, Text Select', 'Hold a click while moving the pointer: moving files, selecting text.'],
      ['Inbox Scroll', 'Scrolling long lists with your scroll method, stopping on a row.'],
      ['Window Chase, Menu Steer', 'Smooth continuous movement: sliders, menus, video scrubbing.'],
      ['Aim Flick', 'Fast jumps across the screen or between monitors; useful for games too.']
    ]
  };
})();
