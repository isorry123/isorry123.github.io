import * as THREE from 'three';
import { createVillager } from '../../entities/npc.js';

export function build(areaGroup, spawnId = 'default') {
  const disposables = [];
  const obstacles = [];
  const resourceNodes = [];
  const npcs = [];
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

  rockCoords.forEach(([x, z, radius], idx) => {
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.set(x, 1.1, z);
    rock.castShadow = true;
    rock.receiveShadow = true;
    areaGroup.add(rock);
    obstacles.push({ x, z, radius });

    if (idx < 2) {
      resourceNodes.push({
        id: `copper_rock_${idx}`,
        label: 'Copper Rock',
        skillId: 'mining',
        position: new THREE.Vector3(x, 0, z),
        radius,
        depleted: false,
        respawnTimer: 0,
        setDepleted(isDepleted) {
          rock.scale.set(
            isDepleted ? 0.75 : 1,
            isDepleted ? 0.45 : 1,
            isDepleted ? 0.75 : 1
          );
          rock.position.y = isDepleted ? 0.5 : 1.1;
        },
      });
    }
  });

  // Quest giver (solid, so you can't walk through him)
  const aldric = createVillager({
    id: 'aldric',
    name: 'Aldric',
    position: new THREE.Vector3(-4, 0, -3.5),
    areaGroup,
    disposables,
  });
  npcs.push(aldric);
  obstacles.push({ x: aldric.state.position.x, z: aldric.state.position.z, radius: aldric.state.radius });

  // Portal leading to Meadow at (0, -18)
  const portalPos = new THREE.Vector3(0, 0, -18);
  const portalGeo = new THREE.CylinderGeometry(1.6, 1.6, 0.25, 24);
  const portalMat = new THREE.MeshStandardMaterial({
    color: '#48cae4',
    emissive: '#0077b6',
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
      targetArea: 'meadow',
      targetSpawn: 'from_clearing',
    },
  ];

  const spawnPoints = {
    default: new THREE.Vector3(0, 0, 0),
    from_meadow: new THREE.Vector3(0, 0, -14.5),
  };

  return {
    id: 'starter_clearing',
    skyColor: '#7ca3b8',
    spawn: (spawnPoints[spawnId] || spawnPoints.default).clone(),
    obstacles,
    resourceNodes,
    npcs,
    portals,
    boundsRadius,
    unload() {
      for (const item of disposables) {
        item.dispose();
      }
      disposables.length = 0;
      obstacles.length = 0;
      resourceNodes.length = 0;
      portals.length = 0;
      npcs.length = 0;
    },
  };
}
