// Pretend players, used to measure how hard each game is. They only use the rules, never the drawing.
import type { Puzzle, State } from '../../src/rules';
import { rng } from '../../src/rules';
import type { StackGame } from '../../src/stackssim';
import type { TrioGame } from '../../src/triosim';
import { BALLS, BOX, type DropSim } from '../../src/dropsim';
import { SNACK, SnackSim, type SnackDef, type Step } from '../../src/snacksim';

type R = () => number;

// Crate Rescue: sends off any cube with a clear way out, without thinking ahead, and misreads an arrow now and then.
// Returns how it ended: 'won', 'stuck' (no way out left) or 'moves' (out of moves).
export function crate(p: Puzzle, R: R, spare: number, misread: number) {
  const s = p.start();
  let left = spare,
    bumps = 0;
  while (s.left.size) {
    const ms = p.moves(s);
    if (!ms.length) return { end: 'stuck' as const, bumps };
    if (R() < misread) {
      bumps++;
      if (--left < 0) return { end: 'moves' as const, bumps };
      continue;
    }
    const id = ms[Math.floor(R() * ms.length)];
    s.awake.add(id);
    p.tap(s, id, false);
  }
  return { end: 'won' as const, bumps };
}
// Crate Rescue: also sends off any cube with a clear way out, but takes moves back when the game says there is no way out, as the player can.
// Returns how many moves were taken back, or Infinity if that was not enough to finish.
export function heeds(p: Puzzle, R: R, most = 60) {
  const past: State[] = [];
  let s = p.start(),
    undos = 0;
  while (s.left.size) {
    const ms = p.moves(s),
      bad = !ms.length || p.solve(s, 1200) === 'stuck';
    if (bad) {
      if (++undos > most) return Infinity;
      s = past.pop()!;
      continue;
    }
    past.push(p.copy(s));
    const id = ms[Math.floor(R() * ms.length)];
    s.awake.add(id);
    p.tap(s, id, false);
  }
  return undos;
}
// How many cubes can leave, on average, while following the known way out. Fewer means more searching.
export function openings(p: Puzzle) {
  const s: State = p.start();
  let sum = 0;
  for (const id of p.plan) {
    sum += p.moves(s).length / s.left.size;
    s.awake.add(id);
    p.tap(s, id, false);
  }
  return sum / p.plan.length;
}

const settle = (g: StackGame) => {
  for (let e = g.next(), n = 0; e && n < 900; e = g.next(), n++) g.apply(e);
};
// Critter Stacks: never looks at the animals. Takes the first stack in the tray and drops it on the first free space.
export function stacksBlind(g: StackGame, turns = 400) {
  for (let n = 0; n < turns && !g.won && !g.stuck; n++) {
    g.place(
      g.tray.findIndex(t => t),
      g.free()[0]
    );
    settle(g);
    if (!g.won && g.tray.every(t => !t)) g.deal();
  }
  return g.won;
}
// Critter Stacks: puts each stack where most neighbours match. careful also tries every spot in its head and likes room to spare.
export function stacks(g: StackGame, R: R, careful: boolean, turns = 400) {
  const top = (s: string[]) => s[s.length - 1];
  let n = 0;
  for (; n < turns && !g.won; n++) {
    if (g.stuck) return { won: false, turns: n };
    let best = -1e9,
      move: [number, string] = [0, ''];
    g.tray.forEach((t, i) => {
      if (!t) return;
      for (const c of g.free()) {
        let v: number;
        if (careful) {
          const was = [...g.cells.values()].map(q => q.s.slice()),
            got = g.got.slice();
          g.cells.get(c.q + ',' + c.r)!.s = t.slice();
          settle(g);
          const cells = [...g.cells.values()];
          v = g.free().length * 10 + g.got.reduce((a, b, k) => a + (Math.min(b, g.need[k]) - Math.min(got[k], g.need[k])) * 25, 0);
          for (const q of cells) {
            if (!q.s.length) continue;
            const parts = q.s.reduce((a, k, j) => a + Number(!j || q.s[j - 1] !== k), 0);
            v += g.run(q) - parts * 3;
          }
          cells.forEach((q, k) => (q.s = was[k]));
          g.got = got;
        } else {
          const near = g.near(c).filter(q => q.s.length);
          v = near.filter(q => top(q.s) === top(t)).length * 11 - near.length;
        }
        v += R();
        if (v > best) {
          best = v;
          move = [i, c.q + ',' + c.r];
        }
      }
    });
    g.place(move[0], g.cells.get(move[1])!);
    settle(g);
    if (!g.won && g.tray.every(t => !t)) g.deal();
  }
  return { won: g.won, turns: n };
}

