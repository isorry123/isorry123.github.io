/* The Squeezebox: a small walkable Irish pub for /media/.
   Built in three.js. A bar with stools and taps, booths along one wall, tables
   and chairs, a fireplace, and a stage whose big screen plays a YouTube video.
   Three framed photos on the booth wall are picked at random from
   /assets/images/ each visit, and there's a piano accordion on one of the
   tables that plays a little jig.

   The video is a real YouTube player (an iframe placed in 3D with
   CSS3DRenderer, showing through a hole in the WebGL canvas), so it always
   faces the room from the back of the stage. Browsers only allow autoplay when
   muted, so it starts muted and the HUD has an unmute button.

   Usage: startPub({ root, videoId, playlistId, onExit }) -> returns a stop() function.
   With playlistId the stage plays the whole playlist in order and loops it. */

import * as THREE from 'three';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';
import { pointerLook } from '/archive/assets/pointer-look.js';
import { createCrowd, GREETINGS } from '/archive/assets/people.js';

const EYE = 1.6;
const SERIF = 'Georgia, "Times New Roman", serif';
const IMAGE_DIR = '/archive/assets/images/';
// Used when the GitHub listing can't be reached (offline, rate-limited).
const FALLBACK_IMAGES = ['IMG_6860.jpeg', 'whatisdigitalgarden.jpg', 'me.webp'];
const IMAGE_RE = /\.(jpe?g|png|webp|gif|avif)$/i;

/* Room layout, metres. North (-z) is the stage, south (+z) the door. */
const ROOM = { minX: -7, maxX: 7, minZ: -10, maxZ: 9, h: 3.4 };
const STAGE = { minX: -4, maxX: 4, minZ: -10, maxZ: -7.4, h: 0.45 };
const SCREEN = { w: 4.6, h: 2.5875, y: 1.8, z: ROOM.minZ + 0.08 };
const BOOTHS = [-4.2, -0.6, 3.0];
const TABLES = [[-2.6, -3.6], [1.0, -3.6], [-2.6, 0.8], [1.0, 0.8], [-1.6, 5.2]];
const ACCORDION_TABLE = 1;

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
    g.strokeStyle = `rgba(0,0,0,${rnd(0.06, 0.2)})`;
    g.lineWidth = rnd(0.6, 2);
    g.beginPath();
    const yy = y + rnd(0, h);
    g.moveTo(x, yy);
    for (let xx = x; xx <= x + w; xx += 16) g.lineTo(xx, yy + Math.sin(xx * 0.03 + i) * rnd(0.5, 2.5));
    g.stroke();
  }
}

function floorTexture() {
  const c = canvas(512, 512), g = c.getContext('2d');
  g.fillStyle = '#3a2414'; g.fillRect(0, 0, 512, 512);
  const n = 6, pw = 512 / n;
  for (let i = 0; i < n; i++) {
    // Planks run north-south in staggered lengths; draw each column, wrapping.
    let y = -rnd(0, 300);
    while (y < 512) {
      const l = 260 + rnd(0, 140);
      const tone = Math.floor(rnd(52, 78));
      grain(g, i * pw, y, pw, l, `rgb(${tone + 22},${tone - 6},${tone - 28})`, 0);
      for (let k = 0; k < 9; k++) { // grain along the plank
        g.strokeStyle = `rgba(0,0,0,${rnd(0.05, 0.18)})`; g.lineWidth = rnd(0.6, 1.8);
        const x = i * pw + rnd(4, pw - 4);
        g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + rnd(-6, 6), y + l / 3, x + rnd(-6, 6), y + 2 * l / 3, x + rnd(-3, 3), y + l); g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(i * pw, y, pw, 2);
      y += l;
    }
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(i * pw, 0, 2, 512);
  }
  return texture(c, 4, 5);
}

function woodTexture(base = '#5a3520') {
  const c = canvas(256, 256), g = c.getContext('2d');
  grain(g, 0, 0, 256, 256, base, 28);
  return texture(c);
}

function upperWallTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#173525'; g.fillRect(0, 0, 256, 256);
  // Faint damask-ish stripes.
  for (let x = 0; x < 256; x += 32) {
    g.fillStyle = 'rgba(200,170,90,0.05)'; g.fillRect(x, 0, 14, 256);
    for (let y = 8; y < 256; y += 32) {
      g.fillStyle = 'rgba(200,170,90,0.08)';
      g.beginPath(); g.ellipse(x + 23, y, 5, 9, 0, 0, Math.PI * 2); g.fill();
    }
  }
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${rnd(0, 0.12)})`; g.fillRect(rnd(0, 256), rnd(0, 256), 2, 2); }
  return texture(c, 6, 1);
}

function wainscotTexture() {
  const c = canvas(256, 128), g = c.getContext('2d');
  grain(g, 0, 0, 256, 128, '#3b2213', 20);
  // Two raised panels per tile.
  for (const x of [12, 140]) {
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x, 16, 104, 96);
    grain(g, x + 4, 20, 96, 88, '#4a2c19', 8);
    g.strokeStyle = 'rgba(255,210,150,0.12)'; g.lineWidth = 2; g.strokeRect(x + 4, 20, 96, 88);
  }
  return texture(c, 8, 1);
}

function signTexture() {
  const c = canvas(1024, 192), g = c.getContext('2d');
  g.fillStyle = '#0e2a1b'; g.fillRect(0, 0, 1024, 192);
  g.strokeStyle = '#c9a24a'; g.lineWidth = 8; g.strokeRect(10, 10, 1004, 172);
  g.lineWidth = 2; g.strokeRect(24, 24, 976, 144);
  g.font = `bold 96px ${SERIF}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const grad = g.createLinearGradient(0, 40, 0, 150);
  grad.addColorStop(0, '#fbe7a1'); grad.addColorStop(0.5, '#d4a640'); grad.addColorStop(1, '#8a6420');
  g.fillStyle = grad;
  g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 6; g.shadowOffsetY = 3;
  g.fillText('THE SQUEEZEBOX', 512, 100);
  g.shadowColor = 'transparent';
  g.font = `italic 24px ${SERIF}`; g.fillStyle = '#c9a24a';
  g.fillText('~ est. in the garden ~', 512, 160);
  return texture(c);
}

function chalkTexture() {
  const c = canvas(512, 640), g = c.getContext('2d');
  grain(g, 0, 0, 512, 640, '#4a2c19', 20);
  g.fillStyle = '#1d211f'; g.fillRect(28, 28, 456, 584);
  for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(255,255,255,${rnd(0, 0.04)})`; g.fillRect(rnd(28, 484), rnd(28, 612), rnd(2, 30), 1); }
  g.textAlign = 'center'; g.fillStyle = '#f2efe6';
  g.font = `bold 58px ${SERIF}`; g.fillText('TONIGHT', 256, 110);
  g.font = `italic 38px ${SERIF}`; g.fillText('live trad session', 256, 180);
  g.fillText('on the stage', 256, 226);
  g.fillStyle = '#f4d26b'; g.font = `32px ${SERIF}`; g.fillText('☘  ☘  ☘', 256, 290);
  g.fillStyle = '#f2efe6'; g.font = `bold 34px ${SERIF}`;
  ['PINTS', 'CRISPS', 'STEW OF THE DAY', 'TUNES'].forEach((t, i) => g.fillText(t, 256, 370 + i * 56));
  g.font = `italic 24px ${SERIF}`; g.fillStyle = '#b8e3c0';
  g.fillText('mind the accordion on table two', 256, 590);
  return texture(c);
}

function curtainTexture() {
  const c = canvas(256, 64), g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 256, 0);
  for (let i = 0; i <= 10; i++) {
    grad.addColorStop(i / 10, i % 2 ? '#3d0609' : '#8e1520');
  }
  g.fillStyle = grad; g.fillRect(0, 0, 256, 64);
  return texture(c);
}

/* Clockwise from the right-hand side (where 6 sits on a real board). */
const DART_ORDER = [6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5, 20, 1, 18, 4, 13];
// Ring radii in texture pixels at 256 = the board's edge (the scoring maths uses the same numbers).
const DART_RINGS = { bull: 12, outerBull: 24, trebleIn: 120, trebleOut: 136, doubleIn: 200, doubleOut: 220, edge: 256 };
function dartboardTexture() {
  const c = canvas(512, 512), g = c.getContext('2d'), cx = 256, R = DART_RINGS;
  g.fillStyle = '#111'; g.beginPath(); g.arc(cx, cx, 256, 0, Math.PI * 2); g.fill();
  const rings = [[R.doubleOut, true], [R.doubleIn, false], [R.trebleOut, true], [R.trebleIn, false]];
  for (let s = 0; s < 20; s++) {
    const a0 = (s / 20) * Math.PI * 2 - Math.PI / 20, a1 = a0 + Math.PI / 10;
    for (const [r, dbl] of rings) {
      g.fillStyle = dbl ? (s % 2 ? '#1d7a3a' : '#b3202a') : (s % 2 ? '#e8dcc0' : '#151515');
      g.beginPath(); g.moveTo(cx, cx); g.arc(cx, cx, r, a0, a1); g.closePath(); g.fill();
    }
  }
  g.fillStyle = '#1d7a3a'; g.beginPath(); g.arc(cx, cx, R.outerBull, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#b3202a'; g.beginPath(); g.arc(cx, cx, R.bull, 0, Math.PI * 2); g.fill();
  // The wire: spokes and rings.
  g.strokeStyle = 'rgba(210,210,210,0.75)'; g.lineWidth = 1.5;
  for (let s = 0; s < 20; s++) {
    const a = (s / 20) * Math.PI * 2 - Math.PI / 20;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * R.outerBull, cx + Math.sin(a) * R.outerBull);
    g.lineTo(cx + Math.cos(a) * R.doubleOut, cx + Math.sin(a) * R.doubleOut); g.stroke();
  }
  for (const r of [R.bull, R.outerBull, R.trebleIn, R.trebleOut, R.doubleIn, R.doubleOut]) { g.beginPath(); g.arc(cx, cx, r, 0, Math.PI * 2); g.stroke(); }
  // Numbers round the outside.
  g.fillStyle = '#f2efe6'; g.font = 'bold 26px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  DART_ORDER.forEach((n, s) => { const a = (s / 20) * Math.PI * 2; g.fillText(String(n), cx + Math.cos(a) * 238, cx + Math.sin(a) * 238); });
  return texture(c);
}

/* What a dart scores at (u, v) metres from the bull (u to your right, v up). */
function dartScore(u, v, radius) {
  const R = DART_RINGS, r = Math.hypot(u, v) / radius * R.edge;
  if (r <= R.bull) return { pts: 50, label: 'BULLSEYE!' };
  if (r <= R.outerBull) return { pts: 25, label: 'Outer bull' };
  if (r > R.edge) return { pts: 0, label: 'Off the board' };
  if (r > R.doubleOut) return { pts: 0, label: 'Just outside the double' };
  const n = DART_ORDER[((Math.round(Math.atan2(-v, u) / (Math.PI / 10)) % 20) + 20) % 20];
  if (r > R.doubleIn) return { pts: n * 2, label: `Double ${n}` };
  if (r > R.trebleIn && r <= R.trebleOut) return { pts: n * 3, label: n === 20 ? 'TREBLE 20!' : `Treble ${n}` };
  return { pts: n, label: String(n) };
}

function doorTexture() {
  const c = canvas(256, 512), g = c.getContext('2d');
  grain(g, 0, 0, 256, 512, '#2c4a2f', 24);
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.fillRect(28, 40, 200, 180); g.fillRect(28, 260, 200, 210);
  // Leaded glass in the top panel.
  g.fillStyle = '#d9b45a'; g.fillRect(40, 52, 176, 156);
  g.strokeStyle = '#1b1b1b'; g.lineWidth = 4;
  for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(40 + i * 35, 52); g.lineTo(40 + i * 35, 208); g.stroke(); }
  for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(40, 52 + i * 39); g.lineTo(216, 52 + i * 39); g.stroke(); }
  g.fillStyle = '#c9a24a'; g.beginPath(); g.arc(205, 300, 10, 0, Math.PI * 2); g.fill();
  return texture(c);
}

function exitTexture() {
  const c = canvas(256, 64), g = c.getContext('2d');
  g.fillStyle = '#0e2a1b'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#f4d26b'; g.font = `bold 30px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('⚓ TO THE SUB', 128, 34);
  return texture(c);
}

