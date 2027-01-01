// Modals, focus trapping, menus, map, game picker, daily result cards, and postcard export.
import * as THREE from 'three';
import type { Kind } from './rules';
import { LOOK, Cubes } from './cubes';
import { Animals } from './animals';
import { ISLANDS, LEVELS } from './levels';
import { Daily } from './daily';
import { Sound } from './sound';
import { Music } from './music';
import { Sky } from './sky';
import { Flat, type G2 } from './play2d';
import { Trio } from './trio';
import { App, DAILY, MODES, type Button, type Levelled, type ModeId } from './app';
import { $, DAY, IPHONE, Save, STAR, buzz, calm, clampN, dayLog, keep, streak, upTo, type Item, type Scene, type Screen } from './save';
import {
  R3,
  TIMES,
  aimCam,
  animalPic,
  cam,
  clearPile,
  cubePic,
  fit,
  flushPortrait,
  hour,
  orbit,
  paintSky,
  scene,
  shot,
  size,
  stage,
  timeOf,
  tint
} from './stage';

export interface UiNav {
  openLevel: (i: number) => void;
  start: (i: number) => void;
  play: (m: ModeId, level: number) => void;
  enter: (m: ModeId) => void;
  show: (s: Screen) => void;
  clearCrate: () => void;
  endingComic: (go: () => void) => void;
  chest: (go: () => void) => void;
  lay: (wide: boolean) => void;
  bio: () => void;
}

const noop = () => {};
let nav: UiNav = {
  openLevel: noop,
  start: noop,
  play: noop,
  enter: noop,
  show: noop,
  clearCrate: noop,
  endingComic: noop,
  chest: noop,
  lay: noop,
  bio: noop
};

export function wireUi(next: UiNav) {
  nav = next;
}

// ---------- pop-up cards ----------
let scenePic: { g: G2; f: Scene; t: number; once?: boolean } | null = null;
let lastFocus: HTMLElement | null = null;

function restoreFocus() {
  if (lastFocus && lastFocus.isConnected && !lastFocus.closest('[hidden]')) lastFocus.focus({ preventScroll: true });
  lastFocus = null;
}

export function closeModal() {
  $('veil').hidden = true;
  scenePic = null;
  restoreFocus();
}

export function stepScenePic(dt: number) {
  if (scenePic && !$('veil').hidden) {
    scenePic.t += calm ? 0 : dt / 1000;
    if (!calm || !scenePic.once) scenePic.f(scenePic.g, scenePic.t || 0.001);
    scenePic.once = true;
  }
}

export function film(f: Scene) {
  const c = $('vb').querySelector<HTMLCanvasElement>('.scene')!;
  const g = c.getContext('2d')!;
  c.width = 1240;
  c.height = 840;
  g.scale(2, 2);
  scenePic = { g, f, t: 0 };
}

export function modal(title: string, html: string, btns: Button[]) {
  if ($('veil').hidden) lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  scenePic = null;
  $('veil').className = '';
  $('vh').textContent = title;
  $('vb').innerHTML = html;
  $('vr').replaceChildren(
    ...btns.map(([t, f, go]) => {
      const b = document.createElement('button');
      b.textContent = t;
      if (go) b.className = go === true ? 'sun' : go;
      b.onclick = () => {
        $('veil').hidden = true;
        scenePic = null;
        Sound.tick();
        f && f();
        if ($('veil').hidden) restoreFocus();
      };
      return b;
    })
  );
  $('veil').hidden = false;
  ($('vr').lastChild as HTMLElement).focus({ preventScroll: true });
}

export function menu(title: string, items: Item[]) {
  modal(title, '', [['Close', null, true]]);
  $('vb').replaceChildren(
    ...items.map(([t, f, c]) => {
      const b = document.createElement('button');
      b.textContent = t;
      b.className = 'wide ' + (c || '');
      b.onclick = () => {
        $('veil').hidden = true;
        scenePic = null;
        Sound.tick();
        f();
        if ($('veil').hidden) restoreFocus();
      };
      return b;
    })
  );
}

