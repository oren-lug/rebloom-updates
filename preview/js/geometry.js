// Shape helpers shared by the catalog and the house builder. No DOM use, so they run in Node tests.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const GC = new Map();
const cached = (key, make) => { let g = GC.get(key); if (!g) GC.set(key, (g = make())); return g; };

// Rounded box; the radius is clamped so it never exceeds half the smallest side.
export const rbox = (w, h, d, r = 0.03, seg = 2) =>
  cached(`rb|${w}|${h}|${d}|${r}|${seg}`, () => new RoundedBoxGeometry(w, h, d, seg, Math.max(0.0005, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001))));

// Turned shape from [radius, y] points.
export const lathe = (pts, seg = 24) =>
  cached(`la|${seg}|${pts.join(';')}`, () => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg));

export const sphere = (r, ws = 16, hs = 12) => cached(`sp|${r}|${ws}|${hs}`, () => new THREE.SphereGeometry(r, ws, hs));
export const cyl = (rt, rb, h, seg = 20) => cached(`cy|${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));

// A curved leaf, 0.48 long, pointing up +y from its stem at the origin.
export const leafGeo = () => cached('leaf', () => {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.bezierCurveTo(0.16, 0.06, 0.19, 0.34, 0, 0.48); s.bezierCurveTo(-0.19, 0.34, -0.16, 0.06, 0, 0);
  const g = new THREE.ShapeGeometry(s, 10), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, -Math.pow(p.getY(i), 2) * 0.5 + Math.abs(p.getX(i)) * 0.3);
  g.computeVertexNormals();
  return g;
});

// Soft dark ellipse under an item: a radial alpha texture made from data (no canvas needed).
let shadowMat = null;
function contactMaterial() {
  if (shadowMat) return shadowMat;
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (x + 0.5) / n * 2 - 1, dy = (y + 0.5) / n * 2 - 1, r = Math.hypot(dx, dy);
    const a = Math.max(0, 1 - r); const i = (y * n + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 20; data[i + 3] = Math.round(255 * a * a * (3 - 2 * a));
  }
  const t = new THREE.DataTexture(data, n, n); t.needsUpdate = true; t.magFilter = t.minFilter = THREE.LinearFilter;
  shadowMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.35, depthWrite: false, color: '#000000' });
  return shadowMat;
}
const unitPlane = () => cached('plane1', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
export function contactShadow(w, d) {
  const m = new THREE.Mesh(unitPlane(), contactMaterial());
  m.scale.set(w * 1.15, 1, d * 1.15);
  m.position.y = 0.004;
  m.castShadow = m.receiveShadow = false;
  m.renderOrder = -1;
  m.userData.shadow = true;
  return m;
}

// Darken vertex colours below belowY (cushion creases, under seats). Adds a colour attribute; use with a
// vertex-colour material: mat(name, colour, true).
export function crease(geometry, { belowY = 0, amount = 0.35, fade = 0.25 } = {}) {
  const p = geometry.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (belowY - p.getY(i)) / fade)), v = 1 - amount * t;
    c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geometry;
}

export function group(x = 0, z = 0, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; return g;
}

// Scale a geometry's UVs so a texture repeats once per texSize metres (call on an un-shared geometry).
export function scaleUV(geometry, sx, sy) {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
  uv.needsUpdate = true;
  return geometry;
}

// Add a mesh to a parent with shadows on.
export function add(parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

// Merge every mesh under root into one mesh per (material, casts shadow). Returns
// {meshes:[{geometry, material, cast, tint}], markers:[{pos, data}]} with positions relative to root.
// Objects with userData.lamp become markers. Used to cut draw calls on the tablet.
export function mergeByMaterial(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), m4 = new THREE.Matrix4();
  const buckets = new Map(), markers = [];
  root.traverse(o => {
    if (o.userData.lamp) { markers.push({ pos: new THREE.Vector3().setFromMatrixPosition(m4.multiplyMatrices(inv, o.matrixWorld)), data: { ...o.userData } }); return; }
    if (!o.isMesh || o.isInstancedMesh) return;
    const sig = o.material.uuid + '|' + (o.castShadow ? 1 : 0);
    let b = buckets.get(sig);
    if (!b) buckets.set(sig, (b = { material: o.material, cast: o.castShadow, tint: false, geos: [] }));
    b.tint ||= !!o.userData.tint;
    let c = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    c.applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld));
    c.clearGroups();
    b.geos.push(c);
  });
  const meshes = [...buckets.values()].map(b => {
    // every part needs the same attributes: fill a missing uv with 0 and a missing colour with white
    const want = new Set(b.geos.flatMap(g => Object.keys(g.attributes)).filter(k => ['position', 'normal', 'uv', 'color'].includes(k)));
    for (const g of b.geos) {
      for (const k of Object.keys(g.attributes)) if (!want.has(k)) g.deleteAttribute(k);
      const n = g.attributes.position.count;
      if (want.has('uv') && !g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      if (want.has('color') && !g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
      if (want.has('normal') && !g.attributes.normal) g.computeVertexNormals();
    }
    const geometry = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (b.geos.length > 1) b.geos.forEach(x => x.dispose());
    return { geometry, material: b.material, cast: b.cast, tint: b.tint };
  });
  return { meshes, markers };
}

// Replace a group's meshes with merged ones (in place). Returns the new meshes.
export function mergeInPlace(group) {
  const { meshes } = mergeByMaterial(group);
  const old = []; group.traverse(o => o !== group && o.isMesh && !o.isInstancedMesh && old.push(o));
  old.forEach(o => o.parent.remove(o));
  return meshes.map(p => {
    const m = new THREE.Mesh(p.geometry, p.material);
    m.castShadow = p.cast; m.receiveShadow = true; m.userData.tint = p.tint;
    group.add(m);
    return m;
  });
}
