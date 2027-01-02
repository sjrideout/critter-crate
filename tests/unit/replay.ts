// Plays the rules of every game with fixed choices and boils each run down to a short digest.
// tests/fixtures/rules.json was recorded this way from the original JavaScript, so a changed digest means a puzzle, a level or the physics changed.
import { createHash } from 'node:crypto';

const digest = (v: unknown) => createHash('sha1').update(JSON.stringify(v)).digest('hex').slice(0, 12);
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

/* eslint-disable @typescript-eslint/no-explicit-any -- the same code replays the old scripts and the new modules */
export function replay(G: any) {
  const levels = Array.from({ length: 120 }, (_, i) => {
    const p = G.build(G.levelDef(i));
    return digest([p.blocks, [...p.core], p.plan, p.ok, p.size]);
  });

  const stacks = Array.from({ length: 30 }, (_, i) => {
    const g = new G.StackGame(G.stackDef(i), i * 77 + 5);
    const log: unknown[] = [];
    const R = G.rng(i + 1);
    for (let turn = 0; turn < 60 && !g.won && !g.stuck; turn++) {
      const slot = g.tray.findIndex((t: unknown) => t);
      const free = g.free();
      g.place(slot, free[Math.floor(R() * free.length)]);
      for (let e = g.next(), n = 0; e && n < 500; e = g.next(), n++) {
        const run = e.hop ? e.hop[2] : 0;
        const woke = g.apply(e);
        log.push([e.k, run, woke.length]);
      }
      if (g.tray.every((t: unknown) => !t)) g.deal();
    }
    return digest([log, g.kinds, g.got, [...g.cells.values()].map((c: any) => c.s)]);
  });

  const trio = Array.from({ length: 40 }, (_, i) => {
    const g = new G.TrioGame(G.trioDef(i), i * 53 + 9);
    const start = digest(g.tiles);
    for (const id of g.plan) g.pick(g.tiles[id]);
    return [start, g.won];
  });

  const snack = G.SNACK_LEVELS.map((def: any) => {
    const s = new G.SnackSim(def);
    let i = 0;
    while (!s.fed && s.t < 20) {
      while (i < def.plan.length && def.plan[i][0] <= s.t) s.sneeze(def.plan[i][1], def.plan[i++][2]);
      s.step();
    }
    return [s.fed, s.stars, r6(s.t), r6(s.x), r6(s.y)];
  });

  const drop = Array.from({ length: 12 }, (_, seed) => {
    const s = new G.DropSim(seed + 1);
    const R = G.rng(seed + 100);
    const log: unknown[] = [];
    for (let n = 0; n < 60 && !s.end; n++) {
      s.drop(R() * G.BOX.W);
      for (let i = 0; i < 80 && !s.end; i++) for (const e of s.step(1 / 120)) log.push([e.k, e.got, e.chain, r6(e.x)]);
    }
    return [s.score, s.big, s.b.length, digest([log, s.b.map((q: any) => [q.k, r6(q.x), r6(q.y)])])];
  });

  return { levels, stacks, trio, snack, drop };
}
