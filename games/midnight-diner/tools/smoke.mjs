// Behaviour smoke tests for MIDNIGHT DINER.
// Runs the shipped index.html inside a Node VM with a stub DOM, drives the real
// update loop, and asserts game rules + render sanity. No browser required.
//   node tools/smoke.mjs
import fs from 'node:fs';
import { loadGame } from './render.mjs';

let pass = 0, fail = 0;
const failures = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; failures.push(name + (extra ? ' — ' + extra : '')); console.log(`  FAIL  ${name} ${extra}`); }
}
function near(a, b, tol = 0.001) { return Math.abs(a - b) <= tol; }
function info(msg) { console.log('  info  ' + msg); }

const PAGE = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function boot() {
  const g = loadGame();
  const MD = g.__MD;
  MD.buildWorld();
  MD.REN.staticSprites = MD.REN.sprites.length;
  MD.startGame();
  return { g, MD, G: MD.G, P: MD.P, IN: MD.IN, REN: MD.REN };
}

function step(MD, seconds, dt = 1 / 60) {
  const n = Math.max(1, Math.round(seconds / dt));
  for (let i = 0; i < n; i++) MD.update(dt);
}

function put(MD, x, z, yaw) { MD.P.x = x; MD.P.z = z; MD.P.yaw = yaw; }

console.log('\nMIDNIGHT DINER — smoke tests\n');

// ---------------------------------------------------------------- world ----
{
  const { MD, REN } = boot();
  ok('world builds geometry', REN.geo.length > 500, `${REN.geo.length} quads`);
  ok('static glow sprites exist', REN.staticSprites > 4, `${REN.staticSprites}`);
  ok('palette + textures present', !!MD.TEX.floor && !!MD.TEX.night && !!MD.TEX.menu);
  const mipsOk = MD.TEX.floor.mips.length > 2;
  ok('textures have mip chains', mipsOk, `${MD.TEX.floor.mips.length} levels`);
}

// --------------------------------------------------------------- render ----
{
  const { MD, REN, G } = boot();
  G.spawnT = 999;
  const before = new Set();
  MD.renderFrame();
  let nonBlack = 0;
  for (let i = 0; i < REN.fb.length; i++) { before.add(REN.fb[i]); if ((REN.fb[i] & 0x00ffffff) !== 0) nonBlack++; }
  ok('frame renders content', nonBlack > REN.fb.length * 0.5, `${nonBlack}/${REN.fb.length} lit px`);
  ok('frame has colour variety', before.size > 400, `${before.size} unique colours`);
  // every menu-ish mode must draw without throwing
  for (const mode of ['title', 'howto', 'pause', 'over', 'play']) {
    G.mode = mode;
    let threw = null;
    try { MD.renderFrame(); } catch (e) { threw = e; }
    ok(`draw ${mode} screen`, !threw, threw ? threw.message : '');
  }
}

// ------------------------------------------------------------- movement ----
{
  const { MD, G, P, IN } = boot();
  G.spawnT = 999;
  IN.keys['w'] = true;
  step(MD, 4);
  ok('walking into the station wall is blocked', P.z >= -6.16, `z=${P.z.toFixed(2)}`);
  ok('player stays inside the aisle (z)', P.z >= -6.16 && P.z <= -4.94, `z=${P.z.toFixed(2)}`);
  IN.keys['w'] = false;
  IN.keys['s'] = true;
  step(MD, 4);
  IN.keys['s'] = false;
  ok('walking into the counter is blocked', P.z <= -4.94, `z=${P.z.toFixed(2)}`);
  IN.keys['w'] = false;
  IN.keys['d'] = true;
  step(MD, 6);
  IN.keys['d'] = false;
  ok('player stays inside the aisle (x)', P.x <= 5.16 && P.x >= -5.16, `x=${P.x.toFixed(2)}`);
  const camY = MD.REN.cam.y;
  ok('camera height looks sane', camY > 1.5 && camY < 1.75, camY.toFixed(2));
}

