// The furniture and garden catalog in the new style. Every item is built in code from rounded boxes,
// lathe shapes and spheres. Item space: origin on the floor at the item's centre, front facing +z.
// Recolourable meshes carry userData.tint; lamps carry a PointLight with userData.lamp.
import * as THREE from 'three';
import { rbox, lathe, sphere, cyl, leafGeo, contactShadow, crease, add, mergeByMaterial } from './geometry.js';
import { mat, mix, materialQuality } from './materials.js';

export const CATS = ['Living', 'Bedroom', 'Kitchen', 'Bath', 'Fun'];

/* ---------- helpers ---------- */
const CR = new Map();
// A creased (vertex-darkened) copy of a cached geometry, itself cached.
function creased(geo, belowY, amount = 0.35, fade = 0.25) {
  const k = geo.uuid + '|' + belowY + '|' + amount + '|' + fade;
  let g = CR.get(k); if (!g) CR.set(k, (g = crease(geo.clone(), { belowY, amount, fade })));
  return g;
}
function tint(parent, geo, name, colour, x, y, z, rx, ry, rz, vc = false) {
  const m = add(parent, geo, mat(name, colour, vc), x, y, z, rx, ry, rz);
  m.userData.tint = true;
  return m;
}
// Same as tint, for parts in a shade of the item colour (rebuilt on recolour, but not the colour itself).
const tone = (parent, geo, name, colour, x, y, z, rx, ry, rz, vc = false) => add(parent, geo, mat(name, colour, vc), x, y, z, rx, ry, rz);
const M = (parent, geo, name, x, y, z, rx, ry, rz) => add(parent, geo, mat(name), x, y, z, rx, ry, rz);
// Turned leg of height h and thickness t, standing on y=0.
const legGeo = (h, t) => lathe([[0, 0], [t * 0.35, 0], [t * 0.4, h * 0.12], [t * 0.3, h * 0.55], [t * 0.5, h * 0.85], [t * 0.5, h], [0, h]], 12);
function legs(parent, w, d, h, inset, paint) {
  const out = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = sx * (w / 2 - inset), z = sz * (d / 2 - inset);
    out.push(paint.colour ? tint(parent, legGeo(h, 0.07), paint.name, paint.colour, x, 0, z) : M(parent, legGeo(h, 0.07), paint.name, x, 0, z));
  }
  return out;
}
const knob = (p, x, y, z) => M(p, sphere(0.018, 10, 8), 'brass', x, y, z);
function lampLight(parent, y, power = 1, shade) {
  // A marker, not a real light: render.js moves a fixed pool of lights to the nearest markers.
  const l = new THREE.Object3D();
  l.position.set(0, y, 0); l.userData.lamp = true; l.userData.power = power; l.userData.shade = shade;
  parent.add(l);
  return l;
}
function leafCluster(p, x, y, z, n, size, spread, seed = 1) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.39 + seed, r = spread * (0.4 + ((i * 37 + seed * 11) % 10) / 16);
    const s = M(p, sphere(size, 12, 10), i % 2 ? 'leaf' : 'leaf2', x + Math.cos(a) * r, y + ((i * 13) % 5) / 5 * size * 0.8, z + Math.sin(a) * r);
    s.scale.set(1, 0.8, 1);
  }
}

/* ---------- item definitions ---------- */
const WOOD = '#b07d4f';
const D = {};
const def = (id, name, cat, colour, footprint, build, extra = {}) => (D[id] = { name, cat, colour, footprint, mount: 'floor', build, ...extra });

