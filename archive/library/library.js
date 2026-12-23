/* The library: a quiet compartment aboard the USS Junpei, through the hatch
   next to the tavern. Wood panelling under a planked, arched ceiling, books
   floor to ceiling down both walls, green-shaded lamps on a long reading
   table, and a big round viewport at the far end looking out at the deep.

   The essays live here. Every entry in /garden.json with an "essay" is a
   book lying face up on the desk by the door; one with
   "object": "town" is the little model town on the reading table instead.
   Clicking one opens it on the reading page (/archive/read/), and Back or Escape
   there brings you back to where you were standing.

   Built like the other rooms: pointer-lock WASD on a computer, thumbs on a
   phone, sound off until you turn it on.

   Usage: startLibrary({ root, essays, onExit }) -> returns a stop() function.
   essays: garden.json entries that have an "essay" slug. */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { pointerLook } from '/archive/assets/pointer-look.js';
import { createCrowd } from '/archive/assets/people.js';

const EYE = 1.6;
const SOUND_KEY = 'library-sound';
const SPOT_KEY = 'library-spot';
const SERIF = 'Georgia, "Times New Roman", serif';

/* Metres. North (-z) is the viewport; the hatch from the sub is in the south wall. */
const ROOM = { minX: -3.6, maxX: 3.6, minZ: -9.6, maxZ: 3.2, wallH: 2.5, topH: 3.45 };
const SHELF_D = 0.36;                       // how far the bookcases stand out from the walls
const ARC_R = (ROOM.maxX ** 2 + (ROOM.topH - ROOM.wallH) ** 2) / (2 * (ROOM.topH - ROOM.wallH));
const ARC_CY = ROOM.topH - ARC_R;
const ceilY = x => ARC_CY + Math.sqrt(Math.max(0, ARC_R * ARC_R - x * x));
const STAND = { x: 0, z: -0.3 };             // the essay desk by the door
const TABLE = { x: 0, z: -3.6, w: 1.1, d: 2.8, h: 0.76 };
const VIEW = { y: 1.55, r: 1.05 };          // the viewport in the north wall
const HATCH = { x: 0, z: ROOM.maxZ };

const rnd = (a, b) => a + Math.random() * (b - a);
const any = a => a[Math.floor(Math.random() * a.length)];

/* -------------------------------------------------------------------------
   Textures, drawn on canvases
   ------------------------------------------------------------------------- */
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texture(c, { repeat } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
function woodTexture(base, { w = 256, h = 256, grain = 60, repeat } = {}) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < grain; i++) {
    g.strokeStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,220,170'},${rnd(0.03, 0.09)})`;
    g.lineWidth = rnd(0.6, 2.4);
    g.beginPath();
    const y = rnd(0, h);
    g.moveTo(0, y);
    for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.03 + i) * rnd(1, 4));
    g.stroke();
  }
  return texture(c, { repeat });
}
function panelTexture() {
  // Raised wood panels for the lower walls and the end walls.
  const c = canvas(512, 256), g = c.getContext('2d');
  g.fillStyle = '#4a2c18'; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = `rgba(0,0,0,${rnd(0.03, 0.08)})`; g.lineWidth = rnd(0.5, 2);
    g.beginPath(); const x = rnd(0, 512); g.moveTo(x, 0); g.lineTo(x + rnd(-6, 6), 256); g.stroke();
  }
  for (const x of [16, 272]) {
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 4; g.strokeRect(x, 18, 224, 220);
    g.strokeStyle = 'rgba(255,210,150,0.12)'; g.lineWidth = 2; g.strokeRect(x + 10, 28, 204, 200);
  }
  return texture(c, { repeat: [1, 1] });
}
function rugTexture() {
  const c = canvas(512, 768), g = c.getContext('2d');
  g.fillStyle = '#5a1a1a'; g.fillRect(0, 0, 512, 768);
  g.strokeStyle = '#c99a48'; g.lineWidth = 10; g.strokeRect(24, 24, 464, 720);
  g.strokeStyle = '#1e2a48'; g.lineWidth = 26; g.strokeRect(54, 54, 404, 660);
  g.strokeStyle = '#c99a48'; g.lineWidth = 3; g.strokeRect(76, 76, 360, 616);
  g.save(); g.translate(256, 384);
  for (let r = 0; r < 4; r++) {
    g.rotate(Math.PI / 2);
    g.fillStyle = r % 2 ? '#c99a48' : '#2c4a6a';
    g.beginPath(); g.moveTo(0, -150); g.lineTo(60, 0); g.lineTo(0, 150); g.lineTo(-60, 0); g.closePath(); g.fill();
  }
  g.fillStyle = '#e8d6a8'; g.beginPath(); g.arc(0, 0, 34, 0, Math.PI * 2); g.fill();
  g.restore();
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(0,0,0,${rnd(0, 0.12)})`; g.fillRect(rnd(0, 512), rnd(0, 768), 2, 2); }
  return texture(c);
}
function plaqueTexture(text, sub = '', { w = 512, h = 128, color = '#2a1a08', bg = '#c99a48' } = {}) {
  const c = canvas(w, h), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, bg); gr.addColorStop(0.5, '#e8c470'); gr.addColorStop(1, bg);
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(60,30,0,0.6)'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${sub ? 46 : 56}px ${SERIF}`;
  g.fillText(text, w / 2, sub ? h * 0.4 : h / 2, w - 30);
  if (sub) { g.font = `italic 26px ${SERIF}`; g.fillText(sub, w / 2, h * 0.76, w - 30); }
  return texture(c);
}
/* Word-wraps text into at most maxLines lines that fit maxW. */
function wrapLines(g, text, maxW, maxLines) {
  const words = String(text).split(/\s+/), lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (g.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…'; }
  return lines;
}
/* A cloth-bound cover for an essay: title, a little rule and ornament, and
   the stage it's at (seedling, budding, evergreen) stamped at the foot. */
const COVERS = [['#1e3a5f', '#e8c470'], ['#5a1e1e', '#f0d9a0'], ['#1f4a3a', '#e8c470'], ['#3a2a5a', '#e9d8b0'], ['#6a4a1a', '#f6e6c0'], ['#203030', '#d8b870']];
function coverTexture(entry, i) {
  const [cloth, ink] = COVERS[i % COVERS.length];
  const c = canvas(360, 512), g = c.getContext('2d');
  g.fillStyle = cloth; g.fillRect(0, 0, 360, 512);
  for (let k = 0; k < 2500; k++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${rnd(0.02, 0.06)})`; g.fillRect(rnd(0, 360), rnd(0, 512), 1.5, 1.5); }
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, 22, 512); // the hinge
  g.strokeStyle = ink; g.lineWidth = 3; g.strokeRect(36, 22, 304, 468);
  g.lineWidth = 1; g.strokeRect(44, 30, 288, 452);
  g.fillStyle = ink; g.textAlign = 'center';
  g.font = `bold 38px ${SERIF}`;
  const lines = wrapLines(g, entry.title, 250, 4);
  const top = 150 - (lines.length - 1) * 22;
  lines.forEach((l, k) => g.fillText(l, 188, top + k * 46));
  const below = top + lines.length * 46;
  g.fillRect(138, below - 10, 100, 2);
  // A small ornament: a sprig whose leaves grow with the stage.
  const leaves = { seedling: 1, budding: 2, evergreen: 4 }[entry.status] || 1;
  g.save(); g.translate(188, below + 70); g.strokeStyle = ink; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 40); g.lineTo(0, -30); g.stroke();
  for (let k = 0; k < leaves; k++) {
    const y = 20 - k * 16, s = k % 2 ? -1 : 1;
    g.beginPath(); g.ellipse(s * 14, y, 14, 6, s * -0.5, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  g.font = `italic 22px ${SERIF}`;
  g.fillText(entry.draft ? 'in the works' : (entry.status || ''), 188, 440);
  g.font = `16px ${SERIF}`; g.globalAlpha = 0.8;
  g.fillText("SPENCER'S BLOGSCAPE", 188, 466);
  return texture(c);
}
function clockTexture() {
  const c = canvas(256, 256);
  const t = texture(c);
  t.userData = { c, draw(now) {
    const g = c.getContext('2d');
    g.fillStyle = '#f2ead6'; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2a1a08'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold 26px ${SERIF}`;
    for (let h = 1; h <= 12; h++) {
      const a = (h / 12) * Math.PI * 2 - Math.PI / 2;
      g.fillText(String(h), 128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96);
    }
    for (let m = 0; m < 60; m++) {
      const a = (m / 60) * Math.PI * 2;
      g.fillRect(128 + Math.cos(a) * 114 - 1, 128 + Math.sin(a) * 114 - 1, m % 5 ? 2 : 4, m % 5 ? 2 : 4);
    }
    g.font = `italic 14px ${SERIF}`; g.fillText('USS JUNPEI', 128, 168);
    const hand = (a, len, w) => { g.save(); g.translate(128, 128); g.rotate(a); g.lineWidth = w; g.lineCap = 'round'; g.strokeStyle = '#1a1206'; g.beginPath(); g.moveTo(0, 12); g.lineTo(0, -len); g.stroke(); g.restore(); };
    const hrs = now.getHours() % 12 + now.getMinutes() / 60, mins = now.getMinutes() + now.getSeconds() / 60;
    hand((hrs / 12) * Math.PI * 2, 58, 7);
    hand((mins / 60) * Math.PI * 2, 86, 4);
    g.fillStyle = '#8a2a1a'; g.beginPath(); g.arc(128, 128, 6, 0, Math.PI * 2); g.fill();
    t.needsUpdate = true;
  } };
  return t;
}
function hatchTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 256, 256);
  gr.addColorStop(0, '#3d6660'); gr.addColorStop(1, '#1d3633');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 100, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    g.fillStyle = '#7a8a80'; g.beginPath(); g.arc(128 + Math.cos(a) * 114, 128 + Math.sin(a) * 114, 4, 0, Math.PI * 2); g.fill();
  }
  g.font = `bold 22px ${SERIF}`; g.textAlign = 'center'; g.fillStyle = 'rgba(230,220,180,0.75)';
  g.fillText('CONTROL ROOM', 128, 70);
  return texture(c);
}

