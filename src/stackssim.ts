// Pure rules and level definitions for Critter Stacks. No drawing or DOM in here, so tests run without browser stubs.
import { rng } from './rules';

export const HEX = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1]
];
export const ck = (q: number, r: number) => q + ',' + r;
export type Skin = 'fox' | 'penguin' | 'otter' | 'redpanda' | 'chick' | 'frog' | 'bunny' | 'sleepy';
export interface Spot {
  x: number;
  y: number;
}
export interface Cell {
  q: number;
  r: number;
  s: Skin[]; // the pile, bottom first
}
export interface StackDef {
  shape: 'r2' | 'gap' | 'wide' | 'ring' | 'big' | 'star' | 'bow';
  kinds: number;
  need: number[];
  big: number;
  sleepy?: number;
  pre?: number;
  mix?: number;
}
export type Hop = { hop: [from: Cell, to: Cell, n: number]; k: Skin; v: number; free?: undefined };
export type Free = { free: Cell; k: Skin; n: number };
export const SKIN: Record<Skin, [animal: number, color: string]> = {
  // which animal, and the colour of its tiles
  fox: [0, '#f0825c'],
  penguin: [1, '#6f93c4'],
  otter: [2, '#a08470'],
  redpanda: [3, '#a8432f'],
  chick: [6, '#fbd25c'],
  frog: [8, '#86c96d'],
  bunny: [5, '#f6dfe4'],
  sleepy: [-1, '#a996e6']
};
export const SKINS: Skin[] = ['fox', 'penguin', 'otter', 'redpanda', 'chick', 'frog', 'bunny'];
// kinds: how many animals, need: how many of each to reunite, big: tiles in a full pile, sleepy: chance of a sleepy stack, pre: stacks already there,
// mix: how jumbled the tray is, from 0 (deals what the board needs) to 1 (deals anything, in more layers). Few spaces, many animals and a high mix make it hard.
// Level 1 teaches the hop. From level 2 on there are five animals, so dropping stacks without looking fills the board.
export const STACK_LEVELS: StackDef[] = [
  { shape: 'r2', kinds: 3, need: [1, 1, 1], big: 8 },
  { shape: 'star', kinds: 5, need: [1, 1, 1, 1, 1], big: 8, mix: 0.5 },
  { shape: 'r2', kinds: 5, need: [2, 2, 2, 1, 1], big: 9, mix: 0.6 },
  { shape: 'ring', kinds: 5, need: [2, 2, 2, 2, 1], big: 8, mix: 0.3, sleepy: 0.1, pre: 3 },
  { shape: 'star', kinds: 5, need: [1, 1, 1, 1, 1], big: 9, mix: 0.3, sleepy: 0.06 },
  { shape: 'gap', kinds: 5, need: [2, 2, 2, 1, 1], big: 9, mix: 0.7, sleepy: 0.05 },
  { shape: 'star', kinds: 4, need: [2, 2, 2, 2], big: 10, mix: 0.8, sleepy: 0.05, pre: 2 },
  { shape: 'r2', kinds: 5, need: [3, 2, 2, 2, 2], big: 10, mix: 0.9, sleepy: 0.05, pre: 3 },
  { shape: 'ring', kinds: 5, need: [2, 2, 2, 2, 2], big: 10, mix: 0.7, sleepy: 0.04, pre: 3 },
  { shape: 'wide', kinds: 6, need: [2, 2, 2, 2, 2, 2], big: 10, mix: 0.9, sleepy: 0.04, pre: 5 },
  { shape: 'bow', kinds: 5, need: [2, 2, 1, 1, 1], big: 9, mix: 0.6, sleepy: 0.05, pre: 1 },
  { shape: 'r2', kinds: 6, need: [2, 2, 2, 2, 1, 1], big: 10, mix: 0.7, sleepy: 0.04, pre: 3 },
  { shape: 'gap', kinds: 5, need: [2, 2, 2, 2, 2], big: 10, mix: 0.9, sleepy: 0.04, pre: 3 },
  { shape: 'star', kinds: 5, need: [2, 1, 1, 1, 1], big: 9, mix: 0.6, sleepy: 0.05, pre: 2 },
  { shape: 'big', kinds: 6, need: [3, 3, 2, 2, 2, 2], big: 10, mix: 1, sleepy: 0.03, pre: 6 },
  { shape: 'ring', kinds: 5, need: [3, 2, 2, 2, 2], big: 10, mix: 0.9, sleepy: 0.04, pre: 3 },
  { shape: 'r2', kinds: 6, need: [2, 2, 2, 2, 2, 2], big: 10, mix: 0.9, sleepy: 0.04, pre: 4 },
  { shape: 'wide', kinds: 7, need: [2, 2, 2, 2, 2, 1, 1], big: 10, mix: 0.9, sleepy: 0.04, pre: 5 },
  { shape: 'gap', kinds: 5, need: [3, 3, 3, 2, 2], big: 10, mix: 1, sleepy: 0.04, pre: 4 },
  { shape: 'big', kinds: 7, need: [2, 2, 2, 2, 2, 2, 2], big: 10, mix: 1, sleepy: 0.04, pre: 6 }
];
export const stackDef = (i: number) =>
  STACK_LEVELS[i] ||
  (() => {
    const R = rng(i * 991 + 3),
      b = STACK_LEVELS[10 + Math.floor(R() * 10)];
    return { ...b, need: b.need.map(n => n + Math.floor(R() * 2)) };
  })();
