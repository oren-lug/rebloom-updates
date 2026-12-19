// Renderer, camera, lights, environment, quality tiers, day/evening and WebGL context loss.
// pickTier, tierSettings, chooseTier, watchContext and nearestLamps are pure and unit-tested.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const TIERS = ['best', 'balanced', 'fast'];
export const GFX_KEY = 'rebloom-graphics', GFX_AUTO_KEY = 'rebloom-graphics-auto';

const TIER = {
  best:     { ao: true,  post: true,  sunShadow: 2048, lampShadows: true,  pixelRatio: 1.5,  houseOnlyShadows: false, lamps: 4, softShadows: true,  materials: 'full' },
  balanced: { ao: false, post: false, sunShadow: 1024, lampShadows: false, pixelRatio: 1,    houseOnlyShadows: false, lamps: 4, softShadows: false, materials: 'lite' },
  fast:     { ao: false, post: false, sunShadow: 512,  lampShadows: false, pixelRatio: 0.75, houseOnlyShadows: true,  lamps: 2, softShadows: false, materials: 'flat' },
};
export const tierSettings = t => ({ ...(TIER[t] || TIER.balanced) });

// Median frame time over the first seconds of play decides the tier.
export function pickTier(frameTimesMs, deviceRatio = 1) {
  if (!frameTimesMs || frameTimesMs.length < 30) return 'balanced';
  const s = [...frameTimesMs].sort((a, b) => a - b), m = s[Math.floor(s.length / 2)];
  return m <= 20 ? 'best' : m <= 33 ? 'balanced' : 'fast';
}

// The automatic choice only steps down (spec: "stepping down if it is slow"); Best is a manual choice.
// Auto never picks Best, and picks Balanced only with clear headroom (median ≤ 25 ms ≈ 40 fps);
// a device that only just holds 30 fps on Balanced (her tablet: 33 ms) gets Fast.
export function autoTier(frameTimesMs) {
  if (!frameTimesMs || frameTimesMs.length < 30) return 'balanced';
  const s = [...frameTimesMs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] <= 25 ? 'balanced' : 'fast';
}

// A fixed set of real lights that move to the lamps nearest the camera. The scene's light count never
// changes, so adding a lamp never makes three.js recompile every shader (seconds of freeze on Mali).
export const LAMP_POOL = 4;
export function createLampPool(scene, n = LAMP_POOL) {
  const lights = Array.from({ length: n }, () => {
    const l = new THREE.PointLight('#ffb35c', 0, 0, 2);
    l.shadow.mapSize.set(512, 512); l.shadow.bias = -0.002;
    scene.add(l);
    return l;
  });
  const v = new THREE.Vector3();
  let on = true, limit = n;
  const show = () => lights.forEach((l, i) => (l.visible = on && i < limit));
  return {
    lights,
    // Hidden lights are left out of the shaders, so lamps cost nothing in the day (one recompile per switch).
    setOn(v) { on = !!v; show(); },
    setLimit(k) { limit = Math.min(n, k); show(); },
    update(marks, camPos, level) {
      const near = nearestLamps(marks, camPos, limit);
      lights.forEach((l, i) => {
        const m = near[i];
        if (m) { m.getWorldPosition(v); l.position.copy(v); l.intensity = level * (m.userData.power ?? 1); }
        else l.intensity = 0;
      });
    },
  };
}

// Post-processing for Best. make() returns {composer, target}; drop() frees it all when leaving Best.
export function createPostChain(make) {
  let chain = null, pending = null, wanted = false;
  const free = c => { for (const p of c.composer.passes || []) p.dispose?.(); c.composer.dispose?.(); c.target?.dispose?.(); };
  return {
    get active() { return !!chain; },
    get composer() { return chain?.composer || null; },
    async ensure() {
      wanted = true;
      if (chain) return chain;
      pending ||= Promise.resolve(make()).then(c => { pending = null; if (!wanted) { free(c); return null; } chain = c; return c; });
      return pending;
    },
    drop() {
      wanted = false;
      if (!chain) return;
      free(chain);
      chain = null;
    },
  };
}

// What to start with: a manual choice, a remembered automatic result, or measure (start Balanced).
export function chooseTier(storage) {
  let set = null, auto = null;
  try { set = storage.getItem(GFX_KEY); auto = storage.getItem(GFX_AUTO_KEY); } catch (e) {}
  if (TIERS.includes(set)) return { tier: set, measure: false };
  if (TIERS.includes(auto)) return { tier: auto, measure: false };
  return { tier: 'balanced', measure: true };
}

export function watchContext(canvas, { onLost, onRestored }) {
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); onLost?.(); });
  canvas.addEventListener('webglcontextrestored', () => onRestored?.());
}