// ------------------------------------------------------------- stations ----
{
  const { MD, G, P, IN } = boot();
  G.spawnT = 999;
  const grill = MD.STATIONS[0];
  put(MD, grill.x, -5.8, Math.PI);
  step(MD, 0.1);
  ok('station comes into focus when facing it', !!G.focus && G.focus.type === 'station');

  // hold and release inside the green band -> item produced
  IN.hold = true;
  step(MD, 0.05);
  ok('holding starts an action', !!G.action, G.action ? '' : 'no action');
  const a = G.action;
  const targetT = a.c * a.dur;
  step(MD, Math.max(0, targetT - a.t - 0.02));
  IN.hold = false;
  step(MD, 1 / 60);
  ok('release in the band yields an item', G.tray.length === 1, `${G.tray.length} on tray`);
  ok('perfect timing is marked perfect', G.tray[0] && G.tray[0].q === 2, G.tray[0] ? 'q=' + G.tray[0].q : '');
  ok('item matches the station', G.tray[0] && G.tray[0].item === 'burger');

  // releasing far outside the band ruins the item
  IN.hold = true;
  step(MD, 0.05);
  IN.hold = false;
  step(MD, 1 / 60);
  ok('early release ruins the item', G.tray.length === 1, `${G.tray.length} on tray`);

  // holding past the end burns it
  IN.hold = true;
  step(MD, 0.05);
  step(MD, (G.action ? G.action.dur : 1.6) + 0.15);
  ok('holding too long burns the item', G.tray.length === 1 && !G.action, `${G.tray.length}`);
  IN.hold = false;
  step(MD, 0.05);
}

// ----------------------------------------------------------- tray limits ----
{
  const { MD, G, IN } = boot();
  G.spawnT = 999;
  G.tray = [{ item: 'burger', q: 1 }, { item: 'fries', q: 1 }, { item: 'drink', q: 1 }, { item: 'burger', q: 1 }];
  const grill = MD.STATIONS[0];
  put(MD, grill.x, -5.8, Math.PI);
  step(MD, 0.05);
  IN.hold = true;
  step(MD, 0.2);
  ok('a full tray blocks new cooking', !G.action, G.action ? 'action started' : '');
  IN.hold = false;
}

// ---------------------------------------------------------------- serve ----
{
  const { MD, G } = boot();
  G.spawnT = 999;
  G.customers.length = 0;
  const mk = (slot, order, patience = 20) => {
    const s = MD.SLOTS[slot];
    G.customers.push({ slot, variant: 0, order, patience, maxPatience: 26, state: 'wait', st: 0,
      x: s.x, z: s.z, path: [[s.x, s.z]], wp: 0, animT: 0, mood: 0, flash: 0 });
    return G.customers[G.customers.length - 1];
  };
  const guest = mk(1, ['burger', 'drink']);
  G.tray = [{ item: 'burger', q: 2 }];
  put(MD, 0, -5.0, 0);
  step(MD, 0.05);
  ok('guest comes into focus across the counter', !!G.focus && G.focus.type === 'customer');
  MD.IN.hold = true;
  step(MD, 0.05);
  MD.IN.hold = false;
  step(MD, 0.05);
  ok('partial order is refused', G.score === 0 && guest.state === 'wait', `state=${guest.state}`);

  G.tray = [{ item: 'burger', q: 2 }, { item: 'drink', q: 2 }];
  MD.IN.hold = true;
  step(MD, 0.05);
  MD.IN.hold = false;
  step(MD, 0.05);
  ok('full order is served', guest.state === 'toseat', `state=${guest.state}`);
  ok('score is awarded', G.score > 0, `$${G.score}`);
  ok('tray is cleared on serve', G.tray.length === 0, `${G.tray.length} left`);
  ok('streak and stats update', G.streak === 1 && G.stats.served === 1);
  step(MD, 2.5);
  ok('served guest walks to a table', guest.state === 'eat' || guest.state === 'toseat', guest.state);
  step(MD, 3.0);
  ok('guest sits down to eat', guest.state === 'eat' || guest.state === 'leave', guest.state);
}

