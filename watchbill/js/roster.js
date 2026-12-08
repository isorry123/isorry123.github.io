/* ============================================================
   roster.js — crew roster tab
   ============================================================ */

function renderRoster() {
  const wrap = document.getElementById('rosterTableWrap');
  const { crew, stations } = App.state;

  if (crew.length === 0) {
    wrap.innerHTML = `<div class="empty-state">
      <p>No crew on the roster yet.</p>
      <p class="empty-sub">Add people below — you'll set their qualifications per watch station here too.</p>
    </div>`;
  } else {
    const rows = crew
      .map((person) => {
        const qualCells = stations
          .map((s) => {
            const level = qualLevel(person, s.id);
            return `<td>
              <select class="qual-select ${level}" data-person="${person.id}" data-station="${s.id}">
                <option value="none" ${level === 'none' ? 'selected' : ''}>—</option>
                <option value="UI" ${level === 'UI' ? 'selected' : ''}>Under Instruction</option>
                <option value="Q" ${level === 'Q' ? 'selected' : ''}>Qualified</option>
                <option value="EX" ${level === 'EX' ? 'selected' : ''}>Exempt (hand-pick only)</option>
              </select>
            </td>`;
          })
          .join('');
        return `<tr>
          <td class="col-name"><input class="cell-input cell-input--name" data-field="name" data-id="${person.id}" value="${escapeHtml(person.name)}" /></td>
          <td><input class="cell-input cell-input--narrow" data-field="rank" data-id="${person.id}" value="${escapeHtml(person.rank || '')}" /></td>
          <td>
            <select class="status-select status-${person.status}" data-field="status" data-id="${person.id}">
              <option value="available" ${person.status === 'available' ? 'selected' : ''}>Available</option>
              <option value="limited" ${person.status === 'limited' ? 'selected' : ''}>Limited</option>
              <option value="sick" ${person.status === 'sick' ? 'selected' : ''}>Sick / Incapacitated</option>
            </select>
          </td>
          ${qualCells}
          <td>${limitsButton(person)}</td>
          <td><button class="icon-btn danger" data-remove-person="${person.id}" title="Remove">✕</button></td>
        </tr>`;
      })
      .join('');

    const stationHeaders = stations.map((s) => `<th>${escapeHtml(s.name)}</th>`).join('');

    wrap.innerHTML = `<table class="data-table">
      <thead><tr>
        <th class="col-name">Name</th><th>Rank / Rate</th><th>Status</th>${stationHeaders}<th>Leave / can't stand</th><th></th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }

  const ed = document.getElementById('limitsEditor');
  const openP = window.__limitsOpen && getCrewById(window.__limitsOpen);
  ed.innerHTML = openP ? limitsEditor(openP) : '';
  wireRosterEvents();
  wireLimitsEvents();
}

/* ---------- Leave / liberty + can't-stand editor ---------- */

function limitsButton(person) {
  const n = (person.leave || []).length + (person.cantStand || []).length;
  const open = window.__limitsOpen === person.id;
  return `<button class="btn btn--mini ${n ? 'btn--has' : ''} ${open ? 'is-open' : ''}" data-limits="${person.id}">
    ${n ? limitsSummary(person) : 'Set'} ${open ? '▴' : '▾'}</button>`;
}

function limitsSummary(person) {
  const parts = [];
  const l = (person.leave || []).length;
  const c = (person.cantStand || []).length;
  if (l) parts.push(`${l} leave`);
  if (c) parts.push(`${c} can't stand`);
  return parts.join(' · ');
}

function limitsEditor(person) {
  const leave = (person.leave || [])
    .map((l, i) => `<span class="chip">${escapeHtml(fmtShortDate(l.from))}${l.to && l.to !== l.from ? ' – ' + escapeHtml(fmtShortDate(l.to)) : ''}
      <button class="chip-x" data-del-leave="${i}" title="Remove">✕</button></span>`)
    .join('') || '<span class="dim">None</span>';
  const cant = (person.cantStand || [])
    .map((r, i) => `<span class="chip">${escapeHtml(r.start)}–${escapeHtml(r.end)}
      <button class="chip-x" data-del-cant="${i}" title="Remove">✕</button></span>`)
    .join('') || '<span class="dim">None</span>';
  const d = App.state.meta.date || todayIso();
  return `<div class="panel limits-panel">
    <div class="limits-head"><h2>${escapeHtml(personLabel(person))} — leave &amp; can't stand</h2>
      <button class="icon-btn" data-close-limits title="Close">✕</button></div>
    <div class="limits" data-person="${person.id}">
      <div class="limits-col">
        <h4>Leave / liberty <span class="dim">— whole days they're away</span></h4>
        <div class="chips">${leave}</div>
        <div class="limits-add">
          <label>From <input type="date" class="lv-from" value="${d}" /></label>
          <label>To <input type="date" class="lv-to" value="${d}" /></label>
          <button class="btn btn--mini btn--primary" data-add-leave>Add leave</button>
        </div>
      </div>
      <div class="limits-col">
        <h4>Can't stand <span class="dim">— times of day, every day</span></h4>
        <div class="chips">${cant}</div>
        <div class="limits-add">
          <button class="btn btn--mini" data-quick-cant="00:00-04:00">No mid watch</button>
          <button class="btn btn--mini" data-quick-cant="20:00-08:00">No nights</button>
        </div>
        <div class="limits-add">
          <label>From <input type="time" class="cs-start" value="00:00" /></label>
          <label>To <input type="time" class="cs-end" value="04:00" /></label>
          <button class="btn btn--mini btn--primary" data-add-cant>Add time</button>
        </div>
      </div>
    </div>
  </div>`;
}

function afterLimitsChange() {
  App.save();
  renderRoster();
  if (typeof renderWatchbill === 'function') renderWatchbill();
}

function wireLimitsEvents() {
  const wrap = document.getElementById('rosterTableWrap');
  wrap.querySelectorAll('[data-limits]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const id = e.currentTarget.dataset.limits;
      window.__limitsOpen = window.__limitsOpen === id ? null : id;
      renderRoster();
      const ed = document.getElementById('limitsEditor');
      if (window.__limitsOpen) ed.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  });
  const ed = document.getElementById('limitsEditor');
  const close = ed.querySelector('[data-close-limits]');
  if (close) close.addEventListener('click', () => { window.__limitsOpen = null; renderRoster(); });
  const box = ed.querySelector('.limits');
  if (!box) return;
  const person = getCrewById(box.dataset.person);
  if (!person) return;
  if (!person.leave) person.leave = [];
  if (!person.cantStand) person.cantStand = [];

  box.querySelector('[data-add-leave]').addEventListener('click', () => {
    let from = box.querySelector('.lv-from').value;
    let to = box.querySelector('.lv-to').value || from;
    if (!from) return;
    if (to < from) [from, to] = [to, from];
    person.leave.push({ from, to });
    person.leave.sort((a, b) => a.from.localeCompare(b.from));
    afterLimitsChange();
  });
  const addCant = (start, end) => {
    if (!start || !end || start === end) return;
    if (person.cantStand.some((r) => r.start === start && r.end === end)) return;
    person.cantStand.push({ start, end });
    afterLimitsChange();
  };
  box.querySelector('[data-add-cant]').addEventListener('click', () => {
    addCant(box.querySelector('.cs-start').value, box.querySelector('.cs-end').value);
  });
  box.querySelectorAll('[data-quick-cant]').forEach((b) => {
    b.addEventListener('click', () => {
      const [s0, e0] = b.dataset.quickCant.split('-');
      addCant(s0, e0);
    });
  });
  box.querySelectorAll('[data-del-leave]').forEach((b) => {
    b.addEventListener('click', () => { person.leave.splice(+b.dataset.delLeave, 1); afterLimitsChange(); });
  });
  box.querySelectorAll('[data-del-cant]').forEach((b) => {
    b.addEventListener('click', () => { person.cantStand.splice(+b.dataset.delCant, 1); afterLimitsChange(); });
  });
}

