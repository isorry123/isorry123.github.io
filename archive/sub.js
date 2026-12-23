/* The hub: a submarine control room, built in three.js.
   A riveted brass-and-verdigris control room parked on the sea floor. The
   front wall is one big round window onto the ocean floor (kelp, rocks, the
   ruins of a drowned city, fish, now and then something much bigger). The
   captain's table in the middle holds a few knick-knacks: the Junpei Gazette
   (opens a YouTube video that never autoplays), the sub in a bottle, the
   captain's log (opens the chart of every note), a compass, a lamp, coffee.

   This is the front door of the site (/). Hatches: west to the arcade and
   Nihon (old Japan, by moonlight), east to the tavern, and a ladder up through the ceiling to /now. The chart on
   the back wall (or the Chart button) opens a plain list of every note.

   Things to play with: the sonar (ping), the fire-control desk (torpedo), the
   floodlight switch, the dive alarm, the engine telegraph (changes how fast
   the sea floor slides past), the periscope and the pipe organ.

   Sound is synthesized with Web Audio and stays off until you tap the sound
   button (it remembers your choice, like the arcade).

   Usage: startSub({ root, notes, from, chart, gazetteVideo }) -> returns a stop() function.
   gazetteVideo: a YouTube video id for the newspaper, or '' for "coming soon".
   notes: [{ title, href, topic, status, tags: [] }] from /garden.json.
   chart: { open(), isOpen(), onToggle } the page's plain-HTML list of notes.
   from: 'arcade' | 'japan' | 'pub' | 'library' | 'now' | '' puts you next to the hatch you came through. */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { pointerLook } from '/archive/assets/pointer-look.js';
import { createCrowd, GREETINGS } from '/archive/assets/people.js';
import * as Q from '/archive/assets/quests.js';

const EYE = 1.6;
const SOUND_KEY = 'sub-sound';
const SERIF = 'Georgia, "Times New Roman", serif';
const MONO = '"Share Tech Mono", ui-monospace, monospace';
const SUB_NAME = 'USS JUNPEI';

/* Room, metres. North (-z) is the big window, south (+z) the ladder. */
const ROOM = { minX: -5.5, maxX: 5.5, minZ: -6, maxZ: 6, wallH: 2.6, topH: 3.9 };
const WIN = { y: 1.75, r: 1.6 };
// The ceiling is a shallow arc from the top of one side wall to the other.
const ARC_R = (ROOM.maxX ** 2 + (ROOM.topH - ROOM.wallH) ** 2) / (2 * (ROOM.topH - ROOM.wallH));
const ARC_CY = ROOM.topH - ARC_R;
const ceilY = x => ARC_CY + Math.sqrt(Math.max(0, ARC_R * ARC_R - x * x));

/* The sea floor comes in two tiles that leapfrog each other when the sub moves. */
const SEA = { floorY: -2.4, len: 48, width: 76 };
const CLIP_Z = ROOM.minZ - 0.15;
const FLOOD = 80; // floodlight brightness // nothing from the sea may show on this side of the window

const TOPIC_COLORS = {
  writing: 0xffb020, craft: 0xff5a2a, recipes: 0x9dff3a, books: 0x2aa8ff, firearms: 0xb8b0c8,
  music: 0xb04bff, navy: 0x3d6bff, game: 0x3df2ff, tech: 0x39ff88,
};
const SPEEDS = [
  { label: 'ALL STOP', v: 0 },
  { label: 'AHEAD SLOW', v: 1.1 },
  { label: 'AHEAD FULL', v: 4.2 },
];

/* -------------------------------------------------------------------------
   Canvas textures
   ------------------------------------------------------------------------- */
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texture(c, repeat = 0) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}
const rnd = (a, b) => a + Math.random() * (b - a);

function rivet(g, x, y, r = 3) {
  g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.arc(x + 0.8, y + 1, r, 0, Math.PI * 2); g.fill();
  const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.35, 0.3, x, y, r);
  gr.addColorStop(0, '#f5d98a'); gr.addColorStop(0.5, '#a87c34'); gr.addColorStop(1, '#4a3414');
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
}

// Riveted hull plates, 512px = 2 m (geometry UVs are in metres; repeat 0.5).
function hullTexture() {
  const c = canvas(512, 512), g = c.getContext('2d');
  g.fillStyle = '#1b3634'; g.fillRect(0, 0, 512, 512);
  for (let py = 0; py < 2; py++) for (let px = 0; px < 2; px++) {
    const x = px * 256, y = py * 256;
    const tone = rnd(-8, 8);
    const gr = g.createLinearGradient(x, y, x + 256, y + 256);
    gr.addColorStop(0, `rgb(${34 + tone},${66 + tone},${62 + tone})`);
    gr.addColorStop(1, `rgb(${22 + tone},${46 + tone},${45 + tone})`);
    g.fillStyle = gr; g.fillRect(x + 3, y + 3, 250, 250);
    // Verdigris bloom and rust streaks.
    for (let i = 0; i < 6; i++) {
      const bx = x + rnd(10, 246), by = y + rnd(10, 246), br = rnd(10, 46);
      const rg = g.createRadialGradient(bx, by, 0, bx, by, br);
      rg.addColorStop(0, `rgba(${Math.random() < 0.5 ? '90,170,150' : '20,30,28'},${rnd(0.08, 0.18)})`);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(bx - br, by - br, br * 2, br * 2);
    }
    for (let i = 0; i < 4; i++) {
      const sx = x + rnd(14, 242), sy = y + rnd(14, 120);
      const sg = g.createLinearGradient(0, sy, 0, sy + rnd(40, 120));
      sg.addColorStop(0, 'rgba(120,60,20,0.25)'); sg.addColorStop(1, 'rgba(120,60,20,0)');
      g.fillStyle = sg; g.fillRect(sx, sy, rnd(1.5, 4), 120);
    }
    // Rivets along every edge.
    for (let k = 14; k < 256; k += 20) {
      rivet(g, x + k, y + 11, 3.2); rivet(g, x + k, y + 245, 3.2);
      rivet(g, x + 11, y + k, 3.2); rivet(g, x + 245, y + k, 3.2);
    }
  }
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(0,0,0,${rnd(0, 0.12)})`; g.fillRect(rnd(0, 512), rnd(0, 512), 1.5, 1.5); }
  return texture(c, 0.5);
}

// Diamond-plate deck, 512px = 1 m.
function deckTexture() {
  const c = canvas(512, 512), g = c.getContext('2d');
  g.fillStyle = '#2b2f31'; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) for (let x = 0; x < 512; x += 32) {
    const flip = ((x + y) / 32) % 2;
    g.save(); g.translate(x + 16, y + 16); g.rotate(flip ? Math.PI / 4 : -Math.PI / 4);
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(-11, -2, 24, 6);
    g.fillStyle = 'rgba(200,210,215,0.22)'; g.fillRect(-12, -3, 24, 5);
    g.restore();
  }
  for (let i = 0; i < 40; i++) {
    const x = rnd(0, 512), y = rnd(0, 512), r = rnd(20, 90);
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(${Math.random() < 0.3 ? '90,50,20' : '0,0,0'},${rnd(0.05, 0.16)})`); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 4; g.strokeRect(0, 0, 512, 512);
  return texture(c, 1);
}

function sandTexture() {
  const c = canvas(512, 512), g = c.getContext('2d');
  g.fillStyle = '#8c8266'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = rnd(90, 190);
    g.fillStyle = `rgba(${v},${v * 0.92},${v * 0.72},${rnd(0.1, 0.35)})`; g.fillRect(rnd(0, 512), rnd(0, 512), rnd(1, 3), rnd(1, 3));
  }
  // Ripples, wrapping so the tile repeats.
  for (let y = 0; y < 512; y += 18) {
    g.strokeStyle = `rgba(40,34,20,${rnd(0.12, 0.25)})`; g.lineWidth = rnd(2, 4);
    g.beginPath();
    for (let x = 0; x <= 512; x += 8) g.lineTo(x, y + Math.sin((x / 512) * Math.PI * 4 + y) * 5);
    g.stroke();
  }
  return texture(c, 1);
}

function signTexture(text, { w = 1024, h = 192, color = '#4fffd8', font = `bold 110px ${MONO}`, sub = '' } = {}) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = 'rgba(6,14,16,0.92)'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#b8893a'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
  for (const [x, y] of [[22, 22], [w - 22, 22], [22, h - 22], [w - 22, h - 22]]) rivet(g, x, y, 7);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = font; g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 24;
  g.fillText(text, w / 2, sub ? h * 0.42 : h / 2);
  g.fillText(text, w / 2, sub ? h * 0.42 : h / 2);
  if (sub) { g.shadowBlur = 8; g.font = `28px ${MONO}`; g.fillText(sub, w / 2, h * 0.8); }
  return texture(c);
}

function plaqueTexture(text) {
  const c = canvas(1024, 128), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#e7c06a'); gr.addColorStop(0.5, '#9c7330'); gr.addColorStop(1, '#5e4318');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 128);
  g.strokeStyle = 'rgba(40,25,5,0.8)'; g.lineWidth = 6; g.strokeRect(10, 10, 1004, 108);
  g.font = `bold 64px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,240,200,0.5)'; g.fillText(text, 513, 67);
  g.fillStyle = '#2c1d06'; g.fillText(text, 512, 64);
  for (const x of [34, 990]) rivet(g, x, 64, 9);
  return texture(c);
}

function hatchTexture(label) {
  const c = canvas(256, 512), g = c.getContext('2d');
  g.fillStyle = '#0d1a1a'; g.fillRect(0, 0, 256, 512);
  g.save(); g.beginPath(); g.ellipse(128, 256, 124, 252, 0, 0, Math.PI * 2); g.clip();
  const gr = g.createLinearGradient(0, 0, 256, 512);
  gr.addColorStop(0, '#3d6660'); gr.addColorStop(1, '#1d3633');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 512);
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3;
  g.beginPath(); g.ellipse(128, 256, 100, 220, 0, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    rivet(g, 128 + Math.cos(a) * 112, 256 + Math.sin(a) * 238, 4);
  }
  g.font = `bold 30px ${MONO}`; g.textAlign = 'center'; g.fillStyle = 'rgba(230,220,180,0.75)';
  g.fillText(label, 128, 120);
  g.restore();
  return texture(c);
}

function gaugeTexture(label, max) {
  const c = canvas(256, 256), g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  gr.addColorStop(0, '#f3ead2'); gr.addColorStop(0.85, '#d8ccaa'); gr.addColorStop(0.86, '#b8893a'); gr.addColorStop(1, '#5e4318');
  g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 127, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#2a2014'; g.fillStyle = '#2a2014'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    g.lineWidth = i % 5 ? 2 : 4;
    g.beginPath(); g.moveTo(128 + Math.cos(a) * 94, 128 + Math.sin(a) * 94); g.lineTo(128 + Math.cos(a) * (i % 5 ? 82 : 76), 128 + Math.sin(a) * (i % 5 ? 82 : 76)); g.stroke();
    if (i % 2 === 0) { g.font = `18px ${SERIF}`; g.fillText(String(Math.round((max * i) / 10)), 128 + Math.cos(a) * 62, 128 + Math.sin(a) * 62); }
  }
  g.font = `bold 20px ${SERIF}`; g.fillText(label, 128, 178);
  g.fillStyle = '#9b2a1a'; g.beginPath(); g.arc(128 + Math.cos(Math.PI * 0.25) * 88, 128 + Math.sin(Math.PI * 0.25) * 88, 5, 0, Math.PI * 2); g.fill();
  return texture(c);
}

function keysTexture() {
  const c = canvas(512, 64), g = c.getContext('2d');
  g.fillStyle = '#efe6cf'; g.fillRect(0, 0, 512, 64);
  for (let i = 0; i <= 28; i++) { g.fillStyle = '#6b5a3a'; g.fillRect(i * (512 / 28), 0, 1.5, 64); }
  for (let i = 0; i < 28; i++) {
    if ([0, 1, 3, 4, 5].includes(i % 7)) { g.fillStyle = '#16110b'; g.fillRect(i * (512 / 28) + 12, 0, 11, 38); }
  }
  return texture(c);
}

function chartTexture(notes) {
  const c = canvas(1024, 640), g = c.getContext('2d');
  g.fillStyle = '#e6d8b0'; g.fillRect(0, 0, 1024, 640);
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(120,90,40,${rnd(0, 0.06)})`; g.fillRect(rnd(0, 1024), rnd(0, 640), rnd(1, 4), rnd(1, 4)); }
  g.strokeStyle = '#6b5530'; g.lineWidth = 6; g.strokeRect(16, 16, 992, 608);
  g.lineWidth = 1.5; g.strokeRect(30, 30, 964, 580);
  // Depth contours.
  g.strokeStyle = 'rgba(40,80,110,0.45)';
  for (let k = 0; k < 9; k++) {
    g.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.1) {
      const r = 60 + k * 34 + Math.sin(a * 3 + k) * 14 + Math.cos(a * 5 - k) * 8;
      g.lineTo(512 + Math.cos(a) * r * 1.55, 330 + Math.sin(a) * r * 0.85);
    }
    g.stroke();
  }
  g.fillStyle = '#3a2c14'; g.textAlign = 'center';
  g.font = `bold 40px ${SERIF}`; g.fillText('CHART OF THE GARDEN TRENCH', 512, 82);
  g.font = `italic 22px ${SERIF}`; g.fillText('soundings in fathoms · surveyed by the ' + SUB_NAME.replace('USS ', ''), 512, 116);
  const list = notes.filter(n => !n.draft || n.essay).slice(0, 12);
  list.forEach((n, i) => {
    const a = (i / Math.max(list.length, 1)) * Math.PI * 2 + 0.4;
    const x = 512 + Math.cos(a) * 330, y = 340 + Math.sin(a) * 170;
    g.fillStyle = '#' + (TOPIC_COLORS[n.topic] || 0x777777).toString(16).padStart(6, '0');
    g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3a2c14'; g.font = `italic 17px ${SERIF}`;
    g.fillText(n.title.length > 26 ? n.title.slice(0, 25) + '…' : n.title, x, y - 14);
  });
  // Compass rose.
  g.save(); g.translate(150, 500); g.strokeStyle = '#6b5530'; g.fillStyle = '#6b5530';
  for (let i = 0; i < 8; i++) {
    g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(0, 0); g.lineTo(i % 2 ? 30 : 60, 0); g.lineTo(0, 6); g.closePath(); i % 2 ? g.stroke() : g.fill();
  }
  g.font = `bold 20px ${SERIF}`; g.fillText('N', 0, -68); g.restore();
  g.fillStyle = '#9b2a1a'; g.font = `bold 22px ${SERIF}`; g.fillText('✕  you are here', 512, 345);
  return texture(c);
}

function telegraphTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#efe6cf'; g.beginPath(); g.arc(128, 128, 126, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#b8893a'; g.lineWidth = 10; g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const segs = [['STOP', '#2a2014'], ['SLOW', '#1a5a3a'], ['FULL', '#9b2a1a']];
  segs.forEach(([t, col], i) => {
    const a = -Math.PI / 2 + (i - 1) * 0.9;
    g.fillStyle = col; g.font = `bold 26px ${SERIF}`;
    g.save(); g.translate(128 + Math.cos(a) * 82, 128 + Math.sin(a) * 82); g.rotate(a + Math.PI / 2); g.fillText(t, 0, 0); g.restore();
  });
  g.fillStyle = '#2a2014'; g.font = `bold 18px ${SERIF}`; g.fillText('AHEAD', 128, 196);
  return texture(c);
}

function glowTexture() {
  const c = canvas(128, 128), g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return texture(c);
}

function rayTexture() {
  const c = canvas(64, 256), g = c.getContext('2d');
  const gx = g.createLinearGradient(0, 0, 64, 0);
  gx.addColorStop(0, 'rgba(255,255,255,0)'); gx.addColorStop(0.5, 'rgba(255,255,255,1)'); gx.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gx; g.fillRect(0, 0, 64, 256);
  g.globalCompositeOperation = 'destination-in';
  const gy = g.createLinearGradient(0, 0, 0, 256);
  gy.addColorStop(0, 'rgba(0,0,0,1)'); gy.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gy; g.fillRect(0, 0, 64, 256);
  return texture(c);
}