// Keyboard handling inside open modals: Escape closes dismissible dialogs, Tab stays trapped inside the card.
const DISMISS_LABEL = /^(Close|Resume|Done|Got it|Not now|Back|Skip|Lovely)$/;
addEventListener('keydown', e => {
  if ($('veil').hidden) return;
  if (e.key === 'Escape') {
    const btns = [...$('vr').querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const dismiss = btns.find(b => DISMISS_LABEL.test(b.textContent || ''));
    if (dismiss) {
      e.preventDefault();
      dismiss.click();
    }
    return;
  }
  if (e.key === 'Tab') {
    const card = $('veil').querySelector<HTMLElement>('.card');
    if (!card) return;
    const focusable = [
      ...card.querySelectorAll<HTMLElement>(
        'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
      )
    ].filter(el => el.offsetParent !== null);
    if (!focusable.length) {
      e.preventDefault();
      return;
    }
    const first = focusable[0],
      last = focusable[focusable.length - 1],
      cur = document.activeElement;
    if (e.shiftKey) {
      if (cur === first || !card.contains(cur)) {
        e.preventDefault();
        last.focus();
      }
    } else if (cur === last || !card.contains(cur)) {
      e.preventDefault();
      first.focus();
    }
  }
});

export function cardModal(m: ModeId, level: number, n: number, line: string, out: string[]) {
  Sound.win();
  const drop = m === 'drop',
    replayDrop = drop && Flat.mode ? Flat.mode.level : 0;
  modal(
    drop ? 'Score ' + level : 'Level ' + (level + 1) + ' done!',
    `<div class="st" role="img" aria-label="${n} of 3 stars">${[0, 1, 2].map(q => `<svg viewBox="0 0 24 24" class="${q < n ? '' : 'off'}">${STAR}</svg>`).join('')}</div><p>${line}</p>${out.map(t => `<p class="got">${t}</p>`).join('')}`,
    [
      ['Games', () => leave(picker)],
      [drop ? 'Play again' : 'Next level', () => leave(() => nav.play(m, drop ? replayDrop : level + 1)), 'leaf']
    ]
  );
}

export function unlockSecret(go?: () => void) {
  Save.secret = true;
  keep();
  Sound.win();
  modal(
    'A secret in the stars!',
    '<p>You found Nimbus’s hidden game: <b>Starlight</b>! Connect each critter to its twin with a ribbon of starlight without crossing paths.</p>',
    [
      ['Later', go],
      ['Play Starlight', () => nav.play('starlight', App.next('starlight')), 'leaf']
    ]
  );
}

export const cubeRow = (k: Kind) =>
  `<div class="cu"><img alt="" src="${cubePic(k)}"><div><b>${LOOK[k].name}</b>${LOOK[k].rule}</div></div>`;

export function guide() {
  modal(
    'The cubes',
    (['plain', ...(['sleepy', 'friend', 'shy', 'dizzy', 'frost'] as const).filter(k => Save.met.includes(k))] as const)
      .map(cubeRow)
      .join('') + '<p>A bump wastes a move. Bonking the animal wastes two.</p>',
    [['Got it', null, true]]
  );
}

export function settings() {
  const flip = (k: 'sound' | 'buzz') => () => {
    Save[k] = !Save[k];
    if (k === 'sound') {
      Sound.on = Save.sound;
      Sound.wake();
      Sound.tick();
    } else buzz(25);
    keep();
    settings();
  };
  menu('Settings', [
    ['Sound: ' + (Save.sound ? 'on' : 'off'), flip('sound')],
    [
      'Music: ' + (Save.music ? 'on' : 'off'),
      () => {
        Save.music = !Save.music;
        Sound.wake();
        Music.set(Save.music);
        keep();
        settings();
      }
    ],
    ...((navigator.vibrate as unknown) && matchMedia('(pointer:coarse)').matches
      ? [['Vibration: ' + (Save.buzz ? 'on' : 'off'), flip('buzz')] as Item]
      : []),
    ...(Phone.can ? [['Add to your home screen', () => Phone.card()] as Item] : [])
  ]);
  if (IPHONE && Save.sound) {
    const p = document.createElement('p');
    p.className = 'fine';
    p.textContent = 'No sound? Check Silent Mode.';
    $('vb').firstChild!.after(p);
  }
}

// ---------- Puzzle of the Day share card ----------
const HOME = 'https://jrideout.github.io/critter-crate/';

export function dayText(i: number) {
  // what a friend sees: how it went, never which cube went where
  const q = dayLog(i)!,
    num = (v: unknown) => Math.max(0, Math.floor(Number(v)) || 0),
    o = num(q.o),
    t = num(q.t),
    k = num(q.k);
  return [
    'Critter Crate, Puzzle of the Day ' + Daily.number(i),
    '⭐'.repeat(clampN(num(q.n), 1, 3)) + ' ' + num(q.m) + ' moves' + (o ? ', ' + o + ' over' : ', perfect') + (t > 1 ? ', try ' + t : ''),
    [...String(q.q)]
      .slice(0, 8)
      .map(c => (({ 0: '🟩', 1: '💡', 2: '🟧' }) as Record<string, string>)[c] || '🟩')
      .join(''),
    ...(k > 1 ? ['🔥 ' + k + ' days in a row'] : []),
    HOME
  ].join('\n');
}

export function dayCard(i: number, again?: boolean) {
  const text = dayText(i),
    share = !!navigator.share;
  modal('Your result', '<div id="result"></div><p class="fine" id="shared" role="status"></p>', [
    ['Close'],
    [share ? 'Share' : 'Copy', null, 'leaf']
  ]);
  $('result').textContent = text.replace('\n' + HOME, '');
  $('shared').textContent = 'Nothing here gives the puzzle away.';
  const copy = () => {
    const ok = () => {
        $('shared').textContent = 'Copied. Paste it into a message.';
      },
      no = () => {
        const r = document.createRange();
        $('result').textContent = text;
        r.selectNodeContents($('result'));
        getSelection()!.removeAllRanges();
        getSelection()!.addRange(r);
        $('shared').textContent = 'Press and hold the text to copy it.';
      };
    try {
      navigator.clipboard.writeText(text).then(ok, no);
    } catch (e) {
      no();
    }
  };
  const add = (t: string, f: () => void) => {
    const b = document.createElement('button');
    b.textContent = t;
    b.onclick = f;
    $('vr').insertBefore(b, $('vr').lastChild);
    return b;
  };
  ($('vr').lastChild as HTMLElement).onclick = () => {
    Sound.tick();
    if (!share) return copy();
    navigator.share({ text }).then(
      () => {
        $('shared').textContent = 'Shared!';
      },
      e => {
        if (!e || e.name !== 'AbortError') copy();
      }
    );
  };
  if (share)
    add('Copy', () => {
      Sound.tick();
      copy();
    });
  if (again) {
    $('vr').firstChild!.textContent = 'Replay';
    ($('vr').firstChild as HTMLElement).onclick = () => {
      $('veil').hidden = true;
      Sound.tick();
      nav.openLevel(i);
    };
    const x = add('Close', () => {
      $('veil').hidden = true;
      Sound.tick();
      restoreFocus();
    });
    $('vr').prepend(x);
  }
}

// ---------- keeping the game on a phone's home screen ----------
export const Phone = (() => {
  const ua = navigator.userAgent,
    ios = /iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1),
    already =
      (navigator as { standalone?: boolean }).standalone ||
      ['standalone', 'fullscreen'].some(m => matchMedia(`(display-mode:${m})`).matches),
    SHARE = '<svg viewBox="0 0 24 24" aria-label="Share"><path d="M12 15V3.5M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg>',
    DOTS =
      '<svg viewBox="0 0 24 24" aria-label="menu" class="solid"><circle cx="12" cy="5" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="19" r="2.2"/></svg>';
  let prompt: (Event & { prompt(): void }) | null = null;
  const site = !!document.querySelector('link[rel=manifest]');
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    prompt = e as Event & { prompt(): void };
  }); // Android can install straight from the card on the game's own site
  return {
    can: !already && (ios || /Android/.test(ua)),
    card(go?: () => void) {
      Save.app = true;
      keep();
      const sheet = (h: string, b: Button[]) => {
          modal('Keep it one tap away', h, b);
          $('veil').className = 'sheet';
        },
        steps = ios
          ? [
              'Open this page in Safari, if it isn’t already.',
              `Tap Share ${SHARE}`,
              'Scroll down and tap <b>Add to Home Screen</b>.',
              'Name it Critter Crate and tap <b>Add</b>.'
            ]
          : [
              'Open this page in Chrome, if it isn’t already.',
              `Tap the menu ${DOTS}`,
              'Tap <b>Add to Home screen</b>.',
              'Name it Critter Crate, then tap <b>Install</b> or <b>Add</b>.'
            ];
      if (prompt) {
        const q = prompt;
        return sheet('<p>Install Critter Crate and it opens full screen from your home screen, like any other app.</p>', [
          ['Not now', go],
          [
            'Install',
            () => {
              prompt = null;
              q.prompt();
              go && go();
            },
            'leaf'
          ]
        ]);
      }
      if (site && ios) steps.splice(3, 1, 'Leave <b>Open as Web App</b> on if you see it, then tap <b>Add</b>.');
      if (site) steps[0] = steps[0].replace('page', 'game');
      sheet(
        `<p>${site ? 'Critter Crate opens full screen from your home screen, like any other app.' : 'Put Critter Crate on your home screen, next to your apps.'}</p><ol class="steps">${steps.map(s => `<li><span>${s}</span></li>`).join('')}</ol>${site && !ios ? '' : '<p class="fine">Your progress is saved in this browser. The home screen version ' + (site ? 'starts' : 'may start') + ' fresh.</p>'}`,
        [['Got it', go, true]]
      );
    }
  };
})();

