// Game logic on top of the renderer (R, render.js) and the built house (H, build.js): entering houses,
// selection, picking, dragging, camera flights, roof fade, cutaway walls, changes and celebrations.
// The UI (ui.js) sets G.onUpdate and G.onParty.
import * as THREE from 'three';
import { HOUSES, houseById, rect, GROUND_Y as GY } from './houses.js';
import { save, freshHouse, roomDone, pct, findItem } from './state.js';
import { clampPos, spawnPos } from './place.js';
import { buildHouse } from './build.js';
import { buildItem } from './catalog.js';

export function createGame(R, { S, storage }) {
  const { camera, controls, renderer } = R, canvas = renderer.domElement;
  const G = {
    S, house: null, hs: null, H: null, mode: 'home',
    selRoom: null, selItem: null, roofOn: true, roofK: 1,
    tab: { room: 'walls', garden: 'lawn' }, curPat: 'plain', furnCat: 'Living',
    onUpdate: () => {}, onParty: () => {}, onFrame: null,
  };
  const anims = [];
  let fly = null, selFrame = null, selRing = null, lastNow = 0;
  const persist = () => save(storage, S);

  /* ---------- controls ---------- */
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 5, maxDistance: 44, minPolarAngle: 0.12, maxPolarAngle: 1.42, screenSpacePanning: false, rotateSpeed: 0.7 });
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.addEventListener('change', () => { const t = controls.target; t.x = Math.max(-16, Math.min(16, t.x)); t.z = Math.max(-16, Math.min(16, t.z)); t.y = 0; });

  function flyTo(tx, tz, dist, turn = 0) {
    const off = camera.position.clone().sub(controls.target);
    fly = { t0: performance.now(), from: controls.target.clone(), to: new THREE.Vector3(tx, 0, tz), d0: off.length(), d1: dist ?? off.length(), a0: Math.atan2(off.x, off.z), a1: Math.atan2(off.x, off.z) + turn, phi: Math.acos(Math.max(-1, Math.min(1, off.y / off.length()))) };
  }
  function focusRoom(rid) {
    if (rid === 'garden') return flyTo(0, 2, 30);
    const rm = G.house.rooms.find(r => r.id === rid);
    flyTo((rm.x0 + rm.x1) / 2, (rm.z0 + rm.z1) / 2, Math.max(10, (rm.x1 - rm.x0 + rm.z1 - rm.z0) * 1.15));
  }
  function cam(k) {
    const t = controls.target, d = camera.position.distanceTo(t);
    if (k === 'l') flyTo(t.x, t.z, d, -Math.PI / 4);
    if (k === 'r') flyTo(t.x, t.z, d, Math.PI / 4);
    if (k === 'i') flyTo(t.x, t.z, Math.max(5, d * 0.75));
    if (k === 'o') flyTo(t.x, t.z, Math.min(44, d * 1.3));
    if (k === 'h') flyTo(0, 0, 26);
  }

  /* ---------- houses ---------- */
  function show(id, hs) {
    G.H?.dispose();
    selFrame = selRing = null;
    G.house = houseById(id); G.hs = hs;
    G.H = buildHouse(R.scene, G.house, hs, { addLamp: l => R.addLamp(l), removeLamp: l => R.removeLamp(l) });
    R.setHouseRect(rect(G.house));
  }
  function preview(id) { if (G.house?.id !== id) show(id, S.portfolio[id] || freshHouse(houseById(id))); }
  function enter(id) {
    if (!S.portfolio[id]) S.portfolio[id] = freshHouse(houseById(id));
    S.cur = id; persist();
    show(id, S.portfolio[id]);
    G.mode = 'play'; controls.autoRotate = false; G.roofOn = true;
    select(null, null); flyTo(0, 0, 26);
  }
  function leave() {
    G.mode = 'home'; select(null, null); controls.autoRotate = true; flyTo(4, 0, 30); G.onUpdate();
  }

  /* ---------- selection ---------- */
  function showFrame() {
    if (selFrame) { selFrame.parent?.remove(selFrame); selFrame = null; }
    if (selRing) { selRing.parent?.remove(selRing); selRing = null; }
    const item = G.selItem && G.H.items.get(G.selItem);
    if (item) {
      selRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.88, 40), new THREE.MeshBasicMaterial({ color: '#ff4f7b', depthWrite: false }));
      selRing.rotation.x = -Math.PI / 2; selRing.position.y = 0.03; selRing.renderOrder = 2;
      item.add(selRing); return;
    }
    if (!G.selRoom || G.selRoom === 'garden') return;
    const rm = G.house.rooms.find(r => r.id === G.selRoom), g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: '#ff4f7b' });
    const w = rm.x1 - rm.x0, d = rm.z1 - rm.z0, y = 0.03, th = 0.09;
    [[w, th, (rm.x0 + rm.x1) / 2, rm.z0 + 0.13], [w, th, (rm.x0 + rm.x1) / 2, rm.z1 - 0.13], [th, d, rm.x0 + 0.13, (rm.z0 + rm.z1) / 2], [th, d, rm.x1 - 0.13, (rm.z0 + rm.z1) / 2]]
      .forEach(([a, b, x, z]) => { const s = new THREE.Mesh(new THREE.BoxGeometry(a, 0.02, b), m); s.position.set(x, y, z); g.add(s); });
    G.H.group.add(g); selFrame = g;
  }
  function select(rid, iid) { G.selRoom = rid; G.selItem = iid; showFrame(); G.onUpdate(); }
  const roofShown = () => G.mode === 'home' || (G.roofOn && !G.selRoom && !G.selItem);
  function toggleRoof() {
    if (roofShown()) G.roofOn = false;
    else { G.roofOn = true; if (G.selRoom || G.selItem) { select(null, null); flyTo(0, 0, 26); } }
    G.onUpdate();
  }

  /* ---------- changes ---------- */
  function change(rid, fn) {
    const was = roomDone(G.hs, rid);
    fn(G.hs.rooms[rid]); persist(); G.onUpdate();
    if (!was && roomDone(G.hs, rid)) {
      const nm = rid === 'garden' ? 'The garden' : G.house.rooms.find(r => r.id === rid).name;
      G.onParty(pct(G.house, G.hs) === 100 ? 'The whole house is done!' : nm + ' is finished!');
    }
  }
  function addItem(rid, t) {
    const [x, z] = spawnPos(G.house, rid);
    const it = { id: 'i' + Date.now().toString(36) + Math.floor(Math.random() * 1e4), t, x: +x.toFixed(2), z: +z.toFixed(2), r: 0, c: null };
    change(rid, rs => rs.items.push(it));
    const g = G.H.placeItem(rid, it);
    g.scale.setScalar(0.01);
    anims.push({ t0: performance.now(), dur: 350, fn: k => g.scale.setScalar(0.01 + 0.99 * (1 - Math.pow(1 - k, 3) * Math.cos(k * 4))) });
    select(rid, it.id);
  }
  function clearJunk(rid) {
    const holder = rid === 'garden' ? G.H.garden : G.H.rooms[rid], j = holder.junk;
    if (j) {
      const s0 = j.scale.x, y0 = j.position.y;
      anims.push({ t0: performance.now(), dur: 450, fn: k => { j.scale.setScalar(s0 * (1 - k)); j.position.y = y0 + k * 0.4; if (k >= 1) G.H.removeJunk(rid); } });
    }
    change(rid, rs => (rs.j = false));
  }
  const act = {
    pattern(rid, p) { G.curPat = p; const rs = G.hs.rooms[rid]; if (rs.w) change(rid, r => (r.w = { c: r.w.c, p })); else G.onUpdate(); G.H.repaintWalls(rid); },
    wallColour(rid, c) { change(rid, r => (r.w = { c, p: G.curPat })); G.H.repaintWalls(rid); },
    floor(rid, k) { change(rid, r => (r.f = k)); G.H.setFloor(rid); },
    lawn(k) { change('garden', r => (r.f = k)); G.H.setLawn(); },
    fence(c) { change('garden', r => (r.w = c)); G.H.setFence(); },
    exterior(c) { change('garden', r => (r.x = c)); G.H.setExterior(); },
    roof(c) { change('garden', r => (r.rf = c)); G.H.setRoof(); },
    turn() {
      const f = G.selItem && findItem(G.hs, G.selItem); if (!f) return;
      const gm = G.H.items.get(G.selItem), r0 = gm.rotation.y;
      f.it.r = +((f.it.r || 0) + Math.PI / 4).toFixed(4);
      anims.push({ t0: performance.now(), dur: 250, fn: k => (gm.rotation.y = r0 + (f.it.r - r0) * k) });
      persist();
    },
    remove() {
      const f = G.selItem && findItem(G.hs, G.selItem); if (!f) return;
      const id = G.selItem; G.H.removeItem(id); G.selItem = null; showFrame();
      change(f.rid, r => (r.items = r.items.filter(i => i.id !== id)));
    },
    recolour(c) {
      const f = G.selItem && findItem(G.hs, G.selItem); if (!f) return;
      f.it.c = c; G.H.recolourItem(f.rid, f.it); showFrame(); persist(); G.onUpdate();
    },
  };

  /* ---------- picking and dragging ---------- */
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let drag = null, down = null;
  function setRay(e) { const b = canvas.getBoundingClientRect(); ptr.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1); ray.setFromCamera(ptr, camera); }
  function pick(e) {
    if (!G.H) return null;
    setRay(e);
    for (const h of ray.intersectObjects(G.H.group.children, true)) {
      let o = h.object, skip = false;
      if (!o.visible || o.userData.shadow) continue;
      while (o && o !== G.H.group) {
        if (o.userData.roof) { if (G.roofK > 0.5) return { roof: true }; skip = true; break; }
        if (o.userData.item) return { item: o.userData.item, rid: o.userData.rid, point: h.point, obj: o };
        if (o.userData.room) return { room: o.userData.room, point: h.point };
        o = o.parent;
      }
      if (skip) continue;
    }
    return null;
  }
  canvas.addEventListener('pointerdown', e => {
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (G.mode !== 'play' || !e.isPrimary) return;
    const p = pick(e);
    if (p && p.item && (G.roofK < 0.5 || p.rid === 'garden')) {
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(p.rid === 'garden' ? GY : 0)), hit = new THREE.Vector3();
      ray.ray.intersectPlane(plane, hit);
      drag = { id: p.item, rid: p.rid, plane, off: p.obj.position.clone().sub(hit || p.obj.position), moved: false };
      controls.enabled = false; canvas.setPointerCapture?.(e.pointerId);
    }
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && !drag.moved) return;
    setRay(e);
    const hit = new THREE.Vector3(); if (!ray.ray.intersectPlane(drag.plane, hit)) return;
    hit.add(drag.off);
    const [x, z] = clampPos(G.house, drag.rid, hit.x, hit.z), g = G.H.items.get(drag.id);
    g.position.x = x; g.position.z = z; drag.moved = true;
  });
  canvas.addEventListener('pointerup', e => {
    if (drag) {
      controls.enabled = true;
      const g = G.H.items.get(drag.id), f = findItem(G.hs, drag.id);
      if (f && drag.moved) { f.it.x = +g.position.x.toFixed(2); f.it.z = +g.position.z.toFixed(2); persist(); }
      select(drag.rid, drag.id); drag = null; return;
    }
    if (G.mode !== 'play' || !down) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && performance.now() - down.t < 600) {
      const p = pick(e);
      if (p && p.roof) { G.roofOn = false; G.onUpdate(); }
      else if (p && p.room) { select(p.room, null); focusRoom(p.room); }
      else select(null, null);
    }
  });

  /* ---------- per frame ---------- */
  const tmp = new THREE.Vector3();
  let roofTransparent = null;
  function setRoofFade(k) {
    const roof = G.H?.roof; if (!roof) return;
    roof.group.visible = k > 0.02;
    roof.group.position.y = (1 - k) * 3.5;
    const fading = k > 0 && k < 1;
    for (const m of roof.materials) {
      m.opacity = k;
      if (m.transparent !== fading) { m.transparent = fading; m.depthWrite = !fading; m.needsUpdate = true; }
    }
    roofTransparent = fading;
  }
  function tick(now) {
    const dt = Math.min(0.1, (now - (lastNow || now)) / 1000); lastNow = now;
    if (fly) {
      const k = Math.min(1, (now - fly.t0) / 650), e = 1 - Math.pow(1 - k, 3);
      controls.target.lerpVectors(fly.from, fly.to, e);
      const d = fly.d0 + (fly.d1 - fly.d0) * e, a = fly.a0 + (fly.a1 - fly.a0) * e;
      camera.position.set(controls.target.x + d * Math.sin(fly.phi) * Math.sin(a), d * Math.cos(fly.phi), controls.target.z + d * Math.sin(fly.phi) * Math.cos(a));
      if (k >= 1) fly = null;
    }
    for (let i = anims.length - 1; i >= 0; i--) { const an = anims[i], k = Math.min(1, (now - an.t0) / an.dur); an.fn(k); if (k >= 1) anims.splice(i, 1); }
    controls.update();
    if (!G.H) return;
    const goal = roofShown() ? 1 : 0;
    G.roofK += (goal - G.roofK) * (1 - Math.exp(-dt * 9));
    if (Math.abs(goal - G.roofK) < 0.01) G.roofK = goal;
    setRoofFade(G.roofK);
    tmp.copy(camera.position).sub(controls.target); tmp.y = 0; tmp.normalize();
    for (const w of G.H.cut) {
      const cut = G.mode === 'play' && G.roofK < 0.5 && (w.out[0] * tmp.x + w.out[1] * tmp.z) > 0.3;
      if (cut !== !!w.cut) {
        w.cut = cut;
        if (w.lintel) w.mesh.visible = !cut;
        else w.mesh.scale.y = cut ? 0.1 : 1;
        for (const d of w.deco) d.visible = !cut;
      }
    }
  }

  /* ---------- thumbnails, rendered once each with a small second renderer ---------- */
  let tR = null, tS, tC; const TH = {};
  function thumb(k) {
    if (TH[k]) return TH[k];
    try {
      if (!tR) {
        tR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        tR.setSize(160, 160); tR.toneMapping = THREE.ACESFilmicToneMapping; tR.toneMappingExposure = 1.05;
        tS = new THREE.Scene();
        tS.add(new THREE.HemisphereLight('#fff6ea', '#a88a6e', 1.6));
        const dl = new THREE.DirectionalLight('#fff1dc', 2.2); dl.position.set(3, 5, 4); tS.add(dl);
        tC = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
      }
      const g = buildItem(k);
      g.traverse(o => { if (o.isPointLight) o.visible = false; });
      tS.add(g);
      const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()).length();
      tC.position.copy(c).add(new THREE.Vector3(1, 0.85, 1.25).normalize().multiplyScalar(s * 1.6)); tC.lookAt(c);
      tR.render(tS, tC); TH[k] = tR.domElement.toDataURL(); tS.remove(g);
    } catch (e) { TH[k] = ''; }
    return TH[k];
  }

  Object.assign(G, {
    HOUSES, preview, enter, leave, select, toggleRoof, roofShown, change, addItem, clearJunk, act,
    flyTo, focusRoom, cam, tick, thumb, persist,
    get roofTransparent() { return roofTransparent; },
  });
  return G;
}
