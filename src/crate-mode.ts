// Crate Rescue 3D puzzle mode: game state, cube interactions, undo, hints, HUD, win/loss flow.
import * as THREE from 'three';
import { DIRS, build, key, type Block, type Cell, type Hit, type Kind, type Puzzle, type State } from './rules';
import { EDITION, ISLANDS, levelDef, spareFor } from './levels';
import { Daily } from './daily';
import { dailyBuild, dailySpare } from './daily2';
import { LOOK, Cubes } from './cubes';
import { Animals } from './animals';
import { Sound } from './sound';
import { Sky } from './sky';
import { App, type Button, type SavedCrate } from './app';
import { $, Save, STAR, buzz, calm, clampN, dayLog, isDay, keep, putBy, streak, type Screen } from './save';
import {
  V,
  anim,
  anims,
  cam,
  clearPile,
  confetti,
  cubePic,
  fit,
  fx,
  halo,
  later,
  orbit,
  paintSky,
  pile,
  puff,
  puffMat,
  ray,
  scene,
  setAnimal,
  shiver,
  stage,
  stop,
  strike,
  wild,
  wobble
} from './stage';
import { cubeRow, guide, map, menu, modal, picker } from './ui';

// The crate being played.
export interface Game {
  i: number; // which level or day
  p: Puzzle;
  s: State;
  mesh: Map<number, THREE.Mesh>;
  past: State[]; // for undo
  slips: [number, number][];
  free: number; // moves to waste at the start
  spare: number; // and how many of them are left
  hints: number;
  over: boolean;
  more: number | false; // went on after running out of moves
  all: number; // taps the whole crate needs
}

const FULL = [0.6, 0.8, 0.995],
  COST = 0.07; // the star bar: where the stars sit, and how far a wasted move sets it back

let G: Game | null = null;
let showScreen: (s: Screen) => void = () => {};

export function wireCrate(show: (s: Screen) => void) {
  showScreen = show;
}

export const getCrate = () => G;
// Reusable pair-highlight glows so hovering or pressing a Best Friends cube highlights its mate with zero allocations.
const mateGlows = [0, 1].map(() => {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: puffMat('glow'),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending
    })
  );
  s.scale.setScalar(1.45);
  s.visible = false;
  s.raycast = () => {};
  scene.add(s);
  return s;
});

export function highlightMate(id: number | null) {
  if (id === null || !G || !G.s.left.has(id)) {
    mateGlows[0].visible = mateGlows[1].visible = false;
    return;
  }
  const b = G.p.blocks[id];
  if (b.k !== 'friend' || b.mate === undefined || !G.s.left.has(b.mate)) {
    mateGlows[0].visible = mateGlows[1].visible = false;
    return;
  }
  const aMesh = meshOf(b.id),
    bMesh = meshOf(b.mate);
  if (!aMesh || !bMesh) {
    mateGlows[0].visible = mateGlows[1].visible = false;
    return;
  }
  const col = LOOK.ribbons[b.tie! % LOOK.ribbons.length];
  const fwd = V(0, 0, 0.35).applyQuaternion(cam.quaternion);
  [aMesh, bMesh].forEach((m, i) => {
    mateGlows[i].material.color.set(col);
    mateGlows[i].position.copy(m.position).add(fwd);
    mateGlows[i].visible = true;
  });
}

export function clearCrate() {
  highlightMate(null);
  G = null;
}

const meshOf = (id: number) => G!.mesh.get(id)!;
export const home = (b: Cell) => V(b.x, b.y, b.z);
const freeFor = (i: number) => (isDay(i) ? dailySpare(i) : spareFor(i));

let mvText: HTMLSpanElement | null = null;
let barStars: SVGSVGElement[] = [];

export function initCrateHud() {
  $('mv').innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/></svg><span></span>';
  mvText = $('mv').lastElementChild as HTMLSpanElement;
  barStars = [...$('bar').querySelectorAll('svg')];
  for (const q of barStars) q.innerHTML = STAR;
}

