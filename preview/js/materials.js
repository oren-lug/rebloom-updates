// Canvas-drawn textures (colour + normal from height) and the material registry.
// Without a document (Node tests) materials are created untextured, so builders and tests still run.
import * as THREE from 'three';

export const FLOOR_KEYS = ['oak', 'walnut', 'weave', 'tiles', 'pinktile', 'checker', 'carpet', 'terrazzo'];
export const LAWN_KEYS = ['lawn', 'meadow', 'clover', 'sand'];
const HAS_DOM = typeof document !== 'undefined';

/* ---------- small helpers ---------- */
export function rng(seed) {
  let s = 0; for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) | 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function mix(hex, t, to = '#ffffff') { const c = new THREE.Color(hex); c.lerp(new THREE.Color(to), t); return '#' + c.getHexString(); }
const cv = (n = 512) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
const pick = (r, a) => a[Math.floor(r() * a.length)];

function normalFrom(height, strength = 2) {
  const n = height.width, src = height.getContext('2d').getImageData(0, 0, n, n).data, out = cv(n), ctx = out.getContext('2d'), img = ctx.createImageData(n, n), d = img.data;
  const h = (x, y) => src[((((y + n) % n) * n) + ((x + n) % n)) * 4] / 255;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * strength, dy = (h(x, y + 1) - h(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); return out;
}
function tex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Draw the same shapes on the colour and height canvases.
function pair(n = 512, bg = '#808080', hbg = '#808080') {
  const col = cv(n), hgt = cv(n), c = col.getContext('2d'), g = hgt.getContext('2d');
  c.fillStyle = bg; c.fillRect(0, 0, n, n); g.fillStyle = hbg; g.fillRect(0, 0, n, n);
  return { col, hgt, c, g, n };
}
function speckle(ctx, r, n, count, light, dark, size = 2) {
  for (let i = 0; i < count; i++) { ctx.fillStyle = r() < 0.5 ? light : dark; ctx.fillRect(r() * n, r() * n, size, size); }
}
function blobs(ctx, r, n, count, col, rmin, rmax) {
  for (let i = 0; i < count; i++) {
    const x = r() * n, y = r() * n, rad = rmin + r() * (rmax - rmin), gr = ctx.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gr; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}
function cracks(ctx, r, n, count, col) {
  ctx.strokeStyle = col; ctx.lineWidth = 1.5;
  for (let i = 0; i < count; i++) { let x = r() * n, y = r() * n; ctx.beginPath(); ctx.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (r() - 0.5) * 70; y += (r() - 0.5) * 70; ctx.lineTo(x, y); } ctx.stroke(); }
}

/* ---------- texture generators: each returns {col, hgt, strength} ---------- */
function wood(base, dark, seed, planks, rows = 6) {
  const P = pair(512, base), { c, g, n } = P, r = rng(seed), rh = n / rows;
  for (let row = 0; row < rows; row++) {
    let x = -r() * 200;
    while (x < n) {
      const w = planks ? 180 + r() * 160 : n + 400, tint = (r() - 0.5) * 0.18;
      c.fillStyle = tint > 0 ? `rgba(255,240,220,${tint})` : `rgba(60,30,10,${-tint})`; c.fillRect(x, row * rh, w, rh);
      for (let k = 0; k < 18; k++) {
        const y0 = row * rh + r() * rh, a = 0.05 + r() * 0.12, amp = 2 + r() * 4, f = 0.004 + r() * 0.01, ph = r() * 9;
        c.strokeStyle = `rgba(${dark},${a})`; g.strokeStyle = `rgba(40,40,40,${a * 1.4})`; c.lineWidth = g.lineWidth = 0.8 + r() * 1.6;
        for (const ctx of [c, g]) { ctx.beginPath(); for (let px = x; px <= x + w; px += 8) ctx.lineTo(px, y0 + Math.sin(px * f + ph) * amp); ctx.stroke(); }
      }
      if (planks) for (const [ctx, s] of [[c, 'rgba(50,25,10,.55)'], [g, '#202020']]) { ctx.fillStyle = s; ctx.fillRect(x, row * rh, 3, rh); }
      x += w;
    }
    if (planks) { c.fillStyle = 'rgba(50,25,10,.6)'; c.fillRect(0, row * rh, n, 3); g.fillStyle = '#202020'; g.fillRect(0, row * rh, n, 3); }
  }
  return { ...P, strength: 3 };
}
function oldFloor() {
  const P = wood('#8a8273', '45,40,30', 'old', true), r = rng('oldf');
  blobs(P.c, r, 512, 14, 'rgba(50,40,25,.28)', 20, 80);
  cracks(P.c, r, 512, 8, 'rgba(35,28,18,.5)'); cracks(P.g, rng('oldf'), 512, 8, '#303030');
  speckle(P.c, r, 512, 3000, 'rgba(255,255,255,.05)', 'rgba(0,0,0,.08)', 3);
  return P;
}
function basketWeave() {
  const P = pair(512, '#c79a6a'), { c, g } = P, r = rng('weave'), s = 64;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) for (let k = 0; k < 2; k++) {
    const vert = (i + j) % 2, x = i * s + (vert ? 0 : k * 32), y = j * s + (vert ? k * 32 : 0), w = vert ? s : 32, h = vert ? 32 : s;
    c.fillStyle = pick(r, ['#c79a6a', '#bb8d5d', '#d3a776', '#c39363']); c.fillRect(x, y, w, h);
    for (let q = 0; q < 6; q++) { c.fillStyle = 'rgba(80,45,20,.07)'; if (vert) c.fillRect(x, y + r() * h, w, 1.2); else c.fillRect(x + r() * w, y, 1.2, h); }
    c.strokeStyle = 'rgba(60,30,10,.35)'; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, w - 2, h - 2);
    g.strokeStyle = '#303030'; g.lineWidth = 3; g.strokeRect(x + 1, y + 1, w - 2, h - 2);
  }
  return { ...P, strength: 2.5 };
}
function tilesTex(bg, grout, s, seed, vary = 0.04) {
  const P = pair(512, grout, '#404040'), { c, g, n } = P, r = rng(seed);
  for (let y = 0; y < n; y += s) for (let x = 0; x < n; x += s) {
    c.fillStyle = mix(bg, (r() - 0.5) * vary, r() < 0.5 ? '#000000' : '#ffffff'); c.fillRect(x + 3, y + 3, s - 6, s - 6);
    const gr = c.createLinearGradient(x, y, x + s, y + s); gr.addColorStop(0, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(0,0,0,.05)');
    c.fillStyle = gr; c.fillRect(x + 3, y + 3, s - 6, s - 6);
    g.fillStyle = '#b0b0b0'; g.fillRect(x + 3, y + 3, s - 6, s - 6);
  }
  return { ...P, strength: 2 };
}
function checkerTex() {
  const P = pair(512, '#bdb8ae', '#404040'), { c, g } = P, r = rng('chk'), s = 128;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const dark = (i + j) % 2 === 0; c.fillStyle = dark ? '#2d2a35' : '#f1f0ea'; c.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
    c.strokeStyle = dark ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.06)'; c.lineWidth = 1.5;
    for (let k = 0; k < 3; k++) { c.beginPath(); let x = i * s + r() * s, y = j * s; c.moveTo(x, y); for (let q = 0; q < 6; q++) { x += (r() - 0.5) * 40; y += s / 6; c.lineTo(x, y); } c.stroke(); }
    g.fillStyle = '#b0b0b0'; g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
  }
  return { ...P, strength: 2 };
}
function carpetTex() {
  const P = pair(256, '#e6d3f5'), { c, g, n } = P, r = rng('carpet');
  for (let i = 0; i < 9000; i++) {
    const x = r() * n, y = r() * n, v = r(); c.fillStyle = v < 0.5 ? 'rgba(255,255,255,.22)' : 'rgba(120,80,160,.12)'; c.fillRect(x, y, 2, 2);
    g.fillStyle = `rgba(${v * 255 | 0},${v * 255 | 0},${v * 255 | 0},.5)`; g.fillRect(x, y, 2, 2);
  }
  return { ...P, strength: 1.5 };
}
function terrazzoTex() {
  const P = pair(512, '#efe8de'), { c, g, n } = P, r = rng('terrazzo'), cs = ['#e07a5f', '#81b29a', '#f2cc8f', '#3d405b', '#ff8fab', '#d8cfc2'];
  speckle(c, r, n, 4000, 'rgba(255,255,255,.2)', 'rgba(0,0,0,.05)', 2);
  for (let i = 0; i < 420; i++) {
    const x = r() * n, y = r() * n, a = 3 + r() * 9, b = 2 + r() * 6, rot = r() * 3;
    c.fillStyle = pick(r, cs); c.beginPath(); c.ellipse(x, y, a, b, rot, 0, 7); c.fill();
    g.fillStyle = '#909090'; g.beginPath(); g.ellipse(x, y, a, b, rot, 0, 7); g.fill();
  }
  return { ...P, strength: 0.6 };
}
function plasterHeight(seed, n = 256) {
  const h = cv(n), g = h.getContext('2d'), r = rng(seed); g.fillStyle = '#808080'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 1800; i++) { const v = Math.floor(r() * 255); g.fillStyle = `rgba(${v},${v},${v},.08)`; g.beginPath(); g.arc(r() * n, r() * n, 1 + r() * 5, 0, 7); g.fill(); }
  return h;
}
// Wall: 1.5 m square, plaster with the pattern, darker towards the floor (bottom 15 %).
function wallTex(colour, pattern) {
  const n = 256, col = cv(n), c = col.getContext('2d'), r = rng(colour + pattern), lt = mix(colour, 0.45);
  c.fillStyle = colour; c.fillRect(0, 0, n, n);
  c.fillStyle = lt;
  if (pattern === 'stripes') for (let i = 0; i < n; i += 64) c.fillRect(i + 20, 0, 24, n);
  if (pattern === 'dots') for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.beginPath(); c.arc(i * 64 + 32 + (j % 2) * 32, j * 64 + 32, 8, 0, 7); c.fill(); }
  if (pattern === 'stars') for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const cx = i * 64 + 32 + (j % 2) * 32, cy = j * 64 + 32; c.beginPath();
    for (let s = 0; s < 10; s++) { const a = s * Math.PI / 5 - Math.PI / 2, rr = s % 2 ? 5 : 12; c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } c.fill();
  }
  speckle(c, r, n, 2500, 'rgba(255,255,255,.05)', 'rgba(0,0,0,.04)', 2);
  floorShade(c, n);
  return { col, hgt: plasterHeight('plaster'), strength: 1.2 };
}
function floorShade(c, n) {
  const gr = c.createLinearGradient(0, n, 0, n * 0.85); gr.addColorStop(0, 'rgba(40,25,15,.32)'); gr.addColorStop(1, 'rgba(40,25,15,0)');
  c.fillStyle = gr; c.fillRect(0, n * 0.85, n, n * 0.15);
}
function oldWallTex() {
  const n = 256, col = cv(n), c = col.getContext('2d'), r = rng('oldwall');
  c.fillStyle = '#b8aa90'; c.fillRect(0, 0, n, n);
  blobs(c, r, n, 18, 'rgba(95,72,40,.25)', 10, 50); cracks(c, r, n, 5, 'rgba(70,50,25,.5)');
  speckle(c, r, n, 2500, 'rgba(255,255,255,.06)', 'rgba(0,0,0,.07)', 2);
  // water stain drips
  for (let i = 0; i < 6; i++) { const x = r() * n, gr = c.createLinearGradient(0, 0, 0, 90); gr.addColorStop(0, 'rgba(110,85,50,.3)'); gr.addColorStop(1, 'rgba(110,85,50,0)'); c.fillStyle = gr; c.fillRect(x, 0, 8 + r() * 14, 90); }
  floorShade(c, n);
  return { col, hgt: plasterHeight('oldplaster'), strength: 2 };
}
function lawnTex(key) {
  const n = 256, P = pair(n, key === 'clover' ? '#57b35a' : key === 'old' ? '#a2915e' : '#6cc25c'), { c, g } = P, r = rng('lawn' + key);
  if (key === 'sand') {
    c.fillStyle = '#ecdcb4'; c.fillRect(0, 0, n, n); speckle(c, r, n, 4000, 'rgba(255,255,255,.2)', 'rgba(120,90,40,.12)', 1.5);
    for (const [ctx, s] of [[c, 'rgba(150,120,70,.35)'], [g, '#404040']]) { ctx.strokeStyle = s; ctx.lineWidth = 3; for (let y = 0; y < n; y += 16) { ctx.beginPath(); for (let px = 0; px <= n; px += 8) ctx.lineTo(px, y + Math.sin(px / n * Math.PI * 2) * 5); ctx.stroke(); } }
    return { ...P, strength: 2 };
  }
  blobs(c, r, n, 30, key === 'old' ? 'rgba(105,135,65,.5)' : 'rgba(60,140,50,.35)', 10, 40);
  if (key === 'old') blobs(c, r, n, 14, 'rgba(110,80,45,.4)', 10, 40);
  for (let i = 0; i < 5000; i++) {
    const x = r() * n, y = r() * n, l = r() < 0.5; c.fillStyle = key === 'old' ? 'rgba(70,60,30,.22)' : l ? 'rgba(190,245,150,.28)' : 'rgba(30,100,30,.25)';
    c.fillRect(x, y, 1.5, 4); g.fillStyle = l ? '#c0c0c0' : '#404040'; g.fillRect(x, y, 1.5, 4);
  }
  if (key === 'clover') for (let i = 0; i < 500; i++) { c.fillStyle = 'rgba(130,215,115,.55)'; const x = r() * n, y = r() * n; for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(x + Math.cos(k * 2.1) * 3, y + Math.sin(k * 2.1) * 3, 2.6, 0, 7); c.fill(); } }
  if (key === 'meadow') { const cs = ['#ffffff', '#ffd34e', '#ff8fab', '#cdb4f6']; for (let i = 0; i < 180; i++) { c.fillStyle = pick(r, cs); c.beginPath(); c.arc(r() * n, r() * n, 2.6, 0, 7); c.fill(); } }
  return { ...P, strength: 1.5 };
}
function roofTex(colour, old) {
  const n = 256, P = pair(n, mix(colour, 0.4, '#000000'), '#303030'), { c, g } = P, r = rng('roof' + colour + old);
  for (let y = 0; y < n; y += 32) for (let i = -1; i < 9; i++) {
    const px = i * 32 + ((y / 32) % 2) * 16, broken = old && r() < 0.1;
    c.fillStyle = broken ? '#2e241c' : mix(colour, r() * 0.2, old ? '#7a6a55' : '#ffffff');
    c.beginPath(); c.moveTo(px + 1, y + 1); c.lineTo(px + 31, y + 1); c.lineTo(px + 31, y + 20); c.quadraticCurveTo(px + 16, y + 34, px + 1, y + 20); c.fill();
    const gr = c.createLinearGradient(0, y, 0, y + 30); gr.addColorStop(0, 'rgba(0,0,0,.18)'); gr.addColorStop(1, 'rgba(255,255,255,.08)'); c.fillStyle = gr; c.fill();
    const hg = g.createLinearGradient(0, y, 0, y + 30); hg.addColorStop(0, '#606060'); hg.addColorStop(1, '#d0d0d0'); g.fillStyle = hg;
    g.beginPath(); g.moveTo(px + 1, y + 1); g.lineTo(px + 31, y + 1); g.lineTo(px + 31, y + 20); g.quadraticCurveTo(px + 16, y + 34, px + 1, y + 20); g.fill();
  }
  if (old) blobs(c, r, n, 12, 'rgba(60,70,40,.4)', 10, 40);
  return { ...P, strength: 3 };
}
function sidingTex(colour, old) {
  const n = 256, P = pair(n, colour), { c, g } = P, r = rng('siding' + colour + old), bh = 32;
  for (let y = 0; y < n; y += bh) {
    const gr = c.createLinearGradient(0, y, 0, y + bh); gr.addColorStop(0, 'rgba(0,0,0,.18)'); gr.addColorStop(0.15, 'rgba(255,255,255,.08)'); gr.addColorStop(1, 'rgba(0,0,0,.04)');
    c.fillStyle = gr; c.fillRect(0, y, n, bh);
    const hg = g.createLinearGradient(0, y, 0, y + bh); hg.addColorStop(0, '#303030'); hg.addColorStop(1, '#c0c0c0'); g.fillStyle = hg; g.fillRect(0, y, n, bh);
  }
  speckle(c, r, n, 1500, 'rgba(255,255,255,.05)', 'rgba(0,0,0,.05)', 2);
  if (old) { blobs(c, r, n, 16, 'rgba(80,65,40,.3)', 10, 45); cracks(c, r, n, 6, 'rgba(60,45,25,.45)'); }
  return { ...P, strength: 2.5 };
}
function cardboardTex() {
  const n = 256, P = pair(n, '#c49a64'), { c, g } = P, r = rng('box');
  for (let x = 0; x < n; x += 6) { c.fillStyle = 'rgba(90,60,25,.07)'; c.fillRect(x, 0, 2, n); g.fillStyle = '#a0a0a0'; g.fillRect(x, 0, 3, n); }
  speckle(c, r, n, 1500, 'rgba(255,240,210,.08)', 'rgba(60,35,10,.08)', 2);
  c.fillStyle = 'rgba(230,215,170,.85)'; c.fillRect(0, n * 0.44, n, n * 0.12); // packing tape
  return { ...P, strength: 1 };
}
function weaveHeight() { const h = cv(128), g = h.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 128, 128); for (let y = 0; y < 128; y += 4) for (let x = 0; x < 128; x += 4) { g.fillStyle = ((x + y) / 4) % 2 ? '#b0b0b0' : '#505050'; g.fillRect(x, y, 4, 2); } return h; }
function rugCanvas() {
  const c = cv(512), g = c.getContext('2d'), n = 512;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, n, n); g.strokeStyle = '#e8b6c3'; g.lineWidth = 18; g.strokeRect(26, 26, n - 52, n - 52);
  g.strokeStyle = '#b9a6d8'; g.lineWidth = 6; g.strokeRect(56, 56, n - 112, n - 112);
  g.fillStyle = '#efc4ce'; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const x = 110 + i * 73, y = 110 + j * 73; g.beginPath(); g.moveTo(x, y - 22); g.lineTo(x + 22, y); g.lineTo(x, y + 22); g.lineTo(x - 22, y); g.fill(); }
  const r = rng(7); for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)'; g.fillRect(r() * n, r() * n, 2, 2); }
  return c;
}
function paintingCanvas(kind) {
  const c = cv(256), g = c.getContext('2d');
  if (kind === 0) { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#f7c9a8'); gr.addColorStop(1, '#f3e3c8'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); g.fillStyle = '#e8875f'; g.beginPath(); g.arc(170, 100, 38, 0, 7); g.fill(); g.fillStyle = '#7f9c86'; g.beginPath(); g.moveTo(0, 200); g.quadraticCurveTo(90, 120, 256, 190); g.lineTo(256, 256); g.lineTo(0, 256); g.fill(); g.fillStyle = '#5d7a68'; g.beginPath(); g.moveTo(0, 235); g.quadraticCurveTo(140, 170, 256, 230); g.lineTo(256, 256); g.lineTo(0, 256); g.fill(); }
  else if (kind === 1) { g.fillStyle = '#f2ece2'; g.fillRect(0, 0, 256, 256); ['#c0605a', '#3f5a73', '#d9a441', '#7f9c86'].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(70 + (i % 2) * 110, 80 + Math.floor(i / 2) * 100, 46, i * 0.8, i * 0.8 + Math.PI * 1.2); g.fill(); }); }
  else { g.fillStyle = '#dcecf5'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#ffd34e'; for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(128 + Math.cos(i / 12 * 7) * 60, 128 + Math.sin(i / 12 * 7) * 60, 22, 0, 7); g.fill(); } g.fillStyle = '#e07a5f'; g.beginPath(); g.arc(128, 128, 36, 0, 7); g.fill(); }
  return c;
}

