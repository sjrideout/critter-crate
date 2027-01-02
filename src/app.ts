// What ties the modes together: saving, daily stamps, rewards, the story, and the score strip the flat modes use.
import { Sound } from './sound';
import { HATS, Hats } from './hats';
import type { Kind } from './rules';

export type Levelled = 'stacks' | 'snack' | 'trio' | 'starlight';
export type ModeId = 'crate' | 'drop' | Levelled;
export type Tally = Record<number, number>;
// A crate put aside in the middle of play.
export interface SavedCrate {
  v?: number; // which edition of the levels it belongs to; saves from before the second have none
  i: number;
  left: number[];
  awake: number[];
  m: number;
  spare: number;
  hints: number;
  more: number | boolean;
  slips: [number, number][];
}
// How a Puzzle of the Day went: moves, moves over, stars, tries, the strip of squares, and days in a row.
export interface DayLog {
  m: number;
  o: number;
  n: number;
  t: number;
  q: string;
  k: number;
}
interface Progress {
  done: Tally; // stars for each level
  tries: Tally;
}
// Everything this browser remembers. Old saves must keep loading, so only add to it.
export interface SaveData {
  done: Tally;
  met: Kind[];
  cur: SavedCrate | null;
  dcur?: SavedCrate | null;
  dtry: { i: number; n: number } | null;
  days: Record<number, DayLog>;
  sound: boolean;
  buzz: boolean;
  music?: boolean;
  modes: Record<Levelled, Progress> & { drop: { best: number; daily?: { d: string; best: number } } };
  fam: Tally;
  fed: Tally;
  hat: Tally;
  hearts: number;
  fluff: number;
  things: number;
  keeps: number[];
  day: { d: string; won: ModeId[]; chest?: boolean };
  taught: string[];
  story?: boolean;
  ended?: boolean;
  app?: boolean;
  secret?: boolean;
}
export type Button = [label: string, tap?: (() => unknown) | null, look?: string | true];
export interface AppHost {
  calm: boolean;
  keep: () => void;
  buzz: (pattern: number | number[]) => void;
  play: (m: ModeId, level: number) => void;
  head: (i: number) => HTMLCanvasElement;
  round: (i: number, need?: number) => HTMLCanvasElement;
  body: (i: number, dressed?: boolean) => HTMLCanvasElement;
  ask: (title: string, text: string, btns: Button[]) => void;
  card: (m: ModeId, level: number, stars: number, line: string, out: string[]) => void;
}
type Rescue = [label: string, tap: () => void, why: string];
export interface Hud {
  level: number | null;
  title?: string;
  info: string;
  low?: boolean;
  pic?: HTMLCanvasElement;
  picSize?: number;
  bar: number | null;
  marks?: number[];
  lost?: number;
  text?: string;
  goals: [pic: HTMLCanvasElement, count: string, done: boolean, name?: string][];
  ticks?: boolean;
  buttons: [label: string, tap: () => void, off: boolean][];
}

