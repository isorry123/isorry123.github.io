/* Nihon: a riverside street in old Japan on a moonlit night, built in three.js.
   Through the hatch next to the arcade on the USS Junpei you come out of a
   brass hatch in a plaster wall at the south end of a street. Wooden houses
   line the right-hand side, a paper lantern at every door; strings of red
   lanterns run along the river on the left. Fishing boats sit on the water,
   a red arched bridge crosses to the far bank, where there's a torii, a
   five-storey pagoda under cherry trees and a temple bell you can ring.

   The look is borrowed from shin-hanga night prints: deep indigo, a big
   moon, warm lantern light on dark water.

   Things to do: ring the bell, sit at the tea stall, say hello to the cat,
   read the notice board (what's new aboard), cross the bridge, and walk out
   along the jetty to board the little training yacht, where the captain's
   logbook from his sailing lessons in Japan is waiting on the seat.
   Halfway up the street, one house has become a pachinko parlor (月影,
   Tsukikage) with a playable machine inside (/archive/japan/pachinko.js), and an old
   family photograph on a shelf by its door.

   Built like the arcade, the pub and the island: pointer-lock WASD on a
   computer, thumbs on a phone, sound off until you turn it on.

   Usage: startRiverTown({ root, onExit }) -> returns a stop() function. */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { pointerLook } from '/archive/assets/pointer-look.js';
import { createCrowd, GREETINGS } from '/archive/assets/people.js';
import * as Q from '/archive/assets/quests.js';

const EYE = 1.6;
const SOUND_KEY = 'rivertown-sound';
const SERIF = 'Georgia, "Times New Roman", serif';
const JP = '"Hiragino Mincho ProN", "Yu Mincho", "YuMincho", "MS Mincho", "Noto Serif CJK JP", "Noto Serif JP", serif';

/* Metres. North is -z. The river runs north-south between x = -16 and x = 0. */
const WATER_Y = -1.1;
const STREET = { minX: 0.4, maxX: 5.8, minZ: -43.4, maxZ: 13.4 };
const HOUSE_X = 6.2;                 // the fronts of the houses on the street
const FAR = { edge: -16, minX: -28.8, maxX: -16.5, minZ: -43.4, maxZ: 1.6, houseX: -30 };
const BRIDGE = { z: -18, x0: 0.6, x1: -16.6, w: 2.4, h: 2.1 };
const PIER = { minX: -1.7, maxX: 0.5, minZ: -5.2, maxZ: -3.8 };
const JETTY = { minX: -4.4, maxX: 0.5, minZ: -34.6, maxZ: -33.2 }; // out to the training yacht
const YACHT = { x: -5.4, z: -34.7 };
const HATCH = { x: 3, z: 14 };
const STALL = { x: 1.6, z: 3.5 };
const PARLOR = { z: -8, w: 6.4 };    // the pachinko parlor, on the street side
const PAGODA = { x: -23.5, z: -31 };
const BELFRY = { x: -22, z: -8 };
const MOON_DIR = new THREE.Vector3(-0.42, 0.3, -0.86).normalize();

const rnd = (a, b) => a + Math.random() * (b - a);

/* The logbook on the training yacht: the captain's own words about learning
   to sail in Japan, with pencil sketches in the margins. Shown two pages to
   a spread on a wide screen, one at a time on a phone. */
const INK = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const LOG_PAGES = [
  `<p class="rt-log-kicker">Ship&rsquo;s log</p>
   <h3>The training yacht</h3>
   <p class="rt-log-sub">Kept by a ten-year-old, one month in Japan</p>
   <svg viewBox="0 0 200 150" class="rt-log-sketch" aria-hidden="true">
     <path ${INK} d="M100 18 V112"/><path ${INK} d="M102 22 Q140 70 150 108 H102 Z"/><path ${INK} d="M98 30 Q70 75 62 108 H98"/>
     <path ${INK} d="M48 114 H160 Q152 128 132 130 H70 Q54 128 48 114 Z"/>
     <path ${INK} opacity="0.55" d="M20 138 q12 -6 24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0"/>
   </svg>`,
  `<h3>Day one</h3>
   <p>When I was about ten years old, my dad sent us to Japan. We spent one month there, and it is one of the highlights of my life.</p>
   <p>I was enrolled in yacht lessons, where I learned to sail in a little training yacht.</p>`,
  `<h3>The boom punch</h3>
   <p>Everything was going fine, and I had avoided the dreaded &ldquo;boom punch.&rdquo; That&rsquo;s when the wind changes direction and swings the sail and the boom arm back around toward the sailor.</p>
   <svg viewBox="0 0 200 120" class="rt-log-sketch" aria-hidden="true">
     <circle ${INK} cx="60" cy="70" r="5"/><path ${INK} d="M60 70 L150 70"/><path ${INK} stroke-dasharray="4 6" d="M150 70 A90 90 0 0 0 80 14"/>
     <path ${INK} d="M80 14 l4 10 M80 14 l10 -2"/><circle ${INK} cx="128" cy="92" r="7"/><path ${INK} d="M128 99 v14"/>
     <text x="142" y="112" font-size="13" fill="currentColor" font-style="italic">duck!</text>
   </svg>`,
  `<h3>Racing the storm</h3>
   <p>There was also another time when we had to race a storm back to the safety of the harbor, and the waves threatened to push us over.</p>
   <svg viewBox="0 0 200 120" class="rt-log-sketch" aria-hidden="true">
     <path ${INK} d="M40 30 q10 -18 30 -10 q14 -16 32 -2 q20 -6 24 12 q-8 10 -86 0 Z"/>
     <path ${INK} d="M70 40 l-6 14 M90 40 l-6 14 M110 40 l-6 14"/>
     <path ${INK} d="M120 62 V96 M122 66 L146 92 H122"/><path ${INK} d="M110 96 H156 l-6 8 H116 Z"/>
     <path ${INK} d="M10 108 q15 -22 30 0 t30 0 t30 0 t30 0 t30 0 t30 0"/>
   </svg>`,
];

function bridgeY(x) {
  const t = THREE.MathUtils.clamp((BRIDGE.x0 - x) / (BRIDGE.x0 - BRIDGE.x1), 0, 1);
  return BRIDGE.h * Math.sin(Math.PI * t);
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
function grain(g, x, y, w, h, base, lines = 14, vertical = false) {
  g.fillStyle = base; g.fillRect(x, y, w, h);
  for (let i = 0; i < lines; i++) {
    g.strokeStyle = `rgba(0,0,0,${rnd(0.06, 0.2)})`; g.lineWidth = rnd(0.6, 1.8);
    g.beginPath();
    if (vertical) { const xx = x + rnd(0, w); g.moveTo(xx, y); g.bezierCurveTo(xx + rnd(-3, 3), y + h * 0.3, xx + rnd(-3, 3), y + h * 0.7, xx + rnd(-2, 2), y + h); }
    else { const yy = y + rnd(0, h); g.moveTo(x, yy); g.bezierCurveTo(x + w * 0.3, yy + rnd(-3, 3), x + w * 0.7, yy + rnd(-3, 3), x + w, yy + rnd(-2, 2)); }
    g.stroke();
  }
}
function woodTexture(base, vertical = false) {
  const c = canvas(256, 256), g = c.getContext('2d');
  grain(g, 0, 0, 256, 256, base, 40, vertical);
  return texture(c);
}
function earthTexture() {
  const c = canvas(512, 512), g = c.getContext('2d');
  g.fillStyle = '#5c5246'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const v = Math.floor(rnd(60, 120));
    g.fillStyle = `rgba(${v},${v - 8},${v - 18},${rnd(0.15, 0.5)})`;
    g.fillRect(rnd(0, 512), rnd(0, 512), rnd(1, 3), rnd(1, 3));
  }
  for (let i = 0; i < 70; i++) { // pebbles
    const x = rnd(0, 512), y = rnd(0, 512), r = rnd(2, 6);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(x + 1, y + 1.5, r, r * 0.7, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = `rgba(150,140,125,${rnd(0.5, 0.9)})`; g.beginPath(); g.ellipse(x, y, r, r * 0.7, 0, 0, Math.PI * 2); g.fill();
  }
  return texture(c, 8, 40);
}
function grassTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#2c3a2c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2500; i++) {
    g.strokeStyle = `rgba(${rnd(30, 70)},${rnd(60, 100)},${rnd(40, 70)},0.5)`; g.lineWidth = 1;
    const x = rnd(0, 256), y = rnd(0, 256);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd(-2, 2), y - rnd(2, 6)); g.stroke();
  }
  return texture(c, 60, 60);
}
function stoneTexture() {
  const c = canvas(512, 256), g = c.getContext('2d');
  g.fillStyle = '#4a4a4c'; g.fillRect(0, 0, 512, 256);
  const rows = 4, rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 ? -40 : 0;
    while (x < 512) {
      const w = rnd(70, 120), v = Math.floor(rnd(70, 105));
      g.fillStyle = `rgb(${v},${v},${v + 4})`; g.fillRect(x + 2, r * rh + 2, w - 4, rh - 4);
      g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(x + 2, r * rh + 2, w - 4, 4);
      for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(0,0,0,${rnd(0.05, 0.15)})`; g.fillRect(x + rnd(0, w), r * rh + rnd(0, rh), 2, 2); }
      x += w;
    }
  }
  return texture(c, 20, 1);
}
function tileTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#20252e'; g.fillRect(0, 0, 256, 256);
  // Rounded tile rows running down the slope (v), each column a ridge of tiles.
  for (let x = 0; x < 256; x += 16) {
    const gr = g.createLinearGradient(x, 0, x + 16, 0);
    gr.addColorStop(0, '#171b22'); gr.addColorStop(0.45, '#4a5262'); gr.addColorStop(1, '#14171d');
    g.fillStyle = gr; g.fillRect(x, 0, 16, 256);
  }
  for (let y = 0; y < 256; y += 32) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y, 256, 3); }
  return texture(c, 1, 1);
}
function plasterTexture(base = '#cfc6b4') {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${rnd(0.02, 0.07)})`; g.fillRect(rnd(0, 256), rnd(0, 256), rnd(1, 4), rnd(1, 4)); }
  return texture(c);
}

/* A ground-floor bay of a machiya: posts, a lattice (koshi) over paper, a beam.
   kind: 'lit' | 'dim' | 'door'. Returns a colour map and a matching glow map. */
