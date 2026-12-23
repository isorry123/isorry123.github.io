import * as THREE from 'three';
import { createMobInstance } from '../../entities/mob.js';

export function build(areaGroup, spawnId = 'default') {
  const disposables = [];
  const obstacles = [];
  const resourceNodes = [];
  const boundsRadius = 45;

  const groundGeo = new THREE.CircleGeometry(boundsRadius, 48);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({ color: '#6a8e4e' });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  areaGroup.add(ground);
  disposables.push(groundGeo, groundMat);

  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.45, 1.8, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6f4e37' });
  const canopyGeo = new THREE.ConeGeometry(1.8, 3.6, 8);
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#2d6a4f' });
  disposables.push(trunkGeo, trunkMat, canopyGeo, canopyMat);

  const treeCoords = [
    [-7, -6, 0.6],
    [8, -8, 0.6],
    [-9, 7, 0.6],
    [7, 9, 0.6],
    [0, -10, 0.6],
  ];

  treeCoords.forEach(([x, z, radius], i) => {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 0.9;
    trunk.castShadow = true;
    trunk.receiveShadow = true;

    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.y = 3.3;
    canopy.castShadow = true;

    tree.add(trunk, canopy);
    tree.position.set(x, 0, z);
    areaGroup.add(tree);
    obstacles.push({ x, z, radius });

    resourceNodes.push({
      id: `oak_tree_${i}`,
      label: 'Oak Tree',
      skillId: 'woodcutting',
      position: new THREE.Vector3(x, 0, z),
      radius,
      depleted: false,
      respawnTimer: 0,
      setDepleted(isDepleted) {
        canopy.visible = !isDepleted;
        trunk.scale.set(
          isDepleted ? 0.7 : 1,
          isDepleted ? 0.45 : 1,
          isDepleted ? 0.7 : 1
        );
        trunk.position.y = isDepleted ? 0.4 : 0.9;
      },
    });
  });

  const mobs = [
    createMobInstance({
      id: 'goblin_1',
      mobId: 'goblin',
      position: new THREE.Vector3(5, 0, -4),
      areaGroup,
      disposables,
    }),
    createMobInstance({
      id: 'goblin_2',
      mobId: 'goblin',
      position: new THREE.Vector3(-8, 0, -1),
      areaGroup,
      disposables,
    }),
    createMobInstance({
      id: 'goblin_3',
      mobId: 'goblin',
      position: new THREE.Vector3(11, 0, 3),
      areaGroup,
      disposables,
    }),
  ];

  // Portal back to Starter Clearing at (0, 18)
  const portalPos = new THREE.Vector3(0, 0, 18);
  const portalGeo = new THREE.CylinderGeometry(1.6, 1.6, 0.25, 24);
  const portalMat = new THREE.MeshStandardMaterial({
    color: '#90be6d',
    emissive: '#43aa8b',
    emissiveIntensity: 0.6,
  });
  const portalMesh = new THREE.Mesh(portalGeo, portalMat);
  portalMesh.position.set(portalPos.x, 0.13, portalPos.z);
  areaGroup.add(portalMesh);
  disposables.push(portalGeo, portalMat);

  const portals = [
    {
      position: portalPos,
      radius: 1.7,
      targetArea: 'starter_clearing',
      targetSpawn: 'from_meadow',
    },
  ];

  const spawnPoints = {
    default: new THREE.Vector3(0, 0, 0),
    from_clearing: new THREE.Vector3(0, 0, 14.5),
  };

  return {
    id: 'meadow',
    skyColor: '#90c2d6',
    spawn: (spawnPoints[spawnId] || spawnPoints.default).clone(),
    obstacles,
    resourceNodes,
    mobs,
    portals,
    boundsRadius,
    unload() {
      for (const item of disposables) {
        item.dispose();
      }
      disposables.length = 0;
      obstacles.length = 0;
      resourceNodes.length = 0;
      mobs.length = 0;
      portals.length = 0;
    },
  };
}
