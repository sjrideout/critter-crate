// Searches for Snack Snapper levels. Run: node tools/snack-levels.mts 0,1,2 12000 5 (levels from 0, processor milliseconds for each, a seed).
// Prints one line per level; d is the level, and score says how good it is. Copy the ones you like into src/snacklevels.ts.
import { SNACK, SnackSim, type SnackDef, type Step, type Side, type Board } from '../src/snacksim.ts';
export const rng = (s: number) => () => {
  s |= 0;
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
type R = () => number;
// tier: ropes, boards, mush, wheels, par
const T: [number, number, number, number, number][] = [
  [1, 0, 0, 0, 2],
  [1, 0, 0, 0, 2],
  [2, 0, 0, 0, 2],
  [2, 0, 0, 0, 3],
  [1, 1, 0, 0, 2],
  [2, 1, 0, 0, 3],
  [1, 0, 1, 0, 2],
  [2, 1, 1, 0, 3],
  [2, 2, 0, 0, 3],
  [1, 0, 0, 1, 3],
  [2, 1, 0, 1, 3],
  [3, 1, 0, 0, 3],
  [2, 2, 1, 0, 3],
  [2, 1, 0, 1, 3],
  [3, 2, 0, 0, 4],
  [2, 2, 0, 1, 3],
  [3, 1, 1, 0, 3],
  [2, 2, 1, 0, 3],
  [3, 2, 0, 1, 4],
  [3, 2, 0, 0, 3],
  [2, 2, 1, 1, 3],
  [3, 1, 1, 1, 4],
  [3, 2, 1, 0, 4],
  [2, 3, 0, 1, 3],
  [3, 2, 1, 0, 3],
  [3, 3, 0, 0, 4],
  [3, 2, 1, 1, 4],
  [2, 3, 1, 0, 4],
  [3, 2, 0, 1, 4],
  [3, 3, 1, 1, 4]
];
const ri = (r: R, a: number, b: number) => Math.round(a + r() * (b - a));
function layout(r: R, L: number): SnackDef | null {
  const [nr, nb, nm, nw, par] = T[L];
  const ropes: SnackDef['ropes'] = [];
  const px = nr === 1 ? [ri(r, 90, 270)] : nr === 2 ? [ri(r, 60, 150), ri(r, 210, 300)] : [ri(r, 50, 90), ri(r, 150, 210), ri(r, 270, 310)];
  const rows = [ri(r, 45, 65), ri(r, 115, 140)];
  const sx = Math.max(70, Math.min(290, px[0] + r() * (px[px.length - 1] - px[0]))),
    sy = ri(r, 190, 250);
  const same = L === 2 || r() < 0.5;
  px.forEach((x, i) => {
    const y = L === 2 ? 60 : same && i < 2 ? rows[L % 2] : rows[ri(r, 0, 1)];
    ropes.push({ a: [x, y], len: Math.round(Math.hypot(sx - x, sy - y)) });
  });
  const crit: [number, number] = [ri(r, 70, 290), 552];
  const boxes: Board[] = [
      [crit[0] - 50, 460, 100, 110],
      [sx - 36, sy - 40, 72, 90]
    ],
    boards: Board[] = [],
    mush: [number, number][] = [],
    wheels: [number, number][] = [];
  const clear = (b: Board, g: number) =>
    boxes.every(q => b[0] + b[2] + g < q[0] || q[0] + q[2] + g < b[0] || b[1] + b[3] + g < q[1] || q[1] + q[3] + g < b[1]);
  const put = (f: () => Board, g: number) => {
    for (let k = 0; k < 40; k++) {
      const b = f();
      if (clear(b, g)) {
        boxes.push(b);
        return b;
      }
    }
    return null;
  };
  for (let i = 0; i < nb; i++) {
    const up = r() < 0.35 && L > 7;
    const b = put(
      () =>
        up
          ? r() < 0.45 && nr > 1
            ? [ri(r, px[0] + 30, px[nr - 1] - 40), ri(r, 30, 45), 14, ri(r, 100, 120)]
            : [ri(r, 60, 290), ri(r, 290, 400), 14, ri(r, 70, 110)]
          : [r() < 0.4 ? (r() < 0.5 ? 18 : 342 - 100) : ri(r, 50, 210), ri(r, 300, 455), ri(r, 80, 120), 14],
      up ? 16 : 34
    );
    if (!b) return null;
    if (!up && b[0] < 30) {
      b[2] += b[0] - 18;
      b[0] = 18;
    }
    if (!up && b[0] + b[2] > 330) b[2] = 342 - b[0];
    boards.push(b);
  }
  for (let i = 0; i < nm; i++) {
    const b = put(() => {
      const x = ri(r, 65, 295),
        y = ri(r, 340, 450);
      return [x - 29, y - 29, 58, 86];
    }, 18);
    if (!b) return null;
    mush.push([b[0] + 29, b[1] + 29]);
  }
  for (let i = 0; i < nw; i++) {
    const b = put(() => {
      const x = ri(r, 55, 305),
        y = ri(r, 420, 530);
      return [x - 24, y - 24, 48, 48];
    }, 14);
    if (!b) return null;
    wheels.push([b[0] + 24, b[1] + 24]);
  }
  // strings must not run through boards
  for (const q of ropes)
    for (let k = 0; k <= 10; k++) {
      const x = q.a[0] + ((sx - q.a[0]) * k) / 10,
        y = q.a[1] + ((sy - q.a[1]) * k) / 10;
      for (const b of boards) if (x > b[0] - 12 && x < b[0] + b[2] + 12 && y > b[1] - 12 && y < b[1] + b[3] + 12) return null;
    }
  const d: SnackDef = { snack: [sx, sy], ropes, boards, mush, wheels, crit, par, plan: [] };
  const s = new SnackSim(d);
  for (let i = 0; i < 1500; i++) s.step();
  if (s.fed || s.undone.length || s.boing >= 0) return null;
  // slack strings at rest look fine, but at least two should hold
  d.snack = [Math.round(s.x * 100) / 100, Math.round(s.y * 100) / 100];
  const s2 = new SnackSim(d);
  for (let i = 0; i < 600; i++) s2.step();
  if (Math.hypot(s2.x - s.x, s2.y - s.y) > 1.5) return null;
  return d;
}
export function play(d: SnackDef, p: Step[], max = 14) {
  const s = new SnackSim(d);
  let i = 0;
  while (!s.fed && s.t < max) {
    while (i < p.length && p[i][0] <= s.t) {
      s.sneeze(p[i][1], p[i][2]);
      i++;
    }
    s.step();
    if (i >= p.length && s.loose && s.rest && Math.abs(s.vx) < 4 && !s.blow && !s.gusts.length) break;
    if (i >= p.length && !s.loose && s.t > p[p.length - 1][0] + 2.5) break;
  }
  return s;
}
// random sensible play: at each step wait, then sneeze in a row that matters
function sample(d: SnackDef, n: number, r: R) {
  const s = new SnackSim(d),
    p: Step[] = [];
  for (let k = 0; k < n; k++) {
    const w = k ? [0.5, 0.7, 1, 1.4, 1.9, 2.5][ri(r, 0, 5)] : 0.4,
      to = s.t + w;
    while (!s.fed && s.t < to) s.step();
    if (s.fed) return { p, s };
    const ys: number[] = [s.y];
    s.ropes.forEach(q => {
      if (q.on) ys.push(q.y, q.y);
    });
    d.wheels.forEach(q => ys.push(q[1]));
    const y = Math.round(Math.max(40, Math.min(545, ys[ri(r, 0, ys.length - 1)] + (r() - 0.5) * 24))),
      way: Side = r() < 0.5 ? 1 : -1;
    p.push([Math.round(s.t * 100) / 100, way, y]);
    s.sneeze(way, y);
  }
  const last = s.t;
  while (!s.fed && s.t < last + 6) {
    s.step();
    if (s.rest && Math.abs(s.vx) < 4 && !s.blow && !s.gusts.length) break;
    if (!s.loose && s.t > last + 2) break;
  }
  return { p, s };
}
const gauss = (r: R) => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.283 * r());
export function sturdy(d: SnackDef, p: Step[], n: number, r: R) {
  let ok = 0;
  for (let k = 0; k < n; k++) {
    let last = -9;
    const q = p.map(([t, w, y]): Step => [(last = Math.max(last + 0.3, 0.05, t + gauss(r) * 0.1)), w, y + gauss(r) * 8]);
    if (play(d, q).fed) ok++;
  }
  return ok / n;
}
// a player who just undoes every bow and then blows towards the animal
export function plain(d: SnackDef, r: R, max = 25) {
  const s = new SnackSim(d);
  let next = 0.4;
  while (!s.fed && s.sneezes < max && s.t < 60) {
    if (s.t >= next) {
      const on = s.ropes.filter(q => q.on);
      if (on.length) {
        const q = on[ri(r, 0, on.length - 1)];
        s.sneeze(r() < 0.5 ? 1 : -1, q.y + gauss(r) * 8);
        next = s.t + 0.9;
      } else if (Math.abs(s.vx) < 45 && (Math.abs(s.x - d.crit[0]) > 34 || s.rest)) {
        s.sneeze(((r() < 0.12 ? -1 : 1) * (s.x < d.crit[0] ? 1 : -1)) as Side, s.y + gauss(r) * 8);
        next = s.t + 0.8;
      }
    }
    s.step();
  }
  return s;
}
if (process.argv[2]) {
  const ms = +process.argv[3];
  for (const L of process.argv[2].split(',').map(Number)) {
    const r = rng(1000 + L * 77 + (+process.argv[4] || 0)),
      par = T[L][4],
      now = () => process.cpuUsage().user / 1000,
      end = now() + ms;
    let best: any = null,
      seen = 0,
      sol = 0;
    while (now() < end) {
      const d = layout(r, L);
      if (!d) continue;
      seen++;
      // too easy if fewer sneezes do it
      let less = 0;
      for (let k = 0; k < 160 && !less; k++) if (par > 1 && sample(d, par - 1, r).s.fed) less++;
      if (less) continue;
      const wins: Step[][] = [];
      let N = 0;
      for (; N < 600 && wins.length < 12 && now() < end; N++) {
        const q = sample(d, par, r);
        if (q.s.fed && q.p.length === par) wins.push(q.p);
      }
      if (!wins.length) continue;
      sol++;
      const rate = wins.length / N;
      let p: Step[] | null = null,
        st = 0;
      for (const w of wins.slice(0, 8)) {
        const q = st > 0.97 ? 0 : sturdy(d, w, 16, r);
        if (q > st) {
          st = q;
          p = w;
        }
      }
      if (st < 0.9 || !p) continue;
      // parts that matter
      const s = new SnackSim(d);
      let touch = new Set<string>(),
        i = 0;
      while (!s.fed && s.t < 14) {
        while (i < p.length && p[i][0] <= s.t) {
          s.sneeze(p[i][1], p[i][2]);
          i++;
        }
        s.step();
        if (s.boing >= 0) {
          touch.add('m');
          s.boing = -1;
        }
        if (s.wheels.some(w => w > 0)) touch.add('w');
        if (s.rest && s.y < 520) touch.add('b');
      }
      let naive = 0,
        lost = 0;
      for (let k = 0; k < 12; k++) {
        const q = plain(d, r);
        if (!q.fed) lost++;
        else if (q.sneezes <= par) naive++;
      }
      if (lost > 0) continue;
      const want = L < 2 ? 1 : L < 4 ? 0.6 : L < 10 ? 0.25 : 0;
      const score =
        touch.size * 0.6 -
        Math.abs(naive / 12 - want) * 2 +
        st -
        Math.max(0, rate - (L < 4 ? 0.3 : 0.04)) * 3 +
        (L > 3 && !touch.size ? -1.5 : 0) +
        (T[L][3] && !touch.has('w') ? -0.8 : 0) +
        (L === 6 && !touch.has('m') ? -3 : 0) +
        (L < 4 && d.ropes.some(q => Math.abs(d.crit[0] - d.snack[0]) < 50) ? -1 : 0);
      if (!best || score > best.score) {
        const fin = sturdy(d, p, 60, r);
        if (fin < 0.92) continue;
        best = { score, d: { ...d, plan: p }, st: fin, rate, naive: naive / 12, touch: [...touch].join('') };
      }
    }
    console.log(JSON.stringify({ L, seen, sol, ...best }));
  }
}
