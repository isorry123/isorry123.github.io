export const QUESTS = {
  goblin_menace: {
    id: 'goblin_menace',
    name: 'Goblin Menace',
    giver: 'aldric',
    giverName: 'Aldric',
    targetMobId: 'goblin',
    targetName: 'Goblins',
    required: 3,
    rewardItemId: 'aldric_sword',
    dialogue: {
      available:
        'Traveler! Goblins keep raiding my crops. Slay 3 of them in the meadow (take the blue portal) and my old sword is yours.',
      active: 'Still {remaining} goblin(s) to go. They live in the meadow, through the blue portal.',
      ready: 'You did it! Take this sword. It will hit a lot harder than that wooden toy of yours.',
      complete: 'Thank you again, hero. That sword suits you.',
    },
    hints: {
      available: '[E] Accept quest',
      active: '[E] Close',
      ready: '[E] Take sword',
      complete: '[E] Close',
    },
  },
};
