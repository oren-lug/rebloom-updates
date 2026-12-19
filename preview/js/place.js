// Where items may go. Pure, so it is unit-tested.
import { rect } from './houses.js';

const roomOf = (house, rid) => house.rooms.find(r => r.id === rid);

// Keep an item inside its room (0.4 from the walls), or for the garden inside the fence and out of the house.
export function clampPos(house, rid, x, z) {
  if (rid !== 'garden') {
    const rm = roomOf(house, rid);
    return [Math.max(rm.x0 + 0.4, Math.min(rm.x1 - 0.4, x)), Math.max(rm.z0 + 0.4, Math.min(rm.z1 - 0.4, z))];
  }
  x = Math.max(-15, Math.min(15, x)); z = Math.max(-15, Math.min(15, z));
  const R = rect(house), m = 0.6;
  if (x > R.x0 - m && x < R.x1 + m && z > R.z0 - m && z < R.z1 + m) {
    const d = [x - (R.x0 - m), (R.x1 + m) - x, z - (R.z0 - m), (R.z1 + m) - z], i = d.indexOf(Math.min(...d));
    if (i === 0) x = R.x0 - m; if (i === 1) x = R.x1 + m; if (i === 2) z = R.z0 - m; if (i === 3) z = R.z1 + m;
  }
  return [x, z];
}

// Where a newly added item appears: near the room centre, or in the front garden.
export function spawnPos(house, rid, rand = Math.random) {
  const rm = rid === 'garden' ? null : roomOf(house, rid), R = rect(house);
  let x, z;
  if (rm) { x = (rm.x0 + rm.x1) / 2 + (rand() - 0.5) * 1.6; z = (rm.z0 + rm.z1) / 2 + (rand() - 0.5) * 1.6; }
  else { x = (rand() - 0.5) * 10; z = R.z1 + 2 + rand() * 4; }
  return clampPos(house, rid, x, z);
}