function wireRosterEvents() {
  const wrap = document.getElementById('rosterTableWrap');

  wrap.querySelectorAll('.cell-input').forEach((el) => {
    el.addEventListener('change', (e) => {
      const person = getCrewById(e.target.dataset.id);
      if (!person) return;
      person[e.target.dataset.field] = e.target.value.trim();
      App.save();
    });
  });

  wrap.querySelectorAll('.status-select').forEach((el) => {
    el.addEventListener('change', (e) => {
      const person = getCrewById(e.target.dataset.id);
      if (!person) return;
      person.status = e.target.value;
      App.save();
      renderRoster();
      if (typeof renderWatchbill === 'function') renderWatchbill();
      if (typeof renderSwap === 'function') renderSwap();
    });
  });

  wrap.querySelectorAll('.qual-select').forEach((el) => {
    el.addEventListener('change', (e) => {
      const person = getCrewById(e.target.dataset.person);
      if (!person) return;
      if (!person.quals) person.quals = {};
      const val = e.target.value;
      if (val === 'none') delete person.quals[e.target.dataset.station];
      else person.quals[e.target.dataset.station] = val;
      App.save();
      renderRoster();
      if (typeof renderWatchbill === 'function') renderWatchbill();
    });
  });

  wrap.querySelectorAll('[data-remove-person]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const id = e.currentTarget.dataset.removePerson;
      const person = getCrewById(id);
      if (!person) return;
      if (!confirm(`Remove ${person.name} from the roster? This also clears them from the watchbill.`)) return;
      App.state.crew = App.state.crew.filter((c) => c.id !== id);
      Object.values(App.state.assignments).forEach((day) => {
        Object.values(day).forEach((slots) => {
          Object.values(slots).forEach((slot) => {
            if (slot.primary === id) slot.primary = null;
            if (slot.ui === id) slot.ui = null;
          });
        });
      });
      App.save();
      renderRoster();
      if (typeof renderWatchbill === 'function') renderWatchbill();
      if (typeof renderSwap === 'function') renderSwap();
    });
  });
}