// Living
def('sofa', 'Sofa', 'Living', '#ff8fab', [1.8, 0.8], (g, c) => {
  tint(g, creased(rbox(1.8, 0.24, 0.8, 0.06), 0, 0.3), 'fabric', c, 0, 0.2, 0, 0, 0, 0, true);
  tint(g, creased(rbox(1.8, 0.52, 0.22, 0.09), -0.1, 0.3), 'fabric', c, 0, 0.56, -0.29, 0, 0, 0, true);
  for (const s of [-1, 1]) tint(g, creased(rbox(0.22, 0.5, 0.8, 0.09), -0.1, 0.3), 'fabric', c, s * 0.79, 0.37, 0, 0, 0, 0, true);
  for (const s of [-1, 1]) tone(g, creased(rbox(0.68, 0.16, 0.6, 0.07), -0.04, 0.35), 'fabric', mix(c, 0.12), s * 0.345, 0.39, 0.06, 0, 0, 0, true);
  M(g, rbox(0.36, 0.3, 0.12, 0.06), 'knit', -0.5, 0.58, -0.13, -0.25, 0.2, 0);
  for (const [x, z] of [[-0.8, -0.32], [0.8, -0.32], [-0.8, 0.32], [0.8, 0.32]]) M(g, cyl(0.025, 0.018, 0.08, 10), 'brass', x, 0.04, z);
});
def('armchair', 'Armchair', 'Living', '#a0c4ff', [0.9, 0.8], (g, c) => {
  tint(g, creased(rbox(0.9, 0.24, 0.8, 0.06), 0, 0.3), 'velvet', c, 0, 0.2, 0, 0, 0, 0, true);
  tint(g, creased(rbox(0.9, 0.55, 0.2, 0.09), -0.1, 0.3), 'velvet', c, 0, 0.57, -0.3, 0, 0, 0, true);
  for (const s of [-1, 1]) tint(g, creased(rbox(0.16, 0.46, 0.8, 0.07), -0.1, 0.3), 'velvet', c, s * 0.37, 0.35, 0, 0, 0, 0, true);
  tone(g, creased(rbox(0.58, 0.14, 0.6, 0.06), -0.03, 0.35), 'velvet', mix(c, 0.1), 0, 0.38, 0.05, 0, 0, 0, true);
  for (const [x, z] of [[-0.38, -0.32], [0.38, -0.32], [-0.38, 0.32], [0.38, 0.32]]) M(g, legGeo(0.08, 0.06), 'darkWood', x, 0, z);
});
def('coffee', 'Coffee table', 'Living', WOOD, [1, 0.6], (g, c) => {
  tint(g, rbox(1, 0.05, 0.6, 0.02), 'grain', c, 0, 0.405, 0);
  tint(g, rbox(0.86, 0.025, 0.46, 0.01), 'grain', c, 0, 0.12, 0);
  legs(g, 1, 0.6, 0.38, 0.07, { name: 'grain', colour: c });
  M(g, rbox(0.22, 0.03, 0.16, 0.008), 'paper:1', 0.18, 0.445, 0.04, 0, 0.3, 0);
  M(g, lathe([[0, 0], [0.05, 0], [0.06, 0.03], [0.045, 0.1], [0.02, 0.13], [0, 0.13]], 16), 'ceramic', -0.25, 0.43, -0.05);
});
def('tv', 'TV stand', 'Living', '#f4f1ea', [1.4, 0.4], (g, c) => {
  tint(g, rbox(1.4, 0.4, 0.4, 0.03), 'grain', c, 0, 0.28, 0);
  for (const x of [-0.35, 0.35]) { M(g, rbox(0.66, 0.32, 0.02, 0.01), 'paint', x, 0.28, 0.2); knob(g, x + (x < 0 ? 0.26 : -0.26), 0.28, 0.215); }
  legs(g, 1.4, 0.4, 0.08, 0.06, { name: 'darkWood' });
  M(g, rbox(1.2, 0.7, 0.045, 0.015), 'black', 0, 0.86, -0.05);
  M(g, new THREE.PlaneGeometry(1.14, 0.64), 'screen', 0, 0.86, -0.026);
  M(g, rbox(0.3, 0.02, 0.16, 0.008), 'black', 0, 0.49, -0.05);
  M(g, cyl(0.02, 0.02, 0.06, 8), 'black', 0, 0.52, -0.05);
});
def('shelf', 'Bookshelf', 'Living', WOOD, [1, 0.35], (g, c) => {
  tint(g, rbox(1, 1.6, 0.03, 0.01), 'grain', c, 0, 0.8, -0.16);
  for (const s of [-1, 1]) tint(g, rbox(0.04, 1.6, 0.35, 0.012), 'grain', c, s * 0.48, 0.8, 0);
  for (const y of [0.03, 0.42, 0.81, 1.2, 1.585]) tint(g, rbox(0.96, 0.03, 0.34, 0.008), 'grain', c, 0, y, 0);
  const cols = ['#c0605a', '#3f5a73', '#d9a441', '#7f9c86', '#e9e1d6', '#6b4f7a'];
  let k = 0;
  for (const y of [0.045, 0.435, 0.825]) {
    let x = -0.44;
    while (x < 0.3) {
      const w = 0.035 + ((k * 7) % 4) * 0.008, h = 0.24 + ((k * 5) % 5) * 0.025;
      const b = add(g, rbox(w, h, 0.22, 0.006), mat('flat', cols[k % cols.length]), x + w / 2, y + h / 2, 0.01);
      if (k % 9 === 4) b.rotation.z = 0.25;
      x += w + 0.004; k++;
    }
  }
  M(g, lathe([[0, 0], [0.06, 0], [0.07, 0.11], [0, 0.11]], 14), 'terracotta', 0.3, 1.215, 0);
  leafCluster(g, 0.3, 1.36, 0, 5, 0.05, 0.04);
  M(g, lathe([[0, 0], [0.04, 0], [0.05, 0.06], [0.02, 0.16], [0, 0.16]], 14), 'ceramic', -0.25, 1.215, 0);
});

