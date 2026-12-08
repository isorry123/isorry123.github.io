import { QUESTS } from '../data/quests.js';
import { ITEMS } from '../data/items.js';

// Quest status: available -> active -> ready -> complete
export function createQuestSystem({ inventory, onLog, onTracker, onDialogue, onReward }) {
  const progress = {};
  for (const q of Object.values(QUESTS)) progress[q.id] = { status: 'available', kills: 0 };

  let talking = null; // { quest } while a dialogue is open

  const questForNpc = (npcId) => Object.values(QUESTS).find((q) => q.giver === npcId);

  function refreshTracker() {
    for (const q of Object.values(QUESTS)) {
      const p = progress[q.id];
      if (p.status === 'active') {
        return onTracker?.([q.name, `Slay ${q.targetName}: ${p.kills}/${q.required}`]);
      }
      if (p.status === 'ready') {
        return onTracker?.([q.name, `Return to ${q.giverName}`]);
      }
    }
    onTracker?.(null);
  }

  function dialogueFor(q) {
    const p = progress[q.id];
    const text = q.dialogue[p.status].replace('{remaining}', q.required - p.kills);
    return { name: q.giverName, text, hint: q.hints[p.status] };
  }

  function close(apply) {
    const q = talking.quest;
    const p = progress[q.id];
    talking = null;
    onDialogue?.(null);
    if (!apply) return;

    if (p.status === 'available') {
      p.status = 'active';
      onLog?.(`Quest started: ${q.name}.`);
    } else if (p.status === 'ready') {
      if (!inventory.addItem(q.rewardItemId, 1)) {
        onLog?.(`Your backpack is full! Make room and talk to ${q.giverName} again.`);
        return;
      }
      p.status = 'complete';
      const item = ITEMS[q.rewardItemId];
      onLog?.(`Quest complete: ${q.name}! You received ${item.name} (+${item.equip.damageBonus} damage).`);
      onReward?.(q.rewardItemId);
    }
    refreshTracker();
  }

  return {
    isTalking: () => !!talking,

    // Press E near an NPC; press E again to confirm / close.
    talk(npcId) {
      if (talking) return close(true);
      const q = questForNpc(npcId);
      if (!q) return;
      talking = { quest: q };
      onDialogue?.(dialogueFor(q));
    },

    // Walked away: close without side effects.
    cancel() {
      if (talking) close(false);
    },

    markerFor(npcId) {
      const q = questForNpc(npcId);
      const status = q && progress[q.id].status;
      return status === 'available' ? 'available' : status === 'ready' ? 'ready' : null;
    },

    onMobKilled(mobId) {
      for (const q of Object.values(QUESTS)) {
        const p = progress[q.id];
        if (p.status !== 'active' || q.targetMobId !== mobId) continue;
        p.kills++;
        onLog?.(`${q.name}: ${Math.min(p.kills, q.required)}/${q.required} ${q.targetName.toLowerCase()} slain.`);
        if (p.kills >= q.required) {
          p.status = 'ready';
          onLog?.(`Return to ${q.giverName} for your reward.`);
        }
      }
      refreshTracker();
    },
  };
}
