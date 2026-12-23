/* Topside: the /now page as a little desert island.
   You climb out of the submarine's deck hatch onto the USS Junpei, moored
   at the end of a wooden dock. Walk down the gangplank and along the dock to
   the beach: a striped umbrella, a beach chair, a thatched hut, palm trees,
   and a side table with a book on it. Open the book to read what's going on
   /now (the words come from garden.json, the same place the sub's chart
   reads them). The deck hatch takes you back down into the sub.

   Built in three.js like the arcade and the pub: pointer-lock WASD on a
   computer, thumbs on a phone, sound off until you turn it on.

   The sky keeps the visitor's own clock: midday sun, a low gold sun around
   dawn and dusk, or moonlight and stars with the campfire lit and a lamp on
   the book table. ?time=day|golden|night tries one out.

   Usage: startIsland({ root, now, onExit }) -> returns a stop() function.
   now: { updated: 'YYYY-MM-DD', text, letter: ['paragraph', ...], items: [{ label, text }] }
   The letter is what the book says, split across the two pages; without one
   the book shows text. items, if any, are listed after it. */

import * as THREE from 'three';
import { pointerLook } from '/archive/assets/pointer-look.js';

const EYE = 1.6;
const SOUND_KEY = 'island-sound';
const SERIF = 'Georgia, "Times New Roman", serif';
const MONO = '"Share Tech Mono", ui-monospace, monospace';

/* Layout, metres. North (-z) is the island, south (+z) the sea and the sub. */
const ISLAND = { cx: 0, cz: -8, r: 18, peak: 1.5, squash: 1.15 };
const DOCK = { minX: -1.1, maxX: 1.1, minZ: 1.5, maxZ: 13, y: 0.9 };
const SUB = { z: 17, y: -0.45, r: 1.8, len: 14, deckY: 1.38, deckMinZ: 16.4, deckMaxZ: 17.6, minX: -7, maxX: 6 };
const SAIL = { minX: -4.1, maxX: -0.9 };
const PLANK = { minX: -0.55, maxX: 0.55, minZ: DOCK.maxZ, maxZ: SUB.deckMinZ };
const HATCH = { x: 2.2, z: 17 };
const CHAIR = { x: 2.4, z: -2.2 };
const UMBRELLA = { x: 3.5, z: -2.7 };
const TABLE = { x: 1.25, z: -2.0 };
const HUT = { x: -5.5, z: -9.5, w: 3.4, d: 3 };
const PALMS = [[-2.8, -4.2, 0.5], [6.2, -6.8, -0.7], [-8.6, -4.5, 0.9], [4.2, -12.5, 2.4], [-1.2, -14.2, 3.4], [8.8, -10.5, -1.6]];

const smooth = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/* The sand: a low dome that slopes down under the water to the sea floor. */
function sandY(x, z) {
  const k = Math.hypot(x - ISLAND.cx, (z - ISLAND.cz) * ISLAND.squash) / ISLAND.r;
  const wobble = Math.sin(x * 0.7) * 0.05 + Math.cos(z * 0.9 + x * 0.3) * 0.05;
  return Math.max(-2.6, ISLAND.peak - (ISLAND.peak + 2) * smooth(0.3, 1.25, k) + wobble * (1 - smooth(0.6, 0.9, k)));
}

/* -------------------------------------------------------------------------
   Canvas textures
   ------------------------------------------------------------------------- */
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texture(c, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (rx !== 1 || ry !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
  return t;
}
const rnd = (a, b) => a + Math.random() * (b - a);

function grain(g, x, y, w, h, base, lines = 18) {
  g.fillStyle = base; g.fillRect(x, y, w, h);
  for (let i = 0; i < lines; i++) {
    g.strokeStyle = `rgba(0,0,0,${rnd(0.05, 0.18)})`;
    g.lineWidth = rnd(0.6, 2);
    g.beginPath();
    const yy = y + rnd(0, h);
    g.moveTo(x, yy);
    for (let xx = x; xx <= x + w; xx += 16) g.lineTo(xx, yy + Math.sin(xx * 0.03 + i) * rnd(0.5, 2.5));
    g.stroke();
  }
}

function sandTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = Math.floor(rnd(200, 255));
    g.fillStyle = `rgba(${v},${v - 8},${v - 30},${rnd(0.2, 0.6)})`;
    g.fillRect(rnd(0, 256), rnd(0, 256), rnd(1, 2.5), rnd(1, 2.5));
  }
  // Wind ripples.
  for (let y = 0; y < 256; y += 9) {
    g.strokeStyle = 'rgba(150,120,80,0.10)'; g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x <= 256; x += 8) g.lineTo(x, y + Math.sin(x * 0.05 + y) * 3);
    g.stroke();
  }
  return texture(c, 24, 24);
}

function plankTexture() {
  const c = canvas(256, 512), g = c.getContext('2d');
  // Planks run across the dock (along x), so they stack down the texture.
  const n = 12, ph = 512 / n;
  for (let i = 0; i < n; i++) {
    const tone = Math.floor(rnd(118, 150));
    grain(g, 0, i * ph, 256, ph, `rgb(${tone + 10},${tone - 18},${tone - 52})`, 5);
    g.fillStyle = 'rgba(40,25,10,0.65)'; g.fillRect(0, i * ph, 256, 3);
    g.fillStyle = 'rgba(30,30,30,0.7)';
    for (const x of [18, 238]) { g.beginPath(); g.arc(x, i * ph + ph / 2, 2.5, 0, Math.PI * 2); g.fill(); }
  }
  return texture(c);
}

function woodTexture(base = '#8a6238') {
  const c = canvas(128, 128), g = c.getContext('2d');
  grain(g, 0, 0, 128, 128, base, 14);
  return texture(c);
}

function thatchTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#9c7a3c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const x = rnd(0, 256), y = rnd(0, 256), l = rnd(20, 60);
    const v = Math.floor(rnd(120, 210));
    g.strokeStyle = `rgba(${v},${v - 30},${v - 90},${rnd(0.4, 0.9)})`;
    g.lineWidth = rnd(1, 2.4);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd(-4, 4), y + l); g.stroke();
  }
  // Rows of bundles.
  for (let y = 0; y < 256; y += 42) { g.fillStyle = 'rgba(60,40,15,0.35)'; g.fillRect(0, y, 256, 4); }
  return texture(c, 3, 2);
}

function bambooTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  const n = 10, w = 256 / n;
  for (let i = 0; i < n; i++) {
    const gr = g.createLinearGradient(i * w, 0, (i + 1) * w, 0);
    const tone = rnd(0.85, 1.1);
    gr.addColorStop(0, `rgb(${120 * tone},${96 * tone},${44 * tone})`);
    gr.addColorStop(0.45, `rgb(${214 * tone},${186 * tone},${112 * tone})`);
    gr.addColorStop(1, `rgb(${110 * tone},${86 * tone},${40 * tone})`);
    g.fillStyle = gr; g.fillRect(i * w, 0, w, 256);
    for (let y = rnd(10, 60); y < 256; y += rnd(60, 90)) { g.fillStyle = 'rgba(70,50,20,0.7)'; g.fillRect(i * w, y, w, 4); }
  }
  return texture(c, 2, 1);
}

function stripeTexture(colors, n = 8) {
  const c = canvas(512, 64), g = c.getContext('2d');
  const w = 512 / n;
  for (let i = 0; i < n; i++) { g.fillStyle = colors[i % colors.length]; g.fillRect(i * w, 0, w + 1, 64); }
  return texture(c);
}

function barkTexture() {
  const c = canvas(64, 256), g = c.getContext('2d');
  g.fillStyle = '#7a5c3c'; g.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 14) {
    g.fillStyle = 'rgba(40,28,15,0.55)'; g.fillRect(0, y, 64, 3);
    g.fillStyle = 'rgba(200,170,120,0.18)'; g.fillRect(0, y + 4, 64, 4);
  }
  return texture(c, 2, 4);
}

function leafTexture() {
  const c = canvas(128, 512), g = c.getContext('2d');
  g.clearRect(0, 0, 128, 512);
  // Leaflets angle out from the rib towards the tip (the top of the canvas).
  for (let y = 500; y > 12; y -= 7) {
    const t = 1 - y / 512, len = 58 * Math.sin(Math.min(1, (1 - t) * 1.25) * Math.PI * 0.85) + 6;
    for (const s of [-1, 1]) {
      g.strokeStyle = `hsl(${rnd(95, 115)}, ${rnd(45, 60)}%, ${rnd(24, 34)}%)`;
      g.lineWidth = rnd(3, 5); g.lineCap = 'round';
      g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 + s * len * 0.6, y - 10, 64 + s * len, y - 22); g.stroke();
    }
  }
  g.strokeStyle = '#5b6b2a'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(64, 512); g.lineTo(64, 6); g.stroke();
  return texture(c);
}