// Bedroom
def('bed', 'Bed', 'Bedroom', '#cdb4f6', [1.4, 2.03], (g, c) => {
  M(g, rbox(1.4, 0.26, 2, 0.04), 'grain', 0, 0.17, 0);
  M(g, rbox(1.3, 0.2, 1.9, 0.07), 'fabric', 0, 0.39, 0).material = mat('fabric', '#fbf7f0');
  tint(g, creased(rbox(1.36, 0.08, 1.3, 0.04), 0.0, 0.25), 'fabric', c, 0, 0.5, 0.33, 0, 0, 0, true);
  tone(g, rbox(1.36, 0.1, 0.18, 0.05), 'fabric', mix(c, 0.25), 0, 0.5, -0.38);
  for (const x of [-0.32, 0.32]) M(g, creased(rbox(0.5, 0.13, 0.32, 0.06), -0.03, 0.3), 'fabric', x, 0.55, -0.7).material = mat('fabric', '#fffaf0', true);
  tint(g, creased(rbox(1.44, 0.62, 0.12, 0.06), 0.1, 0.25), 'velvet', c, 0, 0.55, -0.97, 0, 0, 0, true);
  for (const [x, z] of [[-0.62, -0.92], [0.62, -0.92], [-0.62, 0.92], [0.62, 0.92]]) M(g, legGeo(0.05, 0.06), 'darkWood', x, 0, z);
});
def('night', 'Nightstand', 'Bedroom', '#f4f1ea', [0.5, 0.41], (g, c) => {
  tint(g, rbox(0.5, 0.42, 0.4, 0.025), 'grain', c, 0, 0.27, 0);
  M(g, rbox(0.42, 0.15, 0.02, 0.01), 'paint', 0, 0.36, 0.2); knob(g, 0, 0.36, 0.215);
  M(g, rbox(0.42, 0.15, 0.02, 0.01), 'paint', 0, 0.19, 0.2); knob(g, 0, 0.19, 0.215);
  legs(g, 0.5, 0.4, 0.06, 0.05, { name: 'darkWood' });
  M(g, lathe([[0, 0], [0.07, 0], [0.075, 0.02], [0.05, 0.08], [0.06, 0.15], [0.015, 0.2], [0, 0.2]], 16), 'ceramic', 0.08, 0.48, -0.04);
  const shade = M(g, lathe([[0.08, 0], [0.11, 0], [0.13, 0.13], [0.1, 0.13]].map(([r, y]) => [r, y]), 20), 'shade', 0.08, 0.66, -0.04);
  shade.material = mat('shade', '#ffd34e');
  lampLight(g, 0.72, 0.5, shade.material).position.x = 0.08;
}, { lamp: true });
def('wardrobe', 'Wardrobe', 'Bedroom', '#f4f1ea', [1.2, 0.58], (g, c) => {
  tint(g, rbox(1.2, 1.36, 0.55, 0.03), 'grain', c, 0, 0.76, 0);
  tint(g, rbox(1.26, 0.05, 0.6, 0.015), 'grain', c, 0, 1.45, 0);
  for (const x of [-0.3, 0.3]) {
    M(g, rbox(0.56, 1.24, 0.02, 0.012), 'paint', x, 0.76, 0.276);
    M(g, rbox(0.42, 0.5, 0.02, 0.012), 'paint', x, 1.0, 0.285);
    M(g, rbox(0.42, 0.5, 0.02, 0.012), 'paint', x, 0.45, 0.285);
    M(g, cyl(0.012, 0.012, 0.18, 8), 'brass', x < 0 ? -0.05 : 0.05, 0.8, 0.31);
  }
  legs(g, 1.2, 0.55, 0.08, 0.06, { name: 'darkWood' });
});
def('desk', 'Desk', 'Bedroom', '#ffffff', [1.2, 0.6], (g, c) => {
  tint(g, rbox(1.2, 0.04, 0.6, 0.015), 'grain', c, 0, 0.72, 0);
  tint(g, rbox(0.36, 0.5, 0.54, 0.02), 'grain', c, 0.38, 0.45, 0);
  for (const y of [0.6, 0.42, 0.26]) { M(g, rbox(0.32, 0.14, 0.02, 0.008), 'paint', 0.38, y, 0.275); knob(g, 0.38, y, 0.29); }
  for (const [x, z] of [[-0.54, -0.24], [-0.54, 0.24], [0.54, -0.24], [0.54, 0.24]]) tint(g, cyl(0.022, 0.016, 0.7, 10), 'grain', c, x, 0.35, z);
  M(g, rbox(0.34, 0.012, 0.24, 0.004), 'metal', -0.2, 0.746, 0.04);
  M(g, rbox(0.34, 0.22, 0.012, 0.004), 'metal', -0.2, 0.86, -0.08, -0.25, 0, 0);
  M(g, new THREE.PlaneGeometry(0.31, 0.19), 'screen', -0.2, 0.86, -0.072, -0.25, 0, 0);
  M(g, lathe([[0, 0], [0.03, 0], [0.032, 0.1], [0, 0.1]], 12), 'ceramic', 0.45, 0.74, -0.15);
});
def('chair', 'Chair', 'Bedroom', '#ff9f68', [0.45, 0.45], (g, c) => {
  tint(g, rbox(0.45, 0.04, 0.45, 0.015), 'grain', c, 0, 0.44, 0);
  M(g, creased(rbox(0.4, 0.05, 0.4, 0.02), -0.01, 0.3), 'fabric', 0, 0.485, 0.01).material = mat('fabric', '#f2e6d6', true);
  for (const [x, z] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) tint(g, legGeo(0.42, 0.05), 'grain', c, x, 0, z);
  for (const x of [-0.19, 0.19]) tint(g, cyl(0.014, 0.014, 0.46, 8), 'grain', c, x, 0.67, -0.205);
  tint(g, rbox(0.42, 0.1, 0.03, 0.012), 'grain', c, 0, 0.86, -0.205);
  for (const x of [-0.09, 0, 0.09]) tint(g, cyl(0.009, 0.009, 0.32, 8), 'grain', c, x, 0.66, -0.205);
});
def('mirror', 'Big mirror', 'Bedroom', '#c9a227', [0.7, 0.45], (g, c) => {
  tint(g, rbox(0.7, 1.5, 0.05, 0.02), 'brass', c, 0, 0.78, 0, -0.08, 0, 0);
  M(g, rbox(0.6, 1.38, 0.012, 0.005), 'mirror', 0, 0.78, 0.024, -0.08, 0, 0);
  tint(g, cyl(0.012, 0.012, 1.3, 8), 'brass', c, 0, 0.64, -0.13, 0.2, 0, 0);
});

