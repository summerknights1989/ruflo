// ---------------------------------------------------------------------------
// Game rules: the shift loop, stations, orders, customers, scoring, effects.
// ---------------------------------------------------------------------------

const TRAY_MAX = 4;
const ITEMS = {
  burger: { name: 'BURGER', icon: () => ICON.burger, color: 0xf0b56e },
  fries: { name: 'FRIES', icon: () => ICON.fries, color: 0xf3c860 },
  drink: { name: 'SODA', icon: () => ICON.drink, color: 0xd94f43 },
};
const ITEM_KEYS = ['burger', 'fries', 'drink'];

// dev tuning knobs (also settable from the URL)
const KNOBS = {
  speed: 2.35,        // walk speed m/s
  patience: 1.0,      // global patience multiplier
  spawn: 1.0,         // spawn interval multiplier
  zone: 1.0,          // timing-window width multiplier
  startLevel: 1,
};

const G = {
  mode: 'title',        // title | howto | play | pause | over
  t: 0,
  score: 0, best: 0, hearts: 3, streak: 0, bestStreak: 0,
  served: 0, level: 1,
  tray: [],
  customers: [],
  action: null,
  focus: null,
  particles: [],
  floaters: [],
  shake: 0,
  spawnT: 2.2,
  levelPop: 0,
  lastResult: null,     // {text, color, t}
  stats: { perfect: 0, good: 0, ruined: 0, served: 0, angry: 0 },
  settings: { music: 0.6, sfx: 0.85, sharp: 0 },   // sharp: 0 = auto, 1 or 2 = forced
  muted: false,
  dev: false,
  fps: 60,
};

const P = { x: 0, z: -6.05, yaw: 0, pitch: 0, vx: 0, vz: 0, bobT: 0, speed: 0 };

const IN = {
  keys: Object.create(null),
  mx: 0, mz: 0,            // touch stick
  lookX: 0, lookY: 0,      // pending look delta (radians)
  hold: false, holdPrev: false,
  pointerX: 0, pointerY: 0, pointerDown: false,
};

function isTouchDevice() {
  return typeof window !== 'undefined' && (('ontouchstart' in window) || (navigator && navigator.maxTouchPoints > 0));
}

// ------------------------------------------------------------------ setup --
function resetShift() {
  G.score = 0; G.hearts = 3; G.streak = 0; G.bestStreak = 0;
  G.served = 0; G.level = clamp(KNOBS.startLevel | 0, 1, 99);
  G.tray = []; G.customers = []; G.action = null; G.focus = null;
  G.particles = []; G.floaters = []; G.shake = 0;
  G.spawnT = 1.2; G.levelPop = 0; G.lastResult = null;
  G.stats = { perfect: 0, good: 0, ruined: 0, served: 0, angry: 0 };
  P.x = 0; P.z = -6.05; P.yaw = 0; P.pitch = 0; P.vx = 0; P.vz = 0;
}

function startGame() {
  resetShift();
  G.returnTo = null;
  if (typeof SFX !== 'undefined') SFX.stopAction();
  G.mode = 'play';
  SFX.gameStart();
  announce('SHIFT START', 0xffe6b0);
}

function orderCountForLevel(lv) {
  if (lv <= 1) return 1;
  if (lv <= 3) return rndInt(1, 2);
  return rndInt(2, 3);
}
function makeOrder(lv) {
  const n = orderCountForLevel(lv);
  const pool = ITEM_KEYS.slice();
  const out = [];
  for (let i = 0; i < n; i++) out.push(pool.splice(rndInt(0, pool.length - 1), 1)[0]);
  return out;
}

function spawnCustomer() {
  const taken = G.customers.map((c) => c.slot);
  const free = [0, 1, 2].filter((i) => taken.indexOf(i) < 0);
  if (!free.length) return false;
  const slot = pick(free);
  const order = makeOrder(G.level);
  const patienceBase = (17 + order.length * 4) * Math.max(0.5, 1 - (G.level - 1) * 0.055) * KNOBS.patience;
  const s = SLOTS[slot];
  const c = {
    slot,
    variant: rndInt(0, PERSON_FRAMES.length - 1),
    order,
    patience: patienceBase,
    maxPatience: patienceBase,
    state: 'walk',
    st: 0,
    x: 4.3, z: 5.4,
    path: [[4.3, 5.4], [1.2, 3.2], [s.x * 0.5 + 0.15, 0.2], [s.x, s.z]],
    wp: 1,
    bubble: null,
    animT: rnd(0, 3),
    mood: 0,
    flash: 0,
  };
  G.customers.push(c);
  SFX.customerArrive();
  return true;
}

