import { createGameScene } from './engine/scene.js';
import { createPlayer } from './entities/player.js';
import { createAreaLoader } from './world/areaLoader.js';
import { build as buildStarterClearing } from './world/areas/starter_clearing.js';

const canvas = document.getElementById('game-canvas');
const { camera, areaGroup, render } = createGameScene(canvas);
const areaLoader = createAreaLoader(areaGroup);
const player = createPlayer(sceneOrArea(), canvas);

function sceneOrArea() {
  return areaGroup.parent;
}

const activeArea = areaLoader.load({ build: buildStarterClearing }, 'default');
player.state.position.copy(activeArea.spawn);

let lastTime = performance.now();

function loop(now) {
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(rawDt, 0.05); // clamp dt on tab switch/lag

  player.update(dt, camera, areaLoader.getCurrent());
  render();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);