// Kitchen
def('counter', 'Counter', 'Kitchen', '#81b29a', [1.64, 0.65], (g, c) => {
  tint(g, rbox(1.6, 0.78, 0.6, 0.02), 'paint', c, 0, 0.44, 0);
  M(g, rbox(1.56, 0.06, 0.56, 0.01), 'darkWood', 0, 0.03, 0);
  for (const x of [-0.6, -0.2, 0.2, 0.6]) { tone(g, rbox(0.38, 0.66, 0.02, 0.012), 'paint', mix(c, 0.08), x, 0.45, 0.3); M(g, rbox(0.14, 0.014, 0.025, 0.006), 'metal', x, 0.72, 0.325); }
  M(g, rbox(1.64, 0.05, 0.65, 0.01), 'ceramic', 0, 0.855, 0.01).material = mat('stone', '#f2efe9');
  M(g, rbox(0.34, 0.02, 0.22, 0.008), 'grain', -0.45, 0.89, 0.04);
  M(g, lathe([[0, 0], [0.06, 0], [0.12, 0.06], [0.13, 0.08], [0, 0.03]], 18), 'ceramic', 0.4, 0.88, -0.05);
  for (const [x, z, col] of [[0.38, -0.05, '#ff5a5f'], [0.44, -0.02, '#ffd34e'], [0.4, -0.1, '#7cc36b']]) add(g, sphere(0.04, 12, 10), mat('plastic', col), x, 0.94, z);
});
def('stove', 'Stove', 'Kitchen', '#e9e9ee', [0.7, 0.61], (g, c) => {
  tint(g, rbox(0.7, 0.84, 0.6, 0.03), 'paint', c, 0, 0.43, 0);
  M(g, rbox(0.68, 0.02, 0.58, 0.008), 'screen', 0, 0.86, 0);
  for (const [x, z] of [[-0.16, -0.13], [0.16, -0.13], [-0.16, 0.13], [0.16, 0.13]]) M(g, new THREE.TorusGeometry(0.075, 0.008, 6, 24), 'metal', x, 0.874, z, Math.PI / 2, 0, 0);
  M(g, rbox(0.56, 0.4, 0.02, 0.015), 'black', 0, 0.4, 0.3);
  M(g, new THREE.PlaneGeometry(0.42, 0.24), 'screen', 0, 0.4, 0.312);
  M(g, cyl(0.012, 0.012, 0.44, 8), 'metal', 0, 0.64, 0.33, 0, 0, Math.PI / 2);
  for (const x of [-0.24, -0.08, 0.08, 0.24]) M(g, cyl(0.022, 0.022, 0.025, 12), 'black', x, 0.77, 0.31, Math.PI / 2, 0, 0);
});
def('fridge', 'Fridge', 'Kitchen', '#a0c4ff', [0.75, 0.7], (g, c) => {
  tint(g, rbox(0.75, 1.66, 0.65, 0.08), 'paint', c, 0, 0.87, 0);
  M(g, rbox(0.72, 0.012, 0.02, 0.004), 'paint', 0, 1.15, 0.325).material = mat('paint', mix(c, 0.35, '#000000'));
  for (const y of [1.4, 0.8]) M(g, rbox(0.03, 0.34, 0.04, 0.012), 'metal', 0.28, y, 0.34);
  legs(g, 0.7, 0.6, 0.04, 0.06, { name: 'metal' });
  add(g, rbox(0.08, 0.06, 0.012, 0.01), mat('plastic', '#ffd34e'), -0.15, 1.45, 0.328);
  add(g, rbox(0.06, 0.08, 0.012, 0.01), mat('plastic', '#ff8fab'), -0.05, 1.38, 0.328, 0, 0, 0.2);
});
def('dining', 'Dining table', 'Kitchen', WOOD, [1.4, 0.9], (g, c) => {
  tint(g, rbox(1.4, 0.05, 0.9, 0.02), 'grain', c, 0, 0.735, 0);
  tint(g, rbox(1.24, 0.08, 0.74, 0.01), 'grain', c, 0, 0.67, 0);
  legs(g, 1.4, 0.9, 0.71, 0.08, { name: 'grain', colour: c });
  M(g, lathe([[0, 0], [0.05, 0], [0.07, 0.06], [0.04, 0.16], [0.05, 0.2], [0, 0.2]], 16), 'ceramic', 0, 0.76, 0);
  for (const [x, z, col] of [[-0.04, 0, '#ff5a5f'], [0.04, 0.03, '#ffd34e'], [0, -0.05, '#ff8fab'], [0.03, -0.02, '#ffffff']]) add(g, sphere(0.045, 12, 10), mat('plastic', col), x, 1.0, z);
  leafCluster(g, 0, 0.96, 0, 4, 0.04, 0.06);
});
def('stool', 'Bar stool', 'Kitchen', '#ff4f7b', [0.4, 0.4], (g, c) => {
  tint(g, creased(lathe([[0, 0], [0.19, 0], [0.2, 0.03], [0.17, 0.07], [0, 0.075]], 24), 0.03, 0.3, 0.04), 'velvet', c, 0, 0.66, 0, 0, 0, 0, true);
  M(g, cyl(0.022, 0.022, 0.64, 10), 'metal', 0, 0.33, 0);
  M(g, lathe([[0, 0], [0.18, 0], [0.18, 0.015], [0.04, 0.04], [0, 0.04]], 24), 'metal', 0, 0, 0);
  M(g, new THREE.TorusGeometry(0.13, 0.01, 6, 24), 'metal', 0, 0.28, 0, Math.PI / 2, 0, 0);
});

