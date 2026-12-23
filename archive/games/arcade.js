/* Arcade view for /games/.
   A walkable, cyberpunk arcade built in three.js. Every game card becomes an
   arcade cabinet: its title is on the lit marquee, its screen runs a little
   attract loop, and walking up to it (or tapping it) lets you "insert a coin"
   and play. Sound is synthesized with Web Audio and stays off until you tap
   the sound button.

   Usage: startArcade({ root, games, onExit }) -> returns a stop() function.
   games: [{ title, href, excerpt, tags, status }] */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { pointerLook } from '/archive/assets/pointer-look.js';
import { createCrowd, GREETINGS } from '/archive/assets/people.js';

const NEON = ['#3df2ff', '#ff3ec8', '#e8ff3a', '#9b6bff', '#ff8a3d', '#3dff9a'];
const EYE = 1.6;
const SOUND_KEY = 'arcade-sound';
const MUSIC_KEY = 'arcade-music';
const FONT = '"Chakra Petch", system-ui, sans-serif';
const MONO = '"Share Tech Mono", ui-monospace, monospace';

/* -------------------------------------------------------------------------
   Sound: everything is synthesized, nothing to download.
   ------------------------------------------------------------------------- */
class Sfx {
  constructor() { this.ctx = null; this.on = false; }

  enable() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.7;
      this.master.connect(this.ctx.destination);
      this.noise = this.makeNoise();
      this.startAmbience();
    }
    this.ctx.resume();
    this.master.gain.setTargetAtTime(0.7, this.ctx.currentTime, 0.05);
    this.on = true;
    return true;
  }

  disable() {
    this.on = false;
    if (this.ctx) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
  }

  close() { if (this.ctx) this.ctx.close(); this.ctx = null; this.on = false; }

  makeNoise() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { // brown-ish noise: soft rain and HVAC
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
    return buf;
  }

  startAmbience() {
    const c = this.ctx;
    // The jukebox carries the music now; the room itself just has a neon buzz.
    // Neon tube buzz.
    const hum = c.createOscillator(); hum.type = 'square'; hum.frequency.value = 120;
    const hb = c.createBiquadFilter(); hb.type = 'bandpass'; hb.frequency.value = 240; hb.Q.value = 8;
    const hg = c.createGain(); hg.gain.value = 0.006;
    hum.connect(hb).connect(hg).connect(this.master); hum.start();
  }

  tone(freq, dur, { type = 'square', vol = 0.12, slide = 0, at = 0, dest } = {}) {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest || this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  step() {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.value = 180 + Math.random() * 160; bp.Q.value = 1.2;
    const g = c.createGain();
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    s.connect(bp).connect(g).connect(this.master);
    s.start(t, Math.random()); s.stop(t + 0.1);
  }

  powerUp() { [220, 330, 440, 660, 880].forEach((f, i) => this.tone(f, 0.12, { at: i * 0.06, vol: 0.07, type: 'sawtooth' })); }
  hover()   { this.tone(1400, 0.04, { vol: 0.04 }); }
  select()  { this.tone(523, 0.08, { vol: 0.08 }); this.tone(784, 0.12, { at: 0.07, vol: 0.08 }); }
  back()    { this.tone(500, 0.14, { slide: -260, vol: 0.07 }); }
  pop()   { this.tone(320, 0.09, { slide: 520, vol: 0.09, type: 'sine' }); }
  clink() { this.tone(2200, 0.25, { type: 'sine', vol: 0.05 }); this.tone(3300, 0.2, { type: 'sine', vol: 0.03, at: 0.01 }); }
  ding()  { this.tone(1046, 0.5, { type: 'triangle', vol: 0.07 }); this.tone(1568, 0.6, { type: 'triangle', vol: 0.05, at: 0.12 }); }
  crunch() {
    if (!this.on) return;
    const c = this.ctx;
    for (let i = 0; i < 3; i++) {
      const t = c.currentTime + i * 0.07 + Math.random() * 0.02;
      const s = c.createBufferSource(); s.buffer = this.noise;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400 + Math.random() * 1600; bp.Q.value = 0.8;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.2, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      s.connect(bp).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + 0.07);
    }
  }
  coin() {
    this.tone(988, 0.08, { vol: 0.1 });
    this.tone(1319, 0.42, { at: 0.08, vol: 0.1 });
    this.tone(2637, 0.3, { at: 0.5, vol: 0.05, type: 'triangle', slide: 400 });
  }

  /* A short chiptune phrase from a cabinet, panned to where it stands. */
  attract(cab, listener) {
    if (!this.on) return;
    const c = this.ctx;
    const p = c.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1; p.rolloffFactor = 1.6;
    setPos(p, cab.screenWorld);
    p.connect(this.master);
    const scale = cab.melody;
    const n = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const f = scale[Math.floor(Math.random() * scale.length)];
      this.tone(f, 0.11, { at: i * 0.11, vol: 0.06, dest: p, type: i % 2 ? 'square' : 'triangle' });
    }
    setTimeout(() => p.disconnect(), 1500);
    this.listen(listener);
  }

  listen(cam) {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd);
    if (l.positionX) {
      l.positionX.value = cam.position.x; l.positionY.value = cam.position.y; l.positionZ.value = cam.position.z;
      l.forwardX.value = fwd.x; l.forwardY.value = fwd.y; l.forwardZ.value = fwd.z;
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    } else {
      l.setPosition(cam.position.x, cam.position.y, cam.position.z);
      l.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0);
    }
  }
}

function setPos(node, v) {
  if (node.positionX) { node.positionX.value = v.x; node.positionY.value = v.y; node.positionZ.value = v.z; }
  else node.setPosition(v.x, v.y, v.z);
}

/* -------------------------------------------------------------------------
   Canvas textures
   ------------------------------------------------------------------------- */
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function texture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function fitFont(g, text, maxW, size, weight = 700, family = FONT) {
  let s = size;
  do { g.font = `${weight} ${s}px ${family}`; s -= 2; } while (g.measureText(text).width > maxW && s > 10);
}

function marqueeTexture(title, color) {
  const c = canvas(512, 160), g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, '#120c1e'); grad.addColorStop(1, '#05040a');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 160);
  // Hazard stripes along the bottom edge.
  g.save(); g.globalAlpha = 0.35; g.fillStyle = color;
  for (let x = -40; x < 560; x += 28) { g.beginPath(); g.moveTo(x, 160); g.lineTo(x + 14, 160); g.lineTo(x + 30, 144); g.lineTo(x + 16, 144); g.fill(); }
  g.restore();
  const text = title.toUpperCase();
  fitFont(g, text, 470, 64);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = color; g.shadowBlur = 24;
  g.strokeStyle = color; g.lineWidth = 3; g.strokeText(text, 256, 72);
  g.shadowBlur = 8; g.fillStyle = '#ffffff'; g.fillText(text, 256, 72);
  g.shadowBlur = 0; g.strokeStyle = color; g.lineWidth = 4; g.strokeRect(6, 6, 500, 148);
  return texture(c);
}

function signTexture() {
  const c = canvas(1024, 300), g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 150px ${FONT}`;
  g.shadowColor = '#ff3ec8'; g.shadowBlur = 40;
  g.strokeStyle = '#ff3ec8'; g.lineWidth = 7; g.strokeText('GARDEN', 512, 100);
  g.shadowBlur = 12; g.strokeStyle = '#ffd6f4'; g.lineWidth = 2.5; g.strokeText('GARDEN', 512, 100);
  g.font = `400 70px ${MONO}`;
  g.shadowColor = '#3df2ff'; g.shadowBlur = 28;
  g.fillStyle = '#bff9ff'; g.fillText('// ARCADE · INSERT COIN', 512, 230);
  return texture(c);
}

function exitTexture() {
  const c = canvas(256, 96), g = c.getContext('2d');
  g.fillStyle = '#04120a'; g.fillRect(0, 0, 256, 96);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 40px ${FONT}`; g.shadowColor = '#3dff9a'; g.shadowBlur = 20;
  g.fillStyle = '#c8ffe0'; g.fillText('⚓ TO THE SUB', 128, 50);
  return texture(c);
}

function skylineTexture() {
  const W = 1024, H = 512, c = canvas(W, H), g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#05030c'); sky.addColorStop(0.55, '#2a0b3a'); sky.addColorStop(0.8, '#ff3ec8'); sky.addColorStop(1, '#3a0a2c');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const layers = [
    { base: 0.62, hMin: 0.15, hMax: 0.45, col: '#14082a', win: 0.12 },
    { base: 0.8, hMin: 0.25, hMax: 0.7, col: '#0a0414', win: 0.22 },
    { base: 1.0, hMin: 0.35, hMax: 0.85, col: '#040208', win: 0.3 },
  ];
  const winCols = ['#3df2ff', '#ffe08a', '#ff3ec8', '#e8ff3a'];
  for (const L of layers) {
    let x = -10;
    while (x < W) {
      const bw = 30 + r() * 80, bh = H * (L.hMin + r() * (L.hMax - L.hMin));
      const top = H * L.base - bh;
      g.fillStyle = L.col; g.fillRect(x, top, bw, bh + 40);
      if (r() < 0.3) { g.fillRect(x + bw / 2 - 1, top - 30, 2, 30); } // antenna
      const wc = winCols[Math.floor(r() * 2)]; // one window color per building reads cleaner
      for (let wy = top + 10; wy < H * L.base; wy += 16) {
        for (let wx = x + 6; wx < x + bw - 8; wx += 12) {
          if (r() < L.win) { g.fillStyle = r() < 0.85 ? wc : winCols[Math.floor(r() * winCols.length)]; g.globalAlpha = 0.3 + r() * 0.5; g.fillRect(wx, wy, 6, 8); g.globalAlpha = 1; }
        }
      }
      if (r() < 0.22) { // vertical neon sign
        const sc = winCols[Math.floor(r() * 3)];
        g.save(); g.shadowColor = sc; g.shadowBlur = 14; g.fillStyle = sc;
        g.fillRect(x + bw - 9, top + 20, 5, 40 + r() * 60); g.restore();
      }
      x += bw + r() * 6;
    }
  }
  return texture(c);
}