// Tray Trio: takes what completes or grows a set it holds. careful also counts the open tiles before starting a new kind.
export function trio(g: TrioGame, R: R, careful: boolean) {
  while (!g.won && !g.full) {
    const ops = g.open(),
      held = (k: string) => g.tray.filter(t => t.k === k).length,
      seen: Record<string, number> = {};
    for (const o of ops) seen[o.k] = (seen[o.k] || 0) + 1;
    const score = (k: string, z: number) => {
      const h = held(k);
      return (h === 2 ? 9 : careful && h + seen[k] >= 3 ? 6 + h : h ? 3 : 1) + R() * (careful ? 1 : 2) + (careful ? z * 0.3 : 0);
    };
    const t = ops.map(o => [score(o.k, o.z), o] as const).sort((a, b) => b[0] - a[0])[0];
    if (!t) break;
    g.pick(t[1]);
  }
  return g.won;
}

// Critter Drop: lets go above the highest match it can see, or over the lowest spot. sloppy: how far the aim is off.
export function drop(s: DropSim, R: R, sloppy = 14, most = 500) {
  let n = 0;
  for (; n < most && !s.end; n++) {
    const r = BALLS[s.now][2],
      land = (x: number) => {
        let y = BOX.H - r,
          on = -1;
        for (const q of s.b) {
          const d = Math.abs(q.x - x),
            T = BALLS[q.k][2] + r;
          if (d < T && q.y - Math.sqrt(T * T - d * d) < y) {
            y = q.y - Math.sqrt(T * T - d * d);
            on = q.k;
          }
        }
        return { y, on };
      };
    let best = -1e9,
      x = 150;
    for (let q = r; q <= BOX.W - r; q += 6) {
      const l = land(q),
        v = (l.on === s.now ? 400 : l.on > s.now ? 60 - (l.on - s.now) * 8 : 0) + l.y;
      if (v > best) {
        best = v;
        x = q;
      }
    }
    s.drop(x + (R() - 0.5) * 2 * sloppy);
    for (let i = 0; i < 90 && !s.end; i++) s.step(1 / 120);
  }
  return { score: s.score, drops: n, big: s.big };
}

// Snack Snapper: play a plan, with every tap landing a little early or late.
export function play(def: SnackDef, plan: Step[], max = 12) {
  const s = new SnackSim(def),
    q = [...plan].sort((a, b) => a[0] - b[0]);
  let i = 0;
  while (!s.end && s.t < max) {
    while (i < q.length && q[i][0] <= s.t) {
      s.act(q[i][1], q[i][2]);
      i++;
    }
    s.step();
  }
  return s;
}
export function relaxed(def: SnackDef, plan: Step[], runs = 60, seed = 1, wobble = 0.13) {
  const R = rng(seed),
    P = SNACK.PACE,
    g = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.283 * R());
  let fed = 0,
    full = 0;
  for (let k = 0; k < runs; k++) {
    let last = -9;
    const p = [...plan]
      .sort((a, b) => a[0] - b[0])
      .map(([t, a, i]): Step => {
        last = Math.max(last + 0.45 * P, 0.05, t + g() * wobble * P);
        return [last, a, i];
      });
    const s = play(def, p);
    if (s.end === 'fed') {
      fed++;
      if (s.got.every(Boolean)) full++;
    }
  }
  return { fed: fed / runs, full: full / runs };
}
// Someone who has not worked it out: does everything once, in any order, at any moment.
export function guess(def: SnackDef, runs = 400, seed = 1) {
  const R = rng(seed);
  let fed = 0,
    stars = 0,
    full = 0;
  for (let k = 0; k < runs; k++) {
    const all: Step[] = [];
    def.ropes.forEach((r, i) => {
      all.push([0, 'cut', i]);
      if (r.gear && R() < 0.6) all.push([0, 'gear', i]);
    });
    def.puff.forEach((_, i) => R() < 0.6 && all.push([0, 'puff', i]));
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(R() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    let t = 0.3;
    for (const a of all) {
      a[0] = t;
      t += 0.3 + R() * 1.5;
    }
    const s = play(def, all);
    if (s.end === 'fed') {
      fed++;
      const n = s.got.filter(Boolean).length;
      stars += n;
      if (n === s.got.length) full++;
    }
  }
  return { fed: fed / runs, full: full / runs };
}
