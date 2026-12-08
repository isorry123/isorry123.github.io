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

const NEON = ['#3df2ff', '#ff3ec8', '#e8ff3a', '#9b6bff', '#ff8a3d', '#3dff9a'];
const EYE = 1.6;
const SOUND_KEY = 'arcade-sound';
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
    // Rain on the window and the room's air handling.
    const rain = c.createBufferSource();
    rain.buffer = this.noise; rain.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const rg = c.createGain(); rg.gain.value = 0.22;
    rain.connect(lp).connect(rg).connect(this.master); rain.start();
    // Low synth drone, two detuned saws.
    const dg = c.createGain(); dg.gain.value = 0.025;
    const dlp = c.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 220;
    dlp.connect(dg).connect(this.master);
    [55, 55.6, 82.4].forEach(f => {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      o.connect(dlp); o.start();
    });
    // Slow swell on the drone.
    const lfo = c.createOscillator(); lfo.frequency.value = 0.07;
    const lg = c.createGain(); lg.gain.value = 120;
    lfo.connect(lg).connect(dlp.frequency); lfo.start();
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
  g.font = `700 52px ${FONT}`; g.shadowColor = '#3dff9a'; g.shadowBlur = 20;
  g.fillStyle = '#c8ffe0'; g.fillText('EXIT ▸', 128, 50);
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
  const stripMat = new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(1.6) });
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
    map: A.glow, color: col, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false,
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
   Main
   ------------------------------------------------------------------------- */