function coverTexture() {
  const c = canvas(256, 340), g = c.getContext('2d');
  g.fillStyle = '#2f5a3f'; g.fillRect(0, 0, 256, 340);
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${rnd(0, 0.12)})`; g.fillRect(rnd(0, 256), rnd(0, 340), 2, 2); }
  g.strokeStyle = '#d9b45a'; g.lineWidth = 4; g.strokeRect(14, 14, 228, 312);
  g.lineWidth = 1.5; g.strokeRect(22, 22, 212, 296);
  g.fillStyle = '#e9c76a'; g.textAlign = 'center';
  g.font = `bold 44px ${SERIF}`; g.fillText('THE', 128, 140);
  g.fillText('NOW', 128, 192);
  g.font = `italic 18px ${SERIF}`; g.fillText('notes from topside', 128, 236);
  g.font = `28px ${SERIF}`; g.fillText('☀', 128, 290);
  return texture(c);
}

function signTexture(lines) {
  const c = canvas(512, 160), g = c.getContext('2d');
  grain(g, 0, 0, 512, 160, '#9a7448', 12);
  g.strokeStyle = 'rgba(50,30,10,0.6)'; g.lineWidth = 6; g.strokeRect(6, 6, 500, 148);
  g.fillStyle = '#3a2410'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold 56px ${SERIF}`; g.fillText(lines[0], 256, 62);
  if (lines[1]) { g.font = `italic 30px ${SERIF}`; g.fillText(lines[1], 256, 118); }
  return texture(c);
}

function hullNameTexture() {
  const c = canvas(1024, 160), g = c.getContext('2d');
  g.fillStyle = '#2b3136'; g.fillRect(0, 0, 1024, 160);
  g.fillStyle = '#e9edf0'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold 92px ${MONO}`; g.fillText('USS JUNPEI', 512, 84);
  return texture(c);
}

function hatchTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  gr.addColorStop(0, '#59626a'); gr.addColorStop(1, '#2c3237');
  g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 128, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#9dff3a'; g.lineWidth = 6; g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#9dff3a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold 34px ${MONO}`; g.fillText('BELOW', 128, 112);
  g.font = `22px ${MONO}`; g.fillText('to the sub', 128, 150);
  return texture(c);
}

function cloudTexture() {
  const c = canvas(256, 128), g = c.getContext('2d');
  for (let i = 0; i < 14; i++) {
    const x = rnd(50, 206), y = rnd(55, 85), r = rnd(22, 42);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  return texture(c);
}

/* -------------------------------------------------------------------------
   Sound: waves on the sand, the odd gull, a page turning, the hatch.
   ------------------------------------------------------------------------- */
class IslandAudio {
  constructor() { this.ctx = null; this.on = false; this.gullTimer = 0; }
  enable() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { last = last * 0.96 + (Math.random() * 2 - 1) * 0.3; d[i] = last; } // soft brown-ish noise
      this.startWaves();
    }
    this.ctx.resume?.();
    this.master.gain.setTargetAtTime(0.9, this.ctx.currentTime, 0.4);
    this.on = true;
    return true;
  }
  disable() {
    if (!this.ctx) return;
    this.on = false;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
  }
  startWaves() {
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    this.waveGain = c.createGain(); this.waveGain.gain.value = 0.2;
    // A slow swell: the gain rises and falls about every eight seconds.
    const lfo = c.createOscillator(); lfo.frequency.value = 0.12;
    const depth = c.createGain(); depth.gain.value = 0.16;
    lfo.connect(depth).connect(this.waveGain.gain);
    const lfo2 = c.createOscillator(); lfo2.frequency.value = 0.12;
    const fdepth = c.createGain(); fdepth.gain.value = 500;
    lfo2.connect(fdepth).connect(lp.frequency);
    src.connect(lp).connect(this.waveGain).connect(this.master);
    src.start(); lfo.start(); lfo2.start();
  }
  /* How close you are to the water (0 far, 1 at the edge) changes the surf volume. */
  setSurf(k) { if (this.waveGain) this.waveGain.gain.setTargetAtTime(0.12 + k * 0.22, this.ctx.currentTime, 0.5); }
  gull() {
    if (!this.on) return;
    const c = this.ctx, t0 = c.currentTime + 0.05;
    const pan = c.createStereoPanner ? c.createStereoPanner() : null;
    if (pan) pan.pan.value = rnd(-0.8, 0.8);
    const out = c.createGain(); out.gain.value = rnd(0.03, 0.06);
    (pan ? out.connect(pan).connect(this.master) : out.connect(this.master));
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * rnd(0.22, 0.32);
      const o = c.createOscillator(); o.type = 'triangle';
      const g = c.createGain();
      o.frequency.setValueAtTime(1500, t);
      o.frequency.exponentialRampToValueAtTime(2300, t + 0.05);
      o.frequency.exponentialRampToValueAtTime(1100, t + 0.2);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(1, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.25);
    }
  }
  page() {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this.noise;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.6, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    src.connect(hp).connect(g).connect(this.master);
    src.start(t, rnd(0, 1.5), 0.4);
  }
  clunk() {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'square';
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.25);
    const g = c.createGain();
    g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
    o.connect(lp).connect(g).connect(this.master); o.start(t); o.stop(t + 0.4);
  }
  tick(dt) {
    if (!this.on) return;
    this.gullTimer -= dt;
    if (this.gullTimer <= 0) { this.gullTimer = rnd(6, 16); this.gull(); }
  }
  close() { this.ctx?.close(); this.ctx = null; this.on = false; }
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/* -------------------------------------------------------------------------
   The island
   ------------------------------------------------------------------------- */
