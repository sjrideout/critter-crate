import type { Page } from '@playwright/test';
import { test, expect } from './site';

// Solves a crate by tapping it on screen, always taking the solver's next step from wherever the crate is now.
async function solveCrate(page: Page) {
  await page.waitForFunction(() => __crate.anims === 0, null, { timeout: 60_000 });
  return page.evaluate(async () => {
    const C = __crate,
      tried: Record<number, boolean> = {};
    for (let n = 0; n < 300; n++) {
      const G = C.G;
      if (!G.s.left.size) return 'won';
      const plan = G.p.solve(G.s, 6000);
      if (!Array.isArray(plan)) return 'solver says ' + plan;
      let id = plan[0],
        view = C.viewFor(id);
      const b = G.p.blocks[id];
      if ((!view || tried[id]) && b.k === 'friend') view = C.viewFor((id = b.mate));
      if (!view) return 'no way to see cube ' + id;
      Object.assign(C.orbit, { yaw: view.yaw, pitch: view.pitch, vy: 0, vp: 0, aim: null });
      C.under(0, 0); // points the camera
      const at = C.home(G.p.blocks[id]).project(C.cam),
        x = ((at.x + 1) / 2) * innerWidth,
        y = ((1 - at.y) / 2) * innerHeight,
        hit = C.under(x, y);
      if (hit?.userData.id !== id) tried[id] = true;
      C.press(x, y);
      if (n % 5 === 0) await new Promise(r => setTimeout(r, 0));
    }
    return 'gave up';
  });
}

const MET = { story: true, app: true, met: ['sleepy', 'friend', 'shy', 'dizzy', 'frost'] };

for (const level of [1, 3, 9, 15, 25, 28])
  test(`Crate Rescue: level ${level} can be won by tapping`, async ({ page, start }) => {
    await start({ ...MET, done: {} });
    await page.evaluate(i => __crate.openLevel(i), level - 1);
    expect(await solveCrate(page)).toBe('won');
    await expect(page.locator('body')).toHaveAttribute('data-s', 'won');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('critter-crate')!).done)).toHaveProperty(String(level - 1));
  });

// Levels were remade once, so a crate put aside before that no longer fits. It starts over, and everything earned stays.
test('Crate Rescue: a crate put aside in an older version starts over', async ({ page, start }) => {
  const old = { i: 8, left: [3, 25, 40, 60], awake: [], m: 20, spare: 1, hints: 0, more: false, slips: [] };
  await start({ ...MET, done: { 0: 3, 1: 3, 2: 2, 3: 3, 4: 3, 5: 1, 6: 3, 7: 2 }, cur: old, fluff: 55 });
  await page.evaluate(() => __crate.enter('crate'));
  const got = await page.evaluate(() => ({
    i: __crate.G.i,
    all: __crate.G.s.left.size === __crate.G.p.blocks.length,
    spare: __crate.G.spare
  }));
  expect(got).toEqual({ i: 8, all: true, spare: 3 });
  expect(await solveCrate(page)).toBe('won');
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('critter-crate')!));
  expect(save.done).toMatchObject({ 5: 1, 7: 2, 8: 3 });
  expect(save.fluff).toBeGreaterThanOrEqual(55);
});
test('Crate Rescue: a crate put aside in this version carries on', async ({ page, start }) => {
  await start({ ...MET, done: { 0: 3 } });
  await page.evaluate(() => __crate.openLevel(4));
  await page.waitForFunction(() => __crate.anims === 0, null, { timeout: 60_000 });
  const left = await page.evaluate(() => {
    const id = __crate.G.p.moves(__crate.G.s)[0];
    __crate.tapCube(id);
    __crate.tapCube(id);
    return __crate.G.s.left.size;
  });
  await page.reload();
  await page.waitForFunction(() => globalThis.__crate?.mode === 'title');
  await page.evaluate(() => __crate.enter('crate'));
  expect(await page.evaluate(() => __crate.G.s.left.size)).toBe(left);
});

test('a new player finds the games first, and the Puzzle of the Day below them', async ({ page, start }) => {
  await start({ story: true, done: { 0: 3 }, met: [] });
  const order = () =>
    page.evaluate(() => [...document.querySelector('#picker')!.children].map(e => e.id).filter(id => id === 'today' || id === 'cards'));
  await page.evaluate(() => __crate.picker());
  expect(await order()).toEqual(['cards', 'today']);
  // All the new cubes in one card, not one card each
  await page.locator('#today').tap();
  await expect(page.locator('#vh')).toHaveText('New cubes');
  await page.locator('#vr button').tap();
  await expect(page.locator('#veil')).toBeHidden();
  await page.evaluate(() => {
    for (const i of [1, 2]) __crate.Save.done[i] = 3;
    __crate.picker();
  });
  expect(await order()).toEqual(['today', 'cards']);
});