export function startArcade({ root, games, onExit }) {
  const ac = new AbortController();
  const on = (el, ev, fn, opt = {}) => el.addEventListener(ev, fn, { ...opt, signal: ac.signal });
  const touchFirst = matchMedia('(pointer: coarse)').matches;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sfx = new Sfx();

  /* ---- HUD ---- */
  root.innerHTML = `
    <canvas class="arcade-canvas" aria-label="3D arcade. Each arcade machine is one of the games listed in card view."></canvas>
    <div class="arcade-hud">
      <div class="arcade-top">
        <button type="button" class="arcade-btn" data-act="exit">&larr; Cards</button>
        <span class="arcade-title">ARCADE MODE</span>
        <button type="button" class="arcade-btn" data-act="sound" aria-pressed="false">&#128263; Sound off</button>
      </div>
      <div class="arcade-help">${touchFirst
        ? 'Left thumb to walk &middot; right thumb to look &middot; tap a machine'
        : 'WASD or arrows to walk &middot; drag to look &middot; click a machine or press E'}</div>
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
      <div class="arcade-stick" hidden><div class="arcade-knob"></div></div>
      <ul class="arcade-sr-list" aria-label="Games in the arcade"></ul>
    </div>`;
  const $ = sel => root.querySelector(sel);
  const cv = $('.arcade-canvas'), hint = $('.arcade-hint'), panel = $('.arcade-panel'), help = $('.arcade-help');
  const stickEl = $('.arcade-stick'), knob = $('.arcade-knob'), soundBtn = $('[data-act="sound"]');
  // Plain links for screen readers and keyboard users who skip the 3D part.
  $('.arcade-sr-list').innerHTML = games.map(gm => `<li><a href="${gm.href}">${escapeHtml(gm.title)}</a></li>`).join('');
  setTimeout(() => help.classList.add('fade'), 6000);

  /* ---- Renderer ---- */
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !touchFirst, powerPreference: 'high-performance' });
  } catch (err) {
    root.querySelector('.arcade-hud').insertAdjacentHTML('beforeend', '<p class="arcade-nogl">This browser could not start WebGL, so the arcade can\'t load. Card view still works.</p>');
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
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.22, metalness: 0.6, color: 0xb8b0d0 }));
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
    if (i < 10) {
      const light = new THREE.PointLight(new THREE.Color(cab.color), 9, 4.5, 1.6);
      light.position.copy(cab.group.localToWorld(new THREE.Vector3(0, 1.5, 0.75)));
      scene.add(light);
    }
    cabinets.push(cab);
  });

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

  /* ---- Post-processing: bloom makes the neon glow ---- */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), touchFirst ? 0.6 : 0.7, 0.45, 0.62);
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
  let focused = null, hovered = null;
  let tween = null;
  let stepDist = 0, bob = 0;

  function blocked(x, z) {
    const r = 0.28;
    if (x < -HALF_W + r || x > HALF_W - r || z > Z_NEAR - r || z < Z_FAR + r) return true;
    for (const c of cabinets) {
      const b = c.box;
      if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return true;
    }
    return false;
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
    if (k === 'escape') { onExit(); return; }
    if ((k === 'e' || k === 'enter') && hovered) { e.preventDefault(); focus(hovered); return; }
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      keys.add(k); if (k.startsWith('arrow')) e.preventDefault();
    }
  });
  on(window, 'keyup', e => keys.delete(e.key.toLowerCase()));
  on(window, 'blur', () => keys.clear());

  const pointers = new Map(); // id -> { kind: 'look'|'stick', x, y, sx, sy, t }
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  on(cv, 'pointerdown', e => {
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
    const hit = ray.intersectObjects([...cabinets.map(c => c.group), door, exitSign], true)[0];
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
    else if (d?.exit) onExit();
  }

  root.querySelector('.arcade-hud').addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'exit') onExit();
    else if (act === 'sound') toggleSound();
    else if (act === 'play') play();
    else if (act === 'back') unfocus();
  }, { signal: ac.signal });

  function setSoundUi() {
    soundBtn.setAttribute('aria-pressed', String(sfx.on));
    soundBtn.innerHTML = sfx.on ? '&#128266; Sound on' : '&#128263; Sound off';
  }
  function toggleSound() {
    if (sfx.on) { sfx.disable(); localStorage.setItem(SOUND_KEY, 'off'); }
    else if (sfx.enable()) { localStorage.setItem(SOUND_KEY, 'on'); sfx.powerUp(); }
    setSoundUi();
  }

  /* ---- Focus and launch ---- */
  function focus(cab) {
    focused = cab; mode = 'focus';
    if (hovered) { hovered.marqueeMat.color.setScalar(0.85); hovered = null; }
    keys.clear(); move.x = move.y = 0; stickEl.hidden = true;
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
    // Step back from the machine a little so it doesn't refocus straight away.
    const back = new THREE.Vector3(player.x, 0, player.z).addScaledVector(focused.facing, 0.5);
    tween = {
      t: 0, dur: 0.35,
      from: { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch, y: camera.position.y },
      to: { x: blocked(back.x, back.z) ? player.x : back.x, z: blocked(back.x, back.z) ? player.z : back.z, yaw: player.yaw, pitch: -0.04, y: EYE },
      after: () => { mode = 'walk'; },
    };
    focused = null; panel.hidden = true;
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
  let raf = 0, screenTimer = 0, attractTimer = 2, flickerUntil = 0;
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), tmp = new THREE.Vector3();
  const centre = new THREE.Vector2(0, 0);
  const SLOT = new THREE.Color('#ff5a3d');

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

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
      ray.setFromCamera(centre, camera); ray.far = 2.6;
      const hit = ray.intersectObjects(cabinets.map(c => c.group), true)[0];
      const next = hit ? hit.object.userData.cab : null;
      if (next !== hovered) {
        if (hovered) hovered.marqueeMat.color.setScalar(0.85);
        hovered = next;
        if (hovered) {
          hovered.marqueeMat.color.setScalar(1.15);
          hint.innerHTML = `<b>${escapeHtml(hovered.game.title)}</b> &middot; ${touchFirst ? 'tap the machine to play' : 'press E or click to play'}`;
          hint.hidden = false;
          sfx.hover();
        } else hint.hidden = true;
      }
    }

    // Screens redraw at about 20fps, only the ones nearby.
    screenTimer += dt;
    if (screenTimer > 0.05) {
      screenTimer = 0;
      for (const c of cabinets) {
        if (c === focused || camera.position.distanceTo(c.screenWorld) < 9) drawScreen(c.screen, t);
      }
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

  return function stop() {
    ac.abort();
    cancelAnimationFrame(raf);
    sfx.close();
    scene.traverse(o => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach(m => { m.map?.dispose(); m.dispose(); });
    });
    envTarget?.dispose();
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