/* -------------------------------------------------------------------------
   Sound: the hull ticking, the clock, a page turning. Off until asked.
   ------------------------------------------------------------------------- */
class LibraryAudio {
  constructor() { this.ctx = null; this.on = false; this.tickT = 0; this.creakT = 6; }
  enable() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain(); this.master.gain.value = 0.6; this.master.connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 2;
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
        // A low, steady hum: the boat's machinery a few compartments away.
        const src = this.ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
        const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 140;
        this.humGain = this.ctx.createGain(); this.humGain.gain.value = 0;
        src.connect(lp).connect(this.humGain).connect(this.master); src.start();
      }
      this.ctx.resume();
      this.humGain.gain.setTargetAtTime(0.35, this.ctx.currentTime, 0.5);
      this.on = true;
      return true;
    } catch (e) { return false; }
  }
  disable() { if (this.ctx) this.humGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2); this.on = false; }
  click(freq = 2400, vol = 0.05, dur = 0.03) {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  page() {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this.noise;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    src.connect(hp).connect(g).connect(this.master); src.start(t, rnd(0, 1), 0.4);
  }
  creak() {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(rnd(70, 110), t); o.frequency.linearRampToValueAtTime(rnd(50, 80), t + 1.2);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 300; bp.Q.value = 6;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(bp).connect(g).connect(this.master); o.start(t); o.stop(t + 1.5);
  }
  clunk() {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'square';
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.25);
    const g = c.createGain(); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
    o.connect(lp).connect(g).connect(this.master); o.start(t); o.stop(t + 0.4);
  }
  tick(dt) {
    if (!this.on) return;
    if ((this.tickT -= dt) <= 0) { this.tickT = 1; this.click(1800, 0.025, 0.02); }
    if ((this.creakT -= dt) <= 0) { this.creakT = rnd(14, 30); this.creak(); }
  }
  close() { this.ctx?.close(); this.ctx = null; this.on = false; }
}

/* -------------------------------------------------------------------------
   The library
   ------------------------------------------------------------------------- */