// ---------- postcard export ----------
function postcard() {
  // draws the meadow as it looks now onto a card
  flushPortrait(false);
  const w = 1080,
    h = 1350,
    c = document.createElement('canvas'),
    g = c.getContext('2d')!,
    a0 = cam.aspect;
  c.width = w;
  c.height = h;
  const iw = 960,
    ih = 1010,
    k = timeOf(hour()),
    t = TIMES[k];
  g.fillStyle = '#fffaf0';
  g.fillRect(0, 0, w, h);
  g.save();
  g.beginPath();
  g.roundRect(60, 60, iw, ih, 28);
  g.clip();
  const q = g.createRadialGradient(540, 500, 60, 540, 560, 800);
  q.addColorStop(0, t[0]);
  q.addColorStop(1, t[1]);
  g.fillStyle = q;
  g.fillRect(60, 60, iw, ih);
  const sw = Math.min(Sky.cv.width, (Sky.cv.height * iw) / ih),
    sh = (sw * ih) / iw;
  g.drawImage(Sky.cv, (Sky.cv.width - sw) / 2, (Sky.cv.height - sh) / 2, sw, sh, 60, 60, iw, ih);
  const d0 = orbit.dist,
    wide = Math.tan((14 * Math.PI) / 180);
  R3.setPixelRatio(1);
  R3.setSize(iw, ih, false);
  cam.aspect = iw / ih;
  cam.clearViewOffset();
  cam.updateProjectionMatrix();
  orbit.dist = Math.max(stage.span / (wide * 0.95), stage.girth / (((wide * iw) / ih) * 0.97)) + stage.span * 0.4;
  const [W0, H0] = [stage.W, stage.H];
  stage.W = iw;
  stage.H = ih;
  aimCam();
  R3.render(scene, cam);
  g.drawImage(R3.domElement, 60, 60, iw, ih);
  stage.W = W0;
  stage.H = H0;
  orbit.dist = d0;
  cam.aspect = a0;
  size();
  R3.render(scene, cam);
  g.restore();
  g.lineWidth = 6;
  g.strokeStyle = '#c9a27e';
  g.beginPath();
  g.roundRect(60, 60, iw, ih, 28);
  g.stroke();
  g.fillStyle = '#6a4331';
  g.textAlign = 'left';
  g.font = '700 62px Fredoka, sans-serif';
  g.fillText('Greetings from my meadow', 64, 1168);
  g.font = '500 40px Fredoka, sans-serif';
  g.fillStyle = '#a5735a';
  const n = stage.folk.filter(m => m.userData.a >= 0).length;
  g.fillText((n === 1 ? '1 critter' : n + ' critters') + ' on the Sky Islands', 64, 1232);
  g.fillText(new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), 64, 1290);
  g.save();
  g.translate(936, 1216);
  g.rotate(0.07);
  g.fillStyle = '#fbe0c4';
  g.strokeStyle = '#a8573d';
  g.lineWidth = 5;
  g.setLineDash([9, 8]);
  g.beginPath();
  g.roundRect(-78, -88, 156, 176, 10);
  g.fill();
  g.stroke();
  g.setLineDash([]);
  g.drawImage(App.head(stage.near && stage.near.userData.a >= 0 ? stage.near.userData.a : 24), -82, -92, 164, 164);
  g.restore();
  return c;
}

