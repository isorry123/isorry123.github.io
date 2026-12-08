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
  const month = document.getElementById('billMonth');
  if (month) {
    const d = App.state.meta.date || '';
    const whole = d.endsWith('-01') && dayCount() === daysInMonth(d);
    month.value = whole ? d.slice(0, 7) : '';
  }
}

/* "Whole month" picker: first day = the 1st, days = length of that month. */
function setBillMonth(yyyyMm) {
  if (!yyyyMm) return;
  const date = yyyyMm + '-01';
  App.state.meta.date = date;
  document.getElementById('billDate').value = date;
  setBillDays(daysInMonth(date));
}

/* Quick setup: replace the watch periods with even shifts. */
function applyShiftPattern(hours, start) {
  const h = parseFloat(hours);
  if (!h || h <= 0 || h > 24 || (24 / h) % 1 !== 0) {
    alert('Pick a shift length that divides the day evenly: 24, 12, 8, 6, 4, 3 or 2 hours.');
    return;
  }
  if (!confirm(`Replace the watch periods with ${24 / h} shift${h === 24 ? '' : 's'} of ${h} hours, starting at ${start}? This clears the current assignments.`)) return;
  const names = { 1: ['Duty Day'], 2: ['Day', 'Night'], 3: ['Day', 'Swing', 'Night'] };
  const n = 24 / h;
  const s0 = toMinutes(start || '08:00');
  const fmt = (m) => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  App.state.periods = Array.from({ length: n }, (_, i) => ({
    id: uid('pd'),
    label: (names[n] && names[n][i]) || `Shift ${i + 1}`,
    start: fmt(s0 + i * h * 60),
    end: fmt(s0 + (i + 1) * h * 60),
  }));
  App.state.assignments = {};
  ensureAssignmentSlots();
  App.save();
  renderWatchbill();
  if (typeof renderSwap === 'function') renderSwap();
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
    const blocked = blockedReason(p, day, period);
    let tag = '';
    if (blocked) tag = ` (${blocked})`;
    else if (p.status !== 'available') tag = ` (${p.status})`;
    else if (busy) tag = ' (on watch)';
    else if (lvl === 'EX') tag = ' (exempt)';
    options.push(
      `<option value="${p.id}" ${isCurrent ? 'selected' : ''} ${busy || sick || (blocked && !isCurrent) ? 'disabled' : ''}>${escapeHtml(p.name)}${escapeHtml(tag)}</option>`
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

  // Few seats per day (24-hour duty, 8-hour shifts): one compact month
  // calendar, days down the side. Otherwise one sheet per day.
  if (stations.length * ordered.length <= 6) {
    renderCalendarSheet(wrap, load, shortRest, ordered);
  } else {
    renderDailySheets(wrap, load, shortRest, ordered);
  }

  wrap.insertAdjacentHTML('beforeend', `
    <p class="legend">
      <span class="legend-item"><span class="legend-dot legend-dot--gap"></span> Unfilled — needs a qualified, available person</span>
      <span class="legend-item"><span class="legend-dot legend-dot--warn"></span> Short rest — less than ${App.state.meta.minRestHours} h off between watches</span>
      <span class="legend-item"><span class="legend-dot legend-dot--conflict"></span> Conflict — person is on leave or can't stand that time</span>
      <span class="legend-item"><span class="seat-tag">UI</span> Trainee seat (under instruction)</span>
    </p>`);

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

/* One seat cell: main-seat dropdown plus the trainee seat if allowed. */
function seatCellHtml(d, period, station, load, shortRest, conflicts) {
  const slot = getSlot(d, period.id, station.id);
  const kP = `${d}|${period.id}|${station.id}|primary`;
  const kU = `${d}|${period.id}|${station.id}|ui`;
  const warnP = conflicts.has(kP) ? 'seat--conflict' : shortRest.has(kP) ? 'seat--warn' : '';
  const warnU = conflicts.has(kU) ? 'seat--conflict' : shortRest.has(kU) ? 'seat--warn' : '';
  const uiRow = station.allowUI
    ? `<div class="seat seat--ui ${warnU} ${slot.ui ? '' : 'seat--empty'}"><span class="seat-tag">UI</span>
        <select class="cell-select cell-select--ui" data-role="ui" data-day="${d}" data-period="${period.id}" data-station="${station.id}">
         ${personOptionsFor(d, period, station.id, 'ui', slot.ui, load)}
        </select></div>`
    : '';
  return `<td class="${slot.primary ? '' : 'cell-gap'}">
    <div class="seat ${warnP}">
      <select class="cell-select" data-role="primary" data-day="${d}" data-period="${period.id}" data-station="${station.id}">
        ${personOptionsFor(d, period, station.id, 'primary', slot.primary, load)}
      </select></div>
    ${uiRow}
  </td>`;
}

function sheetHead(dateText) {
  return `<div class="bill-sheet__head">
    <div>
      <div class="bill-sheet__unit">${escapeHtml(App.state.meta.unit)}</div>
      <div class="bill-sheet__title">${escapeHtml(App.state.meta.billName || 'Watch, Quarter & Station Bill')}</div>
    </div>
    <div class="bill-sheet__date">${escapeHtml(dateText)}</div>
  </div>`;
}

function fmtTime(t) { return t === '24:00' ? '00:00' : t; }

function renderCalendarSheet(wrap, load, shortRest, ordered) {
  const conflicts = conflictKeys();
  const { stations } = App.state;
  const multiSt = stations.length > 1;
  const cols = [];
  stations.forEach((st) => ordered.forEach((p) => cols.push({ st, p })));
  const head = cols
    .map(({ st, p }) => `<th>${multiSt ? `<span class="watch-label">${escapeHtml(st.name)}</span>` : ''}
      <span class="${multiSt ? 'watch-sub' : 'watch-label'}">${escapeHtml(ordered.length > 1 || !multiSt ? p.label : '')}</span>
      <span class="watch-time">${p.start}–${fmtTime(p.end)}</span></th>`)
    .join('');
  const rows = dayIndexes()
    .map((d) => {
      const dt = dayDateObj(d);
      const wk = isWeekendDay(d);
      return `<tr class="${wk ? 'row-weekend' : ''}">
        <th class="row-label row-date"><span class="date-wd">${dt.toLocaleDateString(undefined, { weekday: 'short' })}</span> ${dt.getDate()} ${dt.toLocaleDateString(undefined, { month: 'short' })}</th>
        ${cols.map(({ st, p }) => seatCellHtml(d, p, st, load, shortRest, conflicts)).join('')}
      </tr>`;
    })
    .join('');
  const first = dayDateObj(0);
  const last = dayDateObj(dayCount() - 1);
  const range = `${first.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} – ${last.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  wrap.innerHTML = `<div class="bill-sheet bill-sheet--calendar">
    ${sheetHead(range)}
    <div class="grid-scroll">
      <table class="watch-grid watch-grid--calendar">
        <thead><tr><th class="corner">${multiSt ? 'Day' : escapeHtml(stations[0].name)}</th>${head}</tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>`;
}

function renderDailySheets(wrap, load, shortRest, ordered) {
  const conflicts = conflictKeys();
  const { stations } = App.state;
  const headerCells = ordered
    .map((p) => `<th><span class="watch-label">${escapeHtml(p.label)}</span><span class="watch-time">${p.start}–${fmtTime(p.end)}</span></th>`)
    .join('');

  const sheets = dayIndexes().map((d) => {
    const bodyRows = stations
      .map((station) => `<tr><th class="row-label">${escapeHtml(station.name)}</th>${ordered
        .map((period) => seatCellHtml(d, period, station, load, shortRest, conflicts))
        .join('')}</tr>`)
      .join('');
    return `<div class="bill-sheet">
      ${sheetHead(dayCount() > 1 ? dayLabel(d) : dayDate(d))}
      <div class="grid-scroll">
        <table class="watch-grid">
          <thead><tr><th class="corner">Station</th>${headerCells}</tr></thead>
          <tbody>${bodyRows}</tbody>
        </table>
      </div>
    </div>`;
  });
  wrap.innerHTML = sheets.join('');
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
    <div class="notice-sub">Auto-Rotate leaves these people out on purpose (leave and can't-stand times only for those dates and hours). You can still hand-pick an Exempt or Limited person from the dropdown.</div>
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
      const L = load[p.id] || { hours: 0, watches: 0, nights: 0, weekends: 0, shifts: [] };
      const shorts = L.shifts.filter((s) => shortRest.has(s.key)).length;
      return { p, L, shorts };
    })
    .sort((a, b) => b.L.hours - a.L.hours || a.p.name.localeCompare(b.p.name));
  const max = Math.max(1, ...rows.map((r) => r.L.hours));
  wrap.innerHTML = `<table class="data-table data-table--compact">
    <thead><tr><th>Name</th><th>Status</th><th>Hours</th><th></th><th>Watches</th><th>Night watches</th><th>Weekend</th><th>Short rest</th></tr></thead>
    <tbody>${rows
      .map(
        ({ p, L, shorts }) => `<tr>
        <td>${escapeHtml(personLabel(p))}</td>
        <td class="status-txt status-${p.status}">${escapeHtml(p.status)}</td>
        <td class="mono">${L.hours}</td>
        <td class="bar-cell"><span class="bar" style="width:${(L.hours / max) * 100}%"></span></td>
        <td class="mono">${L.watches}</td>
        <td class="mono">${L.nights}</td>
        <td class="mono">${L.weekends || 0}</td>
        <td class="mono ${shorts ? 'warn-txt' : 'dim'}">${shorts || '—'}</td>
      </tr>`
      )
      .join('')}</tbody>
  </table>`;
}