export const MODES: [id: ModeId, name: string, what: string, gives: string][] = [
  ['crate', 'Crate Rescue', 'Free the animal', 'new animals'],
  ['stacks', 'Critter Stacks', 'Reunite families', 'relatives'],
  ['snack', 'Snack Snapper', 'Aim the sneeze', 'hearts'],
  ['trio', 'Tray Trio', 'Pack three alike', 'meadow things'],
  ['drop', 'Critter Drop', 'Drop and snuggle', 'cloud fluff']
];
export const DAILY = [5, 10, 15, 20, 30]; // cloud fluff for the first, second, ... different mode won today
export const ISLES = [40, 120, 240, 400]; // cloud fluff that lifts each new island
export const THINGS = [
  'a little bed',
  'a lantern',
  'a beach ball',
  'a bench',
  'a tent',
  'a swing',
  'a bookshelf',
  'a picnic blanket',
  'a kite',
  'a drum',
  'a teddy bear',
  'a second bed',
  'a big umbrella',
  'a music box'
];
export const KEEPS = [
  // what turns up in the lost luggage, and a line of story
  ['Music box', '“For whoever finds this: wind it gently. The tune is the one the wind hums on Mint Grove.”'],
  ['Red mitten', '“One mitten, no name. Small enough for a cloud, if clouds had hands.”'],
  ['Sky Post map', '“Every route passes the same grey spot. Someone has written: who lives here?”'],
  ['Tiny telescope', '“From the pier you can see everyone’s windows light up at night. He watches them too.”'],
  ['Jar of stardust', '“Swept from Starry Point after the big gust. It still sneezes when you shake it.”'],
  ['Unsent letter', '“Dear Anyone, is it warm where you are? Yours, N.”'],
  ['Packling badge', '“First rule of the Packlings: hold on tight. Second rule: know when to let go.”'],
  ['Knitted scarf', '“It took forty balls of red wool. I hope it reaches him before winter.”'],
  ['Snack recipe', '“Rainbow buns. Makes twelve, or one if a red panda is helping.”'],
  ['Paper boat', '“Folded from a weather report: cloudy, with a chance of company.”'],
  ['Night light', '“Shaped like a small moon, for someone who doesn’t like the dark.”'],
  ['Old photograph', '“Everyone waving from the pier. In the corner, a little cloud, waving back.”']
];
const noCanvas = (): HTMLCanvasElement => {
  throw new Error('App host not initialized');
};
const defaultHost: AppHost = {
  calm: false,
  keep() {},
  buzz() {},
  play() {},
  head: noCanvas,
  round: noCanvas,
  body: noCanvas,
  ask() {},
  card() {}
};
let host: AppHost = defaultHost;

