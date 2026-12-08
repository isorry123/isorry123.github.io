/* ============================================================
   data.js — state model + localStorage persistence
   ============================================================ */

const STORAGE_KEY = 'watchbillMaker.v1';
const MAX_DAYS = 14;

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
    meta: {
      unit: 'USS EXAMPLE',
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
  const overlaps = (a, b) => w.start < b && w.end > a;
  return overlaps(0, 240) || overlaps(1440, 1680);
}

function dayDate(dayIdx) {
  const base = App.state.meta.date ? new Date(App.state.meta.date + 'T12:00:00') : new Date();
  if (isNaN(base)) return '';
  base.setDate(base.getDate() + dayIdx);
  return base.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function dayLabel(dayIdx) {
  return `Day ${dayIdx + 1} · ${dayDate(dayIdx)}`;
}
