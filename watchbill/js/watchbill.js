/* ============================================================
   watchbill.js — bill settings, period management, the grid,
   the "who isn't auto-scheduled" notice, and the watch-load table
   ============================================================ */

function renderWatchbill() {
  ensureAssignmentSlots();
  renderBillSettings();
  renderPeriodsEditor();
  renderWatchbillGrid();
}

function renderBillSettings() {
  const days = document.getElementById('billDays');
  const rest = document.getElementById('minRest');
  if (days) days.value = dayCount();
  if (rest) rest.value = App.state.meta.minRestHours;
}

function renderPeriodsEditor() {
  const wrap = document.getElementById('periodsWrap');
  const rows = App.state.periods
    .map(
      (p, idx) => `<tr>
        <td><input class="cell-input" data-pfield="label" data-id="${p.id}" value="${escapeHtml(p.label)}" /></td>
        <td><input class="cell-input cell-input--time" type="time" data-pfield="start" data-id="${p.id}" value="${p.start}" /></td>
        <td><input class="cell-input cell-input--time" type="time" data-pfield="end" data-id="${p.id}" value="${p.end === '24:00' ? '00:00' : p.end}" /></td>
        <td class="mono dim">${periodHours(p)} h${isNightPeriod(p) ? ' · night' : ''}</td>
        <td class="nowrap">
          <button class="icon-btn" data-move-period="up" data-id="${p.id}" ${idx === 0 ? 'disabled' : ''} title="Move earlier">↑</button>
          <button class="icon-btn" data-move-period="down" data-id="${p.id}" ${idx === App.state.periods.length - 1 ? 'disabled' : ''} title="Move later">↓</button>
          <button class="icon-btn danger" data-remove-period="${p.id}" title="Remove">✕</button>
        </td>
      </tr>`
    )
    .join('');

  wrap.innerHTML = `<table class="data-table data-table--compact">
    <thead><tr><th>Watch</th><th>Start</th><th>End</th><th>Length</th><th></th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;

  wrap.querySelectorAll('.cell-input').forEach((el) => {
    el.addEventListener('change', (e) => {
      const p = App.state.periods.find((x) => x.id === e.target.dataset.id);
      if (!p) return;
      p[e.target.dataset.pfield] = e.target.value;
      App.save();
      renderWatchbill();
    });
  });

  wrap.querySelectorAll('[data-move-period]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const id = e.currentTarget.dataset.id;
      const dir = e.currentTarget.dataset.movePeriod;
      const list = App.state.periods;
      const i = list.findIndex((p) => p.id === id);
      const j = dir === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      App.save();
      renderWatchbill();
    });
  });

  wrap.querySelectorAll('[data-remove-period]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const id = e.currentTarget.dataset.removePeriod;
      if (!confirm('Remove this watch period from the bill?')) return;
      App.state.periods = App.state.periods.filter((p) => p.id !== id);
      Object.values(App.state.assignments).forEach((day) => { delete day[id]; });
      App.save();
      renderWatchbill();
      if (typeof renderSwap === 'function') renderSwap();
    });
  });
}

function addPeriod(label, start, end) {
  if (!label || !label.trim()) return;
  App.state.periods.push({ id: uid('pd'), label: label.trim(), start: start || '00:00', end: end || '00:00' });
  App.save();
  renderWatchbill();
}

function setBillDays(n) {
  App.state.meta.days = Math.max(1, Math.min(MAX_DAYS, parseInt(n, 10) || 1));
  ensureAssignmentSlots();
  App.save();
  renderWatchbill();
  if (typeof renderSwap === 'function') renderSwap();
}

function setMinRest(h) {
  const v = parseFloat(h);
  App.state.meta.minRestHours = isNaN(v) ? 4 : Math.max(0, Math.min(24, v));
  App.save();
  renderWatchbill();
}

/* Dropdown options for one seat. Main seat lists Qualified and Exempt
   people; trainee seat lists Under Instruction people. Exempt and Limited
   people can be picked by hand — the auto-rotate just won't pick them. */
function personOptionsFor(day, period, stationId, role, currentValue, load) {
  const win = shiftWindow(day, period);
  const key = `${day}|${period.id}|${stationId}|${role}`;
  const options = ['<option value="">— gap —</option>'];
  App.state.crew.forEach((p) => {
    const lvl = qualLevel(p, stationId);
    const fits = role === 'ui' ? lvl === 'UI' : lvl === 'Q' || lvl === 'EX';
    if (!fits) return;
    const isCurrent = p.id === currentValue;
    const busy = !isCurrent && restGap(load, p.id, win, key) < 0;
    const sick = !isCurrent && p.status === 'sick';
    let tag = '';
    if (p.status !== 'available') tag = ` (${p.status})`;
    else if (busy) tag = ' (on watch)';
    else if (lvl === 'EX') tag = ' (exempt)';
    options.push(
      `<option value="${p.id}" ${isCurrent ? 'selected' : ''} ${busy || sick ? 'disabled' : ''}>${escapeHtml(p.name)}${escapeHtml(tag)}</option>`
    );
  });
  return options.join('');
}

function renderWatchbillGrid() {
  const wrap = document.getElementById('watchbillGridWrap');
  const { periods, stations } = App.state;

  if (stations.length === 0 || periods.length === 0) {
    wrap.innerHTML = `<div class="empty-state">
      <p>Add at least one watch station and one watch period to build the bill.</p>
    </div>`;
    renderSkipNotice();
    renderLoadTable();
    return;
  }

  const load = buildLoad();
  const shortRest = shortRestKeys();
  const ordered = periodsByTime();

  const headerCells = ordered
    .map((p) => `<th><span class="watch-label">${escapeHtml(p.label)}</span><span class="watch-time">${p.start}–${p.end === '24:00' ? '00:00' : p.end}</span></th>`)
    .join('');

  const sheets = dayIndexes().map((d) => {
    const bodyRows = stations
      .map((station) => {
        const cells = ordered
          .map((period) => {
            const slot = getSlot(d, period.id, station.id);
            const gap = !slot.primary;
            const warnP = shortRest.has(`${d}|${period.id}|${station.id}|primary`);
            const warnU = shortRest.has(`${d}|${period.id}|${station.id}|ui`);
            const uiRow = station.allowUI
              ? `<div class="seat seat--ui ${warnU ? 'seat--warn' : ''} ${slot.ui ? '' : 'seat--empty'}"><span class="seat-tag">UI</span>
                  <select class="cell-select cell-select--ui" data-role="ui" data-day="${d}" data-period="${period.id}" data-station="${station.id}">
                   ${personOptionsFor(d, period, station.id, 'ui', slot.ui, load)}
                  </select></div>`
              : '';
            return `<td class="${gap ? 'cell-gap' : ''}">
              <div class="seat ${warnP ? 'seat--warn' : ''}">
                <select class="cell-select" data-role="primary" data-day="${d}" data-period="${period.id}" data-station="${station.id}">
                  ${personOptionsFor(d, period, station.id, 'primary', slot.primary, load)}
                </select></div>
              ${uiRow}
            </td>`;
          })
          .join('');
        return `<tr><th class="row-label">${escapeHtml(station.name)}</th>${cells}</tr>`;
      })
      .join('');

    return `<div class="bill-sheet">
      <div class="bill-sheet__head">
        <div>
          <div class="bill-sheet__unit">${escapeHtml(App.state.meta.unit)}</div>
          <div class="bill-sheet__title">Watch, Quarter &amp; Station Bill</div>
        </div>
        <div class="bill-sheet__date">${escapeHtml(dayCount() > 1 ? dayLabel(d) : dayDate(d))}</div>
      </div>
      <div class="grid-scroll">
        <table class="watch-grid">
          <thead><tr><th class="corner">Station</th>${headerCells}</tr></thead>
          <tbody>${bodyRows}</tbody>
        </table>
      </div>
    </div>`;
  });

  wrap.innerHTML = sheets.join('') + `
    <p class="legend">
      <span class="legend-item"><span class="legend-dot legend-dot--gap"></span> Unfilled — needs a qualified, available person</span>
      <span class="legend-item"><span class="legend-dot legend-dot--warn"></span> Short rest — less than ${App.state.meta.minRestHours} h off between watches</span>
      <span class="legend-item"><span class="seat-tag">UI</span> Trainee seat (under instruction)</span>
    </p>`;

  wrap.querySelectorAll('.cell-select').forEach((el) => {
    el.addEventListener('change', (e) => {
      const { day, period, station, role } = e.target.dataset;
      const slot = getSlot(day, period, station);
      slot[role] = e.target.value || null;
      App.save();
      renderWatchbillGrid();
      if (typeof renderGapSummary === 'function') renderGapSummary();
    });
  });

  renderSkipNotice();
  renderLoadTable();
}

/* Plain-English list of who the auto-rotate is leaving out, and why. */
function renderSkipNotice() {
  const wrap = document.getElementById('skipNotice');
  if (!wrap) return;
  const list = notAutoScheduled();
  if (!list.length) {
    wrap.innerHTML = '';
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  wrap.innerHTML = `<div class="notice">
    <strong>Not auto-scheduled:</strong>
    ${list.map((x) => `<span class="chip">${escapeHtml(x.person.name)} <em>${escapeHtml(x.reason)}</em></span>`).join(' ')}
    <div class="notice-sub">Auto-Rotate leaves these people out on purpose. You can still put an Exempt or Limited person on a watch by picking them from the dropdown.</div>
  </div>`;
}

/* Hours / watches / nights per person, so fairness is visible. */
function renderLoadTable() {
  const wrap = document.getElementById('loadTableWrap');
  if (!wrap) return;
  const { crew } = App.state;
  if (!crew.length) {
    wrap.innerHTML = `<p class="empty-sub">Add crew on the Roster tab to see the watch load.</p>`;
    return;
  }
  const load = buildLoad();
  const shortRest = shortRestKeys();
  const rows = crew
    .map((p) => {
      const L = load[p.id] || { hours: 0, watches: 0, nights: 0, shifts: [] };
      const shorts = L.shifts.filter((s) => shortRest.has(s.key)).length;
      return { p, L, shorts };
    })
    .sort((a, b) => b.L.hours - a.L.hours || a.p.name.localeCompare(b.p.name));
  const max = Math.max(1, ...rows.map((r) => r.L.hours));
  wrap.innerHTML = `<table class="data-table data-table--compact">
    <thead><tr><th>Name</th><th>Status</th><th>Hours</th><th></th><th>Watches</th><th>Night watches</th><th>Short rest</th></tr></thead>
    <tbody>${rows
      .map(
        ({ p, L, shorts }) => `<tr>
        <td>${escapeHtml(personLabel(p))}</td>
        <td class="status-txt status-${p.status}">${escapeHtml(p.status)}</td>
        <td class="mono">${L.hours}</td>
        <td class="bar-cell"><span class="bar" style="width:${(L.hours / max) * 100}%"></span></td>
        <td class="mono">${L.watches}</td>
        <td class="mono">${L.nights}</td>
        <td class="mono ${shorts ? 'warn-txt' : 'dim'}">${shorts || '—'}</td>
      </tr>`
      )
      .join('')}</tbody>
  </table>`;
}