/* ---------- registry ---------- */
const TEX = new Map();
function texFor(key, make) {
  if (!HAS_DOM) return null;
  let t = TEX.get(key);
  if (!t) {
    const { col, hgt, strength = 2 } = make();
    t = { col, map: tex(col), normalMap: hgt ? tex(normalFrom(hgt, strength), false) : null };
    TEX.set(key, t);
  }
  return t;
}
let weaveN = null;
const weave = () => (HAS_DOM ? (weaveN ||= tex(normalFrom(weaveHeight(), 3), false)) : null);
const textured = (t, extra = {}, Type = THREE.MeshStandardMaterial) =>
  new Type({ ...(t ? { map: t.map, normalMap: t.normalMap || null } : {}), ...extra });

// Metres covered by one repeat of each textured material, for scaleUV.
export function texSize(name) {
  const [k] = name.split(':');
  return { floor: 2, wall: 1.5, lawn: 4, roof: 1.5, siding: 1.5, cardboard: 0.6 }[k] || 1;
}

const FLOOR_MAKERS = {
  oak: () => wood('#d6a56a', '80,45,20', 'oak', true),
  walnut: () => wood('#6b4430', '30,15,8', 'walnut', true),
  weave: basketWeave,
  tiles: () => tilesTex('#f4f3ef', '#cfcac0', 128, 'tiles'),
  pinktile: () => tilesTex('#ffc9d6', '#fff4f6', 128, 'pink'),
  checker: checkerTex,
  carpet: carpetTex,
  terrazzo: terrazzoTex,
  old: oldFloor,
};
const FLOOR_LOOK = { oak: [0.42, 0.35], walnut: [0.4, 0.4], weave: [0.5, 0.25], tiles: [0.18, 0.6], pinktile: [0.2, 0.6], checker: [0.15, 0.7], carpet: [1, 0], terrazzo: [0.25, 0.5], old: [0.9, 0] };