// ------------------------------------------------------------- patience ----
{
  const { MD, G } = boot();
  G.spawnT = 999;
  G.customers.length = 0;
  const s = MD.SLOTS[0];
  G.customers.push({ slot: 0, variant: 1, order: ['fries'], patience: 1.0, maxPatience: 20, state: 'wait', st: 0,
    x: s.x, z: s.z, path: [[s.x, s.z]], wp: 0, animT: 0, mood: 0, flash: 0 });
  const hearts0 = G.hearts;
  step(MD, 3.2);
  ok('patience running out costs a heart', G.hearts === hearts0 - 1, `${G.hearts}`);
  ok('angry guest resets the streak', G.streak === 0);
  ok('angry state shows on the guest',
    G.customers.length === 0 || G.customers[0].state === 'angry' || G.customers[0].state === 'leave',
    G.customers.length ? G.customers[0].state : 'gone');
}

// ------------------------------------------------------------ game over ----
{
  const { MD, G } = boot();
  G.spawnT = 999;
  G.hearts = 1;
  G.customers.length = 0;
  const s = MD.SLOTS[0];
  G.customers.push({ slot: 0, variant: 1, order: ['fries'], patience: 0.3, maxPatience: 20, state: 'wait', st: 0,
    x: s.x, z: s.z, path: [[s.x, s.z]], wp: 0, animT: 0, mood: 0, flash: 0 });
  step(MD, 1.0);
  ok('running out of hearts ends the shift', G.mode === 'over', G.mode);
  ok('best score is kept', G.best >= G.score);
}

// --------------------------------------------------------------- spawns ----
{
  const { MD, G } = boot();
  G.spawnT = 0.1;
  step(MD, 0.4);
  ok('guests arrive on the timer', G.customers.length === 1, `${G.customers.length}`);
  step(MD, 3.0);
  ok('guest walks to the counter', G.customers[0].state === 'wait' || G.customers[0].state === 'walk');
  // fill every slot: no fourth guest
  G.customers.length = 0;
  G.spawnT = 0.05;
  step(MD, 0.2);
  G.spawnT = 0.05;
  step(MD, 0.2);
  G.spawnT = 0.05;
  step(MD, 0.2);
  ok('the counter holds at most three guests', G.customers.length <= 3, `${G.customers.length}`);
}

// ------------------------------------------------------------- levelling ----
{
  const { MD, G } = boot();
  G.spawnT = 999;
  G.served = 3;
  G.customers.length = 0;
  G.tray = [{ item: 'fries', q: 2 }];
  const s = MD.SLOTS[2];
  G.customers.push({ slot: 2, variant: 2, order: ['fries'], patience: 20, maxPatience: 26, state: 'wait', st: 0,
    x: s.x, z: s.z, path: [[s.x, s.z]], wp: 0, animT: 0, mood: 0, flash: 0 });
  put(MD, s.x, -5.0, 0);
  MD.IN.hold = true;
  step(MD, 0.05);
  MD.IN.hold = false;
  step(MD, 0.05);
  ok('serving four guests raises the level', G.level === 2, `lv=${G.level}`);
  ok('level pop is triggered', !!G.announcement);
}