function hexCells(shape: StackDef['shape']) {
  const out: [number, number][] = [];
  for (let q = -3; q <= 3; q++)
    for (let r = -4; r <= 4; r++) {
      const d = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
      const row = r + q / 2;
      if (shape === 'wide' ? Math.abs(q) <= 2 && Math.abs(row) <= 2.5 : shape === 'big' ? (d <= 3 && Math.abs(q) <= 2) || d <= 2 : d <= 2) {
        if (shape === 'ring' && d === 0) continue;
        if (shape === 'star' && d === 2 && (q === 0 || r === 0 || q + r === 0)) continue;
        if (shape === 'bow' && d === 2 && Math.abs(q) < 2) continue;
        if (shape === 'gap' && d === 2 && ((q === 2 && r === -1) || (q === -2 && r === 1))) continue;
        out.push([q, r]);
      }
    }
  return out;
}
export class StackGame {
  // the rules only, so the computer can play it for balancing
  def: StackDef;
  R: () => number;
  kinds: Skin[];
  need: number[];
  got: number[];
  cells: Map<string, Cell>;
  tray: (Skin[] | null)[];
  count: number;
  constructor(def: StackDef, seed: number) {
    this.def = def;
    this.R = rng(seed);
    const first = Math.floor(this.R() * SKINS.length);
    this.kinds = Array.from({ length: def.kinds }, (_, i) => SKINS[(first + i) % SKINS.length]);
    this.need = def.need.slice();
    this.got = def.need.map(() => 0);
    this.cells = new Map(hexCells(def.shape).map(([q, r]): [string, Cell] => [ck(q, r), { q, r, s: [] }]));
    this.tray = [];
    this.count = 0;
    const spots = [...this.cells.values()];
    for (let i = 0; i < (def.pre || 0); i++) {
      const c = spots.splice(Math.floor(this.R() * spots.length), 1)[0];
      const near = this.near(c).map(n => n.s[n.s.length - 1]),
        k = this.kinds.find(x => !near.includes(x));
      if (k) c.s = Array<Skin>(2 + Math.floor(this.R() * 3)).fill(k);
    }
    this.deal();
  }
  near(c: Cell) {
    return HEX.map(([a, b]) => this.cells.get(ck(c.q + a, c.r + b))).filter(q => !!q);
  }
  free() {
    return [...this.cells.values()].filter(c => !c.s.length);
  }
  // Dealing is random but kind: it leans towards animals that are already on top somewhere, more so when the board fills up.
  one(): Skin[] {
    const R = this.R,
      d = this.def,
      tops = [...this.cells.values()].filter(c => c.s.length && c.s[c.s.length - 1] !== 'sleepy').map(c => c.s[c.s.length - 1]),
      tight = this.free().length / this.cells.size,
      open = this.kinds.filter((k, i) => this.got[i] < this.need[i]),
      mix = d.mix || 0;
    if (this.count > 3 && R() < (d.sleepy || 0)) return Array<Skin>(3 + Math.floor(R() * 2)).fill('sleepy');
    const pick = () =>
      tops.length && R() < (tight < 0.3 ? 0.6 : 0.22) * (1 - mix)
        ? tops[Math.floor(R() * tops.length)]
        : R() < 0.6 && open.length
          ? open[Math.floor(R() * open.length)]
          : this.kinds[Math.floor(R() * this.kinds.length)];
    const parts = tight < 0.2 * (1 - mix) || R() < 0.3 * (1 - mix) ? 1 : R() < 0.7 - mix * 0.5 ? 2 : 3,
      out: Skin[] = [];
    for (let i = 0; i < parts; i++) {
      const k = pick();
      if (out[out.length - 1] === k) continue;
      const n = parts === 1 ? 3 + Math.floor(R() * 2) : 1 + Math.floor(R() * 3);
      for (let j = 0; j < n; j++) out.push(k);
    }
    return out;
  }
  deal() {
    this.tray = [this.one(), this.one(), this.one()];
    this.count += 3;
  }
  place(i: number, cell: Cell) {
    cell.s = this.tray[i]!;
    this.tray[i] = null;
  }
  run(c: Pick<Cell, 's'>) {
    const k = c.s[c.s.length - 1];
    let n = 0;
    while (n < c.s.length && c.s[c.s.length - 1 - n] === k) n++;
    return n;
  }
  // The next thing that happens on its own: { hop: [from, to, n] }, { free: cell, k, n }, { wake: [cells], k } or null when the board is at rest.
  next(): Hop | Free | null {
    const top = (c: Cell): Skin | undefined => c.s[c.s.length - 1],
      parts = (c: Cell) => c.s.reduce((n, k, i) => n + Number(i === 0 || c.s[i - 1] !== k), 0);
    let best: Hop | null = null;
    for (const a of this.cells.values()) {
      const k = top(a);
      if (!k || k === 'sleepy') continue;
      for (const b of this.near(a))
        if (top(b) === k) {
          const v = (parts(a) - parts(b)) * 20 + (this.run(b) - this.run(a)) + (a.q * 7 + a.r) * 0.001;
          if (!best || v > best.v) best = { v, hop: [a, b, this.run(a)], k };
        }
    }
    if (best) return best;
    for (const c of this.cells.values())
      if (top(c) && top(c) !== 'sleepy' && this.run(c) >= this.def.big) return { free: c, k: top(c)!, n: this.run(c) };
    return null;
  }
  // Do it. Returns the sleepy cells it woke.
  apply(e: Hop | Free) {
    if (e.free) {
      e.free.s.length -= e.n;
      const i = this.kinds.indexOf(e.k);
      if (i >= 0) this.got[i]++;
      return this.wake(e.free, e.k);
    }
    const [a, b, n] = e.hop;
    a.s.length -= n;
    for (let i = 0; i < n; i++) b.s.push(e.k);
    return this.wake(b, e.k);
  }
  wake(c: Cell, k: Skin) {
    const out = this.near(c).filter(n => n.s[n.s.length - 1] === 'sleepy');
    for (const n of out) n.s = n.s.map(x => (x === 'sleepy' ? k : x));
    return out;
  }
  get won() {
    return this.need.every((n, i) => this.got[i] >= n);
  }
  get stuck() {
    return !this.free().length;
  }
}