function addCrewMember(name, rank) {
  if (!name || !name.trim()) return;
  App.state.crew.push({
    id: uid('cr'),
    name: name.trim(),
    rank: (rank || '').trim(),
    status: 'available',
    quals: {},
  });
  App.save();
  renderRoster();
  if (typeof renderSwap === 'function') renderSwap();
  if (typeof renderWatchbill === 'function') renderWatchbill();
}

/* Fill the roster with a made-up crew so people can try the tool. */
function loadExampleCrew() {
  if (App.state.crew.length && !confirm('Add 19 example crew members to your roster? Your current roster is kept.')) return;
  const names = [
    ['Alvarez', 'LT'], ['Brooks', 'LTJG'], ['Chen', 'ENS'], ['Diaz', 'QM1'], ['Ellis', 'QM2'], ['Foster', 'BM2'],
    ['Grant', 'SN'], ['Hayes', 'SN'], ['Ibarra', 'MM1'], ['Jordan', 'MM2'], ['Kim', 'FN'], ['Lopez', 'SR'],
    ['Moore', 'ET2'], ['Nguyen', 'BM3'], ['Ortiz', 'SN'], ['Patel', 'MM3'], ['Quinn', 'SA'], ['Reyes', 'FA'],
  ];
  const st = App.state.stations;
  const n = st.length || 1;
  // Stations on the other bills (duty, shifts) get quals too.
  const otherStations = Object.values(App.state.bills || {}).flatMap((b) => b.stations || []);
  names.forEach(([name, rank], i) => {
    const quals = {};
    if (st.length) {
      quals[st[i % n].id] = 'Q';                          // home station
      if (i % 2 === 0) quals[st[(i + 2) % n].id] = 'Q';   // half are dual-qualified
      if (i % 3 === 1) quals[st[(i + 1) % n].id] = 'UI';  // some are breaking in
    }
    otherStations.forEach((os, j) => {
      const r = (i + j * 5) % 18;
      if (r < 10) quals[os.id] = 'Q';
      else if (r < 12) quals[os.id] = 'UI';
    });
    App.state.crew.push({ id: uid('cr'), name, rank, status: 'available', quals });
  });
  // Show off leave and can't-stand times on a couple of people.
  const iso = (d) => { const x = dayDateObj(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const added = App.state.crew.slice(-names.length);
  const grant = added.find((c) => c.name === 'Grant');
  if (grant) grant.leave = [{ from: iso(1), to: iso(3) }];
  const hayes = added.find((c) => c.name === 'Hayes');
  if (hayes) hayes.cantStand = [{ start: '00:00', end: '04:00' }];
  // One department head, to show how Exempt works.
  if (st.length) {
    const quals = {};
    quals[st[0].id] = 'EX';
    App.state.crew.push({ id: uid('cr'), name: 'Sato', rank: 'LCDR', status: 'available', quals });
  }
  App.save();
  renderAll();
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