// Bath
def('tub', 'Bathtub', 'Bath', '#ffffff', [1.6, 0.75], (g, c) => {
  tint(g, rbox(1.6, 0.44, 0.75, 0.12), 'ceramic', c, 0, 0.3, 0);
  for (const z of [-0.335, 0.335]) tint(g, rbox(1.6, 0.12, 0.08, 0.04), 'ceramic', c, 0, 0.53, z);
  for (const x of [-0.76, 0.76]) tint(g, rbox(0.08, 0.12, 0.75, 0.04), 'ceramic', c, x, 0.53, 0);
  M(g, rbox(1.46, 0.02, 0.6, 0.008), 'water', 0, 0.54, 0);
  for (const [x, z] of [[-0.68, -0.28], [0.68, -0.28], [-0.68, 0.28], [0.68, 0.28]]) M(g, lathe([[0, 0], [0.04, 0], [0.03, 0.06], [0.05, 0.1], [0, 0.1]], 10), 'brass', x, 0, z);
  M(g, cyl(0.018, 0.018, 0.22, 8), 'metal', -0.76, 0.66, 0);
  M(g, cyl(0.015, 0.015, 0.12, 8), 'metal', -0.7, 0.76, 0, 0, 0, Math.PI / 2);
  for (const [x, z, r] of [[0.3, 0.1, 0.08], [0.1, -0.05, 0.1], [0.45, -0.1, 0.07], [0.2, 0.15, 0.06]]) add(g, sphere(r, 12, 10), mat('ceramic', '#ffffff'), x, 0.56, z).scale.y = 0.5;
});
def('toilet', 'Toilet', 'Bath', '#ffffff', [0.45, 0.61], (g, c) => {
  tint(g, lathe([[0, 0], [0.13, 0], [0.12, 0.1], [0.17, 0.3], [0.19, 0.4], [0, 0.4]], 22), 'ceramic', c, 0, 0, 0.06);
  tint(g, rbox(0.42, 0.42, 0.17, 0.04), 'ceramic', c, 0, 0.55, -0.21);
  add(g, cyl(0.2, 0.2, 0.03, 22), mat('plastic', '#ffc2d1'), 0, 0.415, 0.06);
  M(g, rbox(0.08, 0.02, 0.03, 0.008), 'metal', 0.12, 0.72, -0.12);
});
def('vanity', 'Sink', 'Bath', '#9bf6d6', [0.84, 0.54], (g, c) => {
  tint(g, rbox(0.8, 0.74, 0.5, 0.025), 'paint', c, 0, 0.43, 0);
  for (const x of [-0.19, 0.19]) { tone(g, rbox(0.36, 0.6, 0.02, 0.012), 'paint', mix(c, 0.1), x, 0.43, 0.25); knob(g, x + (x < 0 ? 0.13 : -0.13), 0.55, 0.265); }
  legs(g, 0.8, 0.5, 0.06, 0.05, { name: 'brass' });
  M(g, rbox(0.84, 0.05, 0.54, 0.015), 'ceramic', 0, 0.825, 0);
  M(g, cyl(0.17, 0.15, 0.012, 24), 'water', 0, 0.851, 0.03);
  M(g, lathe([[0, 0], [0.02, 0], [0.015, 0.16], [0, 0.16]], 10), 'metal', 0, 0.85, -0.19);
  M(g, cyl(0.012, 0.012, 0.1, 8), 'metal', 0, 0.99, -0.15, Math.PI / 2, 0, 0);
  M(g, rbox(0.62, 0.72, 0.035, 0.03), 'paint', 0, 1.45, -0.24);
  M(g, rbox(0.56, 0.66, 0.01, 0.02), 'mirror', 0, 1.45, -0.22);
});
def('towel', 'Towel rack', 'Bath', '#ff8fab', [0.64, 0.25], (g, c) => {
  for (const x of [-0.3, 0.3]) { M(g, cyl(0.015, 0.015, 1, 10), 'metal', x, 0.5, 0); M(g, rbox(0.06, 0.02, 0.22, 0.01), 'metal', x, 0.01, 0); }
  M(g, cyl(0.012, 0.012, 0.6, 8), 'metal', 0, 0.95, 0, 0, 0, Math.PI / 2);
  tint(g, creased(rbox(0.5, 0.6, 0.04, 0.02), 0.3, 0.12, 0.4), 'fabric', c, 0, 0.66, 0.01, 0, 0, 0, true);
  tint(g, rbox(0.5, 0.06, 0.08, 0.03), 'fabric', c, 0, 0.95, 0);
});