function put(b: Block, pop?: boolean) {
  const m = Cubes.mesh(b, G!.s.awake.has(b.id), !G!.p.frozen(G!.s, b));
  m.position.copy(home(b));
  m.quaternion.copy(Cubes.facing(G!.p, b, G!.s.m));
  m.userData.id = b.id;
  pile.add(m);
  G!.mesh.set(b.id, m);
  if (pop) anim(260, (t: number) => m.scale.setScalar(Math.max(0.01, t)), null, 'back');
  return m;
}

let sayT: ReturnType<typeof setTimeout> | undefined;
function say(t: string, ms?: number) {
  clearTimeout(sayT);
  $('say').textContent = t;
  if (t && ms)
    sayT = setTimeout(() => {
      $('say').textContent = '';
    }, ms);
}

const stars = () => {
  const v = 1 - Math.max(0, G!.free - G!.spare) * COST - (G!.more ? 0.35 : 0);
  return FULL.filter(f => v >= f).length || 1;
};

export function hud() {
  if (!G) return;
  const need = G.p.need(G.s),
    v = clampN(1 - need / G.all - Math.max(0, G.free - G.spare) * COST - (G.more ? 0.35 : 0), 0, 1);
  if (!mvText) initCrateHud();
  mvText!.textContent = 'Moves ' + Math.max(0, need + G.spare);
  $('mv').classList.toggle('low', G.spare < 2);
  $('fill').style.width = v * 100 + '%';
  const s = stars();
  barStars.forEach((q, i) => {
    q.classList.toggle('on', v >= FULL[i]);
    q.classList.toggle('gone', s <= i);
  });
  $('bar').setAttribute('aria-label', s + ' stars still possible');
  $('hintn').textContent = 'Hint ' + G.hints;
  $<HTMLButtonElement>('hint').disabled = !G.hints;
  $<HTMLButtonElement>('undo').disabled = !G.past.length;
}

// Sleepy cubes wear a nightcap where there is room above them; Frost cubes wear an ice shell until a touching cube leaves.
function caps(animateThaw = false) {
  if (!G) return;
  let thawed = 0;
  for (const b of G.p.blocks) {
    if (!G.s.left.has(b.id)) continue;
    const m = meshOf(b.id);
    if (!m) continue;
    if (b.k === 'sleepy' && b.d >> 1 === 1) {
      const a = G.p.at.get(key(b.x, b.y + 1, b.z)),
        want = !G.s.awake.has(b.id) && !(a !== undefined && G.s.left.has(a)) && !G.p.core.has(key(b.x, b.y + 1, b.z));
      if (want && !m.userData.cap) {
        const c = (m.userData.cap = Animals.cap());
        c.quaternion.copy(m.quaternion).invert();
        c.position.set(0, 0.46, 0).applyQuaternion(c.quaternion);
        for (const q of [c, ...c.children]) q.raycast = () => {};
        m.add(c);
        if (!calm) anim(300, (t: number) => c.scale.setScalar(Math.max(0.01, t * 0.92)), null, 'back');
      } else if (!want && m.userData.cap) {
        m.remove(m.userData.cap);
        m.userData.cap = null;
      }
    }
    if (b.k === 'frost') {
      const iced = G.p.frozen(G.s, b);
      m.geometry = Cubes.geo(iced ? 'frost' : 'thawed');
      if (iced && !m.userData.ice) {
        const ic = (m.userData.ice = Animals.ice());
        m.add(ic);
      } else if (!iced && m.userData.ice) {
        m.remove(m.userData.ice);
        m.userData.ice = null;
        if (animateThaw) {
          thawed++;
          wobble(m, 0.14);
          for (let i = 0; i < 4; i++) puff(i % 2 ? 'spark' : 'puff', home(b), wild(0.9), 0.2, 0.4, 480);
        }
      }
    }
  }
  if (thawed) Sound.thaw();
}