// ------------------------------------------------------------- customers --
function updateCustomers(dt) {
  for (let i = G.customers.length - 1; i >= 0; i--) {
    const c = G.customers[i];
    c.animT += dt;
    c.st += dt;
    if (c.flash > 0) c.flash = Math.max(0, c.flash - dt * 2.5);

    if (c.state === 'walk') {
      const target = c.path[c.wp];
      const dx = target[0] - c.x, dz = target[1] - c.z;
      const d = Math.hypot(dx, dz);
      const sp = 2.2;
      if (d < 0.08) {
        c.wp++;
        if (c.wp >= c.path.length) { c.state = 'wait'; c.st = 0; }
      } else {
        c.x += (dx / d) * sp * dt;
        c.z += (dz / d) * sp * dt;
      }
    } else if (c.state === 'wait') {
      c.patience -= dt;
      if (c.patience <= 0) {
        c.patience = 0;
        loseCustomer(c, 'angry');
      }
    } else if (c.state === 'happy' || c.state === 'angry') {
      if (c.st > 0.75) {
        c.state = 'leave';
        c.st = 0;
        c.wp = c.path.length - 2;
      }
    } else if (c.state === 'leave') {
      if (c.wp < 0) { G.customers.splice(i, 1); continue; }
      const target = c.path[c.wp];
      const dx = target[0] - c.x, dz = target[1] - c.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.1) c.wp--;
      else {
        c.x += (dx / d) * 1.8 * dt;
        c.z += (dz / d) * 1.8 * dt;
      }
    }
  }
}

function loseCustomer(c, reason) {
  c.state = 'angry';
  c.st = 0;
  c.mood = 2;
  G.streak = 0;
  G.hearts--;
  G.stats.angry++;
  G.shake = Math.min(1, G.shake + 0.7);
  SFX.angry();
  floater(c.x, 1.95, c.z, 'ANGRY!', 0xff7a6a, 0.95, 1.6);
  puff(c.x, 1.5, c.z, 14, 0xff6a55, 0.7);
  if (G.hearts <= 0) {
    G.hearts = 0;
    endShift();
  }
}

function serveCustomer(c) {
  const need = {};
  for (const it of c.order) need[it] = (need[it] || 0) + 1;
  const have = {};
  for (const it of G.tray) have[it.item] = (have[it.item] || 0) + 1;
  for (const k in need) if ((have[k] || 0) < need[k]) return false;

  // consume the items in order
  const used = [];
  for (const reqItem of c.order) {
    const idx = G.tray.findIndex((t) => t.item === reqItem && used.indexOf(t) < 0);
    if (idx >= 0) used.push(G.tray[idx]);
  }
  G.tray = G.tray.filter((t) => used.indexOf(t) < 0);

  const perfects = used.filter((t) => t.q === 2).length;
  const patienceFrac = clamp(c.patience / c.maxPatience, 0, 1);
  const base = c.order.length * 14 + perfects * 10 + Math.round(patienceFrac * 20);
  G.streak++;
  G.bestStreak = Math.max(G.bestStreak, G.streak);
  const mult = 1 + Math.min(1.5, (G.streak - 1) * 0.12);
  const gain = Math.round((base * mult) / 5) * 5;
  G.score += gain;
  G.served++;
  G.stats.served++;
  c.state = 'happy';
  c.st = 0;
  c.mood = 1;
  c.flash = 1;
  SFX.serve(perfects);
  floater(c.x, 1.95, c.z, '$' + gain, 0xffd873, 1.1, 1.5);
  if (perfects === c.order.length) floater(c.x, 2.3, c.z, 'PERFECT!', 0x8ff0c0, 0.95, 1.4);
  coins(c.x, 1.5, c.z, 5 + perfects * 3);

  const newLevel = 1 + Math.floor(G.served / 4);
  if (newLevel > G.level) {
    G.level = Math.min(99, newLevel);
    G.levelPop = 1.6;
    announce('LEVEL ' + G.level, 0x9fe8ff);
    SFX.levelUp();
  }
  return true;
}