// Fun and decor
def('plant', 'House plant', 'Fun', '#e07a5f', [0.64, 0.6], (g, c) => {
  tint(g, lathe([[0, 0], [0.13, 0], [0.18, 0.3], [0.19, 0.32], [0, 0.32]], 22), 'terracotta', c, 0, 0, 0);
  M(g, cyl(0.17, 0.17, 0.02, 20), 'soil', 0, 0.3, 0);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.39, tilt = 0.35 + (i % 3) * 0.2;
    const l = M(g, leafGeo(), i % 2 ? 'leaf' : 'leaf2', Math.cos(a) * 0.04, 0.3, Math.sin(a) * 0.04);
    l.rotation.set(0, -a + Math.PI / 2, 0, 'YXZ'); l.rotateX(-tilt); l.scale.setScalar(0.8 + (i % 4) * 0.1);
  }
});
def('lamp', 'Floor lamp', 'Fun', '#ffd34e', [0.52, 0.52], (g, c) => {
  M(g, lathe([[0, 0], [0.2, 0], [0.21, 0.02], [0.05, 0.05], [0, 0.05]], 24), 'black', 0, 0, 0);
  M(g, cyl(0.016, 0.016, 1.38, 10), 'brass', 0, 0.74, 0);
  const shade = tint(g, lathe([[0.14, 0], [0.26, 0], [0.25, 0.02], [0.13, 0.3], [0.12, 0.3]], 28), 'shade', c, 0, 1.36, 0);
  M(g, sphere(0.05, 12, 10), 'bulb', 0, 1.45, 0);
  lampLight(g, 1.45, 1, shade.material);
}, { lamp: true });
def('rug', 'Round rug', 'Fun', '#ffc2d1', [1.8, 1.8], (g, c) => {
  const r = tint(g, cyl(0.9, 0.9, 0.016, 48), 'rug', c, 0, 0.008, 0);
  r.castShadow = false;
  const inner = tone(g, cyl(0.6, 0.6, 0.018, 48), 'knit', mix(c, 0.35), 0, 0.009, 0);
  inner.castShadow = false;
});
def('beanbag', 'Beanbag', 'Fun', '#ff9f68', [0.84, 0.84], (g, c) => {
  tint(g, creased(sphere(0.42, 28, 20), -0.05, 0.3, 0.3), 'velvet', c, 0, 0.24, 0, 0, 0, 0, true).scale.set(1, 0.58, 1);
  tint(g, creased(sphere(0.3, 24, 16), 0, 0.25, 0.3), 'velvet', c, 0, 0.42, -0.16, 0, 0, 0, true).scale.set(1.1, 0.75, 0.75);
});
def('cat', 'Cat', 'Fun', '#ff9f1c', [0.4, 0.55], (g, c) => {
  tint(g, sphere(0.16, 18, 14), 'fur', c, 0, 0.15, -0.02).scale.set(1, 0.85, 1.25);
  tint(g, sphere(0.11, 18, 14), 'fur', c, 0, 0.32, 0.15);
  for (const s of [-1, 1]) tint(g, new THREE.ConeGeometry(0.035, 0.08, 10), 'fur', c, s * 0.06, 0.42, 0.15, 0, 0, -s * 0.25);
  tint(g, new THREE.TorusGeometry(0.14, 0.025, 8, 20, Math.PI * 1.1), 'fur', c, -0.04, 0.05, -0.12, Math.PI / 2, 0, 1.6);
  for (const s of [-1, 1]) { M(g, sphere(0.018, 10, 8), 'black', s * 0.04, 0.34, 0.25); add(g, sphere(0.02, 10, 8), mat('fur', mix(c, 0.5)), s * 0.07, 0.04, 0.12); }
  add(g, sphere(0.012, 8, 6), mat('plastic', '#ff8fab'), 0, 0.31, 0.26);
});
def('aquarium', 'Aquarium', 'Fun', '#3d5a80', [0.92, 0.42], (g, c) => {
  tint(g, rbox(0.9, 0.6, 0.4, 0.025), 'paint', c, 0, 0.3, 0);
  M(g, rbox(0.86, 0.02, 0.36, 0.006), 'stone', 0, 0.61, 0).material = mat('stone', '#e8d9b0');
  M(g, rbox(0.86, 0.44, 0.36, 0.01), 'water', 0, 0.83, 0);
  M(g, rbox(0.9, 0.5, 0.4, 0.012), 'glass', 0, 0.85, 0);
  tint(g, rbox(0.92, 0.04, 0.42, 0.012), 'paint', c, 0, 1.12, 0);
  for (const [x, y, z, col] of [[-0.15, 0.85, 0.08, '#ff9f1c'], [0.2, 0.95, -0.05, '#ff4f7b'], [0.05, 0.75, 0, '#ffd34e']]) {
    const f = add(g, sphere(0.04, 12, 10), mat('plastic', col), x, y, z); f.scale.set(1.4, 0.8, 0.5);
    add(g, new THREE.ConeGeometry(0.03, 0.05, 8), mat('plastic', col), x - 0.06, y, z, 0, 0, Math.PI / 2);
  }
  for (const x of [-0.3, 0.32]) for (let i = 0; i < 3; i++) M(g, leafGeo(), 'leaf2', x + i * 0.03, 0.62, -0.1, 0, i, 0).scale.setScalar(0.5);
});