export function store() {
  if (!G || G.over) return;
  Save[isDay(G.i) ? 'dcur' : 'cur'] = {
    v: EDITION,
    i: G.i,
    left: [...G.s.left],
    awake: [...G.s.awake],
    m: G.s.m,
    spare: G.spare,
    hints: G.hints,
    more: G.more,
    slips: G.slips
  };
  keep();
}

const slip = (k: 0 | 1) => G!.slips.push([Math.min(7, Math.floor((1 - G!.s.left.size / G!.p.blocks.length) * 8)), k]); // where in the crate a bump (0) or a hint (1) happened, in eighths

export function openLevel(i: number, saved?: SavedCrate) {
  const day = isDay(i),
    was = Save.dcur;
  if (day && !saved && !dayLog(i)) {
    const t = Save.dtry;
    Save.dtry =
      t && t.i === i ? { i, n: t.n + (was && was.i === i && (was.m || was.awake.length || was.spare < freeFor(i)) ? 1 : 0) } : { i, n: 1 };
  } // starting over counts as another try
  clearPile();
  const p = i > Daily.FIRST ? dailyBuild(i) : build(levelDef(i));
  G = {
    slips: [],
    i,
    p,
    s: p.start(),
    mesh: new Map(),
    past: [],
    free: freeFor(i),
    spare: freeFor(i),
    hints: 3,
    over: false,
    more: false,
    all: 0
  };
  G.all = p.need(G.s);
  if (saved) {
    G.s = { left: new Set(saved.left), awake: new Set(saved.awake), m: saved.m };
    G.spare = saved.spare;
    G.hints = saved.hints;
    G.more = saved.more ? (Number(saved.more) > 1 ? Number(saved.more) : 4) : false;
    G.slips = Array.isArray(saved.slips) ? saved.slips : [];
  }
  for (const id of G.s.left) put(p.blocks[id]);
  setAnimal(i, 0.97);
  caps();
  stage.span = Math.hypot(...p.size.map(n => n / 2)) * 0.98;
  stage.girth = Math.hypot(p.size[0], p.size[2]) / 2;
  stage.shadow = stage.span + 1;
  Object.assign(orbit, { yaw: 0.62, pitch: 0.45, zoom: 1, vy: 0, vp: 0, aim: null, lo: -1.45, hi: 1.45, y: 0, lift: 0 });
  showScreen('play');
  paintSky(isDay(i) ? i % 6 : Math.floor(i / 4) % ISLANDS.length);
  fit();
  $('lv').textContent = isDay(i) ? 'Puzzle ' + Daily.number(i) : 'Level ' + (i + 1);
  hud();
  store();
  if (!calm)
    anim(
      700,
      (t: number) => {
        pile.scale.setScalar(0.4 + 0.6 * t);
        pile.rotation.y = (1 - t) * -2;
      },
      null,
      'back'
    );
  say(i === 0 && !saved ? 'Tap a cube. It flies the way its arrow points.' : '');
  const fresh = (['sleepy', 'friend', 'shy', 'dizzy', 'frost'] as const).filter(
    k => p.blocks.some(b => b.k === k) && !Save.met.includes(k)
  );
  if (fresh.length) meet(fresh);
}

export function start(i: number) {
  openLevel(i, putBy(i, Save.cur));
}

// Is this shy cube's face towards the player?
export function sees(b: Block, from = cam.position) {
  const c = home(b);
  return V(...DIRS[b.d]).dot(from.clone().sub(c).normalize()) > 0.13;
}

const windGeo = new THREE.ConeGeometry(0.42, 1, 14, 1, true).translate(0, -0.5, 0),
  windMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });

function trail(m: THREE.Object3D, v: THREE.Vector3) {
  const w = new THREE.Mesh(windGeo, windMat);
  w.quaternion.setFromUnitVectors(V(0, 1, 0), v);
  fx.add(w);
  anim(
    600,
    (t: number) => {
      w.position.copy(m.position).addScaledVector(v, -0.3);
      w.scale.set(1 - t * 0.5, 0.3 + t * 4.5, 1 - t * 0.5);
    },
    () => fx.remove(w)
  );
}