export function startLibrary({ root, essays = [], onExit }) {
  const ac = new AbortController();
  const on = (el, ev, fn, opt = {}) => el.addEventListener(ev, fn, { ...opt, signal: ac.signal });
  const touchFirst = matchMedia('(pointer: coarse)').matches;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const audio = new LibraryAudio();
  const disposables = [];
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };

  root.innerHTML = `
    <canvas class="lib-canvas" aria-label="The library aboard the USS Junpei: a wood-panelled room lined with bookshelves, a long reading table with green lamps, a model town, and a round window onto the deep sea. The essays lie face up on a desk by the door."></canvas>
    <div class="lib-hud">
      <div class="lib-top">
        <button type="button" class="lib-btn" data-act="exit">&#9875; To the sub</button>
        <span class="lib-title">THE LIBRARY</span>
        <span class="lib-top-right">
          <a class="lib-btn" href="/archive/read/?from=/library/">&#128214; Essays</a>
          <button type="button" class="lib-btn" data-act="sound" aria-pressed="false">&#128263; Sound off</button>
        </span>
      </div>
      <div class="lib-help">${touchFirst
        ? 'Left thumb to walk &middot; right thumb to look &middot; tap a book on the desk to read it'
        : 'WASD to walk &middot; mouse to look &middot; click or E to use &middot; Esc frees the mouse'}</div>
      <div class="lib-hint" hidden></div>
      <div class="lib-crosshair" hidden></div>
      <div class="lib-resume" hidden><b>Click to look around</b><span>The essays are on the desk in front of you</span></div>
      <div class="lib-stick" hidden><div class="lib-knob"></div></div>
    </div>`;
  const $ = s => root.querySelector(s);
  const cv = $('.lib-canvas'), hint = $('.lib-hint'), help = $('.lib-help');
  const crosshair = $('.lib-crosshair'), resumeEl = $('.lib-resume');
  const stickEl = $('.lib-stick'), knob = $('.lib-knob'), soundBtn = $('[data-act="sound"]');
  later(() => help.classList.add('fade'), 9000);

  /* ---- Renderer ---- */
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !touchFirst, powerPreference: 'high-performance' });
  } catch (err) {
    $('.lib-hud').insertAdjacentHTML('beforeend', '<p class="lib-nogl">This browser could not start WebGL, so the library can\'t open. The Essays button still works.</p>');
    on(root, 'click', e => { if (e.target.closest('[data-act="exit"]')) onExit(); });
    return () => { ac.abort(); root.innerHTML = ''; };
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, touchFirst ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const shadows = !touchFirst;
  if (shadows) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d0804);
  scene.fog = new THREE.Fog(0x120a05, 9, 26);
  const camera = new THREE.PerspectiveCamera(66, 1, 0.05, 80);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.5, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* ---- Light: warm lamps, a little cool spill from the viewport ---- */
  scene.add(new THREE.HemisphereLight(0xffd8a8, 0x2a1a10, 0.8));
  const cool = new THREE.PointLight(0x4aa8d8, 4, 7, 1.6); cool.position.set(0, VIEW.y, ROOM.minZ + 0.6); scene.add(cool);
  const ceilingLamps = [];
  for (const z of [1.4, -2.2, -6.2]) {
    const l = new THREE.PointLight(0xffc27a, 7, 8, 1.7); l.position.set(0, ceilY(0) - 0.55, z); scene.add(l);
    if (shadows && z === -2.2) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.002; }
    ceilingLamps.push(l);
  }

  /* ---- Materials ---- */
  const tex = {
    floor: woodTexture('#3a2414', { w: 512, h: 512, grain: 160, repeat: [3, 6] }),
    wood: woodTexture('#4a2c18'), dark: woodTexture('#2a170c'), panel: panelTexture(),
    plank: woodTexture('#5a361c', { repeat: [1, 6] }),
    rug: rugTexture(), hatch: hatchTexture(), clock: clockTexture(),
  };
  // The floor: planks laid fore and aft.
  {
    const c = tex.floor.image, g = c.getContext('2d');
    for (let x = 0; x < 512; x += 64) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x, 0, 2, 512); }
    for (let i = 0; i < 24; i++) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(Math.floor(rnd(0, 8)) * 64, rnd(0, 512), 64, 2); }
    tex.floor.needsUpdate = true;
  }
  const M = {
    floor: new THREE.MeshStandardMaterial({ map: tex.floor, roughness: 0.7 }),
    wood: new THREE.MeshStandardMaterial({ map: tex.wood, roughness: 0.65 }),
    dark: new THREE.MeshStandardMaterial({ map: tex.dark, roughness: 0.7 }),
    panel: new THREE.MeshStandardMaterial({ map: tex.panel, roughness: 0.7 }),
    plank: new THREE.MeshStandardMaterial({ map: tex.plank, roughness: 0.8 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc99a48, roughness: 0.32, metalness: 0.85 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x5a2416, roughness: 0.55 }),
    green: new THREE.MeshStandardMaterial({ color: 0x1f5a3a, roughness: 0.4, emissive: 0x0a2a18, emissiveIntensity: 0.6 }),
    felt: new THREE.MeshStandardMaterial({ color: 0x2e5a34, roughness: 1 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xcfc4a8, roughness: 1 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x23302f, roughness: 0.5, metalness: 0.6 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xcfe8ff, roughness: 0.25, metalness: 0, transparent: true, opacity: 0.07, depthWrite: false }),
    rug: new THREE.MeshStandardMaterial({ map: tex.rug, roughness: 1 }),
    hatch: new THREE.MeshStandardMaterial({ map: tex.hatch, metalness: 0.5, roughness: 0.5 }),
  };

  const targets = [];
  const tag = (o, data) => { o.traverse(c => { c.userData = data; }); targets.push(o); return o; };
  const obstacles = [];
  const block = (minX, maxX, minZ, maxZ) => obstacles.push({ minX, maxX, minZ, maxZ });
  const cast = m => { if (shadows) { m.castShadow = true; m.receiveShadow = true; } return m; };
  function addBox(w, h, d, mat, x, y, z, parent = scene) {
    const m = cast(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)); m.position.set(x, y, z); parent.add(m); return m;
  }
  function addCyl(rt, rb, h, mat, x, y, z, parent = scene, seg = 12) {
    const m = cast(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat)); m.position.set(x, y, z); parent.add(m); return m;
  }
  function addPlane(w, h, mat, x, y, z, ry = 0, parent = scene) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return m;
  }

  /* ---- The shell: floor, walls, arched planked ceiling ---- */
  const W = ROOM.maxX - ROOM.minX, D = ROOM.maxZ - ROOM.minZ, CZ = (ROOM.maxZ + ROOM.minZ) / 2;
  {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M.floor);
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, CZ); floor.receiveShadow = shadows; scene.add(floor);
    for (const sx of [-1, 1]) {
      const wall = addPlane(D, ROOM.wallH, M.panel, sx * ROOM.maxX, ROOM.wallH / 2, CZ, -sx * Math.PI / 2);
      wall.material = M.panel.clone(); wall.material.map = tex.panel.clone(); wall.material.map.repeat.set(D / 1.6, 1); wall.material.map.wrapS = THREE.RepeatWrapping; wall.material.map.needsUpdate = true;
    }
    // End walls follow the arch.
    for (const [z, ry] of [[ROOM.minZ, 0], [ROOM.maxZ, Math.PI]]) {
      const s = new THREE.Shape();
      s.moveTo(ROOM.minX, 0); s.lineTo(ROOM.maxX, 0); s.lineTo(ROOM.maxX, ROOM.wallH);
      for (let i = 1; i <= 32; i++) { const x = ROOM.maxX - (i / 32) * W; s.lineTo(x, ceilY(x)); }
      s.closePath();
      if (z === ROOM.minZ) { const hole = new THREE.Path(); hole.absarc(0, VIEW.y, VIEW.r, 0, Math.PI * 2, true); s.holes.push(hole); }
      const geo = new THREE.ShapeGeometry(s, 24);
      const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.6, uv.getY(i) / 1.4);
      const wall = new THREE.Mesh(geo, M.wood); wall.position.z = z; wall.rotation.y = ry; wall.receiveShadow = shadows; scene.add(wall);
    }
    // Planks across the arch, with brass ribs every couple of metres.
    const N = 26;
    for (let k = 0; k < N; k++) {
      const x0 = ROOM.minX + (k / N) * W, x1 = ROOM.minX + ((k + 1) / N) * W;
      const y0 = ceilY(x0), y1 = ceilY(x1);
      const len = Math.hypot(x1 - x0, y1 - y0);
      const p = new THREE.Mesh(new THREE.BoxGeometry(len + 0.005, 0.03, D), k % 2 ? M.plank : M.wood);
      p.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 0.015, CZ); p.rotation.z = Math.atan2(y1 - y0, x1 - x0); scene.add(p);
    }
    for (let z = ROOM.minZ + 0.6; z < ROOM.maxZ; z += 2.0) {
      const pts = [];
      for (let i = 0; i <= 24; i++) { const x = ROOM.minX + (i / 24) * W; pts.push(new THREE.Vector3(x, ceilY(x) - 0.03, z)); }
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.03, 6), M.brass));
    }
    // Hanging lamps: brass bells with a warm bulb.
    for (const l of ceilingLamps) {
      const g = new THREE.Group(); g.position.copy(l.position); scene.add(g);
      addCyl(0.008, 0.008, 0.5, M.iron, 0, 0.3, 0, g, 4);
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.22, 0.18, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xc99a48, metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide }));
      shade.position.y = 0.04; g.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: 0xc8a070, toneMapped: false }));
      bulb.position.y = -0.02; g.add(bulb);
    }
    // Skirting and a picture rail.
    for (const sx of [-1, 1]) {
      addBox(0.04, 0.12, D, M.dark, sx * (ROOM.maxX - 0.02), 0.06, CZ);
      addBox(0.06, 0.06, D, M.brass, sx * (ROOM.maxX - 0.03), ROOM.wallH, CZ);
    }
  }

  /* ---- Bookcases down both walls, filled with books ---- */
  const BOOK_COLORS = [0x5a1e1e, 0x1e3a5f, 0x1f4a3a, 0x3a2a5a, 0x6a4a1a, 0x2a2a2a, 0x7a2a1a, 0x24404a, 0x4a3a20, 0x8a6a3a, 0x3a1a2a, 0x1a2a1a, 0xa08050, 0x502030];
  const bookcases = [];
  function bookcase(sx, z0, z1) {
    const len = z1 - z0, cz = (z0 + z1) / 2, x = sx * (ROOM.maxX - SHELF_D / 2);
    const top = 2.42;
    addBox(SHELF_D, top, 0.04, M.dark, x, top / 2, z0); addBox(SHELF_D, top, 0.04, M.dark, x, top / 2, z1);
    addBox(SHELF_D + 0.04, 0.08, len + 0.08, M.wood, x, top + 0.04, cz);           // cornice
    addBox(SHELF_D, 0.12, len, M.dark, x, 0.06, cz);                               // plinth
    const nUp = Math.round(len / 0.95);
    for (let i = 1; i < nUp; i++) addBox(SHELF_D, top, 0.03, M.dark, x, top / 2, z0 + (i / nUp) * len);
    const shelves = [0.12, 0.5, 0.88, 1.26, 1.64, 2.02];
    for (const y of shelves) addBox(SHELF_D, 0.025, len, M.wood, x, y, cz);
    bookcases.push({ sx, z0, z1, shelves, x });
    block(sx > 0 ? ROOM.maxX - SHELF_D - 0.02 : ROOM.minX, sx > 0 ? ROOM.maxX : ROOM.minX + SHELF_D + 0.02, z0 - 0.05, z1 + 0.05);
  }
  // Leave room by the hatch and at the viewport end.
  bookcase(-1, ROOM.minZ + 1.6, -4.8); bookcase(-1, -4.2, 1.7);
  bookcase(1, ROOM.minZ + 1.6, -4.8); bookcase(1, -4.2, 1.7);
  {
    // Every book is one instance of a single box.
    const books = [];
    for (const bc of bookcases) for (const y of bc.shelves.slice(0, -1).concat([bc.shelves.at(-1)])) {
      let z = bc.z0 + 0.04;
      while (z < bc.z1 - 0.06) {
        const t = rnd(0.025, 0.06), h = rnd(0.24, 0.33), d = rnd(0.2, 0.27);
        if (Math.random() < 0.05) { z += rnd(0.06, 0.2); continue; }            // a gap
        if (z + t > bc.z1 - 0.04) break;
        const lean = Math.random() < 0.03 ? bc.sx * rnd(0.15, 0.3) : 0;
        books.push({ x: bc.sx * (ROOM.maxX - 0.03 - d / 2), y: y + 0.0125 + h / 2, z: z + t / 2, t, h, d, lean, c: any(BOOK_COLORS) });
        z += t + 0.002;
      }
    }
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.75 });
    const inst = new THREE.InstancedMesh(geo, mat, books.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
    books.forEach((b, i) => {
      q.setFromEuler(e.set(b.lean, 0, 0));
      m4.compose(new THREE.Vector3(b.x, b.y, b.z), q, new THREE.Vector3(b.d, b.h, b.t));
      inst.setMatrixAt(i, m4);
      inst.setColorAt(i, col.setHex(b.c).multiplyScalar(rnd(0.7, 1.2)));
    });
    inst.receiveShadow = shadows;
    scene.add(inst);
    tag(inst, { id: 'shelf', shelf: true });
  }
  // A rolling library ladder on the port shelves.
  {
    const g = new THREE.Group(); g.position.set(ROOM.minX + SHELF_D + 0.55, 0, -1.4); g.rotation.z = 0.2; scene.add(g);
    for (const dz of [-0.22, 0.22]) addBox(0.04, 2.6, 0.05, M.wood, 0, 1.3, dz, g);
    for (let y = 0.3; y < 2.5; y += 0.32) addBox(0.05, 0.03, 0.44, M.wood, 0, y, 0, g);
    addBox(0.03, 0.03, 4.0, M.brass, ROOM.minX + SHELF_D + 0.03, 2.48, -1.4);   // the rail it runs on
    tag(g, { id: 'ladder', ladder: true });
    block(ROOM.minX + SHELF_D, ROOM.minX + SHELF_D + 0.75, -1.7, -1.1);
  }

  /* ---- The essay desk by the door: every essay, face up ---- */
  const shelfEssays = essays.filter(e => e.object !== 'town');
  const townEssay = essays.find(e => e.object === 'town');
  const essayBooks = [];
  {
    // A waist-high sloping desk, like a museum case without the glass, with
    // the books lying on it face up, tilted toward you as you come in.
    const g = new THREE.Group(); g.position.set(STAND.x, 0, STAND.z); scene.add(g);
    const w = 1.5, rows = shelfEssays.length > 4 ? 2 : 1, slopeD = rows > 1 ? 0.98 : 0.6, tilt = 0.42;
    addBox(w, 0.8, 0.5, M.dark, 0, 0.4, 0, g);
    addBox(w + 0.06, 0.06, 0.56, M.wood, 0, 0.05, 0, g);
    for (const dx of [-1, 1]) addBox(0.05, 0.62, 0.05, M.brass, dx * (w / 2 - 0.05), 0.42, 0.26, g);
    const slope = new THREE.Group(); slope.position.set(0, 0.92, 0); slope.rotation.x = tilt; g.add(slope);
    addBox(w + 0.04, 0.03, slopeD + 0.04, M.wood, 0, 0, 0, slope);
    addBox(w - 0.06, 0.004, slopeD - 0.06, M.felt, 0, 0.017, 0, slope);
    addBox(w + 0.04, 0.035, 0.02, M.brass, 0, 0.03, slopeD / 2 + 0.01, slope); // a lip so nothing slides off
    // The name plate, standing at the back.
    const plate = new THREE.Group(); plate.position.set(0, 1.05 + slopeD * 0.2, -slopeD * 0.42 - 0.04); g.add(plate);
    addBox(0.74, 0.2, 0.025, M.dark, 0, 0, -0.005, plate);
    addPlane(0.68, 0.15, new THREE.MeshStandardMaterial({ map: plaqueTexture('THE ESSAYS', 'pick one up to read it'), metalness: 0.4, roughness: 0.5 }), 0, 0, 0.01, 0, plate);
    for (const dx of [-0.3, 0.3]) addBox(0.02, 0.2, 0.02, M.brass, dx, -0.18, -0.01, plate);
    // A picture light over the desk.
    const spot = new THREE.SpotLight(0xffd6a0, 3.2, 4, 0.7, 0.6, 1.4);
    spot.position.set(STAND.x, 2.4, STAND.z + 0.6); spot.target.position.set(STAND.x, 0.9, STAND.z); scene.add(spot, spot.target);

    const slots = [];
    const rowZ = rows > 1 ? [-0.23, 0.23] : [0];
    rowZ.forEach((z, r) => {
      const n = Math.min(4, Math.max(0, shelfEssays.length - r * 4)); // centre a short row
      for (let i = 0; i < n; i++) slots.push({ x: (i - (n - 1) / 2) * 0.34, z });
    });
    if (!shelfEssays.length) {
      addPlane(0.6, 0.26, new THREE.MeshStandardMaterial({ map: plaqueTexture('Coming soon', 'essays are being written', { bg: '#e9dcb4' }) }), 0, 0.025, 0, -Math.PI / 2, slope).rotation.set(-Math.PI / 2, 0, 0);
    }
    shelfEssays.slice(0, slots.length).forEach((entry, i) => {
      const sl = slots[i];
      const book = new THREE.Group(); book.position.set(sl.x, 0.045, sl.z); book.rotation.set(-Math.PI / 2, 0, rnd(-0.06, 0.06)); slope.add(book);
      const coverMat = new THREE.MeshStandardMaterial({ map: coverTexture(entry, i), roughness: 0.75 });
      const cloth = new THREE.MeshStandardMaterial({ color: new THREE.Color(COVERS[i % COVERS.length][0]), roughness: 0.75 });
      const pages = new THREE.MeshStandardMaterial({ color: 0xefe6cf, roughness: 0.9 });
      // Box faces: +x, -x, +y, -y, +z (the front cover, facing up), -z.
      const mesh = cast(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.4, 0.045), [pages, cloth, pages, pages, coverMat, cloth]));
      book.add(mesh);
      const data = { id: 'essay-' + entry.essay, essay: entry };
      tag(book, data);
      essayBooks.push({ book, data, base: book.position.clone() });
    });
    block(STAND.x - w / 2 - 0.05, STAND.x + w / 2 + 0.05, STAND.z - 0.5, STAND.z + 0.4);
  }

  /* ---- The reading table, with lamps and the model town ---- */
  const tableLamps = [];
  {
    const g = new THREE.Group(); g.position.set(TABLE.x, 0, TABLE.z); scene.add(g);
    addBox(TABLE.w, 0.06, TABLE.d, M.wood, 0, TABLE.h, 0, g);
    addBox(TABLE.w - 0.1, 0.012, TABLE.d - 0.1, M.felt, 0, TABLE.h + 0.035, 0, g);
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) addBox(0.07, TABLE.h, 0.07, M.dark, dx * (TABLE.w / 2 - 0.08), TABLE.h / 2, dz * (TABLE.d / 2 - 0.1), g);
    addBox(0.04, 0.08, TABLE.d - 0.3, M.dark, 0, 0.2, 0, g);
    // Chairs, two a side.
    for (const sx of [-1, 1]) for (const dz of [-0.75, 0.75]) {
      const c = new THREE.Group(); c.position.set(sx * 0.85, 0, dz); c.rotation.y = sx * Math.PI / 2; g.add(c);
      addBox(0.46, 0.05, 0.44, M.leather, 0, 0.47, 0, c);
      addBox(0.46, 0.55, 0.05, M.dark, 0, 0.78, 0.22, c);
      for (const lx of [-0.2, 0.2]) for (const lz of [-0.19, 0.19]) addBox(0.04, 0.46, 0.04, M.dark, lx, 0.23, lz, c);
    }
    // Banker's lamps.
    for (const [lx, dz] of [[-0.32, 0.55], [0.34, 0.3]]) {
      const l = new THREE.Group(); l.position.set(lx, TABLE.h + 0.03, dz); if (lx > 0) l.rotation.y = Math.PI; g.add(l);
      addCyl(0.07, 0.08, 0.02, M.brass, 0, 0.01, 0, l, 20);
      addCyl(0.012, 0.012, 0.3, M.brass, 0, 0.16, 0, l, 8);
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.32, 20, 1, false, 0, Math.PI), M.green);
      shade.rotation.z = Math.PI / 2; shade.rotation.y = Math.PI / 2; shade.position.set(0.04, 0.32, 0); l.add(shade);
      const bulbGlow = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.01, 0.26), new THREE.MeshBasicMaterial({ color: 0xb08850, toneMapped: false }));
      bulbGlow.position.set(0.04, 0.29, 0); l.add(bulbGlow);
      const pl = new THREE.PointLight(0xffd090, 1.1, 2.0, 2); pl.position.set(0.06, 0.25, 0); l.add(pl);
      tableLamps.push({ pl, bulbGlow, on: true });
      tag(l, { id: 'lamp' + dz, lamp: tableLamps.length - 1 });
    }
    // An open book and someone's spectacles.
    const ob = new THREE.Group(); ob.position.set(-0.05, TABLE.h + 0.045, 0.95); ob.rotation.y = 0.2; g.add(ob);
    for (const s of [-1, 1]) { const p = addBox(0.2, 0.02, 0.28, M.paper, s * 0.1, 0.01, 0, ob); p.rotation.z = s * -0.06; }
    addBox(0.42, 0.012, 0.3, M.leather, 0, -0.002, 0, ob);
    const specs = new THREE.Group(); specs.position.set(0.18, 0.03, -0.18); ob.add(specs);
    for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.003, 6, 18), M.brass); r.rotation.x = Math.PI / 2; r.position.x = s * 0.03; specs.add(r); }
    tag(ob, { id: 'openbook', openbook: true });
    block(TABLE.x - 1.15, TABLE.x + 1.15, TABLE.z - TABLE.d / 2 - 0.05, TABLE.z + TABLE.d / 2 + 0.05);
  }

  /* The model town: house, duplex, triplex, fourplex, courtyard flats and a
     tower at the back. The middle of the street is the point. */
  let town = null;
  if (townEssay) {
    const g = new THREE.Group(); g.position.set(TABLE.x - 0.02, TABLE.h + 0.045, TABLE.z - 0.72); g.scale.setScalar(1.3); scene.add(g);
    addBox(0.72, 0.03, 0.9, new THREE.MeshStandardMaterial({ color: 0x6a8a4a, roughness: 1 }), 0, 0.015, 0, g);
    addBox(0.12, 0.004, 0.9, new THREE.MeshStandardMaterial({ color: 0x4a4a48, roughness: 1 }), 0, 0.032, 0, g);   // the street
    const roofs = [0x8a3a2a, 0x3a4a5a, 0x6a4a2a, 0x2a3a2a];
    const walls = [0xe8dcc0, 0xc8d8e0, 0xe0c8a8, 0xd8d0b8, 0xb8c8a8, 0xf0e0d0];
    function bldg(x, z, w, d, floors, doors, i, flatRoof = false) {
      const b = new THREE.Group(); b.position.set(x, 0.03, z); g.add(b);
      const h = floors * 0.045;
      addBox(w, h, d, new THREE.MeshStandardMaterial({ color: walls[i % walls.length], roughness: 0.9 }), 0, h / 2, 0, b);
      if (flatRoof) addBox(w + 0.006, 0.008, d + 0.006, new THREE.MeshStandardMaterial({ color: 0x5a5a58 }), 0, h + 0.004, 0, b);
      else {
        const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.0001, w * 0.72, 0.05, 4, 1), new THREE.MeshStandardMaterial({ color: roofs[i % roofs.length], roughness: 0.8 }));
        roof.rotation.y = Math.PI / 4; roof.scale.z = d / w; roof.position.y = h + 0.025; b.add(roof);
      }
      const side = x < 0 ? 1 : -1;
      for (let k = 0; k < doors; k++) addBox(0.004, 0.026, 0.014, new THREE.MeshStandardMaterial({ color: 0x3a2414 }), side * (w / 2 + 0.002), 0.013, -d / 2 + (k + 0.5) * (d / doors), b);
      for (let f = 0; f < floors; f++) addBox(0.003, 0.012, d * 0.7, new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffc060, emissiveIntensity: 0.7 }), side * (w / 2 + 0.002), 0.03 + f * 0.045, 0, b);
      return b;
    }
    bldg(-0.2, 0.33, 0.12, 0.12, 1, 1, 0);      // a house
    bldg(-0.2, 0.13, 0.13, 0.16, 2, 2, 1);      // duplex
    bldg(-0.2, -0.08, 0.13, 0.14, 3, 1, 2);     // triplex
    bldg(-0.2, -0.3, 0.15, 0.16, 2, 2, 3);      // fourplex
    bldg(0.2, 0.3, 0.12, 0.14, 2, 2, 4);        // a townhouse pair
    // Courtyard flats: a U round a little garden.
    {
      bldg(0.25, 0.05, 0.1, 0.05, 2, 1, 5); bldg(0.25, -0.13, 0.1, 0.05, 2, 1, 5); bldg(0.29, -0.04, 0.03, 0.13, 2, 0, 5, true);
      addCyl(0.012, 0.012, 0.03, new THREE.MeshStandardMaterial({ color: 0x2a6a2a }), 0.23, 0.05, -0.04, g, 8); }
    bldg(0.22, -0.34, 0.14, 0.12, 6, 1, 1, true); // and the tower the middle sits between
    for (let k = 0; k < 9; k++) {                 // little trees along the street
      const tz = -0.4 + k * 0.1, tx = k % 2 ? 0.075 : -0.075;
      addCyl(0.003, 0.003, 0.02, M.dark, tx, 0.04, tz, g, 5);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), new THREE.MeshStandardMaterial({ color: 0x3a6a2a, roughness: 1 })); crown.position.set(tx, 0.06, tz); g.add(crown);
    }
    const plaque = addPlane(0.32, 0.08, new THREE.MeshStandardMaterial({ map: plaqueTexture(townEssay.title.toUpperCase(), townEssay.draft ? 'an essay in the works' : 'an essay', { w: 640 }), metalness: 0.6, roughness: 0.35 }), 0, 0.03, 0.47, 0, g);
    plaque.rotation.x = -0.9;
    // Under a glass case, so it reads as a model.
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.3, 0.94), M.glass); glass.position.y = 0.18; g.add(glass);
    for (const dx of [-0.38, 0.38]) for (const dz of [-0.47, 0.47]) addBox(0.012, 0.3, 0.012, M.brass, dx, 0.18, dz, g);
    town = g;
    tag(g, { id: 'town', essay: townEssay, town: true });
  }

  /* ---- The viewport onto the deep, armchairs and a globe ---- */
  const deepMat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
      void main(){
        vec2 uv = vUv;
        vec3 col = mix(vec3(0.0, 0.03, 0.06), vec3(0.02, 0.22, 0.32), smoothstep(0.0, 1.0, uv.y));
        // Light shafts from far above.
        float rays = 0.0;
        for (int i = 0; i < 3; i++) { float fi = float(i); rays += smoothstep(0.08, 0.0, abs(uv.x - 0.25 - fi * 0.22 - sin(time * 0.1 + fi) * 0.06 - (1.0 - uv.y) * 0.15)); }
        col += vec3(0.1, 0.3, 0.35) * rays * uv.y * 0.6;
        // Sea floor and its shadows.
        float floorY = 0.22 + noise(vec2(uv.x * 6.0, 1.0)) * 0.08;
        col = mix(col, vec3(0.03, 0.08, 0.08) + noise(uv * 30.0) * 0.03, smoothstep(floorY + 0.01, floorY - 0.01, uv.y));
        // Kelp swaying on the floor.
        for (int i = 0; i < 5; i++) { float fi = float(i); float kx = 0.12 + fi * 0.19 + sin(fi * 7.0) * 0.04;
          float sway = sin(time * 0.7 + fi * 2.0 + uv.y * 6.0) * 0.02 * uv.y;
          float k = smoothstep(0.012, 0.0, abs(uv.x - kx - sway)) * step(uv.y, floorY + 0.25 + sin(fi * 3.0) * 0.1);
          col = mix(col, vec3(0.02, 0.18, 0.1), k * 0.85); }
        // A slow fish or two.
        for (int i = 0; i < 3; i++) { float fi = float(i);
          float fx = fract(time * (0.015 + fi * 0.008) + fi * 0.37) * 1.4 - 0.2;
          float fy = 0.45 + fi * 0.13 + sin(time * 0.5 + fi) * 0.02;
          vec2 d = (uv - vec2(fx, fy)) * vec2(1.0, 2.6);
          float body = smoothstep(0.03, 0.02, length(d));
          float tail = smoothstep(0.02, 0.0, abs(d.y) - (fx - uv.x - 0.025) * 0.8) * step(uv.x, fx - 0.02) * step(fx - 0.06, uv.x);
          col = mix(col, vec3(0.05, 0.12, 0.15), max(body, tail) * 0.8); }
        // Drifting motes.
        vec2 g = uv * vec2(40.0, 30.0) + vec2(0.0, time * 0.3);
        float m = step(0.985, hash(floor(g))) * smoothstep(0.5, 0.0, length(fract(g) - 0.5));
        col += vec3(0.5, 0.8, 0.9) * m * 0.5;
        float vig = smoothstep(0.75, 0.3, length(uv - 0.5));
        gl_FragColor = vec4(col * (0.6 + 0.6 * vig), 1.0);
      }`,
  });
  {
    const deep = new THREE.Mesh(new THREE.CircleGeometry(VIEW.r, 48), deepMat);
    deep.position.set(0, VIEW.y, ROOM.minZ - 0.08); scene.add(deep);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(VIEW.r + 0.05, 0.09, 12, 64), M.brass); ring.position.set(0, VIEW.y, ROOM.minZ + 0.03); scene.add(ring);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), M.brass); b.position.set(Math.cos(a) * (VIEW.r + 0.2), VIEW.y + Math.sin(a) * (VIEW.r + 0.2), ROOM.minZ + 0.04); scene.add(b);
    }
    const glass = new THREE.Mesh(new THREE.CircleGeometry(VIEW.r, 48), new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.06, roughness: 0, metalness: 0.2 }));
    glass.position.set(0, VIEW.y, ROOM.minZ + 0.01); scene.add(glass);
    tag(deep, { id: 'viewport', viewport: true });
    // The rug and two armchairs angled at the window.
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.2), M.rug); rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.004, ROOM.minZ + 2.4); rug.receiveShadow = shadows; scene.add(rug);
    for (const sx of [-1, 1]) {
      const c = new THREE.Group(); c.position.set(sx * 0.85, 0, ROOM.minZ + 2.3); c.rotation.y = Math.PI + sx * -0.45; scene.add(c);
      addBox(0.8, 0.42, 0.78, M.leather, 0, 0.21, 0, c);
      addBox(0.8, 0.62, 0.18, M.leather, 0, 0.72, 0.32, c);
      for (const ax of [-0.36, 0.36]) addBox(0.14, 0.26, 0.78, M.leather, ax, 0.55, 0, c);
      for (let k = 0; k < 9; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), M.brass); b.position.set(-0.3 + (k % 3) * 0.3, 0.6 + Math.floor(k / 3) * 0.16, 0.225); c.add(b); }
      tag(c, { id: 'chair' + sx, armchair: true });
      block(sx * 0.85 - 0.5, sx * 0.85 + 0.5, ROOM.minZ + 1.8, ROOM.minZ + 2.8);
    }
    // A side table between them with a globe.
    addCyl(0.22, 0.22, 0.03, M.wood, 0, 0.55, ROOM.minZ + 1.75);
    addCyl(0.03, 0.05, 0.55, M.dark, 0, 0.275, ROOM.minZ + 1.75, scene, 10);
    block(-0.28, 0.28, ROOM.minZ + 1.45, ROOM.minZ + 2.05);
  }
  const globe = new THREE.Group(); globe.position.set(0, 0.57, ROOM.minZ + 1.75); scene.add(globe);
  let globeSpin = 0, globeBall = null;
  {
    addCyl(0.06, 0.08, 0.03, M.brass, 0, 0.015, 0, globe, 16);
    addCyl(0.008, 0.008, 0.08, M.brass, 0, 0.06, 0, globe, 6);
    const c = canvas(256, 128), g2 = c.getContext('2d');
    g2.fillStyle = '#c8b88a'; g2.fillRect(0, 0, 256, 128);
    g2.fillStyle = '#6a7a4a';
    for (let i = 0; i < 26; i++) { g2.beginPath(); g2.ellipse(rnd(0, 256), rnd(20, 108), rnd(8, 30), rnd(5, 18), rnd(0, 3), 0, Math.PI * 2); g2.fill(); }
    g2.strokeStyle = 'rgba(60,40,20,0.35)'; for (let x = 0; x < 256; x += 21) { g2.beginPath(); g2.moveTo(x, 0); g2.lineTo(x, 128); g2.stroke(); }
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), new THREE.MeshStandardMaterial({ map: texture(c), roughness: 0.6 }));
    ball.position.y = 0.22; ball.rotation.z = 0.4; globe.add(ball);
    const mer = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.006, 6, 32, Math.PI * 1.2), M.brass); mer.position.y = 0.22; mer.rotation.z = 0.4 - 0.6; globe.add(mer);
    globeBall = ball; // tag() below replaces userData, so keep the ball here
    tag(globe, { id: 'globe', globe: true });
  }

  /* ---- The hatch back to the control room, and the ship's clock ---- */
  let hatchWheel;
  {
    const g = new THREE.Group(); g.position.set(HATCH.x, 0, HATCH.z - 0.01); g.rotation.y = Math.PI; scene.add(g);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.075, 10, 48), M.brass); ring.scale.set(0.56, 0.98, 1); ring.position.set(0, 1.08, 0.04); g.add(ring);
    const door = new THREE.Mesh(new THREE.CircleGeometry(1, 48), M.hatch); door.scale.set(0.52, 0.94, 1); door.position.set(0, 1.08, 0.03); g.add(door);
    hatchWheel = new THREE.Group(); hatchWheel.position.set(0, 1.08, 0.1); g.add(hatchWheel);
    hatchWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 6, 24), M.brass));
    for (let i = 0; i < 3; i++) { const s = addBox(0.4, 0.025, 0.025, M.brass, 0, 0, 0, hatchWheel); s.rotation.z = (i / 3) * Math.PI; }
    tag(g, { id: 'hatch', hatch: true });
    // The clock keeps the visitor's own time.
    const clock = new THREE.Group(); clock.position.set(1.25, 2.0, HATCH.z - 0.03); clock.rotation.y = Math.PI; scene.add(clock);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.18, 32), new THREE.MeshStandardMaterial({ map: tex.clock, roughness: 0.5 })); face.position.z = 0.03; clock.add(face);
    const bez = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.03, 10, 32), M.brass); bez.position.z = 0.03; clock.add(bez);
    tex.clock.userData.draw(new Date());
    tag(clock, { id: 'clock', clock: true });
    // And a framed notice on the other side.
    const sign = addPlane(0.62, 0.4, new THREE.MeshStandardMaterial({ map: plaqueTexture('QUIET PLEASE', 'the captain is reading', { w: 512, h: 330, bg: '#e9dcb4' }), roughness: 0.8 }), -1.25, 1.9, HATCH.z - 0.03, Math.PI);
    void sign;
  }

  /* ---- A crewmate reading in one of the armchairs ---- */
  const crew = createCrowd({ THREE, scene, shadows: false, getPlayer: () => player, tag: (o, data) => tag(o, data) });
  disposables.push({ dispose: crew.dispose });
  crew.sitter({ style: 'uniform', top: 0x1e2a48, bottom: 0x161c30, hair: 'short', glasses: true, data: { role: 'reader' } }, -0.85, ROOM.minZ + 2.3, Math.PI + 0.45, 0.42, 'idle');

  /* ---- Resize ---- */
  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 78 : 66;
    camera.updateProjectionMatrix();
  }
  resize();
  on(window, 'resize', resize);

  /* ---- Player ---- */
  // Coming back from an essay puts you where you were standing.
  let spot = null;
  try {
    const s = JSON.parse(sessionStorage.getItem(SPOT_KEY) || 'null');
    const back = performance.getEntriesByType?.('navigation')[0]?.type === 'back_forward';
    if (s && Date.now() - s.t < 45 * 60 * 1000 && (back || /\/read\//.test(document.referrer))) spot = s;
  } catch (e) { /* no saved spot */ }
  const player = spot ? { x: spot.x, z: spot.z, yaw: spot.yaw, pitch: spot.pitch } : { x: 0, z: HATCH.z - 1.1, yaw: 0, pitch: -0.22 };
  const keys = new Set();
  const move = { x: 0, y: 0 };
  let hovered = null, bob = 0, leaving = false;

  function blocked(x, z) {
    const r = 0.26;
    if (x < ROOM.minX + r || x > ROOM.maxX - r || z < ROOM.minZ + r + 0.1 || z > ROOM.maxZ - r - 0.1) return true;
    for (const b of obstacles) if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return true;
    return crew.blocks(x, z);
  }
  function placeCamera() {
    camera.position.set(player.x, EYE + Math.sin(bob) * (reduceMotion ? 0 : 0.02), player.z);
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  }
  placeCamera();

  /* ---- Input ---- */
  const SENS = 0.0022;
  const mouse = pointerLook({
    el: cv, signal: ac.signal,
    onLook(dx, dy) {
      player.yaw -= dx * SENS;
      player.pitch = THREE.MathUtils.clamp(player.pitch - dy * SENS, -1.2, 1.2);
    },
    onClick() { use(); },
    onChange(locked) { if (!locked) keys.clear(); else help.classList.add('fade'); syncLockUi(); },
  });
  function syncLockUi() {
    crosshair.hidden = !mouse.locked;
    resumeEl.hidden = !(mouse.supported && !mouse.locked) || leaving;
  }
  syncLockUi();

  const MOVE_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'];
  on(window, 'keydown', e => {
    const k = e.key.toLowerCase();
    if (k === 'escape') return;
    if (k === 'e' || k === 'enter') { e.preventDefault(); use(); return; }
    if (k === 'm') { toggleSound(); return; }
    if (MOVE_KEYS.includes(k)) { keys.add(k); if (k.startsWith('arrow')) e.preventDefault(); }
  });
  on(window, 'keyup', e => keys.delete(e.key.toLowerCase()));
  on(window, 'blur', () => keys.clear());

  const pointers = new Map();
  on(cv, 'pointerdown', e => {
    if (e.pointerType === 'mouse' && mouse.supported) return;
    cv.setPointerCapture(e.pointerId);
    const kind = e.pointerType === 'touch' && e.clientX < root.clientWidth * 0.45 ? 'stick' : 'look';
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
      knob.style.transform = `translate(calc(-50% + ${vx}px), calc(-50% + ${vy}px))`;
    } else {
      const s = e.pointerType === 'touch' ? 0.006 : 0.0045;
      player.yaw -= dx * s;
      player.pitch = THREE.MathUtils.clamp(player.pitch - dy * s, -1.2, 1.2);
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
    else if (audio.enable()) { localStorage.setItem(SOUND_KEY, 'on'); flashHint('Sound on. The ship\'s clock, and the hull settling now and then'); }
    soundBtn.setAttribute('aria-pressed', String(audio.on));
    soundBtn.innerHTML = audio.on ? '&#128266; Sound on' : '&#128263; Sound off';
  }
  if (localStorage.getItem(SOUND_KEY) === 'on' && audio.enable()) {
    soundBtn.setAttribute('aria-pressed', 'true'); soundBtn.innerHTML = '&#128266; Sound on';
  }
  $('.lib-hud').addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'exit') goBelow();
    else if (act === 'sound') toggleSound();
  }, { signal: ac.signal });

  /* ---- Looking at and using things ---- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const REACH = { viewport: 9, clock: 5, town: 3.6, person: 4 };
  function hitAt(x, y) {
    ray.setFromCamera(ndc.set(x, y), camera);
    ray.far = 12;
    const hit = ray.intersectObjects(targets, true)[0];
    if (!hit) return null;
    const d = hit.object.userData;
    if (hit.distance > (REACH[d.person ? 'person' : d.id] || (d.essay ? 3.6 : 3.2))) return null;
    return d;
  }
  function pick(cx, cy) {
    const r = cv.getBoundingClientRect();
    return hitAt(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  }
  const timeNow = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  function describe(d) {
    const verb = touchFirst ? 'tap' : 'click or E';
    if (!d) return '';
    if (d.essay) return `<b>${escHtml(d.essay.title)}</b>${d.essay.draft ? ' (in the works)' : ''} &middot; ${verb} to read`;
    if (d.hatch) return `<b>Hatch to the control room</b> &middot; ${verb} to go back`;
    if (d.shelf) return `<b>The ship's library</b> &middot; manuals, novels and old charts. The essays are on the desk by the door`;
    if (d.lamp != null) return `<b>Reading lamp</b> &middot; ${verb} to switch it ${tableLamps[d.lamp].on ? 'off' : 'on'}`;
    if (d.globe) return `<b>A globe</b> &middot; ${verb} to give it a spin`;
    if (d.clock) return `<b>Ship's clock</b> &middot; it's ${timeNow()}`;
    if (d.viewport) return `<b>The viewport</b> &middot; the deep, going by`;
    if (d.armchair) return `<b>An armchair</b> &middot; worn in, facing the window`;
    if (d.openbook) return `<b>Someone's book, left open</b> &middot; ${verb} to look`;
    if (d.ladder) return `<b>The library ladder</b> &middot; for the top shelves`;
    if (d.person) return `<b>A crewmate, reading</b> &middot; ${verb} to say hello`;
    return '';
  }
  function escHtml(s) { return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])); }

  // A message shown for a while instead of what's under the crosshair.
  let hintTimer = 0, hintHeld = false;
  function flashHint(html, ms = 3000) {
    hint.innerHTML = html; hint.hidden = false; hintHeld = true;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { hintHeld = false; hovered = undefined; }, ms);
  }

  function openEssay(entry) {
    if (leaving) return;
    leaving = true;
    audio.page();
    try { sessionStorage.setItem(SPOT_KEY, JSON.stringify({ x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch, t: Date.now() })); } catch (e) { /* private mode */ }
    const lift = essayBooks.find(b => b.data.essay === entry);
    if (lift) lift.lift = 1;
    flashHint(`Opening <b>${escHtml(entry.title)}</b>&hellip;`, 3000);
    later(() => { mouse.unlock(); location.href = `/archive/read/?e=${encodeURIComponent(entry.essay)}&from=/archive/library/`; }, reduceMotion ? 50 : 420);
  }
  function goBelow() {
    if (leaving) return;
    leaving = true;
    audio.clunk();
    flashHint('Back through the hatch to the control room&hellip;', 3000);
    hatchSpin = 0.7;
    later(() => { mouse.unlock(); onExit(); }, 650);
  }
  let hatchSpin = 0;

  function use(d = hovered) {
    if (!d || leaving) return;
    if (d.essay) openEssay(d.essay);
    else if (d.hatch) goBelow();
    else if (d.lamp != null) {
      const l = tableLamps[d.lamp]; l.on = !l.on;
      l.pl.visible = l.on; l.bulbGlow.visible = l.on;
      audio.click(900, 0.08, 0.05);
      hovered = undefined; // refresh the hint (on / off)
    } else if (d.globe) { globeSpin = 9; audio.click(600, 0.04, 0.2); flashHint('The globe spins. It stops somewhere in the Pacific, as it always does', 3000); }
    else if (d.openbook) flashHint('<i>&ldquo;The best time to plant a tree was twenty years ago. The second best time is now.&rdquo;</i> Someone has underlined it twice', 4500);
    else if (d.person) { crew.greet(d); flashHint('They look up from their book and wave, then go back to reading', 3000); }
    else if (d.clock) flashHint(`The ship's clock says ${timeNow()}. It keeps your time, wherever you are`, 3000);
  }

  // Coming back via the browser's Back button can restore this page as it
  // was left, mid-departure; let it be used again.
  on(window, 'pageshow', e => { if (e.persisted) { leaving = false; essayBooks.forEach(b => { b.lift = 0; }); syncLockUi(); } });

  /* ---- Loop ---- */
  const clock = new THREE.Clock();
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), step = new THREE.Vector3();
  let raf = 0, clockTimer = 0;

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;

    let mx = move.x, mz = move.y;
    if (keys.has('a')) mx -= 1;
    if (keys.has('d')) mx += 1;
    if (keys.has('w') || keys.has('arrowup')) mz -= 1;
    if (keys.has('s') || keys.has('arrowdown')) mz += 1;
    const len = Math.hypot(mx, mz);
    if (len > 0.05 && !leaving) {
      const speed = (keys.has('shift') ? 3.6 : 2.2) * Math.min(1, len);
      fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
      right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
      step.set(0, 0, 0).addScaledVector(right, mx).addScaledVector(fwd, -mz).normalize().multiplyScalar(speed * dt);
      const bx = player.x, bz = player.z;
      const stuck = blocked(player.x, player.z);
      if (stuck || !blocked(player.x + step.x, player.z)) player.x += step.x;
      if (stuck || !blocked(player.x, player.z + step.z)) player.z += step.z;
      player.x = THREE.MathUtils.clamp(player.x, ROOM.minX + 0.3, ROOM.maxX - 0.3);
      player.z = THREE.MathUtils.clamp(player.z, ROOM.minZ + 0.4, ROOM.maxZ - 0.4);
      bob += Math.hypot(player.x - bx, player.z - bz) * 6.5;
    }
    if (keys.has('arrowleft')) player.yaw += dt * 2;
    if (keys.has('arrowright')) player.yaw -= dt * 2;
    placeCamera();

    crew.update(dt, t);
    const next = hitAt(0, 0);
    if (hovered === undefined || (next?.id) !== (hovered?.id)) {
      hovered = next;
      if (!hintHeld && !leaving) { const html = describe(hovered); hint.innerHTML = html; hint.hidden = !html; }
    }

    deepMat.uniforms.time.value = reduceMotion ? 0 : t;
    // The essay you're looking at leans out a little to meet you.
    for (const b of essayBooks) {
      const want = b.lift ? 0.12 : hovered === b.data ? 0.05 : 0;
      b.cur = (b.cur || 0) + (want - (b.cur || 0)) * Math.min(1, dt * 10);
      b.book.position.y = b.base.y + b.cur;
    }
    if (globeSpin > 0) { globeBall.rotation.y += globeSpin * dt; globeSpin = Math.max(0, globeSpin - dt * 3); }
    if (hatchSpin > 0) { hatchWheel.rotation.z += dt * 9; hatchSpin -= dt; }
    if ((clockTimer -= dt) <= 0) { clockTimer = 10; tex.clock.userData.draw(new Date()); }
    for (const l of ceilingLamps) l.intensity = 7 * (0.97 + Math.sin(t * 3 + l.position.z) * 0.015);
    audio.tick(dt);

    composer.render();
  }

  on(document, 'visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (!raf) { clock.getDelta(); frame(); }
  });
  frame();

  if (new URLSearchParams(location.search).has('debug')) window.__library = { scene, camera, player, THREE, use, openEssay };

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
    Object.values(tex).forEach(t => t.dispose?.());
    disposables.forEach(d => d.dispose());
    composer.dispose?.();
    renderer.dispose();
    renderer.forceContextLoss();
    root.innerHTML = '';
  };
}
