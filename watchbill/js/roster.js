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
          <td><input class="cell-input" data-field="name" data-id="${person.id}" value="${escapeHtml(person.name)}" /></td>
          <td><input class="cell-input cell-input--narrow" data-field="rank" data-id="${person.id}" value="${escapeHtml(person.rank || '')}" /></td>
          <td>
            <select class="status-select status-${person.status}" data-field="status" data-id="${person.id}">
              <option value="available" ${person.status === 'available' ? 'selected' : ''}>Available</option>
              <option value="limited" ${person.status === 'limited' ? 'selected' : ''}>Limited</option>
              <option value="sick" ${person.status === 'sick' ? 'selected' : ''}>Sick / Incapacitated</option>
            </select>
          </td>
          ${qualCells}
          <td><button class="icon-btn danger" data-remove-person="${person.id}" title="Remove">✕</button></td>
        </tr>`;
      })
      .join('');

    const stationHeaders = stations.map((s) => `<th>${escapeHtml(s.name)}</th>`).join('');

    wrap.innerHTML = `<table class="data-table">
      <thead><tr>
        <th>Name</th><th>Rank / Rate</th><th>Status</th>${stationHeaders}<th></th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }

  wireRosterEvents();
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
