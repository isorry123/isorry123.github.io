// DOM HUD: health, damage, quest tracker, interact prompt, dialogue, toasts.
const CSS = `
.hud { position: fixed; font: 13px/1.45 system-ui, sans-serif; color: #e6edf3; pointer-events: none; z-index: 10; }
.hud-panel { background: rgba(15, 20, 28, 0.72); border-radius: 6px; padding: 8px 12px; }
#hud-vitals { left: 12px; bottom: 12px; width: 220px; }
#hud-hp-track { height: 10px; border-radius: 5px; background: #2b3340; overflow: hidden; margin: 6px 0; }
#hud-hp-fill { height: 100%; width: 100%; background: #d9534f; transition: width .15s; }
#hud-quest { top: 12px; right: 12px; max-width: 260px; border-left: 3px solid #f0c36a; }
#hud-prompt { left: 50%; bottom: 190px; transform: translateX(-50%); }
#hud-dialogue { left: 50%; bottom: 24px; transform: translateX(-50%); width: min(560px, 90vw); padding: 14px 18px; font-size: 15px; }
#hud-dialogue b { display: block; color: #f0c36a; margin-bottom: 4px; }
#hud-dialogue small { display: block; margin-top: 10px; color: #9fb0c3; font-size: 12px; }
#hud-toast { left: 50%; top: 64px; transform: translateX(-50%); font-size: 15px; }
#hud-flash { inset: 0; background: radial-gradient(transparent 55%, rgba(200, 30, 30, .55)); opacity: 0; transition: opacity .35s; }
`;

export function createHud() {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  const make = (id, panel = true) => {
    const d = document.createElement('div');
    d.id = id;
    d.className = 'hud' + (panel ? ' hud-panel' : '');
    document.body.append(d);
    return d;
  };

  const vitals = make('hud-vitals');
  vitals.innerHTML =
    '<div>Health <span data-hp></span></div>' +
    '<div id="hud-hp-track"><div id="hud-hp-fill"></div></div>' +
    '<div>Damage: <span data-dmg></span></div>';
  const hpText = vitals.querySelector('[data-hp]');
  const hpFill = vitals.querySelector('#hud-hp-fill');
  const dmgText = vitals.querySelector('[data-dmg]');

  const questEl = make('hud-quest');
  const promptEl = make('hud-prompt');
  const dialogueEl = make('hud-dialogue');
  const toastEl = make('hud-toast');
  const flashEl = make('hud-flash', false);
  for (const e of [questEl, promptEl, dialogueEl, toastEl]) e.style.display = 'none';

  let toastTimer = 0;
  let flashTimer = 0;
  let dialogueOpen = false;

  return {
    setHp(hp, max) {
      hpText.textContent = `${Math.ceil(hp)} / ${max}`;
      hpFill.style.width = `${(hp / max) * 100}%`;
    },
    setDamage(n) {
      dmgText.textContent = n;
    },
    setQuest(html) {
      questEl.style.display = html ? 'block' : 'none';
      if (html) questEl.innerHTML = html;
    },
    setPrompt(text) {
      promptEl.style.display = text && !dialogueOpen ? 'block' : 'none';
      if (text) promptEl.textContent = text;
    },
    showDialogue(name, text, hint) {
      dialogueOpen = true;
      promptEl.style.display = 'none';
      dialogueEl.innerHTML = `<b>${name}</b>${text}<small>${hint}</small>`;
      dialogueEl.style.display = 'block';
    },
    hideDialogue() {
      dialogueOpen = false;
      dialogueEl.style.display = 'none';
    },
    toast(text, ms = 3000) {
      toastEl.textContent = text;
      toastEl.style.display = 'block';
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => (toastEl.style.display = 'none'), ms);
    },
    flashDamage() {
      flashEl.style.opacity = '1';
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => (flashEl.style.opacity = '0'), 120);
    },
  };
}