function bayTextures(kind) {
  const W = 256, H = 384;
  const c = canvas(W, H), g = c.getContext('2d');
  const e = canvas(W, H), ge = e.getContext('2d');
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  grain(g, 0, 0, W, H, '#2a1a10', 30, true);
  const top = 40, bot = H - 52;
  if (kind === 'door') {
    const gr = g.createLinearGradient(0, top, 0, bot);
    gr.addColorStop(0, '#5a3418'); gr.addColorStop(1, '#a8642a');
    g.fillStyle = gr; g.fillRect(22, top, W - 44, H - top);
    const gr2 = ge.createLinearGradient(0, top, 0, H);
    gr2.addColorStop(0, '#3a1a06'); gr2.addColorStop(1, '#c8702a');
    ge.fillStyle = gr2; ge.fillRect(22, top, W - 44, H - top);
  } else {
    g.fillStyle = kind === 'lit' ? '#f2d7a2' : '#8a7c66'; g.fillRect(22, top, W - 44, bot - top);
    ge.fillStyle = kind === 'lit' ? '#ffb45e' : '#2a1606'; ge.fillRect(22, top, W - 44, bot - top);
    // Lattice slats over the paper, and two rails.
    for (let x = 22; x < W - 22; x += 11) {
      grain(g, x, top, 6, bot - top, '#2e1c10', 2, true);
      ge.fillStyle = '#000'; ge.fillRect(x, top, 6, bot - top);
    }
    for (const y of [top + (bot - top) * 0.35, top + (bot - top) * 0.7]) {
      g.fillStyle = '#26170d'; g.fillRect(22, y, W - 44, 6); ge.fillStyle = '#000'; ge.fillRect(22, y, W - 44, 6);
    }
    grain(g, 22, bot, W - 44, H - bot, '#22150c', 6); // kick board
  }
  grain(g, 0, 0, W, top, '#22140b', 6);        // beam
  grain(g, 0, 0, 22, H, '#3a2415', 8, true);    // posts
  grain(g, W - 22, 0, 22, H, '#3a2415', 8, true);
  return { map: texture(c), glow: texture(e) };
}
/* An upper-floor bay: plaster with a slatted mushiko window, or a paper window. */
function upperTextures(kind) {
  const W = 256, H = 256;
  const c = canvas(W, H), g = c.getContext('2d');
  const e = canvas(W, H), ge = e.getContext('2d');
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  g.fillStyle = '#bdb3a0'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(0,0,0,${rnd(0.02, 0.07)})`; g.fillRect(rnd(0, W), rnd(0, H), 3, 3); }
  grain(g, 0, 0, 18, H, '#3a2415', 6, true); grain(g, W - 18, 0, 18, H, '#3a2415', 6, true);
  grain(g, 0, H - 22, W, 22, '#2a1a10', 4);
  if (kind === 'mushiko') {
    const x0 = 46, x1 = W - 46, y0 = 80, y1 = 170;
    g.fillStyle = '#e8b878'; g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, 22); g.fill();
    ge.fillStyle = '#c8783a'; ge.beginPath(); ge.roundRect(x0, y0, x1 - x0, y1 - y0, 22); ge.fill();
    for (let x = x0 + 6; x < x1; x += 16) {
      g.fillStyle = '#d8d0c0'; g.fillRect(x, y0, 9, y1 - y0);
      ge.fillStyle = '#000'; ge.fillRect(x, y0, 9, y1 - y0);
    }
  } else {
    const lit = kind === 'lit';
    const x0 = 36, x1 = W - 36, y0 = 60, y1 = 196;
    g.fillStyle = lit ? '#f4dcaa' : '#7c7262'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    ge.fillStyle = lit ? '#ffa850' : '#140a03'; ge.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.fillStyle = '#2e1c10'; ge.fillStyle = '#000';
    for (let x = x0; x <= x1; x += (x1 - x0) / 4) { g.fillRect(x - 2, y0, 4, y1 - y0); ge.fillRect(x - 2, y0, 4, y1 - y0); }
    for (let y = y0; y <= y1; y += (y1 - y0) / 5) { g.fillRect(x0, y - 2, x1 - x0, 4); ge.fillRect(x0, y - 2, x1 - x0, 4); }
    grain(g, x0 - 8, y1 + 4, x1 - x0 + 16, 12, '#2a1a10', 3); // railing
  }
  return { map: texture(c), glow: texture(e) };
}
function lanternTexture(glyph, paper = '#d8361e') {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.fillStyle = paper; g.fillRect(0, 0, 256, 256);
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(0.5, 'rgba(255,220,120,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  for (let y = 10; y < 256; y += 14) { g.fillStyle = 'rgba(60,10,0,0.35)'; g.fillRect(0, y, 256, 2); } // bamboo ribs
  if (glyph) {
    g.font = `bold 110px ${JP}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(20,6,2,0.9)';
    for (const x of [64, 192]) g.fillText(glyph, x, 132); // two sides of the lantern
  }
  return texture(c);
}
function norenTexture(glyph, color = '#1f2d5a') {
  const c = canvas(256, 128), g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${rnd(0.01, 0.04)})`; g.fillRect(rnd(0, 256), rnd(0, 128), 2, 2); }
  g.fillStyle = 'rgba(0,0,0,0.6)'; for (const x of [85, 170]) g.fillRect(x - 1, 34, 3, 94); // slits between panels
  g.strokeStyle = '#efe6d2'; g.lineWidth = 6; g.beginPath(); g.arc(128, 70, 30, 0, Math.PI * 2); g.stroke();
  g.font = `bold 34px ${JP}`; g.fillStyle = '#efe6d2'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(glyph, 128, 72);
  return texture(c);
}
function sailTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#d6cdb6'; g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 42) { g.fillStyle = 'rgba(60,45,25,0.45)'; g.fillRect(x, 0, 3, 256); }
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(80,60,30,${rnd(0.03, 0.1)})`; g.fillRect(rnd(0, 256), rnd(0, 256), 4, 2); }
  return texture(c);
}
function yachtSignTexture() {
  const c = canvas(128, 320), g = c.getContext('2d');
  grain(g, 0, 0, 128, 320, '#b89a6a', 14);
  g.strokeStyle = '#3a2415'; g.lineWidth = 6; g.strokeRect(5, 5, 118, 310);
  g.fillStyle = '#1e140c'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold 46px ${JP}`;
  ['ヨ', 'ッ', 'ト', '教', '室'].forEach((ch, i) => g.fillText(ch, 64, 42 + i * 52));
  g.font = `16px ${SERIF}`; g.fillText('sailing school', 64, 300);
  return texture(c);
}
function glowTexture(inner = 'rgba(255,255,255,1)') {
  const c = canvas(64, 64), g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, inner); gr.addColorStop(0.25, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); return t;
}
function willowTexture() {
  const c = canvas(128, 512), g = c.getContext('2d');
  g.clearRect(0, 0, 128, 512);
  for (let s = 0; s < 7; s++) {
    let x = 10 + s * 17 + rnd(-3, 3);
    const len = rnd(380, 505);
    for (let y = 0; y < len; y += 3.2) {
      x += rnd(-0.35, 0.35);
      const fade = y > len - 60 ? (len - y) / 60 : 1;
      const v = rnd(0.8, 1.15);
      g.fillStyle = `rgba(${Math.floor(70 * v)},${Math.floor(118 * v)},${Math.floor(82 * v)},${0.95 * fade})`;
      g.save(); g.translate(x + rnd(-2.5, 2.5), y); g.rotate(rnd(-0.6, 0.6));
      g.beginPath(); g.ellipse(0, 0, 1.4, 4.2, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
  }
  return texture(c);
}
/* The notice board by the hatch: the newest things planted in the garden,
   pinned up as notices (from garden.json, newest first). */
function noticeTexture(items = []) {
  const c = canvas(512, 320), g = c.getContext('2d');
  grain(g, 0, 0, 512, 320, '#c9b48a', 24);
  g.strokeStyle = '#4a3014'; g.lineWidth = 10; g.strokeRect(5, 5, 502, 310);
  g.fillStyle = '#2a1a0a'; g.textAlign = 'center';
  g.font = `bold 46px ${JP}`; g.fillText('お知らせ', 256, 70);
  g.font = `italic 28px ${SERIF}`; g.fillText(items.length ? 'Notice: new aboard the Junpei' : 'Notice', 256, 108);
  if (items.length) {
    // Little paper slips, pinned at slight angles.
    items.slice(0, 4).forEach((n, i) => {
      const x = 30 + (i % 2) * 222, y = 128 + Math.floor(i / 2) * 82;
      g.save(); g.translate(x + 104, y + 34); g.rotate((i % 2 ? 1 : -1) * 0.02 * (i + 1));
      g.fillStyle = '#efe4c8'; g.fillRect(-104, -32, 208, 66);
      g.fillStyle = '#a82818'; g.beginPath(); g.arc(0, -26, 4, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2a1a0a'; g.font = `bold 17px ${SERIF}`;
      const t = n.title.length > 24 ? n.title.slice(0, 23) + '…' : n.title;
      g.fillText(t, 0, -2);
      g.font = `italic 14px ${SERIF}`; g.fillStyle = '#5a4020';
      const where = n.essay ? 'in the library' : (n.tags || []).includes('game') ? 'in the arcade' : (n.tags || []).includes('tool') ? 'a tool' : n.topic || '';
      g.fillText(where, 0, 20);
      g.restore();
    });
  } else {
    g.font = `24px ${SERIF}`;
    ['This town is new.', 'The captain has not yet decided', 'what goes on this board.', 'Check back soon.'].forEach((l, i) => g.fillText(l, 256, 160 + i * 34));
  }
  const [sx, sy, sr] = items.length ? [478, 288, 17] : [440, 270, 22];
  g.fillStyle = '#a82818'; g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill(); // a red seal
  g.fillStyle = '#f2e2c4'; g.font = `bold ${Math.round(sr * 1.1)}px ${JP}`; g.textBaseline = 'middle'; g.fillText('潤', sx, sy + 1);
  return texture(c);
}
/* The pachinko parlor's signs: a long board over the door ('wide') and a
   tall blade hung out over the street ('tall'). Neon-bright on lacquer. */
function signTexture(kind) {
  const wide = kind === 'wide', c = wide ? canvas(1024, 160) : canvas(128, 400), g = c.getContext('2d');
  g.fillStyle = '#140608'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#e8b84a'; g.lineWidth = 6; g.strokeRect(8, 8, c.width - 16, c.height - 16);
  // A row of bulbs round the edge.
  g.fillStyle = '#ffe6a0';
  const step = 22;
  for (let x = 22; x < c.width - 14; x += step) { g.beginPath(); g.arc(x, 20, 4, 0, Math.PI * 2); g.arc(x, c.height - 20, 4, 0, Math.PI * 2); g.fill(); }
  for (let y = 22 + step; y < c.height - 22; y += step) { g.beginPath(); g.arc(20, y, 4, 0, Math.PI * 2); g.arc(c.width - 20, y, 4, 0, Math.PI * 2); g.fill(); }
  const neon = (text, x, y, size, color, glow) => {
    g.font = `900 ${size}px ${JP}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = glow; g.shadowBlur = size * 0.35; g.fillStyle = color;
    g.fillText(text, x, y); g.shadowBlur = 0;
  };
  if (wide) {
    neon('月影', 210, 82, 92, '#ffe6b0', '#ff9a4a');
    neon('パチンコ', 640, 82, 96, '#ff6a9a', '#ff2a6a');
  } else {
    [...'パチンコ'].forEach((ch, i) => neon(ch, 64, 70 + i * 86, 74, i % 2 ? '#ffe14a' : '#ff6a9a', '#ff2a6a'));
  }
  return texture(c);
}
/* An old sepia photograph: a family outside a parlor, long ago. */
function photoTexture() {
  const c = canvas(256, 220), g = c.getContext('2d');
  g.fillStyle = '#efe6d2'; g.fillRect(0, 0, 256, 220);           // the white border
  const sep = g.createLinearGradient(0, 14, 0, 206);
  sep.addColorStop(0, '#c8a878'); sep.addColorStop(1, '#8a6a44');
  g.fillStyle = sep; g.fillRect(14, 14, 228, 192);
  // A shopfront behind them, with a sign.
  g.fillStyle = '#5a4028'; g.fillRect(14, 40, 228, 110);
  g.fillStyle = '#3a2614'; for (let x = 24; x < 240; x += 34) g.fillRect(x, 70, 24, 80);
  g.fillStyle = '#d8c09a'; g.fillRect(70, 46, 116, 20);
  g.fillStyle = '#3a2614'; g.font = `bold 15px ${JP}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('パチンコ', 128, 57);
  // The family, standing in a row: tall, short, tall, with a child in front.
  const person = (x, h, w, dark = '#2a1c10') => {
    g.fillStyle = dark;
    g.beginPath(); g.moveTo(x - w / 2, 196); g.lineTo(x - w * 0.32, 196 - h * 0.78); g.lineTo(x + w * 0.32, 196 - h * 0.78); g.lineTo(x + w / 2, 196); g.fill();
    g.beginPath(); g.arc(x, 196 - h * 0.86, w * 0.2, 0, Math.PI * 2); g.fill();
  };
  [[48, 120, 34], [86, 128, 36, '#3a2818'], [126, 112, 34], [166, 124, 36, '#3a2818'], [206, 116, 34]].forEach(p => person(...p));
  person(106, 70, 24, '#4a3420'); person(148, 64, 22, '#4a3420');
  // Age: scratches, spots, and a dark vignette.
  g.strokeStyle = 'rgba(240,225,195,0.35)'; g.lineWidth = 1;
  for (let i = 0; i < 14; i++) { const x = 14 + Math.random() * 228; g.beginPath(); g.moveTo(x, 14 + Math.random() * 60); g.lineTo(x + rnd(-6, 6), 120 + Math.random() * 86); g.stroke(); }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(60,40,20,${Math.random() * 0.3})`; g.fillRect(14 + Math.random() * 226, 14 + Math.random() * 190, 2, 2); }
  const v = g.createRadialGradient(128, 110, 40, 128, 110, 150);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(40,24,8,0.6)');
  g.fillStyle = v; g.fillRect(14, 14, 228, 192);
  return texture(c);
}
function hatchTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  const gr = g.createRadialGradient(100, 90, 10, 128, 128, 130);
  gr.addColorStop(0, '#4e7f78'); gr.addColorStop(1, '#1b3532');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2, x = 128 + Math.cos(a) * 108, y = 128 + Math.sin(a) * 108;
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.arc(x + 1, y + 1, 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c99a48'; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
  }
  g.font = `bold 20px ${SERIF}`; g.fillStyle = 'rgba(240,225,180,0.8)'; g.textAlign = 'center';
  g.fillText('USS JUNPEI', 128, 70);
  return texture(c);
}
/* A ring of mountains around the horizon, drawn so the ends meet. */
function ridgeTexture(color, seed, height, lights = 0) {
  const W = 2048, H = 256;
  const c = canvas(W, H), g = c.getContext('2d');
  const f = [];
  for (let i = 0; i < 6; i++) f.push({ k: 2 + Math.floor(seed * 7 + i * 5) % 17 + i * 3, a: 1 / (i + 1.4), p: seed * 13 + i * 2.1 });
  const yAt = x => {
    let y = 0;
    for (const w of f) y += Math.sin((x / W) * Math.PI * 2 * w.k + w.p) * w.a;
    return H - (0.35 + 0.22 * y) * height * H;
  };
  g.fillStyle = color;
  g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W; x += 4) g.lineTo(x, yAt(x));
  g.lineTo(W, H); g.closePath(); g.fill();
  // Village lights scattered low on the slopes.
  for (let i = 0; i < lights; i++) {
    const x = rnd(0, W), y0 = yAt(x), y = rnd(Math.max(y0 + 20, H * 0.7), H - 6);
    g.fillStyle = `rgba(255,${Math.floor(rnd(150, 200))},90,${rnd(0.5, 0.95)})`;
    g.fillRect(x, y, rnd(1.5, 3), rnd(1.5, 2.5));
  }
  const t = texture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
function cloudTexture() {
  const c = canvas(256, 128), g = c.getContext('2d');
  for (let i = 0; i < 14; i++) {
    const x = rnd(40, 216), y = rnd(50, 80), r = rnd(18, 40);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  }
  return texture(c);
}

/* -------------------------------------------------------------------------
   Sound: the river, crickets, a wind chime, a far-off flute, the temple bell.
   ------------------------------------------------------------------------- */
const SCALE = [293.66, 311.13, 392.0, 440.0, 466.16, 587.33, 622.25, 783.99]; // D in-scale, two octaves

class TownAudio {
  constructor() { this.ctx = null; this.on = false; this.cricket = 1; this.chime = 6; this.flute = 9; }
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
      for (let i = 0; i < len; i++) { last = last * 0.9 + (Math.random() * 2 - 1) * 0.4; d[i] = last; }
      this.white = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const w = this.white.getChannelData(0);
      for (let i = 0; i < len; i++) w[i] = Math.random() * 2 - 1;
      this.startRiver();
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
  startRiver() {
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    this.riverGain = c.createGain(); this.riverGain.gain.value = 0.16;
    src.connect(lp).connect(this.riverGain).connect(this.master);
    // A little babble on top: band-passed noise that wanders.
    const src2 = c.createBufferSource(); src2.buffer = this.white; src2.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 2.5;
    const g2 = c.createGain(); g2.gain.value = 0.012;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.3;
    const depth = c.createGain(); depth.gain.value = 500;
    lfo.connect(depth).connect(bp.frequency);
    src2.connect(bp).connect(g2).connect(this.riverGain);
    src.start(); src2.start(); lfo.start();
  }
  setRiver(k) { if (this.riverGain) this.riverGain.gain.setTargetAtTime(0.06 + k * 0.2, this.ctx.currentTime, 0.5); }
  out(gain, pan = 0) {
    const g = this.ctx.createGain(); g.gain.value = gain;
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(this.master); }
    else g.connect(this.master);
    return g;
  }
  chirp() {
    const c = this.ctx, t0 = c.currentTime + 0.02, out = this.out(rnd(0.006, 0.014), rnd(-0.9, 0.9));
    const f = rnd(4000, 4700), n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * 0.09;
      const o = c.createOscillator(); o.frequency.value = f;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.07);
    }
  }
  windChime() {
    const c = this.ctx, t0 = c.currentTime + 0.02, out = this.out(0.018, rnd(-0.5, 0.5));
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * rnd(0.15, 0.4), f = rnd(2400, 3300);
      for (const [m, a] of [[1, 1], [2.76, 0.3]]) {
        const o = c.createOscillator(); o.frequency.value = f * m;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
        o.connect(g).connect(out); o.start(t); o.stop(t + 1.7);
      }
    }
  }
  /* A few breathy notes from a bamboo flute somewhere across the water. */
  phrase() {
    const c = this.ctx, out = this.out(0.035, rnd(-0.6, -0.1));
    const verb = c.createDelay(); verb.delayTime.value = 0.32;
    const fb = c.createGain(); fb.gain.value = 0.35;
    verb.connect(fb).connect(verb); verb.connect(out);
    let t = c.currentTime + 0.1, idx = Math.floor(rnd(1, 6));
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      idx = THREE.MathUtils.clamp(idx + Math.floor(rnd(-2, 3)), 0, SCALE.length - 1);
      const f = SCALE[idx], dur = rnd(0.8, 1.8);
      const o = c.createOscillator(); o.frequency.value = f;
      const vib = c.createOscillator(); vib.frequency.value = 5; const vd = c.createGain(); vd.gain.value = 0;
      vd.gain.setValueAtTime(0, t); vd.gain.linearRampToValueAtTime(f * 0.012, t + dur * 0.7);
      vib.connect(vd).connect(o.frequency);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 0.18); g.gain.setTargetAtTime(0.0001, t + dur - 0.1, 0.18);
      // Breath: noise band-passed at the note.
      const br = c.createBufferSource(); br.buffer = this.white;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 12;
      const bg = c.createGain(); bg.gain.value = 0.9;
      br.connect(bp).connect(bg).connect(g);
      o.connect(g); g.connect(out); g.connect(verb);
      o.start(t); vib.start(t); br.start(t, rnd(0, 1));
      o.stop(t + dur + 0.8); vib.stop(t + dur + 0.8); br.stop(t + dur + 0.8);
      t += dur + rnd(0.05, 0.4);
    }
  }
  bell() {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime + 0.02, out = this.out(0.5, -0.2);
    // A low hum most speakers can't play, then the partials that carry: a
    // big bronze bell is mostly heard in its overtones.
    for (const [m, a, d] of [[1, 0.5, 9], [2.0, 0.9, 8], [2.004, 0.7, 8], [2.76, 0.6, 6], [4.1, 0.45, 4.5], [5.4, 0.3, 3], [8.9, 0.12, 1.5]]) {
      const o = c.createOscillator(); o.frequency.value = 110 * m;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.1);
    }
    const thud = c.createBufferSource(); thud.buffer = this.noise;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const tg = c.createGain(); tg.gain.setValueAtTime(0.8, t); tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    thud.connect(lp).connect(tg).connect(out); thud.start(t, 0, 0.3);
  }
  meow() {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime + 0.02, out = this.out(0.08, 0.3);
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(480, t); o.frequency.linearRampToValueAtTime(820, t + 0.18); o.frequency.exponentialRampToValueAtTime(420, t + 0.6);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3;
    bp.frequency.setValueAtTime(900, t); bp.frequency.linearRampToValueAtTime(1800, t + 0.2); bp.frequency.linearRampToValueAtTime(800, t + 0.6);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
    o.connect(bp).connect(g).connect(out); o.start(t); o.stop(t + 0.7);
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
    if ((this.cricket -= dt) <= 0) { this.cricket = rnd(0.4, 2.2); this.chirp(); }
    if ((this.chime -= dt) <= 0) { this.chime = rnd(9, 22); this.windChime(); }
    if ((this.flute -= dt) <= 0) { this.flute = rnd(16, 34); this.phrase(); }
  }
  close() { this.ctx?.close(); this.ctx = null; this.on = false; }
}

