import { ITEMS } from '../data/items.js';

export function createHud(inventory, equipment, { onBagToggle } = {}) {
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
    <div>Damage: <strong id="dmg-val">8</strong></div>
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
    top: 166px;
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

  // Equipped weapon row, spanning the top of the backpack grid
  const equipRow = document.createElement('div');
  equipRow.style.cssText = `
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: 8px;
    padding-bottom: 6px;
    margin-bottom: 2px;
    border-bottom: 1px solid rgba(255,255,255,0.12);
    font-size: 12px;
  `;
  const weaponCell = document.createElement('div');
  weaponCell.style.cssText = `
    width: 30px;
    height: 30px;
    flex: none;
    border-radius: 4px;
    border: 1px solid rgba(240,195,106,0.6);
    background: rgba(255,255,255,0.06);
    cursor: pointer;
  `;
  const weaponLabel = document.createElement('div');
  equipRow.append(weaponCell, weaponLabel);
  bagPanel.appendChild(equipRow);

  weaponCell.addEventListener('click', () => equipment.unequip('weapon'));

  equipment.subscribe((slots) => {
    const item = ITEMS[slots.weapon];
    weaponCell.style.background = item?.color || 'rgba(255,255,255,0.06)';
    weaponCell.title = item ? `${item.name} (click to unequip)` : 'Weapon slot (empty)';
    weaponLabel.innerHTML = item
      ? `Weapon: <strong>${item.name}</strong> <span style="color:#9fb0c3">+${item.equip.damageBonus} dmg</span>`
      : 'Weapon: <span style="color:#9fb0c3">none</span>';
  });

  const slotEls = inventory.slots.map((_, idx) => {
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
    cell.addEventListener('click', () => equipment.equipFromBag(idx));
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
        el.style.cursor = 'default';
        return;
      }
      const item = ITEMS[slot.itemId];
      el.textContent = item ? item.name.split(' ')[0] : slot.itemId;
      el.style.background = item?.color || '#556';
      el.title = `${item?.name || slot.itemId}${slot.count > 1 ? ` x${slot.count}` : ''}${
        item?.equip ? ` (+${item.equip.damageBonus} dmg, click to equip)` : ''
      }`;
      el.style.cursor = item?.equip ? 'pointer' : 'default';
    });
  }

  inventory.subscribe(renderSlots);

  let bagOpen = false;
  function setBagOpen(open) {
    if (open === bagOpen) return;
    bagOpen = open;
    bagPanel.style.display = bagOpen ? 'grid' : 'none';
    onBagToggle?.(bagOpen);
  }
  bagPanel.style.display = 'none';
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

  const PANEL = `
    position: absolute;
    background: rgba(14, 19, 27, 0.8);
    backdrop-filter: blur(8px);
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 8px;
    display: none;
  `;

  // Quest tracker (top-left, under the controls hint)
  const questBox = document.createElement('div');
  questBox.style.cssText = `${PANEL} left: 12px; top: 58px; max-width: 260px; padding: 8px 12px; border-left: 3px solid #f0c36a;`;

  // "Press E to talk" prompt
  const promptBox = document.createElement('div');
  promptBox.style.cssText = `${PANEL} left: 50%; bottom: 190px; transform: translateX(-50%); padding: 6px 12px;`;

  // NPC dialogue
  const dialogueBox = document.createElement('div');
  dialogueBox.style.cssText = `${PANEL} left: 50%; bottom: 150px; transform: translateX(-50%); width: min(480px, 40vw); padding: 12px 16px; font-size: 14px;`;
  const dlgName = document.createElement('div');
  dlgName.style.cssText = 'color: #f0c36a; font-weight: 600; margin-bottom: 4px;';
  const dlgText = document.createElement('div');
  const dlgHint = document.createElement('div');
  dlgHint.style.cssText = 'color: #9fb0c3; font-size: 12px; margin-top: 8px;';
  dialogueBox.append(dlgName, dlgText, dlgHint);

  // Red vignette when the player takes damage
  const hurtFlash = document.createElement('div');
  hurtFlash.style.cssText = `
    position: absolute;
    inset: 0;
    box-shadow: inset 0 0 120px 30px rgba(220, 38, 38, 0.65);
    opacity: 0;
    transition: opacity 0.35s ease-out;
  `;

  // Floating combat numbers
  const fxStyle = document.createElement('style');
  fxStyle.textContent = `
    @keyframes rpg-float {
      0%   { transform: translate(-50%, -50%) scale(1.35); opacity: 1; }
      20%  { transform: translate(-50%, -70%) scale(1); opacity: 1; }
      100% { transform: translate(-50%, -190%) scale(0.9); opacity: 0; }
    }
  `;
  document.head.appendChild(fxStyle);

  root.append(hurtFlash, topRight, bagPanel, gatherBarWrap, logBox, questBox, promptBox, dialogueBox);
  document.body.appendChild(root);

  const hpValEl = combatBox.querySelector('#hp-val');
  const hpMaxEl = combatBox.querySelector('#hp-max');
  const cmbXpEl = combatBox.querySelector('#cmb-xp');
  const dmgValEl = combatBox.querySelector('#dmg-val');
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

  function updateCombat({ hp, maxHp, combatXp, target, attackDamage }) {
    hpValEl.textContent = hp;
    if (attackDamage != null) dmgValEl.textContent = attackDamage;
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

  function setQuestTracker(lines) {
    questBox.style.display = lines ? 'block' : 'none';
    if (!lines) return;
    questBox.replaceChildren();
    lines.forEach((text, i) => {
      const row = document.createElement('div');
      row.textContent = text;
      if (i === 0) row.style.cssText = 'font-weight: 600; color: #f0c36a;';
      questBox.appendChild(row);
    });
  }

  let lastPrompt = null;
  function setPrompt(text) {
    if (text === lastPrompt) return;
    lastPrompt = text;
    promptBox.style.display = text ? 'block' : 'none';
    if (text) promptBox.textContent = text;
  }

  function showDialogue({ name, text, hint }) {
    dlgName.textContent = name;
    dlgText.textContent = text;
    dlgHint.textContent = hint;
    dialogueBox.style.display = 'block';
    setPrompt(null);
  }

  function hideDialogue() {
    dialogueBox.style.display = 'none';
  }

  function floatText(x, y, text, color = '#fde68a') {
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = `
      position: absolute;
      left: ${x + (Math.random() - 0.5) * 30}px;
      top: ${y}px;
      color: ${color};
      font: 700 20px/1 system-ui, sans-serif;
      text-shadow: 0 2px 0 #000, 0 0 6px rgba(0,0,0,0.6);
      animation: rpg-float 0.8s ease-out forwards;
    `;
    root.appendChild(el);
    setTimeout(() => el.remove(), 820);
  }

  let hurtTimeout = 0;
  function flashHurt() {
    hurtFlash.style.transition = 'none';
    hurtFlash.style.opacity = '1';
    clearTimeout(hurtTimeout);
    hurtTimeout = setTimeout(() => {
      hurtFlash.style.transition = 'opacity 0.35s ease-out';
      hurtFlash.style.opacity = '0';
    }, 60);
  }

  return {
    pushLog,
    floatText,
    flashHurt,
    setQuestTracker,
    setPrompt,
    showDialogue,
    hideDialogue,
    updateSkills,
    updateCombat,
    isBagOpen: () => bagOpen,
    setBagOpen,
    toggleBag() {
      setBagOpen(!bagOpen);
    },
  };
}
