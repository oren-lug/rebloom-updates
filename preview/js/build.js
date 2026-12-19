// Builds one house in the scene: rooms (floors, walls with door gaps, skirting, door trims, door leaves),
// junk, exterior (siding, windows, front door), roof, garden (lawn, path, fence, weeds) and placed items.
//
// Cutaway contract (used by game.js): every entry in H.cut is {mesh, out:[x,z], h, y0, lintel, deco, ext}.
// mesh is a Group whose origin is at the bottom of the wall piece (position.y = y0), so the cutaway can
// squash it with mesh.scale.y. Lintels (the wall above a door) are hidden instead. deco is hidden when cut.
import * as THREE from 'three';
import { rect, findDoors, DW, DH, WALL_H as H, GROUND_Y as GY } from './houses.js';
import { mat, mix, rng, texSize } from './materials.js';
import { rbox, sphere, cyl, lathe, scaleUV, add, contactShadow, mergeInPlace } from './geometry.js';
import { buildItem } from './catalog.js';

const T = 0.08;            // room wall thickness
let PK = null;             // picket: a plain block with a pointed top (few triangles, ~600 of them per fence)
function pk_geo() {
  if (PK) return PK;
  const s = new THREE.Shape(); s.moveTo(-0.035, -0.31); s.lineTo(0.035, -0.31); s.lineTo(0.035, 0.27); s.lineTo(0, 0.31); s.lineTo(-0.035, 0.27); s.lineTo(-0.035, -0.31);
  return (PK = new THREE.ExtrudeGeometry(s, { depth: 0.025, bevelEnabled: false }).translate(0, 0, -0.0125));
}
const ET = 0.12;           // exterior wall thickness
const HH = H + 0.06;       // exterior wall height

// A wall slab of length L along local x, height hh, thickness t, origin at its bottom centre. UVs are in
// metres so the plaster pattern lines up across pieces and the floor shading sits at the bottom.
function wallGeo(L, hh, t, y0, size = 1.5, fullH = H) {
  const g = new THREE.BoxGeometry(L, hh, t).translate(0, hh / 2, 0);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const along = Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i);
    uv.setXY(i, along / size, Math.abs(n.getY(i)) > 0.5 ? 0.97 : (p.getY(i) + y0) / fullH);
  }
  return g;
}
const wallMat = w => (w ? mat(`wall:${w.c}:${w.p || 'plain'}`) : mat('wall:old'));
const floorMat = f => mat(f ? 'floor:' + f : 'floor:old');

