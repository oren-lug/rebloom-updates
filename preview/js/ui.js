// Screens and panels: house list, portfolio, top bar, room chips, the side panel, Graphics and Day/Evening
// controls, toast and confetti, and the Android back button. All game changes go through G (game.js).
import { HOUSES, houseById } from './houses.js';
import { steps, roomDone, pct, findItem } from './state.js';
import { CATALOG, CATS } from './catalog.js';
import { swatch, FLOOR_KEYS } from './materials.js';
import { TIERS, GFX_KEY, GFX_AUTO_KEY } from './render.js';

const $ = s => document.querySelector(s);
export const PAL = ['#ff8fab', '#ffc2d1', '#cdb4f6', '#a0c4ff', '#9bf6d6', '#caffbf', '#fdffb6', '#ffd6a5', '#ff9f68', '#e07a5f', '#81b29a', '#2a9d8f', '#3d5a80', '#f4f1ea', '#ffffff', '#3b3b48'];
const ROOFS = ['#9c5b4a', '#c0504d', '#e07a5f', '#7a4a3a', '#4f7c8a', '#3d5a80', '#2a9d8f', '#81b29a', '#cdb4f6', '#ff8fab', '#3b3b48', '#8d8a85'];
const PATS = [['plain', 'Plain'], ['stripes', 'Stripes'], ['dots', 'Dots'], ['stars', 'Stars']];
const FLOOR_NAMES = { oak: 'Oak planks', walnut: 'Dark wood', weave: 'Basket weave', tiles: 'White tiles', pinktile: 'Pink tiles', checker: 'Checkers', carpet: 'Fluffy carpet', terrazzo: 'Terrazzo' };
const FLOORS = FLOOR_KEYS.map(k => [k, FLOOR_NAMES[k]]);
const LAWNS = [['lawn', 'Fresh lawn'], ['meadow', 'Flower meadow'], ['clover', 'Clover'], ['sand', 'Zen sand']];
const GFX = [['auto', 'Auto'], ['best', 'Best'], ['balanced', 'Balanced'], ['fast', 'Fast']];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function houseSvg(h, p) {
  const body = h.id === 'farm' ? 'M8 34h76v30H8z' : h.id === 'seaside' ? 'M6 38h80v26H6z' : 'M14 34h64v30H14z', roof = h.id === 'farm' ? 'M4 36L46 10l42 26z' : h.id === 'seaside' ? 'M2 40L46 22l44 18z' : 'M10 36L46 8l36 28z';
  const ext = p >= 50 ? '#ffd6e0' : h.ext, grass = p >= 50 ? '#7cc36b' : '#a2915e';
  return `<svg viewBox="0 0 92 72" aria-hidden="true"><rect x="0" y="62" width="92" height="10" rx="3" fill="${grass}"/><path d="${body}" fill="${ext}"/><path d="${roof}" fill="${h.roof}"/><rect x="40" y="46" width="12" height="18" rx="2" fill="#6b4a33"/><rect x="${h.id === 'seaside' ? 14 : 20}" y="42" width="12" height="10" rx="2" fill="#cfeaf7"/><rect x="${h.id === 'seaside' ? 66 : 60}" y="42" width="12" height="10" rx="2" fill="#cfeaf7"/>${p < 50 ? '<path d="M24 46l8 6M64 44l8 8" stroke="#6b5a40" stroke-width="2"/>' : ''}</svg>`;
}

