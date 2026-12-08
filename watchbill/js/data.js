/* ============================================================
   data.js — state model + localStorage persistence
   ============================================================ */

const STORAGE_KEY = 'watchbillMaker.v1';
const MAX_DAYS = 31;

function uid(prefix) {
  return prefix + '_' + Math.random().toString(36).slice(2, 9);
}

function todayIso() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

function defaultStations() {
  return [
    { id: uid('st'), name: 'Officer of the Deck', allowUI: true },
    { id: uid('st'), name: 'Helm', allowUI: true },
    { id: uid('st'), name: 'Lookout', allowUI: false },
    { id: uid('st'), name: 'Engineering Watch', allowUI: true },
    { id: uid('st'), name: 'Sounding & Security', allowUI: false },
  ];
}

function defaultState() {
  // Classic Navy watch bill (the "dog watches" split the 1600-2000 block
  // so the same people don't stand the same watch every day).
  const periods = [
    { id: uid('pd'), label: 'Mid Watch', start: '00:00', end: '04:00' },
    { id: uid('pd'), label: 'Morning Watch', start: '04:00', end: '08:00' },
    { id: uid('pd'), label: 'Forenoon Watch', start: '08:00', end: '12:00' },
    { id: uid('pd'), label: 'Afternoon Watch', start: '12:00', end: '16:00' },
    { id: uid('pd'), label: 'First Dog Watch', start: '16:00', end: '18:00' },
    { id: uid('pd'), label: 'Second Dog Watch', start: '18:00', end: '20:00' },
    { id: uid('pd'), label: 'Evening Watch', start: '20:00', end: '24:00' },
  ];

  return {
    version: 2,
    activeBillId: uid('bl'),
    bills: {}, // inactive bills, stored whole; the active one lives at the top level
    meta: {
      unit: 'USS EXAMPLE',
      billName: 'Underway watchbill',
      date: todayIso(), // first day of the bill
      days: 1,          // how many days the bill covers
      minRestHours: 4,  // minimum off-watch time between two watches
    },
    stations: defaultStations(),
    periods,
    crew: [],
    // assignments[dayIndex][periodId][stationId] = { primary: personId|null, ui: personId|null }
    assignments: { 0: {} },
  };
}

/* Bring older saves (single-day, v1) up to the current shape. */
function migrateState(s) {
  if (!s.meta) s.meta = {};
  if (!s.meta.days) s.meta.days = 1;
  if (s.meta.minRestHours == null) s.meta.minRestHours = 4;
  if (!s.meta.date) s.meta.date = todayIso();
  if (!s.crew) s.crew = [];
  if (!s.activeBillId) s.activeBillId = uid('bl');
  if (!s.bills) s.bills = {};
  if (!s.meta.billName) s.meta.billName = 'Underway watchbill';
  if (!s.assignments) s.assignments = {};
  if (s.version !== 2) {
    // v1 stored assignments[periodId][stationId]; wrap it as day 0.
    const periodIds = new Set((s.periods || []).map((p) => p.id));
    const looksV1 = Object.keys(s.assignments).some((k) => periodIds.has(k));
    if (looksV1) s.assignments = { 0: s.assignments };
    s.version = 2;
  }
  return s;
}

const DB = {
  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.stations || !parsed.periods) return defaultState();
      return migrateState(parsed);
    } catch (e) {
      console.error('Failed to load watchbill data, starting fresh.', e);
      return defaultState();
    }
  },
  save(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error('Failed to save watchbill data.', e);
    }
  },
  reset() {
    localStorage.removeItem(STORAGE_KEY);
  },
};

/* Global mutable app state, shared across modules via window.App */
window.App = {
  state: DB.load(),
  save() { DB.save(this.state); },
  reset() {
    DB.reset();
    this.state = defaultState();
    this.save();
  },
};

/* ---------- Multiple bills sharing one roster ----------
   The active bill's stations/periods/assignments live at the top of
   App.state (so every other module just reads App.state.stations etc).
   Inactive bills are parked whole in App.state.bills[id]. */

const BILL_META_FIELDS = ['billName', 'date', 'days', 'minRestHours'];

function packActiveBill() {
  const s = App.state;
  const meta = {};
  BILL_META_FIELDS.forEach((k) => { meta[k] = s.meta[k]; });
  return { stations: s.stations, periods: s.periods, assignments: s.assignments, meta };
}

