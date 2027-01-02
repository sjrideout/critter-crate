// Snack Snapper's physics. Fixed steps and no chance, so the same sneezes at the same moments always give the same result.
// Nimbus sneezes straight across the board from one side. The gust undoes every bow in its row, spins pinwheels and blows the snack along.
// With its last bow undone the snack floats down under a paper umbrella. It can rest on boards and on the grass, and be blown on from there,
// so a level can never be lost: stars are for using few sneezes.
// PACE: how fast the clock runs on screen. In a level, a board is [left, top, width, height], and plan is one way to win in par sneezes.
export const SNACK = {
  W: 360,
  H: 620,
  R: 23,
  STEP: 1 / 120,
  G: 780,
  PACE: 0.72,
  EDGE: 18, // the walls
  FLOOR: 566,
  GUST: 560, // how fast a gust crosses the board
  BOW: 30, // how far above or below a bow or a pinwheel a gust still catches it
  NEAR: 46, // the same for the snack
  PUSH: 250, // how fast the snack moves after a gust
  FALL: 125, // how fast it sinks under its umbrella
  LIFT: 210 // how high a pinwheel blows
};
export type Side = 1 | -1; // the way the gust goes: 1 from the left, -1 from the right
export type Step = [time: number, way: Side, y: number];
export type Spot = [x: number, y: number];
export type Board = [x: number, y: number, w: number, h: number];
export interface SnackDef {
  snack: Spot;
  ropes: { a: Spot; len: number }[];
  boards: Board[];
  mush: Spot[];
  wheels: Spot[];
  crit: Spot;
  par: number;
  plan: Step[];
}
interface Rope {
  x: number;
  y: number;
  len: number;
  on: boolean;
}
export interface Gust {
  way: Side;
  y: number;
  x: number; // its front
  end: number; // where a board or the wall stops it
  hit: boolean; // it has reached the snack
}
// Where a gust in row y stops.
export function reach(def: SnackDef, way: Side, y: number) {
  let end = way > 0 ? SNACK.W - SNACK.EDGE : SNACK.EDGE;
  for (const [x, t, w, h] of def.boards) if (y > t - 5 && y < t + h + 5) end = way > 0 ? Math.min(end, x) : Math.max(end, x + w);
  return end;
}
export class SnackSim {
  def: SnackDef;
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  t = 0;
  ropes: Rope[];
  gusts: Gust[] = [];
  wheels: number[]; // how much longer each pinwheel blows
  blow: { way: Side; t: number } | null = null; // the gust pushing the snack now
  fed = false;
  boing = -1; // the mushroom it just bounced on
  undone: number[] = []; // bows that just came undone
  rest = false; // lying on a board or the grass
  sneezes = 0;
  constructor(def: SnackDef) {
    this.def = def;
    [this.x, this.y] = def.snack;
    this.ropes = def.ropes.map(r => ({ x: r.a[0], y: r.a[1], len: r.len, on: true }));
    this.wheels = def.wheels.map(() => 0);
  }
  get loose() {
    for (const r of this.ropes) if (r.on) return false;
    return true;
  }
  get stars() {
    const over = this.sneezes - this.def.par;
    return over <= 0 ? 3 : over <= 2 ? 2 : 1;
  }
  sneeze(way: Side, y: number) {
    this.sneezes++;
    this.gusts.push({ way, y, x: way > 0 ? SNACK.EDGE : SNACK.W - SNACK.EDGE, end: reach(this.def, way, y), hit: false });
  }
  step() {
    if (this.fed) return;
    const h = SNACK.STEP,
      R = SNACK.R,
      def = this.def;
    this.t += h;
    for (const g of this.gusts) {
      const was = g.x,
        to = g.way > 0 ? Math.min(g.end, was + SNACK.GUST * h) : Math.max(g.end, was - SNACK.GUST * h),
        met = (x: number) => (g.way > 0 ? x >= was && x < to : x <= was && x > to);
      g.x = to;
      this.ropes.forEach((r, i) => {
        if (r.on && met(r.x) && Math.abs(r.y - g.y) < SNACK.BOW) {
          r.on = false;
          this.undone.push(i);
        }
      });
      def.wheels.forEach(([x, y], i) => {
        if (met(x) && Math.abs(y - g.y) < SNACK.BOW) this.wheels[i] = 1.1;
      });
      // The snack moves too, so a gust counts as reaching it once its front has passed.
      if (!g.hit && (to - this.x) * g.way >= -R && Math.abs(this.y - g.y) < SNACK.NEAR) {
        g.hit = true;
        if ((this.x - (g.way > 0 ? SNACK.EDGE : SNACK.W - SNACK.EDGE)) * g.way > 0 && (to - this.x) * g.way < R + 12)
          this.blow = { way: g.way, t: 0.24 };
      }
    }
    if (this.gusts.length) this.gusts = this.gusts.filter(g => g.x !== g.end);
    const loose = this.loose;
    this.vy += SNACK.G * h;
    if (loose) {
      if (this.vy > 0) this.vy -= (this.vy * SNACK.G * h) / SNACK.FALL;
      this.vx *= 1 - (this.rest ? 3 : 2.1) * h;
    }
    if (this.blow) {
      this.vx += (this.blow.way * SNACK.PUSH - this.vx) * 14 * h;
      if (loose && !this.rest) this.vy -= 420 * h;
      if ((this.blow.t -= h) <= 0) this.blow = null;
    }
    for (let i = 0; i < this.wheels.length; i++) {
      if (this.wheels[i] <= 0) continue;
      const [x, y] = def.wheels[i];
      this.wheels[i] -= h;
      if (Math.abs(this.x - x) < 42 && this.y < y && this.y > y - SNACK.LIFT) this.vy += (-230 - this.vy) * 12 * h;
    }
    this.x += this.vx * h;
    this.y += this.vy * h;
    for (let n = loose ? 6 : 0; n < 6; n++)
      for (const r of this.ropes) {
        if (!r.on) continue;
        const dx = this.x - r.x,
          dy = this.y - r.y,
          d = Math.hypot(dx, dy);
        if (d <= r.len) continue;
        const nx = dx / d,
          ny = dy / d,
          out = this.vx * nx + this.vy * ny;
        this.x = r.x + nx * r.len;
        this.y = r.y + ny * r.len;
        if (out > 0) {
          this.vx -= nx * out;
          this.vy -= ny * out;
        }
      }
    if (!loose) {
      this.vx *= 0.996;
      this.vy *= 0.996;
    }
    const wall = SNACK.EDGE + R;
    if (this.x < wall) {
      this.x = wall;
      this.vx = Math.abs(this.vx) * 0.3;
    }
    if (this.x > SNACK.W - wall) {
      this.x = SNACK.W - wall;
      this.vx = -Math.abs(this.vx) * 0.3;
    }
    if (this.y < wall) {
      this.y = wall;
      this.vy = Math.max(0, this.vy);
    }
    this.rest = false;
    if (this.y > SNACK.FLOOR - R) {
      this.y = SNACK.FLOOR - R;
      this.vy = Math.min(0, this.vy);
      this.rest = true;
    }
    for (const [x, y, w, t] of def.boards) {
      const px = Math.max(x, Math.min(x + w, this.x)),
        py = Math.max(y, Math.min(y + t, this.y)),
        dx = this.x - px,
        dy = this.y - py,
        d = Math.hypot(dx, dy);
      if (d >= R || !d) continue;
      const nx = dx / d,
        ny = dy / d,
        v = this.vx * nx + this.vy * ny;
      this.x = px + nx * R;
      this.y = py + ny * R;
      if (v < 0) {
        this.vx -= nx * v;
        this.vy -= ny * v;
      }
      if (ny < -0.7) this.rest = true;
    }
    for (let i = 0; i < def.mush.length; i++) {
      const [x, y] = def.mush[i],
        dx = this.x - x,
        dy = this.y - y,
        d = Math.hypot(dx, dy) || 1;
      if (d >= R + 27) continue;
      const nx = dx / d,
        ny = dy / d,
        v = this.vx * nx + this.vy * ny;
      this.x = x + nx * (R + 27);
      this.y = y + ny * (R + 27);
      if (v < 0) {
        const kick = Math.max(380, -v * 0.85);
        this.vx += nx * (kick - v);
        this.vy += ny * (kick - v);
        this.boing = i;
      }
    }
    if (Math.hypot(this.x - def.crit[0], this.y - def.crit[1]) < 48) this.fed = true;
  }
}
