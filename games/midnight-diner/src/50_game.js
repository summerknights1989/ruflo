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
  shiftLen: 600,                // seconds in a shift (?shift= for quick tests)
  speed: 3.15,        // walk speed m/s (brisk: the room is 12 m across)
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
  shiftT: 0, shiftLen: 600, dayT: 0,          // 10-minute shift, 7am -> 11pm
  endReason: 'hearts',
  _dayQ: -1,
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
  G.shiftT = 0; G.dayT = 0; G.endReason = 'hearts';
  G.shiftLen = Math.max(60, KNOBS.shiftLen || 600);
  G.stats = { perfect: 0, good: 0, ruined: 0, served: 0, angry: 0 };
  P.x = 0; P.z = -6.05; P.yaw = 0; P.pitch = 0; P.vx = 0; P.vz = 0;
  P.yawS = 0; P.pitchS = 0;
}

// --------------------------------------------------------- time of day -----
// The shift runs 7am -> 11pm: the sky outside the windows and the room's
// ambient colour slide from morning gold through noon to dusk and night.
const DAY_KEYS = [
  { t: 0.00, sky: 0xffc487, amb: [1.08, 1.00, 0.92], bright: 1.42 },   // 7am
  { t: 0.28, sky: 0xdff0ff, amb: [1.10, 1.10, 1.10], bright: 1.58 },   // midday
  { t: 0.55, sky: 0xffdca4, amb: [1.10, 1.03, 0.94], bright: 1.40 },   // afternoon
  { t: 0.76, sky: 0xff8a5c, amb: [1.02, 0.92, 0.86], bright: 1.10 },   // dusk
  { t: 1.00, sky: 0x2e3560, amb: [0.74, 0.80, 0.98], bright: 0.86 },   // night
];
function applyDaylight(t01) {
  t01 = clamp(t01, 0, 1);
  let i = 0;
  while (i < DAY_KEYS.length - 2 && t01 > DAY_KEYS[i + 1].t) i++;
  const a = DAY_KEYS[i], b = DAY_KEYS[i + 1];
  const f = clamp((t01 - a.t) / ((b.t - a.t) || 1), 0, 1);
  const q = Math.round(t01 * 200);
  if (q === G._dayQ) return;              // repaint only when the light ticks
  G._dayQ = q;
  const sky = mixHex(a.sky, b.sky, f);       // 0xRRGGBB
  const packed = C(sky);
  const bright = a.bright + (b.bright - a.bright) * f;
  // textured quads are shaded by their channel multipliers, so the sky tint has
  // to be per channel: the window art keeps its lit city but takes the sky hue.
  const cr = ((sky >> 16) & 255) / 255, cg = ((sky >> 8) & 255) / 255, cb = (sky & 255) / 255;
  for (const qd of SKY) {
    const g2 = qd.skyGlass ? 1.35 : 1;
    const k = 256 * bright * g2;
    qd.sr = Math.min(720, Math.round(k * (0.42 + 1.05 * cr)));
    qd.sg = Math.min(720, Math.round(k * (0.42 + 1.05 * cg)));
    qd.sb = Math.min(720, Math.round(k * (0.42 + 1.05 * cb)));
    if (qd.skyGlass) qd.c = C(mixHex(sky, 0xffffff, 0.6));
  }
  const ar = a.amb[0] + (b.amb[0] - a.amb[0]) * f;
  const ag = a.amb[1] + (b.amb[1] - a.amb[1]) * f;
  const ab = a.amb[2] + (b.amb[2] - a.amb[2]) * f;
  setAmbient(ar, ag, ab);
  setFog(C(mixHex(sky, 0x05070a, 0.88)));
}

function clockText() {
  const mins = 7 * 60 + G.dayT * 16 * 60;
  const h24 = Math.floor(mins / 60) % 24;
  const m = Math.floor((mins % 60) / 10) * 10;
  const ampm = h24 < 12 ? 'AM' : 'PM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return h12 + ':' + (m < 10 ? '0' : '') + m + ' ' + ampm;
}

