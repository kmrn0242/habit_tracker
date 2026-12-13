// A bottom sheet that can be dragged, flicked away and grabbed again mid-motion.

import { animateSpring, project, rubberband, prefersReducedMotion } from './motion.js';

export function createSheet({ layer, sheet, scrim, handle, appRoot, onClosed }) {
  let y = 0;
  let height = 0;
  let ctl = null;
  let isOpen = false;
  let opener = null;
  let drag = null;

  const set = (value) => {
    y = value;
    sheet.style.transform = `translate3d(0, ${value}px, 0)`;
    const open = height ? Math.min(Math.max(1 - value / height, 0), 1) : 0;
    scrim.style.opacity = String(open);
  };

  const stop = () => {
    if (ctl) { y = ctl.value; ctl.stop(); ctl = null; }
  };

  function run(to, velocity, dampingRatio, response) {
    stop();
    ctl = animateSpring({
      from: y, to, velocity, dampingRatio, response, precision: 0.5,
      onUpdate: set,
      onDone: () => { ctl = null; if (to === height && !isOpen) finishClose(); },
    });
  }

  function open({ from = null, focusSelector = null } = {}) {
    opener = from;
    isOpen = true;
    layer.hidden = false;
    appRoot.inert = true;
    height = sheet.offsetHeight;
    syncKeyboard();
    if (prefersReducedMotion()) {
      set(0);
      scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
      sheet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
    } else {
      set(height);
      run(0, 0, 1, 0.4);
    }
    const target = focusSelector ? sheet.querySelector(focusSelector) : sheet;
    target?.focus({ preventScroll: true });
  }

  function close(velocity = 0) {
    isOpen = false;
    if (prefersReducedMotion()) {
      const fade = sheet.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120 });
      scrim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120 });
      fade.onfinish = () => finishClose();
      return;
    }
    run(height, velocity, 1, 0.35);
  }

  function finishClose() {
    if (isOpen) return;
    layer.hidden = true;
    appRoot.inert = false;
    opener?.focus?.({ preventScroll: true });
    onClosed?.();
  }

  handle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    stop();
    height = sheet.offsetHeight;
    drag = { startPointer: e.clientY, startY: y, samples: [{ t: e.timeStamp, y: e.clientY }] };
    handle.setPointerCapture(e.pointerId);
  });

  handle.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const raw = drag.startY + (e.clientY - drag.startPointer);
    set(raw < 0 ? -rubberband(-raw, height) : raw);
    drag.samples.push({ t: e.timeStamp, y: e.clientY });
    while (drag.samples.length > 2 && e.timeStamp - drag.samples[0].t > 100) drag.samples.shift();
  });

  function release(cancelled) {
    if (!drag) return;
    const s = drag.samples;
    const dt = (s[s.length - 1].t - s[0].t) / 1000;
    const velocity = !cancelled && dt > 0 ? (s[s.length - 1].y - s[0].y) / dt : 0;
    drag = null;
    const projected = y + project(velocity);
    if (projected > height * 0.5) {
      close(velocity);
    } else {
      isOpen = true;
      run(0, velocity, Math.abs(velocity) > 300 ? 0.8 : 1, 0.35);
    }
  }
  handle.addEventListener('pointerup', () => release(false));
  handle.addEventListener('pointercancel', () => release(true));

  scrim.addEventListener('click', () => close());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen) close();
  });

  function syncKeyboard() {
    const vv = window.visualViewport;
    if (!vv) return;
    const keyboard = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    layer.style.setProperty('--kb', `${keyboard}px`);
  }
  window.visualViewport?.addEventListener('resize', syncKeyboard);
  window.visualViewport?.addEventListener('scroll', syncKeyboard);

  return { open, close, get isOpen() { return isOpen; } };
}