// ------------------------------------------------------- full order loop ----
{
  const { MD, G } = boot();
  G.spawnT = 0.2;
  step(MD, 0.4);                       // a guest arrives
  step(MD, 8.0);                       // and walks to the counter
  const guest = G.customers[0];
  ok('guest reaches a counter spot', !!guest && guest.state === 'wait', guest ? guest.state : 'none');
  if (guest) {
    // cook each item the order needs, teleporting between stations (movement
    // itself is covered above); perfect release timing is computed from state
    for (const itemKey of guest.order) {
      const st = MD.STATIONS.find((x) => x.item === itemKey);
      put(MD, st.x, -5.8, Math.PI);
      step(MD, 0.05);
      MD.IN.hold = true;
      step(MD, 0.05);
      const a = G.action;
      if (!a) { ok('station accepted the action for ' + itemKey, false); break; }
      const target = a.c * a.dur;
      step(MD, Math.max(0, target - a.t - 0.015));
      MD.IN.hold = false;
      step(MD, 0.05);
      ok('cooked ' + itemKey, G.tray.some((t) => t.item === itemKey), G.tray.map((t) => t.item).join(','));
    }
    put(MD, guest.x, -5.0, 0);
    step(MD, 0.05);
    MD.IN.hold = true;
    step(MD, 0.05);
    MD.IN.hold = false;
    step(MD, 0.05);
    ok('complete loop serves the full order', guest.state === 'toseat', guest.state);
    ok('complete loop pays out', G.score > 0, '$' + G.score);
  }
}

// ------------------------------------------------- wallpaper alignment ----
{
  const { MD } = boot();
  const TEX = MD.TEX, REN = MD.REN;
  const seen = new Map();
  let mismatched = 0;
  for (const q of REN.geo) {
    if (!q.t) continue;
    const nm = q.t === TEX.wall ? 'wall' : q.t === TEX.vinyl ? 'vinyl' : q.t === TEX.floor ? 'floor' : q.t === TEX.tile ? 'tile' : null;
    if (!nm) continue;
    for (let i = 0; i < 4; i++) {
      const key = nm + q.nx + q.ny + q.nz + ':' +
        q.p[i * 3].toFixed(2) + ',' + q.p[i * 3 + 1].toFixed(2) + ',' + q.p[i * 3 + 2].toFixed(2);
      const uv = q.uv[i * 2].toFixed(1) + ',' + q.uv[i * 2 + 1].toFixed(1);
      if (!seen.has(key)) seen.set(key, uv);
      else if (seen.get(key) !== uv) mismatched++;
    }
  }
  ok('wallpaper/tile seams line up', mismatched === 0, `${mismatched} mismatched corners of ${seen.size}`);
}

// ----------------------------------------------------------- walk cycles ----
{
  const { MD } = boot();
  const F = MD.PERSON_FRAMES[0];
  const diff = (a, b) => {
    let n = 0;
    for (let i = 0; i < a.d.length; i++) if (a.d[i] !== b.d[i]) n++;
    return n;
  };
  ok('walking frames differ from standing', diff(F.walk[0], F.idle[0]) > 40, `${diff(F.walk[0], F.idle[0])} px`);
  ok('the two walk steps differ', diff(F.walk[0], F.walk[1]) > 40, `${diff(F.walk[0], F.walk[1])} px`);
}

// ------------------------------------------------- shift clock + daylight ----
{
  const { MD, G } = boot();
  G.shiftLen = 600;
  G.shiftT = 0; G.dayT = 0; MD.applyDaylight(0);
  const morning = MD.SKY.length ? MD.SKY[0].sr + MD.SKY[0].sg * 2 + MD.SKY[0].sb * 3 : 0;
  MD.applyDaylight(1);
  const night = MD.SKY.length ? MD.SKY[0].sr + MD.SKY[0].sg * 2 + MD.SKY[0].sb * 3 : 0;
  ok('the sky changes from morning to night', MD.SKY.length > 0 && morning !== night, `${morning} -> ${night}`);
  ok('the shift is ten minutes by default', MD.KNOBS.shiftLen === 600, String(MD.KNOBS.shiftLen));
  G.shiftT = 0; G.dayT = 0; MD.applyDaylight(0);
}