function startGame() {
  resetShift();
  G.returnTo = null;
  if (typeof SFX !== 'undefined') SFX.stopAction();
  G.mode = 'play';
  SFX.gameStart();
  P.yawS = P.yaw; P.pitchS = P.pitch;
  applyDaylight(0);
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

// ------------------------------------------------------------- seating ----
function seatTaken(x, z) {
  for (const c of G.customers) {
    if ((c.state === 'toseat' || c.state === 'eat') && c.seatX !== undefined
      && Math.abs(c.seatX - x) < 0.2 && Math.abs(c.seatZ - z) < 0.2) return true;
  }
  return false;
}
function freeSeat() {
  const pool = SEATS.filter((s2) => !seatTaken(s2.x, s2.z));
  if (!pool.length) return null;
  return pool[rndInt(0, pool.length - 1)];
}
// walk out to a table: down the middle of the room, then in from the aisle side
function pathToSeat(fromX, fromZ, seat) {
  const midZ = seat.z < fromZ ? seat.z + 0.9 : seat.z - 0.9;
  return [
    [fromX, fromZ],
    [fromX * 0.35, -2.9],
    [seat.x * 0.45, midZ],
    [seat.x < 0 ? seat.x + 0.85 : seat.x - 0.85, seat.z],
    [seat.x, seat.z],
  ];
}
function pathToDoor(fromX, fromZ) {
  return [
    [fromX, fromZ],
    [fromX * 0.45, fromZ < 2 ? 1.4 : fromZ + 0.8],
    [1.6, 4.2],
    [4.2, 5.3],
    [4.8, 6.9],
  ];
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
      const sp = 2.7;
      if (d < 0.08) {
        c.wp++;
        if (c.wp >= c.path.length) { c.state = 'wait'; c.st = 0; }
      } else {
        c.x += (dx / d) * sp * dt;
        c.z += (dz / d) * sp * dt;
      }
    } else if (c.state === 'wait') {
      c.patience -= dt * 0.5;        // anger runs at half speed
      if (c.patience <= 0) {
        c.patience = 0;
        loseCustomer(c, 'angry');
      }
    } else if (c.state === 'happy' || c.state === 'angry') {
      if (c.st > 0.75) {
        c.state = 'leave';
        c.st = 0;
        c.path = pathToDoor(c.x, c.z);
        c.wp = 1;
      }
    } else if (c.state === 'toseat') {
      const target = c.path[c.wp];
      const dx = target[0] - c.x, dz = target[1] - c.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.1) {
        c.wp++;
        if (c.wp >= c.path.length) { c.state = 'eat'; c.st = 0; c.eatT = 3.2 + rnd(0, 3.4); }
      } else {
        c.x += (dx / d) * 2.7 * dt;
        c.z += (dz / d) * 2.7 * dt;
      }
    } else if (c.state === 'eat') {
      if (c.eatT === undefined) c.eatT = 4;
      if (c.st >= c.eatT) {
        c.state = 'leave';
        c.st = 0;
        c.path = pathToDoor(c.x, c.z);
        c.wp = 1;
      }
    } else if (c.state === 'leave') {
      const target = c.path[c.wp];
      if (!target) { G.customers.splice(i, 1); continue; }
      const dx = target[0] - c.x, dz = target[1] - c.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.12) c.wp++;
      else {
        c.x += (dx / d) * 2.5 * dt;
        c.z += (dz / d) * 2.5 * dt;
      }
      if (c.wp >= c.path.length) { G.customers.splice(i, 1); continue; }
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
  c.mood = 1;
  c.flash = 1;
  c.st = 0;
  const seat = freeSeat();
  if (seat) {
    c.seatX = seat.x; c.seatZ = seat.z;
    c.path = pathToSeat(c.x, c.z, seat);
    c.wp = 1;
    c.state = 'toseat';
  } else {
    c.state = 'leave';
    c.path = pathToDoor(c.x, c.z);
    c.wp = 1;
  }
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

function endShift(reason) {
  if (G.mode === 'over') return;
  G.endReason = reason || 'hearts';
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
    P.lookT = 0.25;                          // keeps the glide alive briefly after a flick
    IN.lookX = 0; IN.lookY = 0;
  }
  const K = IN.keys;
  // arrow keys turn the view (keyboard-only look), WASD walks
  const turn = (K['arrowright'] ? 1 : 0) - (K['arrowleft'] ? 1 : 0);
  const tilt = (K['arrowup'] ? 1 : 0) - (K['arrowdown'] ? 1 : 0);
  if (turn || tilt) {
    P.turnV = damp(P.turnV || 0, turn * 3.2, 18, dt);      // eased up to speed
    P.tiltV = damp(P.tiltV || 0, tilt * 2.1, 18, dt);
  } else {
    P.turnV = damp(P.turnV || 0, 0, 16, dt);
    P.tiltV = damp(P.tiltV || 0, 0, 16, dt);
  }
  P.yaw += P.turnV * dt;
  P.pitch = clamp(P.pitch + P.tiltV * dt, -0.62, 0.55);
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
  // the camera chases the aim so pointer flicks and key taps both glide
  const lk = 1 - Math.exp(-dt * (P.lookT > 0 ? 30 : 24));
  if (P.lookT > 0) P.lookT -= dt;
  P.yawS = (P.yawS || 0) + (P.yaw - (P.yawS || 0)) * lk;
  P.pitchS = (P.pitchS || 0) + (P.pitch - (P.pitchS || 0)) * lk;
  REN.cam.yaw = P.yawS + (G.shake > 0 ? Math.sin(G.t * 70) * 0.012 * G.shake : 0);
  // lean in over the machine while cooking so the workspace is in frame
  P.lean = damp(P.lean || 0, G.action ? -0.17 : 0, 7, dt);
  REN.cam.pitch = P.pitchS + P.lean;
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
    const F = PERSON_FRAMES[c.variant];
    const walking = c.state === 'walk' || c.state === 'leave' || c.state === 'toseat';
    const seated = c.state === 'eat';
    if (seated) {
      const tex2 = F.sit[Math.floor(c.animT * 1.7) % 2];
      const h2 = 1.16, w2 = h2 * (PERSON_W / PERSON_H);
      addSprite(c.x, 0.42, c.z, w2, h2, tex2);
    } else {
      let tex;
      if (c.state === 'angry') tex = F.angry;
      else if (walking) tex = F.walk[Math.floor(c.animT * 8) % 2];   // two-step cycle
      else tex = F.idle[Math.floor(c.animT * 1.6) % 2];
      const h = 1.74;
      const w = h * (PERSON_W / PERSON_H);
      const hop = walking ? Math.abs(Math.sin(c.animT * 8 * Math.PI)) * 0.05 : 0;
      addSprite(c.x, hop, c.z, w, h, tex);
    }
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
    P.yawS = P.yaw; P.pitchS = P.pitch;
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

  // the shift clock: 10 minutes from opening to closing
  G.shiftT += dt;
  G.dayT = clamp(G.shiftT / G.shiftLen, 0, 1);
  applyDaylight(G.dayT);
  if (G.shiftT >= G.shiftLen) { endShift('time'); return; }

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