function rainTexture() {
  const c = canvas(256, 512), g = c.getContext('2d');
  g.strokeStyle = 'rgba(190,230,255,0.55)'; g.lineWidth = 1;
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 256, y = Math.random() * 512, l = 8 + Math.random() * 22;
    g.globalAlpha = 0.2 + Math.random() * 0.6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x - 1.5, y + l); g.stroke();
  }
  const t = texture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function floorTexture() {
  const c = canvas(512, 512), g = c.getContext('2d');
  g.fillStyle = '#0b0912'; g.fillRect(0, 0, 512, 512);
  // Grime.
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '40,30,60' : '0,0,0'},${Math.random() * 0.35})`; g.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 3, 2 + Math.random() * 3); }
  g.strokeStyle = 'rgba(61,242,255,0.22)'; g.lineWidth = 2;
  g.strokeRect(1, 1, 510, 510);
  g.strokeStyle = 'rgba(255,62,200,0.12)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 512); g.moveTo(0, 256); g.lineTo(512, 256); g.stroke();
  const t = texture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function wallTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#100d18'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#0a0810';
  for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 3, 256);
  g.fillRect(0, 126, 256, 3);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.4})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 4, 1 + Math.random() * 10); }
  // A bit of stray graffiti tagging.
  g.strokeStyle = 'rgba(232,255,58,0.18)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(150, 200); g.bezierCurveTo(170, 170, 190, 220, 210, 185); g.stroke();
  const t = texture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function glowTexture() {
  const c = canvas(128, 128), g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(0.4, 'rgba(255,255,255,0.25)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return texture(c);
}

/* ---- Decoration textures ---- */
function neonFrame(g, w, h, color) {
  g.save(); g.shadowColor = color; g.shadowBlur = 16; g.strokeStyle = color; g.lineWidth = 6;
  g.strokeRect(8, 8, w - 16, h - 16); g.restore();
}

function posterTexture(kind) {
  const W = 256, H = 360, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#0d0818'; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const col = NEON[kind % NEON.length];
  if (kind === 0) { // a flower made of pixels: the garden, arcade-style
    const px = 14, cx = 128, cy = 150;
    const petal = '#ff3ec8', mid = '#e8ff3a', stem = '#3dff9a';
    const grid = ['..pp.pp..', '.pppppppp', '.ppmmmpp.', 'pppmmmppp', '.ppmmmpp.', '.pppppppp', '..pp.pp..', '....s....', '..s.s....', '...ss.s..', '....sss..', '....s....'];
    grid.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      g.fillStyle = ch === 'p' ? petal : ch === 'm' ? mid : stem;
      g.fillRect(cx - 4.5 * px + x * px, cy - 90 + y * px, px - 2, px - 2);
    }));
    g.font = `700 34px ${FONT}`; g.fillStyle = '#fff'; g.shadowColor = petal; g.shadowBlur = 12;
    g.fillText('PIXEL BLOOM', W / 2, 300);
    g.shadowBlur = 0; g.font = `400 15px ${MONO}`; g.fillStyle = '#8e88a3'; g.fillText('a garden that never wilts', W / 2, 330);
  } else if (kind === 1) { // high score table
    g.font = `700 36px ${FONT}`; g.fillStyle = '#e8ff3a'; g.shadowColor = '#e8ff3a'; g.shadowBlur = 12;
    g.fillText('HI-SCORES', W / 2, 52); g.shadowBlur = 0;
    const rows = [['SPJ', '999,990'], ['ZED', '812,400'], ['KAT', '640,120'], ['NEO', '512,000'], ['MOX', '377,770'], ['RAY', '204,800'], ['???', '000,001']];
    g.font = `400 22px ${MONO}`;
    rows.forEach(([n, s], i) => {
      g.fillStyle = NEON[i % NEON.length];
      g.textAlign = 'left'; g.fillText(`${i + 1}. ${n}`, 34, 100 + i * 34);
      g.textAlign = 'right'; g.fillText(s, W - 30, 100 + i * 34);
    });
    g.textAlign = 'center';
  } else if (kind === 2) { // night run: sun and chevrons
    const sun = g.createLinearGradient(0, 60, 0, 200);
    sun.addColorStop(0, '#e8ff3a'); sun.addColorStop(1, '#ff3ec8');
    g.fillStyle = sun; g.beginPath(); g.arc(W / 2, 170, 80, Math.PI, 0); g.fill();
    g.fillStyle = '#0d0818'; for (let i = 0; i < 6; i++) g.fillRect(0, 164 - i * 13, W, 3 + i * 0.7);
    g.strokeStyle = '#3df2ff'; g.lineWidth = 5; g.shadowColor = '#3df2ff'; g.shadowBlur = 10;
    for (let i = 0; i < 3; i++) { const y = 210 + i * 26; g.beginPath(); g.moveTo(70, y + 16); g.lineTo(128, y); g.lineTo(186, y + 16); g.stroke(); }
    g.shadowBlur = 0; g.font = `700 38px ${FONT}`; g.fillStyle = '#fff'; g.fillText('NIGHT RUN', W / 2, 315);
  } else { // seed, grow, ship: the garden's growth stages
    g.font = `700 30px ${FONT}`; g.fillStyle = '#3dff9a'; g.shadowColor = '#3dff9a'; g.shadowBlur = 12;
    g.fillText('SEED · GROW', W / 2, 46); g.fillText('· SHIP ·', W / 2, 80); g.shadowBlur = 0;
    const stages = [['SEEDLING', 1], ['BUDDING', 2], ['EVERGREEN', 3]];
    stages.forEach(([label, n], i) => {
      const y = 140 + i * 72;
      g.strokeStyle = '#3dff9a'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(60, y + 22); g.lineTo(60, y - 10 - n * 6); g.stroke();
      for (let k = 0; k < n; k++) {
        g.fillStyle = k === n - 1 && n === 2 ? '#ff3ec8' : '#3dff9a';
        g.beginPath(); g.ellipse(60 + (k % 2 ? 12 : -12), y - k * 10, 11, 5, k % 2 ? -0.5 : 0.5, 0, Math.PI * 2); g.fill();
      }
      g.font = `400 22px ${MONO}`; g.fillStyle = '#d9d4e6'; g.textAlign = 'left'; g.fillText(label, 96, y); g.textAlign = 'center';
    });
  }
  neonFrame(g, W, H, col);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.35})`; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
  return texture(c);
}

function neonShapeTexture(kind) {
  const c = canvas(512, 512), g = c.getContext('2d');
  g.lineCap = 'round'; g.lineJoin = 'round';
  const glowStroke = (color, w) => {
    g.shadowColor = color; g.shadowBlur = 30; g.strokeStyle = color; g.lineWidth = w; g.stroke();
    g.shadowBlur = 8; g.strokeStyle = '#ffffff'; g.lineWidth = w * 0.35; g.stroke();
  };
  if (kind === 'leaf') {
    g.beginPath(); g.moveTo(256, 430); g.bezierCurveTo(60, 330, 110, 120, 256, 60); g.bezierCurveTo(400, 120, 450, 330, 256, 430); glowStroke('#3dff9a', 12);
    g.beginPath(); g.moveTo(256, 470); g.lineTo(256, 120); glowStroke('#3dff9a', 9);
    for (let i = 0; i < 4; i++) { const y = 360 - i * 60; g.beginPath(); g.moveTo(256, y); g.lineTo(176 + i * 10, y - 50); g.moveTo(256, y); g.lineTo(336 - i * 10, y - 50); glowStroke('#3dff9a', 6); }
  } else if (kind === 'bolt') {
    g.beginPath(); g.moveTo(300, 40); g.lineTo(150, 270); g.lineTo(250, 270); g.lineTo(200, 470); g.lineTo(370, 220); g.lineTo(270, 220); g.closePath(); glowStroke('#e8ff3a', 12);
  } else if (kind === 'open') {
    g.font = `700 150px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#ff3ec8'; g.shadowBlur = 30; g.strokeStyle = '#ff3ec8'; g.lineWidth = 7; g.strokeText('24/7', 256, 200);
    g.shadowColor = '#3df2ff'; g.font = `400 80px ${MONO}`; g.fillStyle = '#bff9ff'; g.fillText('OPEN', 256, 340);
  } else if (kind === 'pizza') {
    g.beginPath(); g.moveTo(256, 450); g.lineTo(110, 110); g.quadraticCurveTo(256, 50, 402, 110); g.closePath(); glowStroke('#ff8a3d', 11);
    g.beginPath(); g.moveTo(130, 140); g.quadraticCurveTo(256, 90, 382, 140); glowStroke('#ffd06a', 8);
    [[220, 200], [295, 230], [250, 320]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 22, 0, Math.PI * 2); glowStroke('#ff3e5a', 7); });
  }
  return texture(c);
}

function vendingTexture() {
  const W = 256, H = 512, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#0a0612'; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 40px ${FONT}`; g.shadowColor = '#ff3ec8'; g.shadowBlur = 16; g.fillStyle = '#ffd6f4';
  g.fillText('SYNTH', W / 2, 40); g.fillText('SODA', W / 2, 82); g.shadowBlur = 0;
  const cols = ['#3df2ff', '#ff3ec8', '#e8ff3a', '#9b6bff', '#3dff9a', '#ff8a3d'];
  for (let r = 0; r < 5; r++) {
    g.fillStyle = 'rgba(61,242,255,0.08)'; g.fillRect(16, 118 + r * 58, W - 32, 50);
    for (let k = 0; k < 4; k++) {
      const x = 44 + k * 56, y = 140 + r * 58;
      g.fillStyle = cols[(r + k) % cols.length]; g.fillRect(x - 13, y - 18, 26, 38);
      g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(x - 9, y - 16, 4, 34);
    }
    g.fillStyle = '#d9d4e6'; g.font = `400 13px ${MONO}`; g.fillText(`A${r + 1}  ·  1 CR`, W / 2, 168 + r * 58);
  }
  g.fillStyle = '#000'; g.fillRect(40, 430, W - 80, 50);
  g.strokeStyle = '#3df2ff'; g.lineWidth = 2; g.strokeRect(40, 430, W - 80, 50);
  g.font = `400 16px ${MONO}`; g.fillStyle = '#3df2ff'; g.fillText('PUSH', W / 2, 455);
  return texture(c);
}

function carpetTexture() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d');
  g.fillStyle = '#140a22'; g.fillRect(0, 0, S, S);
  let seed = 11; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const cols = ['#3df2ff', '#ff3ec8', '#e8ff3a', '#9b6bff'];
  for (let i = 0; i < 70; i++) {
    const x = r() * S, y = r() * S, col = cols[Math.floor(r() * cols.length)], s = 10 + r() * 18;
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 3; g.globalAlpha = 0.85;
    const t = Math.floor(r() * 4);
    g.beginPath();
    if (t === 0) { g.arc(x, y, s / 2, 0, Math.PI * 2); g.stroke(); }
    else if (t === 1) { g.moveTo(x, y - s / 2); g.lineTo(x + s / 2, y + s / 2); g.lineTo(x - s / 2, y + s / 2); g.closePath(); g.stroke(); }
    else if (t === 2) { g.moveTo(x - s, y); for (let k = 0; k < 4; k++) g.quadraticCurveTo(x - s + k * s / 2 + s / 4, y + (k % 2 ? 8 : -8), x - s + (k + 1) * s / 2, y); g.stroke(); }
    else { g.fillRect(x, y, 4, 4); g.fillRect(x + 8, y + 6, 4, 4); g.fillRect(x - 6, y + 10, 4, 4); }
  }
  g.globalAlpha = 1;
  const t = texture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* -------------------------------------------------------------------------
   Cabinet screens: each runs one of four attract loops.
   ------------------------------------------------------------------------- */
function makeScreen(game, color, style) {
  const c = canvas(256, 200), g = c.getContext('2d');
  const s = { c, g, game, color, style, tex: texture(c), state: 'attract', stateAt: 0,
    stars: Array.from({ length: 70 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() })),
    blocks: Array.from({ length: 14 }, (_, i) => ({ x: i * 18 + 4, y: Math.random() * 200, v: 30 + Math.random() * 60, c: NEON[i % NEON.length] })),
  };
  return s;
}

function drawScreen(s, t) {
  const { g, color } = s, W = 256, H = 200;
  g.fillStyle = '#05030a'; g.fillRect(0, 0, W, H);
  if (s.style === 0) { // warp starfield
    for (const st of s.stars) {
      st.z -= 0.012; if (st.z <= 0.02) { st.z = 1; st.x = Math.random() * 2 - 1; st.y = Math.random() * 2 - 1; }
      const px = W / 2 + (st.x / st.z) * 60, py = H / 2 + (st.y / st.z) * 60, sz = (1 - st.z) * 3;
      g.fillStyle = st.z < 0.3 ? color : '#ffffff'; g.fillRect(px, py, sz, sz);
    }
  } else if (s.style === 1) { // sunset grid
    const hz = H * 0.55;
    const sun = g.createLinearGradient(0, 30, 0, hz);
    sun.addColorStop(0, '#e8ff3a'); sun.addColorStop(1, '#ff3ec8');
    g.fillStyle = sun; g.beginPath(); g.arc(W / 2, hz, 48, Math.PI, 0); g.fill();
    g.fillStyle = '#05030a';
    for (let i = 0; i < 5; i++) g.fillRect(0, hz - 6 - i * 9, W, 2 + i * 0.6);
    g.strokeStyle = color; g.lineWidth = 1.2;
    for (let i = -8; i <= 8; i++) { g.beginPath(); g.moveTo(W / 2 + i * 8, hz); g.lineTo(W / 2 + i * 60, H); g.stroke(); }
    const off = (t * 0.6) % 1;
    for (let i = 0; i < 8; i++) { const y = hz + Math.pow((i + off) / 8, 2) * (H - hz); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  } else if (s.style === 2) { // falling blocks
    for (const b of s.blocks) {
      b.y += b.v / 20; if (b.y > H) { b.y = -20; b.v = 30 + Math.random() * 60; }
      g.fillStyle = b.c; g.fillRect(b.x, b.y, 14, 14);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(b.x, b.y, 14, 3);
    }
  } else { // sine worm
    for (let i = 0; i < 40; i++) {
      const p = t * 2 - i * 0.12;
      const x = W / 2 + Math.sin(p * 1.3) * 90, y = H / 2 + Math.sin(p * 2.1) * 55;
      g.fillStyle = i === 0 ? '#ffffff' : color; g.globalAlpha = 1 - i / 40;
      g.fillRect(x - 4, y - 4, 8, 8);
    }
    g.globalAlpha = 1;
  }
  // Title banner.
  g.fillStyle = 'rgba(5,3,10,0.65)'; g.fillRect(0, 8, W, 34);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  fitFont(g, s.game.title.toUpperCase(), 236, 22);
  g.fillStyle = '#ffffff'; g.shadowColor = color; g.shadowBlur = 10;
  g.fillText(s.game.title.toUpperCase(), W / 2, 26); g.shadowBlur = 0;
  // Bottom prompt.
  g.font = `400 16px ${MONO}`;
  if (s.state === 'ready') {
    if (Math.floor(t * 8) % 2) { g.fillStyle = '#e8ff3a'; g.fillText('PLAYER 1 READY', W / 2, H - 22); }
  } else if (s.state === 'focus') {
    g.fillStyle = '#e8ff3a'; g.fillText('▶ INSERT COIN ◀', W / 2, H - 22);
  } else if (Math.floor(t * 1.6) % 2) {
    g.fillStyle = '#ffffff'; g.fillText('INSERT COIN', W / 2, H - 22);
  }
  // Scanlines and vignette.
  g.fillStyle = 'rgba(0,0,0,0.28)';
  for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
  const v = g.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 170);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  s.tex.needsUpdate = true;
}