export function snap() {
  const wide = stage.H < 520;
  if (wide) nav.lay(false);
  const c = postcard();
  if (wide) {
    nav.lay(true);
    fit();
    stage.near = null;
    nav.bio();
  }
  Sound.chime(2); // the card is tall, so its islands are stacked too
  modal('A postcard home', '<img class="card-pic" alt="A postcard of your meadow">', [['Close']]);
  const im = $('vb').firstChild as HTMLImageElement;
  im.src = c.toDataURL('image/jpeg', 0.92);
  c.toBlob(
    b => {
      if (!b || $('vb').firstChild !== im) return;
      const f = new File([b], 'critter-crate-postcard.jpg', { type: 'image/jpeg' }),
        share = navigator.canShare && navigator.canShare({ files: [f] }),
        go = document.createElement('button');
      go.className = 'leaf';
      go.textContent = share ? 'Share or save' : 'Save';
      go.onclick = () => {
        Sound.tick();
        if (share) navigator.share({ files: [f] }).catch(() => {});
        else {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(b);
          a.download = f.name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 9000);
        }
      };
      $('vr').append(go);
      if (matchMedia('(pointer:coarse)').matches) {
        const p = document.createElement('p');
        p.className = 'fine';
        p.textContent = 'You can also press and hold the picture to save it.';
        $('vb').append(p);
      }
    },
    'image/jpeg',
    0.92
  );
}

