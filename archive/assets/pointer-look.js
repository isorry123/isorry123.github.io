/* Mouse-look for the 3D rooms (arcade and pub).
   On a computer with a mouse, the first click locks the pointer to the canvas:
   moving the mouse turns the camera and clicks act on whatever is under the
   crosshair. Esc frees the mouse (the browser does that itself) and the room
   shows a "click to resume" card. Touch screens don't use this at all.

   pointerLook({ el, signal, onLook(dx, dy), onClick(), onChange(locked) })
   returns { lock(), unlock(), get locked(), get supported(), justUnlocked() } */

export function pointerLook({ el, signal, onLook, onClick, onChange }) {
  const supported = 'requestPointerLock' in el && !matchMedia('(pointer: coarse)').matches;
  let locked = false, unlockedAt = 0;
  const on = (t, ev, fn, opt = {}) => t.addEventListener(ev, fn, { ...opt, signal });

  function lock() {
    if (!supported || locked) return;
    try {
      // unadjustedMovement skips OS mouse acceleration where it's offered.
      const p = el.requestPointerLock({ unadjustedMovement: true });
      if (p && p.catch) p.catch(() => { try { el.requestPointerLock(); } catch (e) { /* needs a click */ } });
    } catch (e) {
      try { el.requestPointerLock(); } catch (e2) { /* needs a click */ }
    }
  }
  function unlock() { if (document.pointerLockElement === el) document.exitPointerLock(); }

  if (supported) {
    on(document, 'pointerlockchange', () => {
      const now = document.pointerLockElement === el;
      if (now === locked) return;
      locked = now;
      if (!now) unlockedAt = performance.now();
      onChange?.(locked);
    });
    on(document, 'pointerlockerror', () => onChange?.(false));
    on(document, 'mousemove', e => {
      if (!locked) return;
      // Some browsers send one huge jump right after locking; drop it.
      if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;
      onLook(e.movementX, e.movementY);
    });
    on(el, 'mousedown', e => {
      if (e.button !== 0) return;
      if (locked) onClick?.(); else lock();
    });
  }

  return {
    lock, unlock,
    get locked() { return locked; },
    get supported() { return supported; },
    // Esc frees the mouse; some browsers also pass that Esc to the page.
    justUnlocked: () => performance.now() - unlockedAt < 400,
  };
}
