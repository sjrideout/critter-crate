// Snack Snapper. You are Nimbus: tap beside the board and he sneezes across it from there.
// Gusts undo bows, spin pinwheels and blow the snack along. Boards stop them. Mushrooms bounce the snack.
import { rng } from './rules';
import { Sound } from './sound';
import { Sky } from './sky';
import { Modes, Flat, type G2 } from './play2d';
import { App } from './app';
import { SNACK, SnackSim, reach, type Side, type SnackDef, type Spot } from './snacksim';
import { SNACK_LEVELS } from './snacklevels';

type Aim = { way: Side; y: number };
type Curve = Spot[];
// A cut piece of rope, falling: each point also remembers where it was a step ago.
interface Loose {
  p: { x: number; y: number; ox: number; oy: number }[];
  pin: boolean;
  t: number;
  len?: number;
}
export const Snapper = {
  id: 'snack' as const,
  name: 'Snack Snapper',
  theme: 'petals',
  level: 0,
  def: null! as SnackDef,
  sim: null! as SnackSim,
  eater: 0,
  told: false, // it has offered help
  lost: false, // following Show me, but did something else
  demo: false, // Show me is on
  over: false,
  acc: 0,
  at: 0, // the next step of the plan, and the time since the one before
  since: 0,
  eaten: 0,
  path: [] as Curve, // the way the snack goes when the plan is followed
  bubble: null! as [x: number, y: number, way: number],
  loose: [] as Loose[],
  spin: [] as number[],
  boing: [] as number[],
  winds: [] as { way: Side; y: number; x: number; end: number; t: number }[], // gusts as drawn
  nim: { way: 1 as Side, y: 300, x: -60, out: 0, ah: 0, choo: 0 }, // Nimbus: where he is, how far he has breathed in, and the sneeze
  aim: null as Aim | null, // where he will sneeze when the finger lifts
  ghost: null as Aim | null, // the same under a mouse that is not pressed
  brolly: 0, // how far the umbrella is open
  k: 1, // the size of the stage and where it sits
  ox: 0,
  oy: 0,
  open(level: number) {
    this.def = SNACK_LEVELS[level % SNACK_LEVELS.length];
    this.eater = App.found(level);
    this.demo = false;
    this.told = false;
    this.makePath();
    this.reset();
    const d = this.def;
    const parts = (
      [
        ['sneeze', true, 'Psst, it’s Nimbus! Tap the left or right side, and I’ll sneeze across from there.'],
        ['board', d.boards.length, 'Boards stop a sneeze. The snack can rest on them.'],
        ['bounce', d.mush.length, 'Mushrooms bounce the snack.'],
        ['wheel', d.wheels.length, 'Sneeze on a pinwheel and it blows the snack up.']
      ] as [string, unknown, string][]
    ).filter(q => q[1] && !App.S.taught.includes(q[0]));
    if (parts.length) App.teach(parts[0][0], parts[0][2], true);
    else if (level < 1) App.say('Tap the left or right side to sneeze from there.', 6500);
    else if (level === 2) App.say('One sneeze undoes every bow in its row.', 6500);
  },
  reset() {
    this.sim = new SnackSim(this.def);
    this.acc = 0;
    this.over = false;
    this.loose = [];
    this.winds = [];
    this.aim = this.ghost = null;
    this.brolly = 0;
    this.lost = false;
    this.spin = this.def.wheels.map(() => 0);
    this.boing = this.def.mush.map(() => 0);
    this.eaten = 0;
    this.at = 0;
    this.since = 0;
    this.hud();
  },
  hud() {
    const n = this.sim.sneezes,
      par = this.def.par;
    App.hud({
      level: this.level,
      info: 'Sneezes ' + n + '/' + par,
      bar: null,
      goals: [],
      buttons: [
        [
          'Restart',
          () => {
            Sound.undo();
            this.reset();
          },
          false
        ],
        [
          'Show me',
          () => {
            this.demo = !this.demo;
            if (this.demo) this.reset();
            App.say(this.demo ? 'Tap the red badge. It fills up as the moment comes.' : '', 4500);
          },
          false
        ]
      ]
    });
  },
  fit() {
    const { L, R, top, bottom } = Flat,
      W = R - L,
      h = bottom - top;
    this.k = Math.min((W - 8) / SNACK.W, h / SNACK.H);
    this.ox = L + (W - SNACK.W * this.k) / 2;
    this.oy = top + (h - SNACK.H * this.k) / 2;
  },
  makePath() {
    const s = new SnackSim(this.def),
      q = this.def.plan;
    let i = 0,
      n = 0;
    this.path = [];
    while (!s.fed && s.t < 16) {
      if (i < q.length && q[i][0] <= s.t) s.sneeze(q[i][1], q[i++][2]);
      s.step();
      if (n++ % 7 === 0 && s.t > q[0][0]) this.path.push([s.x, s.y]);
    }
    const c = this.def.crit,
      spots = [
        [1, 74, 486],
        [-1, 74, 486],
        [1, 80, 520],
        [-1, 80, 520]
      ]
        .map(([w, dx, y]): [number, number, number] => [Math.max(50, Math.min(310, c[0] + w * dx)), y, w])
        .filter(q => Math.abs(q[0] - c[0]) > 62),
      things = [...this.path, ...this.def.mush, ...this.def.wheels, ...this.def.boards.map(([x, y, w, h]): Spot => [x + w / 2, y + h / 2])];
    this.bubble = spots
      .map((q): [number, [number, number, number]] => [Math.min(...things.map(p => Math.hypot(p[0] - q[0], p[1] - q[1]))), q])
      .sort((a, b) => b[0] - a[0])[0][1];
  },
  world(x: number, y: number): Spot {
    return [(x - this.ox) / this.k, (y - this.oy) / this.k];
  },
  ropePts(r: { x: number; y: number; len: number }, x: number, y: number) {
    const d = Math.hypot(x - r.x, y - r.y),
      sag = d < r.len ? Math.sqrt(r.len * r.len - d * d) * 0.55 : 0,
      out: Curve = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      out.push([r.x + (x - r.x) * t, r.y + (y - r.y) * t + Math.sin(t * Math.PI) * sag]);
    }
    return out;
  },
  // The nearer side and the finger's height. Near the middle he stays on the side he is on.
  at2(x: number, y: number): Aim {
    const [a, b] = this.world(x, y),
      now = this.aim?.way ?? this.nim.way;
    return { way: a < 160 ? 1 : a > 200 ? -1 : now, y: Math.max(40, Math.min(545, b)) };
  },
  down(x: number, y: number) {
    if (this.over) return;
    this.ghost = null;
    this.aim = this.at2(x, y);
  },
  move(x: number, y: number) {
    if (this.aim && !this.over) this.aim = this.at2(x, y);
  },
  hover(x: number, y: number) {
    this.ghost = this.over ? null : this.at2(x, y);
  },
  up(x: number, y: number) {
    if (!this.aim || this.over) return;
    const { way, y: row } = this.at2(x, y),
      s = this.sim;
    this.aim = null;
    s.sneeze(way, row);
    this.did(way, row);
    Object.assign(this.nim, { way, y: row, x: way > 0 ? 34 : 326, out: 1, ah: 0, choo: 1 });
    this.winds.push({ way, y: row, x: way > 0 ? 50 : 310, end: reach(this.def, way, row), t: 0 });
    Sound.achoo();
    App.buzz(14);
    this.hud();
    if (s.sneezes === this.def.par + 4 && !this.told) {
      this.told = true;
      App.say('Want fewer sneezes? Tap Restart, or Show me for a way.', 5000);
    }
  },
  cancel() {
    this.aim = null;
  },
  // A bow came undone: its string falls.
  undo(i: number) {
    const r = this.sim.ropes[i],
      pts = this.ropePts(r, this.sim.x, this.sim.y);
    Sound.cut();
    Flat.burst(this.ox + r.x * this.k, this.oy + r.y * this.k, 'star', 6, 130);
    this.loose.push({ p: pts.reverse().map(q => ({ x: q[0], y: q[1], ox: q[0], oy: q[1] })), pin: false, t: 0 });
  },
  // Keeps the place in the plan, so Show me can point at the next step and when to do it.
  did(way: Side, y: number) {
    const p = this.def.plan[this.at];
    if (p && p[1] === way && Math.abs(p[2] - y) < 26) this.at++;
    else if (this.demo) {
      this.lost = true;
      App.say('That was a different sneeze. Tap Restart to follow along.', 5000);
    }
    this.since = 0;
  },
  rope(g: G2, pts: Curve, a = 1) {
    // a thin string with little paper flags
    g.globalAlpha = a;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(([x, y]) => g.lineTo(x, y));
    g.lineWidth = 6;
    g.strokeStyle = '#7d4d3d';
    g.stroke();
    g.lineWidth = 2.8;
    g.strokeStyle = '#fff3dc';
    g.stroke();
    let left = 30,
      n = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1],
        [bx, by] = pts[i],
        d = Math.hypot(bx - ax, by - ay) || 1;
      while (left < d) {
        const x = ax + ((bx - ax) * left) / d,
          y = ay + ((by - ay) * left) / d;
        g.beginPath();
        g.moveTo(x, y - 7);
        g.lineTo(x + 17 + Math.sin(Flat.t * 3 + n) * 1.5, y + 1);
        g.lineTo(x, y + 8);
        g.closePath();
        g.fillStyle = ['#f79ab9', '#ffd76b', '#8fd6a8', '#b9a4ec'][n++ % 4];
        g.fill();
        g.lineWidth = 2;
        g.strokeStyle = '#7d4d3d';
        g.stroke();
        left += 30;
      }
      left -= d;
    }
    g.globalAlpha = 1;
  },
  // A ribbon bow on a wooden peg. lit: the sneeze being aimed would undo it.
  bow(g: G2, x: number, y: number, tied: boolean, lit: boolean) {
    g.lineWidth = 3;
    g.strokeStyle = '#8a5a48';
    g.fillStyle = '#dcae7e';
    g.beginPath();
    g.arc(x, y, 11, 0, 7);
    g.fill();
    g.stroke();
    if (!tied) return;
    g.save();
    g.translate(x, y);
    const z = lit ? 1.15 + Math.sin(Flat.t * 9) * 0.07 : 1;
    g.scale(z, z);
    g.rotate(Math.sin(Flat.t * 2 + x) * 0.06);
    if (lit) {
      g.fillStyle = '#fff6b5aa';
      g.beginPath();
      g.arc(0, 2, 34, 0, 7);
      g.fill();
    }
    g.strokeStyle = '#a13c58';
    g.lineWidth = 2.6;
    g.fillStyle = '#f4708f';
    for (const w of [-1, 1]) {
      g.beginPath();
      g.moveTo(0, 2);
      g.lineTo(w * 15, 24);
      g.lineTo(w * 8, 23);
      g.lineTo(w * 4, 28);
      g.closePath();
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(w * 10, -20, w * 29, -16, w * 27, 0);
      g.bezierCurveTo(w * 28, 14, w * 10, 15, 0, 0);
      g.fillStyle = '#ff8fa9';
      g.fill();
      g.stroke();
    }
    g.beginPath();
    g.ellipse(0, 0, 7.5, 8.5, 0, 0, 7);
    g.fillStyle = '#ffd1dc';
    g.fill();
    g.stroke();
    g.restore();
  },
  // The paper umbrella over the snack. o: 0 shut, 1 open.
  umbrella(g: G2, o: number) {
    const w = 47 * o,
      top = -88,
      rim = -62 + (1 - o) * 14;
    g.lineWidth = 3.5;
    g.strokeStyle = '#8a5a48';
    g.beginPath();
    g.moveTo(0, -36);
    g.lineTo(0, top - 5);
    g.stroke();
    ['#f79ab9', '#fff3dc', '#8fcff0', '#fff3dc', '#f79ab9'].forEach((c, i) => {
      const a = -w + (i * w * 2) / 5,
        b = -w + ((i + 1) * w * 2) / 5;
      g.beginPath();
      g.moveTo(0, top);
      g.quadraticCurveTo(a * 0.86, top + 3, a, rim);
      g.quadraticCurveTo((a + b) / 2, rim - 7, b, rim);
      g.quadraticCurveTo(b * 0.86, top + 3, 0, top);
      g.fillStyle = c;
      g.fill();
      g.lineWidth = 2.2;
      g.strokeStyle = '#7d4d3d';
      g.stroke();
    });
  },
  // The snack under its umbrella, for the picture on the game's card.
  snack(g: G2, x: number, y: number, s: number) {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    g.rotate(0.14);
    this.umbrella(g, 1);
    g.drawImage(this.bun(), -37, -49, 74, 84.6);
    g.restore();
  },
  wheel(g: G2, x: number, y: number, r: number, on: boolean, lit: boolean) {
    g.lineWidth = 5;
    g.strokeStyle = '#8a5a48';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x, SNACK.FLOOR + 4);
    g.stroke();
    if (lit) {
      g.fillStyle = '#fff6b5aa';
      g.beginPath();
      g.arc(x, y, 34, 0, 7);
      g.fill();
    }
    g.save();
    g.translate(x, y);
    g.rotate(r);
    g.lineWidth = 2.4;
    g.strokeStyle = '#7d4d3d';
    for (let j = 0; j < 4; j++) {
      g.rotate(Math.PI / 2);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -25);
      g.quadraticCurveTo(19, -21, 17, -6);
      g.closePath();
      g.fillStyle = ['#ffd76b', '#f79ab9', '#8fd6a8', '#8fcff0'][j];
      g.fill();
      g.stroke();
    }
    g.beginPath();
    g.arc(0, 0, 5, 0, 7);
    g.fillStyle = '#fff3dc';
    g.fill();
    g.stroke();
    g.restore();
    // the wind it makes, going up
    if (on)
      for (let j = 0; j < 6; j++) {
        const u = (Flat.t * 1.1 + j / 6) % 1,
          a = x + Math.sin(j * 2.4) * 26;
        g.globalAlpha = Math.sin(u * Math.PI) * 0.85;
        g.lineWidth = 4;
        g.strokeStyle = '#ffffff';
        g.beginPath();
        g.moveTo(a, y - 30 - u * (SNACK.LIFT - 40));
        g.quadraticCurveTo(a + 7, y - 42 - u * (SNACK.LIFT - 40), a, y - 56 - u * (SNACK.LIFT - 40));
        g.stroke();
        g.globalAlpha = 1;
      }
  },
  // Nimbus peeks in from the edge. He breathes in while you aim, and lurches when he sneezes.
  nimbus(g: G2, dt: number) {
    const n = this.nim,
      a = this.aim || this.ghost,
      show = a || n.choo > 0;
    n.choo = Math.max(0, n.choo - dt * 1.6);
    if (a && a.way !== n.way && n.out > 0.25)
      n.out = Math.max(0, n.out - dt * 9); // slips out before he comes in on the other side
    else {
      if (a) {
        if (n.out <= 0.25) n.y = a.y;
        n.way = a.way;
        n.y += (a.y - n.y) * Math.min(1, dt * 18);
      }
      n.out += ((show ? 1 : 0.62) - n.out) * Math.min(1, dt * 12);
    }
    n.ah += ((this.aim ? 1 : 0) - n.ah) * Math.min(1, dt * 7);
    const z = 1 + n.ah * 0.2 - Math.sin(n.choo * Math.PI) * 0.12,
      x = n.way > 0 ? -44 + n.out * 78 : 404 - n.out * 78,
      bob = App.calm ? 0 : Math.sin(Flat.t * 2) * 3;
    n.x = x;
    g.save();
    g.translate(x + n.way * Math.sin(n.choo * n.choo * Math.PI) * 12, n.y + bob);
    g.rotate(n.way * (Math.sin(n.choo * Math.PI) * 0.3 - n.ah * 0.16));
    g.scale(z, z);
    g.drawImage(App.body(24), -54, -54, 108, 108);
    g.restore();
  },
  // Where the sneeze being aimed will go.
  ray(g: G2, a: Aim, soft: boolean) {
    const end = reach(this.def, a.way, a.y),
      from = a.way > 0 ? 82 : 278;
    if ((end - from) * a.way < 4) return;
    g.save();
    g.globalAlpha = soft ? 0.45 : 1;
    g.fillStyle = '#ffffff3d';
    g.beginPath();
    g.roundRect(Math.min(from, end), a.y - SNACK.BOW, Math.abs(end - from), SNACK.BOW * 2, 14);
    g.fill();
    g.setLineDash([3, 13]);
    g.lineDashOffset = -Flat.t * 50;
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.strokeStyle = '#ffffff';
    g.beginPath();
    g.moveTo(from, a.y);
    g.lineTo(end, a.y);
    g.stroke();
    g.restore();
  },
  // Gusts on their way across: three curls of wind and a few puffs.
  gusts(g: G2, dt: number) {
    for (const w of this.winds) {
      w.t += dt;
      const go = SNACK.GUST * SNACK.PACE * w.t,
        len = Math.abs(w.end - w.x),
        head = Math.min(len, go),
        tail = Math.max(0, go - 120),
        fade = Math.max(0, 1 - Math.max(0, go - len) / 130);
      if (fade <= 0 || tail >= len) continue;
      g.save();
      g.translate(w.x, w.y);
      g.scale(w.way, 1);
      g.globalAlpha = fade;
      g.lineCap = 'round';
      g.strokeStyle = '#ffffff';
      for (const [dy, a, wide] of [
        [-15, 0.8, 5],
        [0, 1, 7],
        [15, 0.7, 5]
      ]) {
        g.lineWidth = wide;
        g.beginPath();
        for (let x = tail + (1 - a) * 40; x <= head * (0.9 + a * 0.1); x += 6) g.lineTo(x, dy + Math.sin(x * 0.045 + dy) * 4);
        g.stroke();
      }
      g.fillStyle = '#ffffff';
      for (const [dx, dy, r] of [
        [0, 0, 15],
        [-14, -12, 11],
        [-13, 12, 11]
      ]) {
        g.beginPath();
        g.arc(Math.max(0, head + dx), dy, r, 0, 7);
        g.fill();
      }
      g.restore();
    }
    this.winds = this.winds.filter(w => w.t < 1.6);
  },
  bun() {
    return Flat.sprite(
      'bun',
      84,
      96,
      g => {
        // a glossy rainbow bun with a curl of cream
        g.translate(42, 56);
        const R = 33,
          ink = '#7a4636',
          ball = () => {
            g.beginPath();
            g.ellipse(0, 0, R, R * 0.95, 0, 0, 7);
          };
        let q = g.createRadialGradient(-11, -13, 3, 0, 2, R * 1.12);
        q.addColorStop(0, '#ffe2a8');
        q.addColorStop(0.6, '#f4bd74');
        q.addColorStop(1, '#d98f4e');
        ball();
        g.fillStyle = q;
        g.fill();
        g.save();
        ball();
        g.clip();
        for (const [c, e, y] of [
          ['#f7a0c0', '#dd7ba3', -25],
          ['#9fe0da', '#6cbfbb', -10],
          ['#f7a0c0', '#dd7ba3', 17],
          ['#9fe0da', '#6cbfbb', 32]
        ] as [string, string, number][]) {
          const band = () => {
            g.beginPath();
            g.moveTo(-40, y + 13);
            g.bezierCurveTo(-14, y + 17, 12, y + 5, 40, y - 17);
          };
          band();
          g.lineWidth = 13;
          g.strokeStyle = e;
          g.stroke();
          g.translate(0, -1.4);
          band();
          g.lineWidth = 10.5;
          g.strokeStyle = c;
          g.stroke();
          g.translate(0, -2.6);
          band();
          g.lineWidth = 2.6;
          g.strokeStyle = '#ffffff8c';
          g.stroke();
          g.translate(0, 4);
        }
        q = g.createRadialGradient(-6, -8, R * 0.55, 0, 0, R * 1.05);
        q.addColorStop(0, '#8a3f2a00');
        q.addColorStop(1, '#8a3f2a66');
        g.fillStyle = q;
        g.fillRect(-40, -40, 80, 80);
        const S = rng(4);
        for (let i = 0; i < 12; i++) {
          const a = S() * 6.28,
            d = 12 + S() * 17;
          g.fillStyle = ['#fff', '#ffe27a', '#ff9db9'][i % 3];
          g.beginPath();
          g.arc(Math.cos(a) * d, Math.sin(a) * d - 2, 1.1, 0, 7);
          g.fill();
        }
        g.fillStyle = '#ffffffa8';
        g.beginPath();
        g.ellipse(-17, -14, 6.5, 3.6, -0.7, 0, 7);
        g.fill();
        g.restore();
        ball();
        g.lineWidth = 3;
        g.strokeStyle = ink;
        g.stroke();
        q = g.createLinearGradient(0, -54, 0, -24);
        q.addColorStop(0, '#ffffff');
        q.addColorStop(1, '#f3dccb');
        g.fillStyle = q;
        g.beginPath();
        g.moveTo(-17, -27);
        g.bezierCurveTo(-22, -39, -9, -42, -8, -41);
        g.bezierCurveTo(-9, -50, 2, -47, 6, -55);
        g.bezierCurveTo(11, -48, 6, -43, 9, -41);
        g.bezierCurveTo(19, -41, 21, -31, 16, -27);
        g.bezierCurveTo(8, -22, -8, -22, -17, -27);
        g.fill();
        g.lineWidth = 2.6;
        g.stroke();
        g.lineWidth = 1.8;
        g.strokeStyle = '#d9b7a4';
        g.beginPath();
        g.moveTo(-10, -32);
        g.quadraticCurveTo(0, -30, 9, -37);
        g.moveTo(-3, -41);
        g.quadraticCurveTo(3, -40, 5, -45);
        g.stroke();
        for (const x of [-11, 11]) {
          g.fillStyle = '#4a2720';
          g.beginPath();
          g.ellipse(x, 2, 4.2, 5.4, 0, 0, 7);
          g.fill();
          g.fillStyle = '#fff';
          g.beginPath();
          g.arc(x - 1.3, -0.2, 1.7, 0, 7);
          g.arc(x + 1.4, 4, 0.8, 0, 7);
          g.fill();
        }
        g.strokeStyle = '#4a2720';
        g.lineWidth = 2.2;
        g.beginPath();
        g.arc(-3, 8, 3, 0.1, Math.PI);
        g.stroke();
        g.beginPath();
        g.arc(3, 8, 3, 0, Math.PI - 0.1);
        g.stroke();
        g.fillStyle = '#ff8f9db8';
        for (const x of [-19, 19]) {
          g.beginPath();
          g.ellipse(x, 9.5, 5, 3.2, 0, 0, 7);
          g.fill();
        }
      },
      1.3
    );
  },
  plank(g: G2, x: number, y: number, w: number, h: number) {
    const q = g.createLinearGradient(x, 0, x + w, 0);
    q.addColorStop(0, '#edc592');
    q.addColorStop(1, '#d09c67');
    g.beginPath();
    g.roundRect(x, y, w, h, 7);
    g.fillStyle = q;
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = '#7d4d3d';
    g.stroke();
    g.strokeStyle = '#b9834f';
    g.lineWidth = 1.3;
    g.beginPath();
    if (h > w)
      for (const t of [0.32, 0.66]) {
        g.moveTo(x + w * t, y + 6);
        g.quadraticCurveTo(x + w * t + 3, y + h / 2, x + w * t, y + h - 6);
      }
    g.stroke();
    g.fillStyle = '#8d6248';
    if (h > w)
      for (const t of [0.17, 0.83]) {
        g.beginPath();
        g.arc(x + w / 2, y + h * t, 3.4, 0, 7);
        g.fill();
      }
  },
  // The stage: a shallow box with walls, a soft floor and little clouds on the back wall.
  stage() {
    return Flat.sprite('snackstage', 360, 620, g => {
      const fade = (c: string[], y0 = 0, y1 = 620) => {
        const q = g.createLinearGradient(0, y0, 0, y1);
        c.forEach((v, i) => q.addColorStop(i / (c.length - 1), v));
        return q;
      };
      g.beginPath();
      g.roundRect(5, 3, 350, 614, 26);
      g.save();
      g.clip();
      g.fillStyle = fade(['#86bfe3', '#a6d3e6', '#b5dcc0', '#8fd0a4']);
      g.fillRect(0, 0, 360, 620);
      const T = 18,
        X = 25,
        B = 566;
      g.beginPath();
      g.moveTo(0, 620);
      g.lineTo(X, B);
      g.lineTo(360 - X, B);
      g.lineTo(360, 620);
      g.fillStyle = fade(['#93d49a', '#b4e3a8'], B);
      g.fill();
      let q = g.createLinearGradient(0, 0, X, 0);
      q.addColorStop(0, '#2f5a7a00');
      q.addColorStop(1, '#2f5a7a24');
      g.fillStyle = q;
      g.fillRect(0, 0, X, B);
      q = g.createLinearGradient(360, 0, 360 - X, 0);
      q.addColorStop(0, '#2f5a7a00');
      q.addColorStop(1, '#2f5a7a24');
      g.fillStyle = q;
      g.fillRect(360 - X, 0, X, B);
      g.beginPath();
      g.roundRect(X, T, 360 - 2 * X, B - T, [16, 16, 5, 5]);
      g.fillStyle = fade(['#a6daf5', '#c3e7f7', '#dff2f2', '#f3f6dc', '#d3efcb'], T, B);
      g.fill();
      g.clip();
      q = g.createLinearGradient(0, T, 0, T + 46);
      q.addColorStop(0, '#2f5a7a2e');
      q.addColorStop(1, '#2f5a7a00');
      g.fillStyle = q;
      g.fillRect(0, T, 360, 46);
      q = g.createLinearGradient(0, B - 40, 0, B);
      q.addColorStop(0, '#2f7a6500');
      q.addColorStop(1, '#2f7a6526');
      g.fillStyle = q;
      g.fillRect(0, B - 40, 360, 40);
      g.restore();
      g.lineWidth = 5;
      g.strokeStyle = '#fdf3df';
      g.beginPath();
      g.roundRect(5, 3, 350, 614, 26);
      g.stroke();
    });
  },
  cushion() {
    return Flat.sprite('cushion', 170, 62, g => {
      // a patchwork pillow with stitches
      g.translate(85, 30);
      const ink = '#8a5a48',
        shape = () => {
          g.beginPath();
          g.moveTo(-74, -8);
          g.bezierCurveTo(-80, -20, -66, -20, -58, -17);
          g.quadraticCurveTo(0, -25, 58, -17);
          g.bezierCurveTo(66, -20, 80, -20, 74, -8);
          g.quadraticCurveTo(70, 4, 78, 15);
          g.bezierCurveTo(82, 26, 68, 26, 58, 22);
          g.quadraticCurveTo(0, 30, -58, 22);
          g.bezierCurveTo(-68, 26, -82, 26, -78, 15);
          g.quadraticCurveTo(-70, 4, -74, -8);
          g.closePath();
        };
      g.fillStyle = '#4a7a6a30';
      g.beginPath();
      g.ellipse(0, 24, 80, 8, 0, 0, 7);
      g.fill();
      g.save();
      shape();
      g.clip();
      ['#f9bcc8', '#bfe0f3', '#fde6a8', '#d0c0f2', '#c3ebcc'].forEach((c, i) => {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(-84 + i * 33.6, -30);
        g.lineTo(-84 + (i + 1) * 33.6, -30);
        g.lineTo(-84 + (i + 1) * 33.6, 32);
        g.lineTo(-84 + i * 33.6, 32);
        g.fill();
        const q = g.createLinearGradient(-84 + i * 33.6, 0, -84 + (i + 1) * 33.6, 0);
        q.addColorStop(0, '#7a4a5a30');
        q.addColorStop(0.3, '#ffffff30');
        q.addColorStop(0.7, '#ffffff10');
        q.addColorStop(1, '#7a4a5a30');
        g.fillStyle = q;
        g.fillRect(-84 + i * 33.6, -30, 33.6, 62);
      });
      let q = g.createLinearGradient(0, -22, 0, 28);
      q.addColorStop(0, '#ffffff66');
      q.addColorStop(0.45, '#ffffff00');
      q.addColorStop(1, '#6a3a4a3d');
      g.fillStyle = q;
      g.fillRect(-85, -30, 170, 62);
      g.setLineDash([4, 3.5]);
      g.lineWidth = 1.7;
      g.strokeStyle = '#ffffffd0';
      for (let i = 1; i < 5; i++) {
        g.beginPath();
        g.moveTo(-84 + i * 33.6, -24);
        g.quadraticCurveTo(-84 + i * 33.6 + (i - 2.5) * 3, 2, -84 + i * 33.6, 28);
        g.stroke();
      }
      g.setLineDash([]);
      g.restore();
      shape();
      g.lineWidth = 3;
      g.strokeStyle = ink;
      g.stroke();
    });
  },
  // A pointing glove. The fingertip is at (0, 0).
  hand(g: G2, x: number, y: number, s = 1, tilt = -0.35) {
    g.save();
    g.translate(x, y);
    g.rotate(tilt);
    g.scale(s, s);
    g.beginPath();
    g.moveTo(-4.5, 5);
    g.arc(0, 4.5, 4.5, Math.PI, 0);
    g.lineTo(4.5, 17);
    g.bezierCurveTo(8, 14, 12, 15, 12.5, 18);
    g.bezierCurveTo(16, 16.5, 19, 18, 19, 21);
    g.bezierCurveTo(23, 21, 24, 23, 24, 26);
    g.bezierCurveTo(24, 36, 20, 42, 10, 42);
    g.bezierCurveTo(0, 42, -4, 38, -7, 32);
    g.lineTo(-12, 24);
    g.bezierCurveTo(-14, 20, -9, 17, -6.5, 20);
    g.lineTo(-4.5, 23);
    g.closePath();
    g.lineWidth = 3;
    g.lineJoin = 'round';
    g.strokeStyle = '#7d4d3d';
    g.stroke();
    g.fillStyle = '#fffaf0';
    g.fill();
    g.restore();
  },
  // Shows the sneezes of the plan: a badge for each, and for the next one a tapping hand and a ring that fills until it is time.
  hints(g: G2) {
    const plan = this.def.plan;
    for (let n = Math.min(plan.length, this.at + 2) - 1; n >= this.at; n--) {
      const [t, way, y] = plan[n],
        x = way > 0 ? 62 : 298,
        now = n === this.at,
        wait = n ? t - plan[n - 1][0] : 0,
        full = !wait ? 1 : Math.min(1, this.since / wait),
        go = now && full >= 0.93;
      if (now) this.ray(g, { way, y }, !go);
      g.globalAlpha = now ? 1 : 0.5;
      g.beginPath();
      g.arc(x, y, go ? 19 + Math.sin(Flat.t * 8) * 1.5 : 17, 0, 7);
      g.fillStyle = now ? '#e9644b' : '#a5705a';
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = '#ffffff';
      if (now && wait) {
        g.globalAlpha = 0.35;
        g.stroke();
        g.globalAlpha = 1;
        g.beginPath();
        g.arc(x, y, 19, -Math.PI / 2, -Math.PI / 2 + full * 6.283);
      }
      g.stroke();
      g.fillStyle = '#fff';
      g.font = '700 18px Fredoka, sans-serif';
      g.textAlign = 'center';
      g.fillText(String(n + 1), x, y + 6);
      g.globalAlpha = 1;
      if (go) this.hand(g, x + 6, y + 10 + Math.abs(Math.sin(Flat.t * 5)) * 8, 1);
    }
  },
  frame(g: G2, dt: number) {
    const s = this.sim,
      d = this.def;
    if (!this.over) {
      this.acc += Math.min(dt, 0.05) * SNACK.PACE;
      if (this.at) this.since += dt * SNACK.PACE;
      while (this.acc > SNACK.STEP && !s.fed) {
        this.acc -= SNACK.STEP;
        s.step();
        if (s.boing >= 0) {
          this.boing[s.boing] = 1;
          s.boing = -1;
          Sound.boing();
          App.buzz(15);
        }
        for (const i of s.undone.splice(0)) this.undo(i);
      }
      if (s.fed) this.finish();
    }
    g.save();
    g.translate(this.ox, this.oy);
    g.scale(this.k, this.k);
    g.drawImage(this.stage(), 0, 0, 360, 620);
    g.save();
    g.beginPath();
    g.rect(25, 18, 310, 548);
    g.clip();
    g.globalAlpha = 0.75;
    for (const [x, y, z, v] of [
      [60, 120, 0.36, 5],
      [250, 235, 0.42, 7],
      [120, 400, 0.36, 4],
      [290, 480, 0.32, 6]
    ]) {
      const c = Flat.sprite('puffcloud', 240, 110, Sky.art.cloud[2]);
      g.drawImage(c, ((x + Flat.t * v + 120) % 480) - 120, y, 240 * z, 110 * z);
    }
    g.globalAlpha = 1;
    g.restore();
    if (this.demo && !this.lost) {
      g.setLineDash([9, 9]);
      g.lineWidth = 4;
      g.strokeStyle = '#b98a6acc';
      g.beginPath();
      this.path.forEach(p => g.lineTo(p[0], p[1]));
      g.stroke();
      g.setLineDash([]);
    }
    const aim = this.aim || this.ghost,
      end = aim ? reach(d, aim.way, aim.y) : 0,
      caught = (x: number, y: number) => !!aim && Math.abs(y - aim.y) < SNACK.BOW && (end - x) * aim.way > 0;
    d.wheels.forEach(([x, y], i) => {
      const on = s.wheels[i] > 0;
      this.spin[i] += dt * (on ? 16 : 0.5);
      this.wheel(g, x, y, this.spin[i], on, caught(x, y));
    });
    for (const [x, y, w, h] of d.boards) this.plank(g, x, y, w, h);
    d.mush.forEach(([x, y], i) => {
      this.boing[i] = Math.max(0, this.boing[i] - dt * 2.4);
      const b = this.boing[i],
        z = 1 + Math.sin(b * 20) * b * 0.22;
      g.lineWidth = 3;
      g.strokeStyle = '#7d8894';
      g.beginPath();
      for (let j = 0; j <= 20; j++) g.lineTo(x + Math.sin(j * 1.6) * 9, y + 14 + j * 1.6);
      g.stroke();
      g.beginPath();
      g.roundRect(x - 24, y + 45, 48, 11, 5);
      g.fillStyle = '#dcae7e';
      g.fill();
      g.strokeStyle = '#8a5a48';
      g.stroke();
      g.save();
      g.translate(x, y);
      g.scale(z, 2 - z);
      g.beginPath();
      g.arc(0, 0, 27, Math.PI, 0);
      g.quadraticCurveTo(27, 17, 0, 17);
      g.quadraticCurveTo(-27, 17, -27, 0);
      g.fillStyle = '#f0785e';
      g.fill();
      g.stroke();
      g.fillStyle = '#fff3e2';
      for (const [a, c, r] of [
        [-11, -10, 6],
        [9, -14, 5],
        [14, 1, 4],
        [-3, 4, 4.5]
      ]) {
        g.beginPath();
        g.arc(a, c, r, 0, 7);
        g.fill();
      }
      g.restore();
    });
    const cr = d.crit,
      im = App.body(this.eater, true),
      hungry = s.fed ? 0 : Math.max(0, 1 - Math.hypot(s.x - cr[0], s.y - cr[1]) / 260),
      eat = this.eaten,
      hopY = Math.abs(Math.sin(Flat.t * (3 + hungry * 6))) * (2 + hungry * 7) + (eat ? Math.abs(Math.sin(eat * 12)) * 12 : 0);
    g.drawImage(this.cushion(), Math.max(92, Math.min(268, cr[0])) - 80, 556, 160, 58);
    g.drawImage(im, cr[0] - 74, 452 - hopY, 148, 148);
    if (!s.fed) {
      const [bx, by, w] = this.bubble,
        z = 1 + Math.sin(Flat.t * 2.4) * 0.03;
      g.save();
      g.translate(bx, by);
      g.scale(z, z);
      g.lineWidth = 2.5;
      g.strokeStyle = '#7d4d3d';
      g.fillStyle = '#fffaf0';
      g.beginPath();
      g.moveTo(-w * 13, 11);
      g.quadraticCurveTo(-w * 17, 21, -w * 25, 24);
      g.quadraticCurveTo(-w * 9, 26, -w * 3, 16);
      g.closePath();
      g.stroke();
      g.fill();
      g.beginPath();
      g.ellipse(0, 0, 22, 18, 0, 0, 7);
      g.stroke();
      g.fill();
      g.beginPath();
      g.moveTo(-w * 12, 10);
      g.lineTo(-w * 4, 15);
      g.lineTo(-w * 13, 18);
      g.fill();
      g.drawImage(this.bun(), -13, -17, 26, 30);
      g.restore();
    }
    s.ropes.forEach(r => {
      if (r.on) this.rope(g, this.ropePts(r, s.x, s.y));
    });
    for (const l of this.loose) {
      l.t += dt;
      l.p.forEach((q, i) => {
        if (l.pin && i === 0) return;
        const vx = (q.x - q.ox) * 0.985,
          vy = (q.y - q.oy) * 0.985;
        q.ox = q.x;
        q.oy = q.y;
        q.x += vx;
        q.y += vy + 900 * dt * dt;
      });
      if (!l.pin && !s.fed) {
        l.p[0].x = s.x;
        l.p[0].y = s.y;
      }
      l.len = l.len || Math.hypot(l.p[1].x - l.p[0].x, l.p[1].y - l.p[0].y);
      for (let n = 0; n < 5; n++)
        for (let i = 1; i < l.p.length; i++) {
          const a = l.p[i - 1],
            b = l.p[i],
            dx = b.x - a.x,
            dy = b.y - a.y,
            z = Math.hypot(dx, dy) || 1,
            f = (z - l.len) / z,
            w = i === 1 ? 1 : 0.5;
          b.x -= dx * f * w;
          b.y -= dy * f * w;
          if (i > 1) {
            a.x += dx * f * 0.5;
            a.y += dy * f * 0.5;
          }
        }
      this.rope(
        g,
        l.p.map((q): Spot => [q.x, q.y]),
        Math.max(0, 1 - Math.max(0, l.t - 0.5))
      );
    }
    this.loose = this.loose.filter(l => l.t < 1.5);
    d.ropes.forEach((r, i) => this.bow(g, ...r.a, s.ropes[i].on, s.ropes[i].on && caught(...r.a)));
    if (!s.fed) {
      const sway = Math.max(-0.5, Math.min(0.5, s.vx * 0.0012));
      g.save();
      g.translate(s.x, s.y);
      g.rotate(sway);
      this.brolly += ((s.loose ? (s.rest ? 0.25 : 1) : 0) - this.brolly) * Math.min(1, dt * 9);
      if (this.brolly > 0.04) this.umbrella(g, this.brolly);
      g.drawImage(this.bun(), -37, -49, 74, 84.6);
      g.restore();
    }
    this.gusts(g, dt);
    if (aim && !this.over) this.ray(g, aim, !this.aim);
    if (!this.over || this.nim.choo) this.nimbus(g, dt);
    // The first level asks for a tap with a hand.
    if (this.level === 0 && !this.demo && !this.over && !aim && s.sneezes < 1) {
      const y = d.ropes[0].a[1];
      this.hand(g, d.ropes[0].a[0] > 180 ? 262 : 98, y + 4 + Math.abs(Math.sin(Flat.t * 4)) * 9, 1.05);
    }
    if (this.demo && !this.lost && !this.over) this.hints(g);
    if (eat) this.eaten += dt;
    g.restore();
  },
  finish() {
    this.over = true;
    const { stars, sneezes } = this.sim,
      par = this.def.par,
      [x, y] = this.def.crit;
    this.aim = this.ghost = null;
    this.eaten = 0.01;
    Sound.eat();
    App.buzz([20, 40, 20]);
    Flat.burst(this.ox + x * this.k, this.oy + y * this.k, 'heart', 9, 190);
    Flat.words('Yum!', this.ox + x * this.k, this.oy + (y - 90) * this.k);
    Flat.later(1000, () =>
      App.win(
        'snack',
        this.level,
        stars,
        stars === 3 ? `Fed in ${sneezes} sneezes. Bless you, Nimbus!` : `Fed in ${sneezes} sneezes. ${par} can be enough for three stars.`
      )
    );
  }
};
Modes.snack = Snapper;
