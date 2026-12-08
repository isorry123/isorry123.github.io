import * as THREE from 'three';
import { resolveMovement } from '../engine/collision.js';
import { ITEMS } from '../data/items.js';

export function createPlayer(scene, canvas) {
  const state = {
    position: new THREE.Vector3(0, 0, 0),
    yaw: 0,      // horizontal look angle (radians)
    pitch: 0.35, // vertical camera angle (radians)
    speed: 7.5,  // units per second
    radius: 0.45,
    cameraDistance: 7.5,
    cameraHeightOffset: 1.4,
  };

  const keys = new Set();

  // Simple placeholder character mesh (capsule + forward nose indicator)
  const mesh = new THREE.Group();
  const bodyGeo = new THREE.CapsuleGeometry(0.4, 1.0, 6, 12);
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#3b6e8c' });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = 0.9;
  body.castShadow = true;
  mesh.add(body);

  const noseGeo = new THREE.BoxGeometry(0.22, 0.22, 0.45);
  const noseMat = new THREE.MeshStandardMaterial({ color: '#e09f3e' });
  const nose = new THREE.Mesh(noseGeo, noseMat);
  nose.position.set(0, 1.35, -0.42);
  mesh.add(nose);

  // Sword in the right hand: shown and restyled to match the equipped weapon
  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.55, 1.0, -0.1);
  swordPivot.rotation.y = -0.25;
  swordPivot.visible = false;
  const bladeGeo = new THREE.BoxGeometry(0.1, 0.05, 1); // length set via scale.z
  const bladeMat = new THREE.MeshStandardMaterial({ color: '#d5dde8', metalness: 0.8, roughness: 0.35 });
  const blade = new THREE.Mesh(bladeGeo, bladeMat);
  blade.castShadow = true;
  const guardGeo = new THREE.BoxGeometry(0.34, 0.06, 0.07);
  const guardMat = new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: 0.6, roughness: 0.4 });
  const guard = new THREE.Mesh(guardGeo, guardMat);
  guard.position.z = -0.1;
  swordPivot.add(blade, guard);
  mesh.add(swordPivot);
  let swingT = 1; // 0..1 swing progress, 1 = idle
  let attackFaceT = 0; // while > 0, body turns to face where the camera points

  function setWeapon(itemId) {
    const model = ITEMS[itemId]?.equip?.model;
    swordPivot.visible = !!model;
    if (!model) return;
    bladeMat.color.set(model.blade);
    bladeMat.metalness = model.metalness;
    bladeMat.roughness = model.roughness;
    guardMat.color.set(model.guard);
    guardMat.metalness = model.metalness * 0.75;
    blade.scale.z = model.length;
    blade.position.z = -0.1 - model.length / 2;
  }

  scene.add(mesh);

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  canvas.addEventListener('click', () => {
    if (document.pointerLockElement !== canvas) {
      canvas.requestPointerLock?.();
    }
  });

  window.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas) return;
    const sensitivity = 0.0022;
    state.yaw -= e.movementX * sensitivity;
    state.pitch = THREE.MathUtils.clamp(
      state.pitch + e.movementY * sensitivity,
      -0.25,
      1.15
    );
  });

  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const moveDir = new THREE.Vector3();

  function update(dt, camera, area) {
    // Camera-relative XZ axes derived from horizontal yaw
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
      // Face movement direction smoothly
      const targetFacing = Math.atan2(-moveDir.x, -moveDir.z);
      mesh.rotation.y = targetFacing;
    }

    resolveMovement(
      state.position,
      state.radius,
      area.obstacles,
      area.boundsRadius
    );

    mesh.position.copy(state.position);

    if (attackFaceT > 0) {
      attackFaceT -= dt;
      mesh.rotation.y = state.yaw;
    }

    if (swordPivot.visible) {
      if (swingT < 1) {
        swingT = Math.min(1, swingT + dt / 0.25);
        const ease = 1 - (1 - swingT) * (1 - swingT);
        swordPivot.rotation.y = -1.1 + 2.2 * ease;
      } else {
        swordPivot.rotation.y += (-0.25 - swordPivot.rotation.y) * Math.min(1, dt * 12);
      }
    }

    // Third-person orbit behind the player based on yaw and pitch
    const horizDist = Math.cos(state.pitch) * state.cameraDistance;
    const vertDist = Math.sin(state.pitch) * state.cameraDistance;
    const targetPos = new THREE.Vector3(
      state.position.x,
      state.position.y + state.cameraHeightOffset,
      state.position.z
    );

    camera.position.set(
      targetPos.x + Math.sin(state.yaw) * horizDist,
      Math.max(0.5, targetPos.y + vertDist),
      targetPos.z + Math.cos(state.yaw) * horizDist
    );
    camera.lookAt(targetPos);
  }

  return {
    state,
    mesh,
    update,
    setWeapon,
    swing: () => {
      swingT = 0;
      attackFaceT = 0.3;
    },
  };
}