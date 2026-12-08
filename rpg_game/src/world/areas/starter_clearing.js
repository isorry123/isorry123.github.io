// src/world/areas/starter_clearing.js
import * as THREE from 'three';

export function build(areaGroup, spawnId = 'default') {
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

  // Sample rocks/pillars for collision testing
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

  const spawnPoints = {
    default: new THREE.Vector3(0, 0, 0),
  };

  return {
    id: 'starter_clearing',
    spawn: spawnPoints[spawnId] || spawnPoints.default,
    obstacles,
    boundsRadius,
    unload() {
      for (const item of disposables) {
        item.dispose();
      }
      disposables.length = 0;
      obstacles.length = 0;
    },
  };
}