function unpackBill(id, bill) {
  const s = App.state;
  s.stations = bill.stations;
  s.periods = bill.periods;
  s.assignments = bill.assignments || {};
  BILL_META_FIELDS.forEach((k) => { s.meta[k] = bill.meta[k]; });
  s.activeBillId = id;
}

function listBills() {
  const s = App.state;
  const list = [{ id: s.activeBillId, name: s.meta.billName, active: true }];
  Object.entries(s.bills).forEach(([id, b]) => list.push({ id, name: b.meta.billName, active: false }));
  return list;
}

function switchBill(id) {
  const s = App.state;
  if (id === s.activeBillId || !s.bills[id]) return;
  s.bills[s.activeBillId] = packActiveBill();
  const next = s.bills[id];
  delete s.bills[id];
  unpackBill(id, next);
  ensureAssignmentSlots();
  App.save();
}

function firstOfMonth(offsetMonths) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + (offsetMonths || 0));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function daysInMonth(isoDate) {
  const [y, m] = isoDate.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/* Starting points for a new bill. */
const BILL_TEMPLATES = {
  watches: {
    label: 'Standard watches (4-hour + dog watches)',
    make() {
      const def = defaultState();
      return { name: 'Underway watchbill', stations: def.stations, periods: def.periods, days: 7, minRest: 4, date: todayIso() };
    },
  },
  duty24: {
    label: '24-hour duty, whole month',
    make() {
      const date = firstOfMonth(1);
      return {
        name: 'Duty bill (24-hour)',
        stations: [{ id: uid('st'), name: 'Command Duty Officer', allowUI: true }],
        periods: [{ id: uid('pd'), label: 'Duty Day', start: '08:00', end: '08:00' }],
        days: daysInMonth(date), minRest: 48, date,
      };
    },
  },
  shift8: {
    label: '8-hour shifts, whole month',
    make() {
      const date = firstOfMonth(1);
      return {
        name: 'Shift bill (8-hour)',
        stations: [{ id: uid('st'), name: 'Quarterdeck', allowUI: true }],
        periods: [
          { id: uid('pd'), label: 'Day', start: '07:00', end: '15:00' },
          { id: uid('pd'), label: 'Swing', start: '15:00', end: '23:00' },
          { id: uid('pd'), label: 'Night', start: '23:00', end: '07:00' },
        ],
        days: daysInMonth(date), minRest: 16, date,
      };
    },
  },
};

function createBill(templateKey) {
  const t = BILL_TEMPLATES[templateKey];
  if (!t) return;
  const b = t.make();
  const s = App.state;
  s.bills[s.activeBillId] = packActiveBill();
  unpackBill(uid('bl'), {
    stations: b.stations, periods: b.periods, assignments: {},
    meta: { billName: b.name, date: b.date, days: b.days, minRestHours: b.minRest },
  });
  ensureAssignmentSlots();
  App.save();
}

function deleteActiveBill() {
  const s = App.state;
  const others = Object.keys(s.bills);
  if (!others.length) return false;
  // Drop quals for stations that only this bill had.
  s.stations.forEach((st) => s.crew.forEach((c) => { if (c.quals) delete c.quals[st.id]; }));
  const id = others[0];
  const next = s.bills[id];
  delete s.bills[id];
  unpackBill(id, next);
  ensureAssignmentSlots();
  App.save();
  return true;
}

function dayCount() {
  return Math.max(1, Math.min(MAX_DAYS, parseInt(App.state.meta.days, 10) || 1));
}

function dayIndexes() {
  return Array.from({ length: dayCount() }, (_, i) => i);
}

/* Ensure every assignment slot exists for current days/periods/stations */
function ensureAssignmentSlots() {
  const { periods, stations, assignments } = App.state;
  dayIndexes().forEach((d) => {
    if (!assignments[d]) assignments[d] = {};
    const day = assignments[d];
    periods.forEach((p) => {
      if (!day[p.id]) day[p.id] = {};
      stations.forEach((s) => {
        if (!day[p.id][s.id]) day[p.id][s.id] = { primary: null, ui: null };
      });
    });
  });
}

/* Iterate every slot in the bill (only days currently in range). */
function forEachSlot(fn) {
  const { periods, stations, assignments } = App.state;
  dayIndexes().forEach((d) => {
    periods.forEach((p) => {
      stations.forEach((s) => {
        const slot = assignments[d] && assignments[d][p.id] && assignments[d][p.id][s.id];
        if (slot) fn(slot, d, p, s);
      });
    });
  });
}

function getSlot(day, periodId, stationId) {
  const a = App.state.assignments;
  return (a[day] && a[day][periodId] && a[day][periodId][stationId]) || null;
}

function getCrewById(id) {
  return App.state.crew.find((c) => c.id === id) || null;
}

function getStationById(id) {
  return App.state.stations.find((s) => s.id === id) || null;
}

function personLabel(person) {
  if (!person) return '';
  return `${person.name}${person.rank ? ' (' + person.rank + ')' : ''}`;
}

function qualLevel(person, stationId) {
  return (person.quals && person.quals[stationId]) || 'none'; // 'Q' | 'UI' | 'EX' | 'none'
}

/* ---------- Time helpers ---------- */

function toMinutes(hhmm) {
  const [h, m] = String(hhmm || '0:0').split(':').map((n) => parseInt(n, 10) || 0);
  return h * 60 + m;
}

/* Absolute start/end (minutes from 0000 on day 1) for a watch on a given day. */
function shiftWindow(day, period) {
  const start = day * 1440 + toMinutes(period.start);
  let end = day * 1440 + toMinutes(period.end);
  if (end <= start) end += 1440; // runs past midnight (e.g. 2000-0000)
  return { start, end };
}

function periodHours(period) {
  const w = shiftWindow(0, period);
  return (w.end - w.start) / 60;
}

/* A "night" watch is any watch that touches 0000-0400. */
function isNightPeriod(period) {
  const w = shiftWindow(0, period);
  if (w.end - w.start >= 12 * 60) return false; // long duty days aren't "night watches"

  const overlaps = (a, b) => w.start < b && w.end > a;
  return overlaps(0, 240) || overlaps(1440, 1680);
}

function dayDate(dayIdx) {
  const base = App.state.meta.date ? new Date(App.state.meta.date + 'T12:00:00') : new Date();
  if (isNaN(base)) return '';
  base.setDate(base.getDate() + dayIdx);
  return base.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function dayDateObj(dayIdx) {
  const base = new Date((App.state.meta.date || todayIso()) + 'T12:00:00');
  base.setDate(base.getDate() + dayIdx);
  return base;
}

function isWeekendDay(dayIdx) {
  const wd = dayDateObj(dayIdx).getDay();
  return wd === 0 || wd === 6;
}

function dayLabel(dayIdx) {
  return `Day ${dayIdx + 1} · ${dayDate(dayIdx)}`;
}

/* ---------- Leave / liberty and can't-stand times ----------
   person.leave     = [{ from: 'YYYY-MM-DD', to: 'YYYY-MM-DD' }]  whole days off
   person.cantStand = [{ start: 'HH:MM', end: 'HH:MM' }]          every day, e.g. 00:00-04:00 = no mids */

function dayOffset(isoDate) {
  const a = new Date((App.state.meta.date || todayIso()) + 'T00:00:00');
  const b = new Date(isoDate + 'T00:00:00');
  return Math.round((b - a) / 86400000);
}

function overlapsMin(a0, a1, b0, b1) {
  return a0 < b1 && b0 < a1;
}

function leaveHit(person, win) {
  return (person.leave || []).find((l) => {
    if (!l.from) return false;
    const from = dayOffset(l.from) * 1440;
    const to = (dayOffset(l.to || l.from) + 1) * 1440;
    return overlapsMin(win.start, win.end, from, to);
  }) || null;
}

function cantStandHit(person, win) {
  return (person.cantStand || []).find((r) => {
    const s = toMinutes(r.start);
    let e = toMinutes(r.end);
    if (e <= s) e += 1440;
    const firstDay = Math.floor(win.start / 1440) - 1;
    const lastDay = Math.floor(win.end / 1440) + 1;
    for (let k = firstDay; k <= lastDay; k++) {
      if (overlapsMin(win.start, win.end, k * 1440 + s, k * 1440 + e)) return true;
    }
    return false;
  }) || null;
}

/* Why this person can't take this watch, or null if they can. */
function blockedReason(person, day, period) {
  const win = shiftWindow(day, period);
  if (leaveHit(person, win)) return 'on leave';
  if (cantStandHit(person, win)) return "can't stand";
  return null;
}

function fmtShortDate(iso) {
  const d = new Date(iso + 'T12:00:00');
  return isNaN(d) ? iso : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/* Leave ranges that touch the current bill's dates. */
function leaveInBill(person) {
  const end = dayCount();
  return (person.leave || []).filter((l) => l.from && dayOffset(l.to || l.from) >= 0 && dayOffset(l.from) < end);
}