function make(name) {
  const [k, a, b] = name.split(':');
  const nrm = s => new THREE.Vector2(s, s);
  switch (k) {
    case 'floor': {
      if (!FLOOR_MAKERS[a]) break;
      const [rough, coat] = FLOOR_LOOK[a];
      return textured(texFor('floor:' + a, FLOOR_MAKERS[a]), { roughness: rough, ...(coat ? { clearcoat: coat, clearcoatRoughness: 0.35 } : {}) }, coat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial);
    }
    case 'wall':
      if (a === 'old') return textured(texFor('wall:old', oldWallTex), { roughness: 0.97, normalScale: nrm(0.8) });
      return textured(texFor(name, () => wallTex(a, b || 'plain')), { roughness: 0.95, normalScale: nrm(0.5), ...(HAS_DOM ? {} : { color: a }) });
    case 'lawn':
      if (a !== 'old' && !LAWN_KEYS.includes(a)) break;
      return textured(texFor(name, () => lawnTex(a)), { roughness: 1, normalScale: nrm(0.6) });
    case 'roof': return textured(texFor(name, () => roofTex(a, b === '1')), { roughness: 0.75, ...(HAS_DOM ? {} : { color: a }) });
    case 'siding':
      if (a === 'old') return textured(texFor(name, () => sidingTex('#b9ab92', true)), { roughness: 0.92 });
      return textured(texFor(name, () => sidingTex(a, false)), { roughness: 0.8, ...(HAS_DOM ? {} : { color: a }) });
    case 'paper': return textured(texFor(name, () => ({ col: paintingCanvas(+a || 0), hgt: null })), { roughness: 0.8 });
    case 'cardboard': return textured(texFor(name, cardboardTex), { roughness: 0.95 });
    case 'rug': return new THREE.MeshStandardMaterial({ ...(HAS_DOM ? { map: texFor('rug', () => ({ col: rugCanvas(), hgt: null })).map, normalMap: weave() } : {}), roughness: 1, normalScale: nrm(0.8) });
    case 'fabric': return new THREE.MeshPhysicalMaterial({ color: '#c98b9b', roughness: 0.9, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color('#ffffff').multiplyScalar(0.35), normalMap: weave(), normalScale: nrm(0.35) });
    case 'velvet': return new THREE.MeshPhysicalMaterial({ color: '#7f9c86', roughness: 0.8, sheen: 1, sheenRoughness: 0.3, sheenColor: new THREE.Color('#ffffff').multiplyScalar(0.5) });
    case 'knit': return new THREE.MeshStandardMaterial({ color: '#3f5a73', roughness: 1, normalMap: weave(), normalScale: nrm(1) });
    case 'wood': return textured(texFor('wood', () => wood('#a8724a', '60,30,12', 'wood', false)), { roughness: 0.5 });
    case 'grain': return textured(texFor('grain', () => wood('#efe6da', '120,90,60', 'grain', false)), { roughness: 0.5 });
    case 'mirror': return new THREE.MeshPhysicalMaterial({ color: '#e8f2f6', metalness: 1, roughness: 0.04 });
    case 'darkWood': return new THREE.MeshStandardMaterial({ color: '#5a3a26', roughness: 0.45 });
    case 'trim': return new THREE.MeshStandardMaterial({ color: '#fbf7f0', roughness: 0.4 });
    case 'paint': return new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.45 });
    case 'brass': return new THREE.MeshStandardMaterial({ color: '#d4aa55', metalness: 1, roughness: 0.28 });
    case 'metal': return new THREE.MeshStandardMaterial({ color: '#c8ccd2', metalness: 0.9, roughness: 0.3 });
    case 'black': return new THREE.MeshStandardMaterial({ color: '#25222b', metalness: 0.6, roughness: 0.35 });
    case 'ceramic': return new THREE.MeshPhysicalMaterial({ color: '#f4efe8', roughness: 0.2, clearcoat: 0.6 });
    case 'plastic': return new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.35, clearcoat: 0.3 });
    case 'terracotta': return new THREE.MeshStandardMaterial({ color: '#c46a4a', roughness: 0.8 });
    case 'glass': return new THREE.MeshPhysicalMaterial({ color: '#dff1fb', roughness: 0.05, transparent: true, opacity: 0.3, depthWrite: false });
    case 'water': return new THREE.MeshPhysicalMaterial({ color: '#7cc8ea', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.8 });
    case 'leaf': return new THREE.MeshStandardMaterial({ color: '#3f7f47', roughness: 0.6, side: THREE.DoubleSide });
    case 'leaf2': return new THREE.MeshStandardMaterial({ color: '#5a9a50', roughness: 0.6, side: THREE.DoubleSide });
    case 'bark': return new THREE.MeshStandardMaterial({ color: '#7a5232', roughness: 0.95 });
    case 'soil': return new THREE.MeshStandardMaterial({ color: '#5a3b26', roughness: 1 });
    case 'shade': return new THREE.MeshStandardMaterial({ color: '#f6ead6', roughness: 0.9, side: THREE.DoubleSide, emissive: '#ffc27a', emissiveIntensity: 0.05 });
    case 'bulb': return new THREE.MeshStandardMaterial({ color: '#fff3b0', emissive: '#ffd27a', emissiveIntensity: 0.8 });
    case 'screen': return new THREE.MeshPhysicalMaterial({ color: '#1d1d24', roughness: 0.15, clearcoat: 1 });
    case 'fur': return new THREE.MeshPhysicalMaterial({ color: '#e59a4c', roughness: 0.95, sheen: 1, sheenColor: new THREE.Color('#ffe2c2').multiplyScalar(0.5) });
    case 'stone': return new THREE.MeshStandardMaterial({ color: '#d9d3c7', roughness: 0.9 });
    case 'dustsheet': return new THREE.MeshStandardMaterial({ color: '#e8e2d4', roughness: 1, side: THREE.DoubleSide, normalMap: weave(), normalScale: nrm(0.4) });
    case 'flat': return new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 });
  }
  throw new Error('unknown material ' + name);
}

