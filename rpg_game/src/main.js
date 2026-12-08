import { createGameScene } from './engine/scene.js';
import { createPlayer } from './entities/player.js';
import { createAreaLoader } from './world/areaLoader.js';
import { createInventory } from './systems/inventory.js';
import { createSkillsSystem } from './systems/skills.js';
import { createCombatSystem } from './systems/combat.js';
import { createQuestSystem } from './systems/quests.js';
import { createEquipment } from './systems/equipment.js';
import { createHud } from './ui/hud.js';
import * as starterClearing from './world/areas/starter_clearing.js';
import * as meadow from './world/areas/meadow.js';

const canvas = document.getElementById('game-canvas');
const { renderer, scene, camera, areaGroup, render } = createGameScene(canvas);

const areaLoader = createAreaLoader(areaGroup, scene, renderer);
areaLoader.register('starter_clearing', starterClearing);
areaLoader.register('meadow', meadow);

const inventory = createInventory(28);
const equipment = createEquipment({
  inventory,
  onLog: (msg) => hud.pushLog(msg),
});
// Bag open = free cursor for clicking; bag closed = mouse locked for combat.
function lockMouse() {
  if (document.pointerLockElement === canvas) return;
  try {
    canvas.requestPointerLock?.()?.catch?.(() => {}); // can be refused briefly after Esc
  } catch {}
}
const hud = createHud(inventory, equipment, {
  onBagToggle: (open) => {
    if (open) document.exitPointerLock?.();
    else lockMouse();
  },
});

// Clicking back into the world while the bag is open closes it (and re-locks).
canvas.addEventListener('click', () => {
  if (hud.isBagOpen()) hud.setBagOpen(false);
});

const skills = createSkillsSystem({
  inventory,
  onLog: (msg) => hud.pushLog(msg),
  onStateChange: (s) => hud.updateSkills(s),
});

const player = createPlayer(scene, canvas);

const quests = createQuestSystem({
  inventory,
  onLog: (msg) => hud.pushLog(msg),
  onTracker: (lines) => hud.setQuestTracker(lines),
  onDialogue: (d) => (d ? hud.showDialogue(d) : hud.hideDialogue()),
  onReward: (itemId) => {
    // Auto-equip the reward; the old weapon swaps into its backpack slot.
    const idx = inventory.slots.findIndex((s) => s && s.itemId === itemId);
    if (idx !== -1) equipment.equipFromBag(idx);
  },
});

const combat = createCombatSystem({
  playerState: player.state,
  inventory,
  onLog: (msg) => hud.pushLog(msg),
  onStateChange: (s) => hud.updateCombat(s),
  onMobKilled: (mob) => quests.onMobKilled(mob.mobId),
  onPlayerHit: () => player.swing(),
});

// Keep combat stats and the held sword in sync with worn gear.
equipment.subscribe((slots) => {
  combat.equipWeapon(slots.weapon);
  player.setWeapon(slots.weapon);
});
equipment.equip('wooden_sword'); // starting gear

let activeArea = areaLoader.load('starter_clearing', 'default');
player.state.position.copy(activeArea.spawn);
hud.pushLog('Entered Starter Clearing. Click to start. E: mine / talk, F: attack, I: bag (frees mouse). Aldric has work for you.');

const TALK_RANGE = 3.2;

function nearestNpc() {
  let best = null;
  let bestDist = TALK_RANGE;
  for (const npc of activeArea?.npcs || []) {
    const d = Math.hypot(
      player.state.position.x - npc.state.position.x,
      player.state.position.z - npc.state.position.z
    );
    if (d <= bestDist) {
      best = npc;
      bestDist = d;
    }
  }
  return best;
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyE') {
    if (e.repeat) return;
    if (quests.isTalking()) {
      quests.talk();
      return;
    }
    const npc = nearestNpc();
    if (npc) {
      quests.talk(npc.state.id);
      return;
    }
    skills.tryStartGather(player.state.position, activeArea?.resourceNodes);
  } else if (e.code === 'KeyF') {
    combat.engageNearest(activeArea?.mobs);
  } else if (e.code === 'KeyI') {
    hud.toggleBag();
  }
});

let portalCooldown = 0;

function checkPortals(dt) {
  if (portalCooldown > 0) {
    portalCooldown = Math.max(0, portalCooldown - dt);
    return;
  }

  const portals = activeArea?.portals || [];
  const px = player.state.position.x;
  const pz = player.state.position.z;

  for (const portal of portals) {
    const dx = px - portal.position.x;
    const dz = pz - portal.position.z;
    const r = portal.radius + player.state.radius;
    if (dx * dx + dz * dz <= r * r) {
      skills.cancelGather();
      combat.clearTarget();
      quests.cancel();
      portalCooldown = 1.0;
      activeArea = areaLoader.load(portal.targetArea, portal.targetSpawn);
      player.state.position.copy(activeArea.spawn);
      hud.pushLog(`Traveled to ${activeArea.id.replace('_', ' ')}.`);
      break;
    }
  }
}

let lastTime = performance.now();

function loop(now) {
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(rawDt, 0.05);

  player.update(dt, camera, activeArea);
  skills.update(dt, player.state.position, activeArea?.resourceNodes);

  for (const mob of activeArea?.mobs || []) {
    mob.update(dt, player.state.position, activeArea, camera);
  }
  combat.update(dt, activeArea?.mobs);

  for (const npc of activeArea?.npcs || []) {
    npc.update(dt, player.state.position, quests.markerFor(npc.state.id));
  }
  const near = nearestNpc();
  if (quests.isTalking() && !near) quests.cancel(); // walked away
  hud.setPrompt(near && !quests.isTalking() ? `Press E to talk to ${near.state.name}` : null);

  checkPortals(dt);
  render();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