function newspaperTexture() {
  const c = canvas(1024, 740), g = c.getContext('2d');
  g.fillStyle = '#ece4cf'; g.fillRect(0, 0, 1024, 740);
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(110,90,50,${rnd(0, 0.06)})`; g.fillRect(rnd(0, 1024), rnd(0, 740), rnd(1, 3), rnd(1, 3)); }
  g.fillStyle = '#1a1712'; g.textAlign = 'center';
  g.font = `bold 92px ${SERIF}`; g.fillText('The Junpei Gazette', 512, 100);
  g.fillRect(40, 122, 944, 4); g.fillRect(40, 160, 944, 2);
  g.font = `italic 22px ${SERIF}`; g.fillText('Printed aboard the ' + SUB_NAME + '  ·  somewhere on the ocean floor  ·  one penny', 512, 148);
  g.font = `bold 46px ${SERIF}`; g.fillText('CAPTAIN EXPLAINS WHAT WE\u2019RE ABOUT', 512, 232);
  g.font = `italic 28px ${SERIF}`; g.fillText('Exclusive film inside  ·  tap the paper to watch', 512, 276);
  // The "photo": a film still with a play button.
  g.fillStyle = '#2a2620'; g.fillRect(300, 310, 424, 250);
  g.fillStyle = '#3d382f'; for (let y = 316; y < 556; y += 6) g.fillRect(306, y, 412, 2);
  g.fillStyle = '#ece4cf'; g.beginPath(); g.arc(512, 435, 52, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#2a2620'; g.beginPath(); g.moveTo(494, 405); g.lineTo(494, 465); g.lineTo(546, 435); g.closePath(); g.fill();
  // Columns of tiny "text".
  g.fillStyle = 'rgba(30,26,20,0.55)';
  for (const [x0, x1] of [[40, 280], [744, 984]]) {
    for (let y = 320; y < 700; y += 13) g.fillRect(x0, y, (x1 - x0) * rnd(0.75, 1), 5);
  }
  for (let y = 590; y < 700; y += 13) g.fillRect(300, y, 424 * rnd(0.75, 1), 5);
  g.font = `bold 22px ${SERIF}`; g.fillStyle = '#1a1712';
  g.textAlign = 'left'; g.fillText('SEA SERPENT SPOTTED', 40, 306); g.fillText('ORGAN RECITAL TONIGHT', 744, 306);
  return texture(c);
}

function logbookTexture() {
  const c = canvas(512, 360), g = c.getContext('2d');
  g.fillStyle = '#efe5c8'; g.fillRect(0, 0, 512, 360);
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(246, 0, 20, 360);
  g.strokeStyle = 'rgba(60,90,140,0.35)'; g.lineWidth = 1;
  for (let y = 70; y < 350; y += 18) { g.beginPath(); g.moveTo(14, y); g.lineTo(238, y); g.moveTo(274, y); g.lineTo(498, y); g.stroke(); }
  g.fillStyle = '#2c2210'; g.textAlign = 'center';
  g.font = `italic bold 30px ${SERIF}`; g.fillText("Captain's Log", 128, 46);
  g.font = `italic 22px ${SERIF}`; g.fillText('every note aboard', 384, 46);
  g.strokeStyle = 'rgba(30,30,60,0.7)'; g.lineWidth = 1.6;
  for (const x0 of [18, 278]) for (let y = 66; y < 340; y += 18) {
    g.beginPath(); let x = x0; g.moveTo(x, y);
    const end = x0 + rnd(150, 215);
    while (x < end) { x += rnd(3, 7); g.lineTo(x, y - rnd(0, 6)); }
    g.stroke();
  }
  return texture(c);
}

function compassTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#efe6cf'; g.beginPath(); g.arc(128, 128, 128, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#2a2014'; g.lineWidth = 2; g.beginPath(); g.arc(128, 128, 110, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#2a2014'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold 34px ${SERIF}`;
  [['N', 0], ['E', 1], ['S', 2], ['W', 3]].forEach(([l, i]) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 2;
    g.fillText(l, 128 + Math.cos(a) * 88, 128 + Math.sin(a) * 88);
  });
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    g.beginPath(); g.moveTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110); g.lineTo(128 + Math.cos(a) * (i % 4 ? 102 : 96), 128 + Math.sin(a) * (i % 4 ? 102 : 96)); g.stroke();
  }
  return texture(c);
}

/* -------------------------------------------------------------------------
   Sound: all synthesized, nothing to download.
   ------------------------------------------------------------------------- */
class SubAudio {
  constructor() { this.ctx = null; this.on = false; this.speed = 0; }

  enable() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
      // A long, dark echo for everything that happens out in the water.
      this.echo = this.ctx.createDelay(2); this.echo.delayTime.value = 0.55;
      const fb = this.ctx.createGain(); fb.gain.value = 0.38;
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1600;
      this.echo.connect(lp); lp.connect(fb); fb.connect(this.echo); lp.connect(this.master);
      this.noiseBuf = this.makeNoise();
      this.startAmbience();
    }
    this.ctx.resume?.();
    this.master.gain.setTargetAtTime(0.8, this.ctx.currentTime, 0.3);
    this.on = true;
    return true;
  }
  disable() {
    if (!this.ctx) return;
    this.on = false;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
  }
  resume() { if (this.on) this.ctx?.resume?.(); }
  close() { try { this.ctx?.close(); } catch (e) { /* already closed */ } }

  makeNoise() {
    const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } // brown-ish
    return buf;
  }
  noise(dur, freq, q = 1, type = 'lowpass') {
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const gn = this.ctx.createGain(); gn.gain.value = 0;
    s.connect(f); f.connect(gn);
    s.start(); s.stop(this.ctx.currentTime + dur + 0.1);
    return { s, f, gn };
  }
  tone(type, freq, t0, dur, vol, dest = this.master) {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const gn = this.ctx.createGain();
    gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(gn); gn.connect(dest); o.start(t0); o.stop(t0 + dur + 0.05);
    return o;
  }

  startAmbience() {
    const c = this.ctx;
    // Engine hum: two low saws through a lowpass. Pitch follows the telegraph.
    this.hum = [];
    const humGain = c.createGain(); humGain.gain.value = 0.05;
    const humLp = c.createBiquadFilter(); humLp.type = 'lowpass'; humLp.frequency.value = 140;
    humLp.connect(humGain); humGain.connect(this.master);
    for (const f of [41, 61.5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(humLp); o.start(); this.hum.push(o); }
    this.humGain = humGain;
    // Water rushing past the hull.
    const water = c.createBufferSource(); water.buffer = this.noiseBuf; water.loop = true;
    const wf = c.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 320;
    const wg = c.createGain(); wg.gain.value = 0.05;
    water.connect(wf); wf.connect(wg); wg.connect(this.master); water.start();
    this.water = { f: wf, g: wg };
    this.scheduleCreak();
  }
  setSpeed(v) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.hum[0].frequency.setTargetAtTime(41 + v * 7, t, 1.2);
    this.hum[1].frequency.setTargetAtTime(61.5 + v * 10, t, 1.2);
    this.humGain.gain.setTargetAtTime(0.04 + v * 0.012, t, 1);
    this.water.f.frequency.setTargetAtTime(320 + v * 160, t, 1.5);
    this.water.g.gain.setTargetAtTime(0.05 + v * 0.02, t, 1.5);
  }
  scheduleCreak() {
    this.creakTimer = setTimeout(() => { if (this.on) this.creak(); this.scheduleCreak(); }, rnd(9000, 22000));
  }
  creak() {
    const t = this.ctx.currentTime, dur = rnd(0.8, 1.8);
    const { f, gn } = this.noise(dur, rnd(180, 320), 18, 'bandpass');
    f.frequency.setValueAtTime(rnd(160, 260), t); f.frequency.linearRampToValueAtTime(rnd(260, 420), t + dur);
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.5, t + dur * 0.3); gn.gain.linearRampToValueAtTime(0, t + dur);
    gn.connect(this.master);
  }

  ping() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    for (const [dest, v] of [[this.master, 0.32], [this.echo, 0.25]]) {
      const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(1480, t); o.frequency.exponentialRampToValueAtTime(1420, t + 1.6);
      const gn = this.ctx.createGain();
      gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(v, t + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
      o.connect(gn); gn.connect(dest); o.start(t); o.stop(t + 1.9);
    }
    // The return, quieter and a bit lower, a second later.
    this.tone('sine', 1395, t + 1.15, 1.1, 0.08, this.echo);
  }
  launch() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.5);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.8);
    const hiss = this.noise(2.4, 900, 0.7, 'bandpass');
    hiss.gn.gain.setValueAtTime(0, t); hiss.gn.gain.linearRampToValueAtTime(0.7, t + 0.08); hiss.gn.gain.exponentialRampToValueAtTime(0.001, t + 2.4);
    hiss.f.frequency.setValueAtTime(1400, t); hiss.f.frequency.exponentialRampToValueAtTime(300, t + 2.4);
    hiss.gn.connect(this.master);
    for (let i = 0; i < 14; i++) this.tone('sine', rnd(500, 1300), t + 0.1 + i * rnd(0.03, 0.08), 0.08, 0.05);
  }
  boom(delay = 0) {
    if (!this.on) return;
    const t = this.ctx.currentTime + delay;
    const n = this.noise(3.5, 180, 0.8);
    n.gn.gain.setValueAtTime(0, t); n.gn.gain.linearRampToValueAtTime(1.6, t + 0.05); n.gn.gain.exponentialRampToValueAtTime(0.001, t + 3.4);
    n.f.frequency.setValueAtTime(400, t); n.f.frequency.exponentialRampToValueAtTime(60, t + 3);
    n.gn.connect(this.master); n.gn.connect(this.echo);
    const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(55, t); o.frequency.exponentialRampToValueAtTime(25, t + 2);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 2.3);
  }
  klaxon() {
    if (!this.on) return;
    const t0 = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = t0 + i * 1.05;
      const o = this.ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(240, t); o.frequency.linearRampToValueAtTime(420, t + 0.25); o.frequency.setValueAtTime(420, t + 0.7);
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.05);
      g.gain.setValueAtTime(0.22, t + 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      o.connect(f); f.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.9);
    }
  }
  bell(times) {
    if (!this.on) return;
    const t0 = this.ctx.currentTime;
    for (let i = 0; i < times; i++) {
      const t = t0 + i * 0.32;
      this.tone('sine', 1760, t, 1.2, 0.18); this.tone('sine', 2640, t, 0.7, 0.06); this.tone('sine', 4410, t, 0.3, 0.03);
    }
  }
  clunk(freq = 140) {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    const n = this.noise(0.25, freq * 6, 2, 'bandpass');
    n.gn.gain.setValueAtTime(0.9, t); n.gn.gain.exponentialRampToValueAtTime(0.001, t + 0.2); n.gn.connect(this.master);
    this.tone('square', freq, t, 0.12, 0.08);
  }
  fanfare(big = false) {
    if (!this.on) return;
    const t = this.ctx.currentTime + 0.02;
    const notes = big ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880];
    notes.forEach((f, i) => this.tone('triangle', f, t + i * 0.11, big ? 0.9 : 0.6, 0.12));
  }
  clink() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    this.tone('sine', 2350, t, 0.5, 0.06); this.tone('sine', 3720, t, 0.3, 0.025);
  }
  rustle() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    const n = this.noise(0.45, 3200, 0.6, 'highpass');
    n.gn.gain.setValueAtTime(0, t); n.gn.gain.linearRampToValueAtTime(0.25, t + 0.06); n.gn.gain.linearRampToValueAtTime(0.08, t + 0.2); n.gn.gain.linearRampToValueAtTime(0, t + 0.45);
    n.gn.connect(this.master);
  }
  hatch() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    const n = this.noise(1, 260, 14, 'bandpass');
    n.f.frequency.setValueAtTime(220, t); n.f.frequency.linearRampToValueAtTime(480, t + 0.6);
    n.gn.gain.setValueAtTime(0, t); n.gn.gain.linearRampToValueAtTime(0.6, t + 0.15); n.gn.gain.linearRampToValueAtTime(0, t + 0.6);
    n.gn.connect(this.master);
    setTimeout(() => this.clunk(90), 550);
  }
  whale() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    for (const [st, f0, f1, dur] of [[0, 140, 260, 2.4], [2.6, 300, 180, 2.2], [5.2, 120, 220, 3]]) {
      const o = this.ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f0, t + st); o.frequency.exponentialRampToValueAtTime(f1, t + st + dur);
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t + st);
      g.gain.exponentialRampToValueAtTime(0.06, t + st + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + st + dur);
      o.connect(g); g.connect(this.echo); g.connect(this.master); o.start(t + st); o.stop(t + st + dur + 0.1);
    }
  }
  // A few bars of a famous old organ toccata, then a big D minor chord. Returns seconds.
  organ() {
    if (!this.on) return 0;
    const t0 = this.ctx.currentTime + 0.05;
    const hz = n => 440 * Math.pow(2, (n - 69) / 12);
    const out = this.ctx.createGain(); out.gain.value = 0.16;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
    out.connect(lp); lp.connect(this.master); lp.connect(this.echo);
    const pipe = (midi, t, dur) => {
      for (const [mult, type, v] of [[1, 'square', 0.35], [0.5, 'sine', 0.6], [2, 'sine', 0.25], [3, 'sine', 0.1]]) {
        const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = hz(midi) * mult;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.04);
        g.gain.setValueAtTime(v, t + dur - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.2);
      }
    };
    // A G A ... G F E D C# D, twice (an octave down the second time), then the chord.
    const phrase = [[81, 0.14], [79, 0.14], [81, 0.9], [79, 0.12], [77, 0.12], [76, 0.12], [74, 0.12], [73, 0.45], [74, 1.0]];
    let t = t0;
    for (const oct of [0, -12]) {
      for (const [n, d] of phrase) { pipe(n + oct, t, d); t += d; }
      t += 0.35;
    }
    for (const n of [38, 50, 53, 57, 62, 65]) pipe(n, t, 2.6);
    return t - t0 + 2.8;
  }
}

/* -------------------------------------------------------------------------
   Main
   ------------------------------------------------------------------------- */
