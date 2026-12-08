import * as THREE from 'three';
import { resolveMovement } from '../engine/collision.js';

export function createGoblin(parent, x, z, { onDeath } = {}) {
  const home = new THREE.Vector3(x, 0, z);
  const group = new THREE.Group();
  group.position.copy(home);

  const geos = [];
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#5f9a3f' });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#ff3b2f' });
  const part = (geo, mat, px, py, pz) => {
    geos.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    m.castShadow = true;
    group.add(m);
    return m;
  };
  part(new THREE.CapsuleGeometry(0.28, 0.45, 4, 8), bodyMat, 0, 0.6, 0);
  part(new THREE.SphereGeometry(0.26, 12, 10), bodyMat, 0, 1.2, 0);
  part(new THREE.ConeGeometry(0.09, 0.35, 6), bodyMat, -0.3, 1.3, 0).rotation.z = 1.2;
  part(new THREE.ConeGeometry(0.09, 0.35, 6), bodyMat, 0.3, 1.3, 0).rotation.z = -1.2;
  part(new THREE.SphereGeometry(0.05, 6, 6), eyeMat, -0.1, 1.24, -0.22);
  part(new THREE.SphereGeometry(0.05, 6, 6), eyeMat, 0.1, 1.24, -0.22);
  parent.add(group);

  const g = {
    position: group.position,
    radius: 0.4,
    alive: true,
    hp: 10,
    maxHp: 10,
    speed: 3.4,
    aggroRange: 11,
    attackRange: 1.3,
    damage: 4,
    attackCooldown: 0,
    flash: 0,
    respawnTimer: 0,
    t: 0,

    takeDamage(n) {
      if (!g.alive) return;
      g.hp -= n;
      g.flash = 0.12;
      bodyMat.emissive.setHex(0xaa2222);
      if (g.hp <= 0) {
        g.alive = false;
        group.visible = false;
        g.respawnTimer = 20;
        onDeath?.(g);
      }
    },

    reset() {
      g.hp = g.maxHp;
      g.alive = true;
      group.position.copy(home);
      group.visible = true;
    },

    update(dt, player, area) {
      if (!g.alive) {
        g.respawnTimer -= dt;
        if (g.respawnTimer <= 0) g.reset();
        return;
      }
      g.t += dt;
      g.attackCooldown -= dt;
      if (g.flash > 0 && (g.flash -= dt) <= 0) bodyMat.emissive.setHex(0x000000);

      const pp = player.state.position;
      const dx = pp.x - group.position.x;
      const dz = pp.z - group.position.z;
      const dist = Math.hypot(dx, dz) || 0.0001;
      let moving = false;

      if (dist < g.aggroRange && player.state.hp > 0) {
        group.rotation.y = Math.atan2(-dx, -dz);
        if (dist > g.attackRange * 0.85) {
          group.position.x += (dx / dist) * g.speed * dt;
          group.position.z += (dz / dist) * g.speed * dt;
          moving = true;
        } else if (g.attackCooldown <= 0) {
          g.attackCooldown = 1;
          player.takeDamage(g.damage);
        }
      } else {
        // Leash: walk back home when the player is out of range
        const hx = home.x - group.position.x;
        const hz = home.z - group.position.z;
        const hd = Math.hypot(hx, hz);
        if (hd > 0.5) {
          group.rotation.y = Math.atan2(-hx, -hz);
          group.position.x += (hx / hd) * g.speed * 0.6 * dt;
          group.position.z += (hz / hd) * g.speed * 0.6 * dt;
          moving = true;
        }
      }

      resolveMovement(group.position, g.radius, area.obstacles, area.boundsRadius);
      group.position.y = moving ? Math.abs(Math.sin(g.t * 10)) * 0.08 : 0;
    },

    dispose() {
      parent.remove(group);
      geos.forEach((geo) => geo.dispose());
      bodyMat.dispose();
      eyeMat.dispose();
    },
  };
  return g;
}