function fly(id: number, d: number) {
  const m = meshOf(id),
    v = V(...DIRS[d]),
    a = m.position.clone();
  G!.mesh.delete(id);
  m.userData.id = undefined;
  const far = stage.span * 2 + 5;
  if (!calm) {
    for (let i = 0; i < 5; i++)
      puff('puff', a.clone().addScaledVector(v, -0.2 + i * 0.3), wild(0.45).addScaledVector(v, -0.25), 0.3, 0.75 - i * 0.08, 520, i * 35);
    const w = v.clone().transformDirection(cam.matrixWorldInverse);
    Sky.gust(w.x * 42);
    trail(m, v);
  }
  anim(
    620,
    (t: number) => {
      m.position.copy(a).addScaledVector(v, t * far);
      const k = t < 0.75 ? 1 : 1 - (t - 0.75) * 4;
      m.scale.set(k * (1 - 0.12 * Math.sin(t * 3)), k * (1 - 0.12 * Math.sin(t * 3)), Math.max(0.01, k * (1 + 0.35 * Math.sin(t * 3))));
    },
    () => pile.remove(m),
    'in'
  );
}

function tieBow(ids: number[]) {
  const b = Animals.bow(),
    [p, q] = ids.map(i => G!.p.blocks[i]).map(home),
    ms = [...pile.children].filter(m => m.position.equals(p) || m.position.equals(q));
  fx.add(b);
  anim(
    620,
    (t: number) => {
      if (ms.length === 2) b.position.copy(ms[0].position).add(ms[1].position).multiplyScalar(0.5);
      b.position.addScaledVector(V(0, 0, 1).applyQuaternion(cam.quaternion), 0.6);
      b.quaternion.copy(cam.quaternion);
      b.scale.setScalar(1.3 * (t < 0.75 ? 1 : (1 - t) * 4));
    },
    () => fx.remove(b)
  );
}

function knock(id: number, d: number, hit: Hit | null) {
  const m = meshOf(id),
    v = V(...DIRS[d]),
    a = home(G!.p.blocks[id]),
    other = hit && hit.id !== undefined ? meshOf(hit.id) : null,
    go = hit ? hit.gap + (hit.animal ? 0.12 : 0.06) : 0.3,
    o = other && home(G!.p.blocks[hit!.id!]);
  anim(
    90 + go * 45,
    (t: number) => m.position.copy(a).addScaledVector(v, go * t),
    () => {
      if (hit && hit.animal) {
        Sound.bonk();
        stage.hop = 1;
      } else Sound.bump();
      const at = a.clone().addScaledVector(v, go + 0.5);
      if (hit) for (let i = 0; i < 6; i++) puff(i % 3 === 2 ? 'puff' : i % 3 ? 'spark' : 'star', at, wild(1), 0.22, 0.42, 520);
      const faces = [m, other].filter((q): q is THREE.Mesh => !!q && q.geometry === Cubes.geo('plain'));
      for (const q of faces) q.geometry = Cubes.geo('ouch');
      later(650, () => {
        for (const q of faces) q.geometry = Cubes.geo('plain');
      });
      anim(
        330,
        (t: number) => {
          m.position.copy(a).addScaledVector(v, go * (1 - t));
          const q = Math.sin(t * 9) * (1 - t) * 0.16;
          m.scale.set(1 + q, 1 + q, 1 - q * 1.6);
          if (other && other.userData.id !== undefined) other.position.copy(o!).addScaledVector(v, Math.sin(t * Math.PI) * 0.09 * (1 - t));
        },
        () => {
          m.position.copy(a);
          m.scale.setScalar(1);
          if (other && other.userData.id !== undefined) other.position.copy(o!);
        },
        'out'
      );
    },
    'in'
  );
}

function spin(id: number, m0: number) {
  const b = G!.p.blocks[id],
    m = meshOf(id),
    a = Cubes.facing(G!.p, b, m0),
    z = Cubes.facing(G!.p, b, m0 + 1);
  stop('spin' + id);
  anim(
    300,
    (t: number) => m.quaternion.slerpQuaternions(a, z, Math.min(t, 1)),
    () => m.quaternion.copy(z),
    'io'
  ).tag = 'spin' + id;
}