test('Puzzle of the Day: win it, see the result, and keep the streak', async ({ page, start }) => {
  await page.clock.setFixedTime(new Date('2027-01-06T10:00:00'));
  await start({ ...MET, done: { 0: 3 }, days: { 120823: { m: 40, o: 0, n: 3, t: 1, k: 4, q: '00000000' } } });
  await page.locator('#play').tap();
  await page.locator('#today').tap();
  await expect(page.locator('#lv')).toHaveText('Puzzle 9');
  await page.clock.resume();
  expect(await solveCrate(page)).toBe('won');
  await expect(page.locator('#got')).toContainText('5 days in a row!');
  await page.locator('#wmap').tap();
  await expect(page.locator('#result')).toContainText('Critter Crate, Puzzle of the Day 9');
});

// Plays one level of a flat game with real pointer events on the canvas. Time is stepped by hand, so slow test machines play the same game.
function playFlat([mode, level]: [string, number]) {
  const C = __crate,
    { Flat, Modes } = C,
    M = Modes[mode],
    board = document.getElementById('board')!,
    veil = document.getElementById('veil')!;
  const send = (type: string, x: number, y: number) => {
    const top = document.elementFromPoint(x, y);
    if (type === 'pointerdown' && top !== board) throw new Error(`covered by ${top?.id || top?.className} at ${x},${y}`);
    board.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', bubbles: true }));
  };
  const tap = (x: number, y: number) => (send('pointerdown', x, y), send('pointerup', x, y));
  const drag = (x: number, y: number, a: number, b: number) => {
    send('pointerdown', x, y);
    for (let i = 1; i <= 8; i++) send('pointermove', x + ((a - x) * i) / 8, y + ((b - y) * i) / 8);
    send('pointerup', a, b);
  };
  const run = (n = 1) => {
    while (n-- && veil.hidden) Flat.frame(1 / 60);
  };
  const turns: Record<string, (n: number) => void> = {
    stacks(n) {
      if (M.busy || M.over) return run(6);
      const top = (s: string[]) => s[s.length - 1];
      let best: [number, number, any] | null = null;
      M.G.tray.forEach((t: string[] | null, i: number) => {
        if (t)
          for (const c of M.G.free()) {
            const near = M.G.near(c).filter((q: any) => q.s.length),
              same = near.filter((q: any) => top(q.s) === top(t)).length,
              score = same * 10 - (near.length - same) + Math.random();
            if (!best || score > best[0]) best = [score, i, c];
          }
      });
      const [, i, c] = best!,
        from = M.tray[i],
        to = M.xy(c);
      if (n % 2) drag(from.x, from.y, to.x, to.y + 58);
      else {
        tap(from.x, from.y);
        tap(to.x, to.y);
      }
      run(3);
    },
    trio() {
      if (M.over || M.fly.length) return run(8);
      const t = M.G.hint(400);
      if (!t) return document.querySelector<HTMLButtonElement>('#mfoot button')!.click();
      const at = M.G.shelf.includes(t) ? M.shelfAt(M.G.shelf.indexOf(t)) : M.at(t);
      tap(at.x, at.y);
      run(20);
    },
    snack() {
      if (M.over) return run(6);
      const step = M.def.plan[M.sim.sneezes];
      if (step && M.sim.t >= step[0] - 1e-6) tap(M.ox + (step[1] > 0 ? 60 : 300) * M.k, M.oy + step[2] * M.k);
      run();
    },
    drop() {
      if (M.over || M.wait) return run(4);
      const S = M.S,
        same = S.b.filter((q: any) => q.k === S.now).sort((a: any, b: any) => a.y - b.y)[0],
        x = M.ox + (same ? same.x : 40 + ((S.now * 70) % 220)) * M.k,
        y = M.oy + M.k * 150;
      send('pointerdown', x - 20, y);
      send('pointermove', x, y);
      send('pointerup', x, y);
      run(4);
    },
    starlight() {
      if (M.over) return run(6);
      const pair = M.G.pairs.find((p: any) => !M.G.isPaired(p.id));
      if (!pair) return run(6);
      const pts = pair.solution.map((c: number) => M.xy(c));
      send('pointerdown', pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) send('pointermove', pts[i].x, pts[i].y);
      send('pointerup', pts[pts.length - 1].x, pts[pts.length - 1].y);
      run(10);
    }
  };
  return (async () => {
    C.play(mode, level);
    run(5);
    for (let n = 1; n < 6000; n++) {
      if (n % 40 === 0) await new Promise(r => setTimeout(r, 0));
      if (veil.hidden) {
        turns[mode](n);
        continue;
      }
      const title = document.getElementById('vh')!.textContent!;
      if (/done|Score/.test(title)) return title;
      const buttons = [...document.querySelectorAll<HTMLButtonElement>('#vr button')];
      (buttons.find(b => /Make room|Take three/.test(b.textContent!)) ?? buttons[0]).click(); // full board: use the help it offers
      run(5);
    }
    return 'gave up';
  })();
}

