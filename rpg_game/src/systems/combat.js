import { ITEMS } from '../data/items.js';

export function createCombatSystem({
  playerState,
  inventory,
  onLog,
  onStateChange,
  onMobKilled,
  onPlayerSwing,
  onHitMob,
  onPlayerDamaged,
}) {
  const combatState = {
    hp: 30,
    maxHp: 30,
    baseAttackDamage: 8,
    weaponBonus: 0,
    attackDamage: 8,
    attackSpeed: 0.55, // seconds between swings
    attackRange: 2.4, // reach in front of the player (plus the mob's radius)
    playerCooldown: 0,
    combatXp: 0,
    engagedMob: null,
    outOfCombatTimer: 0,
  };

  // Only push to the HUD when something actually changed (was: every frame)
  let lastEmitKey = '';

  function emit() {
    const payload = {
      hp: combatState.hp,
      attackDamage: combatState.attackDamage,
      maxHp: combatState.maxHp,
      combatXp: combatState.combatXp,
      target:
        combatState.engagedMob && combatState.engagedMob.state.mode !== 'dead'
          ? {
              name: combatState.engagedMob.state.name,
              hp: combatState.engagedMob.state.hp,
              maxHp: combatState.engagedMob.state.maxHp,
            }
          : null,
    };
    const key = JSON.stringify(payload);
    if (key === lastEmitKey) return;
    lastEmitKey = key;
    onStateChange?.(payload);
  }

  const SWING_ARC_COS = Math.cos((65 * Math.PI) / 180); // hits within ±65° of facing

  function killMob(m) {
    m.setDead();
    combatState.combatXp += m.state.xpReward;
    const gotDrop = inventory.addItem(m.state.dropItemId, 1);
    onLog?.(
      `${m.state.name} is defeated! (+${m.state.xpReward} Combat XP${
        gotDrop ? `, looted ${ITEMS[m.state.dropItemId]?.name ?? m.state.dropItemId}` : ', backpack full'
      })`
    );
    if (combatState.engagedMob === m) combatState.engagedMob = null;
    onMobKilled?.(m.state);
  }

  // One swing in the direction the camera faces. Hits every living mob in the arc.
  function trySwing(mobs) {
    if (combatState.playerCooldown > 0) return false;
    combatState.playerCooldown = combatState.attackSpeed;
    onPlayerSwing?.();

    const fx = -Math.sin(playerState.yaw);
    const fz = -Math.cos(playerState.yaw);

    for (const mob of mobs || []) {
      const s = mob.state;
      if (s.mode === 'dead') continue;
      const dx = s.position.x - playerState.position.x;
      const dz = s.position.z - playerState.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > combatState.attackRange + s.radius) continue;
      if (dist > 0.6 && (dx * fx + dz * fz) / dist < SWING_ARC_COS) continue;

      const hit = Math.max(1, Math.round(combatState.attackDamage * (0.75 + Math.random() * 0.5)));
      s.hp = Math.max(0, s.hp - hit);
      combatState.engagedMob = mob;
      combatState.outOfCombatTimer = 0;
      mob.hit(dist > 0.01 ? dx / dist : fx, dist > 0.01 ? dz / dist : fz);
      onHitMob?.(mob, hit);
      if (s.hp <= 0) killMob(mob);
    }
    emit();
    return true;
  }

  function clearTarget() {
    combatState.engagedMob = null;
    emit();
  }

  function update(dt, mobs) {
    if (combatState.playerCooldown > 0) {
      combatState.playerCooldown = Math.max(0, combatState.playerCooldown - dt);
    }

    // Forget the last-hit target (shown in the HUD) once it's dead or far away
    if (combatState.engagedMob) {
      const m = combatState.engagedMob;
      const dist = Math.hypot(
        playerState.position.x - m.state.position.x,
        playerState.position.z - m.state.position.z
      );
      if (m.state.mode === 'dead' || dist > combatState.attackRange + 4) {
        combatState.engagedMob = null;
      }
    }

    // Mobs in attack range hit player on their cooldown
    let anyMobAttacking = false;
    for (const mob of mobs || []) {
      const s = mob.state;
      if (s.mode === 'dead') continue;
      if (s.mode === 'attack') {
        anyMobAttacking = true;
        if (s.attackCooldown <= 0) {
          s.attackCooldown = s.attackSpeed;
          combatState.outOfCombatTimer = 0;

          const dmg = Math.max(1, Math.round(s.damage * (0.75 + Math.random() * 0.5)));
          combatState.hp = Math.max(0, combatState.hp - dmg);
          onPlayerDamaged?.(dmg);

          if (combatState.hp <= 0) {
            combatState.hp = combatState.maxHp;
            combatState.engagedMob = null;
            playerState.position.set(0, 0, 0);
            onLog?.('Oh dear, you have died! Respawned with full health.');
          }
        }
      }
    }

    // Gentle out-of-combat HP recovery
    if (!combatState.engagedMob && !anyMobAttacking && combatState.hp < combatState.maxHp) {
      combatState.outOfCombatTimer += dt;
      if (combatState.outOfCombatTimer >= 3.0) {
        combatState.hp = Math.min(combatState.maxHp, combatState.hp + 5);
        combatState.outOfCombatTimer = 0;
      }
    }

    emit();
  }

  function equipWeapon(itemId) {
    combatState.weaponBonus = ITEMS[itemId]?.equip?.damageBonus ?? 0;
    combatState.attackDamage = combatState.baseAttackDamage + combatState.weaponBonus;
    emit();
  }

  return {
    state: combatState,
    equipWeapon,
    trySwing,
    clearTarget,
    update,
  };
}
