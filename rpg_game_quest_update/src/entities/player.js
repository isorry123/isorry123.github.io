import * as THREE from 'three';
import { resolveMovement } from '../engine/collision.js';

// hooks: { onHpChange(hp, max), onHurt(), onDeath() }
export function createPlayer(scene, canvas, hooks = {}) {
  const state = {
    position: new THREE.Vector3(0, 0, 0),
    spawn: new THREE.Vector3(0, 0, 0),
    yaw: 0,      // horizontal look angle (radians)
    pitch: 0.35, // vertical camera angle (radians)
    speed: 7.5,  // units per second
    radius: 0.45,
    cameraDistance: 7.5,
    cameraHeightOffset: 1.4,
    hp: 50,
    maxHp: 50,
    damage: 2,
    weapon: 'stick',
    attackCooldown: 0.45,
    attackRange: 2.4,
    attackTimer: 0,
  };

  const keys = new Set();
  let attackQueued = false;
  let swingT = 1; // 0..1 swing progress, 1 = idle

  // Placeholder character mesh (capsule + forward nose indicator)
  const mesh = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.4, 1.0, 6, 12),
    new THREE.MeshStandardMaterial({ color: '#3b6e8c' })
  );
  body.position.y = 0.9;
  body.castShadow = true;
  mesh.add(body);

  const nose = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.22, 0.45),
    new THREE.MeshStandardMaterial({ color: '#e09f3e' })
  );
  nose.position.set(0, 1.35, -0.42);
  mesh.add(nose);

  // Weapon held in the right hand; pivot rotates for the swing
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.55, 1.0, -0.1);
  mesh.add(weaponPivot);
  let weaponMesh = null;

  function buildWeapon(type) {
    if (weaponMesh) {
      weaponPivot.remove(weaponMesh);
      weaponMesh.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
    }
    weaponMesh = new THREE.Group();
    const sword = type === 'sword';
    const len = sword ? 1.2 : 0.8;
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(sword ? 0.1 : 0.07, 0.05, len),
      new THREE.MeshStandardMaterial({
        color: sword ? '#d5dde8' : '#7a5230',
        metalness: sword ? 0.8 : 0,
        roughness: 0.35,
      })
    );
    blade.position.z = -len / 2 - 0.1;
    blade.castShadow = true;
    weaponMesh.add(blade);
    if (sword) {
      const guard = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.06, 0.07),
        new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 0.6, roughness: 0.4 })
      );
      guard.position.z = -0.1;
      weaponMesh.add(guard);
    }
    weaponPivot.add(weaponMesh);
  }
  buildWeapon('stick');
  weaponPivot.rotation.y = -0.25;

  scene.add(mesh);

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) attackQueued = true;
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  canvas.addEventListener('click', () => {
    if (document.pointerLockElement !== canvas) {
      canvas.requestPointerLock?.();
    }
  });

  window.addEventListener('mousedown', (e) => {
    if (e.button === 0 && document.pointerLockElement === canvas) attackQueued = true;
  });

  window.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas) return;
    const sensitivity = 0.0022;
    state.yaw -= e.movementX * sensitivity;
    state.pitch = THREE.MathUtils.clamp(state.pitch + e.movementY * sensitivity, -0.25, 1.15);
  });

  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const moveDir = new THREE.Vector3();
  const camTarget = new THREE.Vector3();

  function doAttack(area) {
    state.attackTimer = state.attackCooldown;
    swingT = 0;
    mesh.rotation.y = state.yaw; // face where the camera looks
    for (const e of area.enemies ?? []) {
      if (!e.alive) continue;
      const dx = e.position.x - state.position.x;
      const dz = e.position.z - state.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > state.attackRange + e.radius) continue;
      if (dist > 0.001 && (dx * forward.x + dz * forward.z) / dist < 0.25) continue; // must be in front
      e.takeDamage(state.damage);
    }
  }

  function takeDamage(n) {
    if (state.hp <= 0) return;
    state.hp = Math.max(0, state.hp - n);
    hooks.onHurt?.();
    if (state.hp === 0) {
      state.position.copy(state.spawn);
      state.hp = state.maxHp;
      hooks.onDeath?.();
    }
    hooks.onHpChange?.(state.hp, state.maxHp);
  }

  function equipSword() {
    state.weapon = 'sword';
    state.damage = 5;
    buildWeapon('sword');
  }

  function update(dt, camera, area) {
    forward.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
    right.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));

    moveDir.set(0, 0, 0);
    if (keys.has('KeyW')) moveDir.add(forward);
    if (keys.has('KeyS')) moveDir.sub(forward);
    if (keys.has('KeyD')) moveDir.add(right);
    if (keys.has('KeyA')) moveDir.sub(right);

    if (moveDir.lengthSq() > 0) {
      moveDir.normalize();
      state.position.addScaledVector(moveDir, state.speed * dt);
      // Turn smoothly toward movement direction (shortest arc)
      const target = Math.atan2(-moveDir.x, -moveDir.z);
      const diff = Math.atan2(Math.sin(target - mesh.rotation.y), Math.cos(target - mesh.rotation.y));
      mesh.rotation.y += diff * Math.min(1, dt * 14);
    }

    resolveMovement(state.position, state.radius, area.obstacles, area.boundsRadius);
    mesh.position.copy(state.position);

    // Combat
    state.attackTimer = Math.max(0, state.attackTimer - dt);
    if (attackQueued && state.attackTimer <= 0) doAttack(area);
    attackQueued = false;
    if (swingT < 1) {
      swingT = Math.min(1, swingT + dt / 0.22);
      const ease = 1 - (1 - swingT) * (1 - swingT);
      weaponPivot.rotation.y = -1.1 + 2.2 * ease;
    } else {
      weaponPivot.rotation.y += (-0.25 - weaponPivot.rotation.y) * Math.min(1, dt * 12);
    }

    // Third-person orbit camera
    const horizDist = Math.cos(state.pitch) * state.cameraDistance;
    const vertDist = Math.sin(state.pitch) * state.cameraDistance;
    camTarget.set(state.position.x, state.position.y + state.cameraHeightOffset, state.position.z);
    camera.position.set(
      camTarget.x + Math.sin(state.yaw) * horizDist,
      Math.max(0.5, camTarget.y + vertDist),
      camTarget.z + Math.cos(state.yaw) * horizDist
    );
    camera.lookAt(camTarget);
  }

  return { state, mesh, update, takeDamage, equipSword };
}
