// Single-quest state machine: available -> active -> ready -> complete
export function createQuestSystem({ player, hud }) {
  const quest = { state: 'available', kills: 0, required: 3 };
  let talking = false;

  function refreshTracker() {
    if (quest.state === 'active') {
      hud.setQuest(`<b>Goblin Menace</b><br>Slay goblins: ${quest.kills}/${quest.required}`);
    } else if (quest.state === 'ready') {
      hud.setQuest('<b>Goblin Menace</b><br>Return to Aldric');
    } else {
      hud.setQuest(null);
    }
  }

  function dialogue() {
    switch (quest.state) {
      case 'available':
        return ['Traveler! Goblins keep raiding my crops. Slay 3 of them and my old sword is yours.', '[E] Accept quest'];
      case 'active':
        return [`Still ${quest.required - quest.kills} goblin(s) to go. Stay sharp out there!`, '[E] Close'];
      case 'ready':
        return ['You did it! Take this sword. It will hit a lot harder than that stick.', '[E] Take sword'];
      default:
        return ['Thank you again, hero. The sword suits you.', '[E] Close'];
    }
  }

  function close(applyEffect) {
    talking = false;
    hud.hideDialogue();
    if (!applyEffect) return;
    if (quest.state === 'available') {
      quest.state = 'active';
      hud.toast('Quest accepted: Goblin Menace');
    } else if (quest.state === 'ready') {
      const before = player.state.damage;
      quest.state = 'complete';
      player.equipSword();
      hud.setDamage(player.state.damage);
      hud.toast(`Received Aldric's Sword! Damage ${before} → ${player.state.damage}`, 4500);
    }
    refreshTracker();
  }

  return {
    quest,
    isTalking: () => talking,
    markerState: () => (quest.state === 'available' ? 'available' : quest.state === 'ready' ? 'ready' : null),
    talk() {
      if (talking) return close(true); // E again = confirm / close
      talking = true;
      const [text, hint] = dialogue();
      hud.showDialogue('Aldric the Villager', text, hint);
    },
    cancel() {
      if (talking) close(false); // walked away: no effect
    },
    onGoblinKilled() {
      if (quest.state !== 'active') return;
      quest.kills++;
      if (quest.kills >= quest.required) {
        quest.state = 'ready';
        hud.toast('Goblins slain! Return to Aldric.');
      } else {
        hud.toast(`Goblin slain (${quest.kills}/${quest.required})`, 1500);
      }
      refreshTracker();
    },
  };
}