// Material quality, set once at start from the graphics tier:
//   full: as designed (sheen, clearcoat); lite: standard shading; flat: standard shading, no normal maps.
let QUALITY = 'full';
export function setMaterialQuality(q) { QUALITY = ['full', 'lite', 'flat'].includes(q) ? q : 'full'; }
export const materialQuality = () => QUALITY;
function lighten(m) {
  if (QUALITY === 'full') return m;
  if (m.isMeshPhysicalMaterial) {
    const s = new THREE.MeshStandardMaterial();
    for (const k of ['map', 'normalMap', 'roughness', 'metalness', 'transparent', 'opacity', 'depthWrite', 'side', 'emissiveIntensity', 'vertexColors']) s[k] = m[k];
    s.color.copy(m.color); s.emissive.copy(m.emissive); s.normalScale.copy(m.normalScale);
    m.dispose(); m = s;
  }
  if (QUALITY === 'flat') m.normalMap = null;
  return m;
}

const MC = new Map();
// A material by name, optionally recoloured (cached per name + colour). vc: use vertex colours (see crease).
export function mat(name, colour, vc = false) {
  const key = QUALITY + '|' + name + '|' + (colour || '') + '|' + (vc ? 1 : 0);
  let m = MC.get(key);
  if (!m) {
    m = lighten(make(name));
    if (colour) m.color.set(colour);
    if (vc) m.vertexColors = true;
    MC.set(key, m);
  }
  return m;
}

// Small picture of a material's colour texture, for the panel tiles.
export function swatch(name) {
  if (!HAS_DOM) return '';
  mat(name);
  const t = TEX.get(name);
  if (!t) return '';
  const c = cv(96); c.getContext('2d').drawImage(t.col, 0, 0, 96, 96);
  return c.toDataURL();
}