// Garden
def('tree', 'Apple tree', 'Garden', '#ff5a5f', [1.45, 1.3], (g, c) => {
  M(g, lathe([[0, 0], [0.16, 0], [0.11, 0.15], [0.09, 0.8], [0.06, 1.15], [0, 1.15]], 12), 'bark', 0, 0, 0);
  for (const [x, y, z, r] of [[0, 1.4, 0, 0.55], [0.3, 1.62, 0.15, 0.42], [-0.32, 1.55, -0.1, 0.4], [0.05, 1.85, -0.15, 0.38], [-0.1, 1.3, 0.3, 0.36]])
    M(g, sphere(r, 16, 12), r > 0.45 ? 'leaf' : 'leaf2', x, y, z).scale.set(1, 0.88, 1);
  for (const [x, y, z] of [[0.45, 1.25, 0.35], [-0.4, 1.4, 0.4], [0.2, 1.85, 0.25], [-0.5, 1.15, -0.15], [0.55, 1.6, -0.1], [-0.15, 1.95, 0.15]])
    tint(g, sphere(0.06, 12, 10), 'plastic', c, x, y, z);
});
def('pine', 'Pine tree', 'Garden', '#2f7d4a', [1.2, 1.2], (g, c) => {
  M(g, cyl(0.07, 0.1, 0.5, 10), 'bark', 0, 0.25, 0);
  for (const [r, y, h] of [[0.6, 0.45, 0.85], [0.48, 0.9, 0.75], [0.34, 1.32, 0.68]])
    tint(g, lathe([[0, 0], [r, 0], [r * 0.92, 0.06], [r * 0.5, h * 0.55], [0, h]], 16), 'leaf', c, 0, y, 0);
});
def('bush', 'Flower bush', 'Garden', '#ff8fab', [0.85, 0.75], (g, c) => {
  leafCluster(g, 0, 0.24, 0, 7, 0.22, 0.17, 3);
  for (let i = 0; i < 12; i++) { const a = i * 2.39, r = 0.2 + (i % 3) * 0.06; tint(g, sphere(0.05, 10, 8), 'plastic', c, Math.cos(a) * r, 0.28 + (i % 4) * 0.08, Math.sin(a) * r * 0.8); }
});
def('hedge', 'Hedge', 'Garden', '#3f8f47', [1.5, 0.55], (g, c) => {
  tint(g, rbox(1.46, 0.56, 0.48, 0.18), 'leaf', c, 0, 0.29, 0);
  for (let i = 0; i < 9; i++) tone(g, sphere(0.13, 12, 10), 'leaf', mix(c, 0.12), -0.6 + i * 0.15, 0.52 + (i % 2) * 0.04, ((i % 3) - 1) * 0.1);
});
def('flowers', 'Flower bed', 'Garden', '#cdb4f6', [1.4, 0.6], (g, c) => {
  M(g, rbox(1.4, 0.2, 0.6, 0.03), 'grain', 0, 0.1, 0).material = mat('grain', '#a77b55');
  M(g, rbox(1.3, 0.03, 0.5, 0.01), 'soil', 0, 0.2, 0);
  [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5].forEach((x, i) => {
    const z = i % 2 ? 0.1 : -0.1;
    M(g, cyl(0.01, 0.01, 0.22, 6), 'leaf', x, 0.3, z);
    M(g, leafGeo(), 'leaf2', x, 0.22, z, 0.6, i, 0).scale.setScalar(0.35);
    for (let k = 0; k < 5; k++) (i % 2 ? tint : tone)(g, sphere(0.035, 10, 8), 'plastic', i % 2 ? c : mix(c, 0.4), x + Math.cos(k * 1.26) * 0.04, 0.42, z + Math.sin(k * 1.26) * 0.04);
    add(g, sphere(0.025, 8, 6), mat('plastic', '#ffd34e'), x, 0.43, z);
  });
});
def('veg', 'Veggie patch', 'Garden', '#ff9f1c', [1.2, 1], (g, c) => {
  M(g, rbox(1.2, 0.18, 1, 0.03), 'grain', 0, 0.09, 0).material = mat('grain', '#8e6a4a');
  M(g, rbox(1.1, 0.03, 0.9, 0.01), 'soil', 0, 0.18, 0);
  for (const x of [-0.35, 0, 0.35]) {
    for (const z of [-0.3, 0]) M(g, sphere(0.1, 12, 10), (x + z) % 2 ? 'leaf' : 'leaf2', x, 0.24, z).scale.set(1, 0.75, 1);
    tint(g, new THREE.ConeGeometry(0.035, 0.14, 10), 'plastic', c, x, 0.17, 0.3, Math.PI, 0, 0);
    for (let k = 0; k < 3; k++) M(g, leafGeo(), 'leaf2', x, 0.22, 0.3, 0.3, k * 2.1, 0).scale.setScalar(0.3);
  }
});
def('bench', 'Bench', 'Garden', '#e07a5f', [1.4, 0.5], (g, c) => {
  for (const z of [-0.14, 0, 0.14]) tint(g, rbox(1.4, 0.035, 0.12, 0.012), 'grain', c, 0, 0.45, z);
  for (const y of [0.62, 0.78]) tint(g, rbox(1.4, 0.1, 0.03, 0.012), 'grain', c, 0, y, -0.2, -0.12, 0, 0);
  for (const x of [-0.6, 0.6]) {
    M(g, rbox(0.04, 0.44, 0.04, 0.01), 'black', x, 0.22, 0.17);
    M(g, rbox(0.04, 0.86, 0.04, 0.01), 'black', x, 0.43, -0.2, -0.12, 0, 0);
    M(g, rbox(0.04, 0.04, 0.42, 0.01), 'black', x, 0.42, -0.01);
    M(g, rbox(0.04, 0.04, 0.4, 0.01), 'black', x, 0.62, 0.0);
  }
});
def('fountain', 'Fountain', 'Garden', '#d8d2c8', [1.7, 1.7], (g, c) => {
  tint(g, lathe([[0, 0], [0.82, 0], [0.85, 0.3], [0.78, 0.35], [0.72, 0.32], [0.7, 0.08], [0, 0.08]], 36), 'stone', c, 0, 0, 0);
  M(g, cyl(0.71, 0.71, 0.02, 36), 'water', 0, 0.26, 0);
  tint(g, lathe([[0, 0], [0.1, 0], [0.07, 0.15], [0.07, 0.6], [0.12, 0.66], [0, 0.66]], 16), 'stone', c, 0, 0.1, 0);
  tint(g, lathe([[0, 0], [0.08, 0], [0.32, 0.1], [0.3, 0.14], [0.06, 0.06], [0, 0.06]], 24), 'stone', c, 0, 0.76, 0);
  M(g, cyl(0.27, 0.27, 0.015, 24), 'water', 0, 0.86, 0);
  M(g, sphere(0.06, 12, 10), 'water', 0, 0.92, 0);
});
def('pond', 'Pond', 'Garden', '#6cc5ea', [2.5, 2.5], (g, c) => {
  const w = tint(g, new THREE.CircleGeometry(1.1, 40), 'water', c, 0, 0.02, 0, -Math.PI / 2, 0, 0);
  w.castShadow = false;
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, s = M(g, sphere(0.16 + (i % 3) * 0.03, 12, 10), 'stone', Math.cos(a) * 1.12, 0.03, Math.sin(a) * 1.12);
    s.scale.set(1.2, 0.45, 1); s.material = mat('stone', i % 2 ? '#bdb6aa' : '#cfc8bc');
  }
  M(g, cyl(0.16, 0.16, 0.01, 20), 'leaf2', 0.35, 0.03, 0.25);
  M(g, cyl(0.12, 0.12, 0.01, 20), 'leaf', -0.4, 0.03, -0.2);
  for (let k = 0; k < 5; k++) add(g, sphere(0.03, 8, 6), mat('plastic', '#ff8fab'), 0.35 + Math.cos(k * 1.26) * 0.03, 0.06, 0.25 + Math.sin(k * 1.26) * 0.03);
});
def('lamppost', 'Garden lamp', 'Garden', '#3b3b48', [0.4, 0.4], (g, c) => {
  tint(g, lathe([[0, 0], [0.14, 0], [0.13, 0.06], [0.05, 0.12], [0, 0.12]], 18), 'black', c, 0, 0, 0);
  tint(g, cyl(0.03, 0.035, 1.5, 12), 'black', c, 0, 0.8, 0);
  M(g, cyl(0.1, 0.08, 0.24, 6), 'glass', 0, 1.66, 0);
  M(g, sphere(0.06, 12, 10), 'bulb', 0, 1.66, 0);
  tint(g, new THREE.ConeGeometry(0.15, 0.12, 6), 'black', c, 0, 1.84, 0);
  tint(g, cyl(0.09, 0.09, 0.02, 6), 'black', c, 0, 1.54, 0);
  lampLight(g, 1.66, 1.2, mat('bulb'));
}, { lamp: true });
def('tramp', 'Trampoline', 'Garden', '#3fa7ff', [1.9, 1.9], (g, c) => {
  M(g, cyl(0.86, 0.86, 0.02, 40), 'black', 0, 0.45, 0);
  tint(g, new THREE.TorusGeometry(0.9, 0.06, 10, 48), 'plastic', c, 0, 0.47, 0, Math.PI / 2, 0, 0);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.5; M(g, cyl(0.025, 0.025, 0.46, 8), 'metal', Math.cos(a) * 0.88, 0.23, Math.sin(a) * 0.88); }
  M(g, new THREE.TorusGeometry(0.88, 0.02, 6, 48), 'metal', 0, 0.06, 0, Math.PI / 2, 0, 0);
});