/* -------------------------------------------------------------------------
   The town
   ------------------------------------------------------------------------- */
export function startRiverTown({ root, onExit, notes = [] }) {
  const ac = new AbortController();
  const on = (el, ev, fn, opt = {}) => el.addEventListener(ev, fn, { ...opt, signal: ac.signal });
  const touchFirst = matchMedia('(pointer: coarse)').matches;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const audio = new TownAudio();
  const disposables = [];
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };

  // The newest things in the garden, for the notice board.
  const newest = notes.filter(n => !n.draft).slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 4);
  const escHtml = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  root.innerHTML = `
    <canvas class="rt-canvas" aria-label="Nihon: a 3D old-Japan river street at night. A street of wooden houses with paper lanterns runs along a river with fishing boats. A red arched bridge crosses to a torii gate, a five-storey pagoda under cherry trees, and a temple bell."></canvas>
    <div class="rt-hud">
      <div class="rt-top">
        <button type="button" class="rt-btn" data-act="exit">&#9875; To the sub</button>
        <span class="rt-title">日本 &middot; NIHON</span>
        <span class="rt-top-right">
          <button type="button" class="rt-btn" data-act="sound" aria-pressed="false">&#128263; Sound off</button>
        </span>
      </div>
      <div class="rt-help">${touchFirst
        ? 'Left thumb to walk &middot; right thumb to look &middot; tap things. Cross the bridge to ring the temple bell'
        : 'WASD to walk &middot; mouse to look &middot; click or E to use &middot; Shift to hurry &middot; Esc frees the mouse'}</div>
      <div class="rt-hint" hidden></div>
      <div class="rt-crosshair" hidden></div>
      <div class="rt-resume" hidden><b>Click to look around</b><span>WASD to walk &middot; mouse to look &middot; the bridge is up ahead</span></div>
      <div class="rt-stick" hidden><div class="rt-knob"></div></div>
    </div>
    <div class="rt-notice" role="dialog" aria-modal="true" aria-label="The notice board" hidden>
      <div class="rt-notice-sheet">
        <p class="rt-notice-jp" lang="ja">お知らせ</p>
        <h3>New aboard the Junpei</h3>
        <ul class="rt-notice-list"></ul>
        <button type="button" class="rt-btn" data-notice="close">Back to the street</button>
      </div>
    </div>
    <div class="rt-notice rt-relic" role="dialog" aria-modal="true" aria-label="An old family photograph" hidden>
      <div class="rt-notice-sheet">
        <p class="rt-notice-jp" lang="ja">家族</p>
        <h3>An old photograph by the parlor door</h3>
        <p class="rt-relic-text">My grandparents, and their parents, and their parents, going back eight generations, were in the yakuza. They would have operated pachinko parlors and other black-market businesses like this one. They were even credited with helping Japan rebuild after World War II, because the government itself was in turmoil.</p>
        <button type="button" class="rt-btn" data-relic="close">Back to the street</button>
      </div>
    </div>
    <div class="rt-log" role="dialog" aria-modal="true" aria-label="The captain's logbook" hidden>
      <div class="rt-log-book">
        <div class="rt-log-pages"></div>
        <div class="rt-log-nav">
          <button type="button" class="rt-btn" data-log="prev" aria-label="Previous page">&larr;</button>
          <button type="button" class="rt-btn" data-log="close">Close the logbook</button>
          <button type="button" class="rt-btn" data-log="next" aria-label="Next page">&rarr;</button>
        </div>
      </div>
    </div>`;
  const $ = s => root.querySelector(s);
  const cv = $('.rt-canvas'), hint = $('.rt-hint'), help = $('.rt-help');
  const crosshair = $('.rt-crosshair'), resumeEl = $('.rt-resume');
  const stickEl = $('.rt-stick'), knob = $('.rt-knob'), soundBtn = $('[data-act="sound"]'), logEl = $('.rt-log'), noticeEl = $('.rt-notice'), relicEl = $('.rt-relic');
  later(() => help.classList.add('fade'), 9000);

  /* ---- Renderer ---- */
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !touchFirst, powerPreference: 'high-performance' });
  } catch (err) {
    $('.rt-hud').insertAdjacentHTML('beforeend', '<p class="rt-nogl">This browser could not start WebGL, so the town can\'t open.</p>');
    on(root, 'click', e => { if (e.target.closest('[data-act="exit"]')) onExit(); });
    return () => { ac.abort(); root.innerHTML = ''; };
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, touchFirst ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const shadows = !touchFirst;
  if (shadows) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }

  const HORIZON = new THREE.Color(0x2e4672), ZENITH = new THREE.Color(0x050a1c), FOG = new THREE.Color(0x1a2a4a);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG, 30, 210);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 700);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.55, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* ---- Sky: indigo, stars, and a big moon ---- */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { horizon: { value: HORIZON }, zenith: { value: ZENITH }, moon: { value: MOON_DIR }, time: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 horizon; uniform vec3 zenith; uniform vec3 moon; uniform float time; varying vec3 vDir;
      float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(horizon, zenith, pow(h, 0.5));
        float m = dot(d, moon);
        // Halo, then the disc with a few soft grey seas.
        col += vec3(0.55, 0.65, 0.85) * (pow(max(m, 0.0), 30.0) * 0.35 + pow(max(m, 0.0), 400.0) * 0.6);
        float disc = smoothstep(0.99935, 0.99955, m);
        if (disc > 0.0) {
          vec3 q = d - moon * m;
          float seas = 0.82 + 0.18 * sin(q.x * 900.0 + 1.3) * sin(q.y * 700.0 - 0.4) * sin(q.z * 800.0);
          col = mix(col, vec3(1.0, 0.96, 0.84) * 1.7 * seas, disc);
        }
        // Stars, fewer near the horizon and around the moon.
        vec3 cell = floor(d * 260.0);
        float s = hash(cell);
        if (s > 0.9975) {
          float tw = 0.6 + 0.4 * sin(time * (1.0 + s * 3.0) + s * 40.0);
          col += vec3(0.85, 0.9, 1.0) * tw * smoothstep(0.05, 0.35, h) * (1.0 - smoothstep(0.96, 0.995, m)) * 0.9;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), skyMat);
  sky.renderOrder = -2;
  scene.add(sky);

  // Mountains all round the horizon, the far ring paler in the haze.
  const ridges = [];
  for (const [r, color, seed, hgt, lights, y0] of [[460, '#26395e', 0.37, 0.8, 0, -12], [400, '#17243f', 0.71, 0.62, 160, -10]]) {
    const t = ridgeTexture(color, seed, hgt, lights); disposables.push(t);
    t.repeat.x = 2;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 120, 64, 1, true),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    band.position.y = y0 + 60; band.renderOrder = -1;
    scene.add(band); ridges.push(band);
  }
  // Thin clouds that drift across the moon now and then.
  const cloudTex = cloudTexture(); disposables.push(cloudTex);
  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, color: 0x6a7ca6, fog: false, transparent: true, opacity: rnd(0.35, 0.6), depthWrite: false }));
    const a = rnd(0, Math.PI * 2), d = rnd(300, 380);
    s.userData = { a, d, drift: rnd(0.003, 0.007), y: rnd(70, 160) };
    const w = rnd(90, 170); s.scale.set(w, w * 0.4, 1);
    s.renderOrder = -1;
    scene.add(s); clouds.push(s);
  }

  /* ---- Light ---- */
  scene.add(new THREE.HemisphereLight(0x5a74b0, 0x15151c, 0.9));
  const moonLight = new THREE.DirectionalLight(0xa9c0ff, 0.9);
  moonLight.position.copy(MOON_DIR).multiplyScalar(60).add(new THREE.Vector3(0, 0, -12));
  moonLight.target.position.set(-6, 0, -12);
  scene.add(moonLight, moonLight.target);
  if (shadows) {
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.set(2048, 2048);
    Object.assign(moonLight.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 10, far: 130 });
    moonLight.shadow.bias = -0.0008;
    moonLight.shadow.normalBias = 0.04;
  }

  /* ---- Materials ---- */
  const bays = { lit: bayTextures('lit'), dim: bayTextures('dim'), door: bayTextures('door') };
  const uppers = { lit: upperTextures('lit'), dark: upperTextures('dark'), mushiko: upperTextures('mushiko') };
  const tex = {
    earth: earthTexture(), grass: grassTexture(), stone: stoneTexture(), tile: tileTexture(),
    wood: woodTexture('#3a2516'), darkWood: woodTexture('#24160d'), plank: woodTexture('#5a4030'),
    plaster: plasterTexture(), sail: sailTexture(), yachtSign: yachtSignTexture(), willow: willowTexture(), notice: noticeTexture(newest), hatch: hatchTexture(),
    glow: glowTexture(),
  };
  const glowMat = (t, intensity = 1.1) => new THREE.MeshStandardMaterial({ map: t.map, emissive: 0xffffff, emissiveMap: t.glow, emissiveIntensity: intensity, roughness: 0.85 });
  const M = {
    earth: new THREE.MeshStandardMaterial({ map: tex.earth, roughness: 1 }),
    grass: new THREE.MeshStandardMaterial({ map: tex.grass, roughness: 1 }),
    stone: new THREE.MeshStandardMaterial({ map: tex.stone, roughness: 0.95 }),
    stoneGrey: new THREE.MeshStandardMaterial({ color: 0x7a7a78, roughness: 0.95 }),
    tile: new THREE.MeshStandardMaterial({ map: tex.tile, roughness: 0.6, metalness: 0.1 }),
    ridge: new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.6 }),
    wood: new THREE.MeshStandardMaterial({ map: tex.wood, roughness: 0.85 }),
    darkWood: new THREE.MeshStandardMaterial({ map: tex.darkWood, roughness: 0.9 }),
    plank: new THREE.MeshStandardMaterial({ map: tex.plank, roughness: 0.9 }),
    plaster: new THREE.MeshStandardMaterial({ map: tex.plaster, roughness: 0.95 }),
    vermilion: new THREE.MeshStandardMaterial({ color: 0xc8361e, roughness: 0.6 }),
    black: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc99a48, roughness: 0.35, metalness: 0.85 }),
    bronze: new THREE.MeshStandardMaterial({ color: 0x4f6e5e, roughness: 0.45, metalness: 0.7 }),
    rope: new THREE.MeshStandardMaterial({ color: 0xb9a37a, roughness: 1 }),
    red: new THREE.MeshStandardMaterial({ color: 0xb02418, roughness: 0.9 }),
    straw: new THREE.MeshStandardMaterial({ color: 0xb59a5a, roughness: 1 }),
    indigo: new THREE.MeshStandardMaterial({ color: 0x223058, roughness: 0.9 }),
    sail: new THREE.MeshStandardMaterial({ map: tex.sail, side: THREE.DoubleSide, roughness: 0.9 }),
    willow: new THREE.MeshStandardMaterial({ map: tex.willow, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }),
    bark: new THREE.MeshStandardMaterial({ color: 0x2c241e, roughness: 1 }),
    blossom: new THREE.MeshStandardMaterial({ color: 0xf7cdd9, emissive: 0x8a4a62, emissiveIntensity: 0.75, roughness: 0.95 }),
    notice: new THREE.MeshStandardMaterial({ map: tex.notice, roughness: 0.9 }),
    hatch: new THREE.MeshStandardMaterial({ map: tex.hatch, metalness: 0.5, roughness: 0.5 }),
    bay: Object.fromEntries(Object.entries(bays).map(([k, t]) => [k, glowMat(t, k === 'door' ? 0.85 : 1.0)])),
    upper: Object.fromEntries(Object.entries(uppers).map(([k, t]) => [k, glowMat(t, 0.9)])),
  };
  const lanternMats = new Map();
  function lanternMat(glyph, paper = '#d8361e') {
    const key = glyph + paper;
    if (!lanternMats.has(key)) {
      const t = lanternTexture(glyph, paper);
      lanternMats.set(key, new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.9, roughness: 0.8 }));
    }
    return lanternMats.get(key);
  }
  const norenMats = new Map();
  function norenMat(glyph, color) {
    const key = glyph + color;
    if (!norenMats.has(key)) norenMats.set(key, new THREE.MeshStandardMaterial({ map: norenTexture(glyph, color), side: THREE.DoubleSide, roughness: 0.95 }));
    return norenMats.get(key);
  }

  /* ---- Helpers ---- */
  const cast = o => { if (shadows) { o.castShadow = true; o.receiveShadow = true; } return o; };
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  disposables.push(unitBox);
  function addBox(w, h, d, mat, x, y, z, parent = scene) {
    const m = cast(new THREE.Mesh(unitBox, mat));
    m.scale.set(w, h, d); m.position.set(x, y, z); parent.add(m); return m;
  }
  function addCyl(rt, rb, h, mat, x, y, z, parent = scene, seg = 12) {
    const m = cast(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat));
    m.position.set(x, y, z); parent.add(m); return m;
  }
  function rod(a, b, r, mat, parent = scene, seg = 6) {
    const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
    const m = cast(new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat));
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    parent.add(m); return m;
  }
  function addPlane(w, h, mat, x, y, z, ry = 0, parent = scene) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.rotation.y = ry; parent.add(m);
    if (shadows) m.receiveShadow = true;
    return m;
  }
  /* A sloping roof slab from (x0, y0) to (x1, y1) in a group's xy plane, d deep along z. */
  function slab(x0, y0, x1, y1, d, mat, parent, z = 0, thick = 0.14) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const m = addBox(len, thick, d, mat, (x0 + x1) / 2, (y0 + y1) / 2, z, parent);
    m.rotation.z = Math.atan2(y1 - y0, x1 - x0);
    return m;
  }
  const obstacles = []; // { x, z, r } circles and { minX, maxX, minZ, maxZ } boxes
  const targets = [];
  const tag = (o, data) => { o.traverse(c => { c.userData = data; }); targets.push(o); return o; };

  /* Lanterns. Only some get a real light; the rest glow and bloom. */
  const lanterns = [];
  const lightBudget = { left: touchFirst ? 5 : 12 };
  const lanternGeo = new THREE.SphereGeometry(0.2, 16, 12); disposables.push(lanternGeo);
  function lantern(x, y, z, { glyph = '', paper = '#d8361e', scale = 1, light = false, parent = scene } = {}) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(scale); parent.add(g);
    const body = new THREE.Mesh(lanternGeo, lanternMat(glyph, paper)); body.scale.set(1, 1.35, 1); g.add(body);
    addCyl(0.12, 0.12, 0.05, M.black, 0, 0.27, 0, g, 12);
    addCyl(0.12, 0.12, 0.05, M.black, 0, -0.27, 0, g, 12);
    let pl = null;
    if (light && lightBudget.left > 0) {
      lightBudget.left--;
      pl = new THREE.PointLight(0xff8a3a, 6, 9, 1.6); g.add(pl);
    }
    lanterns.push({ g, body, light: pl, phase: rnd(0, 10), base: pl ? pl.intensity : 0 });
    return g;
  }

  /* ---- Ground, river and banks ---- */
  {
    const near = new THREE.Mesh(new THREE.PlaneGeometry(300, 800), M.grass);
    near.rotation.x = -Math.PI / 2; near.position.set(150, -0.01, -100); scene.add(near);
    if (shadows) near.receiveShadow = true;
    const street = new THREE.Mesh(new THREE.PlaneGeometry(HOUSE_X + 0.6, 140), M.earth);
    street.rotation.x = -Math.PI / 2; street.position.set((HOUSE_X + 0.6) / 2, 0, -30); scene.add(street);
    if (shadows) street.receiveShadow = true;
    const far = new THREE.Mesh(new THREE.PlaneGeometry(300, 800), M.grass);
    far.rotation.x = -Math.PI / 2; far.position.set(FAR.edge - 150, -0.01, -100); scene.add(far);
    if (shadows) far.receiveShadow = true;
    const farPath = new THREE.Mesh(new THREE.PlaneGeometry(13, 50), M.earth);
    farPath.rotation.x = -Math.PI / 2; farPath.position.set(FAR.edge - 6.5, 0.005, -20); scene.add(farPath);
    if (shadows) farPath.receiveShadow = true;
    // Stone embankments down to the water on both banks.
    for (const [x, ry] of [[0, -Math.PI / 2], [FAR.edge, Math.PI / 2]]) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(400, 2), M.stone);
      wall.rotation.y = ry; wall.position.set(x, -0.9, -100); scene.add(wall);
      const cap = addBox(0.4, 0.14, 400, M.stoneGrey, x + (x === 0 ? 0.1 : -0.1), 0.06, -100);
      cap.castShadow = false;
    }
  }

  // The water: dark indigo that catches the moon and the lanterns.
  const waterMat = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, moon: { value: MOON_DIR }, deep: { value: new THREE.Color(0x061226) }, sky: { value: new THREE.Color(0x2c4a7a) },
    }]),
    vertexShader: `varying vec3 vWorld;
      #include <fog_pars_vertex>
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float time; uniform vec3 moon; uniform vec3 deep; uniform vec3 sky; varying vec3 vWorld;
      #include <fog_pars_fragment>
      void main(){
        vec2 p = vWorld.xz;
        vec2 g = vec2(0.0);
        // A handful of ripples, most drifting downstream (+z).
        vec4 W[6];
        W[0] = vec4(0.10, 0.99, 1.3, 1.6); W[1] = vec4(-0.4, 0.92, 2.1, 2.2); W[2] = vec4(0.7, 0.71, 3.3, 1.4);
        W[3] = vec4(-0.85, 0.5, 5.1, 2.8); W[4] = vec4(0.2, -0.98, 7.3, 1.1); W[5] = vec4(0.95, 0.3, 11.0, 3.4);
        for (int i = 0; i < 6; i++) {
          vec2 d = normalize(W[i].xy); float f = W[i].z; float a = 0.05 / f;
          g += d * f * a * cos(dot(d, p) * f - time * W[i].w);
        }
        vec3 n = normalize(vec3(-g.x * 1.6, 1.0, -g.y * 1.6));
        vec3 v = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
        vec3 col = mix(deep, sky, 0.12 + 0.75 * fres);
        vec3 r = reflect(-v, n);
        float m = max(dot(r, moon), 0.0);
        col += vec3(1.0, 0.95, 0.82) * (pow(m, 900.0) * 2.2 + pow(m, 160.0) * 0.1 + pow(m, 30.0) * 0.025);
        // Lantern light shimmering along the near bank, fainter on the far one.
        float nearB = exp(-pow((p.x + 1.2) / 2.2, 2.0));
        float farB = exp(-pow((p.x + 15.0) / 1.4, 2.0));
        float sh = 0.5 + 0.5 * sin(p.y * 2.1 + n.x * 30.0 + time * 0.7);
        col += vec3(1.0, 0.42, 0.12) * (nearB * 0.2 + farB * 0.1) * (0.4 + 0.6 * sh) * smoothstep(-44.0, -36.0, p.y) * (1.0 - smoothstep(10.0, 16.0, p.y));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  {
    const water = new THREE.Mesh(new THREE.PlaneGeometry(-FAR.edge + 0.4, 900), waterMat);
    water.rotation.x = -Math.PI / 2; water.position.set(FAR.edge / 2, WATER_Y, -100); scene.add(water);
  }

  /* ---- Houses ---- */
  const GLYPHS = ['茶', '酒', '宿', '月', '祭', '屋', '蕎', '花'];
  const NOREN = [['ゆ', '#1f2d5a'], ['茶', '#5a2a1f'], ['宿', '#1f3a2f'], ['酒', '#2a2244'], ['花', '#1f2d5a']];
  /* One machiya. Built facing -x with its front at x = 0; the group is placed
     and turned. Two storeys unless low. */
  function house(gx, gz, width, ry, { low = false, doorBay = 1, seed = Math.random(), lamp = true, light = false, sign = null, allLit = false } = {}) {
    const g = new THREE.Group(); g.position.set(gx, 0, gz); g.rotation.y = ry; scene.add(g);
    const depth = 6.5, h1 = 2.7, h2 = 2.0, set = 0.7;
    addBox(depth, h1, width - 0.1, M.darkWood, depth / 2 + 0.02, h1 / 2, 0, g);
    const nb = Math.max(2, Math.round(width / 1.8)), bw = (width - 0.1) / nb;
    for (let i = 0; i < nb; i++) {
      const kind = i === doorBay ? 'door' : (allLit || Math.sin(seed * 50 + i * 7.1) > -0.35 ? 'lit' : 'dim');
      const z = -width / 2 + 0.05 + bw * (i + 0.5);
      addPlane(bw, h1, M.bay[kind], -0.005, h1 / 2, z, -Math.PI / 2, g);
      if (kind === 'door') {
        const [ng, nc] = sign ? sign.noren : NOREN[Math.floor(seed * 97) % NOREN.length];
        const nr = addPlane(bw * 0.92, 0.75, norenMat(ng, nc), -0.08, h1 - 0.62, z, -Math.PI / 2, g);
        noren.push({ m: nr, phase: seed * 10 + i });
        if (lamp) lantern(-0.75, h1 - 0.25, THREE.MathUtils.clamp(z + bw * 0.4, -width / 2 + 0.4, width / 2 - 0.4), { glyph: sign ? sign.glyph : GLYPHS[Math.floor(seed * 31) % GLYPHS.length], light, parent: g });
      }
    }
    // The little roof over the ground floor, out over the street.
    slab(-1.0, h1 + 0.05, set + 0.15, h1 + 0.5, width + 0.1, M.tile, g);
    let eaveY;
    if (!low) {
      addBox(depth - set, h2, width - 0.1, M.darkWood, set + (depth - set) / 2, h1 + h2 / 2, 0, g);
      const nb2 = Math.max(2, Math.round(width / 2.2)), bw2 = (width - 0.1) / nb2;
      for (let i = 0; i < nb2; i++) {
        const v = Math.sin(seed * 31 + i * 3.3);
        const kind = allLit || v > 0.2 ? 'lit' : v > -0.4 ? 'mushiko' : 'dark';
        addPlane(bw2, h2, M.upper[kind], set - 0.005, h1 + h2 / 2, -width / 2 + 0.05 + bw2 * (i + 0.5), -Math.PI / 2, g);
      }
      eaveY = h1 + h2;
    } else {
      eaveY = h1;
    }
    // The main roof: a gable with the ridge along the street.
    const x0 = low ? -0.5 : set - 0.45, x1 = depth + 0.4, rx = (x0 + x1) / 2, rh = eaveY + (x1 - x0) * 0.3;
    slab(x0, eaveY, rx, rh, width + 0.5, M.tile, g);
    slab(rx, rh, x1, eaveY, width + 0.5, M.tile, g);
    addBox(0.3, 0.22, width + 0.6, M.ridge, rx, rh + 0.05, 0, g);
    // Gable ends.
    const tri = new THREE.Shape(); tri.moveTo(x0 + 0.3, 0); tri.lineTo(x1 - 0.3, 0); tri.lineTo(rx, rh - eaveY - 0.08); tri.closePath();
    const triGeo = new THREE.ShapeGeometry(tri);
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(triGeo, M.plaster);
      m.position.set(0, eaveY, s * (width / 2 - 0.06)); if (s < 0) m.rotation.y = Math.PI;
      // ShapeGeometry is in the xy plane; mirror x when turned so it stays in place.
      if (s < 0) m.scale.x = -1;
      g.add(m);
    }
    return g;
  }
  const noren = [];
  let parlorHouse;
  {
    // The street side: from the end wall north into the mist.
    let z = 13.9, i = 0, parlorDone = false;
    const parlorTop = PARLOR.z + PARLOR.w / 2;
    while (z > -96) {
      const w = rnd(4.2, 6.2);
      // Halfway to the bridge, the pachinko parlor takes the next plot.
      if (!parlorDone && z - w < parlorTop) {
        const gap = z - parlorTop - 0.15;
        if (gap > 2.4) house(HOUSE_X, z - gap / 2, gap, 0, { low: true, seed: Math.random(), lamp: false });
        parlorHouse = house(HOUSE_X, PARLOR.z, PARLOR.w, 0, { doorBay: 1, seed: 0.42, light: true, allLit: true, sign: { noren: ['玉', '#9a1020'], glyph: '玉' } });
        z = PARLOR.z - PARLOR.w / 2 - 0.15; parlorDone = true; i++;
        continue;
      }
      const cz = z - w / 2;
      house(HOUSE_X, cz, w, 0, { low: i % 4 === 2, doorBay: Math.floor(rnd(0, 2.99)), seed: Math.random(), light: i % 2 === 0 && cz > -45 && cz < 10 });
      z -= w + 0.15; i++;
    }
    // The far bank, facing the river.
    z = 8; i = 0;
    while (z > -96) {
      const w = rnd(4.5, 6.5);
      const cz = z - w / 2;
      house(FAR.houseX, cz, w, Math.PI, { low: i % 3 === 1, doorBay: Math.floor(rnd(0, 2.99)), seed: Math.random(), light: i % 3 === 0 && cz > -45 && cz < 4 });
      z -= w + rnd(0.15, 2.5); i++;
    }
    // Further down the river beyond the end wall, a few more roofs on each bank.
    for (const [x, ry] of [[HOUSE_X, 0], [FAR.houseX, Math.PI]]) {
      for (let zz = 22; zz < 70; zz += rnd(6, 8)) house(x, zz, rnd(4.5, 6), ry, { low: Math.random() < 0.4, seed: Math.random(), lamp: Math.random() < 0.5 });
    }
  }
  obstacles.push({ minX: HOUSE_X - 0.05, maxX: 40, minZ: -200, maxZ: 200 });

  /* ---- Lantern strings along the river ---- */
  {
    const poles = [];
    for (let z = 12; z > -44; z -= 7) if (Math.abs(z - BRIDGE.z) > 2.5 && Math.abs(z - (PIER.minZ + PIER.maxZ) / 2) > 1.6) poles.push(z);
    for (const z of poles) {
      addCyl(0.07, 0.08, 3.4, M.darkWood, 0.55, 1.7, z, scene, 8);
      obstacles.push({ x: 0.55, z, r: 0.12 });
    }
    let n = 0;
    for (let i = 0; i < poles.length - 1; i++) {
      const za = poles[i], zb = poles[i + 1];
      if (za - zb > 8) continue;
      const pts = [];
      for (let k = 0; k <= 12; k++) {
        const t = k / 12;
        pts.push(new THREE.Vector3(0.55, 3.35 - Math.sin(Math.PI * t) * 0.45, za + (zb - za) * t));
      }
      const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.012, 4), M.rope);
      scene.add(rope);
      for (const t of [0.25, 0.5, 0.75]) {
        const p = pts[Math.round(t * 12)];
        lantern(0.55, p.y - 0.34, p.z, { glyph: n % 2 ? '祭' : '', scale: 0.85, light: n % 4 === 1 });
        n++;
      }
    }
  }

  /* ---- The end wall with the hatch back to the sub ---- */
  let hatchGroup, hatchWheel;
  {
    const wallW = HOUSE_X + 0.4;
    addBox(wallW, 3.0, 0.4, M.plaster, wallW / 2 - 0.2, 1.5, HATCH.z + 0.2);
    addBox(wallW + 0.3, 0.12, 0.8, M.tile, wallW / 2 - 0.2, 3.06, HATCH.z + 0.2);
    addBox(wallW, 0.5, 0.42, M.stone, wallW / 2 - 0.2, 0.25, HATCH.z + 0.2);
    hatchGroup = new THREE.Group(); hatchGroup.position.set(HATCH.x, 0, HATCH.z - 0.01); hatchGroup.rotation.y = Math.PI; scene.add(hatchGroup);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.07, 10, 40), M.brass); ring.position.set(0, 1.15, -0.03); hatchGroup.add(ring);
    const door = new THREE.Mesh(new THREE.CircleGeometry(0.72, 40), M.hatch); door.position.set(0, 1.15, -0.02); door.rotation.y = Math.PI; hatchGroup.add(door);
    const wheel = new THREE.Group(); wheel.position.set(0, 1.15, -0.1); hatchGroup.add(wheel);
    wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.02, 6, 24), M.brass));
    for (let i = 0; i < 3; i++) { const s = addBox(0.4, 0.025, 0.025, M.brass, 0, 0, 0, wheel); s.rotation.z = (i / 3) * Math.PI; }
    hatchWheel = wheel;
    tag(hatchGroup, { id: 'hatch', hatch: true });
    // A lantern each side of the hatch.
    for (const dx of [-1.2, 1.2]) {
      lantern(HATCH.x + dx, 2.3, HATCH.z - 0.35, { glyph: '潤', paper: '#efe2c4', light: dx < 0 });
      // An iron bracket out from the wall to hang it from.
      rod(new THREE.Vector3(HATCH.x + dx, 2.75, HATCH.z), new THREE.Vector3(HATCH.x + dx, 2.75, HATCH.z - 0.38), 0.02, M.black);
      rod(new THREE.Vector3(HATCH.x + dx, 2.45, HATCH.z), new THREE.Vector3(HATCH.x + dx, 2.75, HATCH.z - 0.3), 0.012, M.black);
      addCyl(0.006, 0.006, 0.18, M.black, HATCH.x + dx, 2.66, HATCH.z - 0.35, scene, 4);
    }
  }

  /* ---- The pachinko parlor: signs, bulbs, and a photograph by the door ---- */
  const parlorBulbs = [];
  {
    tag(parlorHouse, { id: 'parlor', parlor: true });
    const front = HOUSE_X + 0.7 - 0.03, top = PARLOR.z + PARLOR.w / 2, bottom = PARLOR.z - PARLOR.w / 2;
    // A long signboard across the upper storey.
    const board = signTexture('wide'); disposables.push(board);
    const wide = addPlane(PARLOR.w - 0.6, 1.0, new THREE.MeshStandardMaterial({ map: board, emissive: 0xffffff, emissiveMap: board, emissiveIntensity: 0.9, roughness: 0.7 }), front - 0.02, 3.75, PARLOR.z, -Math.PI / 2);
    tag(wide, { id: 'parlor', parlor: true });
    // A tall sign hung out over the street, readable from both ways along it.
    const tall = signTexture('tall'); disposables.push(tall);
    const tallMat = new THREE.MeshStandardMaterial({ map: tall, emissive: 0xffffff, emissiveMap: tall, emissiveIntensity: 1.1, roughness: 0.7, side: THREE.DoubleSide });
    const blade = addPlane(0.56, 1.76, tallMat, HOUSE_X - 0.75, 4.1, top - 0.35, 0);
    rod(new THREE.Vector3(HOUSE_X + 0.7, 5.04, top - 0.35), new THREE.Vector3(HOUSE_X - 1.1, 5.04, top - 0.35), 0.025, M.black);
    rod(new THREE.Vector3(HOUSE_X + 0.7, 3.22, top - 0.35), new THREE.Vector3(HOUSE_X - 0.4, 3.22, top - 0.35), 0.025, M.black);
    tag(blade, { id: 'parlor', parlor: true });
    // Bulbs along the eave of the little roof, chasing.
    const bulbMats = [0, 1, 2].map(() => new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffc860, emissiveIntensity: 2, roughness: 0.4 }));
    const bulbGeo = new THREE.SphereGeometry(0.045, 8, 6);
    let k = 0;
    for (let z = top - 0.2; z > bottom + 0.1; z -= 0.3, k++) {
      const b = new THREE.Mesh(bulbGeo, bulbMats[k % 3]); b.position.set(HOUSE_X - 1.0, 2.72, z); scene.add(b);
    }
    parlorBulbs.push(...bulbMats);
    // Pink-and-gold light spilling onto the street.
    const glow = new THREE.PointLight(0xff6a9a, 7, 10, 1.6); glow.position.set(HOUSE_X - 1.6, 2.3, PARLOR.z); scene.add(glow);
    parlorBulbs.glow = glow;

    // The family photograph: a little wooden shelf on the wall by the door,
    // a framed sepia photo, an incense holder and a candle.
    const shelf = new THREE.Group(); shelf.position.set(HOUSE_X - 0.02, 0, bottom + 0.75); shelf.rotation.y = -Math.PI / 2; scene.add(shelf);
    addBox(0.7, 0.05, 0.28, M.wood, 0, 1.3, 0.14, shelf);               // the shelf
    for (const sx of [-0.28, 0.28]) addBox(0.04, 0.2, 0.22, M.darkWood, sx, 1.19, 0.12, shelf); // brackets
    slab(-0.42, 1.72, 0, 1.86, 0.3, M.tile, shelf, 0.15, 0.04); slab(0, 1.86, 0.42, 1.72, 0.3, M.tile, shelf, 0.15, 0.04); // a tiny roof
    const photo = photoTexture(); disposables.push(photo);
    addBox(0.34, 0.3, 0.025, M.black, 0, 1.49, 0.1, shelf).rotation.x = -0.12;
    const pic = addPlane(0.28, 0.24, new THREE.MeshStandardMaterial({ map: photo, roughness: 0.8, emissive: 0xffffff, emissiveMap: photo, emissiveIntensity: 0.55 }), 0, 1.49, 0.115, 0, shelf);
    pic.rotation.x = -0.12;
    addCyl(0.025, 0.03, 0.06, M.brass, 0.24, 1.355, 0.16, shelf, 8);    // incense holder
    addCyl(0.004, 0.004, 0.14, M.black, 0.24, 1.43, 0.16, shelf, 3);
    addCyl(0.02, 0.02, 0.08, new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.6 }), -0.24, 1.365, 0.16, shelf, 8); // candle
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0xffb060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    flame.scale.set(0.08, 0.12, 1); flame.position.set(-0.24, 1.44, 0.16); shelf.add(flame);
    parlorBulbs.flame = flame;
    tag(shelf, { id: 'relic', relic: true });
  }

  /* ---- The notice board: what's new aboard ---- */
  {
    const g = new THREE.Group(); g.position.set(0.95, 0, 10.2); g.rotation.y = Math.PI / 2 + 0.5; scene.add(g);
    for (const dx of [-0.75, 0.75]) addBox(0.1, 2.2, 0.1, M.darkWood, dx, 1.1, 0, g);
    addBox(1.5, 0.95, 0.05, M.darkWood, 0, 1.45, 0, g);
    addPlane(1.4, 0.87, M.notice, 0, 1.45, 0.03, 0, g);
    slab(-0.95, 2.1, 0, 2.4, 0.5, M.tile, g); slab(0, 2.4, 0.95, 2.1, 0.5, M.tile, g);
    tag(g, { id: 'notice', notice: true });
    obstacles.push({ x: 0.95, z: 10.2, r: 0.75 });
  }

  /* ---- The tea stall by the river: a red bench under a big parasol ---- */
  const bench = { x: STALL.x, z: STALL.z };
  {
    const g = new THREE.Group(); g.position.set(STALL.x, 0, STALL.z); scene.add(g);
    addBox(0.7, 0.42, 1.9, M.wood, 0, 0.21, 0, g);
    addBox(0.74, 0.04, 1.94, M.red, 0, 0.44, 0, g);         // the red felt
    addBox(0.08, 0.12, 0.08, M.wood, 0.2, 0.5, -0.5, g);
    // Tea things.
    addCyl(0.06, 0.05, 0.1, new THREE.MeshStandardMaterial({ color: 0x3a4a3a, roughness: 0.4 }), 0.1, 0.51, 0.55, g, 12);
    addCyl(0.035, 0.03, 0.06, new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.5 }), 0.15, 0.49, 0.32, g, 10);
    // Parasol.
    addCyl(0.03, 0.03, 2.6, M.darkWood, -0.05, 1.3, 0, g, 6);
    const shade = addCyl(0.05, 1.5, 0.5, new THREE.MeshStandardMaterial({ color: 0xc02a1c, roughness: 0.85, side: THREE.DoubleSide }), -0.05, 2.55, 0, g, 18);
    shade.material.emissive = new THREE.Color(0x3a0802);
    lantern(0.75, 1.6, -0.9, { glyph: '茶', light: true, parent: g, scale: 0.9 });
    addCyl(0.02, 0.02, 0.9, M.darkWood, 0.75, 2.05, -0.9, g, 4);
    tag(g, { id: 'bench', bench: true });
    obstacles.push({ minX: STALL.x - 0.4, maxX: STALL.x + 0.4, minZ: STALL.z - 1.0, maxZ: STALL.z + 1.0 });
  }

  /* ---- The cat, on a doorstep ---- */
  const cat = new THREE.Group();
  let catTail;
  {
    cat.position.set(HOUSE_X - 0.35, 0, -11.6); cat.rotation.y = -Math.PI / 2 - 0.4; scene.add(cat);
    addBox(0.5, 0.12, 0.6, M.stoneGrey, 0, 0.06, 0, cat);
    const fur = new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), fur); body.scale.set(1, 1.25, 0.9); body.position.set(0, 0.26, 0); cat.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), fur); head.position.set(0, 0.44, 0.04); cat.add(head);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.06, 4), fur); ear.position.set(s * 0.04, 0.51, 0.03); cat.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), new THREE.MeshBasicMaterial({ color: 0xd8ff4a })); eye.position.set(s * 0.028, 0.45, 0.105); cat.add(eye);
    }
    const tail = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.015, 6, 12, Math.PI * 1.1), fur); tail.position.set(0, 0.16, -0.08); tail.rotation.x = Math.PI / 2; cat.add(tail);
    catTail = tail;
    tag(cat, { id: 'cat', cat: true });
    obstacles.push({ x: cat.position.x, z: cat.position.z, r: 0.3 });
  }

  /* ---- Willows along the river ---- */
  const willows = [];
  function willow(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    const trunk = addCyl(0.12, 0.2, 3.4, M.bark, 0, 1.7, 0, g, 8); trunk.rotation.z = 0.12;
    const crown = new THREE.Group(); crown.position.set(-0.4, 3.6, 0); g.add(crown);
    const geo = new THREE.PlaneGeometry(0.8, 3.2); geo.translate(0, -1.6, 0);
    for (let i = 0; i < 34; i++) {
      const a = (i / 26) * Math.PI * 2 + rnd(-0.1, 0.1), r = rnd(0.5, 1.6);
      const s = new THREE.Mesh(geo, M.willow);
      s.position.set(Math.cos(a) * r, rnd(-0.2, 0.4), Math.sin(a) * r);
      s.rotation.y = -a + Math.PI / 2; s.scale.y = rnd(0.7, 1.15);
      crown.add(s);
    }
    addCyl(0.06, 0.1, 1.6, M.bark, -0.2, 3.3, 0, g, 6).rotation.z = 0.7;
    willows.push({ crown, phase: rnd(0, 10) });
    obstacles.push({ x, z, r: 0.3 });
  }
  willow(0.9, 7.5); willow(0.9, -9.5); willow(0.9, -27); willow(0.9, -40);
  willow(FAR.edge - 0.9, -6); willow(FAR.edge - 0.9, -38);

  /* ---- The little pier and a covered boat tied up at it ---- */
  {
    const len = PIER.maxX - PIER.minX, w = PIER.maxZ - PIER.minZ;
    addBox(len, 0.1, w, M.plank, (PIER.minX + PIER.maxX) / 2, -0.05, (PIER.minZ + PIER.maxZ) / 2);
    for (const x of [PIER.minX + 0.1, (PIER.minX + PIER.maxX) / 2]) for (const z of [PIER.minZ + 0.1, PIER.maxZ - 0.1]) addCyl(0.06, 0.06, 1.6, M.darkWood, x, -0.85, z, scene, 6);
    addCyl(0.07, 0.07, 0.5, M.darkWood, PIER.minX + 0.12, 0.2, PIER.minZ + 0.12, scene, 6); // mooring post
  }

  /* ---- Boats ---- */
  function hullGeometry(len, beam, depth) {
    const s = new THREE.Shape();
    s.moveTo(-len / 2, -beam * 0.38);
    s.lineTo(len * 0.22, -beam / 2);
    s.quadraticCurveTo(len * 0.45, -beam * 0.35, len / 2, 0);
    s.quadraticCurveTo(len * 0.45, beam * 0.35, len * 0.22, beam / 2);
    s.lineTo(-len / 2, beam * 0.38);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 6 });
    geo.rotateX(-Math.PI / 2); // the shape lies flat; extrude upward
    disposables.push(geo);
    return geo;
  }
  const boats = [];
  function boat({ x, z, ry = 0, len = 4.2, beam = 1.2 }) {
    const g = new THREE.Group(); g.position.set(x, WATER_Y, z); g.rotation.y = ry; scene.add(g);
    const hull = cast(new THREE.Mesh(hullGeometry(len, beam, 0.5), M.darkWood)); hull.position.y = -0.25; g.add(hull);
    addBox(len * 0.8, 0.04, beam * 0.6, M.plank, -len * 0.05, 0.18, 0, g); // floor boards
    boats.push({ g, phase: rnd(0, 10), y: WATER_Y });
    return g;
  }
  // A covered pleasure boat at the pier, lantern hanging at the stern.
  const moored = boat({ x: -1.1, z: -7.3, ry: Math.PI / 2 + 0.05, len: 5.2, beam: 1.5 });
  {
    for (const dx of [-1.6, -0.2, 1.2]) for (const dz of [-0.55, 0.55]) addCyl(0.03, 0.03, 1.2, M.darkWood, dx, 0.75, dz, moored, 6);
    // A curved-looking gable roof: two tiled slopes along the boat.
    for (const sz of [-1, 1]) {
      const r = addBox(3.5, 0.08, 0.95, M.tile, -0.2, 1.5, sz * 0.42, moored);
      r.rotation.x = sz * 0.42;
    }
    addBox(3.6, 0.1, 0.12, M.ridge, -0.2, 1.7, 0, moored);
    addBox(3.0, 0.5, 0.02, new THREE.MeshStandardMaterial({ color: 0x8a1a12, roughness: 0.9 }), -0.2, 1.1, -0.6, moored); // red curtain
    lantern(1.9, 1.0, 0, { glyph: '舟', parent: moored, scale: 0.8, light: true });
    addCyl(0.02, 0.02, 1.6, M.darkWood, 2.0, 0.7, 0, moored, 4).rotation.z = -0.4;
    tag(moored, { id: 'yakatabune', moored: true });
  }
  // A fisherman with a bow lantern, drifting slowly downstream and back.
  const drifter = boat({ x: -8, z: -50, ry: -Math.PI / 2, len: 3.8, beam: 1.05 });
  {
    const man = new THREE.Group(); man.position.set(-1.0, 0.2, 0); drifter.add(man);
    addCyl(0.15, 0.22, 0.7, M.indigo, 0, 0.35, 0, man, 10);
    addCyl(0.09, 0.09, 0.12, new THREE.MeshStandardMaterial({ color: 0xc8a888 }), 0, 0.78, 0, man, 10);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.24, 18), M.straw); hat.position.y = 0.95; man.add(hat);
    rod(new THREE.Vector3(-0.8, 0.2, 0.0), new THREE.Vector3(1.2, 2.4, 0.3), 0.025, M.bark, man);  // the pole
    const lampPole = rod(new THREE.Vector3(1.5, 0.2, 0), new THREE.Vector3(2.3, 1.2, 0), 0.02, M.darkWood, drifter);
    void lampPole;
    lantern(2.3, 0.95, 0, { glyph: '漁', parent: drifter, scale: 0.75, light: true });
    tag(drifter, { id: 'fisherman', fisherman: true });
  }
  /* ---- The jetty and the little training yacht tied up at the end of it ----
     Step aboard and the captain's logbook from his sailing lessons opens. */
  {
    const len = JETTY.maxX - JETTY.minX, w = JETTY.maxZ - JETTY.minZ, cz = (JETTY.minZ + JETTY.maxZ) / 2;
    addBox(len, 0.1, w, M.plank, (JETTY.minX + JETTY.maxX) / 2, -0.05, cz);
    for (let x = JETTY.minX + 0.1; x < JETTY.maxX - 0.5; x += 1.5) for (const z of [JETTY.minZ + 0.1, JETTY.maxZ - 0.1]) addCyl(0.06, 0.06, 1.6, M.darkWood, x, -0.85, z, scene, 6);
    // Mooring posts at the end, and the school's sign where the jetty meets the street.
    for (const z of [JETTY.minZ + 0.12, JETTY.maxZ - 0.12]) {
      addCyl(0.07, 0.07, 0.6, M.darkWood, JETTY.minX + 0.14, 0.25, z, scene, 6);
      obstacles.push({ x: JETTY.minX + 0.14, z, r: 0.08 });
    }
    addCyl(0.05, 0.05, 1.7, M.darkWood, -0.5, 0.85, JETTY.minZ + 0.1, scene, 6);
    const sign = addBox(0.42, 1.05, 0.04, new THREE.MeshStandardMaterial({ map: tex.yachtSign, roughness: 0.9 }), -0.5, 1.15, JETTY.minZ + 0.14);
    obstacles.push({ x: -0.5, z: JETTY.minZ + 0.1, r: 0.08 });
  }
  const sailer = boat({ x: YACHT.x, z: YACHT.z, ry: Math.PI / 2, len: 6, beam: 1.6 });
  let rig, logbookProp;
  {
    // Bow points upstream (local +x is the bow). Mast forward of midships.
    addCyl(0.05, 0.06, 6, M.darkWood, 0.9, 3.1, 0, sailer, 6);
    // Seats along both sides of the cockpit at the stern.
    for (const dz of [-0.5, 0.5]) addBox(1.8, 0.06, 0.32, M.plank, -1.9, 0.5, dz, sailer);
    addBox(0.3, 0.06, 1.0, M.plank, -2.75, 0.5, 0, sailer);
    // A tiller.
    rod(new THREE.Vector3(-2.95, 0.6, 0), new THREE.Vector3(-2.2, 0.75, 0.05), 0.03, M.wood, sailer);
    // The rig pivots on the mast: a mainsail with a boom along its foot.
    rig = new THREE.Group(); rig.position.set(0.9, 1.3, 0); rig.rotation.y = 0.35; sailer.add(rig);
    const L = 3.6, H = 4.4;
    const sailGeo = new THREE.PlaneGeometry(1, 1, 6, 8);
    const pos = sailGeo.attributes.position, uv = sailGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      pos.setXYZ(i, -u * L * (1 - v), v * H + 0.05, Math.sin(u * Math.PI) * (1 - v) * 0.35);
    }
    sailGeo.computeVertexNormals(); disposables.push(sailGeo);
    // A white training sail; a touch of emissive so it still reads by moonlight.
    const whiteSail = new THREE.MeshStandardMaterial({ color: 0xf4f0e6, emissive: 0x3a4258, emissiveIntensity: 0.6, side: THREE.DoubleSide, roughness: 0.85 });
    rig.add(cast(new THREE.Mesh(sailGeo, whiteSail)));
    rod(new THREE.Vector3(0.05, 0, 0), new THREE.Vector3(-L - 0.1, 0, 0), 0.04, M.wood, rig); // the boom
    lantern(-2.6, 1.4, 0.55, { parent: sailer, scale: 0.7, light: true });
    // The logbook, left on the cockpit seat.
    logbookProp = new THREE.Group(); logbookProp.position.set(-1.6, 0.56, -0.5); logbookProp.rotation.y = 0.3; sailer.add(logbookProp);
    addBox(0.34, 0.06, 0.26, new THREE.MeshStandardMaterial({ color: 0x5a2e18, roughness: 0.8 }), 0, 0, 0, logbookProp);
    addBox(0.32, 0.05, 0.25, new THREE.MeshStandardMaterial({ color: 0xe6d6b0, roughness: 1 }), 0.01, 0, 0, logbookProp);
    tag(sailer, { id: 'sailer', sailer: true });
    tag(logbookProp, { id: 'logbook', logbook: true });
  }
  // The gangplank from the end of the jetty down onto the yacht's gunwale.
  {
    const a = new THREE.Vector3(JETTY.minX + 0.25, 0.03, (JETTY.minZ + JETTY.maxZ) / 2);
    const b = new THREE.Vector3(YACHT.x + 0.65, WATER_Y + 0.42, (JETTY.minZ + JETTY.maxZ) / 2);
    const plank = new THREE.Group(); scene.add(plank);
    const p = addBox(a.distanceTo(b), 0.05, 0.45, M.plank, (a.x + b.x) / 2, (a.y + b.y) / 2, a.z, plank);
    p.rotation.z = Math.atan2(a.y - b.y, a.x - b.x);
    for (let k = 1; k < 5; k++) { const t = k / 5; addBox(0.04, 0.03, 0.45, M.darkWood, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + 0.035, a.z, plank); }
    tag(plank, { id: 'sailer', sailer: true });
  }
  // Two empty rowboats pulled up near the far bank.
  boat({ x: FAR.edge + 1.2, z: -2, ry: Math.PI / 2 - 0.3, len: 3.4, beam: 1 });
  boat({ x: FAR.edge + 1.4, z: -0.2, ry: Math.PI / 2 - 0.1, len: 3.4, beam: 1 });

  /* ---- The arched bridge ---- */
  {
    const N = 34, span = BRIDGE.x0 - BRIDGE.x1;
    for (let i = 0; i < N; i++) {
      const xa = BRIDGE.x0 - (i / N) * span, xb = BRIDGE.x0 - ((i + 1) / N) * span;
      const ya = bridgeY(xa), yb = bridgeY(xb);
      const len = Math.hypot(xa - xb, ya - yb) + 0.02;
      const m = addBox(len, 0.12, BRIDGE.w, M.plank, (xa + xb) / 2, (ya + yb) / 2 - 0.06, BRIDGE.z);
      m.rotation.z = Math.atan2(yb - ya, xb - xa) + Math.PI;
    }
    // Under-beams following the arch, and piers into the water.
    for (const dz of [-BRIDGE.w / 2 + 0.1, BRIDGE.w / 2 - 0.1]) {
      for (let i = 0; i < N; i++) {
        const xa = BRIDGE.x0 - (i / N) * span, xb = BRIDGE.x0 - ((i + 1) / N) * span;
        rod(new THREE.Vector3(xa, bridgeY(xa) - 0.2, BRIDGE.z + dz), new THREE.Vector3(xb, bridgeY(xb) - 0.2, BRIDGE.z + dz), 0.09, M.vermilion);
      }
      for (const t of [0.22, 0.5, 0.78]) {
        const x = BRIDGE.x0 - t * span, top = bridgeY(x) - 0.2;
        addCyl(0.12, 0.12, top - WATER_Y + 0.6, M.vermilion, x, (top + WATER_Y - 0.6) / 2, BRIDGE.z + dz, scene, 10);
      }
    }
    // Railings: posts with brass caps and a rail along the top.
    const POSTS = 12;
    for (const dz of [-BRIDGE.w / 2 + 0.06, BRIDGE.w / 2 - 0.06]) {
      const tops = [];
      for (let i = 0; i <= POSTS; i++) {
        const x = BRIDGE.x0 - (i / POSTS) * span, y = bridgeY(x);
        addCyl(0.06, 0.06, 0.9, M.vermilion, x, y + 0.45, BRIDGE.z + dz, scene, 8);
        if (i === 0 || i === POSTS || i === POSTS / 2) {
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), M.brass); cap.scale.y = 1.4;
          cap.position.set(x, y + 0.98, BRIDGE.z + dz); scene.add(cap);
        }
        tops.push(new THREE.Vector3(x, y + 0.85, BRIDGE.z + dz));
      }
      const curve = new THREE.CatmullRomCurve3(tops);
      scene.add(cast(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.045, 6), M.vermilion)));
      const mid = tops.map(p => new THREE.Vector3(p.x, p.y - 0.4, p.z));
      scene.add(cast(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mid), 48, 0.03, 6), M.vermilion)));
    }
    lantern(BRIDGE.x0 - span / 2, BRIDGE.h + 1.35, BRIDGE.z - BRIDGE.w / 2 - 0.05, { glyph: '橋', light: true });
    lantern(BRIDGE.x0 - span / 2, BRIDGE.h + 1.35, BRIDGE.z + BRIDGE.w / 2 + 0.05, { glyph: '橋' });
    // Each lantern hangs from a vermilion post with a crossarm, so it isn't
    // dangling from the sky.
    for (const dz of [-BRIDGE.w / 2 - 0.05, BRIDGE.w / 2 + 0.05]) {
      const xm = BRIDGE.x0 - span / 2, px = xm + 0.38, base = bridgeY(px);
      addCyl(0.015, 0.015, 0.4, M.black, xm, BRIDGE.h + 1.82, BRIDGE.z + dz, scene, 4);
      addCyl(0.045, 0.05, BRIDGE.h + 2.06 - base, M.vermilion, px, (base + BRIDGE.h + 2.06) / 2, BRIDGE.z + dz, scene, 8);
      const arm = addBox(0.46, 0.05, 0.05, M.vermilion, xm + 0.19, BRIDGE.h + 2.04, BRIDGE.z + dz); arm.castShadow = false;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), M.brass); cap.scale.y = 1.4;
      cap.position.set(px, BRIDGE.h + 2.12, BRIDGE.z + dz); scene.add(cap);
    }
  }

  /* ---- The far bank: torii, pagoda, cherry trees, stone lanterns, the bell ---- */
  {
    // Torii at the end of the bridge.
    const g = new THREE.Group(); g.position.set(FAR.edge - 1.8, 0, BRIDGE.z); scene.add(g);
    for (const s of [-1, 1]) {
      addCyl(0.17, 0.2, 4.2, M.vermilion, 0, 2.1, s * 1.75, g, 14);
      addCyl(0.26, 0.26, 0.3, M.black, 0, 0.15, s * 1.75, g, 14);
      obstacles.push({ x: g.position.x, z: BRIDGE.z + s * 1.75, r: 0.25 });
    }
    addBox(0.3, 0.22, 4.4, M.vermilion, 0, 3.45, 0, g);           // nuki
    addBox(0.4, 0.28, 5.0, M.vermilion, 0, 4.15, 0, g);           // kasagi
    const top = addBox(0.5, 0.16, 5.6, M.black, 0, 4.36, 0, g);   // the black top, ends lifting
    void top;
    for (const s of [-1, 1]) { const tip = addBox(0.5, 0.16, 0.6, M.black, 0, 4.44, s * 2.95, g); tip.rotation.x = s * 0.28; }
    addBox(0.18, 0.7, 0.14, M.vermilion, 0, 3.8, 0, g);
  }
  // Five-storey pagoda.
  const pagoda = new THREE.Group();
  {
    pagoda.position.set(PAGODA.x, 0, PAGODA.z); scene.add(pagoda);
    addBox(5.2, 0.6, 5.2, M.stoneGrey, 0, 0.3, 0, pagoda);
    let y = 0.6;
    for (let i = 0; i < 5; i++) {
      const s = 3.8 - i * 0.42, h = i === 0 ? 2.3 : 1.55;
      addBox(s, h, s, M.vermilion, 0, y + h / 2, 0, pagoda);
      // White plaster panels with lit windows on the front.
      for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const p = addPlane(s * 0.5, h * 0.55, M.plaster, Math.sin(a) * (s / 2 + 0.01), y + h * 0.5, Math.cos(a) * (s / 2 + 0.01), a, pagoda);
        void p;
      }
      if (i === 0) for (const a of [Math.PI / 2]) addPlane(s * 0.3, h * 0.5, M.bay.lit, Math.sin(a) * (s / 2 + 0.02), y + h * 0.42, 0, a, pagoda);
      y += h;
      // A wide, shallow roof with corners turning up.
      const rw = s + 2.4;
      const roof = cast(new THREE.Mesh(new THREE.CylinderGeometry(s * 0.5, rw * 0.72, 0.6, 4, 1), M.tile));
      roof.rotation.y = Math.PI / 4; roof.position.y = y + 0.3; pagoda.add(roof);
      const under = cast(new THREE.Mesh(new THREE.CylinderGeometry(rw * 0.72, rw * 0.66, 0.16, 4, 1), M.darkWood));
      under.rotation.y = Math.PI / 4; under.position.y = y + 0.0; pagoda.add(under);
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const tip = addBox(0.7, 0.12, 0.2, M.tile, sx * rw * 0.47, y + 0.2, sz * rw * 0.47, pagoda);
        tip.rotation.y = Math.atan2(-sz, sx); tip.rotation.z = 0.35;
        const bell = addCyl(0.04, 0.07, 0.14, M.bronze, sx * rw * 0.5, y - 0.12, sz * rw * 0.5, pagoda, 8);
        void bell;
      }
      y += 0.6;
    }
    // The spire with its nine rings.
    addCyl(0.07, 0.07, 3.4, M.bronze, 0, y + 1.7, 0, pagoda, 8);
    for (let i = 0; i < 9; i++) addCyl(0.3 - i * 0.015, 0.3 - i * 0.015, 0.06, M.bronze, 0, y + 0.5 + i * 0.28, 0, pagoda, 14);
    const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), M.brass); jewel.position.y = y + 3.5; pagoda.add(jewel);
    tag(pagoda, { id: 'pagoda', pagoda: true });
    obstacles.push({ minX: PAGODA.x - 2.7, maxX: PAGODA.x + 2.7, minZ: PAGODA.z - 2.7, maxZ: PAGODA.z + 2.7 });
  }
  // Cherry trees in blossom round the pagoda: a leaning trunk, a few
  // spreading limbs, and a soft flattened dome of blossom on their ends.
  const blossomSpots = [[-19.5, -27], [-27.5, -24.5], [-19.8, -35.5], [-27.2, -37.5], [-25.5, -14]];
  {
    const puff = new THREE.IcosahedronGeometry(1, 2); disposables.push(puff);
    const deep = new THREE.MeshStandardMaterial({ color: 0xe8a0b8, emissive: 0x6a2c44, emissiveIntensity: 0.7, roughness: 0.95 });
    for (const [x, z] of blossomSpots) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rnd(0, Math.PI * 2); scene.add(g);
      const lean = new THREE.Vector3(rnd(-0.35, 0.35), 2.0, rnd(-0.35, 0.35));
      rod(new THREE.Vector3(0, 0, 0), lean, 0.17, M.bark, g, 8);
      const limbs = 5;
      for (let i = 0; i < limbs; i++) {
        const a = (i / limbs) * Math.PI * 2 + rnd(-0.3, 0.3), l = rnd(1.1, 1.7);
        const mid = new THREE.Vector3(lean.x + Math.cos(a) * l * 0.5, 2.55, lean.z + Math.sin(a) * l * 0.5);
        const end = new THREE.Vector3(lean.x + Math.cos(a) * l, rnd(2.9, 3.3), lean.z + Math.sin(a) * l);
        rod(lean, mid, 0.09, M.bark, g, 6);
        rod(mid, end, 0.055, M.bark, g, 5);
        for (let k = 0; k < 3; k++) {
          const m = cast(new THREE.Mesh(puff, k === 0 ? deep : M.blossom));
          m.position.set(end.x + rnd(-0.35, 0.35), end.y + rnd(0.05, 0.35), end.z + rnd(-0.35, 0.35));
          const s = rnd(0.5, 0.75); m.scale.set(s, s * 0.7, s);
          g.add(m);
        }
      }
      // Fill the middle so the dome reads as one crown.
      for (let k = 0; k < 3; k++) {
        const m = cast(new THREE.Mesh(puff, M.blossom));
        m.position.set(lean.x + rnd(-0.5, 0.5), rnd(3.2, 3.6), lean.z + rnd(-0.5, 0.5));
        const s = rnd(0.7, 0.95); m.scale.set(s, s * 0.65, s);
        g.add(m);
      }
      obstacles.push({ x, z, r: 0.35 });
    }
  }
  // Stone lanterns (tōrō) along the path.
  function toro(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    addBox(0.5, 0.15, 0.5, M.stoneGrey, 0, 0.075, 0, g);
    addCyl(0.1, 0.12, 0.8, M.stoneGrey, 0, 0.55, 0, g, 8);
    addBox(0.45, 0.1, 0.45, M.stoneGrey, 0, 1.0, 0, g);
    const box = addBox(0.32, 0.32, 0.32, new THREE.MeshStandardMaterial({ color: 0x6a6a68, emissive: 0xff9a40, emissiveIntensity: 0.9, roughness: 0.9 }), 0, 1.21, 0, g);
    void box;
    const roof = cast(new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.3, 4), M.stoneGrey)); roof.rotation.y = Math.PI / 4; roof.position.y = 1.52; g.add(roof);
    addCyl(0.05, 0.05, 0.12, M.stoneGrey, 0, 1.72, 0, g, 6);
    obstacles.push({ x, z, r: 0.35 });
  }
  toro(-19.6, -21.2); toro(-19.6, -14.8); toro(-21.6, -26.5); toro(-25.4, -26.5); toro(-20, -5); toro(-24, -11);

  // The bell tower.
  const bellParts = {};
  {
    const g = new THREE.Group(); g.position.set(BELFRY.x, 0, BELFRY.z); scene.add(g);
    addBox(3.0, 0.5, 3.0, M.stoneGrey, 0, 0.25, 0, g);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) addCyl(0.12, 0.14, 3.2, M.wood, sx * 1.2, 2.1, sz * 1.2, g, 8);
    slab(-2.0, 3.6, 0, 4.6, 3.6, M.tile, g); slab(0, 4.6, 2.0, 3.6, 3.6, M.tile, g);
    addBox(0.3, 0.2, 3.7, M.ridge, 0, 4.66, 0, g);
    addBox(2.6, 0.2, 0.2, M.wood, 0, 3.55, 0, g);
    const bell = new THREE.Group(); bell.position.set(0, 3.45, 0); g.add(bell);
    const prof = [[0, 0], [0.18, 0], [0.42, -0.1], [0.46, -0.4], [0.48, -1.05], [0.56, -1.3], [0.5, -1.32], [0, -1.32]].map(([x, y]) => new THREE.Vector2(x, y));
    bell.add(cast(new THREE.Mesh(new THREE.LatheGeometry(prof, 24), M.bronze)));
    for (let i = 0; i < 4; i++) { const band = new THREE.Mesh(new THREE.TorusGeometry(0.475, 0.012, 4, 24), M.bronze); band.rotation.x = Math.PI / 2; band.position.y = -0.4 - i * 0.22; bell.add(band); }
    // The log you swing to strike it.
    const log = new THREE.Group(); log.position.set(1.15, 2.7, 0); g.add(log);
    for (const dz of [-0.15, 0.15]) addCyl(0.008, 0.008, 0.85, M.rope, 0, 0.42, dz, log, 4);
    const beam = addCyl(0.1, 0.1, 1.5, M.wood, 0.25, 0, 0, log, 10); beam.rotation.z = Math.PI / 2;
    addBox(0.12, 0.12, 0.12, M.wood, 0, 0.85, 0, log);
    bellParts.bell = bell; bellParts.log = log;
    tag(g, { id: 'bell', bell: true });
    obstacles.push({ minX: BELFRY.x - 1.5, maxX: BELFRY.x + 1.5, minZ: BELFRY.z - 1.5, maxZ: BELFRY.z + 1.5 });
  }

  /* ---- The town gate at the north end, shut for the night ---- */
  {
    const gz = STREET.minZ - 0.4;
    const g = new THREE.Group(); g.position.set(0, 0, gz); scene.add(g);
    for (const x of [0.3, HOUSE_X - 0.1]) addBox(0.25, 3.4, 0.25, M.darkWood, x, 1.7, 0, g);
    addBox(HOUSE_X + 0.6, 0.25, 0.3, M.darkWood, HOUSE_X / 2, 3.2, 0, g);
    slab(0, 3.3, HOUSE_X / 2, 3.75, 1.0, M.tile, g); slab(HOUSE_X / 2, 3.75, HOUSE_X, 3.3, 1.0, M.tile, g);
    for (let x = 0.5; x < HOUSE_X - 0.2; x += 0.22) addBox(0.14, 2.7, 0.08, M.wood, x, 1.5, 0, g);
    addBox(HOUSE_X - 0.5, 0.12, 0.12, M.darkWood, HOUSE_X / 2, 2.4, 0.06, g);
    addBox(HOUSE_X - 0.5, 0.12, 0.12, M.darkWood, HOUSE_X / 2, 0.6, 0.06, g);
    // Hung from the gate's lintel on a short cord (it used to float loose over the street).
    lantern(HOUSE_X / 2, 2.72, 0.35, { glyph: '木戸', paper: '#efe2c4', light: true, scale: 1.1, parent: g });
    addCyl(0.008, 0.008, 0.2, M.black, HOUSE_X / 2, 3.1, 0.35, g, 4);
    addBox(0.06, 0.06, 0.4, M.darkWood, HOUSE_X / 2, 3.2, 0.2, g);
    tag(g, { id: 'gate', gate: true });
  }
  // Bamboo fences closing off the far bank.
  for (const z of [FAR.minZ - 0.3, FAR.maxZ + 0.3]) {
    const g = new THREE.Group(); scene.add(g);
    for (let x = FAR.edge - 0.3; x > FAR.houseX + 0.2; x -= 0.12) addCyl(0.04, 0.04, 1.4, M.straw, x, 0.7, z, g, 5);
    for (const y of [0.4, 1.1]) addBox(-FAR.houseX + FAR.edge, 0.05, 0.06, M.bark, (FAR.edge + FAR.houseX) / 2, y, z + 0.05, g);
  }

  /* ---- Fireflies over the water and falling petals ---- */
  const glowTex = tex.glow;
  const flies = (() => {
    const n = touchFirst ? 50 : 90;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), seeds = [];
    for (let i = 0; i < n; i++) {
      const fx = Math.random() < 0.6 ? rnd(-3, 2) : rnd(-17, -14), fz = rnd(-42, 12);
      seeds.push({ x: fx, z: fz, y: rnd(0.2, 2.2), p: rnd(0, 10), s: rnd(0.3, 0.8) });
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTex, color: 0xd6ff7a, size: 0.12, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    pts.frustumCulled = false;
    scene.add(pts);
    return { pts, seeds, pos };
  })();
  const petals = (() => {
    const n = touchFirst ? 70 : 140;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), seeds = [];
    for (let i = 0; i < n; i++) {
      const [x, z] = blossomSpots[i % blossomSpots.length];
      seeds.push({ cx: x, cz: z, x: x + rnd(-2, 2), y: rnd(0, 4), z: z + rnd(-2, 2), v: rnd(0.25, 0.5), p: rnd(0, 10) });
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTex, color: 0xffc4d4, size: 0.07, transparent: true, depthWrite: false, opacity: 0.9 }));
    pts.frustumCulled = false;
    scene.add(pts);
    return { pts, seeds, pos };
  })();

  /* ---- Townsfolk (the figures come from /assets/people.js) ---- */
  const crowd = createCrowd({ THREE, scene, shadows, getPlayer: () => player, groundAt: (x, z) => groundAt(x, z), tag: o => targets.push(o), greeting: 'bow' });
  disposables.push({ dispose: crowd.dispose });
  const ROBES = [0x2a3a6a, 0x3a5a8a, 0x8fa8c8, 0xc8c0b0, 0x4a2a4e, 0x8a6a2a, 0x3a5a4a, 0x1e1e26, 0x5a6a7a, 0x7a3a4a, 0x2f6a6a];
  const OBIS = [0xd8b04a, 0xb8382a, 0xe8e0d0, 0x3a6a8a, 0x9a4a6a];
  const any = a => a[Math.floor(Math.random() * a.length)];
  const folk = (style, hair, more = {}) => ({ style, hair, top: any(ROBES), bottom: 0x16141a, sash: any(OBIS), hairColor: 0x0c0b0e, skin: any([0xe8c4a0, 0xd9b08a, 0xc89a74]), ...more });
  const handLamp = light => parent => lantern(0, 0, 0, { parent, scale: 0.55, light });
  // Up and down the street.
  crowd.walker(folk('robe', 'bun', { hold: 'umbrella' }), [[3.4, 11, 3, null], [3.4, -6, 0], [4.9, -20, 4, Math.PI / 2], [3.4, -40, 3, null]], 0.9);
  crowd.walker(folk('jacket', 'topknot', { hat: 'kasa' }), [[3.9, -39, 2, null], [3.9, 10.5, 3, null]], 1.25);
  crowd.walker(folk('robe', 'topknot', { hold: 'lamp', lamp: handLamp(true) }), [[3.1, 8, 2, null], [3.1, -30, 2, null]], 1.0);
  crowd.walker(folk('robe', 'bun'), [[4.6, 6, 5, Math.PI / 2], [2.4, 1, 0], [2.4, -25, 0], [5.0, -33, 6, Math.PI / 2]], 0.85);
  crowd.walker(folk('jacket', 'topknot', { hold: 'pole' }), [[1.8, -1, 1, null], [1.8, -40, 2, null]], 1.1);
  // Over the bridge to the pagoda and back.
  crowd.walker(folk('robe', 'bun', { hold: 'lamp', lamp: handLamp(true) }), [[2.6, -12, 2, null], [2.2, -18, 0], [0.3, -18, 0], [-16.8, -18, 0], [-19.6, -18, 0], [-21.2, -23.5, 0], [-23.5, -27.4, 6, Math.PI, 'bow']], 0.9);
  crowd.walker(folk('jacket', 'topknot', { hat: 'kasa' }), [[-18.8, -2, 3, null], [-18.8, -40, 3, null]], 1.05);
  // Standing about: neighbours chatting in a doorway, someone praying at
  // the pagoda, someone with a cup at the tea stall.
  const still = (look, x, z, yaw, mood) => { crowd.stander(look, x, z, yaw, mood); obstacles.push({ x, z, r: 0.3 }); };
  still(folk('robe', 'bun'), 5.35, -3.0, -0.82, 'chat');
  still(folk('jacket', 'topknot', { top: 0x6a2a24 }), 4.6, -2.3, 2.32, 'chat');
  still(folk('robe', 'topknot', { top: 0x1e1e26 }), -22.2, -27.3, Math.PI, 'pray');
  still(folk('robe', 'bun', { top: 0x4a2a4e, hold: 'cup' }), STALL.x + 0.85, STALL.z + 0.95, -Math.PI / 2 - 0.3, 'drink');

  /* ---- Resize ---- */
  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.setSize(w / 2, h / 2);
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
    if (Math.abs(z - BRIDGE.z) < BRIDGE.w / 2 - 0.22 && x < BRIDGE.x0 + 0.01 && x > BRIDGE.x1 - 0.01) return bridgeY(x);
    if (x >= STREET.minX && x <= STREET.maxX && z >= STREET.minZ && z <= STREET.maxZ) return 0;
    if (x >= PIER.minX && x <= PIER.maxX && z >= PIER.minZ && z <= PIER.maxZ) return 0;
    if (x >= JETTY.minX && x <= JETTY.maxX && z >= JETTY.minZ && z <= JETTY.maxZ) return 0;
    if (x >= FAR.minX && x <= FAR.maxX && z >= FAR.minZ && z <= FAR.maxZ) return 0;
    return null;
  }
  function blocked(x, z, fromY) {
    const r = 0.28;
    const gy = groundAt(x, z);
    if (gy === null || Math.abs(gy - fromY) > 0.45) return true;
    if (crowd.blocks(x, z)) return true;
    for (const o of obstacles) {
      if (o.r != null) { if (Math.hypot(x - o.x, z - o.z) < o.r + r) return true; }
      else if (x > o.minX - r && x < o.maxX + r && z > o.minZ - r && z < o.maxZ + r) return true;
    }
    return false;
  }

  /* ---- Player ---- */
  const player = { x: HATCH.x, z: HATCH.z - 1.4, y: 0, yaw: 0.12, pitch: 0.02 };
  const keys = new Set();
  const move = { x: 0, y: 0 };
  let mode = 'walk'; // walk | sit | aboard
  const seat = new THREE.Vector3(bench.x, 1.1, bench.z); // where the camera settles when you sit
  let hovered = null, bob = 0, eyeY = player.y + EYE, sitBlend = 0;

  function placeCamera(dt) {
    eyeY += (player.y + EYE - eyeY) * Math.min(1, dt * 10);
    const by = eyeY + Math.sin(bob) * (reduceMotion ? 0 : 0.022);
    camera.position.set(
      THREE.MathUtils.lerp(player.x, seat.x, sitBlend),
      THREE.MathUtils.lerp(by, seat.y, sitBlend),
      THREE.MathUtils.lerp(player.z, seat.z, sitBlend));
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  }
  placeCamera(1);

  /* ---- Input ---- */
  const SENS = 0.0022;
  const mouse = pointerLook({
    el: cv, signal: ac.signal,
    onLook(dx, dy) {
      player.yaw -= dx * SENS;
      player.pitch = THREE.MathUtils.clamp(player.pitch - dy * SENS, -1.1, 1.1);
    },
    onClick() { use(); },
    onChange(locked) { if (!locked) keys.clear(); else help.classList.add('fade'); syncLockUi(); },
  });
  function syncLockUi() {
    crosshair.hidden = !mouse.locked;
    resumeEl.hidden = !(mouse.supported && !mouse.locked);
  }
  syncLockUi();

  const MOVE_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'];
  on(window, 'keydown', e => {
    const k = e.key.toLowerCase();
    if (parlorOpen) return; // the machine has the keyboard
    if (!relicEl.hidden) {
      if (k === 'escape' || k === 'e' || k === 'enter') { e.preventDefault(); closeRelic(); }
      return;
    }
    if (!noticeEl.hidden) {
      if (k === 'escape' || k === 'e') { e.preventDefault(); closeNotice(); }
      return;
    }
    if (!logEl.hidden) {
      if (k === 'escape' || k === 'e' || k === 'enter') { e.preventDefault(); closeLog(); }
      else if (k === 'arrowright' || k === 'd') { e.preventDefault(); turnPage(1); }
      else if (k === 'arrowleft' || k === 'a') { e.preventDefault(); turnPage(-1); }
      return;
    }
    if (k === 'escape') return;
    if (k === 'e' || k === 'enter') { e.preventDefault(); use(); return; }
    if (k === 'm') { toggleSound(); return; }
    if (MOVE_KEYS.includes(k)) {
      keys.add(k); if (k.startsWith('arrow')) e.preventDefault();
      if (mode !== 'walk' && ['w', 'a', 's', 'd', 'arrowup', 'arrowdown'].includes(k)) standUp();
    }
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
      if (mode !== 'walk' && Math.hypot(move.x, move.y) > 0.4) standUp();
      knob.style.transform = `translate(calc(-50% + ${vx}px), calc(-50% + ${vy}px))`;
    } else {
      const s = e.pointerType === 'touch' ? 0.006 : 0.0045;
      player.yaw -= dx * s;
      player.pitch = THREE.MathUtils.clamp(player.pitch - dy * s, -1.1, 1.1);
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
    else if (audio.enable()) { localStorage.setItem(SOUND_KEY, 'on'); audio.flute = 3; flashHint('Sound on. The river, crickets, and someone playing a flute across the water'); }
    soundBtn.setAttribute('aria-pressed', String(audio.on));
    soundBtn.innerHTML = audio.on ? '&#128266; Sound on' : '&#128263; Sound off';
  }
  if (localStorage.getItem(SOUND_KEY) === 'on' && audio.enable()) {
    soundBtn.setAttribute('aria-pressed', 'true'); soundBtn.innerHTML = '&#128266; Sound on';
  }

  root.querySelector('.rt-hud').addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'exit') goBelow();
    else if (act === 'sound') toggleSound();
  }, { signal: ac.signal });

  /* ---- Looking at and using things ---- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const FAR_REACH = { parlor: 6, pagoda: 12, person: 4, fisherman: 14, sailer: 30, logbook: 4, yakatabune: 6, bell: 5, gate: 5 };
  function hitAt(x, y) {
    ray.setFromCamera(ndc.set(x, y), camera);
    ray.far = 30;
    const hit = ray.intersectObjects(targets, true)[0];
    if (!hit) return null;
    const d = hit.object.userData;
    if (hit.distance > (FAR_REACH[d.person ? 'person' : d.id] || 3.4)) return null;
    return d;
  }
  function pick(cx, cy) {
    const r = cv.getBoundingClientRect();
    return hitAt(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  }
  function describe(d) {
    const verb = touchFirst ? 'tap' : 'click or E';
    if (!d) return '';
    if (d.hatch) return `<b>Hatch to the USS Junpei</b> &middot; ${verb} to go back aboard`;
    if (d.notice) return `<b>Notice board</b> &middot; ${verb} to read it`;
    if (d.parlor) return `<b>Pachinko parlor</b> &middot; ${verb} to go in and play`;
    if (d.relic) return `<b>An old family photograph</b> &middot; ${verb} to look closer`;
    if (d.bench) return mode === 'sit' ? '' : `<b>Tea stall</b> &middot; ${verb} to sit down`;
    if (d.cat) return `<b>A cat</b> &middot; ${verb} to say hello`;
    if (d.bell) return `<b>Temple bell</b> &middot; ${verb} to ring it`;
    if (d.gate) return `<b>The town gate</b> &middot; ${verb} to try it`;
    if (d.pagoda) return `<b>Five-storey pagoda</b> &middot; ${verb} to look`;
    if (d.fisherman) return `<b>A fisherman</b> &middot; ${verb} to wave`;
    if (d.sailer) return mode === 'aboard' ? '' : nearYacht()
      ? `<b>The training yacht</b> &middot; ${verb} to step aboard`
      : `<b>A little training yacht</b> &middot; tied up at the end of the jetty`;
    if (d.logbook) return `<b>The logbook</b> &middot; ${verb} to read it`;
    if (d.moored) return `<b>A covered boat, tied up</b> &middot; ${verb} to look`;
    if (d.person) return `<b>Someone from the town</b> &middot; ${verb} to say good evening`;
    return '';
  }
  function use(d = hovered) {
    if (!d) return;
    if (d.hatch) goBelow();
    else if (d.notice) { if (newest.length) openNotice(); else flashHint('&ldquo;This town is new. The captain hasn&rsquo;t decided what goes on this board yet. <b>Check back soon.</b>&rdquo;', 4500); }
    else if (d.parlor) openParlor();
    else if (d.relic) openRelic();
    else if (d.bench) sitDown();
    else if (d.cat) { audio.meow(); catPet = 1.2; flashHint('Mrrp. The cat blinks at you slowly. That means it likes you', 3200); }
    else if (d.bell) ringBell();
    else if (d.gate) flashHint('The gate is barred for the night. <b>Nobody leaves town after dark</b>', 3200);
    else if (d.pagoda) flashHint('The doors are shut. Five roofs, one each for earth, water, fire, wind and sky', 4000);
    else if (d.fisherman) flashHint('The fisherman lifts his hat. He&rsquo;s been out since sundown and caught nothing yet', 3800);
    else if (d.person) {
      crowd.greet(d);
      flashHint(`${GREETINGS.town[Math.floor(Math.random() * GREETINGS.town.length)]}. They bow.`, 3200);
    }
    else if (d.sailer && mode !== 'aboard') {
      if (nearYacht()) board();
      else flashHint('A little training yacht with a white sail. <b>Walk out along the jetty</b> to go aboard', 3600);
    }
    else if (d.logbook) { if (mode !== 'aboard') board(); else openLog(); }
    else if (d.moored) flashHint('A yakatabune, tied up for the night. The lantern is still lit for whoever comes back for it', 3800);
  }

  let hintTimer = 0;
  function flashHint(html, ms = 2600) {
    hint.innerHTML = html; hint.hidden = false;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { hint.innerHTML = describe(hovered); hint.hidden = !hint.innerHTML; }, ms);
  }

  let catPet = 0, bellSwing = 0, logSwing = 0, bellAt = -99;
  function ringBell() {
    if (clock.elapsedTime - bellAt < 2.5) return;
    bellAt = clock.elapsedTime;
    if (!audio.on) toggleSound();
    logSwing = 1;
    later(() => { bellSwing = 1; audio.bell(); }, 260);
    flashHint('BONNNng&hellip;', 3200);
  }

  function sitDown() {
    if (mode !== 'walk') return;
    mode = 'sit'; keys.clear(); seat.set(bench.x, 1.1, bench.z);
    player.yaw = Math.PI / 2 + 0.3; player.pitch = 0.05; // looking out over the river
    flashHint('A cup of tea by the river. Move to get up', 2800);
  }
  function standUpFromBench() {
    if (mode !== 'sit') return;
    mode = 'walk';
    // Step off the bench to the first clear spot beside it.
    for (const [dx, dz] of [[0.95, -0.4], [0.95, -1.1], [1.3, 0], [0.95, 1.4], [-0.75, 0], [1.6, -1.6]]) {
      if (!blocked(STALL.x + dx, STALL.z + dz, 0)) { player.x = STALL.x + dx; player.z = STALL.z + dz; break; }
    }
  }

  /* ---- The training yacht and its logbook ---- */
  const nearYacht = () => Math.hypot(player.x - JETTY.minX, player.z - (JETTY.minZ + JETTY.maxZ) / 2) < 3.2;
  let boomSwing = 0;
  function board() {
    if (mode !== 'walk') return;
    mode = 'aboard'; keys.clear();
    sailer.localToWorld(seat.set(-2.0, 1.15, 0.45));
    player.yaw = 0.2; player.pitch = -0.05; // facing the bow, the mast and the boom
    audio.clunk();
    if (!reduceMotion) boomSwing = 1;
    flashHint('Mind the boom&hellip;', 1800);
    later(() => { if (mode === 'aboard') openLog(); }, reduceMotion ? 300 : 1900);
  }
  function standUp() {
    if (mode === 'aboard') {
      closeLog(true);
      mode = 'walk';
      player.x = JETTY.minX + 0.6; player.z = (JETTY.minZ + JETTY.maxZ) / 2; player.y = 0;
      player.yaw = -Math.PI / 2; // back toward the street
      seat.set(bench.x, 1.1, bench.z);
      flashHint('Back on the jetty', 1800);
      return;
    }
    standUpFromBench();
  }

  let logPage = 0;
  const spread = () => matchMedia('(min-width: 760px)').matches;
  function renderLog() {
    const two = spread();
    if (two) logPage -= logPage % 2;
    const shown = two ? [logPage, logPage + 1] : [logPage];
    logEl.querySelector('.rt-log-pages').innerHTML = shown.filter(i => i < LOG_PAGES.length)
      .map(i => `<section class="rt-log-page">${LOG_PAGES[i]}<span class="rt-log-num">${i + 1}</span></section>`).join('');
    logEl.querySelector('[data-log="prev"]').disabled = logPage === 0;
    logEl.querySelector('[data-log="next"]').disabled = logPage + shown.length >= LOG_PAGES.length;
  }
  function turnPage(dir) {
    const step = spread() ? 2 : 1, next = logPage + dir * step;
    if (next < 0 || next >= LOG_PAGES.length) return;
    logPage = next; renderLog();
  }
  function openLog() {
    mouse.unlock(); keys.clear();
    logPage = 0; renderLog();
    logEl.hidden = false; hint.hidden = true;
    logEl.querySelector('[data-log="close"]').focus({ preventScroll: true });
  }
  function closeLog(quiet = false) {
    if (logEl.hidden) return;
    logEl.hidden = true;
    if (!quiet) flashHint(`The logbook goes back on the seat. <b>${touchFirst ? 'Walk' : 'Move'} to step back onto the jetty</b>`, 3600);
  }
  on(logEl, 'click', e => {
    const act = e.target.closest('[data-log]')?.dataset.log;
    if (act === 'close') closeLog();
    else if (act === 'prev') turnPage(-1);
    else if (act === 'next') turnPage(1);
    else if (e.target === logEl) closeLog();
  });
  on(logEl, 'pointerdown', e => e.stopPropagation());
  on(window, 'resize', () => { if (!logEl.hidden) renderLog(); });

  function openNotice() {
    mouse.unlock(); keys.clear();
    noticeEl.querySelector('.rt-notice-list').innerHTML = newest.map(n => {
      const href = n.essay ? `/archive/read/?e=${encodeURIComponent(n.essay)}&from=/archive/japan/` : n.href;
      const where = n.essay ? 'An essay, in the library' : (n.tags || []).includes('game') ? 'A game, in the arcade' : (n.tags || []).includes('tool') ? 'A tool' : 'A note';
      return `<li><a href="${escHtml(href)}">${escHtml(n.title)}</a><span>${where}${n.date ? ' &middot; ' + new Date(n.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''}</span>${n.excerpt ? `<p>${escHtml(n.excerpt)}</p>` : ''}</li>`;
    }).join('');
    noticeEl.hidden = false; hint.hidden = true;
    noticeEl.querySelector('a, button')?.focus({ preventScroll: true });
  }
  function closeNotice() { noticeEl.hidden = true; }
  on(noticeEl, 'click', e => { if (e.target.closest('[data-notice="close"]') || e.target === noticeEl) closeNotice(); });
  on(noticeEl, 'pointerdown', e => e.stopPropagation());

  function openRelic() {
    mouse.unlock(); keys.clear();
    relicEl.hidden = false; hint.hidden = true;
    relicEl.querySelector('button')?.focus({ preventScroll: true });
  }
  function closeRelic() { relicEl.hidden = true; }
  on(relicEl, 'click', e => { if (e.target.closest('[data-relic="close"]') || e.target === relicEl) closeRelic(); });
  on(relicEl, 'pointerdown', e => e.stopPropagation());

  /* ---- The pachinko parlor ---- */
  let parlorOpen = false, closeParlor = null;
  async function openParlor() {
    if (parlorOpen) return;
    parlorOpen = true;
    mouse.unlock(); keys.clear(); move.x = move.y = 0; stickEl.hidden = true; hint.hidden = true;
    const townSound = audio.on;
    if (townSound) audio.disable(); // the parlor is loud enough on its own
    flashHint('The doors slide open. Smoke, bells, and a thousand steel balls&hellip;', 2000);
    try {
      const { openPachinko } = await import('/archive/japan/pachinko.js');
      if (!parlorOpen) return;
      closeParlor = openPachinko({
        host: root, sound: townSound,
        onJackpot() {
          const r = Q.complete('pachinko');
          return r && { title: r.quest.title, xp: r.xp, rank: r.rankUp?.name };
        },
        onClose({ won, jackpots }) {
          parlorOpen = false; closeParlor = null;
          if (townSound) audio.enable();
          clock.getDelta();
          flashHint(jackpots ? `Back out into the night, ears ringing. <b>${jackpots} jackpot${jackpots > 1 ? 's' : ''}</b>` : won ? `Back out into the night. You won <b>${won} balls</b>, and left them for the next player` : 'Back out into the night. The machine keeps your balls, as they do', 4200);
        },
      });
    } catch (err) {
      console.error('The pachinko machine failed to load:', err);
      parlorOpen = false;
      if (townSound) audio.enable();
      flashHint('The parlor is closed tonight. <b>Try again in a moment</b>', 3200);
    }
  }

  let leaving = false;
  function goBelow() {
    if (leaving) return;
    leaving = true;
    audio.clunk();
    flashHint('Back through the hatch to the sub&hellip;', 3000);
    hatchSpin = 0.7;
    later(() => { mouse.unlock(); onExit(); }, 650);
  }
  let hatchSpin = 0;

  /* ---- Loop ---- */
  const clock = new THREE.Clock();
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), step = new THREE.Vector3();
  let raf = 0, riverTimer = 0;

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    if (parlorOpen && closeParlor) return; // the machine covers the street: don't draw it

    if (mode === 'walk') {
      let mx = move.x, mz = move.y;
      if (keys.has('a')) mx -= 1;
      if (keys.has('d')) mx += 1;
      if (keys.has('w') || keys.has('arrowup')) mz -= 1;
      if (keys.has('s') || keys.has('arrowdown')) mz += 1;
      const len = Math.hypot(mx, mz);
      if (len > 0.05) {
        const speed = (keys.has('shift') ? 4.6 : 2.7) * Math.min(1, len);
        mx /= Math.max(1, len); mz /= Math.max(1, len);
        fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
        right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
        step.set(0, 0, 0).addScaledVector(right, mx).addScaledVector(fwd, -mz).normalize().multiplyScalar(speed * dt);
        const bx = player.x, bz = player.z;
        // If something ever ends up overlapping you, let you walk out of it.
        const stuck = blocked(player.x, player.z, player.y);
        const free = (x, z) => stuck ? groundAt(x, z) !== null : !blocked(x, z, player.y);
        if (free(player.x + step.x, player.z)) player.x += step.x;
        if (free(player.x, player.z + step.z)) player.z += step.z;
        player.y = groundAt(player.x, player.z) ?? player.y;
        bob += Math.hypot(player.x - bx, player.z - bz) * 6.5;
      }
    }
    if (keys.has('arrowleft')) player.yaw += dt * 2;
    if (keys.has('arrowright')) player.yaw -= dt * 2;
    sitBlend += ((mode !== 'walk' ? 1 : 0) - sitBlend) * Math.min(1, dt * 5);
    if (sitBlend < 0.001) sitBlend = 0;
    placeCamera(dt);

    crowd.update(dt, t);
    const next = hitAt(0, 0);
    if ((next?.id) !== (hovered?.id)) {
      hovered = next;
      const html = describe(hovered);
      hint.innerHTML = html; hint.hidden = !html;
    }

    skyMat.uniforms.time.value = t;
    waterMat.uniforms.time.value = reduceMotion ? 0 : t;

    // Lanterns sway a touch and flicker.
    for (const l of lanterns) {
      if (!reduceMotion) l.g.rotation.z = Math.sin(t * 0.9 + l.phase) * 0.05;
      if (l.light) l.light.intensity = l.base * (0.88 + Math.sin(t * 7 + l.phase) * 0.05 + Math.sin(t * 13.3 + l.phase * 2) * 0.04);
    }
    if (!reduceMotion) {
      for (const b of boats) { b.g.position.y = b.y + Math.sin(t * 1.1 + b.phase) * 0.04; b.g.rotation.x = Math.sin(t * 0.8 + b.phase) * 0.025; }
      // The fisherman drifts downstream under the bridge, then poles back up.
      const dz = ((t * 0.55) % 120);
      const k = dz < 60 ? dz : 120 - dz;
      drifter.position.z = -50 + k;
      drifter.rotation.y = dz < 60 ? -Math.PI / 2 + Math.sin(t * 0.3) * 0.05 : Math.PI / 2;
      for (const w of willows) w.crown.rotation.z = Math.sin(t * 0.7 + w.phase) * 0.04;
      parlorBulbs.forEach((m, i) => { m.emissiveIntensity = (Math.floor(t * 4) % 3) === i ? 3.2 : 0.5; });
      parlorBulbs.glow.intensity = 6.5 + Math.sin(t * 3.1) * 0.8;
      parlorBulbs.flame.scale.y = 0.12 + Math.sin(t * 13) * 0.015;
      for (const n of noren) n.m.rotation.x = Math.sin(t * 1.4 + n.phase) * 0.06;
      for (const c of clouds) {
        c.userData.a += c.userData.drift * dt;
        c.position.set(Math.cos(c.userData.a) * c.userData.d, c.userData.y, Math.sin(c.userData.a) * c.userData.d);
      }
      // Fireflies wander; petals fall and come back to the top.
      const fp = flies.pos;
      flies.seeds.forEach((s, i) => {
        fp[i * 3] = s.x + Math.sin(t * s.s + s.p) * 1.2;
        fp[i * 3 + 1] = s.y + Math.sin(t * s.s * 1.7 + s.p * 2) * 0.4;
        fp[i * 3 + 2] = s.z + Math.cos(t * s.s * 0.8 + s.p) * 1.2;
      });
      flies.pts.geometry.attributes.position.needsUpdate = true;
      flies.pts.material.opacity = 0.7 + Math.sin(t * 3) * 0.2;
      const pp = petals.pos;
      petals.seeds.forEach((s, i) => {
        s.y -= s.v * dt; s.x += Math.sin(t + s.p) * dt * 0.3 + dt * 0.15; s.z += Math.cos(t * 0.7 + s.p) * dt * 0.2;
        if (s.y < 0.02) { s.y = rnd(3, 4); s.x = s.cx + rnd(-1.6, 1.6); s.z = s.cz + rnd(-1.6, 1.6); }
        pp[i * 3] = s.x; pp[i * 3 + 1] = s.y; pp[i * 3 + 2] = s.z;
      });
      petals.pts.geometry.attributes.position.needsUpdate = true;
    }
    // The bell and the log.
    if (logSwing > 0) { logSwing = Math.max(0, logSwing - dt * 1.2); bellParts.log.position.x = 1.15 + Math.sin((1 - logSwing) * Math.PI * 2) * -0.5 * logSwing; }
    if (bellSwing > 0) { bellSwing = Math.max(0, bellSwing - dt * 0.4); bellParts.bell.rotation.z = Math.sin(t * 5) * 0.04 * bellSwing; }
    if (catPet > 0) { catPet -= dt; catTail.rotation.z = Math.sin(t * 8) * 0.4; } else catTail.rotation.z = Math.sin(t * 1.2) * 0.1;
    if (hatchSpin > 0) { hatchSpin -= dt; hatchWheel.rotation.z += dt * 8; }
    // A gust as you step aboard: the boom swings across over your head and settles on the other side.
    if (boomSwing > 0) {
      boomSwing = Math.max(0, boomSwing - dt * 0.7);
      const e = 1 - boomSwing, k = e < 0.35 ? (e / 0.35) ** 2 : 1 + Math.sin((e - 0.35) * 14) * 0.12 * (1 - e);
      rig.rotation.y = 0.35 - 0.7 * Math.min(1.1, k);
    } else if (!reduceMotion) rig.rotation.y += ((mode === 'aboard' ? -0.35 : 0.35) + Math.sin(t * 0.4) * 0.04 - rig.rotation.y) * Math.min(1, dt * 0.5);

    sky.position.copy(camera.position);
    for (const r of ridges) r.position.set(camera.position.x, r.position.y, camera.position.z);

    if (audio.on) {
      audio.tick(dt);
      if ((riverTimer -= dt) <= 0) {
        riverTimer = 0.5;
        const dRiver = camera.position.x > 0 ? camera.position.x : camera.position.x < FAR.edge ? FAR.edge - camera.position.x : 0;
        audio.setRiver(THREE.MathUtils.clamp(1 - dRiver / 7, 0.15, 1));
      }
    }

    composer.render();
  }

  // The browser's Back button can restore this page just as it was left,
  // mid-departure; let the hatch work again.
  on(window, 'pageshow', e => { if (e.persisted) { leaving = false; hatchSpin = 0; hint.hidden = true; } });
  on(document, 'visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (!raf) { clock.getDelta(); frame(); }
  });
  frame();

  // ?debug exposes the scene for poking at from the console.
  if (new URLSearchParams(location.search).has('debug')) window.__town = { scene, camera, player, ringBell, sitDown, board, openLog, openParlor, openRelic, THREE, crowd };

  return function stop() {
    closeParlor?.();
    mouse.unlock();
    ac.abort();
    cancelAnimationFrame(raf);
    clearTimeout(hintTimer);
    timers.forEach(clearTimeout);
    audio.close();
    scene.traverse(o => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach(m => { m.map?.dispose(); m.emissiveMap?.dispose(); m.dispose(); });
    });
    Object.values(tex).forEach(t => t.dispose?.());
    disposables.forEach(d => d.dispose());
    composer.dispose?.();
    renderer.dispose();
    renderer.forceContextLoss();
    root.innerHTML = '';
  };
}
