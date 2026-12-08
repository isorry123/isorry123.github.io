/* ============================================================
   rotator.js — auto-rotate assignment engine + swap/replace logic

   How the auto-rotate picks a person for each watch (in order):
     1. Must be Available, and qualified (or UI for the trainee seat)
        on that station. Exempt people are never auto-picked.
     2. Can't already be on a watch that overlaps this one, be on
        leave / liberty that day, or have a can't-stand time (e.g. no
        mids) that overlaps it.
     3. Prefers people who'd still get the minimum rest
        (default 4 hours) before and after this watch, across days.
        Short rest is only allowed on the main seat, and only when
        nobody rested is left. The trainee (UI) seat stays empty instead.
     4. For night watches (anything touching 0000-0400), prefers the
        people who've stood the fewest of them, so the mid rotates.
     5. For Saturday/Sunday shifts, prefers whoever has had the fewest
        weekend shifts, so weekend duty rotates on monthly bills.
     6. Prefers whoever has stood the fewest HOURS so far.
     7. Random tie-break so results aren't always alphabetical.
   ============================================================ */

function minRestMinutes() {
  const h = parseFloat(App.state.meta.minRestHours);
  return (isNaN(h) ? 4 : Math.max(0, h)) * 60;
}

/**
 * Build everyone's current workload from the bill:
 *   load[personId] = { hours, watches, nights, shifts: [{start, end, key}] }
 */
function buildLoad() {
  const load = {};
  forEachSlot((slot, d, period, station) => {
    ['primary', 'ui'].forEach((role) => {
      const id = slot[role];
      if (!id) return;
      addToLoad(load, id, d, period, `${d}|${period.id}|${station.id}|${role}`);
    });
  });
  return load;
}

function addToLoad(load, personId, day, period, key) {
  if (!load[personId]) load[personId] = { hours: 0, watches: 0, nights: 0, weekends: 0, shifts: [] };
  const L = load[personId];
  const w = shiftWindow(day, period);
  L.hours += (w.end - w.start) / 60;
  L.watches += 1;
  if (isNightPeriod(period)) L.nights += 1;
  if (isWeekendDay(day)) L.weekends += 1;
  L.shifts.push({ start: w.start, end: w.end, key });
}

/**
 * Smallest off-watch gap (minutes) between `win` and any of the person's
 * other watches. Negative means the watches overlap. Infinity = no watches.
 */
function restGap(load, personId, win, ignoreKey) {
  const L = load[personId];
  if (!L) return Infinity;
  let best = Infinity;
  L.shifts.forEach((s) => {
    if (s.key === ignoreKey) return;
    let gap;
    if (s.end <= win.start) gap = win.start - s.end;
    else if (s.start >= win.end) gap = s.start - win.end;
    else gap = -1;
    if (gap < best) best = gap;
  });
  return best;
}

function availableCrew() {
  return App.state.crew.filter((c) => c.status === 'available');
}

/**
 * Best-first list of people who could take this seat.
 * level: 'Q' for the main seat, 'UI' for the trainee seat.
 */
function rankedCandidates(day, period, stationId, level, load, excludeIds) {
  // The trainee seat is optional, so never cut into someone's rest for it.
  const restIsHard = level === 'UI';
  const win = shiftWindow(day, period);
  const need = minRestMinutes();
  const night = isNightPeriod(period);
  const weekend = isWeekendDay(day);
  const skip = new Set(excludeIds || []);

  return availableCrew()
    .filter((p) => !skip.has(p.id) && qualLevel(p, stationId) === level)
    .filter((p) => !blockedReason(p, day, period)) // leave / can't-stand times
    .map((p) => {
      const gap = restGap(load, p.id, win);
      const L = load[p.id] || { hours: 0, nights: 0, weekends: 0 };
      return { person: p, gap, shortRest: gap < need, hours: L.hours, nights: L.nights, weekends: L.weekends, jitter: Math.random() };
    })
    .filter((c) => c.gap >= 0) // never double-book overlapping watches
    .filter((c) => !(restIsHard && c.shortRest))
    .sort((a, b) => {
      if (a.shortRest !== b.shortRest) return a.shortRest ? 1 : -1;
      if (a.shortRest && b.shortRest && a.gap !== b.gap) return b.gap - a.gap; // least-bad rest
      if (night && a.nights !== b.nights) return a.nights - b.nights;
      if (weekend && a.weekends !== b.weekends) return a.weekends - b.weekends;
      if (a.hours !== b.hours) return a.hours - b.hours;
      return a.jitter - b.jitter;
    })
    .map((c) => c.person);
}

/* Periods in time order (the editor lets people list them any way). */
function periodsByTime() {
  return [...App.state.periods].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
}

/**
 * Auto-rotate the whole bill.
 * mode: 'all' clears and reassigns everything, 'empty' only fills empty slots.
 */
