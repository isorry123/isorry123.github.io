// src/world/areas/starter_clearing.js
import * as THREE from 'three';
import { createVillager } from '../../entities/villager.js';
import { createGoblin } from '../../entities/goblin.js';

export function build(areaGroup, spawnId = 'default', ctx = {}) {
  const disposables = [];
  const obstacles = [];
  const boundsRadius = 40;

  const groundGeo = new THREE.CircleGeometry(boundsRadius, 48);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({ color: '#4d6b45' });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  areaGroup.add(ground);
  disposables.push(groundGeo, groundMat);

  const rockGeo = new THREE.CylinderGeometry(1.1, 1.35, 2.2, 10);
  const rockMat = new THREE.MeshStandardMaterial({ color: '#6b7078' });
  disposables.push(rockGeo, rockMat);

  const rockCoords = [
    [6, -5, 1.2],
    [-8, -9, 1.2],
    [10, 7, 1.2],
    [-7, 8, 1.2],
  ];

  for (const [x, z, radius] of rockCoords) {
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.set(x, 1.1, z);
    rock.castShadow = true;
    rock.receiveShadow = true;
    areaGroup.add(rock);
    obstacles.push({ x, z, radius });
  }

  // Quest giver (solid, so nobody walks through him)
  const villager = createVillager(areaGroup, -4, -4);
  obstacles.push({ x: -4, z: -4, radius: villager.radius });

  // Goblins (respawn after 20s so the quest can't be soft-locked)
  const goblinSpots = [
    [16, -10],
    [-18, 4],
    [12, 16],
    [-14, -18],
    [22, 6],
  ];
  const enemies = goblinSpots.map(([x, z]) =>
    createGoblin(areaGroup, x, z, { onDeath: () => ctx.onEnemyKilled?.() })
  );

  const spawnPoints = {
    default: new THREE.Vector3(0, 0, 0),
  };

  const area = {
    id: 'starter_clearing',
    spawn: spawnPoints[spawnId] || spawnPoints.default,
    obstacles,
    boundsRadius,
    enemies,
    villager,
    update(dt, player, markerState) {
      villager.update(dt, markerState, player.state.position);
      for (const e of enemies) e.update(dt, player, area);
    },
    unload() {
      enemies.forEach((e) => e.dispose());
      villager.dispose();
      for (const item of disposables) {
        item.dispose();
      }
      disposables.length = 0;
      obstacles.length = 0;
      enemies.length = 0;
    },
  };
  return area;
}