/* -------------------------------------------------------------------------
   Cabinet geometry
   ------------------------------------------------------------------------- */
const CAB_W = 0.82;
// Side profile (depth, height); +depth is the front of the machine.
const PROFILE = [
  [-0.36, 0], [0.3, 0], [0.3, 0.86], [0.44, 0.96], [0.44, 1.01], [0.22, 1.06],
  [0.13, 1.56], [0.27, 1.6], [0.27, 1.88], [-0.36, 1.88],
];

let shared;
function sharedAssets() {
  if (shared) return shared;
  const shape = new THREE.Shape(PROFILE.map(([x, y]) => new THREE.Vector2(x, y)));
  const body = new THREE.ExtrudeGeometry(shape, { depth: CAB_W, bevelEnabled: false });
  body.rotateY(-Math.PI / 2); body.translate(CAB_W / 2, 0, 0);
  shared = {
    body,
    bodyMat: new THREE.MeshStandardMaterial({ color: 0x2a2238, roughness: 0.38, metalness: 0.45 }),
    blackMat: new THREE.MeshStandardMaterial({ color: 0x050408, roughness: 0.3, metalness: 0.2 }),
    chromeMat: new THREE.MeshStandardMaterial({ color: 0xbfc6d6, roughness: 0.15, metalness: 1 }),
    glow: glowTexture(),
  };
  return shared;
}

function makeCabinet(game, i) {
  const A = sharedAssets();
  const color = NEON[i % NEON.length];
  const col = new THREE.Color(color);
  const g = new THREE.Group();
  const cab = { game, color, group: g, index: i };

  const body = new THREE.Mesh(A.body, A.bodyMat);
  g.add(body);

  // Neon edge strips tracing the side profile, on both sides.
  const stripMat = new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(1.15) });
  cab.stripMat = stripMat;
  for (const side of [-1, 1]) {
    for (let k = 0; k < PROFILE.length; k++) {
      const [z1, y1] = PROFILE[k], [z2, y2] = PROFILE[(k + 1) % PROFILE.length];
      if (y1 === 0 && y2 === 0) continue;
      const len = Math.hypot(z2 - z1, y2 - y1);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, len), stripMat);
      m.position.set(side * (CAB_W / 2 + 0.006), (y1 + y2) / 2, (z1 + z2) / 2);
      m.rotation.x = -Math.atan2(y2 - y1, z2 - z1);
      g.add(m);
    }
  }

  // Screen, tilted back to match the profile.
  const [sb, st] = [PROFILE[5], PROFILE[6]];
  const tilt = Math.atan2(sb[0] - st[0], st[1] - sb[1]);
  const sLen = Math.hypot(sb[0] - st[0], st[1] - sb[1]);
  const normal = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt));
  const mid = new THREE.Vector3(0, (sb[1] + st[1]) / 2, (sb[0] + st[0]) / 2);
  const bezel = new THREE.Mesh(new THREE.PlaneGeometry(CAB_W - 0.06, sLen - 0.02), A.blackMat);
  bezel.position.copy(mid).addScaledVector(normal, 0.003); bezel.rotation.x = -tilt;
  g.add(bezel);
  cab.screen = makeScreen(game, color, i % 4);
  drawScreen(cab.screen, 0);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(CAB_W - 0.16, sLen - 0.1), new THREE.MeshBasicMaterial({ map: cab.screen.tex }));
  screen.position.copy(mid).addScaledVector(normal, 0.006); screen.rotation.x = -tilt;
  g.add(screen);
  cab.screenLocal = screen.position.clone();
  cab.screenNormal = normal.clone();

  // Marquee.
  const marqueeMat = new THREE.MeshBasicMaterial({ map: marqueeTexture(game.title, color), color: new THREE.Color(0.85, 0.85, 0.85) });
  cab.marqueeMat = marqueeMat;
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(CAB_W - 0.04, 0.26), marqueeMat);
  marquee.position.set(0, 1.74, 0.275);
  g.add(marquee);

  // Control panel: joystick and buttons.
  const panelY = 1.035, panelZ = 0.33;
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 8), A.chromeMat);
  stick.position.set(-0.17, panelY + 0.04, panelZ); g.add(stick);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 12), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.4, roughness: 0.2 }));
  ball.position.set(-0.17, panelY + 0.085, panelZ); g.add(ball);
  const btnCols = [color, '#ffffff', NEON[(i + 2) % NEON.length]];
  btnCols.forEach((bc, k) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.015, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(bc).multiplyScalar(1.3) }));
    b.position.set(0.0 + k * 0.08, panelY + 0.005, panelZ + (k === 1 ? 0.02 : 0)); g.add(b);
  });

  // Coin door with two lit slots.
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.32), A.blackMat);
  door.position.set(0, 0.42, 0.302); g.add(door);
  const slotMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5a3d').multiplyScalar(1.5) });
  cab.slotMat = slotMat;
  for (const sx of [-0.06, 0.06]) {
    const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.06), slotMat);
    slot.position.set(sx, 0.48, 0.304); g.add(slot);
  }

  // Colored pool of light on the floor in front.
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshBasicMaterial({
    map: A.glow, color: col, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.006, 0.6);
  g.add(pool);

  // Melody for its attract jingle: a pentatonic scale rooted per machine.
  const root = 220 * Math.pow(2, [0, 3, 5, 7, 10, 2][i % 6] / 12);
  cab.melody = [0, 2, 4, 7, 9, 12, 14].map(st => root * Math.pow(2, st / 12) * 2);

  g.traverse(o => { o.userData.cab = cab; });
  return cab;
}

/* -------------------------------------------------------------------------
   Snack corner: a pizza slice you can pick up and eat.
   ------------------------------------------------------------------------- */
const SLICE_L = 0.17, SLICE_HA = 0.32;
function sliceGeometry(bites) {
  const xw = y => Math.tan(SLICE_HA) * y;
  const cut = bites * 0.05;
  const s = new THREE.Shape();
  if (cut === 0) s.moveTo(0, 0);
  else {
    // A row of tooth marks where the bites were taken.
    const n = 3, w = xw(cut);
    s.moveTo(w, cut);
    for (let k = 0; k < n; k++) {
      const x0 = w - (k * 2 * w) / n, x1 = w - ((k + 1) * 2 * w) / n;
      s.quadraticCurveTo((x0 + x1) / 2, cut + 0.024, x1, cut);
    }
  }
  s.lineTo(-xw(SLICE_L), SLICE_L);
  s.quadraticCurveTo(0, SLICE_L + 0.02, xw(SLICE_L), SLICE_L);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 6 });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function makePizza() {
  const group = new THREE.Group();
  const cheese = new THREE.MeshStandardMaterial({ color: 0xf4b942, roughness: 0.55, emissive: 0x3a2000, emissiveIntensity: 0.4 });
  const geos = [0, 1, 2].map(sliceGeometry);
  const slice = new THREE.Mesh(geos[0], cheese);
  group.add(slice);
  const xw = Math.tan(SLICE_HA) * SLICE_L;
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-xw, 0.012, -SLICE_L), new THREE.Vector3(0, 0.012, -SLICE_L - 0.02), new THREE.Vector3(xw, 0.012, -SLICE_L));
  const crust = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.013, 8), new THREE.MeshStandardMaterial({ color: 0xc98a3e, roughness: 0.8 }));
  group.add(crust);
  const pepMat = new THREE.MeshStandardMaterial({ color: 0xb8322a, roughness: 0.5 });
  const peps = [[0, 0.125], [-0.022, 0.08], [0.026, 0.1], [0.006, 0.045]].map(([x, y]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.004, 14), pepMat);
    p.position.set(x, 0.017, -y); p.userData.y = y; group.add(p); return p;
  });
  const pizza = {
    group, bites: 0,
    setBites(n) {
      pizza.bites = n;
      slice.geometry = geos[Math.min(n, 2)];
      peps.forEach(p => { p.visible = p.userData.y > n * 0.05 + 0.02; });
    },
    dispose() { geos.forEach(g => g.dispose()); },
  };
  group.traverse(o => { o.userData.pizza = true; });
  return pizza;
}

/* -------------------------------------------------------------------------
   Jukebox: synthwave written on the fly by a little Web Audio sequencer.
   Four original tracks, each a chord loop with drums, bass, pads, an arp and
   a lead line. Nothing is downloaded.
   ------------------------------------------------------------------------- */
const TRACKS = [
  { name: 'Insert Coin Forever', bpm: 100, root: 57, prog: [[0, 'm'], [-4, 'M'], [3, 'M'], [-2, 'M']], seed: 3 },
  { name: 'Midnight Garden', bpm: 84, root: 50, prog: [[0, 'm'], [5, 'm'], [-4, 'M'], [-2, 'M']], seed: 8, halfTime: true },
  { name: 'Rain on Chrome', bpm: 112, root: 52, prog: [[0, 'm'], [-4, 'M'], [-2, 'M'], [-5, 'm']], seed: 21 },
  { name: 'Pixel Bloom', bpm: 122, root: 54, prog: [[0, 'm'], [-4, 'M'], [3, 'M'], [-2, 'M']], seed: 34 },
];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const BARS_PER_TRACK = 32;

class Jukebox {
  constructor(sfx) { this.sfx = sfx; this.playing = false; this.track = 0; this.timer = 0; this.level = 0; }

  setup() {
    if (this.bus) return;
    const c = this.sfx.ctx;
    this.bus = c.createGain(); this.bus.gain.value = 0;
    this.panner = c.createPanner();
    // Gentle falloff: you hear it across the room, louder as you walk up to it.
    this.panner.panningModel = 'HRTF'; this.panner.distanceModel = 'inverse';
    this.panner.refDistance = 2.5; this.panner.rolloffFactor = 0.7;
    this.delay = c.createDelay(1); this.fb = c.createGain(); this.fb.gain.value = 0.32;
    this.delaySend = c.createGain(); this.delaySend.gain.value = 0.45;
    this.delaySend.connect(this.delay); this.delay.connect(this.fb).connect(this.delay); this.delay.connect(this.bus);
    this.analyser = c.createAnalyser(); this.analyser.fftSize = 64; this.analyser.smoothingTimeConstant = 0.7;
    this.freq = new Uint8Array(this.analyser.frequencyBinCount);
    this.bus.connect(this.panner).connect(this.sfx.master);
    this.bus.connect(this.analyser);
    if (this.where) setPos(this.panner, this.where);
  }

  place(v) { this.where = v.clone(); if (this.panner) setPos(this.panner, v); }

  start(index = this.track) {
    if (!this.sfx.ctx) return;
    this.setup();
    this.track = ((index % TRACKS.length) + TRACKS.length) % TRACKS.length;
    const T = TRACKS[this.track];
    this.T = T;
    this.stepDur = 60 / T.bpm / 4;
    this.delay.delayTime.value = this.stepDur * 3;
    this.lead = this.makeLead(T.seed);
    this.step = 0;
    const c = this.sfx.ctx;
    this.nextTime = c.currentTime + 0.12;
    this.bus.gain.cancelScheduledValues(c.currentTime);
    this.bus.gain.setTargetAtTime(0.34, c.currentTime, 0.2);
    this.playing = true;
    clearInterval(this.timer);
    this.timer = setInterval(() => this.schedule(), 25);
    this.onChange?.();
  }

