// Tray Trio. Spilled luggage lies in a messy pile. Tap an uncovered tile to pack it in the suitcase; three alike clear. Seven slots.
import { Sound } from './sound';
import { Modes, Flat, type G2 } from './play2d';
import { App, type Button } from './app';
import { TrioGame, trioDef, type Luggage, type Spot, type Tile } from './triosim';

export { TrioGame, trioDef };
export const Trio = {
  id: 'trio' as const,
  name: 'Tray Trio',
  theme: 'bees',
  level: 0,
  G: null! as TrioGame,
  helps: 0,
  hints: 3,
  saved: false,
  over: false,
  glow: null as Tile | null, // the hinted tile
  fly: [] as { t: Tile; a: Spot; b: Spot; p: number }[],
  boom: [] as { k: Luggage; x: number; y: number; t: number }[],
  wide: false,
  s: 1, // the size of a tile, of a slot in the suitcase, and where both sit
  slot: 1,
  th: 0,
  cx: 0,
  cy: 0,
  tx: 0,
  ty: 0,
  sx: 0, // where the finger went down
  sy: 0,
  open(level: number) {
    this.G = new TrioGame(trioDef(level), level * 53 + 9);
    Object.assign(this, { helps: 0, hints: 3, saved: false, over: false, fly: [], glow: null, boom: [] });
    App.teach('trio', 'Tap the bright tiles to pack them. Three alike clear from the suitcase.', level === 0);
    this.hud();
  },
  hud() {
    const G = this.G,
      all = G.tiles.length,
      out = G.tiles.filter(t => !t.on).length - G.tray.length - G.shelf.length;
    App.hud({
      level: this.level,
      info: G.tray.length + '/7 slots full',
      low: G.tray.length > 5,
      bar: out / all,
      lost: this.helps,
      goals: [],
      buttons: [
        [
          'Undo',
          () => {
            if (this.over || this.fly.length || !G.undo()) return;
            Sound.undo();
            this.hud();
          },
          !G.log.length
        ],
        [
          'Hint ' + this.hints,
          () => {
            if (this.over || !this.hints) return;
            const t = G.hint();
            if (!t) return App.say('No safe way found from here. Try undoing a few.', 3500);
            this.hints--;
            this.glow = t;
            App.say('Try this one.', 2500);
            this.hud();
          },
          !this.hints
        ]
      ]
    });
  },
  fit() {
    const { L, R, top, bottom, wide } = Flat,
      W = R - L,
      ts = this.G.tiles,
      xs = ts.map(t => t.x),
      ys = ts.map(t => t.y),
      w = Math.max(...xs) - Math.min(...xs) + 1,
      h = Math.max(...ys) - Math.min(...ys) + 1;
    this.wide = wide;
    this.slot = wide ? Math.min(46, (bottom - top - 52) / 7) : Math.min(50, (Math.min(W, 440) - 48) / 7);
    this.th = this.slot * 1.9 + 14;
    const bw = wide ? W - this.slot - 44 : W,
      bh = bottom - top - (wide ? 0 : this.th) - (wide ? 0 : this.slot * 0.9);
    this.s = Math.min((bw - 22) / w, (bh - 10) / h, 72);
    this.cx = L + (wide ? (bw - w * this.s) / 2 : (W - w * this.s) / 2) - Math.min(...xs) * this.s + this.s / 2;
    this.cy = top + (bh - h * this.s) * (wide ? 0.5 : 0.62) - Math.min(...ys) * this.s + this.s / 2;
    this.tx = wide ? R - this.slot / 2 - 20 : W / 2;
    this.ty = wide ? (top + bottom) / 2 - 6 : bottom - this.th / 2 - 8;
  },
  at(t: Tile): Spot {
    return { x: this.cx + t.x * this.s, y: this.cy + t.y * this.s - t.z * 3 };
  },
  slotAt(i: number): Spot {
    return this.wide ? { x: this.tx, y: this.ty + (i - 3) * this.slot } : { x: this.tx + (i - 3) * this.slot, y: this.ty + 6 };
  },
  shelfAt(i: number): Spot {
    return this.wide
      ? { x: Flat.L - 144 + i * 54, y: this.ty + 40 }
      : { x: this.tx + (i - 1) * this.slot * 1.25, y: this.ty - this.th * 0.5 - this.slot * 0.55 };
  },
  tile(k: Luggage, dim: boolean) {
    const s = 64;
    return Flat.sprite('lug' + k + dim, s + 6, s + 12, g => {
      g.translate(3, 2);
      g.beginPath();
      g.roundRect(1, 6, s - 2, s, 13);
      g.fillStyle = dim ? '#7d6e62' : '#d3ab80';
      g.fill();
      g.lineWidth = 2.5;
      g.strokeStyle = dim ? '#5d5047' : '#8a5a48';
      g.stroke();
      g.beginPath();
      g.roundRect(1, 1, s - 2, s - 2, 13);
      g.fillStyle = dim ? '#a39382' : '#fffaf0';
      g.fill();
      g.stroke();
      g.save();
      g.translate(s / 2, s / 2);
      g.scale(0.95, 0.95);
      LUG[k](g);
      g.restore();
      if (dim) {
        g.beginPath();
        g.roundRect(1, 1, s - 2, s - 2, 13);
        g.fillStyle = 'rgba(88,74,66,.42)';
        g.fill();
      }
    });
  },
  frame(g: G2) {
    const G = this.G,
      s = this.s / 64,
      live = G.tiles.filter(t => t.on && !this.fly.some(f => f.t === t)).sort((a, b) => a.z - b.z || a.y - b.y);
    for (const t of live) {
      const p = this.at(t),
        z = this.glow === t ? 1 + Math.abs(Math.sin(Flat.t * 5)) * 0.13 : 1;
      if (this.glow === t) {
        g.fillStyle = '#ffe27acc';
        g.beginPath();
        g.arc(p.x, p.y, this.s * 0.8, 0, 7);
        g.fill();
      }
      Flat.put(this.tile(t.k, G.covered(t)), p.x, p.y + 3 * s, s * 0.98 * z);
    }
    const v = this.wide,
      w = this.slot * (v ? 1 : 7) + (v ? 16 : 24),
      h = v ? this.slot * 7 + 18 : this.th * 0.72,
      x = this.tx - w / 2,
      y = this.ty + (v ? 0 : 6) - h / 2;
    g.lineWidth = 3;
    g.strokeStyle = '#6a3f28';
    g.beginPath();
    if (v) g.roundRect(x + 4, y + h - 4, w - 8, 18, 9);
    else g.roundRect(this.tx - 34, y + h - 4, 68, 22, 10);
    g.lineWidth = 9;
    g.strokeStyle = '#6a3f28';
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(x - 8, y - 9, w + 16, h + 18, 16);
    g.fillStyle = G.tray.length > 5 ? '#d0683f' : '#b06f45';
    g.fill();
    g.stroke();
    g.beginPath();
    g.roundRect(x, y, w, h, 10);
    g.fillStyle = '#8a5434';
    g.fill();
    g.stroke();
    g.fillStyle = '#e9b94f';
    for (const q of v ? [0.5] : [0.16, 0.84]) {
      g.beginPath();
      g.roundRect(x + w * q - 11, y + h + 1, 22, 11, 3);
      g.fill();
      g.lineWidth = 2;
      g.stroke();
    }
    for (let i = 0; i < 7; i++) {
      const p = this.slotAt(i);
      g.beginPath();
      g.roundRect(p.x - this.slot * 0.46, p.y - this.slot * 0.5, this.slot * 0.92, this.slot, 8);
      g.fillStyle = '#7a4729';
      g.fill();
    }
    G.tray.forEach((t, i) => {
      if (this.fly.some(f => f.t === t)) return;
      const p = this.slotAt(i);
      if (v) {
        t.sy = t.sy === undefined ? p.y : t.sy + (p.y - t.sy) * 0.3;
        t.sx = p.x;
      } else {
        t.sx = t.sx === undefined ? p.x : t.sx + (p.x - t.sx) * 0.3;
        t.sy = p.y;
      }
      Flat.put(this.tile(t.k, false), t.sx, t.sy + 1, this.slot / 68);
    });
    G.shelf.forEach((t, i) => {
      const p = this.shelfAt(i);
      Flat.put(this.tile(t.k, false), p.x, p.y, this.slot / 64);
    });
    for (const b of this.boom)
      Flat.put(
        this.tile(b.k, false),
        b.x,
        b.y,
        (this.slot / 68) * (1 + Math.sin(b.t * Math.PI) * 0.35) * (b.t > 0.6 ? (1 - b.t) / 0.4 : 1)
      );
    for (const f of this.fly) {
      const e = 1 - (1 - f.p) ** 3;
      Flat.put(
        this.tile(f.t.k, false),
        f.a.x + (f.b.x - f.a.x) * e,
        f.a.y + (f.b.y - f.a.y) * e - Math.sin(e * Math.PI) * 40,
        s + (this.slot / 68 - s) * e
      );
    }
  },
  down(x: number, y: number) {
    this.sx = x;
    this.sy = y;
  },
  cancel() {},
  up(x: number, y: number) {
    if (this.over || Math.hypot(x - this.sx, y - this.sy) > 22) return;
    const G = this.G;
    if (G.full) return;
    const si = G.shelf.findIndex((t, i) => {
      const p = this.shelfAt(i);
      return Math.hypot(p.x - x, p.y - y) < this.slot * 0.7;
    });
    let t: Tile | null | undefined = si >= 0 ? G.shelf[si] : null,
      a = t && this.shelfAt(si);
    if (!t) {
      const top = G.tiles.filter(q => q.on).sort((p, q) => q.z - p.z);
      t = top.find(q => {
        const p = this.at(q);
        return Math.abs(p.x - x) < this.s * 0.5 && Math.abs(p.y - y) < this.s * 0.5;
      });
      if (!t || G.covered(t)) {
        const near = G.open()
          .filter(q => q.on)
          .map((q): [number, Tile] => {
            const p = this.at(q);
            return [Math.hypot(p.x - x, p.y - y), q];
          })
          .sort((p, q) => p[0] - q[0])[0];
        if (!t && near && near[0] < this.s * 0.8) t = near[1];
        else {
          if (t) {
            Sound.bump();
            App.buzz(20);
          }
          return;
        }
      }
      a = this.at(t);
    }
    this.glow = null;
    const done = G.pick(t),
      i = done ? 2 : G.tray.indexOf(t),
      slots = done ? done.map((_, j) => this.slotAt(Math.min(6, G.log[G.log.length - 1].tray.findIndex(q => q.k === t.k) + j))) : null,
      f = { t, a: a!, b: done ? slots![2] : this.slotAt(i), p: 0 };
    t.sx = f.b.x;
    t.sy = f.b.y;
    this.fly.push(f);
    Sound.hop(G.tray.length);
    App.buzz(8);
    const parts = done
      ? done
          .filter(q => q !== t)
          .map((q, j) => {
            const b = { k: q.k, x: slots![j].x, y: slots![j].y, t: 0 };
            this.boom.push(b);
            return b;
          })
      : [];
    const last = G.won,
      full = G.full;
    if (last || full) this.over = true;
    Flat.tween(
      240,
      p => {
        f.p = p;
      },
      () => {
        this.fly.splice(this.fly.indexOf(f), 1);
        if (done) {
          parts.push({ k: t.k, x: f.b.x, y: f.b.y, t: 0 });
          this.boom.push(parts[2]);
          Sound.chord(2);
          App.buzz([12, 30, 18]);
          Flat.burst(slots![1].x, slots![1].y, 'star', 12, 200);
          Flat.burst(slots![1].x, slots![1].y, 'paper', 10, 200);
          Flat.tween(
            360,
            q => {
              for (const b of parts) b.t = q;
            },
            () => {
              this.boom = this.boom.filter(b => !parts.includes(b));
            }
          );
        }
        if (last) Flat.later(700, () => App.win('trio', this.level, Math.max(1, 3 - this.helps), 'All packed and sorted!'));
        else if (full) Flat.later(350, () => this.jam());
      }
    );
    this.hud();
  },
  jam() {
    const G = this.G;
    Sound.lose();
    const ops: Button[] = [
      [
        'Undo',
        () => {
          G.undo();
          this.over = false;
          this.hud();
        },
        'leaf'
      ]
    ];
    if (!this.saved)
      ops.unshift([
        'Take three out',
        () => {
          this.saved = true;
          this.helps++;
          this.over = false;
          G.shelf.push(...G.tray.splice(0, 3));
          G.log = [];
          this.hud();
        }
      ]);
    App.ask(
      'The suitcase is full',
      this.saved
        ? 'Undo your last tile and try something else, for free.'
        : 'Undo your last tile for free, or take three tiles out for a star.',
      ops
    );
  }
};
// Little pictures, drawn around the middle of a 64-pixel tile.
Modes.trio = Trio;
const LUG: Record<Luggage, (g: G2) => void> = (() => {
  const E = '#6a3f36',
    P = (g: G2, f: string | null, d: string, w = 2.6) => {
      const p = new Path2D(d);
      if (f) {
        g.fillStyle = f;
        g.fill(p);
      }
      if (w) {
        g.lineWidth = w;
        g.strokeStyle = E;
        g.lineJoin = g.lineCap = 'round';
        g.stroke(p);
      }
    },
    C = (g: G2, f: string | null, x: number, y: number, r: number, w = 2.6, ry = r) => {
      g.beginPath();
      g.ellipse(x, y, r, ry, 0, 0, 7);
      if (f) {
        g.fillStyle = f;
        g.fill();
      }
      if (w) {
        g.lineWidth = w;
        g.strokeStyle = E;
        g.stroke();
      }
    };
  return {
    scarf: g => {
      P(g, '#f48aa8', 'M-7 -2L-15 22L-5 24L2 2M4 0L10 22L20 19L9 -4Z');
      C(g, '#f48aa8', 0, -9, 17, 2.6, 11);
      C(g, '#fffaf0', 0, -12, 9, 2.6, 5);
      P(g, '#ffc3d3', 'M-6 -3Q0 6 8 -3L6 5Q0 10 -5 5Z');
    },
    teddy: g => {
      C(g, '#c98a55', -12, -17, 6);
      C(g, '#c98a55', 12, -17, 6);
      C(g, '#c98a55', 0, 13, 13);
      C(g, '#c98a55', 0, -7, 16, 2.6, 14);
      C(g, '#f0d0a4', 0, -2, 7, 0, 5.5);
      C(g, '#f0d0a4', 0, 14, 7, 0);
      C(g, E, -6, -9, 2, 0);
      C(g, E, 6, -9, 2, 0);
      C(g, E, 0, -4, 2.4, 0);
    },
    cup: g => {
      C(g, null, 17, 0, 7, 4);
      P(g, '#8cc6ea', 'M-19 -12H15Q15 17 -2 17Q-19 17 -19 -12Z');
      C(g, '#a8683f', -2, -12, 17, 2.6, 5);
      P(g, null, 'M-8 -22q-4 -4 0 -7M3 -22q4 -4 0 -7', 2.4);
      C(g, '#ffffff', -9, 1, 3, 0, 5);
    },
    umbrella: g => {
      P(g, null, 'M0 -20V15q0 8 7 8q6 0 6 -6', 4);
      P(g, '#7fb2e8', 'M-24 1Q-20 -21 0 -21Q20 -21 24 1Q18 -4 12 1Q6 -4 0 1Q-6 -4 -12 1Q-18 -4 -24 1Z');
      P(g, '#fbd25c', 'M-8 -1Q-8 -14 0 -21Q8 -14 8 -1Q4 -3 0 1Q-4 -3 -8 -1Z', 2);
    },
    book: g => {
      g.rotate(-0.2);
      P(g, '#fff6df', 'M-15 -17H18V20H-15Z');
      P(g, '#e5614e', 'M-18 -20H14V16H-18Z');
      P(g, null, 'M-12 -20V16', 2);
      C(g, '#fbd25c', 2, -4, 6, 2);
    },
    boot: g => {
      P(g, '#a8683f', 'M-13 -22H6V2Q21 4 21 14V19H-13Z');
      P(g, '#6f4128', 'M-14 16H22V23H-14Z');
      P(g, '#e0a877', 'M-15 -23H8V-14H-15Z');
      P(g, null, 'M-1 -7h6M-1 0h6', 2.2);
    },
    hat: g => {
      C(g, '#e9c27a', 0, 11, 25, 2.6, 8);
      P(g, '#f5d695', 'M-15 9Q-16 -18 0 -18Q16 -18 15 9Q0 15 -15 9Z');
      P(g, '#e5614e', 'M-15.500 2Q0 8 15.500 2V9Q0 15 -15.500 9Z'.replace(/500/g, '5'));
    },
    key: g => {
      C(g, '#fbc447', -9, -9, 12);
      C(g, '#fffaf0', -11, -11, 4.5);
      P(g, '#fbc447', 'M-2 3L4 -3L22 15V22H15V17H10V12H6Z');
    },
    camera: g => {
      P(g, '#7a8aa8', 'M-10 -17H6L9 -11H-13Z');
      P(g, '#9db1cf', 'M-23 -11H23V17H-23Z');
      C(g, '#e8eef6', 0, 3, 12);
      C(g, '#5b7ca8', 0, 3, 7, 2);
      C(g, '#fff', -2.5, 0, 2.2, 0);
      C(g, '#e5614e', 17, -5, 2.6, 0);
    },
    clock: g => {
      P(g, null, 'M-12 18L-17 24M12 18L17 24', 5);
      C(g, '#7fd8b1', -13, -17, 7);
      C(g, '#7fd8b1', 13, -17, 7);
      C(g, '#7fd8b1', 0, 2, 20);
      C(g, '#fffaf0', 0, 2, 14, 2);
      P(g, null, 'M0 -6V2L7 6', 3);
    },
    ball: g => {
      C(g, '#fffaf0', 0, 0, 22);
      P(g, '#e5614e', 'M0 0L-13 -18A22 22 0 0113 -18Z', 2);
      P(g, '#6fb7ea', 'M0 0L22 2A22 22 0 0110 20Z', 2);
      P(g, '#fbd25c', 'M0 0L-22 2A22 22 0 00-10 20Z', 2);
      C(g, '#fffaf0', 0, 0, 4, 2);
    },
    mitten: g => {
      P(g, '#a996e6', 'M-12 12V-8Q-12 -22 1 -22Q13 -22 13 -7V0Q22 -10 24 -2Q24 6 13 12Z');
      P(g, '#fffaf0', 'M-15 11H16V22H-15Z');
      C(g, '#fffaf0', 0, -6, 4, 0);
    }
  };
})();