export function nearestLamps(lamps, camPos, k) {
  const v = new THREE.Vector3(), d = l => { l.getWorldPosition(v); return (v.x - camPos.x) ** 2 + (v.y - camPos.y) ** 2 + (v.z - camPos.z) ** 2; };
  const list = [...lamps].map(l => [d(l), l]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
  return k === Infinity ? list : list.slice(0, k);
}

// Day and evening, from the approved preview room (sun lowered a little for whole-house views).
export const LOOK = {
  day:     { sky: '#cdeefe', env: 0.6,  sun: 2.6,  sunColor: '#fff1dc', hemi: 0.6,  fill: 0.35, lamp: 0.6, shade: 0.05, ground: '#9fcf86' },
  evening: { sky: '#2b3150', env: 0.18, sun: 0.35, sunColor: '#ff9a5c', hemi: 0.12, fill: 0.06, lamp: 6,   shade: 1.4,  ground: '#3c5545' },
};

export function createRenderer(canvas, { tier = 'balanced', onContextLost, onContextRestored } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 300);
  camera.position.set(15, 14, 17);
  const controls = new OrbitControls(camera, canvas);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const hemi = new THREE.HemisphereLight('#fff6ea', '#a88a6e', 0.6);
  const sun = new THREE.DirectionalLight('#fff1dc', 2.6);
  sun.position.set(-9, 16, 7);
  sun.castShadow = true;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  const fill = new THREE.DirectionalLight('#dfe9ff', 0.35);
  fill.position.set(10, 8, 12);
  scene.add(hemi, sun, sun.target, fill);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(150, 48), new THREE.MeshStandardMaterial({ color: '#9fcf86', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.17; ground.receiveShadow = true;
  scene.add(ground);

  const lamps = new Set();                       // lamp markers (Object3D with userData.lamp) from items
  const pool = createLampPool(scene);
  pool.setOn(false);
  let cur = tierSettings(tier), curName = TIERS.includes(tier) ? tier : 'balanced', evening = false;
  let houseRect = { x0: -8, x1: 8, z0: -6, z1: 6 }, lampTick = 0;

  function fitShadow() {
    const c = sun.shadow.camera, r = houseRect;
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    const half = cur.houseOnlyShadows ? Math.max(r.x1 - r.x0, r.z1 - r.z0) / 2 + 1.5 : 19;
    sun.target.position.set(cx, 0, cz);
    sun.position.set(cx - 9, 16, cz + 7);
    Object.assign(c, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 60 });
    c.updateProjectionMatrix();
    if (sun.shadow.mapSize.x !== cur.sunShadow) {
      sun.shadow.mapSize.set(cur.sunShadow, cur.sunShadow);
      sun.shadow.map?.dispose(); sun.shadow.map = null;
    }
  }

  const post = createPostChain(async () => {
    const [{ EffectComposer }, { RenderPass }, { GTAOPass }, { OutputPass }] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/GTAOPass.js'), import('three/addons/postprocessing/OutputPass.js')]);
    const target = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType });
    const composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    const gtao = new GTAOPass(scene, camera, 1, 1);
    gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1, thickness: 1, scale: 1.2, samples: 16 });
    gtao.blendIntensity = 1;
    composer.addPass(gtao);
    composer.addPass(new OutputPass());
    return { composer, target };
  });

  function applyLamps() {
    const L = evening ? LOOK.evening : LOOK.day;
    pool.update(lamps, camera.position, L.lamp);
    for (const m of lamps) { const shade = m.userData.shade; if (shade) shade.emissiveIntensity = L.shade; }
  }

  function applyLook() {
    const L = evening ? LOOK.evening : LOOK.day;
    pool.setOn(evening);
    scene.background = new THREE.Color(L.sky);
    scene.fog = new THREE.Fog(L.sky, 45, 120);
    scene.environmentIntensity = L.env;
    sun.intensity = L.sun; sun.color.set(L.sunColor);
    hemi.intensity = L.hemi; fill.intensity = L.fill;
    ground.material.color.set(L.ground);
    applyLamps();
  }

  function setTier(t) {
    curName = TIERS.includes(t) ? t : 'balanced';
    cur = tierSettings(curName);
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, cur.pixelRatio));
    // Only the nearest lamp casts shadows, and only on Best (changes the shaders once, on a tier switch).
    pool.lights.forEach((l, i) => (l.castShadow = cur.lampShadows && i === 0));
    pool.setLimit(cur.lamps);
    renderer.shadowMap.type = cur.softShadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    fitShadow();
    applyLamps();
    if (cur.post) post.ensure().then(resize); else { post.drop(); resize(); }
  }

  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const composer = post.composer;
    if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
  }

  function render() {
    // The pooled lights follow the lamps nearest the camera (checked a few times a second).
    if (evening && lamps.size > cur.lamps && ++lampTick % 15 === 0) applyLamps();
    if (cur.post && post.composer) post.composer.render(); else renderer.render(scene, camera);
  }

  watchContext(canvas, { onLost: onContextLost, onRestored: onContextRestored });

  const R = {
    renderer, scene, camera, controls, sun, hemi, fill, ground, lamps,
    get tier() { return curName; },
    get evening() { return evening; },
    setTier, resize, render,
    setEvening(on) { evening = !!on; applyLook(); },
    setHouseRect(r) { houseRect = r; fitShadow(); },
    addLamp(l) { lamps.add(l); applyLamps(); },
    removeLamp(l) { lamps.delete(l); applyLamps(); },
    clearLamps() { lamps.clear(); },
  };
  setTier(curName);
  applyLook();
  return R;
}
