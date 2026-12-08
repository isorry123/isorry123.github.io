import { ITEMS } from '../data/items.js';

export function createHud(inventory) {
  const root = document.createElement('div');
  root.id = 'rpg-hud';
  root.style.cssText = `
    position: fixed;
    inset: 0;
    pointer-events: none;
    font: 13px/1.4 system-ui, sans-serif;
    color: #eef3f8;
  `;

  // Top-right vitals, skills & backpack toggle
  const topRight = document.createElement('div');
  topRight.style.cssText = `
    position: absolute;
    top: 12px;
    right: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    pointer-events: auto;
    background: rgba(14, 19, 27, 0.78);
    backdrop-filter: blur(8px);
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 8px;
    padding: 10px 12px;
    min-width: 205px;
  `;

  const combatBox = document.createElement('div');
  combatBox.style.cssText =
    'padding-bottom: 6px; border-bottom: 1px solid rgba(255,255,255,0.12);';
  combatBox.innerHTML = `
    <div>HP: <strong id="hp-val">30</strong> / <span id="hp-max">30</span> | Combat XP: <span id="cmb-xp">0</span></div>
    <div id="target-row" style="display:none; color:#fca5a5; margin-top:2px;">
      Target: <strong id="tgt-name"></strong> (<span id="tgt-hp"></span>)
    </div>
  `;

  const skillsBox = document.createElement('div');
  skillsBox.innerHTML = `
    <div>Woodcutting: <strong id="wc-lvl">1</strong> (<span id="wc-xp">0</span> XP)</div>
    <div>Mining: <strong id="mn-lvl">1</strong> (<span id="mn-xp">0</span> XP)</div>
  `;

  const bagBtn = document.createElement('button');
  bagBtn.type = 'button';
  bagBtn.textContent = 'Backpack [I]';
  bagBtn.style.cssText = `
    padding: 6px 10px;
    border-radius: 6px;
    border: 1px solid rgba(255,255,255,0.2);
    background: rgba(255,255,255,0.08);
    color: #fff;
    cursor: pointer;
    font: inherit;
  `;

  topRight.append(combatBox, skillsBox, bagBtn);

  // Backpack panel (7x4 = 28 slots)
  const bagPanel = document.createElement('div');
  bagPanel.style.cssText = `
    position: absolute;
    right: 12px;
    top: 154px;
    width: 244px;
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 4px;
    padding: 8px;
    pointer-events: auto;
    background: rgba(14, 19, 27, 0.84);
    backdrop-filter: blur(8px);
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 8px;
  `;

  const slotEls = inventory.slots.map(() => {
    const cell = document.createElement('div');
    cell.style.cssText = `
      aspect-ratio: 1;
      border-radius: 4px;
      background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.1);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      text-align: center;
      padding: 2px;
      overflow: hidden;
    `;
    bagPanel.appendChild(cell);
    return cell;
  });

  function renderSlots(slots) {
    slots.forEach((slot, idx) => {
      const el = slotEls[idx];
      if (!slot) {
        el.textContent = '';
        el.style.background = 'rgba(255,255,255,0.06)';
        el.title = `Slot ${idx + 1}`;
        return;
      }
      const item = ITEMS[slot.itemId];
      el.textContent = item ? item.name.split(' ')[0] : slot.itemId;
      el.style.background = item?.color || '#556';
      el.title = `${item?.name || slot.itemId}${slot.count > 1 ? ` x${slot.count}` : ''}`;
    });
  }

  inventory.subscribe(renderSlots);

  let bagOpen = true;
  function setBagOpen(open) {
    bagOpen = open;
    bagPanel.style.display = bagOpen ? 'grid' : 'none';
  }
  bagBtn.addEventListener('click', () => setBagOpen(!bagOpen));

  // Center-bottom gathering progress bar
  const gatherBarWrap = document.createElement('div');
  gatherBarWrap.style.cssText = `
    position: absolute;
    left: 50%;
    bottom: 132px;
    transform: translateX(-50%);
    width: 220px;
    display: none;
    flex-direction: column;
    gap: 4px;
    background: rgba(14, 19, 27, 0.8);
    padding: 8px 10px;
    border-radius: 8px;
    border: 1px solid rgba(255,255,255,0.14);
  `;
  const gatherLabel = document.createElement('div');
  const gatherTrack = document.createElement('div');
  gatherTrack.style.cssText = `
    height: 8px;
    border-radius: 999px;
    background: rgba(255,255,255,0.14);
    overflow: hidden;
  `;
  const gatherFill = document.createElement('div');
  gatherFill.style.cssText = `
    height: 100%;
    width: 0%;
    background: #6ee7b7;
  `;
  gatherTrack.appendChild(gatherFill);
  gatherBarWrap.append(gatherLabel, gatherTrack);

  // Bottom-left action/combat log
  const logBox = document.createElement('div');
  logBox.style.cssText = `
    position: absolute;
    left: 12px;
    bottom: 12px;
    width: 340px;
    max-height: 104px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 8px 10px;
    border-radius: 8px;
    background: rgba(14, 19, 27, 0.78);
    backdrop-filter: blur(8px);
    border: 1px solid rgba(255, 255, 255, 0.14);
    font-size: 12px;
  `;

  root.append(topRight, bagPanel, gatherBarWrap, logBox);
  document.body.appendChild(root);

  const hpValEl = combatBox.querySelector('#hp-val');
  const hpMaxEl = combatBox.querySelector('#hp-max');
  const cmbXpEl = combatBox.querySelector('#cmb-xp');
  const targetRowEl = combatBox.querySelector('#target-row');
  const tgtNameEl = combatBox.querySelector('#tgt-name');
  const tgtHpEl = combatBox.querySelector('#tgt-hp');

  const wcLvlEl = skillsBox.querySelector('#wc-lvl');
  const wcXpEl = skillsBox.querySelector('#wc-xp');
  const mnLvlEl = skillsBox.querySelector('#mn-lvl');
  const mnXpEl = skillsBox.querySelector('#mn-xp');

  function pushLog(msg) {
    const line = document.createElement('div');
    line.textContent = msg;
    logBox.appendChild(line);
    while (logBox.children.length > 25) {
      logBox.removeChild(logBox.firstChild);
    }
    logBox.scrollTop = logBox.scrollHeight;
  }

  function updateSkills({ xp, levels, activeGather }) {
    wcLvlEl.textContent = levels.woodcutting;
    wcXpEl.textContent = xp.woodcutting;
    mnLvlEl.textContent = levels.mining;
    mnXpEl.textContent = xp.mining;

    if (activeGather) {
      gatherBarWrap.style.display = 'flex';
      gatherLabel.textContent = `Gathering ${activeGather.label}...`;
      gatherFill.style.width = `${Math.round(activeGather.progress * 100)}%`;
    } else {
      gatherBarWrap.style.display = 'none';
      gatherFill.style.width = '0%';
    }
  }

  function updateCombat({ hp, maxHp, combatXp, target }) {
    hpValEl.textContent = hp;
    hpMaxEl.textContent = maxHp;
    cmbXpEl.textContent = combatXp;

    if (target) {
      targetRowEl.style.display = 'block';
      tgtNameEl.textContent = target.name;
      tgtHpEl.textContent = `${target.hp}/${target.maxHp}`;
    } else {
      targetRowEl.style.display = 'none';
    }
  }

  return {
    pushLog,
    updateSkills,
    updateCombat,
    toggleBag() {
      setBagOpen(!bagOpen);
    },
  };
}
