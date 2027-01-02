// Pretend players, used to measure how hard each game is. They only use the rules, never the drawing.
import type { Puzzle, State } from '../../src/rules';
import { rng } from '../../src/rules';
import type { StackGame } from '../../src/stackssim';
import type { TrioGame } from '../../src/triosim';
import { BALLS, BOX, type DropSim } from '../../src/dropsim';
import { SNACK, SnackSim, type Side, type SnackDef, type Step } from '../../src/snacksim';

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

const gauss = (R: R) => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.283 * R());
// Snack Snapper: play a plan as written.
export function play(def: SnackDef, plan: Step[], max = 16) {
  const s = new SnackSim(def);
  let i = 0;
  while (!s.fed && s.t < max) {
    while (i < plan.length && plan[i][0] <= s.t) s.sneeze(plan[i][1], plan[i++][2]);
    s.step();
  }
  return s;
}
// Follows a plan, with every tap a little early or late and a little high or low. Returns how often that feeds the animal.
export function relaxed(def: SnackDef, plan: Step[], runs = 60, seed = 1) {
  const R = rng(seed);
  let fed = 0;
  for (let k = 0; k < runs; k++) {
    let last = 0;
    const p = plan.map(([t, way, y]): Step => [(last = Math.max(last + 0.3, t + gauss(R) * 0.13 * SNACK.PACE)), way, y + gauss(R) * 8]);
    if (play(def, p).fed) fed++;
  }
  return fed / runs;
}
// Someone without a plan: undoes the bows in any order, then blows towards the animal until the snack gets there.
export function hasty(def: SnackDef, seed: number, most = 40) {
  const R = rng(seed),
    s = new SnackSim(def);
  let next = 0.4;
  while (!s.fed && s.sneezes < most && s.t < 90) {
    if (s.t >= next) {
      const on = s.ropes.filter(r => r.on);
      if (on.length) {
        s.sneeze(R() < 0.5 ? 1 : -1, on[Math.floor(R() * on.length)].y + gauss(R) * 8);
        next = s.t + 0.9;
      } else if (Math.abs(s.vx) < 45 && (Math.abs(s.x - def.crit[0]) > 34 || s.rest)) {
        const way = s.x < def.crit[0] ? 1 : -1;
        s.sneeze(R() < 0.12 ? (-way as Side) : way, s.y + gauss(R) * 8);
        next = s.t + 0.8;
      }
    }
    s.step();
  }
  return s;
}