export function tapCube(id: number) {
  if (!G || G.over || !G.s.left.has(id)) return;
  const { p, s } = G,
    b = p.blocks[id],
    before = p.copy(s),
    m = s.m,
    r = p.tap(s, id, b.k === 'shy' && sees(b)),
    mesh = meshOf(id);
  stop('hint');
  highlightMate(null);
  if (r.r === 'frost') {
    Sound.frost();
    shiver(mesh);
    buzz([8, 30, 8]);
    for (let i = 0; i < 4; i++) puff(i % 2 ? 'spark' : 'puff', home(b), wild(0.8), 0.16, 0.34, 480);
    say('Frozen solid! Free a touching cube first to crack the ice.', 3400);
    return;
  }
  if (r.r === 'wake') {
    G.past.push(before);
    Sound.yawn();
    mesh.geometry = Cubes.geo('awake');
    wobble(mesh, 0.16);
    say('Good morning! Tap again to send it off.', 2600);
    caps();
    for (let i = 0; i < 3; i++)
      puff('z', home(b).add(V(0, 0.6, 0)), V(0.3 + i * 0.15, 0.7 + i * 0.2, 0).applyQuaternion(cam.quaternion), 0.2, 0.5, 900, i * 130);
    buzz(8);
  } else if (r.r === 'shy') {
    Sound.shy();
    shiver(mesh);
    buzz([8, 40, 8]);
    say('Too shy! Spin the crate until you can’t see its face, then tap.', 3600);
    return;
  } else if (r.r === 'go') {
    G.past.push(before);
    Sound.go();
    buzz(12);
    r.go.forEach((q, n) => fly(q, r.dirs[n]));
    if (r.go.length === 2) tieBow(r.go);
    caps(true);
    for (const q of s.left) if (p.blocks[q].k === 'dizzy') spin(q, m);
    if (G.i === 0 && s.left.size === 15) say('Drag to spin the crate.', 3500);
    else if ($('say').textContent && s.left.size < 15) say('');
  } else {
    r.go.forEach((q, n) => knock(q, r.dirs[n], r.hits[n]));
    if (b.k === 'friend') {
      highlightMate(b.id);
      later(650, () => highlightMate(null));
    }
    G.spare -= r.r === 'bonk' ? 2 : 1;
    slip(0);
    buzz(r.r === 'bonk' ? [40, 50, 40] : 30);
    say(
      r.r === 'bonk'
        ? 'Ouch! That one bonked the animal.'
        : b.k === 'friend'
          ? 'One of the friends is blocked.'
          : 'Something’s in the way.',
      2200
    );
    if (G.spare < 0) {
      G.over = true;
      later(800, lost);
    }
  }
  hud();
  store();
  if (!s.left.size) won();
  else if (r.r === 'go') {
    $('undo').classList.remove('nudge');
    if (p.blocks.some(q => q.k === 'dizzy' && s.left.has(q.id)) && p.solve(s, 1200) === 'stuck') {
      say('There’s no way out from here. Undo a few moves and try another order.');
      $('undo').classList.add('nudge');
    }
  }
}

export function undo() {
  if (!G || G.over || !G.past.length) return;
  const s = G.past.pop()!,
    was = G.s;
  G.s = s;
  for (const a of [...anims]) {
    anims.delete(a);
    a.f(1);
    a.end && a.end();
  }
  anims.clear();
  Sound.undo(); // finish what is moving, then step back
  for (const id of s.left) {
    const b = G.p.blocks[id],
      m = meshOf(id);
    if (!m) put(b, true);
    else {
      m.geometry = Cubes.geo(Cubes.look(b, s.awake.has(id), !G.p.frozen(s, b)));
      if (b.k === 'dizzy' && was.m !== s.m) m.quaternion.copy(Cubes.facing(G.p, b, s.m));
      m.position.copy(home(b));
      m.scale.setScalar(1);
    }
  }
  caps(false);
  $('undo').classList.remove('nudge');
  say('');
  hud();
  store();
}

