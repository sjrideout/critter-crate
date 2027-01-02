// Every sound is made on the spot, so there are no audio files.
import { Audio } from './audio';

export const Sound = {
  on: true,
  run: 0,
  last: 0,
  wake() {
    Audio.wake();
  },
  note(f0: number, f1: number, len: number, type: OscillatorType = 'sine', vol = 0.2, wait = 0) {
    if (!this.on || !Audio.ac) return;
    const a = Audio.ac,
      t = a.currentTime + wait,
      o = a.createOscillator(),
      g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + len + 0.03);
  },
  go() {
    const n = performance.now();
    this.run = n - this.last < 1600 ? Math.min(this.run + 1, 14) : 0;
    this.last = n;
    const f = 330 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33][this.run] / 12);
    this.note(f, f * 1.5, 0.16, 'sine', 0.22);
    this.note(f * 2, f * 3.4, 0.12, 'triangle', 0.06, 0.03);
  },
  bump() {
    this.run = 0;
    this.note(170, 70, 0.16, 'triangle', 0.35);
    this.note(420, 260, 0.1, 'square', 0.04, 0.05);
  },
  bonk() {
    this.run = 0;
    this.note(150, 60, 0.2, 'triangle', 0.4);
    this.note(900, 500, 0.22, 'sine', 0.16, 0.1);
    this.note(760, 420, 0.25, 'sine', 0.14, 0.3);
  },
  yawn() {
    this.note(300, 520, 0.22, 'sine', 0.14);
    this.note(520, 260, 0.4, 'sine', 0.14, 0.2);
  },
  shy() {
    this.note(620, 760, 0.08, 'sine', 0.14);
    this.note(620, 720, 0.08, 'sine', 0.12, 0.12);
  },
  frost() {
    this.note(1350, 980, 0.08, 'triangle', 0.13);
    this.note(1620, 1280, 0.09, 'sine', 0.1, 0.05);
  },
  thaw() {
    [988, 1319, 1760].forEach((f, i) => this.note(f, f * 1.08, 0.14, 'sine', 0.11, i * 0.045));
  },
  tick() {
    this.note(700, 900, 0.05, 'sine', 0.08);
  },
  undo() {
    this.note(520, 300, 0.13, 'sine', 0.14);
  },
  squeak() {
    this.note(800, 1250, 0.1, 'sine', 0.15);
    this.note(1000, 1500, 0.1, 'sine', 0.13, 0.12);
  },
  hop(n: number) {
    const f = 392 * Math.pow(2, [0, 2, 4, 7, 9][n % 5] / 12 + Math.min(3, Math.floor(n / 5) * 0.5));
    this.note(f, f * 1.06, 0.11, 'triangle', 0.13);
  },
  chord(n: number) {
    const b = 523 * Math.pow(2, Math.min(n, 10) / 12);
    [1, 1.26, 1.5, 2].forEach((q, i) => this.note(b * q, b * q, 0.28, 'triangle', 0.12, i * 0.05));
  },
  chime(n: number) {
    [784, 988, 1175].slice(0, Math.max(1, n)).forEach((f, i) => this.note(f, f, 0.25, 'sine', 0.15, i * 0.07));
  },
  cut() {
    this.note(1900, 500, 0.07, 'sawtooth', 0.06);
    this.note(330, 180, 0.14, 'triangle', 0.16, 0.02);
  },
  achoo() {
    this.note(420, 760, 0.07, 'sine', 0.12);
    this.note(820, 130, 0.24, 'sawtooth', 0.06, 0.06);
    this.note(520, 200, 0.26, 'sine', 0.1, 0.07);
  },
  boing() {
    this.note(170, 520, 0.16, 'sine', 0.22);
    this.note(520, 260, 0.16, 'sine', 0.14, 0.13);
  },
  eat() {
    [0, 0.13, 0.26].forEach(w => this.note(260, 150, 0.08, 'square', 0.05, w));
    this.note(660, 990, 0.2, 'sine', 0.16, 0.42);
  },
  pop(k: number, c: number) {
    const f = 620 * Math.pow(2, -k / 7) * Math.pow(2, Math.min(c - 1, 8) / 6);
    this.note(f, f * 1.7, 0.12, 'sine', 0.22);
    this.note(f * 1.5, f * 2.2, 0.14, 'triangle', 0.1, 0.07);
  },
  sneeze() {
    this.note(300, 620, 0.35, 'sine', 0.15);
    this.note(900, 120, 0.3, 'sawtooth', 0.1, 0.42);
  },
  win() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      this.note(f, f, 0.32, 'triangle', 0.18, i * 0.11);
      this.note(f / 2, f / 2, 0.3, 'sine', 0.12, i * 0.11);
    });
    this.note(1568, 1568, 0.7, 'triangle', 0.14, 0.6);
  },
  lose() {
    [392, 330, 262].forEach((f, i) => this.note(f, f * 0.97, 0.3, 'triangle', 0.16, i * 0.2));
  }
};
Audio.watch(() => Sound.on);