export function createUI(G, R, { storage, version, measure, applyTier }) {
  const S = G.S;

  /* ---------- home ---------- */
  function renderHome() {
    $('#houses').innerHTML = HOUSES.map(h => {
      const hs = S.portfolio[h.id], p = hs ? pct(h, hs) : 0;
      return `<button class="house" data-h="${h.id}">${houseSvg(h, p)}<span><b>${esc(h.name)}</b><small>${esc(h.blurb)}</small><span class="go">${hs ? 'Keep going · ' + p + '%' : 'Start renovating'}</span></span></button>`;
    }).join('');
    const ids = Object.keys(S.portfolio);
    $('#port').innerHTML = ids.length ? ids.map(id => {
      const h = houseById(id), p = pct(h, S.portfolio[id]);
      return `<div class="pf"><b>${esc(h.name)}</b><span class="prog">${p === 100 ? 'Finished' : p + '% renovated'}</span><span class="bar"><i style="width:${p}%"></i></span></div>`;
    }).join('') : '<p class="empty">Houses you start will show up here, with how far along each one is.</p>';
    renderGfx();
  }
  function gfxSetting() { try { return storage.getItem(GFX_KEY) || 'auto'; } catch (e) { return 'auto'; } }
  function renderGfx() {
    const cur = gfxSetting();
    $('#gfx').innerHTML = GFX.map(([k, n]) => `<button data-gfx="${k}" aria-pressed="${cur === k}">${n}</button>`).join('');
    $('#gfxnow').textContent = cur === 'auto' ? `Using ${R.tier[0].toUpperCase() + R.tier.slice(1)}` : '';
  }
  $('#gfx').addEventListener('click', e => {
    const b = e.target.closest('[data-gfx]'); if (!b) return;
    const v = b.dataset.gfx;
    try { storage.setItem(GFX_KEY, v); } catch (e) {}
    if (TIERS.includes(v)) applyTier(v);
    else {
      let auto = null; try { auto = storage.getItem(GFX_AUTO_KEY); } catch (e) {}
      if (TIERS.includes(auto)) applyTier(auto); else measure();
    }
    renderGfx();
  });
  $('#houses').addEventListener('click', e => { const b = e.target.closest('[data-h]'); if (b) { G.enter(b.dataset.h); enterUI(); } });
  $('#houses').addEventListener('pointerover', e => { const b = e.target.closest('[data-h]'); if (b) G.preview(b.dataset.h); });
  function enterUI() { $('#home').hidden = true; $('#play').hidden = false; $('#hname').textContent = G.house.name; update(); }
  $('#back').addEventListener('click', () => { G.leave(); $('#play').hidden = true; $('#home').hidden = false; renderHome(); });

  /* ---------- play ---------- */
  function renderTop() { const p = pct(G.house, G.hs); $('#prog').innerHTML = `<span class="bar"><i style="width:${p}%"></i></span>${p}% renovated`; }
  function renderChips() {
    const list = [...G.house.rooms.map(r => [r.id, r.name]), ['garden', 'Garden']];
    $('#chips').innerHTML = list.map(([id, n]) => `<button data-r="${id}" aria-pressed="${G.selRoom === id && !G.selItem}">${esc(n)}${roomDone(G.hs, id) ? ' <span class="done">✓</span>' : ''}</button>`).join('');
  }
  $('#chips').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) { G.select(b.dataset.r, null); G.focusRoom(b.dataset.r); } });
  $('#roofb').addEventListener('click', () => G.toggleRoof());
  function roofBtn() { $('#roofb').textContent = G.roofShown() ? 'Hide roof' : 'Show roof'; }
  $('#eveb').addEventListener('click', () => { R.setEvening(!R.evening); eveBtn(); });
  function eveBtn() { const b = $('#eveb'); b.textContent = R.evening ? '☀ Day' : '☾ Evening'; b.setAttribute('aria-label', R.evening ? 'Switch to day' : 'Switch to evening'); }
  document.querySelectorAll('[data-cam]').forEach(b => b.addEventListener('click', () => G.cam(b.dataset.cam)));

  const sw = (a, cur, list = PAL) => `<div class="sw">${list.map(c => `<button class="dot" style="--c:${c}" data-act="${a}" data-v="${c}" aria-label="Color ${c}" aria-pressed="${cur === c}"></button>`).join('')}</div>`;
  const tiles = (a, cur, list, prefix) => `<div class="grid">${list.map(([k, n]) => `<button class="tile" data-act="${a}" data-v="${k}" aria-pressed="${cur === k}"><img alt="" src="${swatch(prefix + k)}">${esc(n)}</button>`).join('')}</div>`;
  const furn = keys => `<div class="grid">${keys.map(k => `<button class="tile" data-act="add" data-v="${k}"><img alt="" src="${G.thumb(k)}">${esc(CATALOG[k].name)}</button>`).join('')}</div>`;

  function renderPanel() {
    const P = $('#panel');
    if (G.mode !== 'play' || (!G.selRoom && !G.selItem)) { P.hidden = true; return; }
    const st = P.scrollTop; P.hidden = false;
    if (G.selItem) {
      const f = findItem(G.hs, G.selItem); if (!f) { G.selItem = null; return renderPanel(); }
      const d = CATALOG[f.it.t];
      P.innerHTML = `<div class="ph"><h2>${esc(d.name)}</h2><button class="x" data-act="done" aria-label="Close">×</button></div><p class="mut">Drag it to move it around.</p>
  <div class="row"><button class="btn" data-act="rot">Turn</button><button class="btn" data-act="del">Remove</button><button class="btn pri" data-act="done">Done</button></div>
  <h3>Color</h3>${sw('icol', f.it.c || d.colour)}`;
      P.scrollTop = st; return;
    }
    const rid = G.selRoom, rs = G.hs.rooms[rid], g = rid === 'garden', name = g ? 'Garden' : G.house.rooms.find(r => r.id === rid).name;
    const tb = g ? [['lawn', 'Lawn'], ['paint', 'Paint'], ['plants', 'Plants']] : [['walls', 'Walls'], ['floor', 'Floor'], ['furn', 'Furniture']], cur = G.tab[g ? 'garden' : 'room'];
    let body = '';
    if (cur === 'walls') body = `<h3>Pattern</h3><div class="pats">${PATS.map(([k, n]) => `<button data-act="pat" data-v="${k}" aria-pressed="${(rs.w ? rs.w.p : G.curPat) === k}">${n}</button>`).join('')}</div><h3>Paint color</h3>${sw('wcol', rs.w && rs.w.c)}`;
    if (cur === 'floor') body = `<h3>Floors</h3>${tiles('floor', rs.f, FLOORS, 'floor:')}`;
    if (cur === 'furn') body = `<div class="cats">${CATS.map(c => `<button data-act="fcat" data-v="${c}" aria-pressed="${G.furnCat === c}">${c === 'Bath' ? 'Bathroom' : c}</button>`).join('')}</div>${furn(Object.keys(CATALOG).filter(k => CATALOG[k].cat === G.furnCat))}`;
    if (cur === 'lawn') body = `<h3>Ground</h3>${tiles('lawn', rs.f, LAWNS, 'lawn:')}`;
    if (cur === 'paint') body = `<h3>Outside of the house</h3>${sw('ext', rs.x)}<h3>Roof tiles</h3>${sw('roof', rs.rf, ROOFS)}<h3>Fence</h3>${sw('fence', rs.w)}`;
    if (cur === 'plants') body = `<h3>Tap to add, then drag into place</h3>${furn(Object.keys(CATALOG).filter(k => CATALOG[k].cat === 'Garden'))}`;
    P.innerHTML = `<div class="ph"><h2>${esc(name)}</h2><button class="x" data-act="close" aria-label="Close">×</button></div>
 <ol class="steps">${steps(rid, rs).map(([n, ok]) => `<li class="${ok ? 'ok' : ''}">${n}</li>`).join('')}</ol>
 ${rs.j ? `<button class="big" data-act="clear">${g ? 'Pull the weeds' : 'Clear out the junk'}</button>` : ''}
 <div class="tabs">${tb.map(([k, n]) => `<button data-act="tab" data-v="${k}" aria-pressed="${cur === k}">${n}</button>`).join('')}</div>${body}`;
    P.scrollTop = st;
  }
  $('#panel').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act, v = b.dataset.v, rid = G.selRoom;
    if (a === 'close') return G.select(null, null);
    if (a === 'done') return G.select(G.selRoom, null);
    if (a === 'tab') { G.tab[rid === 'garden' ? 'garden' : 'room'] = v; $('#panel').scrollTop = 0; return renderPanel(); }
    if (a === 'fcat') { G.furnCat = v; return renderPanel(); }
    if (a === 'clear') return G.clearJunk(rid);
    if (a === 'pat') return G.act.pattern(rid, v);
    if (a === 'wcol') return G.act.wallColour(rid, v);
    if (a === 'floor') return G.act.floor(rid, v);
    if (a === 'lawn') return G.act.lawn(v);
    if (a === 'fence') return G.act.fence(v);
    if (a === 'ext') return G.act.exterior(v);
    if (a === 'roof') return G.act.roof(v);
    if (a === 'add') return G.addItem(rid, v);
    if (a === 'rot') return G.act.turn();
    if (a === 'del') return G.act.remove();
    if (a === 'icol') return G.act.recolour(v);
  });

  function update() {
    if (G.selRoom) $('#tip').hidden = true;
    roofBtn(); eveBtn();
    if (G.mode !== 'play') { $('#panel').hidden = true; return; }
    renderTop(); renderChips(); renderPanel();
  }
  G.onUpdate = update;

  /* ---------- celebrations ---------- */
  G.onParty = msg => {
    const t = $('#toast'); t.textContent = msg; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 1900);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (let i = 0; i < 46; i++) {
      const d = document.createElement('i'); d.className = 'cf'; d.style.left = Math.random() * 100 + 'vw'; d.style.background = PAL[i % PAL.length];
      d.style.animationDelay = Math.random() * 0.5 + 's'; d.style.animationDuration = 1.4 + Math.random() + 's';
      document.body.appendChild(d); setTimeout(() => d.remove(), 2600);
    }
  };

  /* ---------- Android back button: step back one level, exit from the house list ---------- */
  window.Capacitor?.Plugins?.App?.addListener?.('backButton', () => {
    if (G.mode === 'play') { if (G.selItem) G.select(G.selRoom, null); else if (G.selRoom) G.select(null, null); else $('#back').click(); }
    else window.Capacitor.Plugins.App.exitApp();
  });

  $('#ver').textContent = 'Version 1.0.' + version;
  renderHome(); eveBtn();
  return { renderHome, renderGfx, update };
}
