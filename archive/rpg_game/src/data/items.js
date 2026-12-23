export const ITEMS = {
  oak_log: {
    id: 'oak_log',
    name: 'Oak Logs',
    color: '#8b5a2b',
    stackable: false,
  },
  copper_ore: {
    id: 'copper_ore',
    name: 'Copper Ore',
    color: '#b87333',
    stackable: false,
  },
  wooden_sword: {
    id: 'wooden_sword',
    name: 'Wooden Sword',
    color: '#a0703c',
    stackable: false,
    equip: {
      slot: 'weapon',
      damageBonus: 2,
      model: { blade: '#9a6a3a', guard: '#5c3d1e', length: 0.9, metalness: 0.0, roughness: 0.9 },
    },
  },
  aldric_sword: {
    id: 'aldric_sword',
    name: "Aldric's Sword",
    color: '#cbd5e1',
    stackable: false,
    equip: {
      slot: 'weapon',
      damageBonus: 6,
      model: { blade: '#d5dde8', guard: '#c9a24a', length: 1.2, metalness: 0.8, roughness: 0.35 },
    },
  },
};