function endShift() {
  G.mode = 'over';
  G.action = null;
  if (typeof SFX !== 'undefined') SFX.stopAction();
  if (G.score > G.best) {
    G.best = G.score;
    saveBest(G.best);
  }
  SFX.gameOver();
}

// --------------------------------------------------------------- stations --
function stationProgress(st) {
  return G.action && G.action.station === st ? G.action.t / G.action.dur : 0;
}

function beginAction(st) {
  if (G.tray.length >= TRAY_MAX) {
    floater(st.x, 1.6, st.z, 'TRAY FULL', 0xffb08a, 0.7, 1.1);
    SFX.deny();
    return;
  }
  const dur = Math.max(0.8, 1.6 - (G.level - 1) * 0.075);
  const w = Math.max(0.055, (0.135 - (G.level - 1) * 0.009) * KNOBS.zone);
  G.action = {
    station: st, t: 0, dur,
    c: rnd(0.34, 0.88), w,
    result: null, resultT: 0,
  };
  SFX.startAction(st.id);
}

function resolveAction(released) {
  const a = G.action;
  if (!a) return;
  const st = a.station;
  const p = a.t / a.dur;
  let quality = 0, text = '', col = 0xff8a6a;
  if (released && p <= 1 && Math.abs(p - a.c) <= a.w) {
    quality = Math.abs(p - a.c) <= a.w * 0.36 ? 2 : 1;
    text = quality === 2 ? 'PERFECT' : 'GOOD';
    col = quality === 2 ? 0x8ff0c0 : 0xffe08a;
  } else if (!released) {
    text = st.id === 'fountain' ? 'SPILLED' : st.id === 'fryer' ? 'OVERCOOKED' : 'BURNT';
  } else {
    text = st.id === 'fountain' ? 'SPILLED' : st.id === 'fryer' ? 'RAW' : 'RAW';
  }

  if (quality > 0) {
    G.tray.push({ item: st.item, q: quality });
    G.stats[quality === 2 ? 'perfect' : 'good']++;
    floater(st.x, 1.75, st.z, text, col, 0.95, 1.3);
    if (st.id === 'grill') puff(st.x, 1.15, st.z - 0.2, 8, 0xd8c0a0, 0.5);
    if (st.id === 'fryer') puff(st.x, 1.15, st.z - 0.2, 10, 0xffe0a0, 0.5);
    if (st.id === 'fountain') puff(st.x, 1.2, st.z - 0.1, 8, 0xa8d8ff, 0.45);
    SFX.success(quality === 2);
  } else {
    G.stats.ruined++;
    floater(st.x, 1.75, st.z, text, col, 1.0, 1.3);
    puff(st.x, 1.2, st.z - 0.2, 12, 0x6a5a52, 0.7);
    SFX.fail();
  }
  G.action = null;
  SFX.stopAction();
}

