// Keeps the games hard enough to be worth playing, and fair: pretend players try every level.
// careless players do the obvious thing, careful ones look a step ahead. Neither uses undo, hints or any other help.
import { describe, expect, it } from 'vitest';
import { build, rng } from '../../src/rules';
import { levelDef } from '../../src/levels';
import { SNACK_LEVELS } from '../../src/snacklevels';
import * as S from '../../src/stackssim';
import * as T from '../../src/triosim';
import * as D from '../../src/dropsim';
import * as P from './players';

const share = (n: number, f: (k: number) => boolean) => Array.from({ length: n }, (_, k) => f(k)).filter(Boolean).length / n,
  range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);

describe('Crate Rescue', { timeout: 60_000 }, () => {
  it('every crate has a way out, and the solver behind the hints finds it', () => {
    for (const i of range(0, 80)) {
      const p = build(levelDef(i));
      expect(p.ok, `level ${i + 1}`).toBe(true);
      expect(Array.isArray(p.solve(p.start(), 4000)), `level ${i + 1}`).toBe(true);
    }
  });
  it('from the tenth level on, only about a quarter of the cubes can leave at any time', () => {
    for (const i of range(9, 64)) expect(P.openings(build(levelDef(i))), `level ${i + 1}`).toBeLessThan(0.36);
  });
  it('from the third level on, the order matters: sending off any clear cube can trap you', () => {
    for (const i of range(2, 12)) {
      const p = build(levelDef(i)),
        stuck = share(60, k => P.crate(p, rng(k), 99, 0).end === 'stuck');
      expect(stuck, `level ${i + 1}`).toBeGreaterThan(0.12);
      expect(stuck, `level ${i + 1}`).toBeLessThan(0.6);
    }
  });
  it('a trap on the early levels costs a few undos, not the level', () => {
    for (const i of range(0, 12)) {
      const p = build(levelDef(i)),
        undos = range(0, 12).map(k => P.heeds(p, rng(k)));
      expect(Math.max(...undos), `level ${i + 1}`).toBeLessThan(25);
    }
  });
  it('later crates trap a player who never looks ahead', () => {
    const stuck = range(12, 64).map(i => {
      const p = build(levelDef(i));
      return share(20, k => P.crate(p, rng(k), 99, 0).end === 'stuck');
    });
    expect(stuck.reduce((a, b) => a + b) / stuck.length).toBeGreaterThan(0.35);
  });
});
describe('Critter Stacks', { timeout: 120_000 }, () => {
  const wins = (i: number, careful: boolean, n: number) =>
    share(n, k => P.stacks(new S.StackGame(S.stackDef(i), i * 77 + 5 + k * 1013), rng(k + 9), careful).won);
  it('the first levels are gentle', () => {
    for (const i of range(0, 3)) expect(wins(i, false, 20), `level ${i + 1}`).toBeGreaterThan(0.85);
  });
  it('from the second level on, dropping stacks without looking loses', () => {
    for (const i of range(1, 8)) {
      const start = (k: number) => new S.StackGame(S.stackDef(i), i * 77 + 5 + k * 1013);
      expect(
        share(60, k => P.stacksBlind(start(k))),
        `level ${i + 1}`
      ).toBeLessThan(0.4);
    }
  });
  it('careless play loses more often than not on the later levels', () => {
    for (const i of range(14, 20)) expect(wins(i, false, 20), `level ${i + 1}`).toBeLessThan(0.5);
  });
  it('careful play wins most games on every level', () => {
    for (const i of range(0, 20)) expect(wins(i, true, 14), `level ${i + 1}`).toBeGreaterThan(0.5);
  });
});
describe('Tray Trio', { timeout: 120_000 }, () => {
  const wins = (i: number, careful: boolean) => share(20, k => P.trio(new T.TrioGame(T.trioDef(i), i * 53 + 9), rng(k + 9), careful));
  it('careless play fails the later levels', () => {
    for (const i of range(11, 20)) expect(wins(i, false), `level ${i + 1}`).toBeLessThan(0.3);
  });
  it('careful play wins', () => {
    for (const i of range(0, 20)) expect(wins(i, true), `level ${i + 1}`).toBeGreaterThan(0.4);
  });
});
describe('Snack Snapper', { timeout: 120_000 }, () => {
  it('no level needs split-second taps', () => {
    SNACK_LEVELS.forEach((d, i) => expect(P.relaxed(d, d.plan, 100, 7), `level ${i + 1}`).toBeGreaterThan(0.85));
  });
  it('the plan earns three stars', () => {
    SNACK_LEVELS.forEach((d, i) => expect(P.play(d, d.plan), `level ${i + 1}`).toMatchObject({ fed: true, stars: 3 }));
  });
  it('nobody gets stuck: sneezing without a plan still feeds the animal', () => {
    SNACK_LEVELS.forEach((d, i) =>
      expect(
        share(25, k => P.hasty(d, k + 1).fed),
        `level ${i + 1}`
      ).toBe(1)
    );
  });
  it('from the sixth level on, three stars take a plan', () => {
    const three = SNACK_LEVELS.slice(5).map(d =>
      share(25, k => {
        const s = P.hasty(d, k + 1);
        return s.fed && s.stars === 3;
      })
    );
    three.forEach((q, i) => expect(q, `level ${i + 6}`).toBeLessThan(0.5));
    expect(three.reduce((a, b) => a + b) / three.length).toBeLessThan(0.15);
  });
});
it('Critter Drop: a steady player gets some stars, but seldom all three', { timeout: 120_000 }, () => {
  const scores = range(0, 20).map(k => P.drop(new D.DropSim(k + 1), rng(k + 5)).score),
    [one, , three] = D.STEPS;
  expect(scores.filter(s => s >= one).length).toBeGreaterThan(17);
  expect(scores.filter(s => s >= three).length).toBeLessThan(12);
});
