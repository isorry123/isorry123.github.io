import { SKILLS, levelFromXp } from '../data/skills.js';

export function createSkillsSystem({ inventory, onLog, onStateChange }) {
  const state = {
    xp: {
      woodcutting: 0,
      mining: 0,
    },
    activeGather: null, // { node, skill, elapsed, duration }
  };

  function getLevels() {
    return {
      woodcutting: levelFromXp(state.xp.woodcutting),
      mining: levelFromXp(state.xp.mining),
    };
  }

  function notify() {
    onStateChange?.({
      xp: { ...state.xp },
      levels: getLevels(),
      activeGather: state.activeGather
        ? {
            label: state.activeGather.node.label,
            progress: Math.min(
              1,
              state.activeGather.elapsed / state.activeGather.duration
            ),
          }
        : null,
    });
  }

  function findNearestAvailableNode(playerPos, nodes) {
    let best = null;
    let bestDistSq = Infinity;

    for (const node of nodes || []) {
      if (node.depleted) continue;
      const skill = SKILLS[node.skillId];
      if (!skill) continue;

      const dx = playerPos.x - node.position.x;
      const dz = playerPos.z - node.position.z;
      const distSq = dx * dx + dz * dz;
      const maxDist = skill.gatherRadius;

      if (distSq <= maxDist * maxDist && distSq < bestDistSq) {
        best = { node, skill };
        bestDistSq = distSq;
      }
    }

    return best;
  }

  function tryStartGather(playerPos, nodes) {
    if (state.activeGather) return;
    const match = findNearestAvailableNode(playerPos, nodes);
    if (!match) {
      onLog?.('Nothing to gather nearby (walk close to a tree or rock and press E).');
      return;
    }

    const prevLevel = levelFromXp(state.xp[match.skill.id]);
    state.activeGather = {
      node: match.node,
      skill: match.skill,
      prevLevel,
      elapsed: 0,
      duration: match.skill.actionTime,
    };
    onLog?.(`You begin ${match.skill.name.toLowerCase()} ${match.node.label}...`);
    notify();
  }

  function cancelGather(reason = null) {
    if (!state.activeGather) return;
    state.activeGather = null;
    if (reason) onLog?.(reason);
    notify();
  }

  function update(dt, playerPos, nodes) {
    // Respawn depleted nodes
    for (const node of nodes || []) {
      if (node.depleted) {
        node.respawnTimer -= dt;
        if (node.respawnTimer <= 0) {
          node.depleted = false;
          node.respawnTimer = 0;
          node.setDepleted?.(false);
        }
      }
    }

    if (!state.activeGather) return;

    const g = state.activeGather;
    const dx = playerPos.x - g.node.position.x;
    const dz = playerPos.z - g.node.position.z;
    const dist = Math.hypot(dx, dz);

    if (g.node.depleted || dist > g.skill.gatherRadius + 0.4) {
      cancelGather('You move away before finishing.');
      return;
    }

    g.elapsed += dt;
    if (g.elapsed >= g.duration) {
      const added = inventory.addItem(g.skill.itemId, 1);
      if (!added) {
        onLog?.('Your backpack is full!');
        state.activeGather = null;
        notify();
        return;
      }

      state.xp[g.skill.id] += g.skill.xpPerAction;
      const newLevel = levelFromXp(state.xp[g.skill.id]);
      onLog?.(
        `You gather 1 ${g.skill.itemId.replace('_', ' ')} (+${g.skill.xpPerAction} ${g.skill.name} XP).`
      );
      if (newLevel > g.prevLevel) {
        onLog?.(`Congratulations! Your ${g.skill.name} level is now ${newLevel}!`);
      }

      // Deplete node and start respawn timer
      g.node.depleted = true;
      g.node.respawnTimer = g.skill.respawnTime;
      g.node.setDepleted?.(true);

      state.activeGather = null;
    }

    notify();
  }

  return {
    state,
    getLevels,
    tryStartGather,
    cancelGather,
    update,
  };
}
