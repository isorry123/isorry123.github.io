/* The ship's quest log: quests, XP and rank, shared by every room.
   Progress lives in localStorage, so it follows you from the sub to the
   arcade and back. Nothing is sent anywhere.

   A quest is { id, title, how, xp, room, line, target, after }.
     after: an optional line shown on the "Quest complete" banner.
     line: 'main' quests run in order as the "Learn the ropes" questline and the
           first unfinished one gets a glowing marker in the room. 'odd' quests
           are odd jobs: do them whenever.
     target: what the marker hovers over (each room decides what that means).
   To add a quest in another room: add it to QUESTS, then call complete(id)
   where it happens. */

const KEY = 'junpei-quests';

export const QUESTS = [
  // Learn the ropes (in order).
  { id: 'find-table', line: 'main', room: 'sub', xp: 50, target: 'table',
    title: "Find the captain's table",
    how: "It's in the middle of the control room. Follow the gold marker.",
    after: "Explore the rest of the ship. There's more to see." },
  { id: 'read-gazette', line: 'main', room: 'sub', xp: 50, target: 'paper',
    title: 'Read the Junpei Gazette',
    how: "The newspaper on the captain's table. The captain explains what this place is." },
  { id: 'open-log', line: 'main', room: 'sub', xp: 50, target: 'logbook',
    title: "Open the captain's log",
    how: "The red book on the table lists every note, game and story aboard. (Or press the Chart button.)" },
  { id: 'first-hatch', line: 'main', room: 'sub', xp: 100, target: 'hatches',
    title: 'Go through a hatch',
    how: 'Each hatch on the side walls is a room: the arcade, Nihon, the tavern and the library.',
    after: "Explore the rest of the ship. There's more to see." },
  // Odd jobs (any order).
  { id: 'say-hello', line: 'odd', room: 'sub', xp: 25, title: 'Report to the officer of the deck', how: 'The officer with the clipboard walks the deck. Say hello.' },
  { id: 'ping', line: 'odd', room: 'sub', xp: 25, title: 'Ping the sonar', how: 'The green scope at the front left. Or press P.' },
  { id: 'torpedo', line: 'odd', room: 'sub', xp: 25, title: 'Fire a torpedo', how: 'The fire-control desk at the front right. Or press F.' },
  { id: 'periscope', line: 'odd', room: 'sub', xp: 25, title: 'Raise the periscope', how: 'It hangs from the overhead, back toward the library.' },
  { id: 'organ', line: 'odd', room: 'sub', xp: 25, title: "Play the captain's organ", how: 'Turn the sound on first.' },
  { id: 'coffee', line: 'odd', room: 'sub', xp: 10, title: 'Drink the coffee', how: "It's on the captain's table. Brace yourself." },
  { id: 'pachinko', line: 'odd', room: 'japan', xp: 50, title: 'Hit the jackpot at the pachinko parlor',
    how: 'Through the Nihon hatch, the glowing parlor halfway up the street. Three of a kind on the drums.' },
];

const TOTAL_XP = QUESTS.reduce((s, q) => s + q.xp, 0);

// Navy ranks, by XP. The last one needs every quest done.
export const RANKS = [
  { name: 'Stowaway', xp: 0 },
  { name: 'Seaman Recruit', xp: 50 },
  { name: 'Seaman', xp: 125 },
  { name: 'Petty Officer', xp: 200 },
  { name: 'Chief Petty Officer', xp: 275 },
  { name: 'Lieutenant', xp: 340 },
  { name: 'Captain', xp: TOTAL_XP },
];

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { done: s.done && typeof s.done === 'object' ? s.done : {} };
  } catch (e) { return { done: {} }; }
}
function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode: progress lasts this visit */ }
}

let state = load();
const listeners = new Set();

export const quest = id => QUESTS.find(q => q.id === id);
export const isDone = id => !!state.done[id];
export const xp = () => QUESTS.reduce((s, q) => s + (state.done[q.id] ? q.xp : 0), 0);
export function rank(points = xp()) {
  let i = 0;
  while (i + 1 < RANKS.length && points >= RANKS[i + 1].xp) i++;
  return { ...RANKS[i], index: i, next: RANKS[i + 1] || null };
}
/* The quest the marker points at: the first unfinished one in the questline. */
export const current = (room = 'sub') => QUESTS.find(q => q.line === 'main' && q.room === room && !state.done[q.id]) || null;
export const isNew = () => Object.keys(state.done).length === 0;

/* Marks a quest done. Returns { quest, xp, rankUp } the first time, null after. */
export function complete(id) {
  const q = quest(id);
  if (!q || state.done[id]) return null;
  const before = rank();
  state.done[id] = Date.now();
  save(state);
  const after = rank();
  const result = { quest: q, xp: q.xp, rankUp: after.index > before.index ? after : null };
  listeners.forEach(fn => fn(result));
  return result;
}
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
/* For testing from the console: import('/archive/assets/quests.js').then(m => m.reset()). */
export function reset() { state = { done: {} }; save(state); listeners.forEach(fn => fn(null)); }
