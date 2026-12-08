import { createGameScene } from './engine/scene.js';
import { createPlayer } from './entities/player.js';
import { createAreaLoader } from './world/areaLoader.js';
import { createInventory } from './systems/inventory.js';
import { createSkillsSystem } from './systems/skills.js';
import { createCombatSystem } from './systems/combat.js';
import { createHud } from './ui/hud.js';
import * as starterClearing from './world/areas/starter_clearing.js';
import * as meadow from './world/areas/meadow.js';

const canvas = document.getElementById('game-canvas');
const { renderer, scene, camera, areaGroup, render } = createGameScene(canvas);

const areaLoader = createAreaLoader(areaGroup, scene, renderer);
areaLoader.register('starter_clearing', starterClearing);
areaLoader.register('meadow', meadow);

const inventory = createInventory(28);
const hud = createHud(inventory);

const skills = createSkillsSystem({
  inventory,
  onLog: (msg) => hud.pushLog(msg),
  onStateChange: (s) => hud.updateSkills(s),
});

const player = createPlayer(scene, canvas);

const combat = createCombatSystem({
  playerState: player.state,
  inventory,
  onLog: (msg) => hud.pushLog(msg),
  onStateChange: (s) => hud.updateCombat(s),
});

let activeArea = areaLoader.load('starter_clearing', 'default');
player.state.position.copy(activeArea.spawn);
hud.pushLog(
  'Entered Starter Clearing. Press E near a rock to mine, F to attack enemies, I for bag.'
);

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyE') {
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

  checkPortals(dt);
  render();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