  next() { this.start(this.track + 1); }

  stop() {
    this.playing = false;
    clearInterval(this.timer);
    if (this.bus) this.bus.gain.setTargetAtTime(0, this.sfx.ctx.currentTime, 0.15);
    this.onChange?.();
  }

  // A two-bar melody from the track's seed: same tune every time you play it.
  makeLead(seed) {
    let s = seed * 9301 + 49297;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const notes = [];
    let deg = 4, st = 0;
    while (st < 32) {
      const len = [2, 2, 4, 4, 6, 8][Math.floor(r() * 6)];
      if (r() < 0.8) {
        deg = Math.max(0, Math.min(9, deg + Math.floor(r() * 5) - 2));
        notes.push({ st, deg, len: Math.min(len, 32 - st) });
      }
      st += len;
    }
    return notes;
  }

  schedule() {
    const c = this.sfx.ctx;
    if (!c || !this.playing) return;
    while (this.nextTime < c.currentTime + 0.12) {
      this.playStep(this.step, this.nextTime);
      this.nextTime += this.stepDur;
      this.step++;
      if (this.step >= BARS_PER_TRACK * 16) { this.start(this.track + 1); return; }
    }
  }

  playStep(step, t) {
    const T = this.T, sd = this.stepDur;
    const bar = Math.floor(step / 16), s = step % 16;
    const [off, q] = T.prog[bar % 4];
    const chordRoot = T.root + off;
    const tones = [0, q === 'm' ? 3 : 4, 7];
    const intro = bar < 4, outro = bar >= BARS_PER_TRACK - 2;
    const breakdown = bar >= 20 && bar < 22;
    const drums = !intro && !breakdown && !outro;

    if (s === 0) this.pad(t, tones.map(x => mtof(chordRoot + 12 + x)), sd * 16);
    if (drums) {
      if (s === 0 || (!T.halfTime && s === 8) || (T.bpm > 105 && s === 10)) this.kick(t);
      if (T.halfTime ? s === 8 : (s === 4 || s === 12)) this.snare(t);
      if (s % 2 === 0) this.hat(t, s % 4 === 2 ? 0.12 : 0.06);
    }
    if (!intro && !outro && s % 2 === 0) {
      const oct = s % 4 === 2 ? 12 : 0;
      this.bass(t, mtof(chordRoot - 12 + oct), sd * 1.8);
    }
    const arpEvery = T.halfTime ? 2 : 1;
    if (s % arpEvery === 0 && !outro) {
      const seq = [0, 1, 2, 3, 2, 1];
      const k = seq[(s / arpEvery) % seq.length];
      const note = chordRoot + 12 + (k === 3 ? 12 : tones[k]);
      this.arp(t, mtof(note), sd * arpEvery * 0.9);
    }
    if (bar >= 8 && bar < 20 || bar >= 24 && bar < BARS_PER_TRACK - 2) {
      const ph = (bar % 2) * 16 + s;
      for (const n of this.lead) if (n.st === ph) {
        const d = n.deg, octave = Math.floor(d / 7);
        this.leadNote(t, mtof(T.root + 12 + MINOR[d % 7] + 12 * octave), sd * n.len);
      }
    }
  }

  env(g, t, a, peak, dur, rel = 0.05) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + Math.max(a, dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
  }

  kick(t) {
    const c = this.sfx.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(1.0, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.34);
  }

  snare(t) {
    const c = this.sfx.ctx;
    const n = c.createBufferSource(); n.buffer = this.sfx.noise;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    const g = c.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    n.connect(hp).connect(g); g.connect(this.bus); g.connect(this.delaySend);
    n.start(t, Math.random()); n.stop(t + 0.24);
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
    const og = c.createGain(); og.gain.setValueAtTime(0.35, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(og).connect(this.bus); o.start(t); o.stop(t + 0.12);
  }

  hat(t, vol) {
    const c = this.sfx.ctx, n = c.createBufferSource(); n.buffer = this.sfx.noise;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
    const g = c.createGain(); g.gain.setValueAtTime(vol * 4, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    n.connect(hp).connect(g).connect(this.bus); n.start(t, Math.random()); n.stop(t + 0.05);
  }

  bass(t, f, dur) {
    const c = this.sfx.ctx, o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.value = f;
    lp.type = 'lowpass'; lp.Q.value = 6;
    lp.frequency.setValueAtTime(1400, t); lp.frequency.exponentialRampToValueAtTime(260, t + dur);
    this.env(g, t, 0.005, 0.22, dur, 0.03);
    o.connect(lp).connect(g).connect(this.bus); o.start(t); o.stop(t + dur + 0.1);
  }

  pad(t, freqs, dur) {
    const c = this.sfx.ctx, lp = c.createBiquadFilter(), g = c.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 1100;
    this.env(g, t, dur * 0.25, 0.05, dur, dur * 0.2);
    lp.connect(g).connect(this.bus);
    for (const f of freqs) for (const det of [-7, 7]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur * 1.25);
    }
  }

  arp(t, f, dur) {
    const c = this.sfx.ctx, o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
    o.type = 'square'; o.frequency.value = f;
    lp.type = 'lowpass'; lp.frequency.value = 2400;
    this.env(g, t, 0.004, 0.05, dur * 0.6, 0.04);
    o.connect(lp).connect(g); g.connect(this.bus); g.connect(this.delaySend);
    o.start(t); o.stop(t + dur + 0.1);
  }

  leadNote(t, f, dur) {
    const c = this.sfx.ctx, g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 3000;
    const vib = c.createOscillator(), vg = c.createGain();
    vib.frequency.value = 5.5; vg.gain.value = 6;
    vib.connect(vg);
    for (const [type, det] of [['sawtooth', -6], ['sawtooth', 6], ['square', 0]]) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det;
      vg.connect(o.detune);
      o.connect(lp); o.start(t); o.stop(t + dur + 0.2);
    }
    this.env(g, t, 0.02, 0.06, dur, 0.12);
    lp.connect(g); g.connect(this.bus); g.connect(this.delaySend);
    vib.start(t); vib.stop(t + dur + 0.2);
  }

  /* 0..1 loudness of the low end, for pulsing the lights. */
  pulse() {
    if (!this.playing || !this.analyser) { this.level *= 0.9; return this.level; }
    this.analyser.getByteFrequencyData(this.freq);
    const v = (this.freq[1] + this.freq[2] + this.freq[3]) / (3 * 255);
    this.level = Math.max(v, this.level * 0.85);
    return this.level;
  }

  close() { clearInterval(this.timer); this.playing = false; }
}

function jukeDisplayTexture() {
  const c = canvas(256, 160);
  return { c, g: c.getContext('2d'), tex: texture(c) };
}

function drawJukeDisplay(d, juke, t) {
  const { g } = d, W = 256, H = 160;
  g.fillStyle = '#07040e'; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (juke.playing) {
    g.font = `400 14px ${MONO}`; g.fillStyle = '#ff3ec8'; g.fillText('NOW PLAYING', W / 2, 18);
    const name = TRACKS[juke.track].name.toUpperCase();
    fitFont(g, name, 236, 22); g.fillStyle = '#ffffff'; g.shadowColor = '#3df2ff'; g.shadowBlur = 10;
    g.fillText(name, W / 2, 44); g.shadowBlur = 0;
    juke.analyser?.getByteFrequencyData(juke.freq);
    const bars = 16;
    for (let i = 0; i < bars; i++) {
      const v = juke.freq ? juke.freq[Math.min(juke.freq.length - 1, i + 1)] / 255 : 0;
      const h = 6 + v * 82;
      const grad = g.createLinearGradient(0, H - 8, 0, H - 8 - 88);
      grad.addColorStop(0, '#3df2ff'); grad.addColorStop(0.6, '#ff3ec8'); grad.addColorStop(1, '#e8ff3a');
      g.fillStyle = grad; g.fillRect(14 + i * 14.4, H - 8 - h, 10, h);
    }
  } else {
    g.font = `700 26px ${FONT}`; g.fillStyle = '#ff3ec8'; g.shadowColor = '#ff3ec8'; g.shadowBlur = 12;
    g.fillText('JUKEBOX', W / 2, 52); g.shadowBlur = 0;
    g.font = `400 15px ${MONO}`;
    if (Math.floor(t * 1.5) % 2) { g.fillStyle = '#e8ff3a'; g.fillText('PRESS TO PLAY', W / 2, 100); }
    g.fillStyle = '#8e88a3'; g.fillText(`${TRACKS.length} SYNTH TRACKS`, W / 2, 130);
  }
  g.fillStyle = 'rgba(0,0,0,0.3)'; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
  d.tex.needsUpdate = true;
}

function recordTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#0a0a0e'; g.beginPath(); g.arc(128, 128, 126, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.07)';
  for (let r = 50; r < 124; r += 4) { g.beginPath(); g.arc(128, 128, r, 0, Math.PI * 2); g.stroke(); }
  // A light streak so you can see it spin.
  g.fillStyle = 'rgba(190,170,255,0.18)'; g.beginPath(); g.moveTo(128, 128); g.arc(128, 128, 124, -0.3, 0.1); g.fill();
  g.fillStyle = '#ff3ec8'; g.beginPath(); g.arc(128, 128, 40, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffd6f4'; g.font = `700 16px ${FONT}`; g.textAlign = 'center'; g.fillText('GARDEN', 128, 122); g.font = `400 11px ${MONO}`; g.fillText('RECORDS', 128, 140);
  g.fillStyle = '#000'; g.beginPath(); g.arc(128, 128, 4, 0, Math.PI * 2); g.fill();
  return texture(c);
}

function grilleTexture() {
  const c = canvas(256, 128), g = c.getContext('2d');
  g.fillStyle = '#120a1c'; g.fillRect(0, 0, 256, 128);
  for (let y = 10; y < 128; y += 12) for (let x = 10 + ((y / 12) % 2) * 6; x < 256; x += 12) {
    g.fillStyle = '#050208'; g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fill();
  }
  return texture(c);
}

function makeJukeboxModel() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a1838, metalness: 0.5, roughness: 0.35 });
  const W = 0.9, D = 0.55, H = 1.0, R = W / 2;
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), bodyMat); body.position.y = H / 2; group.add(body);
  const arch = new THREE.Mesh(new THREE.CylinderGeometry(R, R, D, 32, 1, false, Math.PI / 2, Math.PI), bodyMat);
  arch.rotation.x = Math.PI / 2; arch.position.y = H; group.add(arch);
  // Glass arch with a spinning record behind it.
  const glass = new THREE.Mesh(new THREE.CircleGeometry(R - 0.05, 32, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x1a0c2a }));
  glass.position.set(0, H, D / 2 + 0.002); group.add(glass);
  const record = new THREE.Mesh(new THREE.CircleGeometry(0.2, 40), new THREE.MeshBasicMaterial({ map: recordTexture() }));
  record.position.set(0, H + 0.14, D / 2 + 0.006); group.add(record);
  // Neon tubes following the arch, plus two up the sides.
  const tubes = [0.43, 0.36].map((r, k) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.014, 8, 48, Math.PI), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    m.position.set(0, H, D / 2 + 0.01 + k * 0.004); group.add(m); return m;
  });
  for (const sx of [-1, 1]) for (const r of [0.43, 0.36]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.028, H - 0.05, 0.028), tubes[r === 0.43 ? 0 : 1].material);
    m.position.set(sx * r, (H - 0.05) / 2 + 0.05, D / 2 + 0.01); group.add(m);
  }
  const display = jukeDisplayTexture();
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.39), new THREE.MeshBasicMaterial({ map: display.tex }));
  screen.position.set(0, 0.74, D / 2 + 0.003); group.add(screen);
  const grille = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.31), new THREE.MeshStandardMaterial({ map: grilleTexture(), roughness: 0.7 }));
  grille.position.set(0, 0.3, D / 2 + 0.003); group.add(grille);
  // A row of selector buttons.
  const btnMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#e8ff3a').multiplyScalar(1.2) });
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.02), btnMat);
    b.position.set(-0.2 + i * 0.08, 0.5, D / 2 + 0.01); group.add(b);
  }
  group.traverse(o => { o.userData.jukebox = true; });
  return { group, tubes, record, display, depth: D };
}

