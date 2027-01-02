// Twenty-eight rescues across seven islands, four to an island. After those, endless() keeps making new ones.
// bias: how strongly arrows point through other cubes. Higher means fewer obvious first moves.
import type { Air } from './sky';
import { rng, type Kinds, type LevelDef, type Shape, type Vec3 } from './rules';

export const ISLANDS: { name: string; sky: [top: string, bottom: string]; air: Air }[] = [
  { name: 'Mint Grove', sky: ['#e3f5e2', '#a9dcbd'], air: 'leaves' },
  { name: 'Cloud Harbor', sky: ['#dff1f3', '#98cfd6'], air: 'clouds' },
  { name: 'Lavender Hill', sky: ['#efe7f9', '#c3b0e4'], air: 'petals' },
  { name: 'Honey Bay', sky: ['#fff3cf', '#f9d27c'], air: 'bees' },
  { name: 'Bubble Lagoon', sky: ['#cfeefa', '#79bfe0'], air: 'bubbles' },
  { name: 'Starry Point', sky: ['#7a76b8', '#3b3a72'], air: 'stars' },
  { name: 'Frost Peak', sky: ['#e4f3ff', '#9bc6ec'], air: 'snow' }
];
// knot: how much each cube waits for the ones just before it. This is what makes a crate hard: at 0 half the cubes can leave at any time, at 10 about one in six.
// The seeds are picked: tests/balance measures every level with pretend players.
// Levels 1 and 2 teach tapping and reading arrows. Dizzy cubes start at level 3: they are the only cubes that make the order matter, because
// without them sending a cube off never closes another one's way out. Every level after that keeps a few.
const L = (shape: Shape, size: Vec3, bias: number, kinds: Kinds, seed: number, knot = 0): LevelDef => ({
  shape,
  size,
  core: 1,
  bias,
  knot,
  kinds,
  seed
});
export const LEVELS = [
  L('bun', [3, 3, 3], 0.3, {}, 11),
  L('box', [3, 3, 3], 1, {}, 206, 1.5),
  L('pillar', [3, 5, 3], 1.5, { dizzy: 3 }, 3020, 3),
  L('box', [3, 3, 3], 2, { sleepy: 6, dizzy: 3 }, 4080, 4),
  L('bun', [3, 5, 3], 2, { sleepy: 9, dizzy: 6 }, 5247, 5),
  L('gem', [5, 5, 5], 2, { sleepy: 8, friend: 3, dizzy: 4 }, 6045, 4),
  L('box', [5, 3, 3], 2, { friend: 6, dizzy: 4 }, 7035, 5),
  L('ears', [5, 5, 3], 2, { friend: 6, sleepy: 8, dizzy: 7 }, 8083, 5),
  L('box', [3, 5, 3], 2, { shy: 9, dizzy: 4 }, 9075, 6),
  L('gem', [5, 5, 5], 2.5, { shy: 11, sleepy: 6, dizzy: 7 }, 10023, 6),
  L('box', [5, 3, 3], 2.5, { shy: 9, friend: 6, dizzy: 4 }, 11075, 7),
  L('heart', [5, 5, 3], 2.5, { friend: 7, shy: 9, sleepy: 7, dizzy: 7 }, 12008, 7),
  L('bun', [3, 5, 3], 2, { dizzy: 6 }, 1311, 5),
  L('ball', [5, 5, 5], 2.5, { dizzy: 9, sleepy: 9 }, 1420, 6),
  L('pillar', [3, 7, 3], 2.5, { dizzy: 9, friend: 6 }, 1501, 7),
  L('plus', [5, 5, 5], 2.5, { dizzy: 9, shy: 10, sleepy: 8 }, 1652, 7),
  L('bun', [5, 5, 3], 3, { friend: 9, dizzy: 10, shy: 6 }, 1753, 8),
  L('whale', [7, 5, 3], 3, { shy: 14, sleepy: 10, dizzy: 10 }, 1834, 8),
  L('arch', [5, 5, 5], 3, { sleepy: 12, friend: 10, shy: 12, dizzy: 11 }, 1957, 8),
  L('steps', [5, 5, 5], 3, { friend: 11, shy: 13, dizzy: 12, sleepy: 10 }, 2048, 9),
  L('crown', [5, 5, 5], 3, { shy: 16, friend: 10, dizzy: 13, sleepy: 8 }, 2128, 9),
  L('box', [5, 5, 3], 3, { sleepy: 12, friend: 10, dizzy: 12, shy: 10 }, 2249, 10),
  L('arch', [5, 7, 3], 3, { friend: 12, shy: 15, dizzy: 14, sleepy: 12 }, 2350, 10),
  L('bun', [5, 5, 5], 3, { friend: 14, shy: 18, dizzy: 16, sleepy: 16 }, 2453, 10),
  // Island 7: Frost Peak — introduces Frost cubes.
  L('gem', [5, 5, 5], 2.5, { frost: 12, dizzy: 8, sleepy: 6, friend: 6 }, 2517, 7),
  L('box', [5, 5, 3], 2.5, { frost: 14, dizzy: 10, shy: 10, friend: 6 }, 2623, 8),
  L('crown', [5, 5, 5], 3, { frost: 16, dizzy: 12, shy: 10, sleepy: 8 }, 2731, 9),
  L('arch', [5, 7, 3], 3, { frost: 18, friend: 10, dizzy: 14, shy: 12, sleepy: 10 }, 2843, 10)
];
// For the first levels after the last: which of twenty tries makes the trickiest crate.
const BEST = [
  11, 7, 3, 16, 15, 8, 4, 14, 18, 3, 18, 12, 10, 1, 18, 1, 15, 11, 12, 18, 19, 10, 8, 10, 12, 13, 9, 6, 16, 6, 18, 7, 11, 2, 7, 5, 15, 9, 7,
  7
];
function endless(i: number, go = BEST[i - 24] || 0) {
  // i: 28 and up. The same number always gives the same stack.
  const R = rng(i * 7919 + 5),
    pool = LEVELS.slice(13, 24),
    b = pool[Math.floor(R() * pool.length)],
    n = (b.size[0] * b.size[1] * b.size[2]) / 10,
    some = () => Math.round(n * (0.3 + R() * 0.7)),
    bias = 2 + R(),
    kinds: Kinds = { sleepy: some(), shy: some(), friend: Math.round(some() * 0.7), dizzy: 10 + Math.floor(R() * 7) },
    knot = 6 + R() * 5;
  kinds.frost = Math.round(some() * 0.7);
  return L(b.shape, b.size, bias, kinds, i * 104729 + 7 + go * 1009, knot);
}
// Moves to waste: fewer once the first cubes are familiar.
export const spareFor = (i: number) => (i < 2 ? 5 : i < 5 ? 4 : 3);
// Raise this whenever the levels change. A crate put aside before that no longer matches its level, so it starts over.
export const EDITION = 4;
export const levelDef = (i: number) => (i < LEVELS.length ? LEVELS[i] : endless(i));