// ------------------------------------------------------------------ input --
function updatePlayer(dt) {
  // look
  if (IN.lookX || IN.lookY) {
    P.yaw += IN.lookX;                       // drag right -> turn right
    P.pitch = clamp(P.pitch - IN.lookY, -0.62, 0.55);   // drag down -> look down
    IN.lookX = 0; IN.lookY = 0;
  }
  const K = IN.keys;
  // arrow keys turn the view (keyboard-only look), WASD walks
  const turn = (K['arrowright'] ? 1 : 0) - (K['arrowleft'] ? 1 : 0);
  const tilt = (K['arrowup'] ? 1 : 0) - (K['arrowdown'] ? 1 : 0);
  if (turn || tilt) {
    P.yaw += turn * 1.9 * dt;
    P.pitch = clamp(P.pitch + tilt * 1.2 * dt, -0.62, 0.55);
  }
  let fwd = (K['w'] ? 1 : 0) - (K['s'] ? 1 : 0);
  let str = (K['d'] ? 1 : 0) - (K['a'] ? 1 : 0);
  fwd += IN.mz; str += IN.mx;
  const len = Math.hypot(fwd, str);
  if (len > 1) { fwd /= len; str /= len; }

  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
  const sp = KNOBS.speed;
  const tx = (fx * fwd + rx * str) * sp;
  const tz = (fz * fwd + rz * str) * sp;
  P.vx = damp(P.vx, tx, 14, dt);
  P.vz = damp(P.vz, tz, 14, dt);
  P.x = clamp(P.x + P.vx * dt, AISLE.x0, AISLE.x1);
  P.z = clamp(P.z + P.vz * dt, AISLE.z0, AISLE.z1);
  P.speed = Math.hypot(P.vx, P.vz);
  if (P.speed > 0.15) P.bobT += dt * (4.6 + P.speed * 1.6);
  else P.bobT += dt * 0.8;

  const bob = Math.sin(P.bobT) * 0.022 * Math.min(1, P.speed / 2) + Math.sin(P.bobT * 0.42) * 0.006;
  REN.cam.x = P.x;
  REN.cam.z = P.z;
  REN.cam.y = 1.62 + bob + (G.shake > 0 ? Math.sin(G.t * 90) * 0.02 * G.shake : 0);
  REN.cam.yaw = P.yaw + (G.shake > 0 ? Math.sin(G.t * 70) * 0.012 * G.shake : 0);
  // lean in over the machine while cooking so the workspace is in frame
  P.lean = damp(P.lean || 0, G.action ? -0.17 : 0, 7, dt);
  REN.cam.pitch = P.pitch + P.lean;
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 2.2);
}

function pickFocus() {
  let best = null, bestScore = -1e9;
  const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  for (const st of STATIONS) {
    const dx = st.x - P.x, dz = st.z - P.z;
    const d = Math.hypot(dx, dz);
    if (d > 1.75) continue;
    const dot = (dx * fx + dz * fz) / (d || 1);
    if (dot < 0.35) continue;
    const s = dot * 2 - d * 0.35;
    if (s > bestScore) { bestScore = s; best = { type: 'station', ref: st }; }
  }
  for (const c of G.customers) {
    if (c.state !== 'wait') continue;
    const dx = c.x - P.x, dz = c.z - P.z;
    const d = Math.hypot(dx, dz);
    if (d > 2.5) continue;
    const dot = (dx * fx + dz * fz) / (d || 1);
    if (dot < 0.25) continue;
    const s = dot * 2.2 - d * 0.3 + 0.4;         // nudge: serving wins ties
    if (s > bestScore) { bestScore = s; best = { type: 'customer', ref: c }; }
  }
  return best;
}

// ------------------------------------------------------------------- fx ----
function floater(x, y, z, text, hex, life = 1, size = 1) {
  const tb = textBillboard(text, hex, 2, 0.0072 * size);
  G.floaters.push({ x, y, z, tex: tb.tex, w: tb.w, h: tb.h, life, max: life, vx: rnd(-0.12, 0.12), vy: 0.7 });
  if (G.floaters.length > 14) G.floaters.shift();
}
function announce(text, hex) {
  G.announcement = { text, hex, t: 1.6 };
}
function puff(x, y, z, n, hex, spread = 0.5) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x: x + rnd(-spread, spread) * 0.4, y: y + rnd(0, 0.2), z: z + rnd(-spread, spread) * 0.3,
      vx: rnd(-0.25, 0.25), vy: rnd(0.25, 0.8), vz: rnd(-0.2, 0.2),
      life: rnd(0.5, 1.1), max: 1.1, size: rnd(0.06, 0.13), hex, add: true, grow: 0.14,
    });
  }
  if (G.particles.length > 160) G.particles.splice(0, G.particles.length - 160);
}
function coins(x, y, z, n) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x, y: y + rnd(0, 0.3), z,
      vx: rnd(-0.9, 0.9), vy: rnd(0.9, 2.2), vz: rnd(-0.9, 0.9),
      life: 0.9, max: 0.9, size: rnd(0.05, 0.09), hex: 0xffd873, add: true, grav: 3.2, grow: 0,
    });
  }
}