export const App = {
  get calm() {
    return host.calm;
  },
  S: {} as SaveData,
  keep() {
    host.keep();
  },
  buzz(pattern: number | number[]) {
    host.buzz(pattern);
  },
  play(m: ModeId, level: number) {
    host.play(m, level);
  },
  head(i: number) {
    return host.head(i);
  },
  round(i: number, need?: number) {
    return host.round(i, need);
  },
  body(i: number, dressed?: boolean) {
    return host.body(i, dressed);
  },
  ask(title: string, text: string, btns: Button[]) {
    host.ask(title, text, btns);
  },
  card(m: ModeId, level: number, stars: number, line: string, out: string[]) {
    host.card(m, level, stars, line, out);
  },
  pending: null as string[] | null,
  met2: 0,
  init(S: SaveData, nextHost?: AppHost) {
    if (nextHost) host = nextHost;
    this.S = S;
    this.clean(S);
    this.hats = Hats.open(S);
  },
  // Whatever was stored, only sensible numbers are used from here on.
  clean(S: SaveData) {
    const tidy = (o: unknown, lo: number, hi: number) => {
      const out: Tally = {};
      for (const [k, v] of Object.entries(o && typeof o === 'object' ? o : {})) {
        const n = Math.floor(Number(v));
        if (/^\d+$/.test(k) && Number.isFinite(n)) out[+k] = Math.max(lo, Math.min(hi, n));
      }
      return out;
    };
    const KINDS = new Set<Kind>(['plain', 'sleepy', 'shy', 'friend', 'dizzy', 'frost']);
    const MODE_IDS = new Set<ModeId>(['crate', 'stacks', 'snack', 'trio', 'drop']);
    S.done = tidy(S.done, 0, 3);
    for (const k of ['fam', 'fed'] as const) S[k] = tidy(S[k], 0, 9999);
    S.hat = tidy(S.hat, 0, 99);
    for (const k of ['hearts', 'fluff', 'things'] as const) S[k] = Math.max(0, Math.floor(Number(S[k])) || 0);
    S.met = Array.isArray(S.met) ? [...new Set(S.met.filter((k): k is Kind => typeof k === 'string' && KINDS.has(k as Kind)))] : [];
    S.keeps = Array.isArray(S.keeps)
      ? [...new Set(S.keeps.map(n => Math.floor(Number(n))).filter(n => Number.isFinite(n) && n >= 0 && n < KEEPS.length))]
      : [];
    S.taught = Array.isArray(S.taught) ? [...new Set(S.taught.filter((t): t is string => typeof t === 'string'))] : [];
    const rawDay = S.day && typeof S.day === 'object' ? S.day : null;
    S.day = {
      d: rawDay && typeof rawDay.d === 'string' ? rawDay.d : '',
      won:
        rawDay && Array.isArray(rawDay.won)
          ? [...new Set(rawDay.won.filter((m): m is ModeId => typeof m === 'string' && MODE_IDS.has(m as ModeId)))]
          : [],
      ...(rawDay && rawDay.chest ? { chest: true } : {})
    };
    const M = (S.modes = S.modes && typeof S.modes === 'object' && !Array.isArray(S.modes) ? S.modes : ({} as SaveData['modes']));
    for (const m of ['stacks', 'snack', 'trio', 'starlight'] as const)
      if (M[m] && typeof M[m] === 'object' && !Array.isArray(M[m])) {
        M[m].done = tidy(M[m].done, 1, 3);
        M[m].tries = tidy(M[m].tries, 0, 9999);
      } else {
        M[m] = { done: {}, tries: {} };
      }
    S.secret = !!S.secret;
    const rawDrop = M.drop && typeof M.drop === 'object' && !Array.isArray(M.drop) ? M.drop : null;
    const rawDailyDrop =
      rawDrop && rawDrop.daily && typeof rawDrop.daily === 'object' && typeof rawDrop.daily.d === 'string'
        ? { d: rawDrop.daily.d, best: Math.max(0, Math.floor(Number(rawDrop.daily.best)) || 0) }
        : undefined;
    M.drop = {
      best: rawDrop ? Math.max(0, Math.floor(Number(rawDrop.best)) || 0) : 0,
      ...(rawDailyDrop ? { daily: rawDailyDrop } : {})
    };
    const whole = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.floor(Number(v)) || 0)),
      days: Record<number, DayLog> = {};
    for (const [d, q] of Object.entries(S.days && typeof S.days === 'object' ? S.days : {}))
      if (/^\d+$/.test(d) && q && typeof q === 'object')
        days[+d] = {
          m: whole(q.m, 0, 999),
          o: whole(q.o, 0, 999),
          n: whole(q.n, 1, 3),
          t: whole(q.t, 1, 999),
          k: whole(q.k, 1, 99999),
          q: (String(q.q).replace(/[^012]/g, '') + '00000000').slice(0, 8)
        };
    S.days = days;
    S.dtry = S.dtry && typeof S.dtry === 'object' && Number.isFinite(S.dtry.i) ? { i: S.dtry.i, n: whole(S.dtry.n, 1, 999) } : null;
  },
  today() {
    const d = new Date(),
      k = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    if (this.S.day.d !== k) this.S.day = { d: k, won: [], chest: !!this.S.day.chest };
    return this.S.day;
  },
  next(m: Levelled) {
    const d = this.S.modes[m].done;
    let i = 0;
    while (d[i]) i++;
    return i;
  },
  // How many levels have been won, in every game together.
  wins() {
    const M = this.S.modes;
    return [this.S.done, M.stacks.done, M.snack.done, M.trio.done].reduce((n, d) => n + Object.keys(d).length, 0) + (M.drop.best ? 1 : 0);
  },
  tries(m: Levelled, i: number) {
    return this.S.modes[m].tries[i] || 0;
  },
  best() {
    return this.S.modes.drop.best || 0;
  },
  dailyDropBest(dayKey: string) {
    const q = this.S.modes.drop.daily;
    return q && q.d === dayKey ? q.best : 0;
  },
  recordDailyDrop(dayKey: string, score: number) {
    const prev = this.dailyDropBest(dayKey);
    const best = Math.max(prev, score);
    this.S.modes.drop.daily = { d: dayKey, best };
    this.keep();
    return score > prev;
  },
  isles() {
    return ISLES.filter(n => this.S.fluff >= n).length;
  },
  // The first win of the day in a mode earns a stamp and a growing bonus. Returns lines to show on the win card, never in the middle of play.
  stamp(m: ModeId) {
    if (m === 'starlight') return [];
    const d = this.today();
    if (d.won.includes(m)) return [];
    d.won.push(m);
    const n = DAILY[d.won.length - 1],
      was = this.isles();
    this.S.fluff += n;
    if (d.won.length === 5) d.chest = true;
    this.keep();
    return [`Daily stamp ${d.won.length} of 5: +${n} cloud fluff`, ...(this.isles() > was ? ['A new island has joined your meadow!'] : [])];
  },
  hats: 0,
  newHats() {
    const n = Hats.open(this.S),
      out = HATS.slice(this.hats, n).map(h => 'New hat for your critters: ' + h.name);
    this.hats = Math.max(this.hats, n);
    return out;
  },
  earlyWin(m: ModeId) {
    this.pending = [...(this.pending || []), ...this.stamp(m)];
  },
  win(m: ModeId, level: number, stars: number, line: string, extra?: number) {
    const S = this.S,
      out: string[] = [];
    if (m === 'drop') {
      const f = Math.max(1, Math.round(level / 60)) + (extra || 0) * 3,
        was = this.isles();
      S.modes.drop.best = Math.max(this.best(), level);
      S.fluff += f;
      out.push('+' + f + ' cloud fluff');
      if (this.isles() > was) out.push('A new island has joined your meadow!');
      out.push(...(this.pending || []), ...(stars ? this.stamp(m) : []));
      this.pending = null;
    } else {
      const q = S.modes[m as Levelled],
        first = !q.done[level],
        before = q.done[level] || 0;
      q.done[level] = Math.max(before, stars, 1);
      q.tries[level] = 0;
      if (m === 'snack') {
        const n = Math.max(first ? 1 : 0, stars - before);
        if (n) {
          S.hearts += n;
          out.push('+' + n + (n > 1 ? ' hearts' : ' heart') + ' to give in the meadow');
        }
      }
      if (m === 'trio' && first) {
        const t = THINGS[S.things % THINGS.length];
        if (S.things < THINGS.length) out.push('Unpacked ' + t + ' for the meadow');
        else {
          S.fluff += 4;
          out.push('+4 cloud fluff');
        }
        S.things++;
      }
      if (m === 'stacks') {
        const n = this.met2 || 0;
        if (n) out.push(n + (n > 1 ? ' relatives' : ' relative') + ' reunited');
        this.met2 = 0;
      }
      if (m === 'starlight' && first) {
        const was = this.isles();
        S.fluff += 6;
        out.push('+6 cloud fluff');
        if (this.isles() > was) out.push('A new island has joined your meadow!');
      }
      out.push(...this.stamp(m));
    }
    out.push(...this.newHats());
    this.keep();
    this.card(m, level, stars, line, out);
  },
  reunited(list: number[]) {
    this.met2 = 0;
    for (const i of list) this.reunite(i);
  },
  reunite(i: number) {
    this.S.fam[i] = (this.S.fam[i] || 0) + 1;
    this.met2 = (this.met2 || 0) + 1;
    this.keep();
  },
  lose(title: string, m: Levelled, level: number, save: Rescue | null) {
    Sound.lose();
    const ops: Button[] = [
      [
        'Try again',
        () => {
          const q = this.S.modes[m];
          q.tries[level] = (q.tries[level] || 0) + 1;
          this.keep();
          this.play(m, level);
        },
        'coral'
      ]
    ];
    if (save) ops.unshift([save[0], save[1]]);
    this.ask(title, save ? save[2] : 'So close! A fresh deal might be kinder.', ops);
  },
  teach(k: string, text: string, force?: boolean) {
    const seen = this.S.taught.includes(k);
    if (!seen) {
      this.S.taught.push(k);
      this.keep();
    }
    if (!seen || force) this.say(text, 6500);
  },
  found(n: number) {
    const l = Object.keys(this.S.done)
      .map(Number)
      .filter(i => i < 24);
    return l.length ? l[n % l.length] : [3, 0, 2, 1][n % 4];
  }, // who is hungry today: one of the animals you rescued
  // The strip at the top and the buttons at the bottom of a flat mode.
  hud(o: Hud) {
    const $ = (id: string) => document.getElementById(id)!;
    $('mlv').textContent = o.title || 'Level ' + (o.level! + 1);
    $('minf').textContent = o.info;
    if (o.pic) {
      const c = document.createElement('canvas'),
        z = 112 * (o.picSize || 1);
      c.width = 132;
      c.height = 176;
      c.getContext('2d')!.drawImage(o.pic, 66 - z * 0.95, 105 - z * 0.95, z * 1.9, z * 1.9);
      $('minf').append(c);
    }
    $('minf').classList.toggle('next', !!o.pic);
    $('minf').classList.toggle('low', !!o.low);
    const v = o.bar,
      marks = o.marks || [1 / 3, 2 / 3, 1];
    $('mbar').hidden = v === null;
    if (v !== null) {
      $('mfill').style.width = Math.min(1, v) * 100 + '%';
      $('mbar')
        .querySelectorAll('svg')
        .forEach((q, i) => {
          q.style.left = marks[i] * 98 + '%';
          q.classList.toggle('on', v >= marks[i] - 0.001);
          q.classList.toggle('gone', i >= 3 - (o.lost || 0) && i > 0);
        });
    }
    const g = $('goals');
    g.replaceChildren();
    if (o.text) {
      const s = document.createElement('p');
      s.textContent = o.text;
      g.append(s);
    }
    for (const [im, t, ok, name] of o.goals) {
      const s = document.createElement('span'),
        c = document.createElement('canvas');
      c.width = c.height = 132;
      c.getContext('2d')!.drawImage(im, 0, 0, 132, 132);
      s.append(c, t);
      if (o.ticks) {
        c.getContext('2d')!.clearRect(0, 0, 132, 132);
        const z = t ? 132 : 215;
        c.getContext('2d')!.drawImage(im, 66 - z / 2, 66 - z / 2, z, z);
        const b = document.createElement('i');
        b.textContent = ok ? '✓' : '';
        s.append(b);
        s.setAttribute('role', 'img');
        s.setAttribute('aria-label', name + (ok ? ', done' : ''));
      }
      if (ok) s.className = 'ok';
      g.append(s);
    }
    g.hidden = !o.goals.length && !o.text;
    g.classList.toggle('five', o.goals.length > 3);
    g.classList.toggle('ticks', !!o.ticks);
    $('mfoot').replaceChildren(
      ...o.buttons.map(([t, f, off]) => {
        const b = document.createElement('button');
        b.textContent = t;
        b.disabled = !!off;
        b.onclick = () => {
          Sound.wake();
          f();
        };
        return b;
      })
    );
  },
  tip: false,
  touched() {
    if (this.tip) {
      this.tip = false;
      clearTimeout(this.sayT);
      this.sayT = setTimeout(() => {
        document.getElementById('msay')!.classList.add('bye');
      }, 1500);
    }
  }, // a tip steps aside once you start playing
  sayT: undefined as ReturnType<typeof setTimeout> | undefined,
  say(t: string, ms?: number) {
    clearTimeout(this.sayT);
    const e = document.getElementById(document.body.dataset.s === 'play' ? 'say' : 'msay')!;
    e.textContent = t;
    e.classList.remove('bye');
    this.tip = !!ms && ms > 6000;
    if (ms)
      this.sayT = setTimeout(() => {
        e.textContent = '';
      }, ms);
  }
};
