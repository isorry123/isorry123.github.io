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

  // Hit reaction: knockback slide, short stagger and a white flash
  const knockVel = new THREE.Vector3();
  let staggerTimer = 0;
  let flashTimer = 0;
  const FLASH_TIME = 0.14;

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

  const hpFillGeo = new THREE.PlaneGeometry(1.04, 0.1);
  const hpFillMat = new THREE.MeshBasicMaterial({
    color: '#e05252',
    side: THREE.DoubleSide,
  });
  const hpFill = new THREE.Mesh(hpFillGeo, hpFillMat);
  hpFill.position.z = 0.01; // in billboard space: always toward the camera

  // Billboard holder: counter-rotates the mob's facing so the bar faces the camera
  const hpBar = new THREE.Group();
  hpBar.position.y = 1.75;
  hpBar.add(hpBg, hpFill);
  group.add(hpBar);
  const _invGroupQuat = new THREE.Quaternion();
  areaGroup.add(group);
  disposables.push(bodyGeo, bodyMat, hpBgGeo, hpBgMat, hpFillGeo, hpFillMat);

  function syncHpBar(camera) {
    const visible = state.mode !== 'dead' && state.hp < state.maxHp;
    hpBar.visible = visible;
    if (!visible) return;

    const ratio = Math.max(0, state.hp / state.maxHp);
    hpFill.scale.x = Math.max(0.001, ratio);
    hpFill.position.x = -(1 - ratio) * 0.52;

    if (camera) {
      _invGroupQuat.copy(group.quaternion).invert();
      hpBar.quaternion.copy(_invGroupQuat).multiply(camera.quaternion);
    }
  }

  function setDead() {
    state.mode = 'dead';
    state.hp = 0;
    state.deadTimer = state.respawnTime;
    group.visible = false;
  }

  function hit(dirX, dirZ, force = 7) {
    knockVel.set(dirX * force, 0, dirZ * force);
    staggerTimer = 0.28;
    flashTimer = FLASH_TIME;
    // Getting hit interrupts the goblin's next attack a little
    state.attackCooldown = Math.max(state.attackCooldown, 0.45);
  }

  function updateHitFx(dt) {
    if (flashTimer > 0) flashTimer = Math.max(0, flashTimer - dt);
    const f = flashTimer / FLASH_TIME;
    bodyMat.emissive.setRGB(f, f, f);
    // Little squash on impact
    bodyMesh.scale.set(1 + 0.18 * f, 1 - 0.15 * f, 1 + 0.18 * f);
  }

  function respawn() {
    state.position.copy(homePos);
    state.hp = state.maxHp;
    state.attackCooldown = 0;
    state.mode = 'idle';
    knockVel.set(0, 0, 0);
    staggerTimer = 0;
    flashTimer = 0;
    updateHitFx(0);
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

    updateHitFx(dt);

    // Staggered: slide back from the hit instead of moving
    if (staggerTimer > 0) {
      staggerTimer -= dt;
      state.position.addScaledVector(knockVel, dt);
      knockVel.multiplyScalar(Math.exp(-9 * dt));
      resolveMovement(state.position, state.radius, area?.obstacles || [], area?.boundsRadius || 40);
      group.position.copy(state.position);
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
    hit,
    update,
  };
}
