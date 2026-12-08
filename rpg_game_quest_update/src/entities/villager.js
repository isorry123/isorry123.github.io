import * as THREE from 'three';

export function createVillager(parent, x, z) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const geos = [];
  const mats = [];
  const part = (geo, color, px, py, pz) => {
    const mat = new THREE.MeshStandardMaterial({ color });
    geos.push(geo);
    mats.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    m.castShadow = true;
    group.add(m);
    return m;
  };
  part(new THREE.CylinderGeometry(0.3, 0.5, 1.3, 10), '#8a5a3c', 0, 0.65, 0); // robe
  part(new THREE.SphereGeometry(0.28, 12, 10), '#e0b894', 0, 1.55, 0); // head
  part(new THREE.ConeGeometry(0.42, 0.4, 10), '#c9a24a', 0, 1.95, 0); // straw hat

  const markerGeo = new THREE.OctahedronGeometry(0.2);
  const markerMat = new THREE.MeshBasicMaterial({ color: '#f0c36a' });
  const marker = new THREE.Mesh(markerGeo, markerMat);
  marker.visible = false;
  group.add(marker);
  geos.push(markerGeo);
  mats.push(markerMat);

  parent.add(group);
  let t = 0;

  return {
    position: group.position,
    radius: 0.6,
    update(dt, markerState, playerPos) {
      t += dt;
      marker.visible = !!markerState;
      marker.material.color.set(markerState === 'ready' ? '#6fd36f' : '#f0c36a');
      marker.position.y = 2.6 + Math.sin(t * 3) * 0.12;
      marker.rotation.y = t * 2;
      const dx = playerPos.x - group.position.x;
      const dz = playerPos.z - group.position.z;
      if (dx * dx + dz * dz < 64) group.rotation.y = Math.atan2(-dx, -dz);
    },
    dispose() {
      parent.remove(group);
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