export function startIsland({ root, now, onExit }) {
  const ac = new AbortController();
  const on = (el, ev, fn, opt = {}) => el.addEventListener(ev, fn, { ...opt, signal: ac.signal });
  const touchFirst = matchMedia('(pointer: coarse)').matches;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const audio = new IslandAudio();
  const disposables = [];
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };

  const updated = now?.updated ? new Date(now.updated + 'T12:00:00') : null;
  const updatedText = updated ? updated.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '';
  const items = Array.isArray(now?.items) ? now.items : [];
  const letter = Array.isArray(now?.letter) && now.letter.length ? now.letter : [now?.text || 'Nothing written here yet. Check back soon.'];
  // Fill the left page first: split where about half the words have gone by.
  const words = letter.map(p => p.split(/\s+/).length), total = words.reduce((a, b) => a + b, 0);
  let split = 1;
  for (let acc = words[0]; split < letter.length && acc + words[split] <= total * 0.55; acc += words[split++]);
  const para = p => `<p>${esc(p)}</p>`;

  root.innerHTML = `
    <canvas class="isl-canvas" aria-label="3D desert island. A submarine moored at a wooden dock, a beach with a striped umbrella, a beach chair, a thatched hut, palm trees, and a book on a little table."></canvas>
    <div class="isl-hud">
      <div class="isl-top">
        <button type="button" class="isl-btn" data-act="exit">&#9875; To the sub</button>
        <span class="isl-title">TOPSIDE</span>
        <span class="isl-top-right">
          <button type="button" class="isl-btn" data-act="read">&#128214; ${touchFirst ? 'Read' : 'Read /now <kbd>R</kbd>'}</button>
          <button type="button" class="isl-btn" data-act="sound" aria-pressed="false">&#128263; Sound off</button>
        </span>
      </div>
      <div class="isl-help">${touchFirst
        ? 'Left thumb to walk &middot; right thumb to look &middot; tap things. There\'s a book on the table under the umbrella'
        : 'WASD to walk &middot; mouse to look &middot; click or E to use &middot; Esc frees the mouse. There\'s a book on the table under the umbrella'}</div>
      <div class="isl-hint" hidden></div>
      <div class="isl-crosshair" hidden></div>
      <div class="isl-resume" hidden><b>Click to look around</b><span>WASD to walk &middot; mouse to look &middot; the book is on the beach</span></div>
      <div class="isl-book" hidden role="dialog" aria-modal="true" aria-labelledby="isl-book-title">
        <div class="isl-book-spread">
          <section class="isl-page isl-page-left">
            <p class="isl-kicker">What I'm doing</p>
            <h2 id="isl-book-title">The Now</h2>
            ${updatedText ? `<p class="isl-date">Updated ${esc(updatedText)}</p>` : ''}
            <div class="isl-letter">${letter.slice(0, split).map(para).join('')}</div>
          </section>
          <section class="isl-page isl-page-right">
            <div class="isl-letter">${letter.slice(split).map(para).join('')}</div>
            ${items.length ? `<ul class="isl-list">${items.map(it => `<li><b>${esc(it.label)}</b><span>${esc(it.text)}</span></li>`).join('')}</ul>` : ''}
            <p class="isl-sig">&mdash; Spencer, on the beach</p>
            <p class="isl-about">A <a href="https://nownownow.com/about" target="_blank" rel="noopener">/now page</a> is what you'd tell a friend you hadn't seen in a year.</p>
          </section>
          <div class="isl-cover" aria-hidden="true"><span>THE<br />NOW</span><small>notes from topside</small></div>
        </div>
        <button type="button" class="isl-btn isl-close" data-act="closebook">Close the book</button>
      </div>
      <div class="isl-stick" hidden><div class="isl-knob"></div></div>
    </div>`;
  const $ = s => root.querySelector(s);
  const cv = $('.isl-canvas'), hint = $('.isl-hint'), help = $('.isl-help');
  const crosshair = $('.isl-crosshair'), resumeEl = $('.isl-resume'), bookEl = $('.isl-book');
  const stickEl = $('.isl-stick'), knob = $('.isl-knob'), soundBtn = $('[data-act="sound"]');
  later(() => help.classList.add('fade'), 9000);

  /* ---- Renderer ---- */
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !touchFirst, powerPreference: 'high-performance' });
  } catch (err) {
    $('.isl-hud').insertAdjacentHTML('beforeend', '<p class="isl-nogl">This browser could not start WebGL, so the island can\'t open.</p>');
    on(root, 'click', e => { if (e.target.closest('[data-act="exit"]')) onExit(); });
    return () => { ac.abort(); root.innerHTML = ''; };
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, touchFirst ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const shadows = !touchFirst;
  if (shadows) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }

  /* ---- Time of day: the island keeps the visitor's own clock ----
     Midday sun from 7:30 to 5:30, a low gold sun around dawn and dusk, and
     moonlight with stars at night. ?time=day|golden|night tries one out. */
  const LOOKS = {
    day: { horizon: 0xcfeaf2, zenith: 0x3b8fd6, sun: [-0.45, 0.62, 0.64], sunColor: 0xfff1d6, sunI: 2.6, hemi: [0xcfe9ff, 0xd9b77a, 1.0], exposure: 0.95, water: 0x1aa6b8, cloud: 0xffffff, stars: 0, disc: [1.0, 0.92, 0.75] },
    golden: { horizon: 0xffbe8a, zenith: 0x4a68a8, sun: [-0.62, 0.15, 0.77], sunColor: 0xffb070, sunI: 2.3, hemi: [0xffd2ae, 0x8a6a4a, 0.8], exposure: 1.0, water: 0x2a7f9a, cloud: 0xffc6a8, stars: 0, disc: [1.0, 0.72, 0.42] },
    night: { horizon: 0x1c2c4e, zenith: 0x03060f, sun: [-0.4, 0.42, 0.81], sunColor: 0x9fb4e0, sunI: 0.6, hemi: [0x4a5a8a, 0x1a1a24, 0.5], exposure: 1.15, water: 0x0b3550, cloud: 0x46557a, stars: 1, disc: [0.85, 0.9, 1.0] },
  };
  const timeOfDay = (() => {
    const q = new URLSearchParams(location.search).get('time');
    if (LOOKS[q]) return q;
    const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
    return h >= 20 || h < 5.5 ? 'night' : h < 7.5 || h >= 17.5 ? 'golden' : 'day';
  })();
  const LOOK = LOOKS[timeOfDay];
  const HORIZON = new THREE.Color(LOOK.horizon), ZENITH = new THREE.Color(LOOK.zenith);
  renderer.toneMappingExposure = LOOK.exposure;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(HORIZON, 45, 230);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 600);
  const sunDir = new THREE.Vector3(...LOOK.sun).normalize();

  /* ---- Sky: a gradient dome with the sun in it ---- */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { horizon: { value: HORIZON }, zenith: { value: ZENITH }, sun: { value: sunDir }, stars: { value: LOOK.stars }, disc: { value: new THREE.Vector3(...LOOK.disc) } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 horizon; uniform vec3 zenith; uniform vec3 sun; uniform float stars; uniform vec3 disc; varying vec3 vDir;
      float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(horizon, zenith, pow(h, 0.55));
        float s = max(dot(d, sun), 0.0);
        col += disc * (pow(s, 900.0) * 3.0 + pow(s, 12.0) * 0.25 * (1.0 - stars * 0.7));
        // Stars at night, thinning toward the horizon and the moon.
        if (stars > 0.0) {
          float st = hash(floor(d * 300.0));
          if (st > 0.997) col += vec3(0.85, 0.9, 1.0) * stars * smoothstep(0.05, 0.4, h) * (1.0 - smoothstep(0.97, 0.995, s)) * (0.5 + 0.5 * fract(st * 91.0));
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyMat);
  sky.renderOrder = -1;
  scene.add(sky);
  // Reflections in the water come from the same sky.
  {
    const pm = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), skyMat);
    envScene.add(envSky);
    const rt = pm.fromScene(envScene, 0.02);
    scene.environment = rt.texture;
    disposables.push(rt, pm);
    envSky.geometry.dispose();
  }

  const cloudTex = cloudTexture(); disposables.push(cloudTex);
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, color: LOOK.cloud, fog: false, transparent: true, opacity: rnd(0.65, 0.95) * (LOOK.stars ? 0.6 : 1), depthWrite: false }));
    const a = rnd(0, Math.PI * 2), d = rnd(220, 330);
    s.position.set(Math.cos(a) * d, rnd(35, 90), Math.sin(a) * d);
    const w = rnd(60, 130); s.scale.set(w, w * 0.45, 1);
    s.userData.drift = rnd(0.002, 0.006);
    s.userData.angle = a; s.userData.dist = d;
    scene.add(s);
  }

  /* ---- Light ---- */
  scene.add(new THREE.HemisphereLight(...LOOK.hemi));
  const sun = new THREE.DirectionalLight(LOOK.sunColor, LOOK.sunI);
  sun.position.copy(sunDir).multiplyScalar(40).add(new THREE.Vector3(0, 0, -4));
  sun.target.position.set(0, 0, -4);
  scene.add(sun, sun.target);
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 5, far: 90 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
  }

  /* ---- Materials ---- */
  const tex = {
    sand: sandTexture(), plank: plankTexture(), wood: woodTexture('#8a6238'), dark: woodTexture('#5a3e24'),
    thatch: thatchTexture(), bamboo: bambooTexture(), bark: barkTexture(), leaf: leafTexture(),
    umbrella: stripeTexture(['#ff6b5a', '#fff4e0', '#2bb3b1', '#fff4e0'], 12), canvas: stripeTexture(['#2b7fd1', '#fff4e0'], 10),
    cover: coverTexture(), hullName: hullNameTexture(), hatch: hatchTexture(),
    sign: signTexture(['TOPSIDE', 'the book is on the table']), signBack: signTexture(['⚓ USS JUNPEI', 'all aboard for below']),
  };
  const M = {
    sand: new THREE.MeshStandardMaterial({ map: tex.sand, vertexColors: true, roughness: 0.95 }),
    plank: new THREE.MeshStandardMaterial({ map: tex.plank, roughness: 0.85 }),
    wood: new THREE.MeshStandardMaterial({ map: tex.wood, roughness: 0.8 }),
    dark: new THREE.MeshStandardMaterial({ map: tex.dark, roughness: 0.85 }),
    thatch: new THREE.MeshStandardMaterial({ map: tex.thatch, roughness: 1 }),
    bamboo: new THREE.MeshStandardMaterial({ map: tex.bamboo, roughness: 0.7 }),
    bark: new THREE.MeshStandardMaterial({ map: tex.bark, roughness: 0.95 }),
    leaf: new THREE.MeshStandardMaterial({ map: tex.leaf, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }),
    umbrella: new THREE.MeshStandardMaterial({ map: tex.umbrella, side: THREE.DoubleSide, roughness: 0.75 }),
    canvas: new THREE.MeshStandardMaterial({ map: tex.canvas, side: THREE.DoubleSide, roughness: 0.8 }),
    hull: new THREE.MeshStandardMaterial({ color: 0x2b3136, roughness: 0.55, metalness: 0.35 }),
    deck: new THREE.MeshStandardMaterial({ color: 0x3a4148, roughness: 0.8, metalness: 0.2 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x8c949a, roughness: 0.35, metalness: 0.8 }),
    rope: new THREE.MeshStandardMaterial({ color: 0xd9c08a, roughness: 1 }),
    rock: new THREE.MeshStandardMaterial({ color: 0x8b847a, roughness: 0.95, flatShading: true }),
    coconut: new THREE.MeshStandardMaterial({ color: 0x5b3b1c, roughness: 0.8 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.6 }),
    pages: new THREE.MeshStandardMaterial({ color: 0xf3ead2, roughness: 0.9 }),
    cover: new THREE.MeshStandardMaterial({ color: 0x2f5a3f, roughness: 0.6 }),
    coverTop: new THREE.MeshStandardMaterial({ map: tex.cover, roughness: 0.6 }),
    black: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 }),
    shade: new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.2, metalness: 0.6 }),
    red: new THREE.MeshStandardMaterial({ color: 0xd9452f, roughness: 0.5 }),
  };

  /* ---- Helpers ---- */
  const cast = o => { if (shadows) { o.castShadow = true; o.receiveShadow = true; } return o; };
  function addBox(w, h, d, mat, x, y, z, parent = scene) {
    const m = cast(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
    m.position.set(x, y, z); parent.add(m); return m;
  }
  function addCyl(rt, rb, h, mat, x, y, z, parent = scene, seg = 12) {
    const m = cast(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat));
    m.position.set(x, y, z); parent.add(m); return m;
  }
  /* A rod from a to b. */
  function rod(a, b, r, mat, parent = scene, seg = 8) {
    const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
    const m = cast(new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat));
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    parent.add(m); return m;
  }
  const obstacles = []; // { x, z, r } circles and { minX, maxX, minZ, maxZ } boxes
  const tag = (o, data) => o.traverse(c => { c.userData = data; });

  /* ---- The island and the sea floor ---- */
  {
    const size = 90, seg = touchFirst ? 120 : 180;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, ISLAND.cz + 6);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    const dry = new THREE.Color(0xe6c88e), wet = new THREE.Color(0xb8965f), foam = new THREE.Color(0xffffff), deep = new THREE.Color(0x3d7f86), shallow = new THREE.Color(0xd8c08c);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), y = sandY(x, z);
      pos.setY(i, y);
      if (y > 0.35) c.copy(dry);
      else if (y > 0.08) c.copy(wet).lerp(dry, (y - 0.08) / 0.27);
      else if (y > -0.12) c.copy(foam).lerp(wet, Math.abs(y + 0.02) / 0.1);
      else c.copy(shallow).lerp(deep, smooth(-0.12, -2.2, y));
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, M.sand);
    if (shadows) ground.receiveShadow = true;
    scene.add(ground);
    // Sea floor out past the island.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshStandardMaterial({ color: 0x2f6f78, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -2.65;
    scene.add(floor);
  }

  /* ---- The sea ---- */
  const water = (() => {
    const seg = touchFirst ? 70 : 110;
    const geo = new THREE.PlaneGeometry(260, 260, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: LOOK.water, roughness: 0.06, metalness: 0.05, transparent: true, opacity: 0.72, envMapIntensity: 1.2 });
    const mesh = new THREE.Mesh(geo, mat);
    if (shadows) mesh.receiveShadow = true;
    scene.add(mesh);
    const base = Float32Array.from(geo.attributes.position.array);
    return { mesh, geo, base };
  })();
  const waveY = (x, z, t) => 0.07 * Math.sin(x * 0.33 + t * 1.1) + 0.05 * Math.sin(z * 0.45 - t * 0.85 + x * 0.2) + 0.025 * Math.sin((x + z) * 1.05 + t * 1.9);
  let waveFrame = 0;
  function animateWater(t) {
    const p = water.geo.attributes.position, a = p.array, b = water.base;
    for (let i = 0; i < a.length; i += 3) a[i + 1] = waveY(b[i], b[i + 2], t);
    p.needsUpdate = true;
    if (++waveFrame % 2 === 0) water.geo.computeVertexNormals();
  }

  /* ---- The dock ---- */
  {
    const len = DOCK.maxZ - DOCK.minZ, cz = (DOCK.minZ + DOCK.maxZ) / 2, w = DOCK.maxX - DOCK.minX;
    tex.plank.repeat.set(1, len / 3); tex.plank.wrapS = tex.plank.wrapT = THREE.RepeatWrapping;
    addBox(w, 0.1, len, M.plank, 0, DOCK.y - 0.05, cz);
    for (let z = DOCK.minZ + 0.6; z <= DOCK.maxZ; z += 2.3) {
      for (const x of [DOCK.minX + 0.08, DOCK.maxX - 0.08]) {
        const bottom = sandY(x, z) - 0.3;
        addCyl(0.09, 0.1, DOCK.y + 0.5 - bottom, M.dark, x, (DOCK.y + 0.5 + bottom) / 2, z, scene, 8);
      }
      addBox(w, 0.12, 0.14, M.dark, 0, DOCK.y - 0.16, z);
    }
    // A rope rail along each side, sagging between the posts.
    for (const x of [DOCK.minX + 0.08, DOCK.maxX - 0.08]) {
      for (let z = DOCK.minZ + 0.6; z + 2.3 <= DOCK.maxZ; z += 2.3) {
        const pts = [];
        for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3(x, DOCK.y + 0.48 - Math.sin(t * Math.PI) * 0.12, z + t * 2.3)); }
        const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.018, 5), M.rope);
        scene.add(tube);
      }
    }
    // Bollards at the sub end, with mooring lines out to the hull.
    for (const x of [DOCK.minX + 0.25, DOCK.maxX - 0.25]) {
      addCyl(0.1, 0.13, 0.32, M.black, x, DOCK.y + 0.16, DOCK.maxZ - 0.35, scene, 10);
      const end = new THREE.Vector3(x * 4.5, SUB.deckY - 0.05, SUB.z - 1.1);
      const pts = [];
      const a = new THREE.Vector3(x, DOCK.y + 0.28, DOCK.maxZ - 0.35);
      for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(a.clone().lerp(end, t).add(new THREE.Vector3(0, -Math.sin(t * Math.PI) * 0.35, 0))); }
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.025, 5), M.rope));
    }
    // The sign at the beach end of the dock.
    const g = new THREE.Group(); g.position.set(DOCK.maxX + 0.5, 0, DOCK.minZ + 0.2); scene.add(g);
    const base = sandY(g.position.x, g.position.z);
    addCyl(0.06, 0.06, 2.1, M.dark, 0, base + 1.0, 0, g, 8);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.375), new THREE.MeshStandardMaterial({ map: tex.sign, roughness: 0.9 }));
    front.position.set(0, base + 1.7, -0.04); front.rotation.y = Math.PI; g.add(front);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.375), new THREE.MeshStandardMaterial({ map: tex.signBack, roughness: 0.9 }));
    back.position.set(0, base + 1.7, 0.04); g.add(back);
    addBox(1.24, 0.4, 0.06, M.dark, 0, base + 1.7, 0, g);
    obstacles.push({ x: g.position.x, z: g.position.z, r: 0.15 });
  }

  /* ---- The gangplank ---- */
  {
    const len = PLANK.maxZ - PLANK.minZ, rise = SUB.deckY - DOCK.y;
    const slope = Math.hypot(len, rise), ang = Math.atan2(rise, len);
    const g = new THREE.Group();
    g.position.set(0, (DOCK.y + SUB.deckY) / 2 - 0.04, (PLANK.minZ + PLANK.maxZ) / 2);
    g.rotation.x = -ang;
    scene.add(g);
    addBox(1.1, 0.07, slope + 0.2, M.wood, 0, 0, 0, g);
    for (let z = -slope / 2 + 0.2; z < slope / 2; z += 0.35) addBox(1.1, 0.03, 0.05, M.dark, 0, 0.045, z, g);
    for (const x of [-0.55, 0.55]) {
      rod(new THREE.Vector3(x, 0, -slope / 2 + 0.1), new THREE.Vector3(x, 0.9, -slope / 2 + 0.1), 0.025, M.steel, g);
      rod(new THREE.Vector3(x, 0, slope / 2 - 0.1), new THREE.Vector3(x, 0.9, slope / 2 - 0.1), 0.025, M.steel, g);
      rod(new THREE.Vector3(x, 0.9, -slope / 2 + 0.1), new THREE.Vector3(x, 0.9, slope / 2 - 0.1), 0.02, M.rope, g);
    }
  }

  /* ---- The submarine ---- */
  const hatchLid = new THREE.Group();
  const hatchGroup = new THREE.Group();
  {
    const g = new THREE.Group(); g.position.set(-0.5, 0, SUB.z); scene.add(g);
    const hull = cast(new THREE.Mesh(new THREE.CapsuleGeometry(SUB.r, SUB.len, 8, 24), M.hull));
    hull.rotation.z = Math.PI / 2; hull.position.y = SUB.y; hull.scale.set(1, 1, 0.92); g.add(hull);
    // Deck plating along the top.
    addBox(SUB.maxX - SUB.minX + 1, 0.1, SUB.deckMaxZ - SUB.deckMinZ, M.deck, (SUB.minX + SUB.maxX) / 2 + 0.5, SUB.deckY - 0.05, 0, g);
    // The sail (conning tower), with the name on both sides.
    const sailW = SAIL.maxX - SAIL.minX, sailX = (SAIL.minX + SAIL.maxX) / 2 + 0.5;
    // Rounded leading and trailing edges on a slab.
    for (const dx of [-(sailW - 0.2) / 2, (sailW - 0.2) / 2]) addCyl(0.5, 0.5, 2.4, M.hull, sailX + dx, SUB.deckY + 1.2, 0, g, 20);
    addBox(sailW - 0.2, 2.4, 1.0, M.hull, sailX, SUB.deckY + 1.2, 0, g);
    for (const s of [-1, 1]) {
      const name = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.4), new THREE.MeshBasicMaterial({ map: tex.hullName, toneMapped: false }));
      name.position.set(sailX, SUB.deckY + 1.75, s * 0.505); if (s < 0) name.rotation.y = Math.PI;
      g.add(name);
      // Fairwater planes.
      addBox(1.0, 0.06, 0.9, M.hull, sailX + 0.3, SUB.deckY + 1.6, s * 0.95, g);
    }
    addCyl(0.06, 0.06, 1.4, M.steel, sailX - 0.5, SUB.deckY + 2.9, 0, g, 8); // periscope
    addBox(0.25, 0.16, 0.12, M.steel, sailX - 0.42, SUB.deckY + 3.55, 0, g);
    addCyl(0.03, 0.03, 1.0, M.steel, sailX + 0.6, SUB.deckY + 2.8, 0, g, 6); // radio mast
    // Rudder at the stern.
    addBox(0.12, 2.0, 1.6, M.hull, SUB.minX - 1.8, SUB.y + 1.2, 0, g).rotation.z = 0.25;
    // A little ensign on the sail.
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), new THREE.MeshStandardMaterial({ color: 0x9dff3a, side: THREE.DoubleSide }));
    flag.position.set(sailX + 0.85, SUB.deckY + 3.15, 0); g.add(flag);
    g.userData.flag = flag;
    scene.userData.flag = flag;
    // Deck rails along the deck by the hatch.
    for (const z of [SUB.deckMinZ + 0.05, SUB.deckMaxZ - 0.05]) {
      for (let x = 0.9; x <= SUB.maxX + 0.5; x += 1.3) rod(new THREE.Vector3(x, SUB.deckY, z - SUB.z), new THREE.Vector3(x, SUB.deckY + 0.8, z - SUB.z), 0.02, M.steel, g, 6);
      rod(new THREE.Vector3(0.9, SUB.deckY + 0.8, z - SUB.z), new THREE.Vector3(SUB.maxX + 0.4, SUB.deckY + 0.8, z - SUB.z), 0.018, M.steel, g, 6);
    }
    // The hatch you came up through, lid open.
    hatchGroup.position.set(HATCH.x, SUB.deckY, HATCH.z);
    scene.add(hatchGroup);
    const ring = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.16, 24, 1, true), M.steel));
    ring.position.y = 0.08; hatchGroup.add(ring);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), M.black);
    hole.rotation.x = -Math.PI / 2; hole.position.y = 0.06; hatchGroup.add(hole);
    hatchLid.position.set(0, 0.16, -0.42); hatchGroup.add(hatchLid);
    const lid = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.06, 24), M.steel));
    lid.position.set(0, 0, 0.44); hatchLid.add(lid);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.4, 24), new THREE.MeshStandardMaterial({ map: tex.hatch, roughness: 0.5, metalness: 0.4 }));
    face.rotation.x = Math.PI / 2; face.position.set(0, -0.035, 0.44); hatchLid.add(face);
    hatchLid.rotation.x = -1.9; // swung open towards the island
    // Top rungs of the ladder, poking out of the hole.
    for (const dx of [-0.2, 0.2]) addCyl(0.02, 0.02, 0.5, M.steel, dx, 0.1, 0.25, hatchGroup, 6);
    const proxy = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 12), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.y = 0.45; hatchGroup.add(proxy);
    tag(hatchGroup, { hatch: true });
    obstacles.push({ x: HATCH.x, z: HATCH.z, r: 0.5 });
  }

  /* ---- The beach chair, the umbrella and the little table ---- */
  const chairGroup = new THREE.Group();
  {
    const g = chairGroup; g.position.set(CHAIR.x, sandY(CHAIR.x, CHAIR.z), CHAIR.z); g.rotation.y = 0.25; scene.add(g);
    // Facing +z (towards the sea and the sub) once rotated.
    for (const s of [-1, 1]) {
      rod(new THREE.Vector3(s * 0.32, 0, 0.55), new THREE.Vector3(s * 0.32, 0.42, -0.1), 0.025, M.wood, g);
      rod(new THREE.Vector3(s * 0.32, 0, -0.35), new THREE.Vector3(s * 0.32, 0.95, -0.55), 0.025, M.wood, g);
      rod(new THREE.Vector3(s * 0.32, 0.42, 0.45), new THREE.Vector3(s * 0.32, 0.25, -0.35), 0.022, M.wood, g);
      addBox(0.07, 0.04, 0.5, M.wood, s * 0.34, 0.5, 0.05, g); // armrests
    }
    // The canvas sling: a curved strip from the front rail up to the top of the back.
    const pts = [new THREE.Vector3(0, 0.4, 0.4), new THREE.Vector3(0, 0.22, 0.05), new THREE.Vector3(0, 0.28, -0.3), new THREE.Vector3(0, 0.95, -0.55)];
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.PlaneGeometry(0.62, 1, 1, 16);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) + 0.5, x = p.getX(i);
      const q = curve.getPoint(t);
      p.setXYZ(i, x, q.y, q.z);
    }
    geo.computeVertexNormals();
    const sling = cast(new THREE.Mesh(geo, M.canvas)); g.add(sling);
    // A towel over the back.
    addBox(0.5, 0.02, 0.4, new THREE.MeshStandardMaterial({ color: 0xffc94a, roughness: 0.95 }), 0, 0.97, -0.58, g).rotation.x = 0.4;
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 1.1), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.set(0, 0.5, 0); g.add(proxy);
    tag(g, { chair: true });
    obstacles.push({ x: CHAIR.x, z: CHAIR.z, r: 0.55 });
  }
  {
    const g = new THREE.Group(); g.position.set(UMBRELLA.x, sandY(UMBRELLA.x, UMBRELLA.z), UMBRELLA.z); scene.add(g);
    g.rotation.z = 0.12; g.rotation.x = -0.06;
    addCyl(0.03, 0.03, 2.5, M.white, 0, 1.15, 0, g, 8);
    const canopy = cast(new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.55, 12, 1, true), M.umbrella));
    canopy.position.y = 2.35; g.add(canopy);
    addCyl(0.05, 0.05, 0.15, M.white, 0, 2.65, 0, g, 8);
    // Fringe.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const f = addBox(0.5, 0.12, 0.01, i % 2 ? M.red : M.white, Math.cos(a) * 1.66, 2.03, Math.sin(a) * 1.66, g);
      f.rotation.y = -a + Math.PI / 2;
    }
    obstacles.push({ x: UMBRELLA.x, z: UMBRELLA.z, r: 0.12 });
  }
  const bookGroup = new THREE.Group();
  const bookCover = new THREE.Group();
  {
    const g = new THREE.Group(); g.position.set(TABLE.x, sandY(TABLE.x, TABLE.z), TABLE.z); scene.add(g);
    addCyl(0.36, 0.36, 0.05, M.wood, 0, 0.62, 0, g, 20);
    addCyl(0.04, 0.05, 0.6, M.dark, 0, 0.3, 0, g, 8);
    for (let i = 0; i < 3; i++) { const a = i * 2.094; rod(new THREE.Vector3(0, 0.05, 0), new THREE.Vector3(Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28), 0.025, M.dark, g, 6); }
    // The book, a bit bigger than life so you can spot it from the dock.
    bookGroup.position.set(-0.04, 0.645, 0.02); bookGroup.rotation.y = 0.35 + Math.PI; g.add(bookGroup);
    const W = 0.3, D = 0.4;
    addBox(W, 0.02, D, M.cover, 0, 0.01, 0, bookGroup);
    addBox(W - 0.02, 0.05, D - 0.02, M.pages, 0.005, 0.045, 0, bookGroup);
    addBox(0.02, 0.07, D, M.cover, -W / 2 + 0.01, 0.045, 0, bookGroup); // spine
    bookCover.position.set(-W / 2, 0.08, 0); bookGroup.add(bookCover);
    const cover = cast(new THREE.Mesh(new THREE.BoxGeometry(W, 0.02, D), [M.cover, M.cover, M.coverTop, M.cover, M.cover, M.cover]));
    cover.position.set(W / 2, 0, 0); bookCover.add(cover);
    // A coconut drink with a straw, and some sunglasses.
    const nut = cast(new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), M.coconut));
    nut.position.set(0.2, 0.72, -0.12); nut.scale.y = 0.85; g.add(nut);
    rod(new THREE.Vector3(0.2, 0.75, -0.12), new THREE.Vector3(0.24, 0.92, -0.14), 0.008, M.red, g, 6);
    const glasses = new THREE.Group(); glasses.position.set(0.12, 0.655, 0.2); glasses.rotation.y = 0.9; g.add(glasses);
    for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.01, 14), M.shade); l.position.x = s * 0.05; glasses.add(l); }
    addBox(0.03, 0.008, 0.008, M.black, 0, 0.005, 0, glasses);
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 0.6), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.y = 0.7; g.add(proxy);
    tag(g, { book: true });
    obstacles.push({ x: TABLE.x, z: TABLE.z, r: 0.42 });
    // After dark there's a hurricane lamp lit on the table, so the book is easy to find.
    if (timeOfDay !== 'day') {
      const lamp = new THREE.Group(); lamp.position.set(-0.2, 0.645, -0.18); g.add(lamp);
      addCyl(0.05, 0.06, 0.03, M.dark, 0, 0.015, 0, lamp, 14);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffc070, toneMapped: false }));
      flame.scale.y = 1.6; flame.position.y = 0.1; lamp.add(flame);
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.18, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.25, roughness: 0.1 }));
      chimney.position.y = 0.11; lamp.add(chimney);
      addCyl(0.035, 0.035, 0.02, M.dark, 0, 0.21, 0, lamp, 14);
      const pl = new THREE.PointLight(0xffa850, timeOfDay === 'night' ? 3.2 : 1.6, 7, 1.6); pl.position.y = 0.14; lamp.add(pl);
    }
  }

  /* ---- The hut ---- */
  const hutGroup = new THREE.Group();
  {
    const g = hutGroup; const y0 = sandY(HUT.x, HUT.z);
    g.position.set(HUT.x, y0, HUT.z); g.rotation.y = 0.45; scene.add(g);
    const H = 2.2;
    // Raised floor on short stilts.
    addBox(HUT.w + 0.4, 0.12, HUT.d + 0.6, M.wood, 0, 0.35, 0.2, g);
    for (const x of [-1, 1]) for (const z of [-1, 1]) addCyl(0.08, 0.08, 0.5, M.dark, x * HUT.w / 2, 0.15, z * HUT.d / 2 + 0.2, g, 8);
    // Bamboo walls with a doorway in the front (+z) wall.
    tex.bamboo.wrapS = tex.bamboo.wrapT = THREE.RepeatWrapping;
    addBox(HUT.w, H, 0.1, M.bamboo, 0, 0.41 + H / 2, -HUT.d / 2, g);
    for (const s of [-1, 1]) addBox(0.1, H, HUT.d, M.bamboo, s * HUT.w / 2, 0.41 + H / 2, 0, g);
    const side = (HUT.w - 1.0) / 2;
    for (const s of [-1, 1]) addBox(side, H, 0.1, M.bamboo, s * (0.5 + side / 2), 0.41 + H / 2, HUT.d / 2, g);
    addBox(1.0, 0.45, 0.1, M.bamboo, 0, 0.41 + H - 0.225, HUT.d / 2, g);
    const inside = new THREE.Mesh(new THREE.PlaneGeometry(1.0, H - 0.45), new THREE.MeshBasicMaterial({ color: 0x1a120a }));
    inside.position.set(0, 0.41 + (H - 0.45) / 2, HUT.d / 2 - 0.3); g.add(inside);
    // Thatched roof: a four-sided cone, overhanging.
    const roof = cast(new THREE.Mesh(new THREE.ConeGeometry(3.3, 1.9, 4, 1, true), M.thatch));
    roof.material.side = THREE.DoubleSide;
    roof.position.y = 0.41 + H + 0.85; roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.95);
    g.add(roof);
    // Steps and a surfboard leaning by the door.
    addBox(0.9, 0.08, 0.35, M.wood, 0, 0.18, HUT.d / 2 + 0.75, g);
    const board = cast(new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.7, 6, 12), new THREE.MeshStandardMaterial({ color: 0x2bb3b1, roughness: 0.35 })));
    board.scale.z = 0.18; board.position.set(HUT.w / 2 + 0.25, 1.15, HUT.d / 2 - 0.1); board.rotation.z = -0.22; board.rotation.y = 0.2;
    g.add(board);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.0, 0.1), M.white);
    stripe.position.copy(board.position); stripe.rotation.copy(board.rotation); g.add(stripe);
    // A sign over the door.
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshStandardMaterial({ map: signTexture(['GONE FISHING']), roughness: 0.9 }));
    plaque.position.set(0, 0.41 + H + 0.12, HUT.d / 2 + 0.07); g.add(plaque);
    tag(g, { hut: true });
    // Collision: a rotated box, approximated by circles along its walls.
    const cos = Math.cos(g.rotation.y), sin = Math.sin(g.rotation.y);
    for (let lx = -HUT.w / 2 - 0.2; lx <= HUT.w / 2 + 0.3; lx += 0.5) {
      for (let lz = -HUT.d / 2 - 0.1; lz <= HUT.d / 2 + 0.8; lz += 0.5) {
        obstacles.push({ x: HUT.x + lx * cos + lz * sin, z: HUT.z - lx * sin + lz * cos, r: 0.35 });
      }
    }
  }

  /* ---- Palm trees ---- */
  const fronds = [];
  for (const [px, pz, lean] of PALMS) {
    const base = new THREE.Vector3(px, sandY(px, pz) - 0.2, pz);
    const height = rnd(5.2, 6.8);
    const dir = new THREE.Vector3(Math.cos(lean), 0, Math.sin(lean));
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      pts.push(base.clone().add(new THREE.Vector3(0, t * height, 0)).addScaledVector(dir, t * t * 1.6));
    }
    for (let i = 0; i < 8; i++) {
      const r = 0.2 - i * 0.012;
      rod(pts[i], pts[i + 1].clone().add(new THREE.Vector3(0, 0.03, 0)), r, M.bark, scene, 10);
    }
    const top = pts[8];
    const crown = new THREE.Group(); crown.position.copy(top); scene.add(crown);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const geo = new THREE.PlaneGeometry(1, 1, 1, 10);
      const p = geo.attributes.position;
      const L = rnd(2.6, 3.4), W = rnd(0.9, 1.1), droop = rnd(1.2, 1.9);
      for (let k = 0; k < p.count; k++) {
        const u = p.getX(k), t = p.getY(k) + 0.5;
        p.setXYZ(k, t * L, t * 0.9 - t * t * droop, u * W * (1 - 0.55 * t));
      }
      geo.computeVertexNormals();
      const f = cast(new THREE.Mesh(geo, M.leaf));
      f.rotation.y = (i / n) * Math.PI * 2 + rnd(-0.2, 0.2);
      f.rotation.z = rnd(-0.15, 0.25);
      crown.add(f);
      fronds.push({ mesh: f, phase: rnd(0, 6.28), rz: f.rotation.z });
    }
    for (let i = 0; i < 3; i++) {
      const nut = cast(new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), M.coconut));
      nut.position.set(Math.cos(i * 2.1) * 0.18, -0.15, Math.sin(i * 2.1) * 0.18); crown.add(nut);
    }
    obstacles.push({ x: px, z: pz, r: 0.35 });
  }

  /* ---- Rocks, a campfire ring, a message in a bottle, a crab ---- */
  const campfire = { flames: [], light: null };
  {
    const rocks = [[7.5, -1.5, 0.6], [-7.5, 0.5, 0.8], [9.5, -4, 0.45], [-10.5, -9, 0.9], [2.5, 1.5, 0.35]];
    for (const [x, z, s] of rocks) {
      const r = cast(new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), M.rock));
      r.position.set(x, sandY(x, z) + s * 0.3, z); r.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3)); r.scale.y = 0.7;
      scene.add(r);
      obstacles.push({ x, z, r: s * 0.9 });
    }
    const fx = -1.8, fz = -8.2, fy = sandY(fx, fz);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const s = cast(new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), M.rock));
      s.position.set(fx + Math.cos(a) * 0.5, fy + 0.05, fz + Math.sin(a) * 0.5); scene.add(s);
    }
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1;
      rod(new THREE.Vector3(fx + Math.cos(a) * 0.35, fy + 0.04, fz + Math.sin(a) * 0.35), new THREE.Vector3(fx - Math.cos(a) * 0.1, fy + 0.3, fz - Math.sin(a) * 0.1), 0.04, M.dark, scene, 6);
    }
    obstacles.push({ x: fx, z: fz, r: 0.6 });
    // After dark the fire is lit: flickering flames, embers and real light.
    if (timeOfDay !== 'day') {
      const flameMat = c => new THREE.MeshBasicMaterial({ color: c, toneMapped: false, transparent: true, opacity: 0.9, depthWrite: false });
      for (const [c, r, h, dx, dz] of [[0xff7a20, 0.16, 0.5, 0, 0], [0xffb040, 0.1, 0.38, 0.06, -0.04], [0xff5a10, 0.09, 0.3, -0.07, 0.05]]) {
        const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), flameMat(c));
        f.position.set(fx + dx, fy + 0.1 + h / 2, fz + dz); scene.add(f);
        campfire.flames.push({ f, h, phase: rnd(0, 6) });
      }
      const embers = new THREE.Mesh(new THREE.CircleGeometry(0.3, 16), new THREE.MeshBasicMaterial({ color: 0xff4a10, toneMapped: false }));
      embers.rotation.x = -Math.PI / 2; embers.position.set(fx, fy + 0.03, fz); scene.add(embers);
      campfire.light = new THREE.PointLight(0xff8a3a, timeOfDay === 'night' ? 9 : 4, 12, 1.5);
      campfire.light.position.set(fx, fy + 0.6, fz); scene.add(campfire.light);
    }
    // Two logs to sit on by the fire.
    for (const [x, z, ry] of [[-0.5, -7.6, 0.3], [-2.6, -9.6, 1.6]]) {
      const log = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.5, 10), M.bark));
      log.rotation.z = Math.PI / 2; log.rotation.y = ry; log.position.set(x, sandY(x, z) + 0.18, z); scene.add(log);
      obstacles.push({ x, z, r: 0.45 });
    }
  }
  const bottle = (() => {
    const x = 6.4, z = 2.4;
    const g = new THREE.Group(); g.position.set(x, sandY(x, z) + 0.05, z); g.rotation.set(0, 0.7, Math.PI / 2 - 0.15); scene.add(g);
    const glass = new THREE.MeshStandardMaterial({ color: 0x5fae7a, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.6 });
    addCyl(0.06, 0.06, 0.24, glass, 0, 0, 0, g, 12);
    addCyl(0.025, 0.05, 0.1, glass, 0, 0.17, 0, g, 12);
    addCyl(0.024, 0.024, 0.04, M.dark, 0, 0.235, 0, g, 8);
    addCyl(0.035, 0.035, 0.16, M.pages, 0, 0, 0, g, 8);
    const proxy = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
    g.add(proxy);
    tag(g, { bottle: true });
    return g;
  })();
  const crab = (() => {
    const g = new THREE.Group(); scene.add(g);
    const shell = cast(new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), M.red));
    shell.scale.set(1.3, 0.5, 1); shell.position.y = 0.08; g.add(shell);
    for (const s of [-1, 1]) {
      const claw = cast(new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), M.red));
      claw.position.set(s * 0.12, 0.08, 0.14); g.add(claw);
      for (let i = 0; i < 3; i++) rod(new THREE.Vector3(s * 0.1, 0.07, -0.05 + i * 0.05), new THREE.Vector3(s * 0.22, 0, -0.07 + i * 0.06), 0.012, M.red, g, 4);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), M.black); eye.position.set(s * 0.04, 0.16, 0.08); g.add(eye);
    }
    return { g, x: -4.5, dir: 1 };
  })();

  /* ---- Gulls circling overhead ---- */
  const gulls = [];
  {
    const mat = new THREE.MeshStandardMaterial({ color: 0xf8f8f8, side: THREE.DoubleSide, roughness: 0.8 });
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.25, 4, 8), mat); body.rotation.x = Math.PI / 2; g.add(body);
      const wings = [];
      for (const s of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.2), mat);
        w.geometry.translate(0.3, 0, 0);
        const piv = new THREE.Group(); piv.scale.x = s; piv.add(w); piv.rotation.x = -Math.PI / 2; g.add(piv);
        wings.push(piv);
      }
      scene.add(g);
      gulls.push({ g, wings, r: rnd(8, 18), h: rnd(9, 15), sp: rnd(0.12, 0.22) * (i % 2 ? 1 : -1), a: rnd(0, 6.28), cx: rnd(-4, 4), cz: rnd(-10, 4), flap: rnd(0, 6) });
    }
  }

  /* ---- Resize ---- */
  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const hfov = THREE.MathUtils.degToRad(80);
    const vfov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / camera.aspect));
    camera.fov = THREE.MathUtils.clamp(vfov, 60, 100);
    camera.updateProjectionMatrix();
  }
  resize();
  on(window, 'resize', resize);

  /* ---- Where you can stand ---- */
  function groundAt(x, z) {
    let y = -Infinity;
    const s = sandY(x, z);
    if (s > 0.12) y = s;
    if (x > DOCK.minX && x < DOCK.maxX && z > DOCK.minZ - 0.3 && z < DOCK.maxZ + 0.05) y = Math.max(y, DOCK.y);
    if (x > PLANK.minX && x < PLANK.maxX && z >= PLANK.minZ && z <= PLANK.maxZ + 0.05) {
      const t = (z - PLANK.minZ) / (PLANK.maxZ - PLANK.minZ);
      y = Math.max(y, DOCK.y + (SUB.deckY - DOCK.y) * THREE.MathUtils.clamp(t, 0, 1));
    }
    if (x > SUB.minX && x < SUB.maxX && z > SUB.deckMinZ && z < SUB.deckMaxZ && !(x > SAIL.minX && x < SAIL.maxX)) y = Math.max(y, SUB.deckY);
    return y === -Infinity ? null : y;
  }
  function blocked(x, z, fromY) {
    const r = 0.28;
    const gy = groundAt(x, z);
    if (gy === null || Math.abs(gy - fromY) > 0.55) return true;
    for (const o of obstacles) {
      if (o.r != null) { if (Math.hypot(x - o.x, z - o.z) < o.r + r) return true; }
      else if (x > o.minX - r && x < o.maxX + r && z > o.minZ - r && z < o.maxZ + r) return true;
    }
    return false;
  }

  /* ---- Player ---- */
  const player = { x: HATCH.x - 0.9, z: HATCH.z - 0.2, y: SUB.deckY, yaw: 0.45, pitch: -0.08 };
  const keys = new Set();
  const move = { x: 0, y: 0 };
  let mode = 'walk'; // walk | sit | book
  let hovered = null, bob = 0, eyeY = player.y + EYE, sitBlend = 0;

  function placeCamera(dt) {
    const target = player.y + EYE;
    eyeY += (target - eyeY) * Math.min(1, dt * 10);
    if (sitBlend > 0) {
      const cx = CHAIR.x + Math.sin(chairGroup.rotation.y) * 0.05, cz = CHAIR.z + Math.cos(chairGroup.rotation.y) * 0.05;
      const sy = chairGroup.position.y + 1.05;
      camera.position.set(
        THREE.MathUtils.lerp(player.x, cx, sitBlend),
        THREE.MathUtils.lerp(eyeY + Math.sin(bob) * (reduceMotion ? 0 : 0.022), sy, sitBlend),
        THREE.MathUtils.lerp(player.z, cz, sitBlend));
    } else {
      camera.position.set(player.x, eyeY + Math.sin(bob) * (reduceMotion ? 0 : 0.022), player.z);
    }
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  }
  placeCamera(1);

  /* ---- Input ---- */
  const SENS = 0.0022;
  const mouse = pointerLook({
    el: cv, signal: ac.signal,
    onLook(dx, dy) {
      if (mode === 'book') return;
      player.yaw -= dx * SENS;
      player.pitch = THREE.MathUtils.clamp(player.pitch - dy * SENS, -1.1, 1.0);
    },
    onClick() { use(); },
    onChange(locked) { if (!locked) keys.clear(); else help.classList.add('fade'); syncLockUi(); },
  });
  function syncLockUi() {
    crosshair.hidden = !(mouse.locked && mode !== 'book');
    resumeEl.hidden = !(mouse.supported && !mouse.locked && mode !== 'book');
  }
  syncLockUi();

  const MOVE_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'];
  on(window, 'keydown', e => {
    const k = e.key.toLowerCase();
    if (mode === 'book') {
      if (['escape', 'e', 'enter', ' ', 'backspace', 'r'].includes(k)) { e.preventDefault(); closeBook(); }
      return;
    }
    if (k === 'escape') return; // Esc only frees the mouse
    if (k === 'e' || k === 'enter') { e.preventDefault(); use(); return; }
    if (k === 'r') { openBook(); return; }
    if (k === 'm') { toggleSound(); return; }
    if (MOVE_KEYS.includes(k)) {
      keys.add(k); if (k.startsWith('arrow')) e.preventDefault();
      if (mode === 'sit' && k !== 'shift' && !k.startsWith('arrowl') && !k.startsWith('arrowr')) standUp();
    }
  });
  on(window, 'keyup', e => keys.delete(e.key.toLowerCase()));
  on(window, 'blur', () => keys.clear());

  const pointers = new Map();
  on(cv, 'pointerdown', e => {
    if (e.pointerType === 'mouse' && mouse.supported) return;
    cv.setPointerCapture(e.pointerId);
    const kind = e.pointerType === 'touch' && e.clientX < root.clientWidth * 0.45 && mode !== 'book' ? 'stick' : 'look';
    pointers.set(e.pointerId, { kind, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() });
    if (kind === 'stick') {
      stickEl.hidden = false; stickEl.style.left = e.clientX + 'px'; stickEl.style.top = e.clientY + 'px';
      knob.style.transform = 'translate(-50%, -50%)';
    }
    help.classList.add('fade');
  });
  on(cv, 'pointermove', e => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (p.kind === 'stick') {
      let vx = e.clientX - p.sx, vy = e.clientY - p.sy;
      const len = Math.hypot(vx, vy), max = 50;
      if (len > max) { vx *= max / len; vy *= max / len; }
      move.x = vx / max; move.y = vy / max;
      if (mode === 'sit' && Math.hypot(move.x, move.y) > 0.4) standUp();
      knob.style.transform = `translate(calc(-50% + ${vx}px), calc(-50% + ${vy}px))`;
    } else if (mode !== 'book') {
      const s = e.pointerType === 'touch' ? 0.006 : 0.0045;
      player.yaw -= dx * s;
      player.pitch = THREE.MathUtils.clamp(player.pitch - dy * s, -1.1, 1.0);
    }
  });
  const endPointer = e => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    pointers.delete(e.pointerId);
    if (p.kind === 'stick') { move.x = move.y = 0; stickEl.hidden = true; }
    if (e.type === 'pointerup' && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 8 && performance.now() - p.t < 450) {
      use(pick(e.clientX, e.clientY));
    }
  };
  on(cv, 'pointerup', endPointer);
  on(cv, 'pointercancel', endPointer);
  on(cv, 'contextmenu', e => e.preventDefault());

  function toggleSound() {
    if (audio.on) { audio.disable(); localStorage.setItem(SOUND_KEY, 'off'); }
    else if (audio.enable()) { localStorage.setItem(SOUND_KEY, 'on'); audio.gullTimer = 1.5; flashHint('Sound on. Waves, and the odd gull'); }
    soundBtn.setAttribute('aria-pressed', String(audio.on));
    soundBtn.innerHTML = audio.on ? '&#128266; Sound on' : '&#128263; Sound off';
  }
  if (localStorage.getItem(SOUND_KEY) === 'on' && audio.enable()) {
    soundBtn.setAttribute('aria-pressed', 'true'); soundBtn.innerHTML = '&#128266; Sound on';
  }

  root.querySelector('.isl-hud').addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'exit') goBelow();
    else if (act === 'sound') toggleSound();
    else if (act === 'read') openBook();
    else if (act === 'closebook') closeBook();
  }, { signal: ac.signal });
  on(bookEl, 'click', e => { if (e.target === bookEl) closeBook(); });

  /* ---- Looking at and using things ---- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const targets = [hatchGroup, chairGroup, bookGroup.parent, hutGroup, bottle];
  function hitAt(x, y) {
    ray.setFromCamera(ndc.set(x, y), camera);
    ray.far = 6;
    const hit = ray.intersectObjects(targets, true)[0];
    if (!hit) return null;
    const d = hit.object.userData;
    if (hit.distance > (d.hut ? 5 : 3.2)) return null;
    return d;
  }
  function pick(cx, cy) {
    const r = cv.getBoundingClientRect();
    return hitAt(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  }
  const keyOf = d => d && ((d.book && 'book') || (d.hatch && 'hatch') || (d.chair && 'chair') || (d.hut && 'hut') || (d.bottle && 'bottle'));
  function describe(d) {
    const verb = touchFirst ? 'tap' : 'click or E';
    if (!d) return '';
    if (d.book) return `<b>The Now</b> &middot; ${verb} to open the book`;
    if (d.hatch) return `<b>Deck hatch</b> &middot; ${verb} to climb back down into the sub`;
    if (d.chair) return mode === 'sit' ? '' : `<b>Beach chair</b> &middot; ${verb} to sit for a bit`;
    if (d.hut) return `<b>The hut</b> &middot; ${verb} to knock`;
    if (d.bottle) return `<b>A bottle</b> &middot; ${verb} to pick it up`;
    return '';
  }
  function use(d = hovered) {
    if (mode === 'book' || !d) return;
    if (d.book) openBook();
    else if (d.hatch) goBelow();
    else if (d.chair) sitDown();
    else if (d.hut) flashHint('Knock knock. Nobody home. The sign says <b>gone fishing</b>', 3200);
    else if (d.bottle) flashHint('A message in a bottle. It says: <b>&ldquo;the book on the table is more up to date than this.&rdquo;</b>', 4200);
  }

  let hintTimer = 0;
  function flashHint(html, ms = 2600) {
    hint.innerHTML = html; hint.hidden = false;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { hint.innerHTML = describe(hovered); hint.hidden = !hint.innerHTML; }, ms);
  }

  function sitDown() {
    if (mode !== 'walk') return;
    mode = 'sit'; keys.clear();
    player.yaw = chairGroup.rotation.y + Math.PI; player.pitch = -0.05;
    flashHint('Ahh. Move to get up', 2400);
  }
  function standUp() { if (mode === 'sit') mode = 'walk'; }

  let bookOpen = 0; // 0 closed, animates to 1
  function openBook() {
    if (mode === 'book') return;
    mode = 'book'; keys.clear(); move.x = move.y = 0; stickEl.hidden = true;
    mouse.unlock();
    hint.hidden = true;
    bookEl.hidden = false;
    // Let the closed cover paint, then swing it open.
    bookEl.classList.remove('open');
    requestAnimationFrame(() => requestAnimationFrame(() => bookEl.classList.add('open')));
    audio.page();
    syncLockUi();
    bookEl.querySelector('.isl-close').focus({ preventScroll: true });
  }
  function closeBook() {
    if (mode !== 'book') return;
    mode = 'walk';
    bookEl.classList.remove('open');
    bookEl.hidden = true;
    audio.page();
    mouse.lock(); syncLockUi();
  }

  let leaving = false;
  function goBelow() {
    if (leaving) return;
    leaving = true;
    audio.clunk();
    flashHint('Climbing down into the sub&hellip;', 3000);
    later(() => { mouse.unlock(); onExit(); }, 600);
  }

  /* ---- Loop ---- */
  const clock = new THREE.Clock();
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), step = new THREE.Vector3();
  let raf = 0, surfTimer = 0;

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    if (campfire.light && !reduceMotion) {
      for (const fl of campfire.flames) fl.f.scale.set(1, 0.8 + 0.25 * Math.sin(t * 9 + fl.phase) + 0.1 * Math.sin(t * 23 + fl.phase), 1);
      campfire.light.intensity = (timeOfDay === 'night' ? 9 : 4) * (0.85 + 0.1 * Math.sin(t * 11) + 0.06 * Math.sin(t * 27));
    }

    if (mode === 'walk') {
      let mx = move.x, mz = move.y;
      if (keys.has('a')) mx -= 1;
      if (keys.has('d')) mx += 1;
      if (keys.has('w') || keys.has('arrowup')) mz -= 1;
      if (keys.has('s') || keys.has('arrowdown')) mz += 1;
      const len = Math.hypot(mx, mz);
      if (len > 0.05) {
        const speed = (keys.has('shift') ? 4.2 : 2.6) * Math.min(1, len);
        mx /= Math.max(1, len); mz /= Math.max(1, len);
        fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
        right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
        step.set(0, 0, 0).addScaledVector(right, mx).addScaledVector(fwd, -mz).normalize().multiplyScalar(speed * dt);
        const bx = player.x, bz = player.z;
        if (!blocked(player.x + step.x, player.z, player.y)) player.x += step.x;
        if (!blocked(player.x, player.z + step.z, player.y)) player.z += step.z;
        player.y = groundAt(player.x, player.z) ?? player.y;
        bob += Math.hypot(player.x - bx, player.z - bz) * 6.5;
      }
    }
    if (mode !== 'book') {
      if (keys.has('arrowleft')) player.yaw += dt * 2;
      if (keys.has('arrowright')) player.yaw -= dt * 2;
    }
    sitBlend += ((mode === 'sit' ? 1 : 0) - sitBlend) * Math.min(1, dt * 5);
    if (sitBlend < 0.001) sitBlend = 0;
    placeCamera(dt);

    if (mode !== 'book') {
      const next = hitAt(0, 0);
      if (keyOf(next) !== keyOf(hovered)) {
        hovered = next;
        const html = describe(hovered);
        hint.innerHTML = html; hint.hidden = !html;
      }
    }

    // The book on the table opens while you read it.
    bookOpen += ((mode === 'book' ? 1 : 0) - bookOpen) * Math.min(1, dt * 6);
    bookCover.rotation.z = bookOpen * Math.PI * 0.95;

    if (!reduceMotion) {
      animateWater(t);
      for (const f of fronds) f.mesh.rotation.z = f.rz + Math.sin(t * 1.3 + f.phase) * 0.05;
      for (const g of gulls) {
        g.a += g.sp * dt;
        g.g.position.set(g.cx + Math.cos(g.a) * g.r, g.h + Math.sin(t * 0.5 + g.flap) * 0.6, g.cz + Math.sin(g.a) * g.r);
        g.g.rotation.y = -g.a + (g.sp > 0 ? Math.PI : 0);
        g.g.rotation.z = g.sp > 0 ? 0.25 : -0.25;
        const fl = Math.sin(t * 4 + g.flap);
        g.wings.forEach(w => { w.rotation.z = fl > 0.3 ? fl * 0.5 : 0.15; });
      }
      // The crab scuttles back and forth along the waterline.
      crab.x += crab.dir * dt * 0.6;
      if (crab.x > -1.5 || crab.x < -7) crab.dir *= -1;
      let cz = ISLAND.cz;
      while (cz < 15 && sandY(crab.x, cz) > 0.15) cz += 0.1;
      crab.g.position.set(crab.x, Math.max(0.02, sandY(crab.x, cz)), cz);
      crab.g.rotation.y = Math.sin(t * 20) * 0.08;
      const flag = scene.userData.flag; if (flag) flag.rotation.y = Math.sin(t * 3) * 0.25;
    }
    for (const s of scene.children) {
      if (s.isSprite && s.userData.drift) {
        s.userData.angle += s.userData.drift * dt;
        s.position.x = Math.cos(s.userData.angle) * s.userData.dist; s.position.z = Math.sin(s.userData.angle) * s.userData.dist;
      }
    }
    sky.position.copy(camera.position);

    if (audio.on) {
      audio.tick(dt);
      surfTimer -= dt;
      if (surfTimer <= 0) {
        surfTimer = 0.5;
        const k = Math.hypot(camera.position.x - ISLAND.cx, (camera.position.z - ISLAND.cz) * ISLAND.squash) / ISLAND.r;
        audio.setSurf(THREE.MathUtils.clamp(1 - Math.abs(k - 0.72) * 3, 0, 1));
      }
    }

    renderer.render(scene, camera);
  }

  // The browser's Back button can restore this page just as it was left,
  // mid-departure; let the hatch work again.
  on(window, 'pageshow', e => { if (e.persisted) { leaving = false; hint.hidden = true; } });
  on(document, 'visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (!raf) { clock.getDelta(); frame(); }
  });
  frame();

  // ?debug exposes the scene for poking at from the console.
  if (new URLSearchParams(location.search).has('debug')) window.__island = { scene, camera, player, openBook, closeBook, sitDown };

  return function stop() {
    mouse.unlock();
    ac.abort();
    cancelAnimationFrame(raf);
    clearTimeout(hintTimer);
    timers.forEach(clearTimeout);
    audio.close();
    scene.traverse(o => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach(m => { m.map?.dispose(); m.dispose(); });
    });
    Object.values(tex).forEach(t => t.dispose());
    disposables.forEach(d => d.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
    root.innerHTML = '';
  };
}
