import { createGameScene } from './engine/scene.js';
import { createPlayer } from './entities/player.js';
import { createAreaLoader } from './world/areaLoader.js';
import { build as buildStarterClearing } from './world/areas/starter_clearing.js';
import { createHud } from './ui/hud.js';
import { createQuestSystem } from './systems/quest.js';

const canvas = document.getElementById('game-canvas');
const { scene, camera, areaGroup, render } = createGameScene(canvas);
const hud = createHud();
const areaLoader = createAreaLoader(areaGroup);

const player = createPlayer(scene, canvas, {
  onHpChange: hud.setHp,
  onHurt: hud.flashDamage,
  onDeath: () => hud.toast('You were defeated. Back to the start!'),
});
const quests = createQuestSystem({ player, hud });

const activeArea = areaLoader.load({ build: buildStarterClearing }, 'default', {
  onEnemyKilled: () => quests.onGoblinKilled(),
});
player.state.position.copy(activeArea.spawn);
player.state.spawn.copy(activeArea.spawn);
hud.setHp(player.state.hp, player.state.maxHp);
hud.setDamage(player.state.damage);

const TALK_RANGE = 3;
const distToVillager = (area) => {
  const v = area.villager.position;
  return Math.hypot(v.x - player.state.position.x, v.z - player.state.position.z);
};

window.addEventListener('keydown', (e) => {
  if (e.code !== 'KeyE' || e.repeat) return;
  if (quests.isTalking() || distToVillager(areaLoader.getCurrent()) <= TALK_RANGE) quests.talk();
});

let lastTime = performance.now();

function loop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05); // clamp dt on tab switch/lag
  lastTime = now;

  const area = areaLoader.getCurrent();
  player.update(dt, camera, area);
  area.update(dt, player, quests.markerState());

  const d = distToVillager(area);
  if (quests.isTalking() && d > TALK_RANGE + 2) quests.cancel();
  hud.setPrompt(!quests.isTalking() && d <= TALK_RANGE ? 'Press E to talk' : null);

  render();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