// ---------- hints ----------
function firstHit(from: THREE.Vector3, to: THREE.Vector3) {
  ray.set(from, to.clone().sub(from).normalize());
  const h = ray.intersectObjects(pile.children, false).find(q => q.object.userData.id !== undefined || q.object === stage.animal);
  return h && h.object.userData.id;
}

export function viewFor(id: number) {
  // the nearest angle from which this cube can be tapped
  const b = G!.p.blocks[id],
    c = home(b),
    d = orbit.dist;
  type View = { yaw: number; pitch: number; cost: number };
  let best: View | null = null, // the cube is in plain sight
    peek: View | null = null; // only a sliver of it shows
  pile.updateMatrixWorld(true);
  for (let p = -1.4; p <= 1.41; p += 0.2)
    for (let y = 0; y < 6.28; y += 0.2618) {
      const from = V(Math.sin(y) * Math.cos(p) * d, Math.sin(p) * d, Math.cos(y) * Math.cos(p) * d);
      if (b.k === 'shy' && sees(b, from)) continue;
      let dy = (y - orbit.yaw) % 6.2832;
      if (dy > Math.PI) dy -= 6.2832;
      if (dy < -Math.PI) dy += 6.2832;
      const cost = Math.abs(dy) + Math.abs(p - orbit.pitch) * 1.2;
      if (best && cost >= best.cost) continue;
      const shows = (x: number, y: number, z: number) => firstHit(from, c.clone().add(V(x, y, z))) === id;
      if (!shows(0.011, 0.013, 0.007)) continue;
      const view = { yaw: orbit.yaw + dy, pitch: p, cost },
        a = Math.cos(y) * 0.16,
        e = Math.sin(y) * 0.16;
      if (shows(a, 0.013, -e) && shows(-a, 0.013, e) && shows(0.011, 0.16, 0.007) && shows(0.011, -0.16, 0.007)) best = view;
      else if (!peek || cost < peek.cost) peek = view;
    }
  return best || peek;
}

export function hint() {
  if (!G || G.over || !G.hints) return;
  let r = G.p.solve(G.s, 4000);
  if (r === 'stuck') {
    say('There’s no way out from here. Undo a few moves first.', 3500);
    $('undo').classList.add('nudge');
    return;
  }
  if (!r) r = G.p.moves(G.s);
  if (!r.length) return;
  let id = r[0],
    v = viewFor(id);
  if (!v && G.p.blocks[id].k === 'friend') {
    id = G.p.blocks[id].mate!;
    v = viewFor(id);
  }
  if (v && v.cost > 0.15) Object.assign(orbit, { aim: v, vy: 0, vp: 0 });
  G.hints--;
  slip(1);
  hud();
  store();
  const m = meshOf(id);
  say('Try this one.', 2600);
  stop('hint');
  const a = anim(
    2600,
    (t: number) => m.scale.setScalar(1 + 0.13 * Math.abs(Math.sin(t * 16))),
    () => m.scale.setScalar(1),
    'line'
  );
  a.tag = 'hint';
}

export function finishDay(i: number, n: number) {
  // only the first finish counts, so a replay can't polish it
  if (dayLog(i) || !G) return;
  const strip = Array(8).fill(0);
  for (const [at, k] of G.slips) if (at >= 0 && at < 8) strip[at] = Math.max(strip[at], k ? 1 : 2);
  const before = dayLog(i - 1),
    over = G.free - G.spare + (G.more || 0);
  Save.days = Save.days && typeof Save.days === 'object' ? Save.days : {};
  Save.days[i] = {
    m: G.all + Math.max(0, over),
    o: Math.max(0, over),
    n,
    t: Save.dtry && Save.dtry.i === i ? Save.dtry.n : 1,
    q: strip.join(''),
    k: before ? (Math.floor(Number(before.k)) || 0) + 1 : 1
  };
  for (const d of Object.keys(Save.days)) if (+d < i - 60) delete Save.days[+d];
}