export const CATALOG = Object.freeze(D);

// Merge an item's parts into one mesh per material (and per shadow setting): a bookshelf goes from ~60
// draw calls to a handful. Results are cached per item, colour and material quality.
const MERGED = new Map();
function mergedParts(id, colour) {
  const key = id + '|' + colour + '|' + materialQuality();
  let parts = MERGED.get(key);
  if (parts) return parts;
  const g = new THREE.Group();
  D[id].build(g, colour);
  parts = mergeByMaterial(g);
  MERGED.set(key, parts);
  return parts;
}

// Build an item group. colour: the item's custom colour, or null for the default.
export function buildItem(id, colour) {
  const d = D[id];
  if (!d) throw new Error('unknown item ' + id);
  const g = new THREE.Group(), parts = mergedParts(id, colour || d.colour);
  for (const p of parts.meshes) {
    const m = new THREE.Mesh(p.geometry, p.material);
    m.castShadow = p.cast; m.receiveShadow = true; m.userData.tint = p.tint;
    g.add(m);
  }
  for (const k of parts.markers) { const o = new THREE.Object3D(); o.position.copy(k.pos); Object.assign(o.userData, k.data); g.add(o); }
  g.add(contactShadow(d.footprint[0], d.footprint[1]));
  g.userData.type = id;
  return g;
}
