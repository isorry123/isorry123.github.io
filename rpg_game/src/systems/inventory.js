import { ITEMS } from '../data/items.js';

export function createInventory(capacity = 28) {
  const slots = new Array(capacity).fill(null);
  const listeners = new Set();

  function emit() {
    for (const fn of listeners) fn(slots);
  }

  function addItem(itemId, count = 1) {
    const def = ITEMS[itemId];
    if (!def) return false;

    if (def.stackable) {
      const existingIdx = slots.findIndex((s) => s && s.itemId === itemId);
      if (existingIdx !== -1) {
        slots[existingIdx].count += count;
        emit();
        return true;
      }
    }

    for (let i = 0; i < count; i++) {
      const emptyIdx = slots.findIndex((s) => s === null);
      if (emptyIdx === -1) {
        emit();
        return false; // backpack full
      }
      slots[emptyIdx] = { itemId, count: 1 };
    }

    emit();
    return true;
  }

  function countItem(itemId) {
    return slots.reduce(
      (sum, s) => (s && s.itemId === itemId ? sum + s.count : sum),
      0
    );
  }

  function setSlot(idx, entry) {
    slots[idx] = entry;
    emit();
  }

  return {
    slots,
    addItem,
    countItem,
    setSlot,
    subscribe(fn) {
      listeners.add(fn);
      fn(slots);
      return () => listeners.delete(fn);
    },
  };
}
