/* Holo foil for garden cards.
   Adds a foil layer to every .note-card (including cards added later, like
   on /games/). Hovering moves the light; pressing and holding a card (mouse
   or finger) tilts it toward the light and makes the glitter sparkle.
   Each growth stage gets its own foil tier (data-status on the card):
   seedling = plain sheen, budding = rainbow + glitter, evergreen = cosmos.
   Styles live in style.css under "HOLO FOIL". */
(() => {
  const CARD = 'article.note-card';
  const HOLD_MS = { mouse: 90, pen: 150, touch: 180 };
  const MOVE_CANCEL_PX = 10; // a finger that moves this far before the hold is a scroll
  const MAX_TILT = 14;       // degrees
  const SWALLOW_AFTER_MS = 400; // held longer than this = admiring, not clicking

  /* ---- Glitter textures: random speckle + a few four-point stars ---- */
  function glitterTexture(size, dots, stars, seed) {
    let s = seed;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const colors = ['#ffffff', '#ffffff', '#3df2ff', '#ff3ec8', '#e8ff3a'];
    for (let i = 0; i < dots; i++) {
      g.fillStyle = colors[Math.floor(rand() * colors.length)];
      g.globalAlpha = 0.35 + rand() * 0.65;
      const r = rand() < 0.85 ? 1 : 1.6;
      g.fillRect(rand() * size, rand() * size, r, r);
    }
    for (let i = 0; i < stars; i++) {
      const x = rand() * size, y = rand() * size, len = 3.5 + rand() * 5;
      g.globalAlpha = 0.9;
      g.fillStyle = colors[Math.floor(rand() * colors.length)];
      g.beginPath();
      g.moveTo(x, y - len); g.lineTo(x + 0.8, y - 0.8); g.lineTo(x + len, y);
      g.lineTo(x + 0.8, y + 0.8); g.lineTo(x, y + len); g.lineTo(x - 0.8, y + 0.8);
      g.lineTo(x - len, y); g.lineTo(x - 0.8, y - 0.8); g.closePath();
      g.fill();
    }
    return `url(${c.toDataURL()})`;
  }

  try {
    const root = document.documentElement.style;
    root.setProperty('--glitter-a', glitterTexture(180, 220, 12, 1337));
    root.setProperty('--glitter-b', glitterTexture(140, 150, 9, 4242));
  } catch (e) { /* no canvas: foil still works without glitter */ }

  /* ---- Add the foil layer to cards ---- */
  function attach(card) {
    if (card.querySelector(':scope > .foil')) return;
    const foil = document.createElement('span');
    foil.className = 'foil';
    foil.setAttribute('aria-hidden', 'true');
    foil.innerHTML = '<i class="foil-holo"></i><i class="foil-cosmos"></i><i class="foil-glitter"></i><i class="foil-glare"></i>';
    card.appendChild(foil);
  }

  function scan(node) {
    if (node.nodeType !== 1) return;
    if (node.matches(CARD)) attach(node);
    node.querySelectorAll(CARD).forEach(attach);
  }

  function start() {
    scan(document.body);
    new MutationObserver(muts => muts.forEach(m => m.addedNodes.forEach(scan)))
      .observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  /* ---- Light position + tilt ---- */
  let frame = 0, pending = null;
  function light(card, x, y, tilt) {
    pending = { card, x, y, tilt };
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const { card, x, y, tilt } = pending;
      const r = card.getBoundingClientRect();
      const px = Math.min(1, Math.max(0, (x - r.left) / r.width));
      const py = Math.min(1, Math.max(0, (y - r.top) / r.height));
      card.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
      card.style.setProperty('--my', (py * 100).toFixed(1) + '%');
      card.style.setProperty('--ry', tilt ? ((px - 0.5) * 2 * MAX_TILT).toFixed(2) + 'deg' : '0deg');
      card.style.setProperty('--rx', tilt ? ((0.5 - py) * 2 * MAX_TILT).toFixed(2) + 'deg' : '0deg');
    });
  }

  function rest(card) {
    card.style.setProperty('--rx', '0deg');
    card.style.setProperty('--ry', '0deg');
  }

  /* ---- Press and hold ---- */
  let press = null; // { card, id, type, x0, y0, timer, holding }
  let swallowClick = null;

  function endPress() {
    if (!press) return;
    clearTimeout(press.timer);
    if (press.holding) {
      press.card.classList.remove('is-holding');
      rest(press.card);
      // Releasing a real hold shouldn't open the note; a quick click still does
      if (performance.now() - press.t0 > SWALLOW_AFTER_MS) {
        swallowClick = press.card;
        setTimeout(() => { swallowClick = null; }, 400);
      }
    }
    press = null;
  }

  document.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const card = e.target.closest(CARD);
    if (!card) return;
    endPress();
    press = {
      card, id: e.pointerId, type: e.pointerType, t0: performance.now(),
      x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, holding: false
    };
    press.timer = setTimeout(() => {
      if (!press || press.card !== card) return;
      press.holding = true;
      card.classList.add('is-holding');
      const sel = window.getSelection && window.getSelection();
      if (sel && !sel.isCollapsed && card.contains(sel.anchorNode)) sel.removeAllRanges();
      light(card, press.x, press.y, true);
    }, HOLD_MS[e.pointerType] ?? 150);
  });

  document.addEventListener('pointermove', e => {
    if (press && e.pointerId === press.id) {
      press.x = e.clientX; press.y = e.clientY;
      if (press.holding) {
        light(press.card, e.clientX, e.clientY, true);
      } else if (Math.hypot(e.clientX - press.x0, e.clientY - press.y0) > MOVE_CANCEL_PX && press.type !== 'mouse') {
        endPress(); // they're scrolling, not holding
      }
      return;
    }
    if (e.pointerType === 'mouse') {
      const card = e.target.closest && e.target.closest(CARD);
      if (card) light(card, e.clientX, e.clientY, false);
    }
  });

  document.addEventListener('pointerup', e => { if (press && e.pointerId === press.id) endPress(); });
  document.addEventListener('pointercancel', e => { if (press && e.pointerId === press.id) endPress(); });
  window.addEventListener('blur', endPress);

  // While a finger is holding a card, keep the page from scrolling under it
  document.addEventListener('touchmove', e => {
    if (press && press.holding && e.cancelable) e.preventDefault();
  }, { passive: false });

  // No long-press menu on cards
  document.addEventListener('contextmenu', e => {
    if (press && e.target.closest(CARD) === press.card) e.preventDefault();
  });

  document.addEventListener('click', e => {
    if (swallowClick && e.target.closest(CARD) === swallowClick) {
      e.preventDefault();
      e.stopPropagation();
      swallowClick = null;
    }
  }, true);

  // Dragging across a card moves the light; it shouldn't highlight the text
  document.addEventListener('selectstart', e => {
    const t = e.target.nodeType === 1 ? e.target : e.target.parentElement;
    if (press && t && t.closest(CARD) === press.card) e.preventDefault();
  });

  document.addEventListener('dragstart', e => {
    if (press && e.target.closest && e.target.closest(CARD) === press.card) e.preventDefault();
  });
})();
