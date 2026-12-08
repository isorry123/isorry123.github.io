import { createGameScene } from './engine/scene.js';
import { createPlayer } from './entities/player.js';
import { createAreaLoader } from './world/areaLoader.js';
import * as starterClearing from './world/areas/starter_clearing.js';
import * as meadow from './world/areas/meadow.js';

const canvas = document.getElementById('game-canvas');
const { renderer, scene, camera, areaGroup, render } = createGameScene(canvas);

const areaLoader = createAreaLoader(areaGroup, scene, renderer);
areaLoader.register('starter_clearing', starterClearing);
areaLoader.register('meadow', meadow);

const player = createPlayer(scene, canvas);

let activeArea = areaLoader.load('starter_clearing', 'default');
player.state.position.copy(activeArea.spawn);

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
      portalCooldown = 1.0; // prevents immediate re-trigger on arrival
      activeArea = areaLoader.load(portal.targetArea, portal.targetSpawn);
      player.state.position.copy(activeArea.spawn);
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
  checkPortals(dt);
  render();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
