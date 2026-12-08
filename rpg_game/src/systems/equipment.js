import { ITEMS } from '../data/items.js';

// Worn gear. Each slot holds an itemId (or null). Equipping from the backpack
// swaps the item with whatever was in that slot, so no free space is needed.
export function createEquipment({ inventory, onLog }) {
  const slots = { weapon: null };
  const listeners = new Set();

  function emit() {
    for (const fn of listeners) fn(slots);
  }

  // Put an item straight on (used for starting gear).
  function equip(itemId) {
    const def = ITEMS[itemId];
    if (!def?.equip) return false;
    slots[def.equip.slot] = itemId;
    emit();
    return true;
  }

  // Equip the item sitting in a backpack slot; the old item takes its place.
  function equipFromBag(bagIdx) {
    const entry = inventory.slots[bagIdx];
    const def = entry && ITEMS[entry.itemId];
    if (!def?.equip) return false;

    const slot = def.equip.slot;
    const previous = slots[slot];
    slots[slot] = def.id;
    inventory.setSlot(bagIdx, previous ? { itemId: previous, count: 1 } : null);

    onLog?.(
      previous
        ? `You equip ${def.name}. ${ITEMS[previous].name} goes into your backpack.`
        : `You equip ${def.name}.`
    );
    emit();
    return true;
  }

  // Take an item off and put it in the backpack.
  function unequip(slot) {
    const itemId = slots[slot];
    if (!itemId) return false;
    if (!inventory.addItem(itemId, 1)) {
      onLog?.('Your backpack is full!');
      return false;
    }
    slots[slot] = null;
    onLog?.(`You unequip ${ITEMS[itemId].name}.`);
    emit();
    return true;
  }

  return {
    slots,
    equip,
    equipFromBag,
    unequip,
    subscribe(fn) {
      listeners.add(fn);
      fn(slots);
      return () => listeners.delete(fn);
    },
  };
}
