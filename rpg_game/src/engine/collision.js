import * as THREE from 'three';

const pushVec = new THREE.Vector2();

/**
 * Resolves circular obstacle pushback in XZ and clamps inside walkable radius.
 * obstacles: Array<{ x: number, z: number, radius: number }>
 */
export function resolveMovement(pos, playerRadius, obstacles, boundsRadius = 42) {
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    const dx = pos.x - obs.x;
    const dz = pos.z - obs.z;
    const minDist = playerRadius + obs.radius;
    const distSq = dx * dx + dz * dz;

    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq) || 0.0001;
      const overlap = minDist - dist;
      pos.x += (dx / dist) * overlap;
      pos.z += (dz / dist) * overlap;
    }
  }

  const maxWalk = Math.max(1, boundsRadius - playerRadius);
  const rSq = pos.x * pos.x + pos.z * pos.z;
  if (rSq > maxWalk * maxWalk) {
    const r = Math.sqrt(rSq);
    pushVec.set(pos.x / r, pos.z / r);
    pos.x = pushVec.x * maxWalk;
    pos.z = pushVec.y * maxWalk;
  }
}