// ------------------------------------------------------- look direction ----
{
  const { MD, P, IN } = boot();
  P.yaw = 0;
  IN.lookX = 0.25; IN.lookY = 0;
  MD.update(1 / 60);
  ok('dragging right turns right', P.yaw > 0, `yaw ${P.yaw.toFixed(3)}`);

  P.yaw = 0; P.pitch = 0;
  IN.lookY = 0.25; IN.lookX = 0;
  MD.update(1 / 60);
  ok('dragging down looks down', P.pitch < 0, `pitch ${P.pitch.toFixed(3)}`);

  P.yaw = 0; P.pitch = 0;
  IN.keys['arrowright'] = true;
  step(MD, 0.3);
  IN.keys['arrowright'] = false;
  ok('right arrow turns right', P.yaw > 0.2, `yaw ${P.yaw.toFixed(3)}`);

  P.yaw = 0;
  IN.keys['arrowleft'] = true;
  step(MD, 0.3);
  IN.keys['arrowleft'] = false;
  ok('left arrow turns left', P.yaw < -0.2, `yaw ${P.yaw.toFixed(3)}`);

  // eased panning: the camera trails the aim, then settles onto it
  const { REN } = MD;
  P.yaw = 0; P.yawS = 0; IN.lookX = 0.6;
  MD.update(1 / 60);
  const lag = Math.abs(REN.cam.yaw - P.yaw);
  step(MD, 0.4);
  const settle = Math.abs(REN.cam.yaw - P.yaw);
  ok('the camera eases into a pan', lag > 0.02 && settle < 0.01, `lag ${lag.toFixed(3)} -> ${settle.toFixed(4)}`);
}

// --------------------------------------------------- landscape / delivery ----
{
  const { MD } = boot();
  MD.setSharp(2);
  ok('sharp mode keeps the logical layout size', MD.REN.W === 320 && MD.REN.RW === 640, `${MD.REN.RW}x${MD.REN.RH}`);
  MD.setSharp(1);
  ok('pixel mode returns to 1x', MD.REN.RW === 320, `${MD.REN.RW}x${MD.REN.RH}`);
  ok('the page ships a landscape gate', /id="rotate"/.test(PAGE), 'no #rotate element');
  ok('the page ships a boot-failure report', /id="boot-msg"/.test(PAGE), 'no #boot-msg element');
}

// -------------------------------------------------------------- perf-ish ----
{
  const { MD, REN, G } = boot();
  G.spawnT = 999;
  MD.setSharp(1);
  for (let i = 0; i < 8; i++) MD.renderFrame();
  let t0 = process.hrtime.bigint();
  for (let i = 0; i < 60; i++) MD.renderFrame();
  const ms1 = Number(process.hrtime.bigint() - t0) / 1e6 / 60;
  ok('render budget under 16ms/frame at 1x', ms1 < 16, `${ms1.toFixed(2)} ms/frame @ ${REN.RW}x${REN.RH}`);
  ok('1x renders logical pixels', REN.RW === REN.W && REN.RH === REN.H, `${REN.RW}x${REN.RH}`);
  MD.setSharp(2);
  ok('sharp mode doubles the render resolution', REN.RW === REN.W * 2 && REN.RH === REN.H * 2, `${REN.RW}x${REN.RH}`);
  for (let i = 0; i < 6; i++) MD.renderFrame();
  t0 = process.hrtime.bigint();
  for (let i = 0; i < 40; i++) MD.renderFrame();
  const ms2 = Number(process.hrtime.bigint() - t0) / 1e6 / 40;
  info(`sharp 2x render: ${ms2.toFixed(2)} ms/frame`);
  console.log(`  info  ${REN.geo.length} quads, ${REN.W}x${REN.H} logical, ${ms1.toFixed(2)} ms/frame at 1x`);
}

console.log(`\n${pass} passed, ${fail} failed\n`);
if (fail) { for (const f of failures) console.log('  - ' + f); process.exit(1); }