for (const [mode, level, title] of [
  ['stacks', 1, 'Level 1 done!'],
  ['stacks', 2, 'Level 2 done!'],
  ['stacks', 4, 'Level 4 done!'],
  ['stacks', 10, 'Level 10 done!'],
  ['snack', 1, 'Level 1 done!'],
  ['snack', 5, 'Level 5 done!'],
  ['snack', 10, 'Level 10 done!'],
  ['snack', 25, 'Level 25 done!'],
  ['trio', 1, 'Level 1 done!'],
  ['trio', 8, 'Level 8 done!'],
  ['trio', 15, 'Level 15 done!'],
  ['drop', 1, /^Score \d+$/],
  ['starlight', 1, 'Level 1 done!'],
  ['starlight', 6, 'Level 6 done!']
] as const)
  test(`${mode}: level ${level} can be played to the end`, async ({ page, start }) => {
    await start({ ...MET, done: { 0: 3 } });
    expect(await page.evaluate(playFlat, [mode, level - 1] as [string, number])).toMatch(title);
    await expect(page.locator('.st')).toHaveAttribute('aria-label', /of 3 stars/);
  });

// Snack Snapper's levels were remade in January 2027. Stars earned before that stay, and a worse game never takes one away.
test('Snack Snapper: wasted sneezes cost stars, but not the ones already earned', async ({ page, start }) => {
  await start({ ...MET, done: { 0: 3 }, taught: ['snack', 'puff2'], modes: { snack: { done: { 0: 3, 2: 2, 29: 3 }, tries: {} } } });
  const info = await page.evaluate(() => {
    const M = __crate.Modes.snack;
    __crate.play('snack', 0);
    const tap = (way: number, y: number) => {
      const at = [M.ox + (way > 0 ? 60 : 300) * M.k, M.oy + y * M.k];
      M.down(...at);
      M.up(...at);
    };
    for (let i = 0; i < 4; i++) tap(1, 540); // over the grass, where there is nothing to blow
    const from = M.sim.t;
    for (const [t, way, y] of M.def.plan) {
      while (M.sim.t < from + t) __crate.Flat.frame(1 / 60);
      tap(way, y);
    }
    while (!M.over && M.sim.t < 30) __crate.Flat.frame(1 / 60);
    return document.getElementById('minf')!.textContent;
  });
  expect(info).toBe('Sneezes 6/2');
  await expect(page.locator('#vh')).toHaveText('Level 1 done!');
  await expect(page.locator('.st')).toHaveAttribute('aria-label', '1 of 3 stars');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('critter-crate')!).modes.snack.done)).toEqual({ 0: 3, 2: 2, 29: 3 });
});

test('secret game Starlight unlocks by tapping the title critter 5 times and appears in picker', async ({ page, start }) => {
  await start({ ...MET, done: { 0: 3 } });
  await page.evaluate(() => {
    // Tapping the title critter 5 times unlocks the secret game.
    const pos = __crate.home({ x: 0.42, y: 0.36, z: 0.42 }).project(__crate.cam),
      x = ((pos.x + 1) / 2) * innerWidth,
      y = ((1 - pos.y) / 2) * innerHeight;
    for (let i = 0; i < 5; i++) __crate.press(x, y);
  });
  await expect(page.locator('#vh')).toHaveText('A secret in the stars!');
  await page.locator('#vr button').last().tap();
  await expect(page.locator('body')).toHaveAttribute('data-s', 'mini');
  await expect(page.locator('#mlv')).toHaveText('Starlight 1');
  await page.evaluate(() => __crate.picker());
  await expect(page.locator('#secret')).toBeVisible();
  await expect(page.locator('#secret')).toContainText('Starlight');
});

test('Daily Drop opens with a deterministic daily seed and label', async ({ page, start }) => {
  await start({ ...MET, done: { 0: 3 } });
  await page.evaluate(() => __crate.play('drop', __crate.DAY()));
  await expect(page.locator('body')).toHaveAttribute('data-s', 'mini');
  await expect(page.locator('#mlv')).toContainText('Daily · ');
  await expect(page.locator('#mfoot button')).toContainText('Free Drop');
});
