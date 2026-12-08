import * as THREE from 'three';
import { MOBS } from '../data/mobs.js';
import { resolveMovement } from '../engine/collision.js';

export function createMobInstance({ id, mobId, position, areaGroup, disposables }) {
  const def = MOBS[mobId];
  if (!def) throw new Error(`Unknown mob: ${mobId}`);

  const homePos = position.clone();
  const state = {
    id,
    mobId,
    name: def.name,
    position: position.clone(),
    hp: def.maxHp,
    maxHp: def.maxHp,
    damage: def.damage,
    attackSpeed: def.attackSpeed,
    attackCooldown: 0,
    moveSpeed: def.moveSpeed,
    radius: def.radius,
    attackRange: def.attackRange,
    aggroRadius: def.aggroRadius,
    leashRadius: def.leashRadius,
    respawnTime: def.respawnTime,
    xpReward: def.xpReward,
    dropItemId: def.dropItemId,
    mode: 'idle', // 'idle' | 'chase' | 'attack' | 'return' | 'dead'
    deadTimer: 0,
  };

  const group = new THREE.Group();
  group.position.copy(state.position);

  const bodyGeo = new THREE.CapsuleGeometry(0.42, 0.85, 6, 10);
  const bodyMat = new THREE.MeshStandardMaterial({ color: def.color });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.position.y = 0.82;
  bodyMesh.castShadow = true;
  group.add(bodyMesh);

  // Simple world-space HP bar above mob
  const hpBgGeo = new THREE.PlaneGeometry(1.1, 0.14);
  const hpBgMat = new THREE.MeshBasicMaterial({
    color: '#1b2028',
    side: THREE.DoubleSide,
  });
  const hpBg = new THREE.Mesh(hpBgGeo, hpBgMat);
  hpBg.position.set(0, 1.75, 0);

  const hpFillGeo = new THREE.PlaneGeometry(1.04, 0.1);
  const hpFillMat = new THREE.MeshBasicMaterial({
    color: '#e05252',
    side: THREE.DoubleSide,
  });
  const hpFill = new THREE.Mesh(hpFillGeo, hpFillMat);
  hpFill.position.set(0, 1.75, 0.01);

  group.add(hpBg, hpFill);
  areaGroup.add(group);
  disposables.push(bodyGeo, bodyMat, hpBgGeo, hpBgMat, hpFillGeo, hpFillMat);

  function syncHpBar(camera) {
    const visible = state.mode !== 'dead' && state.hp < state.maxHp;
    hpBg.visible = visible;
    hpFill.visible = visible;
    if (!visible) return;

    const ratio = Math.max(0, state.hp / state.maxHp);
    hpFill.scale.x = Math.max(0.001, ratio);
    hpFill.position.x = -(1 - ratio) * 0.52;

    if (camera) {
      hpBg.quaternion.copy(camera.quaternion);
      hpFill.quaternion.copy(camera.quaternion);
    }
  }

  function setDead() {
    state.mode = 'dead';
    state.hp = 0;
    state.deadTimer = state.respawnTime;
    group.visible = false;
  }

  function respawn() {
    state.position.copy(homePos);
    state.hp = state.maxHp;
    state.attackCooldown = 0;
    state.mode = 'idle';
    group.position.copy(state.position);
    group.visible = true;
  }

  function update(dt, playerPos, area, camera) {
    if (state.attackCooldown > 0) {
      state.attackCooldown = Math.max(0, state.attackCooldown - dt);
    }

    if (state.mode === 'dead') {
      state.deadTimer -= dt;
      if (state.deadTimer <= 0) {
        respawn();
      }
      syncHpBar(camera);
      return;
    }

    const distToPlayer = Math.hypot(
      playerPos.x - state.position.x,
      playerPos.z - state.position.z
    );
    const distFromHome = Math.hypot(
      state.position.x - homePos.x,
      state.position.z - homePos.z
    );

    if (distFromHome > state.leashRadius) {
      state.mode = 'return';
    } else if (distToPlayer <= state.attackRange) {
      state.mode = 'attack';
    } else if (distToPlayer <= state.aggroRadius && state.mode !== 'return') {
      state.mode = 'chase';
    } else if (state.mode === 'chase') {
      state.mode = 'idle';
    }

    if (state.mode === 'chase') {
      const dx = playerPos.x - state.position.x;
      const dz = playerPos.z - state.position.z;
      const len = Math.hypot(dx, dz) || 1;
      state.position.x += (dx / len) * state.moveSpeed * dt;
      state.position.z += (dz / len) * state.moveSpeed * dt;
      group.rotation.y = Math.atan2(-dx / len, -dz / len);
    } else if (state.mode === 'return') {
      const dx = homePos.x - state.position.x;
      const dz = homePos.z - state.position.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.35) {
        state.position.copy(homePos);
        state.hp = state.maxHp;
        state.mode = 'idle';
      } else {
        state.position.x += (dx / len) * state.moveSpeed * 1.2 * dt;
        state.position.z += (dz / len) * state.moveSpeed * 1.2 * dt;
        group.rotation.y = Math.atan2(-dx / len, -dz / len);
      }
    }

    resolveMovement(
      state.position,
      state.radius,
      area?.obstacles || [],
      area?.boundsRadius || 40
    );

    group.position.copy(state.position);
    syncHpBar(camera);
  }

  return {
    state,
    group,
    setDead,
    respawn,
    update,
  };
}
