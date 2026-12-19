// Saving, loading and renovation progress. Pure apart from the storage object passed in
// (window.localStorage in the game, a fake in tests).

export const SAVE_KEY = 'dds-v1';

export function load(storage) {
  try { const d = JSON.parse(storage.getItem(SAVE_KEY)); if (d && d.v === 1) return d; } catch (e) {}
  return null;
}

export function save(storage, state) {
  try { storage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {}
}

export function freshHouse(h) {
  const rooms = {};
  h.rooms.forEach(r => (rooms[r.id] = { w: null, f: null, j: true, items: [] }));
  rooms.garden = { w: null, f: null, x: null, j: true, items: [] };
  return { rooms, started: Date.now() };
}

// The room's checklist: [label, done][].
export function steps(rid, rs) {
  const g = rid === 'garden';
  return [
    ['Clear the junk', !rs.j],
    [g ? 'Lay a new lawn' : 'Paint the walls', g ? !!rs.f : !!rs.w],
    [g ? 'Paint the house and fence' : 'Pick a floor', g ? !!(rs.x && rs.w) : !!rs.f],
    [g ? 'Plant or build 3 things' : 'Add 2 things to the room', rs.items.length >= (g ? 3 : 2)],
  ];
}

export const roomDone = (hs, rid) => steps(rid, hs.rooms[rid]).every(s => s[1]);

export function pct(h, hs) {
  let a = 0, n = 0;
  for (const rid in hs.rooms) for (const s of steps(rid, hs.rooms[rid])) { n++; if (s[1]) a++; }
  return Math.round((a / n) * 100);
}

export function findItem(hs, id) {
  for (const rid in hs.rooms) { const it = hs.rooms[rid].items.find(i => i.id === id); if (it) return { rid, it }; }
  return null;
}
