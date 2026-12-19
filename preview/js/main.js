// Boot: load the save, start the renderer at the remembered quality, build the first house, run the loop,
// then check for a live update. The update check runs only after the game has started, so a broken
// update never calls notifyAppReady and the updater rolls it back by itself.
import { checkForUpdate, WEB_BUILD } from './updates.js';
import { load } from './state.js';
import { createRenderer, chooseTier, autoTier, tierSettings, GFX_KEY, GFX_AUTO_KEY } from './render.js';
import { setMaterialQuality, materialQuality } from './materials.js';
import { createGame } from './game.js';
import { createUI } from './ui.js';

const $ = s => document.querySelector(s);
const storage = (() => { try { const s = window.localStorage; s.getItem('x'); return s; } catch (e) { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; } })();
const params = new URLSearchParams(location.search);
const S = load(storage) || { v: 1, portfolio: {}, cur: null };

const first = chooseTier(storage);
setMaterialQuality(tierSettings(first.tier).materials);   // before anything builds a material
// Switching to a tier with a different material quality rebuilds everything: save the choice and reload.
function applyTier(t) {
  if (tierSettings(t).materials !== materialQuality()) { location.reload(); return; }
  R.setTier(t);
}
let lost = false;
const R = createRenderer($('#c'), {
  tier: first.tier,
  onContextLost: () => { lost = true; $('#lost').hidden = false; },
  onContextRestored: () => location.reload(),
});
$('#lost').addEventListener('click', () => location.reload());

const G = createGame(R, { S, storage });

// Automatic quality: measure frame times for ~3 s of play (after a short settle), then pick and remember.
let sampling = first.measure ? [] : null, sampleStart = 0;
function measure() { sampling = []; sampleStart = 0; }
function sample(now, dt) {
  if (!sampling || G.mode !== 'play') return;
  if (!sampleStart) { sampleStart = now; return; }
  if (now - sampleStart < 600) return;                 // let the house finish building and shaders compile
  sampling.push(dt);
  if (now - sampleStart > 3600) {
    const t = autoTier(sampling);
    sampling = null;
    try { storage.setItem(GFX_AUTO_KEY, t); if (!storage.getItem(GFX_KEY)) storage.setItem(GFX_KEY, 'auto'); } catch (e) {}
    let set = 'auto'; try { set = storage.getItem(GFX_KEY) || 'auto'; } catch (e) {}
    if (set === 'auto') R.setTier(t);   // materials follow on the next launch
    ui.renderGfx();
  }
}

const ui = createUI(G, R, { storage, version: WEB_BUILD, measure, applyTier });

// Optional frame-rate readout for the speed test (?fps).
let fpsBox = null, fpsTimes = [], fpsN = 0;
if (params.has('fps')) {
  fpsBox = $('#fps'); fpsBox.hidden = false;
  fpsBox.addEventListener('click', e => { const b = e.target.closest('[data-tier]'); if (b) { try { storage.setItem(GFX_KEY, b.dataset.tier); } catch (e) {} applyTier(b.dataset.tier); fpsTimes = []; } });
}
function fpsTick(dt) {
  fpsTimes.push(dt); if (fpsTimes.length > 90) fpsTimes.shift();
  if (++fpsN % 20) return;
  const s = [...fpsTimes].sort((a, b) => a - b), m = s[Math.floor(s.length / 2)];
  fpsBox.innerHTML = `<b>${Math.round(1000 / m)} fps</b> · ${m.toFixed(1)} ms · ${R.tier}<br>${['best', 'balanced', 'fast'].map(t => `<button data-tier="${t}" aria-pressed="${R.tier === t}">${t}</button>`).join('')}`;
}

addEventListener('resize', () => R.resize());
R.resize();
G.preview(S.cur || 'willow');
R.controls.autoRotate = true; R.controls.autoRotateSpeed = 0.6;
R.controls.target.set(4, 0, 0); R.camera.position.set(19, 14, 20);

let last = 0;
R.renderer.setAnimationLoop(now => {
  if (lost) return;
  const dt = last ? now - last : 16; last = now;
  G.tick(now);
  R.render();
  sample(now, dt);
  if (fpsBox) fpsTick(dt);
});
$('#load').hidden = true;
window.rebloom = { G, R, S };   // for debugging in the browser console

checkForUpdate(window.Capacitor?.Plugins, (u, o) => fetch(u, o));