function autoRotate(mode) {
  ensureAssignmentSlots();
  const { stations } = App.state;

  if (mode !== 'empty') clearWatchbill(true);

  const load = buildLoad();

  dayIndexes().forEach((d) => {
    periodsByTime().forEach((period) => {
      // Main seats first for every station, then trainee seats, so a
      // qualified person is never used up as a trainee somewhere else.
      stations.forEach((station) => {
        const slot = getSlot(d, period.id, station.id);
        if (slot.primary) return;
        const pick = rankedCandidates(d, period, station.id, 'Q', load)[0];
        if (pick) {
          slot.primary = pick.id;
          addToLoad(load, pick.id, d, period, `${d}|${period.id}|${station.id}|primary`);
        }
      });
      stations.forEach((station) => {
        const slot = getSlot(d, period.id, station.id);
        if (!station.allowUI || slot.ui) return;
        const pick = rankedCandidates(d, period, station.id, 'UI', load, [slot.primary])[0];
        if (pick) {
          slot.ui = pick.id;
          addToLoad(load, pick.id, d, period, `${d}|${period.id}|${station.id}|ui`);
        }
      });
    });
  });

  App.save();
}

/**
 * Clear every assignment in the current watchbill (keeps roster, stations,
 * and periods untouched — just empties the grid back to gaps).
 */
function clearWatchbill(skipSave) {
  ensureAssignmentSlots();
  forEachSlot((slot) => {
    slot.primary = null;
    slot.ui = null;
  });
  if (!skipSave) App.save();
}

/**
 * Every seat where someone gets less than the minimum rest before or after.
 * Returns a Set of "day|periodId|stationId|role" keys.
 */
function shortRestKeys() {
  const load = buildLoad();
  const need = minRestMinutes();
  const out = new Set();
  Object.values(load).forEach((L) => {
    L.shifts.forEach((s) => {
      const tooClose = L.shifts.some((o) => {
        if (o === s) return false;
        const gap = o.end <= s.start ? s.start - o.end : o.start >= s.end ? o.start - s.end : -1;
        return gap < need;
      });
      if (tooClose) out.add(s.key);
    });
  });
  return out;
}

/**
 * Seats held by someone who is on leave or can't stand that time
 * (e.g. leave was added after the bill was made). Key -> reason.
 */
function conflictKeys() {
  const out = new Map();
  forEachSlot((slot, d, period, station) => {
    ['primary', 'ui'].forEach((role) => {
      const p = slot[role] && getCrewById(slot[role]);
      if (!p) return;
      const why = blockedReason(p, d, period);
      if (why) out.set(`${d}|${period.id}|${station.id}|${role}`, why);
    });
  });
  return out;
}

/**
 * People the auto-rotate will skip, and why. Used to show a plain-English
 * notice so nobody wonders why a name never shows up.
 */
function notAutoScheduled() {
  const out = [];
  App.state.crew.forEach((p) => {
    if (p.status === 'sick') out.push({ person: p, reason: 'sick / incapacitated' });
    else if (p.status === 'limited') out.push({ person: p, reason: 'limited duty' });
    const ex = App.state.stations.filter((s) => qualLevel(p, s.id) === 'EX').map((s) => s.name);
    if (ex.length && p.status === 'available') out.push({ person: p, reason: `exempt at ${ex.join(', ')}` });
    if (p.status === 'available') {
      leaveInBill(p).forEach((l) => {
        const range = l.to && l.to !== l.from ? `${fmtShortDate(l.from)}–${fmtShortDate(l.to)}` : fmtShortDate(l.from);
        out.push({ person: p, reason: `leave ${range}` });
      });
      (p.cantStand || []).forEach((r) => out.push({ person: p, reason: `can't stand ${r.start}–${r.end}` }));
    }
  });
  return out;
}

/**
 * Mark a person sick/limited and try to backfill every watch they were
 * holding, or mark them available again (which leaves the bill alone).
 * Returns a report for the UI to show.
 */
function swapOutPerson(personId, newStatus) {
  const person = getCrewById(personId);
  if (!person) return { changed: [], gaps: [], restored: false };
  person.status = newStatus;

  // Coming back to duty: keep every watch they already have.
  if (newStatus === 'available') {
    App.save();
    return { changed: [], gaps: [], restored: true };
  }

  const changed = [];
  const gaps = [];

  // Pull them off everything first so the replacement search sees the
  // real picture (and their old watches don't count against anyone).
  const vacated = [];
  forEachSlot((slot, d, period, station) => {
    ['primary', 'ui'].forEach((role) => {
      if (slot[role] === personId) {
        slot[role] = null;
        vacated.push({ slot, d, period, station, role });
      }
    });
  });

  const load = buildLoad();
  vacated.forEach(({ slot, d, period, station, role }) => {
    const level = role === 'primary' ? 'Q' : 'UI';
    const exclude = [personId, role === 'ui' ? slot.primary : slot.ui];
    const pick = rankedCandidates(d, period, station.id, level, load, exclude)[0] || null;
    if (pick) {
      slot[role] = pick.id;
      addToLoad(load, pick.id, d, period, `${d}|${period.id}|${station.id}|${role}`);
    }
    const entry = {
      periodLabel: (dayCount() > 1 ? `Day ${d + 1} ` : '') + period.label,
      stationName: station.name,
      role,
      replacement: pick,
    };
    if (pick) changed.push(entry);
    else if (role === 'primary') gaps.push(entry);
  });

  App.save();
  return { changed, gaps, restored: false };
}