function updateFx(dt) {
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const p = G.particles[i];
    p.life -= dt;
    if (p.life <= 0) { G.particles.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.grav) p.vy -= p.grav * dt;
    else { p.vy += 0.25 * dt; p.vx *= 0.98; p.vz *= 0.98; }
    if (p.grow) p.size += p.grow * dt;
  }
  for (let i = G.floaters.length - 1; i >= 0; i--) {
    const f = G.floaters[i];
    f.life -= dt;
    f.y += f.vy * dt;
    f.vy *= 0.96;
    f.x += f.vx * dt;
    if (f.life <= 0) G.floaters.splice(i, 1);
  }
  if (G.announcement) {
    G.announcement.t -= dt;
    if (G.announcement.t <= 0) G.announcement = null;
  }
  if (G.levelPop > 0) G.levelPop = Math.max(0, G.levelPop - dt);
}

// -------------------------------------------------------------- sprites ----
// Rebuilt every frame from state; static scenery glows stay in the list.
function buildSprites() {
  REN.sprites.length = REN.staticSprites;
  for (const c of G.customers) {
    const bobFrame = c.state === 'wait' ? (Math.floor(c.animT * 1.6) % 2) : 0;
    let tex;
    if (c.state === 'happy') tex = PERSON_FRAMES[c.variant].happy;
    else if (c.state === 'angry') tex = PERSON_FRAMES[c.variant].angry;
    else tex = PERSON_FRAMES[c.variant].idle[bobFrame];
    const h = 1.74;
    const w = h * (PERSON_W / PERSON_H);
    addSprite(c.x, 0, c.z, w, h, tex);
    // order bubble
    const dcam = Math.hypot(c.x - REN.cam.x, c.z - REN.cam.z);
    if (dcam > 2.1 && (c.state === 'wait' || c.state === 'happy' || c.state === 'angry')) {
      const b = customerBubble(c);
      addSprite(c.x, 1.72, c.z, 0.6, 0.4, b);
    }
  }
  // in-world heat/glow while a station runs (the timing bar lives in the HUD)
  if (G.action) {
    const st = G.action.station;
    const p2 = clamp(G.action.t / G.action.dur, 0, 1);
    addSprite(st.x, 1.0, st.z - 0.2, 0.85 + p2 * 0.35, 0.6 + p2 * 0.3, TEX.glow,
      { add: true, tint: st.id === 'fountain' ? 0x9ec8ff : 0xff8a3a, flat: true, alpha: 0.05 + p2 * 0.09 });
  }
  // particles
  for (const p of G.particles) {
    const a = clamp(p.life / p.max, 0, 1);
    addSprite(p.x, p.y, p.z, p.size * 1.4, p.size * 1.4, TEX.dot,
      { add: p.add !== false, flat: true, tint: p.hex, alpha: a * (p.add === false ? 1 : 0.55) });
  }
  // floating text
  for (const f of G.floaters) {
    const a = clamp(f.life / f.max * 1.6, 0, 1);
    addSprite(f.x, f.y, f.z, f.w, f.h, f.tex, { alpha: a, flat: true });
  }
}

function customerBubble(c) {
  const w = 64, h = 44;
  const b = makeSpriteBuf(w, h);
  const panel = C(0x171d29), edge = C(0xf1e0bd), edgeDim = C(0x8d7f68);
  // panel with a tail
  bRect(b, 2, 2, w - 4, h - 10, panel);
  bFrame(b, 2, 2, w - 4, h - 10, edge);
  bRect(b, w / 2 - 3, h - 8, 6, 2, panel);
  bRect(b, w / 2 - 2, h - 6, 4, 2, panel);
  bRect(b, w / 2 - 1, h - 4, 2, 2, panel);
  bPix(b, w / 2 - 3, h - 9, edge); bPix(b, w / 2 + 2, h - 9, edge);
  // items
  const icons = { burger: ICON.burger, fries: ICON.fries, drink: ICON.drink };
  const n = c.order.length;
  const startX = Math.round((w - n * 18) / 2) + 2;
  for (let i = 0; i < n; i++) {
    const it = c.order[i];
    bCopy(b, icons[it], startX + i * 18, 4);
  }
  // patience bar
  const frac = clamp(c.patience / c.maxPatience, 0, 1);
  const barW = w - 16;
  bRect(b, 8, h - 16, barW, 5, C(0x2a2030));
  const col = frac > 0.55 ? C(0x66d68f) : frac > 0.28 ? C(0xf2c14e) : C(0xe0574a);
  bRect(b, 8, h - 16, Math.max(0, Math.round(barW * frac)), 5, col);
  bFrame(b, 7, h - 17, barW + 2, 7, edgeDim);
  return b;
}