function grilleTexture() {
  const c = canvas(128, 128), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 128, 128);
  gr.addColorStop(0, '#f1f1f1'); gr.addColorStop(0.5, '#9a9a9a'); gr.addColorStop(1, '#e0e0e0');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#1a1a1a';
  for (let y = 10; y < 120; y += 12) for (let x = 10; x < 120; x += 18) g.fillRect(x + (y % 24 ? 9 : 0), y, 10, 4);
  return texture(c);
}

function placeholderScreenTexture() {
  const c = canvas(640, 360), g = c.getContext('2d');
  g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, 640, 360);
  g.fillStyle = '#f4d26b'; g.textAlign = 'center'; g.font = `bold 40px ${SERIF}`;
  g.fillText('THE SQUEEZEBOX STAGE', 320, 170);
  g.font = `italic 24px ${SERIF}`; g.fillStyle = '#ccc'; g.fillText('no video tonight', 320, 215);
  return texture(c);
}

/* -------------------------------------------------------------------------
   The accordion's voice: three slightly detuned reeds (a "wet" musette tone)
   for the right hand, and oom-pah bass and chords for the left.
   ------------------------------------------------------------------------- */
const N = { D2: 73.42, G2: 98.0, A2: 110.0, D4: 293.66, E4: 329.63, Fs4: 369.99, G4: 392.0, A4: 440.0, B4: 493.88, Cs5: 554.37, D5: 587.33, E5: 659.25, Fs5: 739.99 };
// A little jig in D, 6/8. Each bar is six eighth notes; null holds the note before.
const JIG = [
  ['A4', 'Fs4', 'A4', 'D5', 'A4', 'Fs4'], ['G4', 'B4', 'G4', 'E4', 'G4', 'B4'],
  ['A4', 'Fs4', 'A4', 'D5', 'Cs5', 'D5'], ['E5', 'Cs5', 'A4', 'D5', null, null],
  ['Fs5', 'E5', 'D5', 'E5', 'Cs5', 'A4'], ['B4', 'G4', 'B4', 'A4', 'Fs4', 'D4'],
  ['E4', 'Fs4', 'G4', 'A4', 'B4', 'Cs5'], ['D5', 'A4', 'Fs4', 'D4', null, null],
];
const CHORDS = [['D2', [293.66, 369.99, 440]], ['G2', [293.66, 392, 493.88]], ['D2', [293.66, 369.99, 440]], ['A2', [277.18, 329.63, 440]],
  ['D2', [293.66, 369.99, 440]], ['G2', [293.66, 392, 493.88]], ['A2', [277.18, 329.63, 440]], ['D2', [293.66, 369.99, 440]]];

class Squeezebox {
  constructor() { this.ctx = null; this.until = 0; }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.out = this.ctx.createGain(); this.out.gain.value = 0.5;
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 0.7;
      this.out.connect(lp).connect(this.ctx.destination);
    }
    this.ctx.resume();
    return true;
  }
  reed(freq, t, dur, vol, detunes = [-9, 0, 11]) {
    const c = this.ctx;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.setValueAtTime(vol * 0.85, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.out);
    for (const d of detunes) {
      const o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.value = freq; o.detune.value = d;
      o.connect(g); o.start(t); o.stop(t + dur + 0.05);
    }
  }
  /* Plays the jig; returns its length in seconds. */
  play() {
    if (!this.ensure()) return 0;
    const c = this.ctx, e = 0.155, start = c.currentTime + 0.05;
    if (c.currentTime < this.until) return this.until - c.currentTime;
    JIG.forEach((bar, b) => {
      bar.forEach((n, i) => {
        if (!n) return;
        let len = 1; while (bar[i + len] === null) len++;
        this.reed(N[n], start + (b * 6 + i) * e, len * e * 0.95, 0.07);
      });
      const [bass, chord] = CHORDS[b];
      const t0 = start + b * 6 * e;
      this.reed(N[bass], t0, e * 1.6, 0.11, [0, 6]);
      this.reed(N[bass] * 1.5, t0 + 3 * e, e * 1.2, 0.07, [0, 6]);
      chord.forEach(f => { this.reed(f / 2, t0 + 1.5 * e, e * 0.9, 0.025, [0]); this.reed(f / 2, t0 + 4.5 * e, e * 0.9, 0.025, [0]); });
    });
    const dur = JIG.length * 6 * e + 0.3;
    this.until = c.currentTime + dur;
    return dur;
  }
  close() { this.ctx?.close(); this.ctx = null; }
}

/* -------------------------------------------------------------------------
   Pick three photos from the assets folder. GitHub Pages can't list a folder,
   so ask the GitHub API for its contents and fall back to a known list.
   ------------------------------------------------------------------------- */