// ---------- map, picker, flat-mode pause & level select ----------
const TREE = (x: number, y: number, s: number, c = '#6fbb74') =>
    `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-4 0h8v-26h-8z" fill="#8a6246"/><g fill="${c}" stroke="#4d7d4c" stroke-width="2.5"><circle cx="-13" cy="-34" r="14"/><circle cx="13" cy="-33" r="13"/><circle cy="-48" r="18"/></g></g>`,
  LOCK = '<svg class="lock" viewBox="0 0 24 24"><path d="M8 11V8a4 4 0 018 0v3"/><rect x="5" y="11" width="14" height="9" rx="2.5"/></svg>',
  FLAG =
    '<svg class="flag" viewBox="0 0 30 40"><path d="M6 38V4" stroke="#8a6246" stroke-width="4"/><path d="M6 4l20 7-20 8z" fill="#ff8a5c" stroke="#b5502f" stroke-width="2"/></svg>';

export function map() {
  clearPile();
  nav.show('map');
  paintSky(1);
  const at = upTo(),
    total = Math.max(LEVELS.length, at + 1),
    gap = 112,
    groups = Math.ceil(total / 4),
    band = 4 * gap + 190,
    X = (i: number) => 50 + 25 * Math.sin(i * 1.15),
    Y = (i: number) => Math.floor(i / 4) * band + 118 + (i % 4) * gap,
    T = $('map'),
    colors = ['#a8d98c', '#9fd8a0', '#b6d594', '#d3d987', '#94d6a8', '#8fb7a4', '#c2e2f2'];
  let h = '';
  for (let g = 0; g < groups; g++) {
    const f = g % 2 ? 'translate(360 0) scale(-1 1)' : '';
    h += `<div class="isle" style="top:${g * band}px;height:${band}px"><svg viewBox="0 0 360 ${band}" preserveAspectRatio="none"><g transform="${f}"><path d="M20 90V500Q60 545 96 548 Q130 596 176 566 Q216 604 262 556 Q318 548 342 496V110Z" fill="#b48a66" stroke="#7d5a40" stroke-width="3"/><path d="M34 512Q80 530 104 528T180 544T256 534T330 500" fill="none" stroke="#96704f" stroke-width="9" stroke-linecap="round"/><path d="M22 120Q14 40 88 44Q130 16 190 34Q262 14 304 52Q352 70 342 150Q352 260 338 330Q352 430 334 494Q300 534 232 514Q180 540 122 514Q50 530 24 484Q8 420 24 330Q10 230 22 120Z" fill="${colors[g % colors.length]}" stroke="#5f8f52" stroke-width="3"/><path d="M60 130Q90 80 160 84M210 470Q270 480 296 440" stroke="#ffffff55" stroke-width="12" stroke-linecap="round" fill="none"/>${TREE(58, 128, 1)}${TREE(305, 208, 1.15, '#7cc57c')}${TREE(52, 372, 0.9, g % 3 === 2 ? '#f5a9c0' : '#7cc57c')}${TREE(300, 470, 0.85)}<g fill="#fff">${[
      [290, 110],
      [70, 230],
      [308, 320],
      [92, 470],
      [250, 60]
    ]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5"/><circle cx="${x + 9}" cy="${y + 5}" r="4" fill="#ffd75e"/>`)
      .join(
        ''
      )}</g></g>${g < groups - 1 ? `<g stroke="#7d5a40" stroke-width="3" fill="#c79a6d">${[0, 1, 2, 3, 4, 5, 6].map(q => `<rect x="156" y="${522 + q * 17}" width="48" height="13" rx="4"/>`).join('')}</g>` : ''}</svg><b class="pill">${ISLANDS[g % ISLANDS.length].name}</b></div>`;
  }
  h += `<svg class="path" viewBox="0 0 100 ${groups * band}" preserveAspectRatio="none">${Array.from(
    { length: groups },
    (_, g) =>
      `<path vector-effect="non-scaling-stroke" d="M${[0, 1, 2, 3]
        .map(q => g * 4 + q)
        .filter(i => i < total)
        .map(i => X(i) + ' ' + Y(i))
        .join('L')}"/>`
  ).join('')}</svg>`;
  for (let i = 0; i < total; i++) {
    const d = Save.done[i];
    h += `<button class="stop ${d ? 'has' : i === at ? 'now' : 'off'}" data-i="${i}" style="left:${X(i)}%;top:${Y(i)}px" ${i > at ? 'disabled' : ''} aria-label="Level ${i + 1}${d ? ', ' + d + ' of 3 stars' : i > at ? ', locked' : ''}">${i + 1}${d ? `<img alt="" src="${animalPic(i)}"><span>${[0, 1, 2].map(q => `<svg viewBox="0 0 24 24" class="${q < d ? '' : 'dim'}">${STAR}</svg>`).join('')}</span>` : i === at ? FLAG : LOCK}</button>`;
  }
  T.innerHTML = `<div id="trail" style="height:${groups * band}px">${h}</div>`;
  T.scrollTop = Y(at) - T.clientHeight / 2;
  $('mapn').textContent = at ? at + ' rescued' : 'Rescue map';
}

export function mpause() {
  const m = Flat.mode!,
    id = m.id,
    i = m.level;
  menu('Paused', [
    [id === 'drop' ? 'Start again' : 'Restart level', () => nav.play(id, i), 'bark'],
    ...(id === 'drop'
      ? [[i >= 100000 ? 'Play Free Drop' : 'Play Daily Drop', () => nav.play('drop', i >= 100000 ? 0 : DAY())] as Item]
      : [['Choose a level', () => levels(id as Levelled)] as Item]),
    ['All games', picker]
  ]);
  $('vr').lastChild!.textContent = 'Resume';
}

export function levels(id: Levelled) {
  const q = Save.modes[id].done,
    top = App.next(id);
  modal('Choose a level', '<div id="levels"></div>', [['Back', mpause]]);
  for (let i = 0; i <= Math.max(top, 19); i++) {
    const b = document.createElement('button'),
      s = document.createElement('small');
    s.textContent = q[i] ? '★'.repeat(q[i]) : i === top ? 'next' : '\u00a0';
    b.append(String(i + 1), s);
    b.disabled = !q[i] && i !== top;
    if (i === top) b.className = 'sun';
    b.onclick = () => {
      closeModal();
      Sound.tick();
      nav.play(id, i);
    };
    $('levels').append(b);
  }
}

const PAW =
  '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="16" rx="5.6" ry="4.6"/><ellipse cx="5" cy="10.5" rx="2.2" ry="2.9"/><ellipse cx="19" cy="10.5" rx="2.2" ry="2.9"/><ellipse cx="9.2" cy="6" rx="2.2" ry="3"/><ellipse cx="14.8" cy="6" rx="2.2" ry="3"/></svg>';

function LUG_ART(g: G2, W: number, H: number) {
  [0, 0, 0].forEach((_, i) => {
    const x = W * (0.3 + i * 0.2),
      y = H * (0.5 - (i === 1 ? 0.2 : 0.06)),
      s = H * 0.42;
    g.save();
    g.translate(x, y);
    g.rotate((i - 1) * 0.16);
    g.drawImage(Trio.tile('teddy', false), -s / 2, -s * 0.54, s, s * 1.08);
    g.restore();
  });
}

function art(m: ModeId, c: HTMLCanvasElement) {
  // the picture on each game's card
  const g = c.getContext('2d')!,
    W = c.width / 2,
    H = c.height / 2;
  g.scale(2, 2);
  const sky = g.createLinearGradient(0, 0, 0, H),
    im = (q: HTMLCanvasElement, x: number, y: number, s: number) => g.drawImage(q, x - s / 2, y - s / 2, s, s);
  sky.addColorStop(0, { crate: '#c9ecdf', stacks: '#cfe9fb', snack: '#ffe3d6', trio: '#fbe6bd', drop: '#cfeafa', starlight: '#24295c' }[m]);
  sky.addColorStop(1, m === 'starlight' ? '#463d84' : '#fffaf0');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  g.lineCap = g.lineJoin = 'round';
  const hill = (col: string) => {
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(W / 2, H * 1.12, W * 0.62, H * 0.42, 0, 0, 7);
    g.fill();
  };
  if (m === 'crate') {
    hill('#9ad67f');
    im(
      shot('sleepy', () => new THREE.Mesh(Cubes.geo('sleepy'), Cubes.mat), 0.62, 0.42),
      W * 0.3,
      H * 0.6,
      H * 0.85
    );
    im(
      shot('shy', () => new THREE.Mesh(Cubes.geo('shy'), Cubes.mat), 0.62, 0.42),
      W * 0.7,
      H * 0.62,
      H * 0.85
    );
    im(App.body(clampN(upTo() - 1, 0, 23)), W * 0.5, H * 0.5, H * 0.92);
  }
  if (m === 'stacks') {
    const hex = (x: number, y: number, r: number, col: string, edge: string) => {
      g.beginPath();
      for (let i = 0; i < 6; i++)
        g.lineTo(x + Math.cos((i * Math.PI) / 3 + Math.PI / 6) * r, y + Math.sin((i * Math.PI) / 3 + Math.PI / 6) * r * 0.62);
      g.closePath();
      g.fillStyle = col;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = edge;
      g.stroke();
    };
    (
      [
        [0.24, 0.8, 4, 0, '#ffb27a', '#b5653a'],
        [0.76, 0.8, 5, 1, '#9db8e8', '#4f69a0'],
        [0.5, 0.92, 7, 5, '#fbdfe6', '#c07f92']
      ] as [number, number, number, number, string, string][]
    ).forEach(([x, y, n, who, col, e]) => {
      for (let i = 0; i < n; i++) hex(W * x, H * y - i * H * 0.075, H * 0.27, col, e);
      im(App.head(who), W * x, H * y - (n - 1) * H * 0.075 - H * 0.06, H * 0.42);
    });
  }
  if (m === 'snack') {
    g.lineWidth = 6;
    g.strokeStyle = '#b07a4c';
    g.beginPath();
    g.moveTo(W * 0.3, 0);
    g.quadraticCurveTo(W * 0.4, H * 0.2, W * 0.42, H * 0.34);
    g.moveTo(W * 0.56, 0);
    g.lineTo(W * 0.43, H * 0.34);
    g.stroke();
    const b = H * 0.15;
    g.fillStyle = '#ff9db0';
    g.beginPath();
    g.arc(W * 0.42, H * 0.44, b, 0, 7);
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = '#8a4a5a';
    g.stroke();
    g.strokeStyle = '#fff';
    g.lineWidth = 5;
    g.beginPath();
    for (let i = 0; i < 26; i++) g.lineTo(W * 0.42 + (Math.cos(i * 0.5) * i * b) / 32, H * 0.44 + (Math.sin(i * 0.5) * i * b) / 32);
    g.stroke();
    im(App.body(3), W * 0.68, H * 0.66, H * 0.82);
  }
  if (m === 'trio') {
    g.fillStyle = '#a8693f';
    g.strokeStyle = '#6a4331';
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(W * 0.1, H * 0.5, W * 0.8, H * 0.4, 12);
    g.fill();
    g.stroke();
    g.fillStyle = '#7b4a2f';
    g.beginPath();
    g.roundRect(W * 0.15, H * 0.56, W * 0.7, H * 0.27, 8);
    g.fill();
    LUG_ART(g, W, H);
  }
  if (m === 'drop') {
    g.fillStyle = '#e8c394';
    g.strokeStyle = '#6a4331';
    g.lineWidth = 5;
    g.beginPath();
    g.roundRect(W * 0.16, H * 0.34, W * 0.68, H * 0.62, 8);
    g.fill();
    g.stroke();
    im(App.head(1), W * 0.33, H * 0.74, H * 0.56);
    im(App.head(0), W * 0.54, H * 0.77, H * 0.5);
    im(App.head(5), W * 0.72, H * 0.78, H * 0.42);
    im(App.head(6), W * 0.5, H * 0.22, H * 0.36);
  }
  if (m === 'starlight') {
    for (const [x, y, r] of [
      [0.14, 0.22, 3],
      [0.48, 0.16, 4],
      [0.86, 0.26, 3],
      [0.52, 0.84, 3.5],
      [0.24, 0.78, 2.5]
    ])
      Flat.star(g, W * x, H * y, r);
    const ribbon = (col: string, pts: [number, number][]) => {
      g.strokeStyle = col + '55';
      g.lineWidth = 14;
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(W * x, H * y) : g.moveTo(W * x, H * y)));
      g.stroke();
      g.strokeStyle = col;
      g.lineWidth = 6;
      g.stroke();
      g.strokeStyle = '#fffaf0cc';
      g.lineWidth = 2;
      g.stroke();
    };
    ribbon('#ff8e6b', [
      [0.22, 0.36],
      [0.5, 0.36],
      [0.5, 0.66],
      [0.78, 0.66]
    ]);
    ribbon('#ffd859', [
      [0.22, 0.7],
      [0.36, 0.7],
      [0.36, 0.52],
      [0.78, 0.32]
    ]);
    im(App.head(0), W * 0.22, H * 0.36, H * 0.42);
    im(App.head(0), W * 0.78, H * 0.66, H * 0.42);
    im(App.head(6), W * 0.22, H * 0.7, H * 0.4);
    im(App.head(6), W * 0.78, H * 0.32, H * 0.4);
  }
}

export function picker() {
  clearPile();
  nav.clearCrate();
  nav.show('modes');
  tint('#fff6e6', '#f6d9b4');
  Sky.set('petals');
  const day = App.today(),
    n = day.won.length;
  $('stamps').innerHTML = [0, 1, 2, 3, 4].map(i => (i < n ? `<span class="on">${PAW}</span>` : `<span>+${DAILY[i]}</span>`)).join('');
  $('stamps').setAttribute('role', 'img');
  $('stamps').setAttribute('aria-label', n + ' of 5 daily stamps');
  $('stampt').textContent =
    n === 5
      ? 'All five stamped! New bonuses tomorrow.'
      : n
        ? `Win ${5 - n} more today to open the Lost Luggage chest.`
        : 'Win all five today to open a chest.';
  {
    const d = DAY(),
      a = Animals.of(d),
      done = Save.done[d],
      c = document.createElement('canvas'),
      b = document.createElement('b'),
      p = document.createElement('small'),
      q = document.createElement('span');
    c.width = c.height = 192;
    const g = c.getContext('2d')!;
    g.drawImage(
      done
        ? shot('g' + a.i, () => Animals.mesh(a.i, true), 0.2, 0.1)
        : shot('gift', () => new THREE.Mesh(Cubes.geo('friend0'), Cubes.mat), 0.62, 0.42),
      0,
      0,
      192,
      192
    );
    const log = dayLog(d),
      k = streak();
    b.textContent = done ? 'Golden ' + a.name + ' is home' : 'Puzzle of the Day';
    p.textContent = log
      ? 'Puzzle ' + Daily.number(d) + (k > 1 ? ', ' + k + ' days in a row' : '') + '. Tap to share.'
      : done
        ? 'A new puzzle lands tomorrow'
        : k
          ? k > 1
            ? k + ' days in a row. Make it ' + (k + 1) + '!'
            : 'Finish it for 2 days in a row'
          : 'Same for everyone, ' + Daily.mood(d) + ' today';
    q.append(b, p);
    $('today').replaceChildren(c, q);
    $('today').classList.toggle('got', !!done);
    // It is a big puzzle, so a new player finds the games first and this below them
    const fresh = !done && App.wins() < 3;
    if (fresh) p.textContent = 'A big one! Best after a few levels';
    $('today').classList.toggle('later', fresh);
    (fresh ? $('cards') : $('stampt')).after($('today'));
  }
  $('cards').replaceChildren(
    ...MODES.map(([id, name, what]) => {
      const b = document.createElement('button'),
        c = document.createElement('canvas'),
        s = document.createElement('small'),
        tag = document.createElement('em');
      c.width = 620;
      c.height = id === 'drop' ? 248 : 356;
      art(id, c);
      s.textContent = what;
      b.append(c, name, s);
      const at = id === 'crate' ? (Save.cur ? Save.cur.i : upTo()) : id === 'drop' ? 0 : App.next(id);
      s.textContent = id === 'drop' ? (App.best() ? 'Best ' + App.best() : what) : at ? 'Level ' + (at + 1) : what;
      if (!day.won.includes(id)) {
        tag.textContent = '+' + DAILY[n] + ' fluff';
        b.append(tag);
      }
      b.onclick = () => {
        Sound.wake();
        Sound.tick();
        nav.enter(id);
      };
      return b;
    })
  );
  const sec = $('secret');
  sec.hidden = !Save.secret;
  if (Save.secret) {
    const c = document.createElement('canvas'),
      b = document.createElement('b'),
      s = document.createElement('small'),
      q = document.createElement('span'),
      at = App.next('starlight');
    c.width = 368;
    c.height = 216;
    art('starlight', c);
    b.textContent = '★ Starlight';
    s.textContent = at ? 'Secret game · Level ' + (at + 1) : 'Secret game · Connect the starry twins';
    q.append(b, s);
    sec.replaceChildren(c, q);
    sec.onclick = () => {
      Sound.wake();
      Sound.tick();
      nav.enter('starlight');
    };
  }
  $('picker').scrollTop = 0;
  if (day.chest) leave(picker);
}

// ---------- between games: the chest, the ending, the secret, the home screen card. Never during play ----------
export function leave(go: () => void) {
  const d = App.today(),
    on = () => leave(go);
  if (d.chest) {
    d.chest = false;
    keep();
    return nav.chest(on);
  }
  if (Save.done[24] && !Save.ended) {
    Save.ended = true;
    keep();
    return nav.endingComic(on);
  }
  if (!Save.secret && (Save.done[27] || Save.keeps.length >= 4)) return unlockSecret(on);
  go();
  // The first wins belong to the animals, so this waits a little, and for the map or the game list to open
  if (Phone.can && !Save.app && App.wins() >= 3 && ['map', 'modes'].includes(document.body.dataset.s!)) Phone.card();
}