// ------------------------------------------------------------------ step ---
function updateGame(dt) {
  G.t += dt;
  // hold edge
  const pressed = IN.hold && !IN.holdPrev;
  const released = !IN.hold && IN.holdPrev;
  IN.holdPrev = IN.hold;

  if (G.mode === 'title' || G.mode === 'howto') {
    // slow idle camera drift so the room breathes behind the menu
    P.yaw = Math.sin(G.t * 0.12) * 0.09;
    P.pitch = 0.02 + Math.sin(G.t * 0.19) * 0.02;
    REN.cam.x = P.x; REN.cam.z = P.z;
    REN.cam.y = 1.62 + Math.sin(G.t * 0.7) * 0.01;
    REN.cam.yaw = P.yaw; REN.cam.pitch = P.pitch;
    updateFx(dt);
    buildSprites();
    return;
  }
  if (G.mode !== 'play') {
    updateFx(dt);
    buildSprites();
    return;
  }

  updatePlayer(dt);
  G.focus = pickFocus();

  // interaction
  if (G.action) {
    G.action.t += dt;
    if (G.action.t >= G.action.dur) resolveAction(false);
    else if (released) resolveAction(true);
    if (G.action) {
      const st = G.action.station;
      if (st.id === 'grill' && Math.random() < dt * 12) puff(st.x + rnd(-0.4, 0.4), 1.0, st.z - 0.1, 1, 0xffc890, 0.1);
      if (st.id === 'fryer' && Math.random() < dt * 16) puff(st.x + rnd(-0.3, 0.3), 1.05, st.z - 0.1, 1, 0xfff0c0, 0.1);
      if (st.id === 'fountain' && Math.random() < dt * 14) puff(st.x + rnd(-0.15, 0.15), 1.25, st.z - 0.1, 1, 0xa8d8ff, 0.08);
    }
  } else if (pressed) {
    if (G.focus && G.focus.type === 'station') beginAction(G.focus.ref);
    else if (G.focus && G.focus.type === 'customer') {
      if (!serveCustomer(G.focus.ref)) {
        const c = G.focus.ref;
        const missing = c.order.filter((it) => !G.tray.some((t) => t.item === it));
        floater(c.x, 2.05, c.z, 'NEED ' + (missing[0] ? ITEMS[missing[0]].name : 'ORDER'), 0xffa07a, 0.8, 1.15);
        SFX.deny();
      }
    }
  }

  updateCustomers(dt);
  updateFx(dt);

  // spawning
  const activeWaiting = G.customers.filter((c) => c.state === 'wait' || c.state === 'walk').length;
  const interval = Math.max(2.4, 6.2 - G.level * 0.35) * KNOBS.spawn;
  G.spawnT -= dt;
  if (G.spawnT <= 0) {
    if (activeWaiting < 3 && G.customers.length < 3) {
      spawnCustomer();
      G.spawnT = interval * rnd(0.85, 1.15);
    } else {
      G.spawnT = 0.8;
    }
  }

  buildSprites();
}

function saveSettings() {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem('md_settings', JSON.stringify(G.settings));
  } catch (e) {}
}
function loadSettings() {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem('md_settings');
    if (!raw) return;
    const o = JSON.parse(raw);
    for (const k of Object.keys(G.settings)) if (typeof o[k] === 'number') G.settings[k] = o[k];
  } catch (e) {}
}
function saveBest(v) {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem('md_best', String(v)); } catch (e) {}
}
function loadBest() {
  try { if (typeof localStorage !== 'undefined') return parseInt(localStorage.getItem('md_best') || '0', 10) || 0; } catch (e) { return 0; }
  return 0;
}
