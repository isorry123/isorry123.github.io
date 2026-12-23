export const SKILLS = {
  woodcutting: {
    id: 'woodcutting',
    name: 'Woodcutting',
    actionTime: 2.0, // seconds per chop
    xpPerAction: 25,
    gatherRadius: 2.6,
    respawnTime: 8.0,
    itemId: 'oak_log',
  },
  mining: {
    id: 'mining',
    name: 'Mining',
    actionTime: 2.2,
    xpPerAction: 30,
    gatherRadius: 2.6,
    respawnTime: 8.0,
    itemId: 'copper_ore',
  },
};

export function xpForLevel(level) {
  let total = 0;
  for (let l = 1; l < level; l++) {
    total += Math.floor(l + 300 * Math.pow(2, l / 7)) / 4;
  }
  return Math.floor(total);
}

export function levelFromXp(xp) {
  let level = 1;
  while (level < 99 && xp >= xpForLevel(level + 1)) {
    level++;
  }
  return level;
}
