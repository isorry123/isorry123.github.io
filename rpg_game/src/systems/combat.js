import { ITEMS } from '../data/items.js';

export function createCombatSystem({
  playerState,
  inventory,
  onLog,
  onStateChange,
  onMobKilled,
  onPlayerHit,
}) {
  const combatState = {
    hp: 30,
    maxHp: 30,
    baseAttackDamage: 8,
    weaponBonus: 0,
    attackDamage: 8,
    attackSpeed: 1.4,
    attackRange: 2.6,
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

  function findNearestTarget(mobs) {
    let best = null;
    let bestDist = Infinity;
    for (const mob of mobs || []) {
      if (mob.state.mode === 'dead') continue;
      const d = Math.hypot(
        playerState.position.x - mob.state.position.x,
        playerState.position.z - mob.state.position.z
      );
      if (d <= combatState.attackRange && d < bestDist) {
        best = mob;
        bestDist = d;
      }
    }
    return best;
  }

  function engageNearest(mobs) {
    const target = findNearestTarget(mobs);
    if (!target) {
      onLog?.('No enemy within melee range (walk up to a Goblin and press F).');
      return;
    }
    combatState.engagedMob = target;
    onLog?.(`You attack ${target.state.name}!`);
    emit();
  }

  function clearTarget() {
    combatState.engagedMob = null;
    emit();
  }

  function update(dt, mobs) {
    if (combatState.playerCooldown > 0) {
      combatState.playerCooldown = Math.max(0, combatState.playerCooldown - dt);
    }

    // Drop target if dead or out of range
    if (combatState.engagedMob) {
      const m = combatState.engagedMob;
      const dist = Math.hypot(
        playerState.position.x - m.state.position.x,
        playerState.position.z - m.state.position.z
      );
      if (m.state.mode === 'dead' || dist > combatState.attackRange + 0.8) {
        combatState.engagedMob = null;
      }
    }

    // Player attack swing on cooldown
    if (combatState.engagedMob && combatState.playerCooldown <= 0) {
      const m = combatState.engagedMob;
      combatState.playerCooldown = combatState.attackSpeed;
      combatState.outOfCombatTimer = 0;

      const hit = Math.max(1, Math.round(combatState.attackDamage * (0.75 + Math.random() * 0.5)));
      m.state.hp = Math.max(0, m.state.hp - hit);
      onPlayerHit?.();
      onLog?.(`You hit ${m.state.name} for ${hit} damage.`);

      if (m.state.hp <= 0) {
        m.setDead();
        combatState.combatXp += m.state.xpReward;
        const gotDrop = inventory.addItem(m.state.dropItemId, 1);
        onLog?.(
          `${m.state.name} is defeated! (+${m.state.xpReward} Combat XP${
            gotDrop ? `, looted ${m.state.dropItemId.replace('_', ' ')}` : ', backpack full'
          })`
        );
        combatState.engagedMob = null;
        onMobKilled?.(m.state);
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
          onLog?.(`${s.name} hits you for ${dmg} damage!`);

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
    engageNearest,
    clearTarget,
    update,
  };
}