export function startSub({ root, notes = [], from = '', chart, gazetteVideo = '' }) {
  // The newest things planted in garden.json, for the Gazette's "also in this edition".
  const latest = notes.filter(n => !n.draft).slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 3);
  const ac = new AbortController();
  const on = (el, ev, fn, opt = {}) => el.addEventListener(ev, fn, { ...opt, signal: ac.signal });
  const touchFirst = matchMedia('(pointer: coarse)').matches;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const audio = new SubAudio();
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  root.innerHTML = `
    <canvas class="sub-canvas" aria-label="3D submarine control room. A big round window looks out over the ocean floor. The captain's table in the middle holds a newspaper with a video from the captain, a submarine in a bottle and the captain's log. Hatches lead to the arcade and the tavern, and a ladder goes up to /now."></canvas>
    <div class="sub-hud">
      <div class="sub-top">
        <button type="button" class="sub-btn" data-act="chart" title="Every note, game and tool (C)">&#128506; Chart${touchFirst ? '' : ' <kbd>C</kbd>'}</button>
        <span class="sub-title">${SUB_NAME}</span>
        <button type="button" class="sub-btn" data-act="sound" aria-pressed="false">&#128263; Sound off</button>
      </div>
      <div class="sub-help">${touchFirst
        ? 'Left thumb to walk &middot; right thumb to look &middot; tap things to use them'
        : 'WASD to walk &middot; mouse to look &middot; click or E to use &middot; <b>J</b> opens your quest log &middot; Esc frees the mouse'}</div>
      <div class="sub-actions">
        <button type="button" class="sub-btn" data-act="ping" title="Sonar ping (P)">&#128225; Ping${touchFirst ? '' : ' <kbd>P</kbd>'}</button>
        <button type="button" class="sub-btn sub-fire" data-act="fire" title="Fire a torpedo (F)">&#128165; Fire${touchFirst ? '' : ' <kbd>F</kbd>'}</button>
      </div>
      <button type="button" class="sub-quest" data-act="log" title="Quest log (J)">
        <span class="sub-quest-kicker"></span>
        <span class="sub-quest-title"></span>
        <span class="sub-quest-how"></span>
        <span class="sub-quest-rank"><span class="sub-quest-name"></span><span class="sub-quest-bar"><i></i></span><span class="sub-quest-xp"></span></span>
      </button>
      <div class="sub-toast" hidden role="status"></div>
      <div class="sub-log" hidden role="dialog" aria-modal="true" aria-labelledby="sub-log-head"><article class="sub-log-sheet"></article></div>
      <div class="sub-hint" hidden></div>
      <div class="sub-crosshair" hidden></div>
      <div class="sub-resume" hidden><b>Click to come aboard</b><span>WASD to walk &middot; mouse to look &middot; the Chart button lists every note</span></div>
      <div class="sub-stick" hidden><div class="sub-knob"></div></div>
      <div class="sub-paper" hidden role="dialog" aria-modal="true" aria-labelledby="sub-paper-head">
        <article class="sub-paper-sheet">
          <p class="sub-paper-mast">The Junpei Gazette</p>
          <p class="sub-paper-date">Printed aboard the ${SUB_NAME} &middot; somewhere on the ocean floor &middot; one penny</p>
          <h2 id="sub-paper-head">Captain explains what we&rsquo;re about</h2>
          <div class="sub-paper-video"></div>
          <p class="sub-paper-lede">What this place is, what we&rsquo;re building down here, and why the front door is a submarine. Straight from the captain.</p>
          ${latest.length ? `<section class="sub-paper-also"><h3>Also in this edition</h3><ul>${latest.map(n => `<li><a href="${esc(n.essay ? `/archive/read/?e=${encodeURIComponent(n.essay)}&from=/archive/` : n.href)}">${esc(n.title)}</a> <span>${n.essay ? 'in the library' : (n.tags || []).includes('game') ? 'in the arcade' : (n.tags || []).includes('tool') ? 'a new tool' : 'a note'}</span></li>`).join('')}</ul></section>` : ''}
          <button type="button" class="sub-btn" data-act="closepaper">Fold it up &amp; go back aboard</button>
        </article>
      </div>
      <nav class="sub-sr" aria-label="Hatches and notes">
        <a href="/archive/games/">Hatch to the arcade</a>
        <a href="/archive/japan/">Hatch to Nihon</a>
        <a href="/archive/library/">Hatch to the library</a>
        <a href="/archive/media/">Hatch to the tavern</a>
        <a href="/archive/now/">Ladder up to /now</a>
        <button type="button" data-act="paper">Read the Junpei Gazette (a video from the captain)</button>
        ${notes.filter(n => !n.draft || n.essay).map(n => `<a href="${esc(n.href)}">${esc(n.title)}</a>`).join('')}
      </nav>
    </div>`;
  const $ = s => root.querySelector(s);
  const cv = $('.sub-canvas'), hint = $('.sub-hint'), help = $('.sub-help');
  const crosshair = $('.sub-crosshair'), resumeEl = $('.sub-resume');
  const stickEl = $('.sub-stick'), knob = $('.sub-knob'), soundBtn = $('[data-act="sound"]');
  later(() => help.classList.add('fade'), 8000);

  /* ---- Renderer ---- */
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !touchFirst, powerPreference: 'high-performance' });
  } catch (err) {
    // No 3D here: the chart (a plain list of everything) becomes the page.
    root.innerHTML = '';
    chart?.open({ plain: true });
    return () => { ac.abort(); };
  }
  const pixelRatio = Math.min(devicePixelRatio, touchFirst ? 1.5 : 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true;

  const WATER = 0x03222e;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(WATER);
  scene.fog = new THREE.FogExp2(WATER, 0.036);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environment = envTex;
  scene.environmentIntensity = 0.45;
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 140);

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(pixelRatio);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.38, 0.4, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* ---- Materials ---- */
  const tex = { hull: hullTexture(), deck: deckTexture(), sand: sandTexture(), glow: glowTexture(), ray: rayTexture() };
  const clip = [new THREE.Plane(new THREE.Vector3(0, 0, -1), CLIP_Z)]; // keeps z < CLIP_Z
  const M = {
    hull: new THREE.MeshStandardMaterial({ map: tex.hull, roughness: 0.55, metalness: 0.45 }),
    deck: new THREE.MeshStandardMaterial({ map: tex.deck, roughness: 0.5, metalness: 0.6 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc8963e, metalness: 0.95, roughness: 0.28 }),
    copper: new THREE.MeshStandardMaterial({ color: 0xb06a3a, metalness: 0.9, roughness: 0.35 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x23302f, metalness: 0.75, roughness: 0.45 }),
    black: new THREE.MeshStandardMaterial({ color: 0x0d1212, metalness: 0.4, roughness: 0.6 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x4a2a16, roughness: 0.55 }),
    red: new THREE.MeshStandardMaterial({ color: 0xc8231a, emissive: 0x7a0a05, emissiveIntensity: 0.6, roughness: 0.35 }),
    bulb: new THREE.MeshBasicMaterial({ color: 0xffcf86, toneMapped: false }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.08, roughness: 0.05, metalness: 0, depthWrite: false, side: THREE.DoubleSide }),
    sand: new THREE.MeshStandardMaterial({ map: tex.sand, color: 0x9ab0a0, roughness: 0.95, clippingPlanes: clip, envMapIntensity: 0.15 }),
    rock: new THREE.MeshStandardMaterial({ color: 0x4b5552, roughness: 0.9, flatShading: true, clippingPlanes: clip, envMapIntensity: 0.15 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x7f7c6c, roughness: 0.85, clippingPlanes: clip, envMapIntensity: 0.15 }),
  };
  const disposables = Object.values(tex);
  disposables.push(envTex);

  /* ---- Helpers ---- */
  const obstacles = [];
  const block = (minX, maxX, minZ, maxZ) => obstacles.push({ minX, maxX, minZ, maxZ });
  function addBox(w, h, d, mat, x, y, z, parent = scene) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m;
  }
  function addCyl(rt, rb, h, mat, x, y, z, parent = scene, seg = 20) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z); parent.add(m); return m;
  }
  function addPlane(w, h, mat, x, y, z, ry = 0, parent = scene) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return m;
  }
  // UVs in metres, so one hull texture tiles the same on every surface.
  function metreUV(geo, sx, sy) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
    return geo;
  }
  // Everything under obj answers to the same "use" target.
  function tag(obj, data) { obj.traverse(o => { o.userData.hit = data; }); targets.push(obj); return obj; }
  const targets = [];
  function wheel(r, tube, mat, spokes = 4) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 28), mat));
    for (let i = 0; i < spokes; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(r * 2, tube * 1.2, tube * 1.2), mat);
      s.rotation.z = (i / spokes) * Math.PI; g.add(s);
    }
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(tube * 2.2, tube * 2.2, tube * 3, 12).rotateX(Math.PI / 2), mat));
    return g;
  }

  /* ---- Shell: deck, walls, arched ceiling ---- */
  const W = ROOM.maxX - ROOM.minX, D = ROOM.maxZ - ROOM.minZ;
  const deck = new THREE.Mesh(metreUV(new THREE.PlaneGeometry(W, D), W, D), M.deck);
  deck.rotation.x = -Math.PI / 2; scene.add(deck);
  for (const sx of [-1, 1]) {
    const wall = new THREE.Mesh(metreUV(new THREE.PlaneGeometry(D, ROOM.wallH), D, ROOM.wallH), M.hull);
    wall.rotation.y = -sx * Math.PI / 2; wall.position.set(sx * ROOM.maxX, ROOM.wallH / 2, 0); scene.add(wall);
  }
  {
    const geo = new THREE.PlaneGeometry(W, D, 40, 1);
    geo.rotateX(Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, ceilY(p.getX(i)));
    geo.computeVertexNormals();
    metreUV(geo, W + 0.6, D);
    scene.add(new THREE.Mesh(geo, M.hull));
  }
  function endWallShape() {
    const s = new THREE.Shape();
    s.moveTo(ROOM.minX, 0); s.lineTo(ROOM.maxX, 0); s.lineTo(ROOM.maxX, ROOM.wallH);
    for (let i = 1; i <= 40; i++) { const x = ROOM.maxX - (i / 40) * W; s.lineTo(x, ceilY(x)); }
    s.lineTo(ROOM.minX, 0);
    return s;
  }
  {
    const north = endWallShape();
    const hole = new THREE.Path(); hole.absarc(0, WIN.y, WIN.r, 0, Math.PI * 2, true);
    north.holes.push(hole);
    const nGeo = metreUV(new THREE.ShapeGeometry(north, 64), 1, 1);
    const nWall = new THREE.Mesh(nGeo, M.hull); nWall.position.z = ROOM.minZ; scene.add(nWall);
    const sWall = new THREE.Mesh(metreUV(new THREE.ShapeGeometry(endWallShape(), 8), 1, 1), M.hull);
    sWall.rotation.y = Math.PI; sWall.position.z = ROOM.maxZ; scene.add(sWall);
  }
  // Arched ribs across the ceiling and down the walls, every two metres.
  {
    const pts = [new THREE.Vector3(ROOM.minX + 0.04, 0, 0), new THREE.Vector3(ROOM.minX + 0.04, ROOM.wallH, 0)];
    for (let i = 0; i <= 24; i++) { const x = ROOM.minX + 0.06 + (i / 24) * (W - 0.12); pts.push(new THREE.Vector3(x, ceilY(x) - 0.05, 0)); }
    pts.push(new THREE.Vector3(ROOM.maxX - 0.04, ROOM.wallH, 0), new THREE.Vector3(ROOM.maxX - 0.04, 0, 0));
    const ribGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), 80, 0.07, 6);
    for (let z = ROOM.minZ + 1; z < ROOM.maxZ; z += 2) { const r = new THREE.Mesh(ribGeo, M.iron); r.position.z = z; scene.add(r); }
    // Brass trim where wall meets ceiling, and a kick rail along the deck.
    for (const sx of [-1, 1]) {
      addBox(0.06, 0.08, D, M.brass, sx * (ROOM.maxX - 0.04), ROOM.wallH, 0);
      addBox(0.05, 0.12, D, M.iron, sx * (ROOM.maxX - 0.03), 0.06, 0);
    }
  }
  // Pipes: two runs down the ceiling, two along each wall.
  {
    const run = (r, mat, x, y) => { const p = addCyl(r, r, D, mat, x, y, 0, scene, 12); p.rotation.x = Math.PI / 2; return p; };
    run(0.06, M.copper, -1.9, ceilY(1.9) - 0.15); run(0.045, M.brass, -1.65, ceilY(1.65) - 0.12);
    run(0.07, M.iron, 2.1, ceilY(2.1) - 0.16);
    for (const sx of [-1, 1]) {
      run(0.045, M.copper, sx * (ROOM.maxX - 0.12), 2.5); run(0.032, M.brass, sx * (ROOM.maxX - 0.1), 2.42);
      for (let z = ROOM.minZ + 0.5; z < ROOM.maxZ; z += 1.5) addBox(0.12, 0.04, 0.06, M.iron, sx * (ROOM.maxX - 0.08), 2.56, z);
    }
  }

  /* ---- Lights ---- */
  const hemi = new THREE.HemisphereLight(0x5fa8b8, 0x10201c, 0.7);
  scene.add(hemi);
  const lamps = [];
  for (const z of [-3.2, 0.6, 3.8]) {
    const y = ceilY(0) - 0.35;
    addCyl(0.015, 0.015, 0.25, M.iron, 0, y + 0.2, z, scene, 6);
    const cage = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc8963e, metalness: 0.9, roughness: 0.3, wireframe: true }));
    cage.position.set(0, y, z); scene.add(cage);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), M.bulb.clone()); bulb.position.set(0, y, z); scene.add(bulb);
    const l = new THREE.PointLight(0xffb866, 9, 9, 1.4); l.position.set(0, y - 0.1, z); scene.add(l);
    lamps.push({ light: l, bulb });
  }
  // Blue light spilling in through the window.
  const windowGlow = new THREE.PointLight(0x5ad6ff, 2, 9, 1.4); windowGlow.position.set(0, WIN.y, ROOM.minZ + 2.2); scene.add(windowGlow);

  /* ---- The great window ---- */
  {
    const glass = new THREE.Mesh(new THREE.CircleGeometry(WIN.r, 64), M.glass);
    glass.position.set(0, WIN.y, ROOM.minZ - 0.02); scene.add(glass);
    const frame = new THREE.Mesh(new THREE.TorusGeometry(WIN.r + 0.03, 0.11, 14, 72), M.brass);
    frame.position.set(0, WIN.y, ROOM.minZ + 0.02); scene.add(frame);
    const outer = new THREE.Mesh(new THREE.TorusGeometry(WIN.r + 0.3, 0.05, 10, 72), M.brass);
    outer.position.set(0, WIN.y, ROOM.minZ + 0.02); scene.add(outer);
    // Bolts between the two rings.
    const bolt = new THREE.CylinderGeometry(0.035, 0.035, 0.05, 10).rotateX(Math.PI / 2);
    const bolts = new THREE.InstancedMesh(bolt, M.brass, 36);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      bolts.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * (WIN.r + 0.18), WIN.y + Math.sin(a) * (WIN.r + 0.18), ROOM.minZ + 0.03));
    }
    scene.add(bolts);
    // Two thin brass bars across the glass, like the old salon windows.
    for (const a of [0, Math.PI / 2]) {
      const bar = addBox(WIN.r * 2, 0.025, 0.025, M.brass, 0, WIN.y, ROOM.minZ + 0.01);
      bar.rotation.z = a;
    }
    const plaque = addPlane(1.7, 0.21, new THREE.MeshStandardMaterial({ map: plaqueTexture('MOBILIS IN MOBILI'), metalness: 0.6, roughness: 0.4 }), 0, WIN.y + WIN.r + 0.47, ROOM.minZ + 0.02);
    plaque.userData.plaque = true;
  }

  /* ---- The captain's table, with a few knick-knacks ---- */
  const TABLE = { x: 0, z: 0.6, y: 0.78, w: 1.9, d: 1.1 };
  const knick = {};
  {
    const top = TABLE.y;
    addBox(TABLE.w, 0.06, TABLE.d, M.wood, TABLE.x, top - 0.03, TABLE.z);
    addBox(TABLE.w - 0.24, 0.005, TABLE.d - 0.24, new THREE.MeshStandardMaterial({ color: 0x1f4a32, roughness: 0.85 }), TABLE.x, top + 0.002, TABLE.z);
    for (const [w, d, x, z] of [[TABLE.w + 0.02, 0.03, 0, TABLE.d / 2], [TABLE.w + 0.02, 0.03, 0, -TABLE.d / 2], [0.03, TABLE.d, TABLE.w / 2, 0], [0.03, TABLE.d, -TABLE.w / 2, 0]]) {
      addBox(w, 0.035, d, M.brass, TABLE.x + x, top - 0.045, TABLE.z + z);
    }
    addBox(TABLE.w - 0.2, 0.12, TABLE.d - 0.2, M.wood, TABLE.x, top - 0.12, TABLE.z); // apron
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const lx = TABLE.x + sx * (TABLE.w / 2 - 0.12), lz = TABLE.z + sz * (TABLE.d / 2 - 0.12);
      addCyl(0.04, 0.03, top - 0.06, M.wood, lx, (top - 0.06) / 2, lz, scene, 10);
      addCyl(0.055, 0.055, 0.08, M.wood, lx, top * 0.35, lz, scene, 10);
      addCyl(0.035, 0.035, 0.03, M.brass, lx, 0.015, lz, scene, 10);
    }
    block(TABLE.x - TABLE.w / 2 - 0.05, TABLE.x + TABLE.w / 2 + 0.05, TABLE.z - TABLE.d / 2 - 0.05, TABLE.z + TABLE.d / 2 + 0.05);

    // The Junpei Gazette, with a video in it.
    const paper = new THREE.Group(); paper.position.set(-0.28, top + 0.008, TABLE.z + 0.26); paper.rotation.y = 0.12; scene.add(paper);
    const under = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshStandardMaterial({ color: 0xb8b09c, roughness: 0.95 }));
    under.rotation.set(-Math.PI / 2, 0, 0.18); under.position.set(0.04, -0.003, -0.03); paper.add(under);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshStandardMaterial({ map: newspaperTexture(), color: 0xc9c0a8, roughness: 0.95 }));
    front.rotation.x = -Math.PI / 2; paper.add(front);
    tag(paper, { id: 'paper', paper: true });
    knick.paper = paper;

    // A little USS Junpei in a bottle, on a wooden cradle.
    const bottle = new THREE.Group(); bottle.position.set(0.42, top + 0.12, TABLE.z - 0.05); bottle.rotation.y = -0.35; scene.add(bottle);
    for (const x of [-0.11, 0.11]) addBox(0.04, 0.06, 0.16, M.wood, x, -0.085, 0, bottle);
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xbfe8d0, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.3, 24, 1, true), glassMat); body.rotation.z = Math.PI / 2; bottle.add(body);
    const butt = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), glassMat); butt.rotation.y = -Math.PI / 2; butt.position.x = -0.15; bottle.add(butt);
    const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.075, 0.07, 24, 1, true), glassMat); shoulder.rotation.z = -Math.PI / 2; shoulder.position.x = 0.185; bottle.add(shoulder);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.07, 16, 1, true), glassMat); neck.rotation.z = Math.PI / 2; neck.position.x = 0.255; bottle.add(neck);
    const cork = addCyl(0.024, 0.021, 0.04, new THREE.MeshStandardMaterial({ color: 0x9a7650, roughness: 0.95 }), 0.3, 0, 0, bottle, 12); cork.rotation.z = Math.PI / 2;
    const putty = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.26, 20, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0x2a6f9a, roughness: 0.6 }));
    putty.rotation.set(0, 0, Math.PI / 2); putty.rotation.x = Math.PI / 2; putty.position.set(0, -0.035, 0); putty.scale.set(1, 1, 0.45); bottle.add(putty);
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x2e3a3c, metalness: 0.5, roughness: 0.4 });
    const mini = new THREE.Group(); mini.position.set(-0.01, -0.012, 0); bottle.add(mini);
    const miniHull = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.15, 6, 12), hullMat); miniHull.rotation.z = Math.PI / 2; mini.add(miniHull);
    addBox(0.04, 0.03, 0.012, hullMat, 0.02, 0.03, 0, mini); // sail
    addBox(0.016, 0.002, 0.04, hullMat, 0.025, 0.035, 0, mini); // fairwater planes
    addBox(0.004, 0.03, 0.004, M.brass, 0.015, 0.058, 0, mini); // periscope
    const tailFin = addBox(0.02, 0.03, 0.002, hullMat, -0.095, 0, 0, mini); void tailFin;
    knick.bottle = bottle;
    tag(bottle, { id: 'bottle', bottle: true });

    // The captain's log: opens the chart of every note.
    const book = new THREE.Group(); book.position.set(-0.66, top + 0.012, TABLE.z - 0.08); book.rotation.y = 0.3; scene.add(book);
    addBox(0.44, 0.02, 0.3, new THREE.MeshStandardMaterial({ color: 0x5a1a14, roughness: 0.6 }), 0, 0, 0, book);
    const logTex = logbookTexture();
    for (const side of [-1, 1]) {
      const page = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.28), new THREE.MeshStandardMaterial({ map: logTex, color: 0xd0c6aa, roughness: 0.95 }));
      page.rotation.set(-Math.PI / 2, side * 0.08, 0); page.position.set(side * 0.105, 0.018, 0);
      page.material.map = logTex.clone(); page.material.map.needsUpdate = true;
      page.material.map.repeat.set(0.5, 1); page.material.map.offset.set(side < 0 ? 0 : 0.5, 0);
      book.add(page);
    }
    addBox(0.005, 0.003, 0.26, new THREE.MeshStandardMaterial({ color: 0x9b2a1a }), 0.02, 0.03, 0.02, book); // ribbon
    tag(book, { id: 'logbook', logbook: true });
    knick.book = book;

    // Brass compass.
    const compass = new THREE.Group(); compass.position.set(-0.3, top, TABLE.z - 0.3); scene.add(compass);
    addCyl(0.075, 0.08, 0.035, M.brass, 0, 0.0175, 0, compass, 28);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.066, 28), new THREE.MeshStandardMaterial({ map: compassTexture(), roughness: 0.6 }));
    face.rotation.x = -Math.PI / 2; face.position.y = 0.036; compass.add(face);
    const needle = new THREE.Group(); needle.position.y = 0.04; compass.add(needle);
    addBox(0.008, 0.003, 0.1, new THREE.MeshStandardMaterial({ color: 0x9b2a1a }), 0, 0, -0.025, needle);
    addBox(0.008, 0.003, 0.05, M.black, 0, 0, 0.025, needle);
    const glassTop = new THREE.Mesh(new THREE.CircleGeometry(0.068, 28), glassMat); glassTop.rotation.x = -Math.PI / 2; glassTop.position.y = 0.045; compass.add(glassTop);
    knick.needle = needle;
    tag(compass, { id: 'compass', compass: true });

    // Oil lamp with a real (small) flame of light.
    const lamp = new THREE.Group(); lamp.position.set(0.05, top, TABLE.z - 0.38); scene.add(lamp);
    addCyl(0.06, 0.075, 0.03, M.brass, 0, 0.015, 0, lamp, 20);
    addCyl(0.055, 0.04, 0.08, M.brass, 0, 0.07, 0, lamp, 20);
    const chimney = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.55, toneMapped: false }));
    chimney.scale.set(1, 1.6, 1); chimney.position.y = 0.17; lamp.add(chimney);
    addCyl(0.025, 0.035, 0.08, glassMat, 0, 0.27, 0, lamp, 14);
    const lampLight = new THREE.PointLight(0xffb060, 0.7, 2.2, 2); lampLight.position.y = 0.2; lamp.add(lampLight);
    knick.lamp = { chimney, light: lampLight, on: true };
    tag(lamp, { id: 'lamp', lamp: true });

    // Coffee, gone cold.
    const mug = new THREE.Group(); mug.position.set(0.72, top, TABLE.z + 0.3); scene.add(mug);
    addCyl(0.04, 0.036, 0.09, new THREE.MeshStandardMaterial({ color: 0xe9e4d8, roughness: 0.4 }), 0, 0.045, 0, mug, 18);
    addCyl(0.036, 0.036, 0.002, new THREE.MeshStandardMaterial({ color: 0x2a160a, roughness: 0.1 }), 0, 0.08, 0, mug, 18);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.007, 6, 14, Math.PI), new THREE.MeshStandardMaterial({ color: 0xe9e4d8, roughness: 0.4 }));
    handle.rotation.z = -Math.PI / 2; handle.position.set(0.04, 0.045, 0); mug.add(handle);
    tag(mug, { id: 'mug', mug: true });

    // Spyglass.
    const spy = new THREE.Group(); spy.position.set(0.2, top + 0.03, TABLE.z + 0.36); spy.rotation.y = 0.5; scene.add(spy);
    for (const [r, len, x] of [[0.028, 0.16, -0.1], [0.023, 0.14, 0.04], [0.018, 0.12, 0.16]]) {
      const c = addCyl(r, r, len, M.brass, x, 0, 0, spy, 14); c.rotation.z = Math.PI / 2;
    }
    const leather = addCyl(0.03, 0.03, 0.08, new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.8 }), -0.12, 0, 0, spy, 14); leather.rotation.z = Math.PI / 2;
    tag(spy, { id: 'spyglass', spyglass: true });
  }

  /* ---- Hatches: arcade and Nihon (west), tavern and library (east) ---- */
  const hatches = [];
  function hatch({ side, z, label, name, href, signText, signColor, signFont }) {
    const g = new THREE.Group();
    g.position.set(side * (ROOM.maxX - 0.01), 0, z);
    g.rotation.y = -side * Math.PI / 2;
    scene.add(g);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.075, 10, 48), M.brass);
    ring.scale.set(0.56, 0.98, 1); ring.position.set(0, 1.08, 0.04); g.add(ring);
    const door = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ map: hatchTexture(label), metalness: 0.5, roughness: 0.5 }));
    door.scale.set(0.52, 0.94, 1); door.position.set(0, 1.08, 0.03); g.add(door);
    const wh = wheel(0.2, 0.022, M.brass, 3); wh.position.set(0, 1.08, 0.1); g.add(wh);
    for (const y of [0.45, 1.8]) addBox(0.12, 0.06, 0.06, M.iron, 0.5, y, 0.05, g); // hinges
    const sign = addPlane(1.05, 0.2, new THREE.MeshBasicMaterial({ map: signTexture(signText, { color: signColor, font: signFont }), toneMapped: false }), 0, 2.26, 0.05, 0, g);
    const data = { id: 'hatch-' + label, hatch: true, label, href, wheel: wh, place: name || 'the ' + label.toLowerCase(), pos: { x: side * (ROOM.maxX - 0.45), z } };
    tag(g, data);
    hatches.push(data);
    void sign;
    return data;
  }
  hatch({ side: -1, z: 0, label: 'ARCADE', href: '/archive/games/', signText: 'ARCADE', signColor: '#ff3ec8', signFont: `bold 120px ${MONO}` });
  hatch({ side: -1, z: 2, label: 'NIHON', name: 'Nihon', href: '/archive/japan/', signText: '日本 NIHON', signColor: '#ff7a4a', signFont: `bold 104px ${SERIF}` });
  hatch({ side: 1, z: 0, label: 'TAVERN', href: '/archive/media/', signText: 'THE SQUEEZEBOX', signColor: '#f4d26b', signFont: `bold 96px ${SERIF}` });
  hatch({ side: 1, z: 2, label: 'LIBRARY', name: 'the library', href: '/archive/library/', signText: 'THE LIBRARY', signColor: '#9fd8ff', signFont: `bold 100px ${SERIF}` });

  /* ---- Ladder up to the garden (south-east) ---- */
  {
    const lx = 2.7, lz = ROOM.maxZ - 0.32;
    const top = ceilY(lx) - 0.06;
    for (const dx of [-0.24, 0.24]) addCyl(0.025, 0.025, top, M.brass, lx + dx, top / 2, lz, scene, 8);
    for (let y = 0.3; y < top - 0.1; y += 0.3) { const r = addCyl(0.018, 0.018, 0.48, M.brass, lx, y, lz, scene, 6); r.rotation.z = Math.PI / 2; }
    const hatchDisc = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), new THREE.MeshStandardMaterial({ map: hatchTexture('TOPSIDE'), metalness: 0.5, roughness: 0.5 }));
    hatchDisc.rotation.x = Math.PI / 2; hatchDisc.position.set(lx, top - 0.03, lz - 0.25); scene.add(hatchDisc);
    const ladRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 8, 32), M.brass);
    ladRing.rotation.x = Math.PI / 2; ladRing.position.set(lx, top - 0.04, lz - 0.25); scene.add(ladRing);
    const sign = addPlane(1.1, 0.22, new THREE.MeshBasicMaterial({ map: signTexture('TOPSIDE', { color: '#9dff3a', sub: 'up the ladder to /now' }), toneMapped: false }), lx - 1.05, 2.15, ROOM.maxZ - 0.03, Math.PI);
    const g = new THREE.Group(); scene.add(g);
    // An invisible box around the ladder to aim at.
    const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.7, top, 0.4), new THREE.MeshBasicMaterial({ visible: false }));
    proxy.position.set(lx, top / 2, lz); g.add(proxy);
    tag(g, { id: 'ladder', ladder: true, href: '/archive/now/' });
    tag(sign, { id: 'ladder', ladder: true, href: '/archive/now/' });
    block(lx - 0.35, lx + 0.35, lz - 0.25, ROOM.maxZ);
  }

  /* ---- Quest markers: a gold diamond over whatever the current quest wants ---- */
  const markerMat = new THREE.MeshBasicMaterial({ color: 0xffc94a, toneMapped: false });
  const markerGlowMat = new THREE.SpriteMaterial({ map: tex.glow, color: 0xffb020, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const markers = [0, 1, 2, 3, 4].map(() => {
    const g = new THREE.Group(); g.visible = false; scene.add(g);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), markerMat); gem.scale.y = 1.7; g.add(gem);
    const glow = new THREE.Sprite(markerGlowMat); glow.scale.setScalar(0.8); g.add(glow);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.05, 1, 8, 1, true), beamMat); beam.position.y = -0.6; g.add(beam);
    g.userData = { gem, beam, y: 0 };
    return g;
  });
  const MARKER_SPOTS = {
    table: () => [{ x: TABLE.x, y: 1.75, z: TABLE.z, beam: 0.9 }],
    paper: () => [{ x: knick.paper.position.x, y: TABLE.y + 0.42, z: knick.paper.position.z, beam: 0.3 }],
    logbook: () => [{ x: knick.book.position.x, y: TABLE.y + 0.42, z: knick.book.position.z, beam: 0.3 }],
    hatches: () => [...hatches.map(h => ({ x: h.pos.x, y: 1.95, z: h.pos.z, beam: 0 })), { x: 2.7, y: 2.2, z: ROOM.maxZ - 0.75, beam: 0 }],
  };
  function placeMarkers() {
    const q = Q.current('sub');
    const spots = q && MARKER_SPOTS[q.target] ? MARKER_SPOTS[q.target]() : [];
    markers.forEach((m, i) => {
      const s = spots[i];
      m.visible = !!s;
      if (!s) return;
      m.position.set(s.x, s.y, s.z); m.userData.y = s.y;
      m.userData.beam.visible = s.beam > 0;
      if (s.beam > 0) { m.userData.beam.scale.y = s.beam; m.userData.beam.position.y = -s.beam / 2 - 0.08; }
    });
  }
  placeMarkers();

  /* ---- Sonar station (front left) ---- */
  const sonarCv = canvas(256, 256), sonarG = sonarCv.getContext('2d');
  const sonarTex = texture(sonarCv); disposables.push(sonarTex);
  sonarG.fillStyle = '#021208'; sonarG.fillRect(0, 0, 256, 256);
  function console_(x, z, ry) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    addBox(1.3, 0.85, 0.62, M.iron, 0, 0.425, 0, g);
    addBox(1.36, 0.04, 0.68, M.brass, 0, 0.87, 0, g);
    const panel = addBox(1.3, 0.62, 0.08, M.black, 0, 1.18, -0.2, g);
    panel.rotation.x = -0.45;
    return { g, panel };
  }
  const sonar = console_(-3.35, ROOM.minZ + 0.72, 0.18);
  {
    const scope = new THREE.Mesh(new THREE.CircleGeometry(0.24, 48), new THREE.MeshBasicMaterial({ map: sonarTex, toneMapped: false }));
    scope.position.set(-0.18, 0, 0.045); sonar.panel.add(scope);
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.025, 8, 40), M.brass);
    bezel.position.copy(scope.position); sonar.panel.add(bezel);
    for (let i = 0; i < 3; i++) {
      const k = addCyl(0.03, 0.03, 0.03, M.brass, 0.3 + (i % 2) * 0.14, 0.12 - i * 0.1, 0.05, sonar.panel, 12); k.rotation.x = Math.PI / 2;
    }
    const btn = addCyl(0.05, 0.05, 0.04, new THREE.MeshStandardMaterial({ color: 0x2aff8a, emissive: 0x18c060, emissiveIntensity: 1.2 }), 0.37, -0.18, 0.05, sonar.panel, 16);
    btn.rotation.x = Math.PI / 2;
    const lab = addPlane(0.9, 0.12, new THREE.MeshBasicMaterial({ map: signTexture('SONAR', { color: '#2aff8a', h: 160 }), toneMapped: false }), 0, 0.42, 0.045, 0, sonar.panel);
    void lab;
    tag(sonar.g, { id: 'sonar', sonar: true });
    block(-4.1, -2.55, ROOM.minZ, ROOM.minZ + 1.15);
  }

  /* ---- Fire control (front right) ---- */
  const fireCv = canvas(256, 128), fireG = fireCv.getContext('2d');
  const fireTex = texture(fireCv); disposables.push(fireTex);
  const fireCtl = console_(3.35, ROOM.minZ + 0.72, -0.18);
  let fireButton;
  {
    const scr = addPlane(0.5, 0.25, new THREE.MeshBasicMaterial({ map: fireTex, toneMapped: false }), -0.22, 0.04, 0.045, 0, fireCtl.panel);
    void scr;
    // Big red button under a hazard-striped collar.
    const collar = addCyl(0.12, 0.12, 0.03, new THREE.MeshStandardMaterial({ color: 0xe8c81a, roughness: 0.5 }), 0.33, -0.05, 0.05, fireCtl.panel, 24);
    collar.rotation.x = Math.PI / 2;
    fireButton = addCyl(0.085, 0.09, 0.06, M.red, 0.33, -0.05, 0.08, fireCtl.panel, 24);
    fireButton.rotation.x = Math.PI / 2;
    const lab = addPlane(0.9, 0.12, new THREE.MeshBasicMaterial({ map: signTexture('TORPEDO · TUBE 1', { color: '#ff6a3d', h: 160, font: `bold 84px ${MONO}` }), toneMapped: false }), 0, 0.42, 0.045, 0, fireCtl.panel);
    void lab;
    tag(fireCtl.g, { id: 'fire', fire: true });
    block(2.55, 4.1, ROOM.minZ, ROOM.minZ + 1.15);
  }

  /* ---- Floodlight switch and dive alarm (on the window wall) ---- */
  let floodLever, floodsOn = true;
  {
    const g = new THREE.Group(); g.position.set(-2.35, 1.3, ROOM.minZ + 0.03); scene.add(g);
    addBox(0.34, 0.5, 0.06, M.iron, 0, 0, 0, g);
    addBox(0.36, 0.04, 0.07, M.brass, 0, 0.27, 0, g); addBox(0.36, 0.04, 0.07, M.brass, 0, -0.27, 0, g);
    floodLever = new THREE.Group(); floodLever.position.set(0, 0, 0.06); g.add(floodLever);
    addBox(0.04, 0.26, 0.04, M.brass, 0, 0.13, 0.02, floodLever);
    const knobM = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), M.black); knobM.position.set(0, 0.27, 0.02); floodLever.add(knobM);
    addPlane(0.5, 0.1, new THREE.MeshBasicMaterial({ map: signTexture('FLOODLIGHTS', { color: '#ffe9a8', h: 160, font: `bold 92px ${MONO}` }), toneMapped: false }), 0, 0.38, 0.01, 0, g);
    tag(g, { id: 'floods', floods: true });
  }
  const beacons = [];
  {
    const g = new THREE.Group(); g.position.set(2.35, 1.3, ROOM.minZ + 0.03); scene.add(g);
    addBox(0.34, 0.5, 0.06, M.iron, 0, 0, 0, g);
    const collar = addCyl(0.1, 0.1, 0.04, new THREE.MeshStandardMaterial({ color: 0xe8c81a, roughness: 0.5 }), 0, -0.04, 0.05, g, 20); collar.rotation.x = Math.PI / 2;
    const mush = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.red);
    mush.rotation.x = Math.PI / 2; mush.position.set(0, -0.04, 0.07); g.add(mush);
    addPlane(0.5, 0.1, new THREE.MeshBasicMaterial({ map: signTexture('DIVE ALARM', { color: '#ff5a4a', h: 160, font: `bold 92px ${MONO}` }), toneMapped: false }), 0, 0.38, 0.01, 0, g);
    tag(g, { id: 'klaxon', klaxon: true });
    // Red warning lamps high on each side wall.
    for (const sx of [-1, 1]) for (const z of [-3, 3]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), new THREE.MeshBasicMaterial({ color: 0x400806, toneMapped: false }));
      m.position.set(sx * (ROOM.maxX - 0.12), 2.6, z); scene.add(m);
      const cage = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshStandardMaterial({ color: 0x23302f, wireframe: true }));
      cage.position.copy(m.position); scene.add(cage);
      beacons.push(m);
    }
  }

  /* ---- Engine telegraph (left of centre) ---- */
  let speedIdx = 1, speed = SPEEDS[1].v;
  const telegraph = new THREE.Group(); telegraph.position.set(-2.0, 0, -3.0); telegraph.rotation.y = 0.35; scene.add(telegraph);
  let telNeedle;
  {
    addCyl(0.08, 0.14, 1.0, M.brass, 0, 0.5, 0, telegraph, 16);
    addCyl(0.2, 0.2, 0.04, M.iron, 0, 0.02, 0, telegraph, 20);
    const head = addCyl(0.24, 0.24, 0.12, M.brass, 0, 1.22, 0, telegraph, 32); head.rotation.x = Math.PI / 2;
    const face = addPlane(0.42, 0.42, new THREE.MeshBasicMaterial({ map: telegraphTexture(), transparent: true }), 0, 1.22, 0.065, 0, telegraph);
    void face;
    telNeedle = new THREE.Group(); telNeedle.position.set(0, 1.22, 0.075); telegraph.add(telNeedle);
    addBox(0.025, 0.17, 0.01, M.black, 0, 0.085, 0, telNeedle);
    const handle = addBox(0.04, 0.36, 0.04, M.brass, 0, 1.22, 0.12, telegraph); handle.visible = false;
    tag(telegraph, { id: 'telegraph', telegraph: true });
    block(-2.25, -1.75, -3.25, -2.75);
  }

  /* ---- Periscope (behind the table) ---- */
  const periscope = new THREE.Group(); periscope.position.set(2.9, 0, 2.3); scene.add(periscope);
  let scopeUp = false, scopeY = 0;
  const scopeInner = new THREE.Group(); periscope.add(scopeInner);
  {
    const topY = ceilY(2.9);
    addCyl(0.13, 0.13, topY - 2.15, M.iron, 0, (topY + 2.15) / 2, 0, periscope, 20);
    addCyl(0.17, 0.17, 0.08, M.brass, 0, topY - 0.05, 0, periscope, 20);
    addCyl(0.1, 0.1, 1.2, M.brass, 0, 1.6, 0, scopeInner, 20);
    addBox(0.26, 0.2, 0.3, M.iron, 0, 1.55, 0.06, scopeInner);
    addBox(0.12, 0.08, 0.06, M.black, 0, 1.6, 0.23, scopeInner);
    for (const sx of [-1, 1]) { const h = addCyl(0.025, 0.025, 0.28, M.black, sx * 0.25, 1.48, 0.06, scopeInner, 8); h.rotation.z = Math.PI / 2; }
    tag(periscope, { id: 'periscope', periscope: true });
    block(2.65, 3.15, 2.05, 2.55);
  }

  /* ---- Pipe organ (south-west) ---- */
  const organPipes = [];
  const organ = new THREE.Group(); organ.position.set(-3.3, 0, ROOM.maxZ - 0.35); organ.rotation.y = Math.PI; scene.add(organ);
  {
    addBox(1.9, 0.8, 0.55, M.wood, 0, 0.4, 0.05, organ);
    addBox(1.5, 0.04, 0.22, new THREE.MeshStandardMaterial({ map: keysTexture(), roughness: 0.4 }), 0, 0.82, 0.24, organ);
    addBox(2.1, 0.12, 0.3, M.wood, 0, 0.92, -0.12, organ);
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0xd6a548, metalness: 0.95, roughness: 0.22, emissive: 0xff9a2a, emissiveIntensity: 0 });
    for (let i = 0; i < 15; i++) {
      const x = -1.0 + i * (2.0 / 14);
      const h = 0.9 + Math.sin((i / 14) * Math.PI) * 0.95;
      const r = 0.045 + Math.sin((i / 14) * Math.PI) * 0.02;
      const p = addCyl(r, r, h, pipeMat, x, 0.98 + h / 2, -0.15, organ, 14);
      addBox(r * 1.2, 0.04, 0.01, M.black, x, 1.1, -0.15 + r + 0.002, organ);
      organPipes.push(p);
    }
    organ.userData.pipeMat = pipeMat;
    tag(organ, { id: 'organ', organ: true });
    block(-4.35, -2.25, ROOM.maxZ - 0.85, ROOM.maxZ);
  }

  /* ---- Wall dressing: chart, gauges, valves, side portholes ---- */
  const gaugeNeedles = [];
  {
    const chart = addPlane(2.0, 1.25, new THREE.MeshStandardMaterial({ map: chartTexture(notes), roughness: 0.9 }), -0.15, 1.6, ROOM.maxZ - 0.03, Math.PI);
    addBox(2.08, 0.04, 0.03, M.brass, -0.15, 2.24, ROOM.maxZ - 0.03); addBox(2.08, 0.04, 0.03, M.brass, -0.15, 0.96, ROOM.maxZ - 0.03);
    tag(chart, { id: 'chart', chart: true });
    const gauges = [['DEPTH', 400], ['PRESSURE', 60], ['BALLAST', 100], ['O₂', 30]];
    gauges.forEach(([label, max], i) => {
      const sx = i < 2 ? -1 : 1, z = -3.3 + (i % 2) * 0.55;
      const gg = new THREE.Group(); gg.position.set(sx * (ROOM.maxX - 0.02), 1.55, z); gg.rotation.y = -sx * Math.PI / 2; scene.add(gg);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 28).rotateX(Math.PI / 2), M.brass); rim.position.z = 0.02; gg.add(rim);
      addPlane(0.34, 0.34, new THREE.MeshBasicMaterial({ map: gaugeTexture(label, max), transparent: true }), 0, 0, 0.05, 0, gg);
      const needle = new THREE.Group(); needle.position.z = 0.055; gg.add(needle);
      addBox(0.012, 0.13, 0.005, new THREE.MeshBasicMaterial({ color: 0x9b2a1a }), 0, 0.055, 0, needle);
      needle.userData.base = rnd(-1.6, 1.6);
      gaugeNeedles.push(needle);
    });
    for (const sx of [-1, 1]) for (const z of [-1.8, 3.0]) {
      const w = wheel(0.14, 0.018, sx > 0 ? M.red : M.brass, 4);
      w.rotation.y = -sx * Math.PI / 2; w.position.set(sx * (ROOM.maxX - 0.1), 2.18 - 0.4, z); scene.add(w);
    }
    // Side portholes: little round windows glowing with deep water.
    const portTex = (() => {
      const c = canvas(128, 128), g = c.getContext('2d');
      const gr = g.createRadialGradient(64, 40, 4, 64, 64, 64);
      gr.addColorStop(0, '#2f9fbf'); gr.addColorStop(0.6, '#0a4058'); gr.addColorStop(1, '#03141c');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(200,240,255,${rnd(0.1, 0.4)})`; g.fillRect(rnd(0, 128), rnd(0, 128), 1.5, 1.5); }
      return texture(c);
    })();
    disposables.push(portTex);
    for (const sx of [-1, 1]) for (const z of [-4.2, 3.6]) {
      const g = new THREE.Group(); g.position.set(sx * (ROOM.maxX - 0.01), 1.6, z); g.rotation.y = -sx * Math.PI / 2; scene.add(g);
      addPlane(0.56, 0.56, new THREE.MeshBasicMaterial({ map: portTex, toneMapped: false }), 0, 0, 0.01, 0, g).geometry = new THREE.CircleGeometry(0.28, 32);
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 10, 32), M.brass); r.position.z = 0.03; g.add(r);
    }
  }

  /* ---- Crew (the figures come from /assets/people.js) ----
     Sonar and fire control are manned, someone has the engine telegraph,
     the officer of the deck makes rounds with a clipboard, two hands are
     chatting by the gauges, one is studying the chart and the cook is having
     a coffee at the captain's table. */
  const crew = createCrowd({ THREE, scene, shadows: false, getPlayer: () => player, tag: (o, data) => tag(o, data) });
  disposables.push({ dispose: crew.dispose });
  const NAVY = { style: 'uniform', top: 0x1e2a48, bottom: 0x161c30, hat: 'sailor' };
  const DUNGAREES = { style: 'shirt', top: 0x5a7aa8, bottom: 0x22304a, hat: 'beanie', hatColor: 0x1a1e2a };
  const keep = (x, z) => block(x - 0.22, x + 0.22, z - 0.22, z + 0.22);
  const atStation = (look, cx, cz, ry, dist, mood) => {
    const x = cx + Math.sin(ry) * dist, z = cz + Math.cos(ry) * dist;
    crew.stander(look, x, z, ry + Math.PI, mood); keep(x, z);
  };
  atStation({ ...NAVY, hat: null, hair: 'short', headphones: true, data: { role: 'sonar' } }, -3.35, ROOM.minZ + 0.72, 0.18, 0.75, 'work');
  atStation({ ...NAVY, hair: 'short', data: { role: 'fire' } }, 3.35, ROOM.minZ + 0.72, -0.18, 0.75, 'work');
  atStation({ ...DUNGAREES, hair: 'short', beard: true, data: { role: 'helm' } }, -2.0, -3.0, 0.35, 0.65, 'work');
  crew.walker({ style: 'shirt', top: 0xb8a070, bottom: 0x8a7a54, hat: 'officer', hair: 'short', hold: 'clipboard', data: { role: 'officer' } },
    [[1.6, 3.6, 3, null], [1.6, -2.4, 4, Math.PI], [-1.6, -1.0, 0], [-1.6, 3.6, 3, -Math.PI / 2]], 0.8);
  crew.stander({ ...NAVY, hair: 'short' }, -4.6, -2.6, 0.785, 'chat'); keep(-4.6, -2.6);
  crew.stander({ ...DUNGAREES, hair: 'ponytail' }, -4.0, -2.0, 0.785 - Math.PI, 'chat'); keep(-4.0, -2.0);
  crew.stander({ ...NAVY, hair: 'short', glasses: true }, -0.15, ROOM.maxZ - 1.0, 0, 'watch'); keep(-0.15, ROOM.maxZ - 1.0);
  crew.stander({ style: 'shirt', top: 0xe8e4dc, bottom: 0x2a2a30, apron: 0xf2f0ea, hat: 'sailor', hair: 'short', hold: 'cup', data: { role: 'cook' } }, TABLE.x + TABLE.w / 2 + 0.4, TABLE.z, -Math.PI / 2, 'drink');
  keep(TABLE.x + TABLE.w / 2 + 0.4, TABLE.z);
  const CREW_LINES = {
    sonar: '&ldquo;Shh. Sonar\'s listening. Something big out past the ridge.&rdquo;',
    fire: '&ldquo;Tube one loaded and ready, sir.&rdquo;',
    helm: '&ldquo;Steady as she goes, Captain.&rdquo;',
    officer: '&ldquo;All stations manned and ready, Captain.&rdquo; A crisp salute',
    cook: '&ldquo;Coffee\'s cold again. It\'s always cold.&rdquo;',
  };

  /* ---- The sea ---- */
  const seaUniforms = { uTime: { value: 0 } };
  function seaHeight(x, z) {
    // Periodic in z (period SEA.len) so the two floor tiles join seamlessly.
    const k = (Math.PI * 2) / SEA.len;
    let h = 0.45 * Math.sin(2 * k * z + x * 0.21) + 0.25 * Math.sin(5 * k * z - x * 0.37 + 1) + 0.6 * Math.sin(x * 0.09 + Math.sin(k * z) * 1.5);
    h += Math.min(x * x, 420) * 0.012; // canyon walls rising to the sides
    return h;
  }
  function makeKelpMaterial() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x4f7a2a, emissive: 0x0d2208, roughness: 0.7, side: THREE.DoubleSide, clippingPlanes: clip, envMapIntensity: 0.15 });
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = seaUniforms.uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float kk = clamp(position.y / 3.2, 0.0, 1.0);
        vec4 ip = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        transformed.x += sin(uTime * 1.1 + ip.x * 0.7 + ip.z * 0.45 + position.y * 0.9) * kk * kk * 0.55;
        transformed.z += cos(uTime * 0.8 + ip.x * 0.3 + position.y * 0.7) * kk * kk * 0.35;`);
    };
    return mat;
  }
  const kelpMat = makeKelpMaterial();
  const coralMats = [0xff6a8a, 0xffa04a, 0xd06aff, 0x6affd8].map(c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.25, roughness: 0.6, clippingPlanes: clip, envMapIntensity: 0.15 }));
  const kelpGeo = (() => {
    const g = new THREE.PlaneGeometry(0.28, 3.2, 1, 10); g.translate(0, 1.6, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) / 3.2; p.setX(i, p.getX(i) * (1 - 0.7 * t) + Math.sin(t * 6) * 0.06); }
    g.computeVertexNormals(); return g;
  })();
  const rockGeo = (() => {
    const g = new THREE.DodecahedronGeometry(1, 1);
    const p = g.attributes.position;
    const seen = new Map();
    for (let i = 0; i < p.count; i++) {
      const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
      if (!seen.has(key)) seen.set(key, rnd(0.75, 1.2));
      const s = seen.get(key);
      p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.7, p.getZ(i) * s);
    }
    g.computeVertexNormals(); return g;
  })();
  const coralGeos = [new THREE.ConeGeometry(0.12, 0.7, 6), new THREE.SphereGeometry(0.28, 10, 8), new THREE.CylinderGeometry(0.05, 0.09, 0.9, 6)];

  const chunks = [];
  function buildChunk(index) {
    const g = new THREE.Group();
    const geo = new THREE.PlaneGeometry(SEA.width, SEA.len, 76, 48);
    geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -SEA.len / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, seaHeight(p.getX(i), p.getZ(i)));
    geo.computeVertexNormals();
    metreUV(geo, SEA.width / 4, SEA.len / 4);
    const floor = new THREE.Mesh(geo, M.sand); floor.position.y = SEA.floorY; g.add(floor);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), e = new THREE.Euler();
    const place = (mesh, count, fn) => { for (let i = 0; i < count; i++) { fn(i); m4.compose(v, q, s); mesh.setMatrixAt(i, m4); } g.add(mesh); };
    const ground = (x, z) => SEA.floorY + seaHeight(x, z);
    // Rocks.
    place(new THREE.InstancedMesh(rockGeo, M.rock, 46), 46, () => {
      const x = rnd(-24, 24) * (Math.random() < 0.6 ? 1 : 0.4), z = -rnd(0, SEA.len);
      const sc = rnd(0.3, 1.6) * (Math.abs(x) > 8 ? 1.8 : 1);
      v.set(x, ground(x, z) + sc * 0.15, z); q.setFromEuler(e.set(rnd(-0.3, 0.3), rnd(0, 6.28), rnd(-0.3, 0.3))); s.set(sc * rnd(0.8, 1.5), sc, sc);
    });
    // Kelp, in clumps.
    const kelp = new THREE.InstancedMesh(kelpGeo, kelpMat, 110);
    const clumps = Array.from({ length: 14 }, () => [rnd(-16, 16), -rnd(2, SEA.len - 2)]);
    place(kelp, 110, i => {
      const [cx, cz] = clumps[i % clumps.length];
      const x = cx + rnd(-1.3, 1.3), z = cz + rnd(-1.3, 1.3);
      v.set(x, ground(x, z) - 0.05, z); q.setFromEuler(e.set(0, rnd(0, 6.28), 0)); const sc = rnd(0.55, 1.35); s.set(sc, sc * rnd(0.8, 1.3), sc);
    });
    // Coral.
    coralGeos.forEach((cg, gi) => {
      const mesh = new THREE.InstancedMesh(cg, coralMats[(gi + index) % coralMats.length], 30);
      place(mesh, 30, () => {
        const x = rnd(-14, 14), z = -rnd(0, SEA.len);
        v.set(x, ground(x, z) + 0.2, z); q.setFromEuler(e.set(rnd(-0.4, 0.4), rnd(0, 6.28), rnd(-0.4, 0.4))); const sc = rnd(0.6, 1.6); s.set(sc, sc, sc);
      });
    });
    // The drowned city: broken columns and a fallen lintel, in the first tile only.
    if (index === 0) {
      const cx = -5.5, cz = -24;
      const colGeo = new THREE.CylinderGeometry(0.42, 0.48, 1, 16);
      for (let i = 0; i < 7; i++) {
        const x = cx + (i % 4) * 2.4 - 3, z = cz - Math.floor(i / 4) * 3.4;
        const h = [5.5, 3.2, 6, 1.6, 4.4, 2.3, 5.2][i];
        const col = new THREE.Mesh(colGeo, M.stone); col.scale.set(1, h, 1);
        col.position.set(x, ground(x, z) + h / 2 - 0.2, z); col.rotation.z = rnd(-0.06, 0.06); g.add(col);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 1.2), M.stone); cap.position.set(x, ground(x, z) - 0.05, z); g.add(cap);
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.6, 0.9), M.stone);
      lintel.position.set(cx - 0.6, ground(cx, cz) + 6.15, cz); lintel.rotation.z = 0.05; g.add(lintel);
      const fallen = new THREE.Mesh(colGeo, M.stone); fallen.scale.set(1, 4.5, 1); fallen.rotation.z = Math.PI / 2 - 0.15; fallen.rotation.y = 0.6;
      fallen.position.set(cx + 4.5, ground(cx + 4.5, cz + 2) + 0.4, cz + 2); g.add(fallen);
      for (let s2 = 0; s2 < 3; s2++) { const st = new THREE.Mesh(new THREE.BoxGeometry(9 - s2, 0.35, 1.2), M.stone); st.position.set(cx + 0.6, ground(cx, cz + 3) + 0.1 + s2 * 0.3, cz + 3 - s2 * 0.6); g.add(st); }
      ruinsPos.set(cx, 0, cz);
    }
    scene.add(g);
    return g;
  }
  const ruinsPos = new THREE.Vector3();
  for (let i = 0; i < 2; i++) { const c = buildChunk(i); c.position.z = ROOM.minZ - i * SEA.len; chunks.push(c); }
  const ruinsChunk = chunks[0];

  // Floodlights mounted outside, under the window.
  const floods = [];
  {
    const beamMat = new THREE.MeshBasicMaterial({ map: tex.ray, color: 0xcff6ff, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: clip, fog: false });
    for (const sx of [-1, 1]) {
      const l = new THREE.SpotLight(0xd8f4ff, FLOOD, 40, 0.42, 0.65, 1.3);
      l.position.set(sx * 1.25, 0.25, ROOM.minZ - 0.5);
      l.target.position.set(sx * 2.5, SEA.floorY, ROOM.minZ - 18);
      scene.add(l, l.target);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: 0xeaffff, toneMapped: false, clippingPlanes: clip }));
      lamp.position.copy(l.position); scene.add(lamp);
      // A soft cone of light in the water.
      const cone = new THREE.Mesh(new THREE.ConeGeometry(6, 18, 24, 1, true), beamMat);
      cone.geometry.translate(0, -9, 0);
      cone.position.copy(l.position);
      cone.lookAt(l.target.position); cone.rotateX(-Math.PI / 2);
      scene.add(cone);
      floods.push({ light: l, lamp, cone });
    }
  }
  // Light from far above.
  const rays = [];
  {
    const rayMat = new THREE.MeshBasicMaterial({ map: tex.ray, color: 0x9fe4ff, transparent: true, opacity: 0.022, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: clip, fog: false });
    for (let i = 0; i < 7; i++) {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(rnd(2, 5), 30), rayMat);
      r.geometry.translate(0, -15, 0);
      r.position.set(rnd(-14, 14), 18, rnd(-14, -40)); r.rotation.set(0, rnd(-0.4, 0.4), rnd(-0.25, 0.25));
      scene.add(r); rays.push(r);
    }
  }
  // Marine snow drifting through the light.
  const SNOW = touchFirst ? 700 : 1400;
  const snowBox = { x: 16, y0: SEA.floorY - 1, y1: 7, z0: ROOM.minZ - 34, z1: ROOM.minZ - 0.3 };
  const snowPos = new Float32Array(SNOW * 3);
  for (let i = 0; i < SNOW; i++) {
    snowPos[i * 3] = rnd(-snowBox.x, snowBox.x); snowPos[i * 3 + 1] = rnd(snowBox.y0, snowBox.y1); snowPos[i * 3 + 2] = rnd(snowBox.z0, snowBox.z1);
  }
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xcfeff0, size: 0.05, transparent: true, opacity: 0.6, depthWrite: false, clippingPlanes: clip, map: tex.glow, alphaTest: 0.01 }));
  scene.add(snow);

  // Fish: a few schools circling over the floor.
  const fishGeo = (() => {
    const body = new THREE.SphereGeometry(1, 8, 6); body.scale(0.2, 0.07, 0.035);
    const tail = new THREE.BufferGeometry();
    tail.setAttribute('position', new THREE.Float32BufferAttribute([-0.18, 0, 0, -0.32, 0.07, 0, -0.32, -0.07, 0], 3));
    tail.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    tail.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 2));
    const merged = new THREE.BufferGeometry();
    const b = body.toNonIndexed();
    const pos = [...b.attributes.position.array, ...tail.attributes.position.array];
    const nor = [...b.attributes.normal.array, ...tail.attributes.normal.array];
    merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return merged;
  })();
  const schools = [
    { n: 40, color: 0xbfd8e0, c: new THREE.Vector3(-4, 0.5, -16), r: 3.2, speed: 0.35, scale: 1 },
    { n: 26, color: 0xffd04a, c: new THREE.Vector3(5, -0.6, -11), r: 2.2, speed: 0.55, scale: 0.8 },
    { n: 34, color: 0x7ad8ff, c: new THREE.Vector3(1, 2.5, -24), r: 4, speed: 0.25, scale: 1.2 },
  ].map(s => {
    const mesh = new THREE.InstancedMesh(fishGeo, new THREE.MeshStandardMaterial({ color: s.color, metalness: 0.6, roughness: 0.35, side: THREE.DoubleSide, clippingPlanes: clip }), s.n);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { ...s, mesh, home: s.c.clone(), offs: Array.from({ length: s.n }, () => ({ a: rnd(0, 6.28), r: rnd(0.3, 1), y: rnd(-0.8, 0.8), sp: rnd(0.8, 1.2) })), scatter: 0 };
  });

  // Now and then something very large swims by in the distance.
  const leviathan = new THREE.Group();
  {
    const mat = new THREE.MeshStandardMaterial({ color: 0x0b1e26, roughness: 0.8, clippingPlanes: clip, envMapIntensity: 0 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), mat); body.scale.set(7, 1.5, 1.7); leviathan.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(1.8, 0.2, 3), mat); tail.rotation.set(0, 0, Math.PI / 2); tail.scale.set(1, 1, 2.6); tail.position.x = -7.2; leviathan.add(tail);
    for (const sz of [-1, 1]) { const fin = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 1.2), mat); fin.position.set(2, -0.9, sz * 1.6); fin.rotation.y = sz * 0.5; leviathan.add(fin); }
    leviathan.visible = false; scene.add(leviathan);
  }
  let levT = -1, levNext = rnd(25, 45), levDir = 1;

  /* ---- Torpedo, bubbles, sonar ring, blast ---- */
  const torpedo = new THREE.Group();
  {
    const steel = new THREE.MeshStandardMaterial({ color: 0x5a6a6c, metalness: 0.85, roughness: 0.35, clippingPlanes: clip });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.2, 16), steel); body.rotation.x = Math.PI / 2; torpedo.add(body);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa83a22, metalness: 0.5, roughness: 0.4, clippingPlanes: clip }));
    nose.rotation.x = -Math.PI / 2; nose.position.z = -0.6; torpedo.add(nose);
    for (let i = 0; i < 4; i++) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.2, 0.16), steel); fin.position.z = 0.55; fin.rotation.z = (i * Math.PI) / 2; fin.position.x = 0; torpedo.add(fin); fin.translateY(0.12); }
    const prop = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 6, 12), steel); prop.position.z = 0.64; torpedo.add(prop);
    torpedo.userData.prop = prop;
    const wake = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd28a, toneMapped: false, clippingPlanes: clip, fog: false }));
    wake.position.z = 0.72; torpedo.add(wake);
    torpedo.scale.setScalar(1.6);
    torpedo.visible = false; scene.add(torpedo);
  }
  const BUBBLES = 160;
  const bubbleMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xd8f6ff, transparent: true, opacity: 0.45, depthWrite: false, clippingPlanes: clip }), BUBBLES);
  bubbleMesh.frustumCulled = false; scene.add(bubbleMesh);
  const bubbles = Array.from({ length: BUBBLES }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0.03 }));
  let bubbleIdx = 0;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < BUBBLES; i++) bubbleMesh.setMatrixAt(i, zero);
  function spawnBubble(p, spread = 0.1, up = 0.6) {
    const b = bubbles[bubbleIdx = (bubbleIdx + 1) % BUBBLES];
    b.life = rnd(1.2, 2.4); b.max = b.life; b.p.copy(p).add(new THREE.Vector3(rnd(-spread, spread), rnd(-spread, spread), rnd(-spread, spread)));
    b.v.set(rnd(-0.1, 0.1), up * rnd(0.6, 1.4), rnd(-0.1, 0.1)); b.s = rnd(0.015, 0.05);
  }
  const ring = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 18), new THREE.MeshBasicMaterial({ color: 0x5affd0, wireframe: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, clippingPlanes: clip, fog: false }));
  ring.position.set(0, 0.8, ROOM.minZ - 0.6); ring.visible = false; scene.add(ring);
  let pingT = -1;
  const blast = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, clippingPlanes: clip, fog: false }));
  blast.visible = false; scene.add(blast);
  const blastLight = new THREE.PointLight(0xffb070, 0, 60, 1.2); scene.add(blastLight);
  let torp = null, tubeState = 'ready', reloadUntil = 0, blastT = -1;

  /* ---- Screens ---- */
  let sweep = 0;
  function drawSonar(dt) {
    const g = sonarG;
    g.fillStyle = 'rgba(2,18,8,0.12)'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(42,255,138,0.25)'; g.lineWidth = 1;
    for (const r of [40, 80, 120]) { g.beginPath(); g.arc(128, 128, r, 0, Math.PI * 2); g.stroke(); }
    g.beginPath(); g.moveTo(128, 4); g.lineTo(128, 252); g.moveTo(4, 128); g.lineTo(252, 128); g.stroke();
    const prev = sweep;
    sweep = (sweep + dt * 1.6) % (Math.PI * 2);
    g.strokeStyle = 'rgba(120,255,180,0.9)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(sweep) * 124, 128 - Math.cos(sweep) * 124); g.stroke();
    // Contacts: map world (x, z) ahead of the sub to the scope, 50 m range, north up.
    const contacts = schools.map(s => [s.c.x, s.c.z, 3]);
    contacts.push([ruinsPos.x, ruinsChunk.position.z + ruinsPos.z, 6]);
    if (leviathan.visible) contacts.push([leviathan.position.x, leviathan.position.z, 7]);
    if (torp) contacts.push([torpedo.position.x, torpedo.position.z, 2]);
    const pingBoost = pingT >= 0 ? 1 : 0;
    for (const [x, z, size] of contacts) {
      const dx = x / 50 * 124, dy = (z - ROOM.minZ) / 50 * 124;
      if (Math.hypot(dx, dy) > 124) continue;
      const ang = (Math.atan2(dx, -dy) + Math.PI * 2) % (Math.PI * 2);
      const crossed = prev <= sweep ? ang > prev && ang <= sweep : ang > prev || ang <= sweep;
      if (crossed || pingBoost) {
        g.fillStyle = `rgba(160,255,200,${pingBoost ? 0.9 : 0.75})`;
        g.beginPath(); g.arc(128 + dx, 128 + dy, size, 0, Math.PI * 2); g.fill();
      }
    }
    if (pingT >= 0) {
      g.strokeStyle = `rgba(160,255,210,${Math.max(0, 1 - pingT / 2.6)})`; g.lineWidth = 3;
      g.beginPath(); g.arc(128, 128, Math.min(124, pingT * 60), 0, Math.PI * 2); g.stroke();
    }
    g.fillStyle = '#2aff8a'; g.beginPath(); g.arc(128, 128, 3, 0, Math.PI * 2); g.fill();
    sonarTex.needsUpdate = true;
  }
  let lastFire = '';
  function drawFire() {
    let text, sub, col;
    if (tubeState === 'ready') { text = 'TUBE 1  READY'; sub = touchFirst ? 'tap the red button' : 'press F or the red button'; col = '#4dff9a'; }
    else if (tubeState === 'away') { text = 'TORPEDO AWAY'; sub = 'running hot, straight, normal'; col = '#ffb040'; }
    else { const s = Math.max(1, Math.ceil((reloadUntil - performance.now()) / 1000)); text = `RELOADING  ${s}`; sub = 'loading the next fish'; col = '#ff5a4a'; }
    const key = text + sub;
    if (key === lastFire) return;
    lastFire = key;
    const g = fireG;
    g.fillStyle = '#0a0804'; g.fillRect(0, 0, 256, 128);
    g.strokeStyle = col; g.globalAlpha = 0.3; g.strokeRect(6, 6, 244, 116); g.globalAlpha = 1;
    g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 10; g.textAlign = 'center';
    g.font = `bold 30px ${MONO}`; g.fillText(text, 128, 60);
    g.shadowBlur = 0; g.font = `16px ${MONO}`; g.fillText(sub, 128, 96);
    fireTex.needsUpdate = true;
  }
  drawFire();

  /* ---- Actions ---- */
  function ping() {
    if (pingT >= 0 && pingT < 0.8) return;
    pingT = 0; ring.visible = true;
    audio.ping();
    schools.forEach(s => { s.scatter = 1; });
    flashHint('&#128225; <b>Ping!</b> Contacts on the scope: fish, ruins' + (leviathan.visible ? ', and something <b>very</b> big' : ''));
    questDone('ping');
  }
  function fire() {
    if (tubeState !== 'ready') {
      flashHint(tubeState === 'away' ? 'Torpedo still running' : 'Tube 1 is reloading');
      return;
    }
    tubeState = 'away';
    torp = { t: 0, v: 3, x: rnd(-0.3, 0.3) };
    torpedo.position.set(0.55, 0.15, ROOM.minZ - 0.9); torpedo.rotation.set(0, 0, 0); torpedo.visible = true;
    for (let i = 0; i < 30; i++) spawnBubble(torpedo.position, 0.35, 0.9);
    audio.launch();
    fireButton.position.z = 0.06; later(() => { fireButton.position.z = 0.08; }, 180);
    flashHint('&#128165; <b>Torpedo away!</b> Watch the window');
    questDone('torpedo');
    drawFire();
  }
  function detonate() {
    blast.position.copy(torpedo.position); blast.visible = true; blastT = 0;
    blastLight.position.copy(torpedo.position);
    torpedo.visible = false; torp = null;
    audio.boom(0.15);
    tubeState = 'reload'; reloadUntil = performance.now() + 4000;
    later(() => { tubeState = 'ready'; drawFire(); }, 4000);
    shake = 0.5;
  }
  function toggleFloods() {
    floodsOn = !floodsOn;
    audio.clunk(floodsOn ? 160 : 110);
    floodLever.rotation.x = floodsOn ? 0 : Math.PI * 0.7;
    flashHint(floodsOn ? 'Floodlights on' : 'Floodlights off. It\'s dark down here');
  }
  let klaxonUntil = 0;
  function klaxon() {
    if (performance.now() < klaxonUntil) return;
    klaxonUntil = performance.now() + 3400;
    audio.klaxon();
    flashHint('<b>DIVE! DIVE!</b>', 3200);
    shake = 0.25;
  }
  function setSpeed(i) {
    speedIdx = i;
    audio.bell(i === 0 ? 1 : i === 1 ? 2 : 3);
    audio.setSpeed(SPEEDS[i].v);
    flashHint(`Engine room answers: <b>${SPEEDS[i].label}</b>`);
  }
  function togglePeriscope() {
    scopeUp = !scopeUp;
    audio.clunk(80);
    flashHint(scopeUp
      ? 'Periscope up. Nothing up there but open water and gulls. Climb the ladder to see what\'s going on topside'
      : 'Periscope down', 4200);
    if (scopeUp) questDone('periscope');
  }
  let organUntil = 0;
  function playOrgan() {
    if (performance.now() < organUntil) return;
    if (!audio.on) { flashHint('The organ needs sound on. Tap &#128263; up top first'); return; }
    const dur = audio.organ();
    organUntil = performance.now() + dur * 1000;
    flashHint('&#127929; The captain\'s organ. Something suitably dramatic', 4000);
    questDone('organ');
  }
  let leaving = false;
  function goThrough(d) {
    if (leaving) return;
    leaving = true;
    audio.hatch();
    flashHint(d.ladder ? 'Climbing topside to /now&hellip;' : `Opening the hatch to ${d.place}&hellip;`, 3000);
    const firstTime = questDone('first-hatch'); // linger a moment so the reward shows
    const spinUntil = performance.now() + 650;
    spinning = d.wheel ? { wheel: d.wheel, until: spinUntil } : null;
    later(() => { mouse.unlock(); location.href = d.href; }, firstTime ? 1700 : 700);
  }
  let spinning = null, shake = 0, bottleRock = 0, compassSpin = 0, paperOpen = false, logOpen = false;

  /* ---- Resize ---- */
  function resize() {
    const w = root.clientWidth, h = root.clientHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.setSize(w / 2, h / 2);
    camera.aspect = w / h;
    const hfov = THREE.MathUtils.degToRad(84);
    const vfov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / camera.aspect));
    camera.fov = THREE.MathUtils.clamp(vfov, 62, 100);
    camera.updateProjectionMatrix();
  }
  resize();
  on(window, 'resize', resize);

  /* ---- Player ---- */
  const spawn = {
    arcade: { x: ROOM.minX + 1.2, z: 0, yaw: -Math.PI / 2 + 0.5 },
    japan: { x: ROOM.minX + 1.2, z: 2, yaw: -Math.PI / 2 + 0.5 },
    pub: { x: ROOM.maxX - 1.2, z: 0, yaw: Math.PI / 2 - 0.5 },
    library: { x: ROOM.maxX - 1.2, z: 2, yaw: 0.55 }, // past the periscope, toward the window
    now: { x: 2.7, z: ROOM.maxZ - 1.4, yaw: 0 },
  }[from] || { x: -1.5, z: 4.5, yaw: -0.24 };
  const player = { x: spawn.x, z: spawn.z, yaw: spawn.yaw, pitch: -0.02 };
  const keys = new Set();
  const move = { x: 0, y: 0 };
  let hovered = null, bob = 0;

  function blocked(x, z) {
    const r = 0.28;
    if (x < ROOM.minX + r + 0.1 || x > ROOM.maxX - r - 0.1 || z < ROOM.minZ + r || z > ROOM.maxZ - r) return true;
    for (const b of obstacles) if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return true;
    return crew.blocks(x, z);
  }
  function placeCamera() {
    const sh = shake > 0 && !reduceMotion ? shake * 0.03 : 0;
    camera.position.set(player.x + rnd(-sh, sh), EYE + Math.sin(bob) * (reduceMotion ? 0 : 0.02) + rnd(-sh, sh), player.z);
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  }
  placeCamera();

  /* ---- Input ---- */
  const SENS = 0.0022;
  const mouse = pointerLook({
    el: cv, signal: ac.signal,
    onLook(dx, dy) {
      player.yaw -= dx * SENS;
      player.pitch = THREE.MathUtils.clamp(player.pitch - dy * SENS, -1.1, 1.0);
    },
    onClick() { use(); },
    onChange(locked) { if (!locked) keys.clear(); else help.classList.add('fade'); syncLockUi(); },
  });
  function syncLockUi() {
    crosshair.hidden = !mouse.locked;
    resumeEl.hidden = !(mouse.supported && !mouse.locked) || leaving || !!chart?.isOpen() || paperOpen || logOpen;
  }
  syncLockUi();
  function openChart() {
    if (!chart) return;
    keys.clear(); move.x = move.y = 0; stickEl.hidden = true;
    mouse.unlock();
    chart.open();
    syncLockUi();
  }
  // The chart covers the room, so the reward waits until you close it again.
  if (chart) chart.onToggle = () => {
    keys.clear(); syncLockUi();
    if (!chart.isOpen()) later(() => questDone('open-log'), 250);
  };

  /* ---- The newspaper: a YouTube video, only loaded when you open it, never autoplayed ---- */
  const paperEl = $('.sub-paper'), paperVideo = $('.sub-paper-video');
  function openPaper() {
    if (paperOpen) return;
    paperOpen = true;
    questDone('read-gazette');
    keys.clear(); move.x = move.y = 0; stickEl.hidden = true;
    mouse.unlock();
    if (gazetteVideo) {
      const q = new URLSearchParams({ autoplay: 0, rel: 0, playsinline: 1, modestbranding: 1 });
      paperVideo.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(gazetteVideo)}?${q}" title="The captain explains what we're about" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
    } else {
      paperVideo.innerHTML = '<div class="sub-paper-soon"><b>&#9654;</b><span>Film still developing. The captain&rsquo;s video is coming soon.</span></div>';
    }
    paperEl.hidden = false; hint.hidden = true;
    audio.rustle();
    syncLockUi();
    paperEl.querySelector('[data-act="closepaper"]').focus({ preventScroll: true });
  }
  function closePaper() {
    if (!paperOpen) return;
    paperOpen = false;
    paperVideo.innerHTML = ''; // stops the video
    paperEl.hidden = true;
    audio.rustle();
    syncLockUi();
  }
  on(paperEl, 'click', e => { if (e.target === paperEl) closePaper(); });
  function toggleLamp() {
    const l = knick.lamp; l.on = !l.on;
    l.light.intensity = l.on ? 0.7 : 0; l.chimney.material.opacity = l.on ? 0.5 : 0.08;
    audio.clunk(220);
    flashHint(l.on ? 'Lamp up' : 'Lamp down');
  }

  on(window, 'keydown', e => {
    if (paperOpen) { if (e.key === 'Escape') { e.preventDefault(); closePaper(); } return; }
    if (logOpen) { if (e.key === 'Escape' || e.key.toLowerCase() === 'j') { e.preventDefault(); closeLog(); } return; }
    if (chart?.isOpen() || e.target.closest?.('input, textarea, select')) return;
    if (e.target.closest?.('a, button') && (e.key === 'Enter' || e.key === ' ')) return;
    const k = e.key.toLowerCase();
    audio.resume();
    if (k === 'c') { openChart(); return; }
    if (k === 'j') { openLog(); return; }
    if (k === 'e' || k === 'enter') { e.preventDefault(); use(); return; }
    if (k === 'p') { ping(); return; }
    if (k === 'f') { fire(); return; }
    if (k === 'm') { toggleSound(); return; }
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      keys.add(k); if (k.startsWith('arrow')) e.preventDefault();
    }
  });
  on(window, 'keyup', e => keys.delete(e.key.toLowerCase()));
  on(window, 'blur', () => keys.clear());

  // Touch (and mice without pointer lock): left thumb walks, right thumb looks, tap to use.
  const pointers = new Map();
  on(cv, 'pointerdown', e => {
    audio.resume();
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
    else if (audio.enable()) { localStorage.setItem(SOUND_KEY, 'on'); audio.setSpeed(SPEEDS[speedIdx].v); flashHint('Sound on. Listen to her creak'); }
    soundBtn.setAttribute('aria-pressed', String(audio.on));
    soundBtn.innerHTML = audio.on ? '&#128266; Sound on' : '&#128263; Sound off';
  }
  $('.sub-hud').addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'chart') openChart();
    else if (act === 'paper') openPaper();
    else if (act === 'closepaper') closePaper();
    else if (act === 'log') openLog();
    else if (act === 'closelog') closeLog();
    else if (act === 'sound') toggleSound();
    else if (act === 'ping') ping();
    else if (act === 'fire') fire();
  }, { signal: ac.signal });
  if (localStorage.getItem(SOUND_KEY) === 'on' && audio.enable()) {
    audio.setSpeed(SPEEDS[speedIdx].v);
    soundBtn.setAttribute('aria-pressed', 'true'); soundBtn.innerHTML = '&#128266; Sound on';
  }

  /* ---- Looking at and using things ---- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function hitAt(x, y) {
    ray.setFromCamera(ndc.set(x, y), camera);
    ray.far = 8;
    const hit = ray.intersectObjects([...targets, ...blockers], true)[0];
    if (!hit) return null;
    const d = hit.object.userData.hit;
    if (!d) return null;
    if (hit.distance > (d.chart ? 4 : d.paper || d.logbook || d.bottle ? 3.6 : 3.4)) return null;
    return d;
  }
  const blockers = []; // walls etc. don't block on purpose: everything targetable is in plain sight
  function pick(cx, cy) {
    const r = cv.getBoundingClientRect();
    return hitAt(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  }
  function describe(d) {
    const verb = touchFirst ? 'tap' : 'click or E';
    if (!d) return '';
    if (d.paper) return `<b>The Junpei Gazette</b> &middot; ${verb} to read it (there's a video from the captain)`;
    if (d.bottle) return `<b>The USS Junpei, in a bottle</b> &middot; ${verb} to give it a nudge`;
    if (d.logbook) return `<b>Captain's log</b> &middot; ${verb} to read every note, game and tool`;
    if (d.compass) return `<b>Compass</b> &middot; ${verb} to tap the glass`;
    if (d.lamp) return `<b>Oil lamp</b> &middot; ${verb} to turn it ${knick.lamp.on ? 'down' : 'up'}`;
    if (d.mug) return `<b>Coffee</b> &middot; ${verb} to take a sip`;
    if (d.spyglass) return `<b>Spyglass</b> &middot; ${verb} to have a look`;
    if (d.hatch) return `<b>Hatch to ${d.place}</b> &middot; ${verb} to go through`;
    if (d.ladder) return `<b>Ladder topside</b> &middot; ${verb} to climb up to /now`;
    if (d.sonar) return `<b>Sonar</b> &middot; ${verb} to ping${touchFirst ? '' : ' (or press P)'}`;
    if (d.fire) return `<b>Fire control</b> &middot; ${tubeState === 'ready' ? `${verb} to fire a torpedo${touchFirst ? '' : ' (or press F)'}` : 'tube 1 is busy'}`;
    if (d.floods) return `<b>Floodlights</b> &middot; ${verb} to switch ${floodsOn ? 'off' : 'on'}`;
    if (d.klaxon) return `<b>Dive alarm</b> &middot; ${verb} to sound it`;
    if (d.telegraph) return `<b>Engine telegraph</b> &middot; ${SPEEDS[speedIdx].label} &middot; ${verb} to ring for ${SPEEDS[(speedIdx + 1) % 3].label.toLowerCase()}`;
    if (d.periscope) return `<b>Periscope</b> &middot; ${verb} to raise it`;
    if (d.organ) return `<b>Pipe organ</b> &middot; ${verb} to play`;
    if (d.chart) return `<b>Chart of the Garden Trench</b> &middot; ${verb} to read every note, game and tool`;
    if (d.person) return `<b>${d.role === 'officer' ? 'Officer of the deck' : d.role === 'cook' ? 'The cook' : 'A crewman'}</b> &middot; ${verb} to say hello`;
    return '';
  }
  function use(d = hovered) {
    if (!d || leaving) return;
    if (d.paper || d.bottle || d.logbook || d.compass || d.lamp || d.mug || d.spyglass) questDone('find-table');
    if (d.paper) openPaper();
    else if (d.logbook) openChart();
    else if (d.bottle) { bottleRock = 1.2; audio.clink(); flashHint('A tiny USS Junpei, built on a long patrol. Nobody knows how it got in there'); }
    else if (d.compass) { compassSpin = 1.2; audio.clink(); flashHint('The needle swings and settles: north is the big window'); }
    else if (d.lamp) { toggleLamp(); }
    else if (d.mug) { flashHint('Cold. Very navy coffee'); questDone('coffee'); }
    else if (d.spyglass) { flashHint('Not much use down here. Try the periscope'); }
    else if (d.hatch || d.ladder) goThrough(d);
    else if (d.sonar) ping();
    else if (d.fire) fire();
    else if (d.floods) toggleFloods();
    else if (d.klaxon) klaxon();
    else if (d.telegraph) setSpeed((speedIdx + 1) % 3);
    else if (d.periscope) togglePeriscope();
    else if (d.organ) playOrgan();
    else if (d.chart) openChart();
    else if (d.person) {
      const p = crew.greet(d, d.role === 'officer' ? 'none' : 'wave');
      if (d.role === 'officer' && p) { p.mood = 'salute'; later(() => { p.mood = 'idle'; }, 1800); }
      if (d.role === 'officer') questDone('say-hello');
      flashHint(CREW_LINES[d.role] || GREETINGS.sub[Math.floor(Math.random() * GREETINGS.sub.length)], 3200);
    }
    if (d === hovered) { hint.innerHTML = describe(hovered); }
  }

  let hintTimer = 0;
  function flashHint(html, ms = 2600) {
    hint.innerHTML = html; hint.hidden = false;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { hint.innerHTML = describe(hovered); hint.hidden = !hint.innerHTML; }, ms);
  }

  /* ---- Quests: a tracker in the corner, a toast when one is done, and the quest log ---- */
  const questEl = $('.sub-quest'), toastEl = $('.sub-toast'), logEl = $('.sub-log'), logSheet = $('.sub-log-sheet');
  let toastTimer = 0;
  const ODD = Q.QUESTS.filter(q => q.line === 'odd'); // odd jobs from every room
  const MAIN = Q.QUESTS.filter(q => q.line === 'main' && q.room === 'sub');
  function renderTracker() {
    const main = Q.current('sub');
    const odd = ODD.find(q => !Q.isDone(q.id));
    const r = Q.rank(), pts = Q.xp();
    const [kicker, title, how] = main
      ? [`Learn the ropes &middot; ${MAIN.indexOf(main) + 1}/${MAIN.length}`, esc(main.title), esc(main.how)]
      : odd
        ? [`Odd jobs &middot; ${ODD.filter(q => !Q.isDone(q.id)).length} left`, esc(odd.title), esc(odd.how)]
        : ['Every quest done', 'Captain of the USS Junpei', 'The boat is yours. More quests are coming.'];
    questEl.querySelector('.sub-quest-kicker').innerHTML = `&#9670; ${kicker}`;
    questEl.querySelector('.sub-quest-title').innerHTML = title;
    questEl.querySelector('.sub-quest-how').innerHTML = how;
    questEl.querySelector('.sub-quest-name').textContent = r.name;
    const lo = r.xp, hi = r.next ? r.next.xp : r.xp;
    questEl.querySelector('.sub-quest-bar i').style.width = `${r.next ? Math.round(((pts - lo) / (hi - lo)) * 100) : 100}%`;
    questEl.querySelector('.sub-quest-xp').textContent = r.next ? `${pts}/${hi} XP` : `${pts} XP`;
    questEl.setAttribute('aria-label', `Quest log. ${r.name}, ${pts} XP. Current quest: ${title.replace(/&[^;]+;/g, "'")}`);
  }
  function toast(html, ms = 4200) {
    toastEl.innerHTML = html; toastEl.hidden = false;
    toastEl.classList.remove('show'); void toastEl.offsetWidth; toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
  }
  function questDone(id) {
    const r = Q.complete(id);
    if (!r) return false;
    const next = Q.current('sub');
    audio.fanfare(!!r.rankUp);
    toast(`<b class="sub-toast-kicker">Quest complete</b>
      <span class="sub-toast-title">${esc(r.quest.title)}</span>
      <span class="sub-toast-xp">+${r.xp} XP</span>
      ${r.rankUp ? `<span class="sub-toast-rank">Promoted to <b>${esc(r.rankUp.name)}</b></span>` : ''}
      ${r.quest.after ? `<span class="sub-toast-after">${esc(r.quest.after)}</span>` : ''}
      ${next && r.quest.line === 'main' ? `<span class="sub-toast-next">Next: ${esc(next.title)}</span>` : ''}`, r.rankUp || r.quest.after ? 5800 : 4200);
    freshen();
    renderTracker(); placeMarkers();
    if (logOpen) renderLog();
    return true;
  }
  // A pulse, and (on phones) the "how" line, for a few seconds after the quest changes.
  let freshTimer = 0;
  function freshen() {
    questEl.classList.remove('fresh'); void questEl.offsetWidth; questEl.classList.add('fresh');
    clearTimeout(freshTimer);
    freshTimer = setTimeout(() => questEl.classList.remove('fresh'), 9000);
  }
  function renderLog() {
    const r = Q.rank(), pts = Q.xp(), cur = Q.current('sub');
    const item = q => `<li class="${Q.isDone(q.id) ? 'done' : q === cur ? 'cur' : ''}">
      <span class="sub-log-box" aria-hidden="true">${Q.isDone(q.id) ? '&#10003;' : q === cur ? '&#9670;' : ''}</span>
      <span><b>${esc(q.title)}</b>${Q.isDone(q.id) ? '' : `<small>${esc(q.how)}</small>`}</span>
      <em>${q.xp} XP</em></li>`;
    logSheet.innerHTML = `
      <p class="sub-log-mast">Service Record</p>
      <h2 id="sub-log-head">${esc(r.name)} &middot; ${pts} XP</h2>
      <ol class="sub-log-ranks">${Q.RANKS.map((k, i) => `<li class="${i <= r.index ? 'have' : ''}${i === r.index ? ' now' : ''}"><span>${esc(k.name)}</span><small>${k.xp}</small></li>`).join('')}</ol>
      <h3>Learn the ropes</h3>
      <ul class="sub-log-list">${MAIN.map(item).join('')}</ul>
      <h3>Odd jobs</h3>
      <ul class="sub-log-list">${ODD.map(item).join('')}</ul>
      <p class="sub-log-foot">Your record is kept on this device. More quests are coming to the other rooms.</p>
      <button type="button" class="sub-btn" data-act="closelog">Back to the deck</button>`;
  }
  function openLog() {
    if (logOpen) return;
    logOpen = true;
    keys.clear(); move.x = move.y = 0; stickEl.hidden = true;
    mouse.unlock();
    renderLog();
    logEl.hidden = false; hint.hidden = true;
    audio.rustle();
    syncLockUi();
    logSheet.querySelector('[data-act="closelog"]').focus({ preventScroll: true });
  }
  function closeLog() {
    if (!logOpen) return;
    logOpen = false; logEl.hidden = true;
    audio.rustle();
    syncLockUi();
  }
  on(logEl, 'click', e => { if (e.target === logEl) closeLog(); });
  renderTracker();
  freshen();
  if (Q.isNew()) {
    later(() => { if (Q.isNew()) toast(`<b class="sub-toast-kicker">New quest</b><span class="sub-toast-title">${esc(MAIN[0].title)}</span><span class="sub-toast-next">Follow the gold marker</span>`, 4500); }, 1400);
  }
  // Within arm's reach of the table (or looking at anything on it) counts as finding it.
  function nearTable() {
    const dx = Math.max(0, Math.abs(player.x - TABLE.x) - TABLE.w / 2), dz = Math.max(0, Math.abs(player.z - TABLE.z) - TABLE.d / 2);
    return Math.hypot(dx, dz) < 0.85;
  }

  /* ---- Loop ---- */
  const clock = new THREE.Clock();
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), step = new THREE.Vector3();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), look = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  let raf = 0;

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    seaUniforms.uTime.value = reduceMotion ? 0 : t;

    // Walking.
    let mx = move.x, mz = move.y;
    if (!leaving) {
      if (keys.has('a')) mx -= 1;
      if (keys.has('d')) mx += 1;
      if (keys.has('w') || keys.has('arrowup')) mz -= 1;
      if (keys.has('s') || keys.has('arrowdown')) mz += 1;
      if (keys.has('arrowleft')) player.yaw += dt * 2;
      if (keys.has('arrowright')) player.yaw -= dt * 2;
    }
    const len = Math.hypot(mx, mz);
    if (len > 0.05 && !leaving) {
      const sp = (keys.has('shift') ? 3.4 : 2.1) * Math.min(1, len);
      mx /= Math.max(1, len); mz /= Math.max(1, len);
      fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
      right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
      step.set(0, 0, 0).addScaledVector(right, mx).addScaledVector(fwd, -mz).normalize().multiplyScalar(sp * dt);
      const bx = player.x, bz = player.z;
      if (!blocked(player.x + step.x, player.z)) player.x += step.x;
      if (!blocked(player.x, player.z + step.z)) player.z += step.z;
      bob += Math.hypot(player.x - bx, player.z - bz) * 6.5;
    }
    shake = Math.max(0, shake - dt * 0.6);
    placeCamera();
    if (!Q.isDone('find-table') && nearTable()) questDone('find-table');
    for (const m of markers) {
      if (!m.visible) continue;
      m.position.y = m.userData.y + (reduceMotion ? 0 : Math.sin(t * 2.4) * 0.05);
      m.userData.gem.rotation.y = reduceMotion ? 0 : t * 1.6;
    }
    crew.update(dt, t);

    // What's under the crosshair (computers) — phones use taps instead.
    if (!touchFirst || mouse.locked) {
      const next = hitAt(0, 0);
      if ((next && next.id) !== (hovered && hovered.id)) {
        hovered = next;
        const html = describe(hovered);
        hint.innerHTML = html; hint.hidden = !html;
      }
    }

    // Knick-knacks: the bottle rocks when touched, the compass settles on north, the lamp flickers.
    if (bottleRock > 0) { bottleRock = Math.max(0, bottleRock - dt); knick.bottle.rotation.x = Math.sin(bottleRock * 14) * bottleRock * 0.25; }
    compassSpin *= Math.pow(0.25, dt);
    knick.needle.rotation.y = compassSpin * Math.sin(t * 9);
    if (knick.lamp.on) {
      const fl = reduceMotion ? 1 : 0.9 + Math.sin(t * 13) * 0.05 + Math.random() * 0.06;
      knick.lamp.light.intensity = 0.7 * fl; knick.lamp.chimney.material.opacity = 0.5 * fl;
    }

    // The sub creeps forward: the sea floor slides toward the window.
    speed += (SPEEDS[speedIdx].v - speed) * Math.min(1, dt * 0.6);
    const dz = speed * dt;
    for (const c of chunks) {
      c.position.z += dz;
      if (c.position.z - SEA.len > ROOM.minZ + 1) c.position.z -= SEA.len * 2;
    }
    telNeedle.rotation.z += ((1 - speedIdx) * 0.9 - telNeedle.rotation.z) * Math.min(1, dt * 6);

    // Snow drifts down and past.
    const sp = snowGeo.attributes.position.array;
    for (let i = 0; i < SNOW; i++) {
      sp[i * 3 + 1] -= dt * 0.08;
      sp[i * 3 + 2] += dz + dt * 0.03;
      sp[i * 3] += Math.sin(t * 0.5 + i) * dt * 0.02;
      if (sp[i * 3 + 1] < snowBox.y0) sp[i * 3 + 1] = snowBox.y1;
      if (sp[i * 3 + 2] > snowBox.z1) sp[i * 3 + 2] = snowBox.z0;
    }
    snowGeo.attributes.position.needsUpdate = true;

    // Fish.
    for (const s of schools) {
      s.scatter = Math.max(0, s.scatter - dt * 0.5);
      s.c.x = s.home.x + Math.sin(t * s.speed * 0.4) * 4;
      s.c.y = s.home.y + Math.sin(t * s.speed * 0.7) * 0.6;
      s.home.z += dz * 0.7;
      if (s.home.z > ROOM.minZ - 5) s.home.z -= 30;
      s.c.z = s.home.z + Math.cos(t * s.speed * 0.3) * 3;
      const spread = s.r * (1 + s.scatter * 2.2);
      s.offs.forEach((o, i) => {
        const a = o.a + t * s.speed * o.sp;
        pos.set(s.c.x + Math.cos(a) * spread * o.r, s.c.y + o.y + Math.sin(a * 2) * 0.15, s.c.z + Math.sin(a) * spread * o.r);
        look.set(-Math.sin(a), 0, Math.cos(a)); // direction of travel around the circle
        q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), look.normalize());
        sc.setScalar(s.scale * (1 + Math.sin(t * 8 + i) * 0.04));
        s.mesh.setMatrixAt(i, m4.compose(pos, q, sc));
      });
      s.mesh.instanceMatrix.needsUpdate = true;
    }

    // The leviathan.
    if (levT < 0) {
      levNext -= dt;
      if (levNext <= 0) {
        levT = 0; levDir = Math.random() < 0.5 ? 1 : -1; leviathan.visible = true;
        leviathan.rotation.y = levDir > 0 ? 0 : Math.PI;
        audio.whale();
      }
    } else {
      levT += dt;
      const x = -levDir * 55 + levDir * levT * 3.2;
      leviathan.position.set(x, 4 + Math.sin(levT * 0.3) * 1.2, ROOM.minZ - 30);
      leviathan.rotation.z = Math.sin(levT * 0.8) * 0.05;
      if (Math.abs(x) > 56 && levT > 2) { levT = -1; leviathan.visible = false; levNext = rnd(55, 95); }
    }

    // Floodlights fade in and out.
    for (const f of floods) {
      const target = floodsOn ? FLOOD : 0;
      f.light.intensity += (target - f.light.intensity) * Math.min(1, dt * 8);
      f.cone.material.opacity = 0.045 * (f.light.intensity / FLOOD);
      f.lamp.material.color.setScalar(floodsOn ? 1 : 0.15);
    }

    // Torpedo run.
    if (torp) {
      torp.t += dt;
      torp.v = Math.min(20, torp.v + dt * 10);
      torpedo.position.z -= torp.v * dt;
      torpedo.position.x += torp.x * dt;
      torpedo.position.y += (1.2 - torpedo.position.y) * dt * 0.6;
      torpedo.userData.prop.rotation.z += dt * 40;
      if (Math.random() < 0.9) spawnBubble(torpedo.position.clone().add(new THREE.Vector3(0, 0, 0.7)), 0.06, 0.5);
      if (torpedo.position.z < ROOM.minZ - 42) detonate();
    }
    if (blastT >= 0) {
      blastT += dt;
      const k = blastT / 1.8;
      blast.scale.setScalar(1 + k * 8);
      blast.material.opacity = Math.max(0, 0.9 * (1 - k));
      blastLight.intensity = Math.max(0, 900 * (1 - k * 1.4));
      if (k >= 1) { blastT = -1; blast.visible = false; blastLight.intensity = 0; }
    }
    if (tubeState === 'reload') drawFire();

    // Bubbles rise and shrink.
    for (let i = 0; i < BUBBLES; i++) {
      const b = bubbles[i];
      if (b.life <= 0) continue;
      b.life -= dt;
      b.p.addScaledVector(b.v, dt); b.p.z += dz;
      b.p.x += Math.sin(t * 6 + i) * dt * 0.05;
      const s = b.life > 0 ? b.s * (0.6 + 0.4 * (b.life / b.max)) : 0;
      bubbleMesh.setMatrixAt(i, m4.compose(b.p, q.identity(), sc.setScalar(s)));
    }
    bubbleMesh.instanceMatrix.needsUpdate = true;

    // Sonar ring out in the water.
    if (pingT >= 0) {
      pingT += dt;
      const k = pingT / 2.6;
      ring.scale.setScalar(1 + k * 45);
      ring.material.opacity = Math.max(0, 0.55 * (1 - k));
      if (k >= 1) { pingT = -1; ring.visible = false; }
    }
    drawSonar(dt);

    // Dive alarm: lamps go red and pulse.
    const alarm = performance.now() < klaxonUntil;
    const pulse = alarm ? (Math.sin(t * 12) > 0 ? 1 : 0.15) : 0;
    beacons.forEach(b => b.material.color.setRGB(alarm ? 1.6 * pulse + 0.2 : 0.25, alarm ? 0.08 : 0.03, alarm ? 0.05 : 0.02));
    lamps.forEach(l => {
      l.light.color.set(alarm ? 0xff2a1a : 0xffb866);
      l.light.intensity = alarm ? 4 + pulse * 10 : 9 + (reduceMotion ? 0 : Math.sin(t * 3 + l.light.position.z) * 0.25);
    });

    // Periscope slides up into the overhead and back.
    scopeY += ((scopeUp ? 0.55 : 0) - scopeY) * Math.min(1, dt * 3);
    scopeInner.position.y = scopeY;

    // Organ pipes glow while it plays.
    organ.userData.pipeMat.emissiveIntensity = performance.now() < organUntil ? 0.35 + Math.sin(t * 9) * 0.15 : 0;

    // Gauges twitch.
    gaugeNeedles.forEach((n, i) => { n.rotation.z = -(n.userData.base + (reduceMotion ? 0 : Math.sin(t * (0.7 + i * 0.3)) * 0.05 + (i === 0 ? speed * 0.05 : 0))); });

    if (spinning) {
      spinning.wheel.rotation.z += dt * 9;
      if (performance.now() > spinning.until) spinning = null;
    }
    windowGlow.intensity = 1.6 + (floodsOn ? 0.8 : 0) + (blastT >= 0 ? 6 * Math.max(0, 1 - blastT) : 0);

    composer.render();
  }

  on(document, 'visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (!raf) { clock.getDelta(); frame(); }
  });
  // Coming back with the browser's Back button: un-stick the "leaving" state.
  on(window, 'pageshow', e => { if (e.persisted) { leaving = false; spinning = null; syncLockUi(); hint.hidden = true; } });
  frame();
  // ?debug exposes the scene for poking at from the console.
  if (new URLSearchParams(location.search).has('debug')) window.__sub = { THREE, scene, camera, player, chunks, use, describe, crew };

  return function stop() {
    mouse.unlock();
    ac.abort();
    cancelAnimationFrame(raf);
    clearTimeout(hintTimer);
    clearTimeout(toastTimer);
    clearTimeout(freshTimer);
    timers.forEach(clearTimeout);
    clearTimeout(audio.creakTimer);
    audio.close();
    scene.traverse(o => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach(m => { m.map?.dispose(); m.dispose(); });
    });
    disposables.forEach(d => d.dispose());
    composer.dispose?.();
    renderer.dispose();
    renderer.forceContextLoss();
    root.innerHTML = '';
  };
}