/* -------------------------------------------------------------------------
   Main
   ------------------------------------------------------------------------- */
export function startArcade({ root, games, onExit }) {
  const ac = new AbortController();
  const on = (el, ev, fn, opt = {}) => el.addEventListener(ev, fn, { ...opt, signal: ac.signal });
  const touchFirst = matchMedia('(pointer: coarse)').matches;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sfx = new Sfx();
  const juke = new Jukebox(sfx);
  // The door at the entrance leads back to the submarine hub room.
  const toSub = () => { document.exitPointerLock?.(); location.href = '/archive/?from=arcade'; };

  /* ---- HUD ---- */
  root.innerHTML = `
    <canvas class="arcade-canvas" aria-label="3D arcade. Each arcade machine is one of the games listed in card view."></canvas>
    <div class="arcade-hud">
      <div class="arcade-top">
        <button type="button" class="arcade-btn" data-act="exit">&#9875; To the sub</button>
        <span class="arcade-title">ARCADE MODE</span>
        <button type="button" class="arcade-btn" data-act="sound" aria-pressed="false">&#128263; Sound off</button>
      </div>
      <div class="arcade-help">${touchFirst
        ? 'Left thumb to walk &middot; right thumb to look &middot; tap a machine'
        : 'WASD to walk &middot; mouse to look &middot; click a machine or press E &middot; Esc frees the mouse'}<br><small>Hungry? There's pizza at the back, next to the jukebox.</small></div>
      <div class="arcade-music" hidden>
        <span class="arcade-np">&#9835; <span class="arcade-np-name"></span></span>
        <button type="button" class="arcade-btn" data-act="nextsong" title="Next song (N)">&#9197; ${touchFirst ? 'Next' : 'Next song <kbd>N</kbd>'}</button>
        <button type="button" class="arcade-btn" data-act="music" aria-label="Stop the jukebox">&#9632;</button>
      </div>
      <div class="arcade-crosshair" hidden></div>
      <div class="arcade-resume" hidden><b>Click to play</b><span>WASD to walk &middot; mouse to look &middot; the hatch by the entrance goes back to the sub</span></div>
      <div class="arcade-hint" hidden></div>
      <div class="arcade-panel" hidden role="dialog" aria-live="polite">
        <div class="arcade-panel-meta"></div>
        <h2 class="arcade-panel-title"></h2>
        <p class="arcade-panel-excerpt"></p>
        <div class="arcade-panel-actions">
          <button type="button" class="arcade-btn arcade-play" data-act="play">&#9654; Insert coin</button>
          <button type="button" class="arcade-btn" data-act="back">Walk away</button>
        </div>
      </div>
      <div class="arcade-hold" hidden>
        <button type="button" class="arcade-btn arcade-play" data-act="bite">&#127829; Take a bite</button>
        <button type="button" class="arcade-btn" data-act="putback">Put it back</button>
      </div>
      <div class="arcade-stick" hidden><div class="arcade-knob"></div></div>
      <ul class="arcade-sr-list" aria-label="Games in the arcade"></ul>
    </div>`;
  const $ = sel => root.querySelector(sel);
  const cv = $('.arcade-canvas'), hint = $('.arcade-hint'), panel = $('.arcade-panel'), help = $('.arcade-help');
  const holdEl = $('.arcade-hold');
  const stickEl = $('.arcade-stick'), knob = $('.arcade-knob'), soundBtn = $('[data-act="sound"]');
  const crosshair = $('.arcade-crosshair'), resumeEl = $('.arcade-resume');
  const musicEl = $('.arcade-music'), npName = $('.arcade-np-name');
  // Plain links for screen readers and keyboard users who skip the 3D part.
  $('.arcade-sr-list').innerHTML = games.map(gm => `<li><a href="${gm.href}">${escapeHtml(gm.title)}</a></li>`).join('');
  setTimeout(() => help.classList.add('fade'), 6000);

  /* ---- Renderer ---- */
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !touchFirst, powerPreference: 'high-performance' });
  } catch (err) {
    root.querySelector('.arcade-hud').insertAdjacentHTML('beforeend', '<p class="arcade-nogl">This browser could not start WebGL, so the arcade can\'t load.</p>');
    on(root, 'click', e => { if (e.target.closest('[data-act="exit"]')) onExit(); });
    return () => { ac.abort(); root.innerHTML = ''; };
  }
  const pixelRatio = Math.min(devicePixelRatio, touchFirst ? 1.5 : 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07060b);
  scene.fog = new THREE.FogExp2(0x07060b, 0.045);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 80);

  /* ---- Room ---- */
  const rows = Math.max(2, Math.ceil(games.length / 2));
  const SPACING = 1.75;
  const HALF_W = 3.4;
  const Z_NEAR = 3.2;
  const Z_FAR = -(rows * SPACING + 3.2);
  const LEN = Z_NEAR - Z_FAR;
  const HEIGHT = 3.4;
  const zMid = (Z_NEAR + Z_FAR) / 2;

  const floorTex = floorTexture(); floorTex.repeat.set(HALF_W, LEN / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2, LEN),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.5, metalness: 0.3, color: 0xb8b0d0 }));
  floor.rotation.x = -Math.PI / 2; floor.position.z = zMid; scene.add(floor);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2, LEN), new THREE.MeshStandardMaterial({ color: 0x07060b, roughness: 0.9 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, HEIGHT, zMid); scene.add(ceil);

  const wallTex = wallTexture(); wallTex.repeat.set(LEN / 2, HEIGHT / 2);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.75, metalness: 0.1, color: 0xc8c0e0 });
  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(LEN, HEIGHT), wallMat);
    w.rotation.y = -side * Math.PI / 2; w.position.set(side * HALF_W, HEIGHT / 2, zMid); scene.add(w);
  }
  const endTex = wallTexture(); endTex.repeat.set(HALF_W, HEIGHT / 2);
  const endMat = new THREE.MeshStandardMaterial({ map: endTex, roughness: 0.75, metalness: 0.1, color: 0xc8c0e0 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2, HEIGHT), endMat);
  back.position.set(0, HEIGHT / 2, Z_FAR); scene.add(back);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2, HEIGHT), endMat);
  front.rotation.y = Math.PI; front.position.set(0, HEIGHT / 2, Z_NEAR); scene.add(front);

  // Neon tubes: baseboards and ceiling edges.
  const tube = (color, len, x, y, z, bright = 1.1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, len), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(bright) }));
    m.position.set(x, y, z); scene.add(m); return m;
  };
  for (const side of [-1, 1]) {
    tube(side < 0 ? '#3df2ff' : '#ff3ec8', LEN, side * (HALF_W - 0.03), 0.06, zMid);
    tube(side < 0 ? '#ff3ec8' : '#3df2ff', LEN, side * (HALF_W - 0.03), HEIGHT - 0.06, zMid, 0.55);
  }
  // Ceiling light strips running down the aisle.
  const ceilingStrips = [];
  for (let z = Z_NEAR - 1.5; z > Z_FAR + 1; z -= 2.4) {
    ceilingStrips.push(tube('#9b6bff', 1.4, 0, HEIGHT - 0.04, z));
  }

  // Far wall: rainy city window with the neon sign above it.
  const winW = HALF_W * 2 - 1.2, winH = 1.5, winY = 1.35;
  const skyline = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), new THREE.MeshBasicMaterial({ map: skylineTexture() }));
  skyline.position.set(0, winY, Z_FAR + 0.02); scene.add(skyline);
  const rainTexA = rainTexture(), rainTexB = rainTexture();
  rainTexA.repeat.set(2, 1); rainTexB.repeat.set(3, 1.5);
  const rainMatA = new THREE.MeshBasicMaterial({ map: rainTexA, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  const rainMatB = new THREE.MeshBasicMaterial({ map: rainTexB, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
  const rainA = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), rainMatA); rainA.position.set(0, winY, Z_FAR + 0.04); scene.add(rainA);
  const rainB = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), rainMatB); rainB.position.set(0, winY, Z_FAR + 0.05); scene.add(rainB);
  // Window frame.
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1a1626, metalness: 0.8, roughness: 0.3 });
  [[winW + 0.12, 0.08, 0, winY + winH / 2], [winW + 0.12, 0.08, 0, winY - winH / 2], [0.08, winH, -winW / 2, winY], [0.08, winH, winW / 2, winY], [0.05, winH, 0, winY]].forEach(([w, h, x, y]) => {
    const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), frameMat); f.position.set(x, y, Z_FAR + 0.06); scene.add(f);
  });
  const signMat = new THREE.MeshBasicMaterial({ map: signTexture(), transparent: true, depthWrite: false });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.05), signMat);
  sign.position.set(0, HEIGHT - 0.6, Z_FAR + 0.08); scene.add(sign);
  const signLight = new THREE.PointLight(0xff3ec8, 6, 7, 1.6);
  signLight.position.set(0, HEIGHT - 0.8, Z_FAR + 0.8); scene.add(signLight);
  const cityLight = new THREE.PointLight(0x7a3dff, 4, 6, 1.6);
  cityLight.position.set(0, winY, Z_FAR + 1.2); scene.add(cityLight);

  // Entrance wall: an EXIT door back to card view.
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.2), new THREE.MeshStandardMaterial({ color: 0x0c0a12, metalness: 0.7, roughness: 0.35 }));
  door.rotation.y = Math.PI; door.position.set(0, 1.1, Z_NEAR - 0.01); scene.add(door);
  const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.22), new THREE.MeshBasicMaterial({ map: exitTexture() }));
  exitSign.rotation.y = Math.PI; exitSign.position.set(0, 2.45, Z_NEAR - 0.02); scene.add(exitSign);
  exitSign.userData.exit = true; door.userData.exit = true;

  // Lights.
  scene.add(new THREE.HemisphereLight(0x7a5fc0, 0x1a1028, 1.4));
  scene.add(new THREE.AmbientLight(0x221a33, 0.6));

  // Cabinets: two rows facing the aisle.
  const cabinets = [];
  games.forEach((game, i) => {
    const cab = makeCabinet(game, i);
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    const z = Z_NEAR - 2.6 - row * SPACING;
    cab.group.position.set(side * (HALF_W - 0.42), 0, z);
    cab.group.rotation.y = -side * Math.PI / 2;
    scene.add(cab.group);
    cab.group.updateMatrixWorld(true);
    cab.screenWorld = cab.group.localToWorld(cab.screenLocal.clone());
    cab.facing = new THREE.Vector3(-side, 0, 0);
    cab.box = { minX: side < 0 ? -HALF_W : HALF_W - 0.95, maxX: side < 0 ? -HALF_W + 0.95 : HALF_W, minZ: z - CAB_W / 2 - 0.05, maxZ: z + CAB_W / 2 + 0.05 };
    cab.lightPos = cab.group.localToWorld(new THREE.Vector3(0, 1.5, 0.75));
    cab.lightColor = new THREE.Color(cab.color);
    cabinets.push(cab);
  });

  // A fixed handful of colored lights follows you down the aisle, lighting
  // whichever machines are nearest. The room can get as long as the game list
  // without adding lights, which is what slows phones down.
  const lightPool = Array.from({ length: Math.min(cabinets.length, touchFirst ? 6 : 8) }, () => {
    const l = new THREE.PointLight(0xffffff, 9, 4.5, 1.6); scene.add(l); return l;
  });
  const nearPos = new THREE.Vector3();
  function assignLights(from) {
    const sorted = [...cabinets].sort((a, b) => a.lightPos.distanceToSquared(from) - b.lightPos.distanceToSquared(from));
    lightPool.forEach((l, k) => { const c = sorted[k]; l.position.copy(c.lightPos); l.color.copy(c.lightColor); });
  }

  /* ---- Decorations ---- */
  const obstacles = cabinets.map(c => c.box);
  const box = (x, z, hw, hd) => obstacles.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
  const lastRowZ = Z_NEAR - 2.6 - (rows - 1) * SPACING;
  const metal = new THREE.MeshStandardMaterial({ color: 0x2a2436, metalness: 0.8, roughness: 0.3 });

  // Posters above the machines.
  const posterTex = [0, 1, 2, 3].map(posterTexture);
  cabinets.forEach((c, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.84), new THREE.MeshBasicMaterial({ map: posterTex[(i + (i >> 1)) % 4], color: new THREE.Color(0.75, 0.75, 0.75) }));
    m.position.set(side * (HALF_W - 0.01), 2.62, c.group.position.z);
    m.rotation.y = -side * Math.PI / 2;
    scene.add(m);
  });

  // Neon signs on the walls.
  const neonSign = (kind, x, y, z, rotY, size) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: neonShapeTexture(kind), transparent: true, depthWrite: false }));
    m.position.set(x, y, z); m.rotation.y = rotY; scene.add(m); return m;
  };
  neonSign('pizza', -HALF_W + 0.02, 2.15, Z_FAR + 1.4, Math.PI / 2, 1.0);
  neonSign('leaf', -HALF_W + 0.02, 1.9, Z_FAR + 3.4, Math.PI / 2, 1.2);
  const bolt = neonSign('bolt', HALF_W - 0.02, 2.45, Z_FAR + 3.4, -Math.PI / 2, 0.9);

  // Jukebox against the right wall, under the lightning bolt.
  const jukeModel = makeJukeboxModel();
  const jx = HALF_W - 0.3, jz = Z_FAR + 3.4;
  jukeModel.group.position.set(jx, 0, jz); jukeModel.group.rotation.y = -Math.PI / 2;
  scene.add(jukeModel.group);
  box(jx, jz, 0.3, 0.47);
  jukeModel.group.updateMatrixWorld(true);
  juke.place(jukeModel.group.localToWorld(new THREE.Vector3(0, 1.0, 0.4)));
  const jukeLight = new THREE.PointLight(0xff3ec8, 3, 3.5, 1.6);
  jukeLight.position.set(jx - 0.9, 1.2, jz); scene.add(jukeLight);
  const jukeHue = new THREE.Color();
  neonSign('open', -1.9, 1.9, Z_NEAR - 0.02, Math.PI, 1.0);
  const greenGlow = new THREE.PointLight(0x3dff9a, 3, 3, 1.8); greenGlow.position.set(-HALF_W + 0.6, 1.9, Z_FAR + 3.4); scene.add(greenGlow);

  // Carpet runner down the aisle; it glows a little, like blacklight carpet.
  const carpetTex = carpetTexture();
  const runLen = Z_NEAR - 0.5 - (lastRowZ - 0.6);
  carpetTex.repeat.set(1.3, runLen / 1.3);
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(1.3, runLen), new THREE.MeshStandardMaterial({
    map: carpetTex, emissiveMap: carpetTex, emissive: 0xffffff, emissiveIntensity: 0.28, roughness: 0.95, metalness: 0,
  }));
  carpet.rotation.x = -Math.PI / 2; carpet.position.set(0, 0.004, (Z_NEAR - 0.5 + lastRowZ - 0.6) / 2);
  scene.add(carpet);

  // Pipes along the ceiling.
  for (const side of [-1, 1]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, LEN, 10), metal);
    pipe.rotation.x = Math.PI / 2; pipe.position.set(side * (HALF_W - 0.3), HEIGHT - 0.16, zMid); scene.add(pipe);
    const pipe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, LEN, 8), metal);
    pipe2.rotation.x = Math.PI / 2; pipe2.position.set(side * (HALF_W - 0.45), HEIGHT - 0.1, zMid); scene.add(pipe2);
  }

  // Vending machine and a bin on the right.
  const vx = HALF_W - 0.42, vz = Z_FAR + 1.25;
  const vend = new THREE.Group();
  const vendBody = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.9, 0.8), new THREE.MeshStandardMaterial({ color: 0x1c1428, metalness: 0.5, roughness: 0.4 }));
  vendBody.position.y = 0.95; vend.add(vendBody);
  const vendFront = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 1.32), new THREE.MeshBasicMaterial({ map: vendingTexture(), color: new THREE.Color(0.9, 0.9, 0.9) }));
  vendFront.position.set(0, 1.1, 0.401); vend.add(vendFront);
  const vendTrim = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3ec8').multiplyScalar(1.4) });
  for (const sx of [-0.4, 0.4]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.9, 0.02), vendTrim); t.position.set(sx, 0.95, 0.4); vend.add(t); }
  vend.position.set(vx, 0, vz); vend.rotation.y = -Math.PI / 2; scene.add(vend);
  box(vx, vz, 0.42, 0.42);
  const vendLight = new THREE.PointLight(0xff3ec8, 3, 3, 1.8); vendLight.position.set(vx - 0.8, 1.2, vz); scene.add(vendLight);
  const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.55, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x3a3448, metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide }));
  bin.position.set(HALF_W - 0.3, 0.275, vz + 0.75); scene.add(bin); box(HALF_W - 0.3, vz + 0.75, 0.2, 0.2);

  // A neon fern in the far corner. It's a garden, after all.
  const px = -HALF_W + 0.42, pz = Z_FAR + 0.42;
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.4, 16), new THREE.MeshStandardMaterial({ color: 0x16121f, roughness: 0.6 }));
  pot.position.set(px, 0.2, pz); scene.add(pot); box(px, pz, 0.24, 0.24);
  const leafMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#3dff9a').multiplyScalar(1.2) });
  for (let k = 0; k < 9; k++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.7 + (k % 3) * 0.15, 5), leafMat);
    const a = (k / 9) * Math.PI * 2;
    leaf.position.set(px + Math.cos(a) * 0.12, 0.7, pz + Math.sin(a) * 0.12);
    leaf.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
    scene.add(leaf);
  }

  // Snack table with two stools, a lamp, and a slice of pizza on a plate.
  const tx = -1.5, tz = Z_FAR + 1.35, TOP = 0.95;
  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 32), new THREE.MeshStandardMaterial({ color: 0x1a1426, metalness: 0.4, roughness: 0.25 }));
  tableTop.position.set(tx, TOP - 0.02, tz); scene.add(tableTop);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.008, 6, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff8a3d').multiplyScalar(1.4) }));
  ring.rotation.x = Math.PI / 2; ring.position.set(tx, TOP - 0.03, tz); scene.add(ring);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, TOP - 0.04, 12), metal); post.position.set(tx, (TOP - 0.04) / 2, tz); scene.add(post);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.03, 24), metal); foot.position.set(tx, 0.015, tz); scene.add(foot);
  box(tx, tz, 0.45, 0.45);
  for (const sx of [-0.62, 0.62]) {
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 20), new THREE.MeshStandardMaterial({ color: 0x8a1f6a, roughness: 0.5 }));
    seat.position.set(tx + sx, 0.72, tz + 0.1); scene.add(seat);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 8), metal); leg.position.set(tx + sx, 0.35, tz + 0.1); scene.add(leg);
    box(tx + sx, tz + 0.1, 0.17, 0.17);
  }
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.014, 32), new THREE.MeshStandardMaterial({ color: 0x8a8498, roughness: 0.35 }));
  const platePos = new THREE.Vector3(tx + 0.12, TOP + 0.007, tz + 0.18);
  plate.position.copy(platePos); scene.add(plate);
  plate.userData.pizza = true;
  // An invisible, bigger target around the plate so it's easy to tap from a step away.
  const plateTarget = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial());
  plateTarget.visible = false; plateTarget.position.copy(platePos).y += 0.05; plateTarget.userData.pizza = true;
  scene.add(plateTarget);
  // Hanging lamp.
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, HEIGHT - 2.15, 6), metal);
  cord.position.set(tx, (HEIGHT + 2.15) / 2, tz); scene.add(cord);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.22, 0.2, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x241c30, metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide }));
  shade.position.set(tx, 2.05, tz); scene.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd09a').multiplyScalar(1.6) }));
  bulb.position.set(tx, 1.98, tz); scene.add(bulb);
  const lamp = new THREE.PointLight(0xffb36b, 4, 3.5, 1.5); lamp.position.set(tx, 1.9, tz); scene.add(lamp);

  const pizza = makePizza();
  const pizzaOnPlate = () => {
    pizza.group.position.copy(platePos).add(new THREE.Vector3(-0.0, 0.006, 0.085));
    pizza.group.rotation.set(0, 0.5, 0);
    pizza.group.scale.setScalar(1.25);
    scene.add(pizza.group);
  };
  pizzaOnPlate();
  let pizzaState = 'plate'; // plate | held | gone
  let respawnAt = 0;
  assignLights(new THREE.Vector3(0, EYE, Z_NEAR - 1));
  scene.add(camera); // so a slice held in front of the camera gets drawn

  // Floating dust in the neon light.
  const dustN = touchFirst ? 220 : 400;
  const dustPos = new Float32Array(dustN * 3);
  for (let i = 0; i < dustN; i++) {
    dustPos[i * 3] = (Math.random() * 2 - 1) * HALF_W;
    dustPos[i * 3 + 1] = Math.random() * HEIGHT;
    dustPos[i * 3 + 2] = Z_FAR + Math.random() * LEN;
  }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: sharedAssets().glow, color: 0xbfaaff, size: 0.03, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(dust);

  let envTarget = null;
  // Bake the room into an environment map so the floor and cabinets pick up
  // blurry reflections of all the neon. Rendered once, from the middle of the aisle.
  {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.position.set(0, -1.4, -zMid);
    scene.updateMatrixWorld(true);
    const env = pmrem.fromScene(scene, 0.03, 0.1, 40);
    scene.position.set(0, 0, 0);
    scene.updateMatrixWorld(true);
    scene.environment = env.texture;
    envTarget = env;
    pmrem.dispose();
  }

  /* ---- Regulars (the figures come from /assets/people.js) ----
     Players at some of the machines (they step aside when you walk up to
     theirs), a kid with pizza, someone dancing at the jukebox, someone at
     the vending machine, and a couple of people wandering the aisle. */
  const folks = [];
  const crowd = createCrowd({ THREE, scene, shadows: false, getPlayer: () => player, tag: o => folks.push(o) });
  const anyOf = a => a[Math.floor(Math.random() * a.length)];
  const TOPS = [0x1a1a2a, 0x3df2ff, 0xff3ec8, 0x2a2a3a, 0x9b6bff, 0x3a3a48, 0xe8ff3a, 0x202030, 0xff8a3d];
  const kit = (more = {}) => ({ style: 'shirt', top: anyOf(TOPS), bottom: anyOf([0x1a1a24, 0x2a3a5a, 0x3a3a44]), ...more });
  const cabPlayers = new Map();
  [0, 3, 4].filter(i => cabinets[i]).forEach((i, n) => {
    const cab = cabinets[i];
    const side = i % 2 === 0 ? -1 : 1;
    const x = cab.group.position.x + cab.facing.x * 0.92, z = cab.group.position.z;
    const p = crowd.stander(kit(n === 1 ? { kid: true, hat: 'cap', hatColor: 0x3df2ff, hair: 'short' } : { headphones: n === 0, hair: n === 2 ? 'ponytail' : 'short' }), x, z, side * Math.PI / 2, 'play');
    p.home = { x, z, yaw: side * Math.PI / 2 };
    cabPlayers.set(cab, p);
    box(x, z, 0.22, 0.22);
    p.blockRef = obstacles[obstacles.length - 1];
  });
  // A kid watching over the first player's shoulder.
  if (cabinets[0]) {
    const c = cabinets[0], x = c.group.position.x + c.facing.x * 1.25, z = c.group.position.z + 0.62;
    crowd.stander(kit({ kid: true, hair: 'bun' }), x, z, -Math.PI / 2 - 0.6 + Math.PI, 'watch'); box(x, z, 0.2, 0.2);
  }
  crowd.sitter(kit({ kid: true, hold: 'soda', hat: 'beanie', hatColor: 0xff3ec8 }), tx - 0.62, tz + 0.1, Math.PI / 2, 0.75, 'drink');
  crowd.stander(kit({ hair: 'long' }), jx - 1.0, jz, Math.PI / 2, 'dance'); box(jx - 1.0, jz, 0.22, 0.22);
  crowd.stander(kit({ hold: 'soda', sodaColor: 0x3dff9a, hair: 'short', glasses: true }), vx - 0.95, vz + 0.1, Math.PI / 2, 'idle'); box(vx - 0.95, vz + 0.1, 0.22, 0.22);
  // Wandering the aisle, stopping to watch a machine or two.
  const nearZ = Z_NEAR - 1.4, farZ = lastRowZ - 0.4;
  crowd.walker(kit({ hair: 'short', hat: 'cap', hatColor: 0xff3ec8 }), [[-0.5, nearZ, 2, null], [-1.4, (nearZ + farZ) / 2, 4, -Math.PI / 2], [-0.5, farZ, 3, null]], 0.9);
  crowd.walker(kit({ kid: true, hair: 'ponytail' }), [[0.6, farZ, 1, null], [0.6, nearZ, 1, null]], 1.8);
  function stepAside(cab) {
    const p = cabPlayers.get(cab);
    if (!p) return;
    p.x = p.home.x; p.z = p.home.z + (cab === cabinets[0] ? -0.75 : 0.75);
    p.mood = 'watch'; p.yaw = p.home.yaw + (p.z > p.home.z ? 0.6 : -0.6) * Math.sign(p.home.yaw);
    p.blockRef.minZ = p.z - 0.22; p.blockRef.maxZ = p.z + 0.22;
  }
  function stepBack(cab) {
    const p = cabPlayers.get(cab);
    if (!p) return;
    setTimeout(() => {
      if (focused === cab) return;
      p.x = p.home.x; p.z = p.home.z; p.yaw = p.home.yaw; p.mood = 'play';
      p.blockRef.minZ = p.z - 0.22; p.blockRef.maxZ = p.z + 0.22;
    }, 1500);
  }

  /* ---- Post-processing: bloom makes the neon glow ---- */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), touchFirst ? 0.45 : 0.5, 0.4, 0.7);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.resolution.set(w * (touchFirst ? 0.5 : 0.75), h * (touchFirst ? 0.5 : 0.75));
    camera.aspect = w / h;
    // Keep a wide-enough view sideways, so a phone held upright still sees both rows.
    const hfov = THREE.MathUtils.degToRad(84);
    const vfov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / camera.aspect));
    camera.fov = THREE.MathUtils.clamp(vfov, 58, 100);
    camera.updateProjectionMatrix();
  }
  resize();
  on(window, 'resize', resize);

  /* ---- Player ---- */
  const player = { x: 0, z: Z_NEAR - 1.0, yaw: 0, pitch: -0.04 };
  const keys = new Set();
  const move = { x: 0, y: 0 }; // virtual stick
  let mode = 'walk'; // walk | focus | launching
  let focused = null, hovered = null, hoveredPizza = false, hoverKind = null, hoveredFolk = null;
  function greetFolk(d) { crowd.greet(d); flashHint(GREETINGS.arcade[Math.floor(Math.random() * GREETINGS.arcade.length)], 3000); }
  let tween = null;
  let stepDist = 0, bob = 0;

  function blocked(x, z) {
    const r = 0.28;
    if (x < -HALF_W + r || x > HALF_W - r || z > Z_NEAR - r || z < Z_FAR + r) return true;
    for (const b of obstacles) {
      if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return true;
    }
    return crowd.blocks(x, z);
  }

  function placeCamera() {
    camera.position.set(player.x, EYE + Math.sin(bob) * (reduceMotion ? 0 : 0.025), player.z);
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  }
  placeCamera();

  /* ---- Input ---- */
  on(window, 'keydown', e => {
    if (e.target.closest && e.target.closest('input, textarea')) return;
    const k = e.key.toLowerCase();
    if (mode === 'focus') {
      if (k === 'enter' || k === 'e' || k === ' ') { e.preventDefault(); play(); }
      else if (k === 'escape' || k === 'backspace') { e.preventDefault(); unfocus(); }
      return;
    }
    if (k === 'escape') return; // Esc only frees the mouse; leave by the hatch or the To the sub button
    if ((k === 'e' || k === 'enter') && hovered) { e.preventDefault(); focus(hovered); return; }
    if ((k === 'e' || k === 'enter') && hoveredPizza) { e.preventDefault(); pickUpPizza(); return; }
    if ((k === 'e' || k === 'enter') && hoverKind === 'juke') { e.preventDefault(); useJukebox(); return; }
    if ((k === 'e' || k === 'enter') && hoverKind === 'exit') { e.preventDefault(); toSub(); return; }
    if ((k === 'e' || k === 'enter') && hoverKind === 'person' && hoveredFolk) { e.preventDefault(); greetFolk(hoveredFolk); return; }
    if (k === 'n') { e.preventDefault(); if (juke.playing) juke.next(); else useJukebox(); return; }
    if ((k === 'e' || k === 'b') && pizzaState === 'held') { e.preventDefault(); bitePizza(); return; }
    if (k === 'q' && pizzaState === 'held') { e.preventDefault(); putBackPizza(); return; }
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      keys.add(k); if (k.startsWith('arrow')) e.preventDefault();
    }
  });
  on(window, 'keyup', e => keys.delete(e.key.toLowerCase()));
  on(window, 'blur', () => keys.clear());

  const pointers = new Map(); // id -> { kind: 'look'|'stick', x, y, sx, sy, t }
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  /* Mouse: pointer lock. The first click grabs the mouse; after that the mouse
     turns your head and a click acts on whatever is under the crosshair. */
  const MOUSE_SENS = 0.0022;
  const mouse = pointerLook({
    el: cv, signal: ac.signal,
    onLook(dx, dy) {
      if (mode !== 'walk' || tween) return;
      player.yaw -= dx * MOUSE_SENS;
      player.pitch = THREE.MathUtils.clamp(player.pitch - dy * MOUSE_SENS, -0.9, 0.7);
    },
    onClick() {
      const r = cv.getBoundingClientRect();
      tap(r.left + r.width / 2, r.top + r.height / 2);
    },
    onChange(locked) {
      if (!locked) keys.clear();
      if (locked) help.classList.add('fade');
      syncLockUi();
    },
  });
  function syncLockUi() {
    const walking = mode === 'walk' && !tween;
    crosshair.hidden = !(mouse.locked && walking);
    resumeEl.hidden = !(mouse.supported && !mouse.locked && walking);
  }
  syncLockUi();

  on(cv, 'pointerdown', e => {
    if (e.pointerType === 'mouse' && mouse.supported) return; // handled by pointer lock
    cv.setPointerCapture(e.pointerId);
    const isTouch = e.pointerType === 'touch';
    const kind = isTouch && e.clientX < root.clientWidth * 0.45 && mode === 'walk' ? 'stick' : 'look';
    pointers.set(e.pointerId, { kind, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() });
    if (kind === 'stick') {
      stickEl.hidden = false;
      stickEl.style.left = e.clientX + 'px'; stickEl.style.top = e.clientY + 'px';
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
    } else if (mode === 'walk') {
      const sens = e.pointerType === 'touch' ? 0.006 : 0.0045;
      player.yaw -= dx * sens;
      player.pitch = THREE.MathUtils.clamp(player.pitch - dy * sens, -0.9, 0.7);
    }
  });
  const endPointer = e => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    pointers.delete(e.pointerId);
    if (p.kind === 'stick') { move.x = move.y = 0; stickEl.hidden = true; }
    const moved = Math.hypot(e.clientX - p.sx, e.clientY - p.sy);
    if (e.type === 'pointerup' && moved < 8 && performance.now() - p.t < 450) tap(e.clientX, e.clientY);
  };
  on(cv, 'pointerup', endPointer);
  on(cv, 'pointercancel', endPointer);
  on(cv, 'contextmenu', e => e.preventDefault());

  function pick(x, y) {
    const rect = cv.getBoundingClientRect();
    ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    ray.far = 7;
    const hit = ray.intersectObjects([...cabinets.map(c => c.group), door, exitSign, plateTarget, pizza.group, jukeModel.group, ...folks], true)[0];
    return hit ? hit.object.userData : null;
  }

  function tap(x, y) {
    sfx.listen(camera);
    if (mode === 'focus') {
      const d = pick(x, y);
      if (d && d.cab === focused) play();
      return;
    }
    if (mode !== 'walk') return;
    const d = pick(x, y);
    if (d?.cab) focus(d.cab);
    else if (d?.exit) toSub();
    else if (d?.jukebox) useJukebox();
    else if (d?.person) greetFolk(d);
    else if (d?.pizza && pizzaState === 'plate') {
      if (camera.position.distanceTo(platePos) < 3.2) pickUpPizza();
      else flashHint('Walk over to the table to grab the pizza');
    }
  }

  root.querySelector('.arcade-hud').addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'exit') onExit();
    else if (act === 'sound') toggleSound();
    else if (act === 'nextsong') juke.next();
    else if (act === 'music') { juke.stop(); localStorage.setItem(MUSIC_KEY, 'off'); }
    else if (act === 'play') play();
    else if (act === 'back') unfocus();
    else if (act === 'bite') bitePizza();
    else if (act === 'putback') putBackPizza();
  }, { signal: ac.signal });

  function setSoundUi() {
    soundBtn.setAttribute('aria-pressed', String(sfx.on));
    soundBtn.innerHTML = sfx.on ? '&#128266; Sound on' : '&#128263; Sound off';
  }
  function toggleSound() {
    if (sfx.on) { sfx.disable(); juke.stop(); localStorage.setItem(SOUND_KEY, 'off'); }
    else if (sfx.enable()) {
      localStorage.setItem(SOUND_KEY, 'on'); sfx.powerUp();
      if (localStorage.getItem(MUSIC_KEY) !== 'off') juke.start();
    }
    setSoundUi();
  }

  /* ---- Jukebox ---- */
  function useJukebox() {
    localStorage.setItem(MUSIC_KEY, 'on');
    if (!sfx.on) { toggleSound(); if (!juke.playing) juke.start(); }
    else if (juke.playing) juke.next();
    else juke.start();
  }
  juke.onChange = () => {
    musicEl.hidden = !juke.playing || mode !== 'walk';
    if (juke.playing) {
      npName.textContent = TRACKS[juke.track].name;
      flashHint(`&#9835; <b>${TRACKS[juke.track].name}</b> &middot; ${touchFirst ? 'tap the jukebox or Next' : 'click the jukebox or press N'} for the next song`, 3200);
    }
  };

  /* ---- Pizza ---- */
  let hintTimer = 0;
  function flashHint(html, ms = 2200) {
    hint.innerHTML = html; hint.hidden = false;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { if (!hovered && !hoverKind) hint.hidden = true; }, ms);
  }

  function pickUpPizza() {
    if (pizzaState !== 'plate' || mode !== 'walk') return;
    pizzaState = 'held'; hoveredPizza = false;
    camera.add(pizza.group);
    pizza.group.position.set(0.13, -0.19, -0.3);
    pizza.group.scale.setScalar(1);
    pizza.group.rotation.set(0.75, 0.25, 0.15);
    holdEl.hidden = false;
    flashHint(touchFirst ? 'Got it. Tap <b>Take a bite</b>' : 'Got it. Press <b>E</b> to take a bite, <b>Q</b> to put it back');
    sfx.pop();
  }

  function bitePizza() {
    if (pizzaState !== 'held') return;
    sfx.crunch();
    if (pizza.bites >= 2) {
      camera.remove(pizza.group);
      pizzaState = 'gone'; holdEl.hidden = true;
      respawnAt = clock.elapsedTime + 8;
      flashHint('Delicious. The kitchen will put out another slice', 3000);
      return;
    }
    pizza.setBites(pizza.bites + 1);
    pizza.group.position.z -= 0.02; // lean in a little after each bite
  }

  function putBackPizza() {
    if (pizzaState !== 'held') return;
    camera.remove(pizza.group);
    pizzaOnPlate();
    pizzaState = 'plate'; holdEl.hidden = true;
    sfx.clink();
    flashHint('Saved it for later');
  }

  /* ---- Focus and launch ---- */
  function focus(cab) {
    stepAside(cab);
    focused = cab; mode = 'focus';
    holdEl.hidden = true; musicEl.hidden = true;
    if (hovered) { hovered.marqueeMat.color.setScalar(0.85); hovered = null; }
    keys.clear(); move.x = move.y = 0; stickEl.hidden = true;
    mouse.unlock(); syncLockUi();
    cab.screen.state = 'focus';
    const target = cab.screenWorld.clone();
    const stand = target.clone().addScaledVector(cab.facing, 1.05);
    const look = new THREE.Vector3().subVectors(target, new THREE.Vector3(stand.x, 1.52, stand.z));
    tween = {
      t: 0, dur: 0.55,
      from: { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch, y: camera.position.y },
      to: { x: stand.x, z: stand.z, yaw: Math.atan2(-look.x, -look.z), pitch: Math.atan2(look.y, Math.hypot(look.x, look.z)), y: 1.52 },
    };
    // Turn the short way round.
    let dy = tween.to.yaw - tween.from.yaw;
    dy = ((dy + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    tween.to.yaw = tween.from.yaw + dy;

    const gm = cab.game;
    panel.querySelector('.arcade-panel-meta').textContent = [gm.status, gm.tags].filter(Boolean).join('  ·  ');
    panel.querySelector('.arcade-panel-title').textContent = gm.title;
    panel.querySelector('.arcade-panel-excerpt').textContent = gm.excerpt;
    panel.style.setProperty('--neon', cab.color);
    panel.querySelector('.arcade-play').innerHTML = '&#9654; Insert coin';
    panel.hidden = false; hint.hidden = true;
    panel.querySelector('.arcade-play').focus({ preventScroll: true });
    sfx.select();
  }

  function unfocus() {
    if (mode !== 'focus') return;
    focused.screen.state = 'attract';
    stepBack(focused);
    // Step back from the machine a little so it doesn't refocus straight away.
    const back = new THREE.Vector3(player.x, 0, player.z).addScaledVector(focused.facing, 0.5);
    tween = {
      t: 0, dur: 0.35,
      from: { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch, y: camera.position.y },
      to: { x: blocked(back.x, back.z) ? player.x : back.x, z: blocked(back.x, back.z) ? player.z : back.z, yaw: player.yaw, pitch: -0.04, y: EYE },
      after: () => { mode = 'walk'; holdEl.hidden = pizzaState !== 'held'; musicEl.hidden = !juke.playing; syncLockUi(); },
    };
    focused = null; panel.hidden = true;
    mouse.lock(); // grab the mouse again (works when this came from a click or key)
    sfx.back();
  }

  function play() {
    if (mode !== 'focus' || !focused) return;
    mode = 'launching';
    focused.screen.state = 'ready';
    focused.screen.stateAt = performance.now();
    sfx.coin();
    const href = focused.game.href;
    panel.querySelector('.arcade-play').textContent = 'Loading…';
    setTimeout(() => { location.href = href; }, sfx.on ? 900 : 450);
  }

  /* ---- Loop ---- */
  const clock = new THREE.Clock();
  let raf = 0, lightTimer = 0, screenTimer = 0, attractTimer = 2, flickerUntil = 0;
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), tmp = new THREE.Vector3();
  const centre = new THREE.Vector2(0, 0);
  const SLOT = new THREE.Color('#ff5a3d');

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    crowd.update(dt, t);

    if (tween) {
      tween.t += dt / tween.dur;
      const k = tween.t >= 1 ? 1 : 1 - Math.pow(1 - tween.t, 3);
      const lerp = (a, b) => a + (b - a) * k;
      player.x = lerp(tween.from.x, tween.to.x); player.z = lerp(tween.from.z, tween.to.z);
      player.yaw = lerp(tween.from.yaw, tween.to.yaw); player.pitch = lerp(tween.from.pitch, tween.to.pitch);
      camera.position.set(player.x, lerp(tween.from.y, tween.to.y), player.z);
      camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
      if (tween.t >= 1) { const after = tween.after; tween = null; after?.(); }
    } else if (mode === 'walk') {
      let mx = move.x, mz = move.y;
      if (keys.has('a')) mx -= 1;
      if (keys.has('d')) mx += 1;
      if (keys.has('w') || keys.has('arrowup')) mz -= 1;
      if (keys.has('s') || keys.has('arrowdown')) mz += 1;
      // Arrow left/right turn, which feels right for keyboard-only players.
      if (keys.has('arrowleft')) player.yaw += dt * 2;
      if (keys.has('arrowright')) player.yaw -= dt * 2;
      const len = Math.hypot(mx, mz);
      if (len > 0.05) {
        const speed = (keys.has('shift') ? 3.6 : 2.3) * Math.min(1, len);
        mx /= Math.max(1, len); mz /= Math.max(1, len);
        fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
        right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
        tmp.set(0, 0, 0).addScaledVector(right, mx).addScaledVector(fwd, -mz).normalize().multiplyScalar(speed * dt);
        const before = { x: player.x, z: player.z };
        if (!blocked(player.x + tmp.x, player.z)) player.x += tmp.x;
        if (!blocked(player.x, player.z + tmp.z)) player.z += tmp.z;
        const d = Math.hypot(player.x - before.x, player.z - before.z);
        stepDist += d; bob += d * 6.5;
        if (stepDist > 0.62) { stepDist = 0; sfx.step(); }
      }
      placeCamera();

      // What is the player looking at?
      ray.setFromCamera(centre, camera); ray.far = 3;
      const targets = [...cabinets.map(c => c.group), jukeModel.group, door, exitSign, ...folks];
      if (pizzaState === 'plate') targets.push(pizza.group, plateTarget);
      ray.far = 3.6;
      const hit = ray.intersectObjects(targets, true)[0];
      const ud = hit ? hit.object.userData : {};
      const next = ud.cab || null;
      const kind = ud.cab ? 'cab' : ud.pizza && pizzaState === 'plate' ? 'pizza' : ud.jukebox ? 'juke' : ud.exit ? 'exit' : ud.person ? 'person' : null;
      hoveredFolk = ud.person ? ud : null;
      const nextPizza = kind === 'pizza';
      const verb = touchFirst ? 'tap' : 'press E or click';
      if (kind !== hoverKind && kind !== 'cab') {
        hoverKind = kind; hoveredPizza = nextPizza;
        if (kind === 'pizza') hint.innerHTML = `<b>Pizza slice</b> &middot; ${verb} to pick it up`;
        else if (kind === 'juke') hint.innerHTML = juke.playing
          ? `<b>Jukebox</b> &middot; ${verb} (or ${touchFirst ? 'Next' : 'N'}) for the next song`
          : `<b>Jukebox</b> &middot; ${verb} to play some synthwave`;
        else if (kind === 'exit') hint.innerHTML = `<b>Hatch to the submarine</b> &middot; ${verb} to go back to the hub`;
        else if (kind === 'person') hint.innerHTML = `<b>Someone in the arcade</b> &middot; ${verb} to say hi`;
        if (kind) { hint.hidden = false; sfx.hover(); }
        else if (!next) hint.hidden = true;
      } else if (kind === 'cab') { hoverKind = 'cab'; hoveredPizza = false; }
      if (next !== hovered) {
        if (hovered) hovered.marqueeMat.color.setScalar(0.85);
        hovered = next;
        if (hovered) {
          hovered.marqueeMat.color.setScalar(1.15);
          hint.innerHTML = `<b>${escapeHtml(hovered.game.title)}</b> &middot; ${touchFirst ? 'tap the machine to play' : 'press E or click to play'}`;
          hint.hidden = false;
          sfx.hover();
        } else if (!hoverKind) hint.hidden = true;
      }
    }

    // Held slice sways as you walk; a fresh one shows up a while after you finish.
    if (pizzaState === 'held') {
      pizza.group.position.y = -0.19 + Math.sin(bob * 0.5) * (reduceMotion ? 0 : 0.008);
    } else if (pizzaState === 'gone' && t > respawnAt) {
      pizza.setBites(0); pizzaOnPlate(); pizzaState = 'plate';
      if (camera.position.distanceTo(platePos) < 6) sfx.ding();
    }

    // Jukebox: record spins and the neon pulses with the beat.
    const beat = juke.pulse();
    if (juke.playing) jukeModel.record.rotation.z -= dt * 3.5;
    jukeHue.setHSL((t * 0.05) % 1, 1, 0.5).multiplyScalar(0.7 + beat * 0.6);
    jukeModel.tubes[0].material.color.copy(jukeHue);
    jukeModel.tubes[1].material.color.setHSL((t * 0.05 + 0.5) % 1, 1, 0.5).multiplyScalar(0.7 + beat * 0.6);
    jukeLight.color.setHSL((t * 0.05) % 1, 1, 0.6);
    jukeLight.intensity = 2.5 + beat * 6;

    // Move the light pool to the machines nearest you.
    lightTimer -= dt;
    if (lightTimer <= 0) { lightTimer = 0.3; assignLights(camera.position); }

    // Screens redraw at about 20fps, only the ones nearby.
    screenTimer += dt;
    if (screenTimer > 0.05) {
      screenTimer = 0;
      for (const c of cabinets) {
        if (c === focused || camera.position.distanceTo(c.screenWorld) < 9) drawScreen(c.screen, t);
      }
      if (camera.position.distanceTo(jukeModel.group.position) < 11) drawJukeDisplay(jukeModel.display, juke, t);
    }

    // A nearby machine plays a little jingle now and then.
    attractTimer -= dt;
    if (attractTimer <= 0 && sfx.on && mode === 'walk') {
      attractTimer = 2.5 + Math.random() * 3;
      let best = null, bd = 4.5;
      for (const c of cabinets) { const d = camera.position.distanceTo(c.screenWorld); if (d < bd) { bd = d; best = c; } }
      if (best) sfx.attract(best, camera);
    }
    if (sfx.on) sfx.listen(camera);

    // Neon flicker on the big sign, and blinking coin slots.
    if (!reduceMotion) {
      if (t > flickerUntil && Math.random() < 0.004) flickerUntil = t + 0.06 + Math.random() * 0.18;
      const lit = t > flickerUntil ? 1 : (Math.random() < 0.5 ? 0.25 : 0.8);
      signMat.opacity = lit; signLight.intensity = 6 * lit;
      for (const c of cabinets) c.slotMat.color.copy(SLOT).multiplyScalar(Math.sin(t * 3 + c.index) > 0 ? 1.6 : 0.6);
      rainTexA.offset.y += dt * 1.1; rainTexB.offset.y += dt * 1.7;
      dust.rotation.y = Math.sin(t * 0.05) * 0.05;
      dust.position.y = Math.sin(t * 0.3) * 0.05;
    }

    composer.render();
  }

  // Wait for the site fonts so the marquees are lettered properly.
  const fontsReady = document.fonts ? Promise.race([
    Promise.all([document.fonts.load(`700 40px ${FONT}`), document.fonts.load(`400 20px ${MONO}`)]),
    new Promise(r => setTimeout(r, 1500)),
  ]) : Promise.resolve();
  fontsReady.then(() => {
    if (ac.signal.aborted) return;
    for (const c of cabinets) {
      const old = c.marqueeMat.map; c.marqueeMat.map = marqueeTexture(c.game.title, c.color); old.dispose();
    }
    signMat.map.dispose(); signMat.map = signTexture();
    exitSign.material.map.dispose(); exitSign.material.map = exitTexture();
  });

  // Sound starts off. Once it has been switched on it stays on for next time;
  // browsers still need a tap before audio plays, so resume on the first one.
  if (localStorage.getItem(SOUND_KEY) === 'on' && sfx.enable()) {
    setSoundUi();
    if (localStorage.getItem(MUSIC_KEY) !== 'off') juke.start();
    on(window, 'pointerdown', () => { if (sfx.on) sfx.ctx.resume(); }, { once: true, capture: true });
  }

  // Coming back with the browser's back button after launching a game.
  on(window, 'pageshow', e => {
    if (e.persisted && mode === 'launching' && focused) {
      mode = 'focus';
      panel.querySelector('.arcade-play').innerHTML = '&#9654; Insert coin';
      unfocus();
    }
  });

  on(document, 'visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; sfx.ctx?.suspend(); }
    else if (!raf) { clock.getDelta(); frame(); if (sfx.on) sfx.ctx.resume(); }
  });
  frame();

  if (new URLSearchParams(location.search).has('debug')) window.__arcade = { scene, camera, player, crowd };

  return function stop() {
    mouse.unlock();
    ac.abort();
    cancelAnimationFrame(raf);
    juke.close();
    sfx.close();
    scene.traverse(o => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach(m => { m.map?.dispose(); m.dispose(); });
    });
    envTarget?.dispose();
    pizza.dispose();
    clearTimeout(hintTimer);
    composer.dispose?.();
    renderer.dispose();
    renderer.forceContextLoss();
    shared = null;
    root.innerHTML = '';
  };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