export function buildHouse(scene, house, hs, hooks = {}) {
  const group = new THREE.Group();
  scene.add(group);
  const own = [];                                  // geometries made for this house only (disposed later)
  const mine = g => (own.push(g), g);
  const R = rect(house), gs = hs.rooms.garden, doors = findDoors(house);
  const H_ = { group, rooms: {}, garden: {}, roof: null, cut: [], items: new Map(), doors };
  const tag = (o, room) => { o.traverse(c => (c.userData.room = room)); return o; };

  /* ---------- ground, foundation, path ---------- */
  const lawnSize = 34;
  const ground = new THREE.Mesh(mine(scaleUV(new THREE.PlaneGeometry(lawnSize, lawnSize), lawnSize / texSize('lawn:'), lawnSize / texSize('lawn:'))), mat(gs.f ? 'lawn:' + gs.f : 'lawn:old'));
  ground.rotation.x = -Math.PI / 2; ground.position.y = GY; ground.receiveShadow = true; ground.userData.room = 'garden';
  group.add(ground);
  const fnd = add(group, rbox(R.x1 - R.x0 + 0.5, 0.16, R.z1 - R.z0 + 0.5, 0.04), mat('stone', '#cbc3b5'), (R.x0 + R.x1) / 2, -0.08, (R.z0 + R.z1) / 2);
  fnd.castShadow = false; fnd.userData.room = 'garden';
  const r0 = rng(house.id), pathG = new THREE.Group();
  for (let z = R.z1 + 0.9; z < 15.5; z += 0.95) {
    const s = add(pathG, lathe([[0, 0], [0.3, 0], [0.32, 0.02], [0.29, 0.05], [0, 0.05]], 20), mat('stone', '#d9d3c7'), (R.x0 + R.x1) / 2 + (r0() - 0.5) * 0.15, GY, z);
    s.castShadow = false; s.rotation.y = r0() * 3; s.scale.set(1 + r0() * 0.15, 1, 0.9 + r0() * 0.15);
  }
  mergeInPlace(pathG).forEach(m => (m.castShadow = false));
  tag(pathG, 'garden'); group.add(pathG);
  H_.garden = { ground, fence: null, ext: [], junk: null };

  /* ---------- rooms ---------- */
  function buildRoom(rm, rs) {
    const w = rm.x1 - rm.x0, d = rm.z1 - rm.z0, cx = (rm.x0 + rm.x1) / 2, cz = (rm.z0 + rm.z1) / 2;
    const floor = new THREE.Mesh(mine(scaleUV(new THREE.PlaneGeometry(w, d), w / 2, d / 2)), floorMat(rs.f));
    floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0.005, cz); floor.receiveShadow = true; floor.userData.room = rm.id;
    group.add(floor);
    const walls = [];
    for (const [k, from, len, fixed, ox, oz] of [['n', rm.x0, w, rm.z0 + T / 2, 0, -1], ['s', rm.x0, w, rm.z1 - T / 2, 0, 1], ['w', rm.z0, d, rm.x0 + T / 2, -1, 0], ['e', rm.z0, d, rm.x1 - T / 2, 1, 0]]) {
      const gaps = doors.filter(D => (k === 'e' ? D.v && D.A === rm.id : k === 'w' ? D.v && D.B === rm.id : k === 's' ? !D.v && D.A === rm.id : !D.v && D.B === rm.id)).map(D => D.c).sort((a, b) => a - b);
      const pieces = []; let cur = from;
      for (const c of gaps) { pieces.push([cur, c - DW / 2, 0, H, false, true], [c - DW / 2, c + DW / 2, DH, H - DH, true, false]); cur = c + DW / 2; }
      pieces.push([cur, from + len, 0, H, gaps.length > 0, false]);
      // pieces: [a, b, y0, height, doorOnLeft, doorOnRight]
      for (let pi = 0; pi < pieces.length; pi++) {
        const [a, b, y0, hh] = pieces[pi], L = +(b - a).toFixed(3), mid = (a + b) / 2;
        if (L < 0.01) continue;
        const lintel = y0 > 0;
        const g = new THREE.Group();
        g.position.set(ox ? fixed : mid, y0, ox ? mid : fixed);
        if (ox) g.rotation.y = Math.PI / 2;
        const slab = add(g, mine(wallGeo(L, hh, T, y0)), wallMat(rs.w));
        slab.userData.wall = true;
        // The room side of the wall faces -out. In the group's local space that is local +z or -z.
        const inward = ox ? -ox : -oz;    // local z sign of the room side
        const face = inward * (T / 2 + 0.008), trimG = new THREE.Group();
        g.add(trimG);
        if (!lintel) {
          const sk = add(trimG, rbox(L, 0.09, 0.018, 0.006), mat('trim'), 0, 0.045, face);
          sk.castShadow = false;
          // door trims on the ends that meet a door gap
          const leftDoor = pi > 0 && pieces[pi - 1][2] > 0, rightDoor = pi < pieces.length - 1 && pieces[pi + 1][2] > 0;
          for (const [has, sx] of [[leftDoor, -1], [rightDoor, 1]]) if (has) add(trimG, rbox(0.07, DH + 0.04, 0.03, 0.01), mat('trim'), sx * (ox ? -1 : 1) * (L / 2 - 0.035), (DH + 0.04) / 2, face);
        } else {
          add(trimG, rbox(L + 0.14, 0.07, 0.03, 0.01), mat('trim'), 0, 0.035, face);
        }
        mergeInPlace(trimG);
        tag(g, rm.id);
        group.add(g);
        H_.cut.push({ mesh: g, out: [ox, oz], h: hh, y0, lintel, deco: [], ext: false, room: rm.id });
        walls.push(slab);
      }
    }
    H_.rooms[rm.id] = { floor, walls, junk: rs.j ? buildJunk(rm) : null };
  }

  function buildJunk(rm) {
    const g = new THREE.Group(), r = rng(rm.id + rm.x0), cx = (rm.x0 + rm.x1) / 2, cz = (rm.z0 + rm.z1) / 2;
    g.position.set(cx, 0, cz);
    const rp = () => [rm.x0 + 0.8 + r() * (rm.x1 - rm.x0 - 1.6) - cx, rm.z0 + 0.8 + r() * (rm.z1 - rm.z0 - 1.6) - cz];
    for (let i = 0; i < 3; i++) {
      const s = 0.4 + r() * 0.25, [x, z] = rp(), box = new THREE.Group();
      box.position.set(x, 0, z); box.rotation.y = r() * 3;
      add(box, rbox(s, s, s, 0.015), mat('cardboard'), 0, s / 2, 0);
      add(box, rbox(s * 0.5, 0.012, s + 0.01, 0.004), mat('cardboard', '#e6d4a6'), 0, s + 0.004, 0);
      const flap = add(box, rbox(s, 0.01, s * 0.45, 0.004), mat('cardboard'), 0, s + 0.02, s * 0.3, 0.5, 0, 0);
      flap.castShadow = false;
      box.add(contactShadow(s, s));
      g.add(box);
    }
    { // dust sheet over an old chair
      const [x, z] = rp(), sheet = add(g, sphere(0.45, 20, 14), mat('dustsheet'), x, 0.25, z);
      sheet.scale.set(1.3, 0.62, 1);
      const cs = contactShadow(1.1, 0.85); cs.position.set(x, cs.position.y, z); g.add(cs);
    }
    { const [x, z] = rp(); add(g, rbox(1.6, 0.04, 0.18, 0.01), mat('floor:old'), x, 0.03, z, 0, r() * 3, 0.02); }
    mergeInPlace(g);
    tag(g, rm.id);
    group.add(g);
    return g;
  }

  /* ---------- garden ---------- */
  function buildGardenJunk() {
    const g = new THREE.Group(), r = rng(house.id + 'weeds');
    const spot = () => { let x, z; do { x = (r() - 0.5) * 28; z = (r() - 0.5) * 28; } while (x > R.x0 - 1.2 && x < R.x1 + 1.2 && z > R.z0 - 1.2 && z < R.z1 + 1.2); return [x, z]; };
    const blade = new THREE.ConeGeometry(0.06, 1, 5).translate(0, 0.5, 0), mats = [mat('leaf', '#6b7b3a'), mat('leaf', '#7f8a43')];
    const inst = mats.map(m => new THREE.InstancedMesh(blade, m, 18 * 3));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), cnt = [0, 0];
    for (let i = 0; i < 18; i++) {
      const [x, z] = spot();
      for (let k = 0; k < 3; k++) {
        const ht = 0.3 + r() * 0.35, j = k % 2;
        e.set((r() - 0.5) * 0.6, r() * 3, (r() - 0.5) * 0.6); q.setFromEuler(e);
        m4.compose(new THREE.Vector3(x + (r() - 0.5) * 0.3, GY, z + (r() - 0.5) * 0.3), q, new THREE.Vector3(1, ht, 1));
        inst[j].setMatrixAt(cnt[j]++, m4);
      }
    }
    inst.forEach((im, j) => { im.count = cnt[j]; im.castShadow = true; g.add(im); });
    for (let i = 0; i < 3; i++) { const [x, z] = spot(), s = add(g, sphere(0.38, 14, 10), mat('stone', '#8a7a62'), x, GY + 0.2, z); s.scale.set(1, 0.7, 0.9); }
    { const [x, z] = spot(); add(g, new THREE.TorusGeometry(0.28, 0.1, 10, 20), mat('black', '#2b2b30'), x, GY + 0.1, z, -Math.PI / 2, 0, 0); }
    tag(g, 'garden');
    group.add(g);
    H_.garden.junk = g;
  }

  function buildFence() {
    if (H_.garden.fence) { group.remove(H_.garden.fence); }
    const g = new THREE.Group(), r = rng('fence'), c = gs.w || '#8c857a', E = 15.6, old = !gs.w;
    const material = old ? mat('grain', '#9a9182') : mat('paint', c);
    const spots = [];
    for (let i = -E; i <= E + 0.01; i += 1) { spots.push([i, -E], [-E, i], [E, i]); if (Math.abs(i) > 1.2) spots.push([i, E]); }
    const post = new THREE.InstancedMesh(rbox(0.11, 0.9, 0.11, 0.03, 1), material, spots.length);
    const cap = new THREE.InstancedMesh(sphere(0.07, 8, 5), material, spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    spots.forEach(([x, z], i) => {
      e.set(old && r() < 0.25 ? (r() - 0.5) * 0.4 : 0, 0, old && r() < 0.25 ? (r() - 0.5) * 0.5 : 0); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(x, GY + 0.45, z), q, one); post.setMatrixAt(i, m4);
      const top = new THREE.Vector3(0, 0.47, 0).applyQuaternion(q);
      m4.compose(new THREE.Vector3(x + top.x, GY + 0.45 + top.y, z + top.z), q, one); cap.setMatrixAt(i, m4);
    });
    // pickets between posts
    const pk = [];
    const side = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(L / 0.22); for (let k = 1; k < n; k++) { const t = k / n; pk.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, x1 === x0 ? Math.PI / 2 : 0]); } };
    side(-E, -E, E, -E); side(-E, -E, -E, E); side(E, -E, E, E); side(-E, E, -1.2, E); side(1.2, E, E, E);
    const picket = new THREE.InstancedMesh(pk_geo(), material, pk.length);
    pk.forEach(([x, z, ry], i) => {
      e.set(old && r() < 0.15 ? (r() - 0.5) * 0.3 : 0, ry, 0); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(x, GY + (old && r() < 0.1 ? 0.2 : 0.36), z), q, one); picket.setMatrixAt(i, m4);
    });
    if (old) picket.count = Math.floor(pk.length * 0.8);
    for (const im of [post, cap, picket]) { im.castShadow = true; im.receiveShadow = true; g.add(im); }
    const rail = (len, x, z, rot) => { for (const y of [0.2, 0.52]) add(g, rbox(len, 0.06, 0.04, 0.015), material, x, GY + y, z, 0, rot, old && r() < 0.2 ? (r() - 0.5) * 0.15 : 0); };
    rail(E * 2, 0, -E - 0.03, 0); rail(E * 2, -E - 0.03, 0, Math.PI / 2); rail(E * 2, E + 0.03, 0, Math.PI / 2);
    rail(E - 1.2, -(E + 1.2) / 2, E + 0.03, 0); rail(E - 1.2, (E + 1.2) / 2, E + 0.03, 0);
    tag(g, 'garden');
    group.add(g);
    H_.garden.fence = g;
  }

  function buildExterior() {
    for (const m of H_.garden.ext) group.remove(m);
    H_.cut = H_.cut.filter(w => !w.ext);
    const x = gs.x, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2, W = R.x1 - R.x0, D = R.z1 - R.z0;
    const sid = mat(x ? 'siding:' + x : 'siding:old'), frame = mat('trim', x ? '#ffffff' : '#d6cfc2'), glass = mat('glass', x ? '#cfeaf7' : '#9fb3bb');
    H_.garden.ext = [[W + ET * 2, cx, R.z0 - ET / 2, 0, -1], [W + ET * 2, cx, R.z1 + ET / 2, 0, 1], [D, R.x0 - ET / 2, cz, -1, 0], [D, R.x1 + ET / 2, cz, 1, 0]].map(([len, px, pz, ox, oz]) => {
      const g = new THREE.Group();
      g.position.set(px, 0, pz);
      // local frame: wall runs along x, outside is local +z
      g.rotation.y = ox ? (ox > 0 ? Math.PI / 2 : -Math.PI / 2) : (oz > 0 ? 0 : Math.PI);
      add(g, mine(wallGeo(len, HH, ET, 0, 1.5, HH)), sid);
      const o = ET / 2, decoG = new THREE.Group();
      g.add(decoG);
      const d = (geo, m, lx, ly, lz) => add(decoG, geo, m, lx, ly, lz);
      const n = Math.max(1, Math.floor(len / 3.2));
      for (let i = 0; i < n; i++) {
        const u = -len / 2 + len * (i + 0.5) / n;
        if (oz === 1 && n % 2 === 1 && i === (n - 1) / 2) continue;
        if (oz === 1 && n % 2 === 0 && Math.abs(u) < 1) continue;
        d(rbox(0.9, 0.76, 0.05, 0.015), frame, u, 0.9, o + 0.01);
        d(rbox(0.76, 0.62, 0.02, 0.005), glass, u, 0.9, o + 0.03);
        d(rbox(0.035, 0.62, 0.03, 0.005), frame, u, 0.9, o + 0.035);
        d(rbox(0.76, 0.035, 0.03, 0.005), frame, u, 0.9, o + 0.035);
        d(rbox(1.02, 0.05, 0.12, 0.015), frame, u, 0.5, o + 0.05);
      }
      if (oz === 1) {
        d(rbox(0.98, 1.34, 0.05, 0.015), frame, 0, 0.67, o + 0.01);
        const door = x ? mix(x, 0.5, '#000000') : '#6b4a33';
        d(rbox(0.8, 1.22, 0.05, 0.015), mat('paint', door), 0, 0.62, o + 0.03);
        for (const y of [0.35, 0.85]) d(rbox(0.56, 0.38, 0.02, 0.012), mat('paint', mix(door, 0.12)), 0, y, o + 0.06);
        d(sphere(0.04, 10, 8), mat('brass'), 0.3, 0.62, o + 0.08);
        d(rbox(1.2, 0.12, 0.45, 0.03), mat('stone', '#d9d3c7'), 0, -0.08, o + 0.24);
      }
      mergeInPlace(decoG);
      const deco = [decoG];
      tag(g, 'garden');
      group.add(g);
      H_.cut.push({ mesh: g, out: [ox, oz], h: HH, y0: 0, lintel: false, deco, ext: true, room: 'garden' });
      return g;
    });
  }

  function buildRoof() {
    if (H_.roof) group.remove(H_.roof.group);
    const t = ET, ov = 0.45;
    let W = R.x1 - R.x0 + t * 2, D = R.z1 - R.z0 + t * 2; const along = W >= D; if (!along) [W, D] = [D, W];
    const s = D / 2, ph = Math.min(3, s * 0.75), a = Math.atan(ph / s), sl = (s + ov) / Math.cos(a), col = gs.rf || house.roof, old = !gs.rf;
    // Own copies, so fading the roof never touches shared materials.
    const rm = mat(`roof:${col}:${old ? 1 : 0}`).clone();
    const em = mat(gs.x ? 'siding:' + gs.x : 'siding:old').clone(); em.side = THREE.DoubleSide;
    const cap = mat('paint', mix(col, 0.35, '#000000')).clone();
    const ch = mat('stone', gs.x ? '#c98272' : '#9a7f6a').clone();
    const trim = mat('trim').clone();
    const g = new THREE.Group();
    const A = (geo, m, x, y, z, rx = 0, ry = 0) => { const o = add(g, geo, m, x, y, z, rx, ry); o.receiveShadow = false; return o; };
    for (const sg of [-1, 1]) A(mine(scaleUV(new THREE.BoxGeometry(W + ov * 2, 0.1, sl), (W + ov * 2) / 1.5, sl / 1.5)), rm, 0, HH + (ph - ov * Math.tan(a)) / 2 + 0.05, sg * (s + ov) / 2, sg * a);
    const tri = new THREE.Shape(); tri.moveTo(-s, 0); tri.lineTo(s, 0); tri.lineTo(0, ph); tri.lineTo(-s, 0);
    for (const sg of [-1, 1]) A(mine(scaleUV(new THREE.ShapeGeometry(tri), 1 / 1.5, 1 / 1.5)), em, sg * (W / 2 - 0.04), HH, 0, 0, Math.PI / 2);
    A(rbox(W + ov * 2 + 0.1, 0.14, 0.24, 0.05), cap, 0, HH + ph + 0.06, 0);
    A(rbox(0.55, 1.4, 0.55, 0.04), ch, W * 0.28, HH + ph * 0.55 + 0.4, -s * 0.4);
    A(rbox(0.65, 0.1, 0.65, 0.03), cap, W * 0.28, HH + ph * 0.55 + 1.12, -s * 0.4);
    if (!along) g.rotation.y = Math.PI / 2;
    g.position.set((R.x0 + R.x1) / 2, 0, (R.z0 + R.z1) / 2);
    g.traverse(o => (o.userData.roof = true));
    group.add(g);
    H_.roof = { group: g, materials: [rm, em, cap, ch, trim] };
  }

  function buildDoors() {
    for (const D of doors) {
      const L = DH - 0.04, leaf = new THREE.Group();
      leaf.position.set(D.v ? D.at - 0.08 - 0.41 : D.c - DW / 2 + 0.05, 0, D.v ? D.c - DW / 2 + 0.05 : D.at - 0.08 - 0.41);
      if (!D.v) leaf.rotation.y = Math.PI / 2;
      add(leaf, rbox(0.82, L, 0.04, 0.012), mat('grain', '#c49a6c'), 0, L / 2, 0);
      for (const y of [0.32, 0.84]) for (const sz of [-1, 1]) add(leaf, rbox(0.6, 0.4, 0.012, 0.01), mat('grain', '#b68b5e'), 0, y, sz * 0.024);
      add(leaf, sphere(0.035, 10, 8), mat('brass'), -0.3, 0.55, 0.05);
      mergeInPlace(leaf);
      const sill = add(group, rbox(D.v ? 0.18 : DW, 0.02, D.v ? DW : 0.18, 0.006), mat('grain', '#d9c3a0'), D.v ? D.at : D.c, 0.012, D.v ? D.c : D.at);
      tag(leaf, D.A); sill.userData.room = D.A;
      group.add(leaf);
    }
  }

  /* ---------- items ---------- */
  function placeItem(rid, it) {
    const g = buildItem(it.t, it.c);
    g.position.set(it.x, rid === 'garden' ? GY : 0, it.z);
    g.rotation.y = it.r || 0;
    g.userData.item = it.id; g.userData.rid = rid;
    group.add(g);
    H_.items.set(it.id, g);
    g.traverse(o => o.userData.lamp && hooks.addLamp?.(o));
    return g;
  }
  function removeItem(id) {
    const g = H_.items.get(id);
    if (!g) return;
    g.traverse(o => o.userData.lamp && hooks.removeLamp?.(o));
    g.parent?.remove(g);
    H_.items.delete(id);
  }

  buildFence(); buildExterior(); buildRoof();
  house.rooms.forEach(rm => buildRoom(rm, hs.rooms[rm.id]));
  buildDoors();
  if (gs.j) buildGardenJunk();
  for (const rid in hs.rooms) hs.rooms[rid].items.forEach(it => placeItem(rid, it));

  return Object.assign(H_, {
    placeItem, removeItem,
    recolourItem(rid, it) { removeItem(it.id); return placeItem(rid, it); },
    repaintWalls(rid) { for (const w of H_.rooms[rid].walls) w.material = wallMat(hs.rooms[rid].w); },
    setFloor(rid) { H_.rooms[rid].floor.material = floorMat(hs.rooms[rid].f); },
    setLawn() { ground.material = mat(gs.f ? 'lawn:' + gs.f : 'lawn:old'); },
    setFence() { buildFence(); },
    setExterior() { buildExterior(); buildRoof(); },
    setRoof() { buildRoof(); },
    removeJunk(rid) {
      const holder = rid === 'garden' ? H_.garden : H_.rooms[rid];
      if (holder.junk) { group.remove(holder.junk); holder.junk = null; }
    },
    dispose() {
      for (const g of H_.items.values()) g.traverse(o => o.userData.lamp && hooks.removeLamp?.(o));
      scene.remove(group);
      own.forEach(g => g.dispose());
      for (const m of H_.roof?.materials || []) m.dispose();
    },
  });
}
