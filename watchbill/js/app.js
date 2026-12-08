/* ============================================================
   app.js — tab navigation, form wiring, boot
   ============================================================ */

function switchTab(tabId) {
  window.scrollTo(0, 0);
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabId));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + tabId));
}

function wireMasthead() {
  const unitInput = document.getElementById('unitName');
  const dateInput = document.getElementById('billDate');

  unitInput.addEventListener('change', (e) => {
    App.state.meta.unit = e.target.value.trim() || 'UNNAMED UNIT';
    App.save();
    renderWatchbill();
  });
  dateInput.addEventListener('change', (e) => {
    App.state.meta.date = e.target.value;
    App.save();
    renderWatchbill();
  });
}

function wireForms() {
  document.getElementById('addCrewForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('newCrewName');
    const rank = document.getElementById('newCrewRank');
    addCrewMember(name.value, rank.value);
    name.value = '';
    rank.value = '';
    name.focus();
  });

  document.getElementById('addStationForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('newStationName');
    addStation(name.value);
    name.value = '';
    name.focus();
  });

  document.getElementById('addPeriodForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const label = document.getElementById('newPeriodLabel');
    const start = document.getElementById('newPeriodStart');
    const end = document.getElementById('newPeriodEnd');
    addPeriod(label.value, start.value, end.value);
    label.value = '';
  });

  document.getElementById('autoRotateAllBtn').addEventListener('click', () => {
    if (confirm('Regenerate the entire watchbill? This replaces all current assignments.')) {
      autoRotate('all');
      renderWatchbillGrid();
      renderSwap();
    }
  });

  document.getElementById('autoRotateEmptyBtn').addEventListener('click', () => {
    autoRotate('empty');
    renderWatchbillGrid();
    renderSwap();
  });

  document.getElementById('clearWatchbillBtn').addEventListener('click', () => {
    if (confirm('Clear every assignment in the watchbill? Roster and stations are kept — only the grid empties out.')) {
      clearWatchbill();
      renderWatchbillGrid();
      renderSwap();
    }
  });

  document.getElementById('billMonth').addEventListener('change', (e) => setBillMonth(e.target.value));
  document.getElementById('applyShiftsBtn').addEventListener('click', () => {
    applyShiftPattern(document.getElementById('shiftLen').value, document.getElementById('shiftStart').value);
  });

  document.getElementById('billSelect').addEventListener('change', (e) => {
    switchBill(e.target.value);
    renderAll();
  });
  document.getElementById('newBillSelect').addEventListener('change', (e) => {
    const key = e.target.value;
    e.target.value = '';
    if (!key) return;
    createBill(key);
    renderAll();
    switchTab(App.state.crew.length ? 'stations' : 'roster');
  });
  document.getElementById('renameBillBtn').addEventListener('click', () => {
    const name = prompt('Name this bill:', App.state.meta.billName);
    if (name && name.trim()) {
      App.state.meta.billName = name.trim();
      App.save();
      renderAll();
    }
  });
  document.getElementById('deleteBillBtn').addEventListener('click', () => {
    if (listBills().length < 2) {
      alert('This is your only bill. Use Clear on the Watchbill tab to empty it, or start a new bill first.');
      return;
    }
    if (!confirm(`Delete "${App.state.meta.billName}"? Its stations, watches and assignments are removed. Your roster is kept.`)) return;
    deleteActiveBill();
    renderAll();
  });

  document.getElementById('billDays').addEventListener('change', (e) => setBillDays(e.target.value));
  document.getElementById('minRest').addEventListener('change', (e) => setMinRest(e.target.value));

  document.querySelectorAll('[data-goto]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      switchTab(el.dataset.goto);
    });
  });
  document.querySelectorAll('[data-example-crew]').forEach((el) => {
    el.addEventListener('click', () => {
      loadExampleCrew();
      switchTab('roster');
    });
  });

  document.getElementById('exportPdfBtn').addEventListener('click', exportToPdf);

  document.getElementById('exportJsonBtn').addEventListener('click', exportDataAsJson);

  document.getElementById('importJsonBtn').addEventListener('click', () => {
    document.getElementById('importJsonInput').click();
  });
  document.getElementById('importJsonInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) importDataFromJsonFile(file);
    e.target.value = ''; // allow re-selecting the same file later
  });

  document.getElementById('resetDataBtn').addEventListener('click', () => {
    if (confirm('Reset ALL data — roster, stations, and the watchbill? This cannot be undone.')) {
      App.reset();
      renderAll();
    }
  });
}

function wireNav() {
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
}

/* Re-render every tab from current App.state without re-attaching
   event listeners. Safe to call repeatedly (Reset, Import, etc). */
function renderAll() {
  document.getElementById('unitName').value = App.state.meta.unit;
  document.getElementById('billDate').value = App.state.meta.date;
  document.getElementById('rosterBillName').textContent = App.state.meta.billName;
  document.getElementById('billSelect').innerHTML = listBills()
    .map((b) => `<option value="${b.id}" ${b.active ? 'selected' : ''}>${escapeHtml(b.name)}</option>`)
    .join('');
  renderRoster();
  renderStations();
  renderWatchbill();
  renderSwap();
}

document.addEventListener('DOMContentLoaded', () => {
  wireNav();
  wireForms();
  wireMasthead();
  renderAll();
  // First visit starts on the guide; returning users go to their bill.
  if (App.state.crew.length) switchTab('watchbill');
});
