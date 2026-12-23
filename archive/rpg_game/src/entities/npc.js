import * as THREE from 'three';

// Static quest-giver. markerState: 'available' | 'ready' | null
export function createVillager({ id, name, position, areaGroup, disposables }) {
  const state = { id, name, position: position.clone(), radius: 0.6 };

  const group = new THREE.Group();
  group.position.copy(state.position);

  const part = (geo, color, y) => {
    const mat = new THREE.MeshStandardMaterial({ color });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = y;
    mesh.castShadow = true;
    group.add(mesh);
    disposables.push(geo, mat);
  };
  part(new THREE.CylinderGeometry(0.3, 0.5, 1.3, 10), '#8a5a3c', 0.65); // robe
  part(new THREE.SphereGeometry(0.28, 12, 10), '#e0b894', 1.55); // head
  part(new THREE.ConeGeometry(0.42, 0.4, 10), '#c9a24a', 1.95); // straw hat

  const markerGeo = new THREE.OctahedronGeometry(0.2);
  const markerMat = new THREE.MeshBasicMaterial({ color: '#f0c36a' });
  const marker = new THREE.Mesh(markerGeo, markerMat);
  marker.visible = false;
  group.add(marker);
  disposables.push(markerGeo, markerMat);

  areaGroup.add(group);
  let t = 0;

  function update(dt, playerPos, markerState) {
    t += dt;
    marker.visible = !!markerState;
    markerMat.color.set(markerState === 'ready' ? '#6fd36f' : '#f0c36a');
    marker.position.y = 2.6 + Math.sin(t * 3) * 0.12;
    marker.rotation.y = t * 2;

    const dx = playerPos.x - state.position.x;
    const dz = playerPos.z - state.position.z;
    if (dx * dx + dz * dz < 64) group.rotation.y = Math.atan2(-dx, -dz);
  }

  return { state, group, update };
}