function won() {
  if (!G) return;
  G.over = true;
  const n = stars(),
    i = G.i,
    a = Animals.of(i);
  const first = !Save.done[i],
    day = isDay(i);
  Save.done[i] = Math.max(Save.done[i] || 0, n);
  Save[day ? 'dcur' : 'cur'] = null;
  say('');
  if (day) finishDay(i, n);
  const got = App.stamp('crate');
  if (day && first) {
    const was = App.isles();
    Save.fluff += 10;
    got.unshift('Puzzle of the Day: +10 cloud fluff');
    if (App.isles() > was) got.push('A new island has joined your meadow!');
  }
  got.push(...App.newHats());
  if (day && first && streak() > 1) got.unshift(streak() + ' days in a row!');
  keep();
  $('wmap').textContent = day && dayLog(i) ? 'Share' : 'Map';
  $('next').textContent = day ? 'All games' : 'Next level';
  later(420, () => {
    showScreen('won');
    Sound.win();
    stage.hop = 1;
    strike('leap');
    buzz([20, 60, 20, 60, 40]);
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * 6.283;
      puff(
        i % 3 ? 'puff' : 'star',
        V(),
        V(Math.cos(ang) * 2.4, Math.sin(ang) * 2.4, 0).applyQuaternion(cam.quaternion),
        0.6,
        1.5,
        1100,
        (i % 2) * 90
      );
    }
    halo();
    const animal = stage.animal!,
      s0 = animal.scale.x,
      s1 = 2.7,
      d0 = stage.span;
    animal.userData.s = s1;
    if (!calm) confetti(0.62);
    Object.assign(orbit, { aim: { yaw: orbit.yaw, pitch: 0.1 }, vy: 0, vp: 0, zoom: 1 });
    anim(
      700,
      (t: number) => {
        animal.userData.s = s0 + (s1 - s0) * t;
        stage.span = d0 + (2.5 - d0) * t;
        orbit.lift = 0.1 * t;
        fit();
      },
      null,
      'back'
    );
    $('an').textContent = (a.golden ? 'Golden ' : '') + a.name + ' the ' + a.what;
    $('al').textContent = a.line;
    $('stars').innerHTML = [0, 1, 2].map(q => `<svg viewBox="0 0 24 24" class="${q < n ? '' : 'off'}">${STAR}</svg>`).join('');
    $('stars').setAttribute('aria-label', n + ' of 3 stars');
    $('sl').textContent = n === 3 ? 'Not a single bump!' : 'Three stars take no bumps at all.';
    $('got').replaceChildren(
      ...got.map(t => {
        const q = document.createElement('p');
        q.textContent = t;
        return q;
      })
    );
    $('next').focus({ preventScroll: true });
  });
}

export function lost() {
  if (!G) return;
  Sound.lose();
  const btns: Button[] = [['Retry', () => openLevel(G!.i), 'coral']];
  if (!G.more)
    btns.unshift([
      'Keep going',
      () => {
        G!.more = 3 - G!.spare;
        G!.over = false;
        G!.spare = 3;
        hud();
        store();
      }
    ]);
  modal(
    'Out of moves',
    G.more
      ? '<p>Too many bumps. Fresh start?</p>'
      : '<p>Too many bumps. Start over, or keep going with a few extra moves for one star.</p>',
    btns
  );
}

function meet(ks: Kind[]) {
  Save.met.push(...ks);
  keep();
  const [k] = ks;
  if (ks.length > 1) modal('New cubes', ks.map(cubeRow).join(''), [['Got it', null, true]]);
  else modal(LOOK[k].name, `<img alt="" src="${cubePic(k)}"><p>${LOOK[k].rule}</p>`, [['Got it', null, true]]);
}

export function pause() {
  menu('Paused', [
    ['How the cubes work', guide],
    ['Restart level', () => G && openLevel(G.i), 'bark'],
    ['Rescue map', map],
    ['All games', picker]
  ]);
  $('vr').lastChild!.textContent = 'Resume';
}