async function listImages() {
  try {
    const res = await fetch('https://api.github.com/repos/isorry123/isorry123.github.io/git/trees/HEAD?recursive=1', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    const files = data.tree
      .filter(f => f.type === 'blob' && f.path.startsWith('archive/assets/images/') && IMAGE_RE.test(f.path) && (f.size ?? 1) > 100)
      .map(f => '/' + f.path);
    if (files.length) return files;
  } catch (err) { /* offline or rate-limited: use the list below */ }
  return FALLBACK_IMAGES.map(f => IMAGE_DIR + f);
}

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function loadTexture(loader, src) {
  return new Promise(resolve => loader.load(src, t => { t.colorSpace = THREE.SRGBColorSpace; resolve(t); }, undefined, () => resolve(null)));
}

/* -------------------------------------------------------------------------
   The pub
   ------------------------------------------------------------------------- */
export function startPub({ root, videoId, playlistId, onExit }) {
  const hasVideo = !!(videoId || playlistId);
  const ac = new AbortController();
  const on = (el, ev, fn, opt = {}) => el.addEventListener(ev, fn, { ...opt, signal: ac.signal });
  const touchFirst = matchMedia('(pointer: coarse)').matches;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box = new Squeezebox();
  const disposables = [];

  root.innerHTML = `
    <div class="pub-css"></div>
    <canvas class="pub-canvas" aria-label="3D Irish pub. A stage with a video screen, a bar, booths with framed photos, and an accordion on a table."></canvas>
    <div class="pub-hud">
      <div class="pub-top">
        <button type="button" class="pub-btn" data-act="exit">&#9875; To the sub</button>
        <span class="pub-title">THE SQUEEZEBOX</span>
        <span class="pub-top-right">
          ${hasVideo ? `<button type="button" class="pub-btn" data-act="playpause" aria-label="Pause the stage video">&#10074;&#10074;</button>
          ${playlistId ? `<button type="button" class="pub-btn" data-act="next" aria-label="Next song" title="Next song (N)">&#9197; ${touchFirst ? 'Next' : 'Next song <kbd>N</kbd>'}</button>` : ''}
          <button type="button" class="pub-btn" data-act="mute" aria-pressed="false">&#128263; Unmute stage</button>` : ''}
        </span>
      </div>
      <div class="pub-help">${touchFirst
        ? 'Left thumb to walk &middot; right thumb to look &middot; tap things'
        : `WASD to walk &middot; mouse to look &middot; click or E to use &middot; M mutes the stage${playlistId ? ' &middot; N skips a song' : ''} &middot; Esc frees the mouse`}</div>
      <div class="pub-hint" hidden></div>
      <div class="pub-crosshair" hidden></div>
      <div class="pub-resume" hidden><b>Click to walk in</b><span>WASD to walk &middot; mouse to look &middot; the front door goes back to the sub</span></div>
      <div class="pub-photo" hidden role="dialog" aria-label="Photo">
        <figure><img alt="" /><figcaption></figcaption></figure>
        <button type="button" class="pub-btn" data-act="closephoto">Back to the pub</button>
      </div>
      <div class="pub-stick" hidden><div class="pub-knob"></div></div>
      <div class="pub-darts" hidden aria-live="polite">
        <div class="pub-darts-head"><b>DARTS</b><span data-darts="round"></span></div>
        <div class="pub-darts-throws" data-darts="throws"></div>
        <div class="pub-darts-call" data-darts="call"></div>
        <div class="pub-darts-total"><span>Score <b data-darts="total">0</b></span><span>Best <b data-darts="best">&ndash;</b></span></div>
        <div class="pub-darts-help">${touchFirst ? 'Drag to aim &middot; let go to throw' : 'Mouse to aim &middot; click or Space to throw &middot; E or Esc to step away'}</div>
        <button type="button" class="pub-btn" data-act="leavedarts">Step away from the board</button>
      </div>
    </div>`;
  const $ = s => root.querySelector(s);
  const cv = $('.pub-canvas'), hint = $('.pub-hint'), help = $('.pub-help');
  const crosshair = $('.pub-crosshair'), resumeEl = $('.pub-resume'), photoEl = $('.pub-photo');
  const stickEl = $('.pub-stick'), knob = $('.pub-knob');
  const muteBtn = $('[data-act="mute"]'), ppBtn = $('[data-act="playpause"]');
  setTimeout(() => help.classList.add('fade'), 7000);

  /* ---- Renderers: WebGL on top, the YouTube iframe (CSS3D) underneath. ---- */
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !touchFirst, alpha: true, powerPreference: 'high-performance' });
  } catch (err) {
    $('.pub-hud').insertAdjacentHTML('beforeend', '<p class="pub-nogl">This browser could not start WebGL, so the pub can\'t open.</p>');
    on(root, 'click', e => { if (e.target.closest('[data-act="exit"]')) onExit(); });
    return () => { ac.abort(); root.innerHTML = ''; };
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, touchFirst ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const cssRenderer = new CSS3DRenderer({ element: $('.pub-css') });
  const cssScene = new THREE.Scene();

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x1a0f08, 0.028);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 60);

  /* ---- Materials ---- */
  const tex = {
    floor: floorTexture(), wood: woodTexture('#5a3520'), dark: woodTexture('#2e1a0e'), light: woodTexture('#7a4a2a'),
    upper: upperWallTexture(), wains: wainscotTexture(),
  };
  const M = {
    floor: new THREE.MeshStandardMaterial({ map: tex.floor, roughness: 0.75 }),
    wood: new THREE.MeshStandardMaterial({ map: tex.wood, roughness: 0.6 }),
    dark: new THREE.MeshStandardMaterial({ map: tex.dark, roughness: 0.45 }),
    light: new THREE.MeshStandardMaterial({ map: tex.light, roughness: 0.5 }),
    upper: new THREE.MeshStandardMaterial({ map: tex.upper, roughness: 0.9 }),
    wains: new THREE.MeshStandardMaterial({ map: tex.wains, roughness: 0.6 }),
    ceiling: new THREE.MeshStandardMaterial({ color: 0x1c120b, roughness: 1 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x5b1414, roughness: 0.45 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.85, roughness: 0.3 }),
    black: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x6b6259, roughness: 0.95 }),
    stout: new THREE.MeshStandardMaterial({ color: 0x140a05, roughness: 0.15 }),
    head: new THREE.MeshStandardMaterial({ color: 0xf1e4c4, roughness: 0.8 }),
    mirror: new THREE.MeshStandardMaterial({ color: 0x3a3530, metalness: 0.8, roughness: 0.18 }),
    bulb: new THREE.MeshBasicMaterial({ color: 0xffd08a }),
    curtain: new THREE.MeshStandardMaterial({ map: curtainTexture(), roughness: 0.85, side: THREE.DoubleSide }),
  };

  /* ---- Helpers ---- */
  const obstacles = [];
  function block(minX, maxX, minZ, maxZ) { obstacles.push({ minX, maxX, minZ, maxZ }); }
  function addBox(w, h, d, mat, x, y, z, parent = scene) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); parent.add(m); return m;
  }
  function addCyl(rt, rb, h, mat, x, y, z, parent = scene, seg = 16) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z); parent.add(m); return m;
  }
  function addPlane(w, h, mat, x, y, z, ry = 0, parent = scene) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return m;
  }
  function pint(x, y, z, parent = scene) {
    addCyl(0.04, 0.032, 0.13, M.stout, x, y + 0.065, z, parent, 12);
    addCyl(0.041, 0.04, 0.025, M.head, x, y + 0.14, z, parent, 12);
  }

  /* ---- Shell: floor, walls, ceiling, beams ---- */
  const W = ROOM.maxX - ROOM.minX, D = ROOM.maxZ - ROOM.minZ, CZ = (ROOM.maxZ + ROOM.minZ) / 2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M.floor);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, CZ); scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M.ceiling);
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, ROOM.h, CZ); scene.add(ceil);
  for (let z = ROOM.minZ + 1.5; z < ROOM.maxZ; z += 2.2) addBox(W, 0.22, 0.2, M.dark, 0, ROOM.h - 0.11, z);
  const WAINS = 1.15;
  for (const [len, x, z, ry] of [[W, 0, ROOM.minZ, 0], [W, 0, ROOM.maxZ, Math.PI], [D, ROOM.minX, CZ, Math.PI / 2], [D, ROOM.maxX, CZ, -Math.PI / 2]]) {
    addPlane(len, ROOM.h - WAINS, M.upper, x, WAINS + (ROOM.h - WAINS) / 2, z, ry);
    addPlane(len, WAINS, M.wains, x, WAINS / 2, z, ry);
    // Dado rail along the top of the panelling.
    const rail = addBox(len, 0.06, 0.05, M.dark, x, WAINS, z, scene);
    rail.rotation.y = ry;
  }

  /* ---- Lights ---- */
  scene.add(new THREE.HemisphereLight(0xffd9a8, 0x2a1508, 0.8));
  const warm = 0xffb866;
  const pendants = [];
  function pendant(x, z, withLight, y = 2.32) {
    addCyl(0.006, 0.006, ROOM.h - y, M.black, x, (ROOM.h + y) / 2, z, scene, 4);
    addCyl(0.06, 0.2, 0.16, M.brass, x, y, z, scene, 16);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), M.bulb);
    bulb.position.set(x, y - 0.1, z); scene.add(bulb);
    if (withLight) {
      const l = new THREE.PointLight(warm, 5, 6.5, 1.6);
      l.position.set(x, 2.1, z); scene.add(l); pendants.push(l);
    }
  }

  /* ---- Stage ---- */
  const stageCX = (STAGE.minX + STAGE.maxX) / 2, stageCZ = (STAGE.minZ + STAGE.maxZ) / 2;
  addBox(STAGE.maxX - STAGE.minX, STAGE.h, STAGE.maxZ - STAGE.minZ, M.light, stageCX, STAGE.h / 2, stageCZ);
  addBox(STAGE.maxX - STAGE.minX + 0.02, 0.05, 0.08, M.brass, stageCX, STAGE.h - 0.02, STAGE.maxZ);
  block(STAGE.minX, STAGE.maxX, STAGE.minZ, STAGE.maxZ);
  // Curtains either side of the screen and a valance across the top.
  for (const side of [-1, 1]) {
    const cur = addPlane(1.5, ROOM.h - STAGE.h, M.curtain, side * 3.3, STAGE.h + (ROOM.h - STAGE.h) / 2, ROOM.minZ + 0.25);
    cur.scale.x = 1;
  }
  addPlane(8, 0.3, M.curtain, 0, ROOM.h - 0.15, ROOM.minZ + 0.3);
  // Screen frame, and the screen itself.
  addBox(SCREEN.w + 0.16, SCREEN.h + 0.16, 0.06, M.black, 0, SCREEN.y, ROOM.minZ + 0.03);
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), hasVideo
    ? new THREE.MeshBasicMaterial({ color: 0x000000, opacity: 0, blending: THREE.NoBlending, side: THREE.DoubleSide })
    : new THREE.MeshBasicMaterial({ map: placeholderScreenTexture() }));
  screenMesh.position.set(0, SCREEN.y, SCREEN.z);
  screenMesh.userData.screen = true;
  scene.add(screenMesh);
  // Mic stand, a stool and an amp.
  addCyl(0.12, 0.14, 0.03, M.black, -0.9, STAGE.h + 0.015, -8.1);
  addCyl(0.012, 0.012, 1.35, M.brass, -0.9, STAGE.h + 0.68, -8.1, scene, 8);
  const mic = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), M.black); mic.position.set(-0.9, STAGE.h + 1.38, -8.06); scene.add(mic);
  addCyl(0.17, 0.17, 0.05, M.leather, 0.6, STAGE.h + 0.65, -8.5);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2, leg = addCyl(0.015, 0.015, 0.65, M.black, 0.6 + Math.cos(a) * 0.12, STAGE.h + 0.32, -8.5 + Math.sin(a) * 0.12, scene, 6);
    leg.rotation.z = Math.cos(a) * 0.15; leg.rotation.x = -Math.sin(a) * 0.15;
  }
  addBox(0.6, 0.5, 0.35, M.black, 2.9, STAGE.h + 0.25, -9.2);
  addBox(0.5, 0.36, 0.01, new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 1 }), 2.9, STAGE.h + 0.27, -9.02);
  const spot = new THREE.SpotLight(0xffe2b0, 30, 12, 0.6, 0.6, 1.4);
  spot.position.set(0, ROOM.h - 0.1, -5.2); spot.target.position.set(0, STAGE.h, -8.6);
  scene.add(spot, spot.target);
  addCyl(0.08, 0.12, 0.25, M.black, 0, ROOM.h - 0.15, -5.2, scene, 10);

  /* ---- Bar (east wall) ---- */
  const BAR = { minX: 4.6, maxX: 5.4, minZ: -5, maxZ: 4, h: 1.05 };
  const barCZ = (BAR.minZ + BAR.maxZ) / 2, barLen = BAR.maxZ - BAR.minZ;
  addBox(BAR.maxX - BAR.minX, BAR.h, barLen, M.wood, (BAR.minX + BAR.maxX) / 2, BAR.h / 2, barCZ);
  // Raised panels on the bar front.
  for (let z = BAR.minZ + 0.6; z < BAR.maxZ; z += 1.1) addBox(0.03, 0.6, 0.85, M.dark, BAR.minX - 0.015, 0.55, z);
  addBox(1.0, 0.06, barLen + 0.2, M.dark, 5.0, BAR.h + 0.03, barCZ);
  const rail = addCyl(0.025, 0.025, barLen, M.brass, BAR.minX - 0.18, 0.18, barCZ, scene, 10); rail.rotation.x = Math.PI / 2;
  block(BAR.minX, ROOM.maxX, BAR.minZ, BAR.maxZ);
  // Taps.
  for (let i = 0; i < 4; i++) {
    const z = -1.2 + i * 0.7;
    addCyl(0.035, 0.035, 0.3, M.brass, 5.05, BAR.h + 0.21, z, scene, 10);
    addBox(0.03, 0.16, 0.05, i % 2 ? M.black : M.leather, 4.98, BAR.h + 0.42, z);
  }
  [[4.85, -3.6], [4.8, -3.3], [4.85, 0.9], [4.9, 2.6], [4.82, 2.9]].forEach(([x, z]) => pint(x, BAR.h + 0.06, z));
  // Back bar: mirror, shelves, bottles.
  addPlane(7.2, 1.3, M.mirror, ROOM.maxX - 0.02, 1.85, -0.5, -Math.PI / 2);
  const bottleCols = [0x5a3a12, 0x2f5a2a, 0x9a6a22, 0xcfd8d0, 0x6a1a1a, 0x3a2a14];
  const bottleMats = bottleCols.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88, emissive: c, emissiveIntensity: 0.15 }));
  for (const y of [1.25, 1.75, 2.25]) {
    addBox(0.36, 0.04, 7.2, M.dark, ROOM.maxX - 0.2, y, -0.5);
    for (let z = -3.9; z < 2.9; z += rnd(0.14, 0.22)) {
      if (Math.random() < 0.12) continue;
      const mat = bottleMats[Math.floor(Math.random() * bottleMats.length)];
      const h = rnd(0.22, 0.3);
      addCyl(0.035, 0.035, h, mat, ROOM.maxX - 0.2, y + 0.02 + h / 2, z, scene, 8);
      addCyl(0.012, 0.02, 0.08, mat, ROOM.maxX - 0.2, y + 0.06 + h, z, scene, 6);
    }
  }
  const sign = addPlane(3.6, 0.68, new THREE.MeshBasicMaterial({ map: signTexture() }), ROOM.maxX - 0.03, 2.85, -0.5, -Math.PI / 2);
  sign.userData.sign = true;
  const barLight = new THREE.PointLight(0xffc27a, 4, 7, 1.5);
  barLight.position.set(6.2, 2.5, -0.5); scene.add(barLight);
  // Stools.
  for (let z = BAR.minZ + 0.6; z < BAR.maxZ - 0.3; z += 1.1) {
    addCyl(0.19, 0.19, 0.07, M.leather, 4.05, 0.78, z);
    addCyl(0.025, 0.04, 0.75, M.brass, 4.05, 0.38, z, scene, 8);
    addCyl(0.17, 0.17, 0.02, M.brass, 4.05, 0.02, z);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.01, 6, 20), M.brass);
    ring.rotation.x = Math.PI / 2; ring.position.set(4.05, 0.3, z); scene.add(ring);
    block(4.05 - 0.18, 4.05 + 0.18, z - 0.18, z + 0.18);
  }

  /* ---- Booths (west wall), each with a framed photo above ---- */
  const frameSlots = [];
  for (const zc of BOOTHS) {
    // Table.
    addBox(1.2, 0.05, 0.8, M.light, ROOM.minX + 0.65, 0.76, zc);
    addCyl(0.05, 0.05, 0.74, M.black, ROOM.minX + 0.75, 0.37, zc, scene, 8);
    addBox(0.5, 0.03, 0.4, M.black, ROOM.minX + 0.75, 0.015, zc);
    // Benches facing each other.
    for (const s of [-1, 1]) {
      const zs = zc + s * 0.85;
      addBox(1.35, 0.42, 0.5, M.dark, ROOM.minX + 0.675, 0.21, zs);
      addBox(1.35, 0.1, 0.5, M.leather, ROOM.minX + 0.675, 0.47, zs);
      const zb = zc + s * 1.15;
      addBox(1.35, 1.38, 0.1, M.dark, ROOM.minX + 0.675, 0.69, zb);
      addBox(1.3, 0.75, 0.06, M.leather, ROOM.minX + 0.675, 0.88, zb - s * 0.07);
      addBox(1.4, 0.06, 0.16, M.dark, ROOM.minX + 0.7, 1.4, zb);
    }
    block(ROOM.minX, ROOM.minX + 1.35, zc - 1.2, zc + 1.2);
    // A brass picture light above the frame.
    addBox(0.04, 0.04, 0.5, M.brass, ROOM.minX + 0.1, 2.97, zc);
    addBox(0.08, 0.025, 0.46, M.bulb, ROOM.minX + 0.14, 2.945, zc);
    pint(ROOM.minX + 0.5, 0.785, zc - 0.2); pint(ROOM.minX + 0.85, 0.785, zc + 0.22);
    frameSlots.push(new THREE.Vector3(ROOM.minX + 0.02, 2.3, zc));
  }
  const boothLight = new THREE.PointLight(warm, 6, 10, 1.3);
  boothLight.position.set(ROOM.minX + 1.4, 2.2, -0.6); scene.add(boothLight);

  /* ---- Tables and chairs ---- */
  const chairGeo = {
    seat: new THREE.BoxGeometry(0.42, 0.05, 0.42), leg: new THREE.BoxGeometry(0.035, 0.45, 0.035),
    back: new THREE.BoxGeometry(0.42, 0.5, 0.04), slat: new THREE.BoxGeometry(0.035, 0.42, 0.03),
  };
  function chair(x, z, faceAngle) {
    const g = new THREE.Group();
    const seat = new THREE.Mesh(chairGeo.seat, M.wood); seat.position.y = 0.46; g.add(seat);
    for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
      const leg = new THREE.Mesh(chairGeo.leg, M.dark); leg.position.set(lx, 0.225, lz); g.add(leg);
    }
    for (const sx of [-0.18, -0.06, 0.06, 0.18]) {
      const slat = new THREE.Mesh(chairGeo.slat, M.dark); slat.position.set(sx, 0.69, 0.2); g.add(slat);
    }
    const top = new THREE.Mesh(chairGeo.back, M.wood); top.scale.y = 0.16; top.position.set(0, 0.92, 0.2); g.add(top);
    g.position.set(x, 0, z); g.rotation.y = faceAngle; scene.add(g);
    block(x - 0.22, x + 0.22, z - 0.22, z + 0.22);
  }
  const tableTops = [];
  TABLES.forEach(([x, z], i) => {
    const top = addCyl(0.48, 0.48, 0.05, M.light, x, 0.76, z, scene, 28);
    tableTops.push(top);
    addCyl(0.05, 0.05, 0.72, M.black, x, 0.38, z, scene, 8);
    addCyl(0.24, 0.26, 0.03, M.black, x, 0.015, z, scene, 16);
    block(x - 0.48, x + 0.48, z - 0.48, z + 0.48);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      chair(x + Math.sin(a) * 0.8, z + Math.cos(a) * 0.8, a);
    }
    if (i !== ACCORDION_TABLE) { pint(x + 0.15, 0.785, z - 0.1); if (i % 2) pint(x - 0.18, 0.785, z + 0.12); }
    pendant(x, z, i < 4);
  });

  /* ---- Fireplace, dartboard, chalkboard, door (south wall) ---- */
  const FX = -4.4, SZ = ROOM.maxZ;
  // Stone surround with a real opening for the fire.
  addBox(0.5, 1.4, 0.45, M.stone, FX - 0.75, 0.7, SZ - 0.22);
  addBox(0.5, 1.4, 0.45, M.stone, FX + 0.75, 0.7, SZ - 0.22);
  addBox(1.0, 0.6, 0.45, M.stone, FX, 1.1, SZ - 0.22);
  addBox(1.0, 0.8, 0.05, M.black, FX, 0.4, SZ - 0.03);
  addBox(1.2, 0.04, 0.7, M.stone, FX, 0.02, SZ - 0.35);
  addBox(2.3, 0.1, 0.55, M.dark, FX, 1.45, SZ - 0.26);
  block(FX - 1.0, FX + 1.0, SZ - 0.5, SZ);
  const flames = [];
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 5; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.08 + Math.random() * 0.05, 0.35, 8), flameMat);
    f.position.set(FX - 0.3 + i * 0.15, 0.25, SZ - 0.25); scene.add(f); flames.push(f);
  }
  for (let i = 0; i < 3; i++) { const log = addCyl(0.05, 0.05, 0.6, M.dark, FX, 0.1 + i * 0.03, SZ - 0.25 + (i - 1) * 0.05, scene, 8); log.rotation.z = Math.PI / 2 + (i - 1) * 0.2; }
  const fireLight = new THREE.PointLight(0xff7a2a, 6, 7, 1.4);
  fireLight.position.set(FX, 0.6, SZ - 0.9); scene.add(fireLight);
  pint(FX - 0.6, 1.5, SZ - 0.26); pint(FX + 0.7, 1.5, SZ - 0.26);

  // Dartboard: a black body with the printed face on the front. Click it to play.
  const BOARD = { x: 3.4, y: 1.73, r: 0.23, face: SZ - 0.052 };
  const boardBody = addCyl(BOARD.r + 0.01, BOARD.r + 0.01, 0.04, M.black, BOARD.x, BOARD.y, SZ - 0.03, scene, 40);
  boardBody.rotation.x = -Math.PI / 2;
  const boardFace = new THREE.Mesh(new THREE.CircleGeometry(BOARD.r, 64), new THREE.MeshStandardMaterial({ map: dartboardTexture(), roughness: 0.9 }));
  boardFace.position.set(BOARD.x, BOARD.y, BOARD.face); boardFace.rotation.y = Math.PI; scene.add(boardFace);
  boardBody.userData.darts = boardFace.userData.darts = true;
  // A little light over the board, and a brass line on the floor to throw from.
  addCyl(0.05, 0.09, 0.12, M.brass, BOARD.x, 2.55, SZ - 0.35, scene, 12);
  const boardLight = new THREE.SpotLight(0xffe2b0, 6, 4, 0.5, 0.5, 1.2);
  boardLight.position.set(BOARD.x, 2.5, SZ - 0.4); boardLight.target.position.set(BOARD.x, BOARD.y, SZ);
  scene.add(boardLight, boardLight.target);
  addBox(0.6, 0.008, 0.04, M.brass, BOARD.x, 0.004, SZ - 2.0);
  addPlane(1.1, 1.38, new THREE.MeshStandardMaterial({ map: chalkTexture(), roughness: 0.9 }), ROOM.minX + 0.03, 1.9, 6.6, Math.PI / 2);

  const door = addPlane(1.1, 2.2, new THREE.MeshStandardMaterial({ map: doorTexture(), roughness: 0.6 }), 0, 1.1, SZ - 0.02, Math.PI);
  door.userData.exit = true;
  const exitSign = addPlane(0.9, 0.22, new THREE.MeshBasicMaterial({ map: exitTexture() }), 0, 2.45, SZ - 0.03, Math.PI);
  exitSign.userData.exit = true;

  /* ---- Regulars (the figures come from /assets/people.js) ---- */
  const folks = [];
  const crowd = createCrowd({ THREE, scene, shadows: false, getPlayer: () => player, tag: o => folks.push(o) });
  const any = a => a[Math.floor(Math.random() * a.length)];
  const TOPS = [0x2a4a3a, 0x6a2a24, 0x2a3a6a, 0x8a6a4a, 0x3a3a42, 0xc8b89a, 0x5a2a3a, 0x2f5a6a, 0xa8402a, 0x4a5a2a];
  const BOTTOMS = [0x24242c, 0x2a3a5a, 0x3a2e24, 0x4a4a52];
  const pal = (more = {}) => ({ style: 'shirt', top: any(TOPS), bottom: any(BOTTOMS), ...more });
  const keepClear = (x, z, r = 0.25) => block(x - r, x + r, z - r, z + r);
  // Behind the bar.
  crowd.walker(pal({ top: 0xe8e2d4, apron: 0x1a1a1e, hair: 'short', beard: true }), [[6.0, -3.6, 4, -Math.PI / 2], [6.0, -0.6, 3, Math.PI / 2], [6.0, 2.4, 4, -Math.PI / 2]], 0.8);
  // On the stools, facing the bar.
  const STOOL_Y = 0.815, stoolZ = i => BAR.minZ + 0.6 + i * 1.1;
  crowd.sitter(pal({ hold: 'mug', hat: 'flat', hair: 'short' }), 4.05, stoolZ(0), Math.PI / 2, STOOL_Y, 'drink');
  crowd.sitter(pal({ hair: 'long' }), 4.05, stoolZ(2), Math.PI / 2, STOOL_Y, 'lean');
  crowd.sitter(pal({ hold: 'mug', hair: 'bald', beard: true }), 4.05, stoolZ(4), Math.PI / 2 - 0.3, STOOL_Y, 'drink');
  crowd.sitter(pal({ hair: 'ponytail' }), 4.05, stoolZ(5), Math.PI / 2 + 0.5, STOOL_Y, 'chat');
  crowd.sitter(pal({ hold: 'mug', hat: 'beanie', hair: 'short' }), 4.05, stoolZ(7), Math.PI / 2, STOOL_Y, 'drink');
  crowd.stander(pal({ hold: 'mug', hair: 'short', glasses: true }), 4.1, stoolZ(3) - 0.55, Math.PI / 2 + 0.6, 'drink'); keepClear(4.1, stoolZ(3) - 0.55);
  // In the booths, across the table from each other.
  const BX = ROOM.minX + 0.55, BENCH_Y = 0.52;
  crowd.sitter(pal({ hold: 'mug' }), BX, BOOTHS[0] - 0.85, 0, BENCH_Y, 'drink');
  crowd.sitter(pal({ hair: 'bun' }), BX, BOOTHS[0] + 0.85, Math.PI, BENCH_Y, 'chat');
  crowd.sitter(pal({ hair: 'long' }), BX, BOOTHS[1] - 0.85, 0, BENCH_Y, 'chat');
  crowd.sitter(pal({ hold: 'mug', beard: true, hair: 'short' }), BX, BOOTHS[1] + 0.85, Math.PI, BENCH_Y, 'drink');
  crowd.sitter(pal({ hold: 'mug', hat: 'flat' }), BX, BOOTHS[2] + 0.85, Math.PI, BENCH_Y, 'drink');
  // Round the tables: a seat k is at angle (k / 4) * 2π + π/4 from the middle.
  function atTable(i, k, look, mood) {
    const [x, z] = TABLES[i], a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    crowd.sitter(look, x + Math.sin(a) * 0.8, z + Math.cos(a) * 0.8, a + Math.PI, 0.49, mood);
  }
  atTable(0, 1, pal({ hair: 'ponytail' }), 'clap');
  atTable(0, 2, pal({ hold: 'mug', hair: 'short' }), 'drink');
  atTable(2, 0, pal({ hold: 'mug' }), 'drink');
  atTable(2, 1, pal({ hair: 'bun' }), 'chat');
  atTable(2, 3, pal({ hat: 'cap', hair: 'short' }), 'chat');
  atTable(3, 2, pal({ hold: 'mug', beard: true }), 'drink');
  atTable(3, 3, pal({ hair: 'long' }), 'chat');
  atTable(4, 0, pal({ hold: 'mug', glasses: true, hair: 'bald' }), 'drink');
  // Dancing in front of the stage, someone cheering the band.
  crowd.stander(pal({ hair: 'long' }), -1.6, -6.6, Math.PI + 0.2, 'dance'); keepClear(-1.6, -6.6);
  crowd.stander(pal({ hair: 'short' }), -0.8, -6.3, Math.PI - 0.3, 'dance'); keepClear(-0.8, -6.3);
  crowd.stander(pal({ hold: 'mug', hat: 'flat' }), 1.6, -6.4, Math.PI, 'cheer'); keepClear(1.6, -6.4);
  // Warming up by the fire, and a darts player sizing up the board.
  crowd.stander(pal({ hold: 'mug', hair: 'short' }), FX + 0.3, SZ - 1.3, 0.1, 'watch'); keepClear(FX + 0.3, SZ - 1.3);
  crowd.stander(pal({ hair: 'ponytail' }), 3.4, SZ - 2.2, 0, 'watch'); keepClear(3.4, SZ - 2.2);
  // A server doing the rounds of the tables.
  crowd.walker(pal({ top: 0x1a1a1e, apron: 0xe8e2d4, hair: 'bun', hold: 'mug' }), [[3.4, 4.5, 2, null], [2.2, 2.4, 0], [-0.8, 2.4, 3, -Math.PI / 2], [-0.8, -1.8, 0], [2.5, -1.8, 3, Math.PI], [3.4, -5.6, 3, null]], 0.9);

  /* ---- Piano accordion on table two ---- */
  const accordion = (() => {
    const g = new THREE.Group();
    const red = new THREE.MeshStandardMaterial({ color: 0xa3141e, roughness: 0.25, metalness: 0.1 });
    const pearl = new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.3 });
    const grille = new THREE.MeshStandardMaterial({ map: grilleTexture(), metalness: 0.6, roughness: 0.35 });
    // Treble end with the piano keys down its outer edge.
    const treble = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.2), red); treble.position.x = 0.14; g.add(treble);
    const grill = new THREE.Mesh(new THREE.BoxGeometry(0.081, 0.14, 0.16), grille); grill.position.set(0.14, 0.11, 0.025); g.add(grill);
    const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.4, 0.07), pearl); keyboard.position.set(0.195, 0, 0.06); g.add(keyboard);
    const blackKey = new THREE.BoxGeometry(0.014, 0.012, 0.04);
    for (let i = 0; i < 14; i++) {
      if ([2, 6, 9, 13].includes(i)) continue; // gaps where E-F and B-C sit
      const k = new THREE.Mesh(blackKey, M.black); k.position.set(0.215, -0.18 + i * 0.026, 0.045); g.add(k);
    }
    for (let i = 0; i < 16; i++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.031, 0.002, 0.07), M.black); line.position.set(0.196, -0.19 + i * 0.025, 0.06); g.add(line);
    }
    // Bellows: alternating pleats.
    const bellows = new THREE.Group(); g.add(bellows);
    const pleatDark = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.7 });
    const pleatEdge = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.5 });
    for (let i = 0; i < 11; i++) {
      const x = -0.095 + i * 0.019;
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.016, i % 2 ? 0.4 : 0.41, i % 2 ? 0.185 : 0.195), i % 2 ? pleatDark : pleatEdge);
      p.position.x = x; bellows.add(p);
    }
    // Bass end with its grid of buttons.
    const bass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.2), red); bass.position.x = -0.14; g.add(bass);
    const btn = new THREE.CylinderGeometry(0.007, 0.007, 0.012, 8);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) {
      const b = new THREE.Mesh(btn, pearl); b.rotation.z = Math.PI / 2;
      b.position.set(-0.186, -0.1 + r * 0.03 + c * 0.012, -0.05 + c * 0.03); g.add(b);
    }
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.3, 0.04), new THREE.MeshStandardMaterial({ color: 0x3b2414, roughness: 0.8 }));
    strap.position.set(-0.19, 0, -0.06); g.add(strap);
    // Shoulder straps over the back.
    for (const y of [-0.12, 0.12]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.008), strap.material); s.position.set(0.05, y, -0.105); g.add(s); }
    const [tx, tz] = TABLES[ACCORDION_TABLE];
    g.position.set(tx - 0.05, 0.785 + 0.21, tz + 0.05);
    g.rotation.y = -0.6;
    g.traverse(o => { o.userData.accordion = true; });
    scene.add(g);
    return { group: g, bellows };
  })();
  let squeezeUntil = 0;

  /* ---- Framed photos ---- */
  const frames = [];
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xb08a3c, metalness: 0.6, roughness: 0.35 });
  (async () => {
    const loader = new THREE.TextureLoader();
    const pool = shuffle(await listImages());
    const loaded = [];
    for (const src of pool) {
      if (loaded.length >= 3 || ac.signal.aborted) break;
      const t = await loadTexture(loader, src);
      if (t && t.image && t.image.width > 1) loaded.push({ t, src });
    }
    if (ac.signal.aborted || !loaded.length) return;
    frameSlots.forEach((pos, i) => {
      const { t, src } = loaded[i % loaded.length];
      const aspect = t.image.width / t.image.height;
      let w = 1.0, h = w / aspect;
      if (h > 1.05) { h = 1.05; w = h * aspect; }
      const g = new THREE.Group();
      g.position.copy(pos); g.rotation.y = Math.PI / 2;
      const border = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.05), frameMat); border.position.z = 0.025; g.add(border);
      const mount = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.06, h + 0.06), new THREE.MeshStandardMaterial({ color: 0xf1e9d6, roughness: 0.9 })); mount.position.z = 0.051; g.add(mount);
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })); pic.position.z = 0.053; g.add(pic);
      const name = decodeURIComponent(src.split('/').pop());
      g.traverse(o => { o.userData.photo = { src, name }; });
      scene.add(g); frames.push(g);
      disposables.push(t);
    });
  })();

  /* ---- The video: a real YouTube player in 3D, behind a hole in the canvas ---- */
  let iframe = null, ytState = { muted: true, playing: false }, lastVol = -1;
  if (hasVideo) {
    const wrap = document.createElement('div');
    wrap.className = 'pub-video';
    wrap.style.width = '1280px'; wrap.style.height = '720px';
    iframe = document.createElement('iframe');
    const params = new URLSearchParams({
      autoplay: 1, mute: 1, loop: 1, controls: 0, playsinline: 1,
      enablejsapi: 1, rel: 0, modestbranding: 1, origin: location.origin,
    });
    // A playlist plays in order and loops back to the start; a single video loops on itself.
    if (playlistId) params.set('list', playlistId); else params.set('playlist', videoId);
    iframe.src = `https://www.youtube-nocookie.com/embed/${playlistId ? 'videoseries' : encodeURIComponent(videoId)}?${params}`;
    iframe.title = 'Stage video';
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
    iframe.style.cssText = 'width:1280px;height:720px;border:0;display:block;background:#000';
    wrap.appendChild(iframe);
    const obj = new CSS3DObject(wrap);
    obj.position.copy(screenMesh.position);
    obj.scale.setScalar(SCREEN.w / 1280);
    cssScene.add(obj);
    on(iframe, 'load', () => post({ event: 'listening', id: 1, channel: 'widget' }));
    on(window, 'message', e => {
      if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin) || e.source !== iframe.contentWindow) return;
      let data; try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
      const info = data?.info;
      if (!info || typeof info !== 'object') return;
      if (typeof info.muted === 'boolean') ytState.muted = info.muted;
      if (typeof info.playerState === 'number') ytState.playing = info.playerState === 1 || info.playerState === 3;
      setVideoUi();
    });
  }
  function post(msg) { iframe?.contentWindow?.postMessage(JSON.stringify(msg), '*'); }
  function cmd(func, args = []) { post({ event: 'command', func, args }); }
  function setVideoUi() {
    if (!muteBtn) return;
    muteBtn.setAttribute('aria-pressed', String(!ytState.muted));
    muteBtn.innerHTML = ytState.muted ? '&#128263; Unmute stage' : '&#128266; Stage on';
    ppBtn.innerHTML = ytState.playing ? '&#10074;&#10074;' : '&#9654;';
    ppBtn.setAttribute('aria-label', ytState.playing ? 'Pause the stage video' : 'Play the stage video');
  }
  function toggleMute() {
    if (!iframe) return;
    if (ytState.muted) { cmd('unMute'); cmd('playVideo'); lastVol = -1; ytState.muted = false; flashHint('Stage sound on. It gets louder as you walk up to the stage'); }
    else { cmd('mute'); ytState.muted = true; }
    setVideoUi();
  }
  function nextSong() {
    if (!iframe) return;
    cmd('nextVideo'); ytState.playing = true; setVideoUi();
    flashHint('&#9197; Next song');
  }
  function togglePlay() {
    if (!iframe) return;
    cmd(ytState.playing ? 'pauseVideo' : 'playVideo');
    ytState.playing = !ytState.playing; setVideoUi();
  }

  /* ---- Resize ---- */
  let dartsZoom = false; // at the dartboard the view narrows so the board fills more of the screen
  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    renderer.setSize(w, h, false);
    cssRenderer.setSize(w, h);
    camera.aspect = w / h;
    if (dartsZoom) {
      // Board about half the screen's height, or most of its width on a tall phone.
      const half = Math.max(0.262, 0.15 / camera.aspect);
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(half));
      camera.updateProjectionMatrix();
      return;
    }
    // Keep a decent sideways view on tall phone screens.
    const hfov = THREE.MathUtils.degToRad(80);
    const vfov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / camera.aspect));
    camera.fov = THREE.MathUtils.clamp(vfov, 60, 100);
    camera.updateProjectionMatrix();
  }
  resize();
  on(window, 'resize', resize);

  /* ---- Player ---- */
  const player = { x: 0, z: ROOM.maxZ - 1.5, yaw: 0, pitch: -0.03 };
  const keys = new Set();
  const move = { x: 0, y: 0 };
  let mode = 'walk'; // walk | photo | darts
  let hovered = null, bob = 0;

  function blocked(x, z) {
    const r = 0.28;
    if (x < ROOM.minX + r || x > ROOM.maxX - r || z < ROOM.minZ + r || z > ROOM.maxZ - r) return true;
    for (const b of obstacles) if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return true;
    return crowd.blocks(x, z);
  }
  function placeCamera() {
    camera.position.set(player.x, EYE + Math.sin(bob) * (reduceMotion ? 0 : 0.022), player.z);
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  }
  placeCamera();

  /* ---- Input ---- */
  const SENS = 0.0022;
  const mouse = pointerLook({
    el: cv, signal: ac.signal,
    onLook(dx, dy) {
      if (mode === 'darts') { aimBy(dx * 0.0005, -dy * 0.0005); return; }
      if (mode !== 'walk') return;
      player.yaw -= dx * SENS;
      player.pitch = THREE.MathUtils.clamp(player.pitch - dy * SENS, -1.1, 1.0);
    },
    onClick() { if (mode === 'darts') throwDart(); else use(); },
    onChange(locked) {
      if (!locked) { keys.clear(); if (mode === 'darts') leaveDarts(false); } else help.classList.add('fade');
      syncLockUi();
    },
  });
  function syncLockUi() {
    crosshair.hidden = !(mouse.locked && mode === 'walk');
    resumeEl.hidden = !(mouse.supported && !mouse.locked && mode === 'walk');
  }
  syncLockUi();

  on(window, 'keydown', e => {
    const k = e.key.toLowerCase();
    if (mode === 'photo') {
      if (['escape', 'e', 'enter', ' ', 'backspace'].includes(k)) { e.preventDefault(); closePhoto(); }
      return;
    }
    if (mode === 'darts') {
      if (['escape', 'e', 'q', 'backspace'].includes(k)) { e.preventDefault(); leaveDarts(); }
      else if (k === ' ' || k === 'enter') { e.preventDefault(); throwDart(); }
      else if (k === 'arrowleft' || k === 'a') { e.preventDefault(); aimBy(-0.01, 0); }
      else if (k === 'arrowright' || k === 'd') { e.preventDefault(); aimBy(0.01, 0); }
      else if (k === 'arrowup' || k === 'w') { e.preventDefault(); aimBy(0, 0.01); }
      else if (k === 'arrowdown' || k === 's') { e.preventDefault(); aimBy(0, -0.01); }
      else if (k === 'm') toggleMute();
      return;
    }
    if (k === 'escape') return; // Esc only frees the mouse; leave by the front door or the To the sub button
    if (k === 'e' || k === 'enter') { e.preventDefault(); use(); return; }
    if (k === 'm') { toggleMute(); return; }
    if (k === 'p') { togglePlay(); return; }
    if (k === 'n' && playlistId) { nextSong(); return; }
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      keys.add(k); if (k.startsWith('arrow')) e.preventDefault();
    }
  });
  on(window, 'keyup', e => keys.delete(e.key.toLowerCase()));
  on(window, 'blur', () => keys.clear());

  // Touch (and mice where pointer lock isn't available): left thumb walks, right thumb looks, tap to use.
  const pointers = new Map();
  on(cv, 'pointerdown', e => {
    if (e.pointerType === 'mouse' && mouse.supported) return;
    cv.setPointerCapture(e.pointerId);
    if (mode === 'darts') {
      pointers.set(e.pointerId, { kind: 'aim', x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() });
      aimAtScreen(e.clientX, e.clientY, e.pointerType === 'touch');
      return;
    }
    const kind = e.pointerType === 'touch' && e.clientX < root.clientWidth * 0.45 && mode === 'walk' ? 'stick' : 'look';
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
    if (p.kind === 'aim') { if (mode === 'darts') aimAtScreen(e.clientX, e.clientY, e.pointerType === 'touch'); return; }
    if (p.kind === 'stick') {
      let vx = e.clientX - p.sx, vy = e.clientY - p.sy;
      const len = Math.hypot(vx, vy), max = 50;
      if (len > max) { vx *= max / len; vy *= max / len; }
      move.x = vx / max; move.y = vy / max;
      knob.style.transform = `translate(calc(-50% + ${vx}px), calc(-50% + ${vy}px))`;
    } else if (mode === 'walk') {
      const s = e.pointerType === 'touch' ? 0.006 : 0.0045;
      player.yaw -= dx * s;
      player.pitch = THREE.MathUtils.clamp(player.pitch - dy * s, -1.1, 1.0);
    }
  });
  const endPointer = e => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    pointers.delete(e.pointerId);
    if (p.kind === 'aim') { if (e.type === 'pointerup' && mode === 'darts') throwDart(); return; }
    if (p.kind === 'stick') { move.x = move.y = 0; stickEl.hidden = true; }
    if (e.type === 'pointerup' && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 8 && performance.now() - p.t < 450) {
      use(pick(e.clientX, e.clientY));
    }
  };
  on(cv, 'pointerup', endPointer);
  on(cv, 'pointercancel', endPointer);
  on(cv, 'contextmenu', e => e.preventDefault());

  root.querySelector('.pub-hud').addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'exit') onExit();
    else if (act === 'mute') toggleMute();
    else if (act === 'playpause') togglePlay();
    else if (act === 'next') nextSong();
    else if (act === 'closephoto') closePhoto();
    else if (act === 'leavedarts') leaveDarts();
  }, { signal: ac.signal });
  on(photoEl, 'click', e => { if (e.target === photoEl) closePhoto(); });

  /* ---- Looking at and using things ---- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function targets() { return [...frames, accordion.group, screenMesh, door, exitSign, boardFace, boardBody, ...folks]; }
  function hitAt(x, y) {
    ray.setFromCamera(ndc.set(x, y), camera);
    ray.far = 14;
    const hit = ray.intersectObjects(targets(), true)[0];
    if (!hit) return null;
    const d = hit.object.userData;
    // Things you have to be near to use; the big screen works from anywhere.
    if (!d.screen && hit.distance > (d.photo || d.darts ? 3.6 : 3)) return null;
    return d;
  }
  function pick(cx, cy) {
    const r = cv.getBoundingClientRect();
    return hitAt(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  }
  function describe(d) {
    const verb = touchFirst ? 'tap' : 'click or E';
    if (!d) return '';
    if (d.photo) return `<b>Framed photo</b> &middot; ${verb} to look closer`;
    if (d.accordion) return `<b>Piano accordion</b> &middot; ${verb} to play a jig`;
    if (d.screen) return hasVideo ? `<b>The stage</b> &middot; ${verb} to ${ytState.muted ? 'unmute' : 'mute'}${playlistId ? (touchFirst ? ' &middot; &#9197; button up top skips a song' : ' &middot; <b>N</b> skips to the next song') : ''}` : '';
    if (d.darts) return `<b>Dartboard</b> &middot; ${verb} to throw some darts`;
    if (d.exit) return `<b>Front door</b> &middot; ${verb} to head back to the submarine`;
    if (d.person) return `<b>One of the regulars</b> &middot; ${verb} to say hello`;
    return '';
  }
  function use(d = hovered) {
    if (mode !== 'walk' || !d) return;
    if (d.photo) openPhoto(d.photo);
    else if (d.accordion) {
      const dur = box.play();
      if (dur) { squeezeUntil = performance.now() + dur * 1000; flashHint('&#127925; A wee jig in D'); }
    } else if (d.screen) toggleMute();
    else if (d.darts) enterDarts();
    else if (d.exit) { mouse.unlock(); onExit(); }
    else if (d.person) { crowd.greet(d); flashHint(`${GREETINGS.pub[Math.floor(Math.random() * GREETINGS.pub.length)]} They give you a wave.`, 3000); }
  }

  let hintTimer = 0;
  function flashHint(html, ms = 2600) {
    hint.innerHTML = html; hint.hidden = false;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { hint.innerHTML = describe(hovered); hint.hidden = !hint.innerHTML; }, ms);
  }

  function openPhoto(p) {
    mode = 'photo'; keys.clear(); move.x = move.y = 0; stickEl.hidden = true;
    mouse.unlock();
    photoEl.querySelector('img').src = p.src;
    photoEl.querySelector('img').alt = p.name;
    photoEl.querySelector('figcaption').textContent = p.name;
    photoEl.hidden = false; hint.hidden = true;
    syncLockUi();
    photoEl.querySelector('button').focus({ preventScroll: true });
  }
  function closePhoto() {
    if (mode !== 'photo') return;
    mode = 'walk'; photoEl.hidden = true;
    mouse.lock(); syncLockUi();
  }

  /* ---- Darts: three rounds of three darts, highest score wins ----
     You stand at the brass line facing the board. The aim wobbles a little
     like a real hand, and each throw scatters a touch on top of that. */
  const DART_SPOT = { x: BOARD.x, z: SZ - 2.0 };
  const BEST_KEY = 'pub-darts-best';
  const dartsEl = $('.pub-darts');
  const dq = k => dartsEl.querySelector(`[data-darts="${k}"]`);
  const darts = { round: 1, thrown: [], total: 0, over: false, stuck: [], flying: null, nextAt: 0 };
  const aim = { u: 0, v: 0 }, sway = { u: 0, v: 0 };
  const readBest = () => { try { return +localStorage.getItem(BEST_KEY) || 0; } catch { return 0; } };
  let saved = null;

  const reticle = new THREE.Group();
  const retMat = new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.95, depthTest: false });
  const retRing = new THREE.Mesh(new THREE.RingGeometry(0.011, 0.015, 24), retMat);
  const retDot = new THREE.Mesh(new THREE.CircleGeometry(0.003, 10), retMat);
  reticle.add(retRing, retDot); reticle.rotation.y = Math.PI; reticle.renderOrder = 10;
  reticle.traverse(o => { o.renderOrder = 10; }); reticle.visible = false; scene.add(reticle);

  const dartGeo = {
    tip: new THREE.ConeGeometry(0.0025, 0.03, 6), barrel: new THREE.CylinderGeometry(0.0045, 0.004, 0.05, 10),
    shaft: new THREE.CylinderGeometry(0.0025, 0.0025, 0.045, 6), flight: new THREE.PlaneGeometry(0.03, 0.04),
  };
  const dartMats = {
    tip: new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.9, roughness: 0.3 }),
    shaft: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 }),
    flight: new THREE.MeshStandardMaterial({ color: 0x2fbf5a, emissive: 0x0f4a22, roughness: 0.6, side: THREE.DoubleSide }),
  };
  // A dart pointing down +z with its tip at the origin.
  function makeDart() {
    const d = new THREE.Group();
    const add = (geo, mat, z) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = Math.PI / 2; m.position.z = z; d.add(m); return m; };
    add(dartGeo.tip, dartMats.tip, -0.015);
    add(dartGeo.barrel, M.brass, -0.055);
    add(dartGeo.shaft, dartMats.shaft, -0.1);
    for (const rz of [0, Math.PI / 2]) {
      const fg = new THREE.Group(), f = new THREE.Mesh(dartGeo.flight, dartMats.flight);
      f.rotation.y = Math.PI / 2; fg.add(f); fg.rotation.z = rz; fg.position.z = -0.135; d.add(fg);
    }
    d.scale.setScalar(1.25);
    scene.add(d);
    return d;
  }
  // Board coords (u right, v up, metres from the bull) to the world, and back.
  const boardToWorld = (u, v, z = BOARD.face) => new THREE.Vector3(BOARD.x - u, BOARD.y + v, z);
  function aimBy(du, dv) {
    aim.u = THREE.MathUtils.clamp(aim.u + du, -0.45, 0.45);
    aim.v = THREE.MathUtils.clamp(aim.v + dv, -0.45, 0.45);
  }
  function aimAtScreen(cx, cy, finger) {
    // Aim a little above a fingertip so you can see where you're pointing.
    const r = cv.getBoundingClientRect();
    ray.setFromCamera(ndc.set(((cx - r.left) / r.width) * 2 - 1, -(((cy - (finger ? 70 : 0)) - r.top) / r.height) * 2 + 1), camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    if (d.z <= 0.01) return;
    const t = (BOARD.face - o.z) / d.z;
    aim.u = 0; aim.v = 0;
    aimBy(BOARD.x - (o.x + d.x * t), o.y + d.y * t - BOARD.y);
  }

  function renderDarts(call) {
    dq('round').textContent = darts.over ? 'Game over' : `Round ${darts.round} of 3`;
    dq('throws').innerHTML = [0, 1, 2].map(i => {
      const t = darts.thrown[i];
      return `<span class="${t ? 'done' : ''}">${t ? (t.pts || '&times;') : '&#10148;'}</span>`;
    }).join('');
    dq('total').textContent = darts.total;
    const best = readBest();
    dq('best').innerHTML = best ? best : '&ndash;';
    if (call !== undefined) dq('call').innerHTML = call;
  }
  function clearStuck() { darts.stuck.forEach(d => scene.remove(d)); darts.stuck = []; }
  function newGame() {
    clearStuck();
    Object.assign(darts, { round: 1, thrown: [], total: 0, over: false, nextAt: 0 });
    renderDarts('Nine darts. Aim for the treble 20.');
  }

  function enterDarts() {
    if (mode !== 'walk') return;
    saved = { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch };
    mode = 'darts'; keys.clear(); move.x = move.y = 0; stickEl.hidden = true;
    hint.hidden = true; hovered = null;
    camera.position.set(DART_SPOT.x, EYE, DART_SPOT.z);
    dartsZoom = true; resize();
    camera.lookAt(BOARD.x, BOARD.y - (camera.aspect < 0.8 ? 0.1 : 0.02), BOARD.face);
    aim.u = 0; aim.v = 0.06;
    reticle.visible = true; dartsEl.hidden = false;
    if (darts.over || (!darts.thrown.length && darts.round === 1)) newGame(); else renderDarts();
    syncLockUi();
  }
  function leaveDarts(relock = true) {
    if (mode !== 'darts') return;
    mode = 'walk'; dartsEl.hidden = true; reticle.visible = false;
    if (darts.flying) { scene.remove(darts.flying.mesh); darts.flying = null; }
    if (saved) Object.assign(player, saved);
    dartsZoom = false; resize();
    placeCamera();
    if (relock) mouse.lock();
    syncLockUi();
  }

  function thunk() {
    if (!box.ensure()) return;
    const c = box.ctx, t = c.currentTime, len = Math.floor(c.sampleRate * 0.07);
    const buf = c.createBuffer(1, len, c.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
    const src = c.createBufferSource(); src.buffer = buf;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 1.4;
    const g = c.createGain(); g.gain.value = 1.6;
    src.connect(bp).connect(g).connect(c.destination); src.start(t);
  }

  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 0.8;
  function throwDart() {
    if (mode !== 'darts' || darts.flying || performance.now() < darts.nextAt) return;
    if (darts.over) newGame();
    if (darts.thrown.length >= 3) return;
    const u = aim.u + sway.u + gauss() * 0.012, v = aim.v + sway.v + gauss() * 0.012;
    const onBoard = Math.hypot(u, v) <= BOARD.r;
    const to = boardToWorld(u, v, onBoard ? BOARD.face : SZ - 0.002);
    const from = new THREE.Vector3(DART_SPOT.x - 0.14, EYE - 0.18, DART_SPOT.z + 0.3);
    const mesh = makeDart(); mesh.position.copy(from);
    darts.flying = { mesh, from, to, t0: performance.now(), u, v, tilt: [rnd(-0.12, 0.05), rnd(-0.12, 0.12)] };
  }
  function landDart(f) {
    darts.flying = null;
    darts.stuck.push(f.mesh);
    thunk();
    const s = dartScore(f.u, f.v, BOARD.r);
    darts.thrown.push(s);
    darts.total += s.pts;
    let call = s.pts ? `${s.label} &middot; <b>${s.pts}</b>` : s.label;
    if (darts.thrown.length === 3) {
      const rt = darts.thrown.reduce((a, t) => a + t.pts, 0);
      if (rt === 180) call = 'ONE HUNDRED AND EIGHTY!';
      else call += ` &middot; round ${rt}`;
      darts.nextAt = performance.now() + 1400;
      setTimeout(() => {
        if (ac.signal.aborted) return;
        if (darts.round >= 3) {
          darts.over = true;
          const best = readBest(), beat = darts.total > best;
          if (beat) { try { localStorage.setItem(BEST_KEY, String(darts.total)); } catch { /* private mode */ } }
          renderDarts(`${beat ? 'New best! ' : ''}You scored <b>${darts.total}</b>. ${touchFirst ? 'Throw again' : 'Click'} for another game.`);
        } else {
          clearStuck(); darts.round++; darts.thrown = []; renderDarts('');
        }
      }, 1400);
    }
    renderDarts(call);
  }

  /* ---- Loop ---- */
  const clock = new THREE.Clock();
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), step = new THREE.Vector3();
  let raf = 0, volTimer = 0;

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;

    if (mode === 'walk') {
      let mx = move.x, mz = move.y;
      if (keys.has('a')) mx -= 1;
      if (keys.has('d')) mx += 1;
      if (keys.has('w') || keys.has('arrowup')) mz -= 1;
      if (keys.has('s') || keys.has('arrowdown')) mz += 1;
      if (keys.has('arrowleft')) player.yaw += dt * 2;
      if (keys.has('arrowright')) player.yaw -= dt * 2;
      const len = Math.hypot(mx, mz);
      if (len > 0.05) {
        const speed = (keys.has('shift') ? 3.6 : 2.2) * Math.min(1, len);
        mx /= Math.max(1, len); mz /= Math.max(1, len);
        fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
        right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
        step.set(0, 0, 0).addScaledVector(right, mx).addScaledVector(fwd, -mz).normalize().multiplyScalar(speed * dt);
        const bx = player.x, bz = player.z;
        if (!blocked(player.x + step.x, player.z)) player.x += step.x;
        if (!blocked(player.x, player.z + step.z)) player.z += step.z;
        bob += Math.hypot(player.x - bx, player.z - bz) * 6.5;
      }
      placeCamera();

      const next = hitAt(0, 0);
      const key = next && (next.person && next.id || next.photo?.src || (next.accordion && 'acc') || (next.screen && 'screen') || (next.exit && 'exit') || (next.darts && 'darts'));
      const prevKey = hovered && (hovered.person && hovered.id || hovered.photo?.src || (hovered.accordion && 'acc') || (hovered.screen && 'screen') || (hovered.exit && 'exit') || (hovered.darts && 'darts'));
      if (key !== prevKey) {
        hovered = next;
        const html = describe(hovered);
        hint.innerHTML = html; hint.hidden = !html;
      }
    } else if (mode === 'darts') {
      // A steady hand, but not that steady.
      const a = reduceMotion ? 0.006 : 0.011;
      sway.u = a * (Math.sin(t * 1.7) + 0.5 * Math.sin(t * 3.1 + 1));
      sway.v = a * (Math.cos(t * 1.3) + 0.5 * Math.sin(t * 2.3 + 2));
      reticle.position.copy(boardToWorld(aim.u + sway.u, aim.v + sway.v, BOARD.face - 0.004));
      const f = darts.flying;
      if (f) {
        const k = Math.min(1, (performance.now() - f.t0) / 260);
        f.mesh.position.lerpVectors(f.from, f.to, k);
        f.mesh.position.y += Math.sin(k * Math.PI) * 0.07;
        f.mesh.lookAt(f.to.x, f.to.y, f.to.z + 1);
        if (k >= 1) { f.mesh.position.copy(f.to); f.mesh.rotation.x += f.tilt[0]; f.mesh.rotation.y += f.tilt[1]; landDart(f); }
      }
    }

    crowd.update(dt, t);

    // The accordion breathes while it plays.
    const squeezing = performance.now() < squeezeUntil;
    accordion.bellows.scale.x = squeezing && !reduceMotion ? 1 + Math.sin(t * 5) * 0.35 : 1;

    // Fire flicker.
    if (!reduceMotion) {
      flames.forEach((f, i) => { f.scale.y = 0.8 + Math.sin(t * 9 + i * 1.7) * 0.2 + Math.random() * 0.15; f.scale.x = f.scale.z = 0.9 + Math.sin(t * 7 + i) * 0.1; });
      fireLight.intensity = 5.5 + Math.sin(t * 11) * 0.5 + Math.random() * 0.6;
    }

    // Stage sound gets louder as you walk up to it.
    volTimer -= dt;
    if (iframe && !ytState.muted && volTimer <= 0) {
      volTimer = 0.35;
      const dist = camera.position.distanceTo(screenMesh.position);
      const v = Math.round(THREE.MathUtils.clamp(100 - (dist - 3) * 5.5, 25, 100));
      if (Math.abs(v - lastVol) >= 3) { cmd('setVolume', [v]); lastVol = v; }
    }

    renderer.render(scene, camera);
    if (iframe) cssRenderer.render(cssScene, camera);
  }

  on(document, 'visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (!raf) { clock.getDelta(); frame(); }
  });
  frame();

  // ?debug exposes the scene for poking at from the console.
  if (new URLSearchParams(location.search).has('debug')) window.__pub = { scene, camera, player, crowd };

  return function stop() {
    mouse.unlock();
    ac.abort();
    cancelAnimationFrame(raf);
    clearTimeout(hintTimer);
    box.close();
    scene.traverse(o => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach(m => { m.map?.dispose(); m.dispose(); });
    });
    Object.values(tex).forEach(t => t.dispose());
    disposables.forEach(d => d.dispose());
    crowd.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    root.innerHTML = '';
  };
}
