// ---------------------------------------------------------------------------
// Boot: canvas sizing, input plumbing, init and the frame loop.
// Runs headless (read-only render) when __HEADLESS is set - see tools/.
// ---------------------------------------------------------------------------
const HEADLESS = typeof globalThis.__HEADLESS !== 'undefined' && globalThis.__HEADLESS;

const APP = {
  canvas: null, ctx: null,
  running: false, last: 0, time: 0,
  fpsSmooth: 60, scale: 1,
};

function setupCanvas() {
  APP.canvas = document.getElementById('game');
  APP.ctx = APP.canvas.getContext('2d');
  if (APP.ctx && 'imageSmoothingEnabled' in APP.ctx) APP.ctx.imageSmoothingEnabled = false;
  layout();
}

function layout() {
  const winW = (typeof window !== 'undefined' && window.innerWidth) || 320;
  const winH = (typeof window !== 'undefined' && window.innerHeight) || 180;
  APP.portrait = winH > winW * 1.05;
  const aspect = clamp(winW / Math.max(1, winH), 0.45, 3.6);
  const H = 180;
  const W = clamp(Math.round(H * aspect), 232, 452);
  if (REN.W !== W || REN.H !== H || !REN.fb) renResize(W, H);
  if (APP.canvas) {
    APP.canvas.width = W;
    APP.canvas.height = H;
    const s = Math.min(winW / W, winH / H);
    APP.scale = s;
    APP.canvas.style.width = Math.floor(W * s) + 'px';
    APP.canvas.style.height = Math.floor(H * s) + 'px';
  }
}

function present() {
  if (!APP.ctx) return;
  APP.ctx.putImageData(REN.img, 0, 0);
}

function renderFrame() {
  renFrame();
  drawUI();
}

function frame(now) {
  const dt = Math.min(0.05, (now - APP.last) / 1000 || 0.016);
  APP.last = now;
  APP.fpsSmooth = APP.fpsSmooth * 0.92 + (1 / Math.max(0.0001, dt)) * 0.08;
  updateGame(dt);
  renderFrame();
  present();
  if (!APP.firstFrame) {
    APP.firstFrame = true;
    if (BOOT_WATCH) { clearTimeout(BOOT_WATCH); BOOT_WATCH = 0; }
  }
  requestAnimationFrame(frame);
}

function startLoop() {
  if (APP.running || HEADLESS) return;
  APP.running = true;
  APP.last = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ input --
function togglePause() {
  if (G.mode === 'play') { G.mode = 'pause'; IN.hold = false; SFX.stopAction(); SFX.ui(); }
  else if (G.mode === 'pause') { G.mode = 'play'; SFX.ui(); }
}

function holdButtonRect() {
  return { x: REN.W - 62, y: REN.H - 62, w: 54, h: 54 };
}

function uiHit(x, y) {
  for (const b of UI.buttons) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
  return null;
}

function inMenus() {
  return G.mode !== 'play';
}

function onKeyDown(e) {
  const k = (e.key || '').toLowerCase();
  if (typeof audioResume === 'function') audioResume();
  IN.keys[k] = true;
  if (e.code === 'Space' || k === ' ') {
    IN.hold = true;
    e.preventDefault();
  }
  if (k === 'w' || k === 'a' || k === 's' || k === 'd' || k.indexOf('arrow') === 0) UI.usingKeyboard = true;
  if (e.code === 'KeyE') { IN.hold = true; }
  if (k === 'escape') { if (G.mode === 'howto') { G.mode = G.returnTo || 'title'; G.returnTo = null; } else if (G.mode === 'pause') { G.mode = 'play'; } else togglePause(); e.preventDefault(); }
  if (k === 'p') togglePause();
  if (k === 'm') toggleMute();
  if (k === 'enter') {
    if (G.mode === 'title' || G.mode === 'over') startFromMenu();
    else if (G.mode === 'howto') { G.mode = G.returnTo || 'title'; G.returnTo = null; }
    else if (G.mode === 'pause') G.mode = 'play';
  }
  if (k === 'tab' || ((k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright') && inMenus())) {
    if (inMenus() && UI.buttons.length) {
      e.preventDefault();
      UI.usingKeyboard = true;
      const dir = k === 'arrowup' || k === 'arrowleft' || (k === 'tab' && e.shiftKey) ? -1 : 1;
      UI.focusIdx = ((UI.focusIdx + dir) % UI.buttons.length + UI.buttons.length) % UI.buttons.length;
    }
  }
  if (inMenus() && UI.usingKeyboard && (k === ' ' || k === 'enter')) {
    const b = UI.buttons[UI.focusIdx];
    if (b && k === ' ') { UI.clickedId = b.id; e.preventDefault(); }
  }
}

function onKeyUp(e) {
  const k = (e.key || '').toLowerCase();
  IN.keys[k] = false;
  if (e.code === 'Space' || k === ' ' || e.code === 'KeyE') IN.hold = false;
}

function onPointerDown(e) {
  if (typeof audioResume === 'function') audioResume();
  const p = toLogical(e.clientX, e.clientY);
  UI.pointer.x = p.x; UI.pointer.y = p.y; UI.pointer.down = true;
  UI.usingKeyboard = false;
  try { APP.canvas.setPointerCapture(e.pointerId); } catch (err) {}
  if (inMenus()) {
    const id = uiHit(p.x, p.y);
    if (id) { UI.pressId = id; SFX.ui(); }
    return;
  }
  // playing
  if (TOUCH) {
    const hb = holdButtonRect();
    if (p.x >= hb.x - 6 && p.y >= hb.y - 6) {
      UI.holdPtr = e.pointerId;
      IN.hold = true;
      return;
    }
    if (p.x < REN.W * 0.45) {
      UI.stick.active = true; UI.stick.id = e.pointerId;
      UI.stick.ox = p.x; UI.stick.oy = p.y; UI.stick.x = 0; UI.stick.y = 0;
      return;
    }
    UI.lookDrag.active = true; UI.lookDrag.id = e.pointerId;
    UI.lookDrag.x = e.clientX; UI.lookDrag.y = e.clientY;
    return;
  }
  UI.lookDrag.active = true; UI.lookDrag.id = e.pointerId;
  UI.lookDrag.x = e.clientX; UI.lookDrag.y = e.clientY;
}

function onPointerMove(e) {
  const p = toLogical(e.clientX, e.clientY);
  UI.pointer.x = p.x; UI.pointer.y = p.y;
  if (UI.stick.active && UI.stick.id === e.pointerId) {
    const dx = p.x - UI.stick.ox, dy = p.y - UI.stick.oy;
    const d = Math.hypot(dx, dy);
    const max = 22;
    const k = d > max ? max / d : 1;
    UI.stick.x = (dx * k) / max;
    UI.stick.y = (dy * k) / max;
    IN.mx = UI.stick.x;
    IN.mz = -UI.stick.y;
    return;
  }
  if (UI.lookDrag.active && UI.lookDrag.id === e.pointerId) {
    const dx = e.clientX - UI.lookDrag.x, dy = e.clientY - UI.lookDrag.y;
    UI.lookDrag.x = e.clientX; UI.lookDrag.y = e.clientY;
    const sens = TOUCH ? 0.0055 : 0.0032;   // radians per screen pixel
    IN.lookX += dx * sens;
    IN.lookY += dy * sens;
  }
}

function onPointerUp(e) {
  UI.pointer.down = false;
  if (inMenus()) {
    const p = toLogical(e.clientX, e.clientY);
    if (UI.pressId && uiHit(p.x, p.y) === UI.pressId) UI.clickedId = UI.pressId;
    UI.pressId = null;
    return;
  }
  if (UI.stick.active && UI.stick.id === e.pointerId) {
    UI.stick.active = false; UI.stick.id = -1;
    IN.mx = 0; IN.mz = 0; UI.stick.x = 0; UI.stick.y = 0;
  }
  if (UI.lookDrag.active && UI.lookDrag.id === e.pointerId) UI.lookDrag.active = false;
  if (UI.holdPtr === e.pointerId) { UI.holdPtr = -1; IN.hold = false; }
}

function onBlur() {
  if (G.mode === 'play') G.mode = 'pause';
  IN.hold = false; IN.keys = Object.create(null);
  IN.mx = 0; IN.mz = 0;
  if (typeof SFX !== 'undefined') SFX.stopAction();
}

// --------------------------------------------------------------- url knobs --
function parseKnobs() {
  if (typeof location === 'undefined' || !location.search) return;
  const q = new URLSearchParams(location.search);
  if (q.has('dev')) G.dev = true;
  if (q.has('touch')) TOUCH = q.get('touch') !== '0';
  const num = (k, target, key) => { if (q.has(k)) { const v = parseFloat(q.get(k)); if (!isNaN(v)) target[key] = v; } };
  num('speed', KNOBS, 'speed');
  num('patience', KNOBS, 'patience');
  num('spawn', KNOBS, 'spawn');
  num('zone', KNOBS, 'zone');
  num('level', KNOBS, 'startLevel');
  if (q.has('mute')) G.muted = true;
}

// ------------------------------------------------------------------- init --
function initTitleGuests() {
  G.customers.length = 0;
  const mk = (x, variant, order) => ({
    slot: -1, variant, order, patience: 99, maxPatience: 100,
    state: 'wait', st: 0, x, z: -3.45, path: [[x, -3.45]], wp: 0,
    animT: rnd(0, 2), mood: 0, flash: 0,
  });
  G.customers.push(mk(-1.75, 0, ['burger', 'drink']));
  G.customers.push(mk(1.95, 3, ['fries']));
}

// Failure is reported in plain HTML so it is visible even if the canvas dies.
function bootFail(msg) {
  if (typeof document === 'undefined') return;
  const box = document.getElementById('boot');
  const out = document.getElementById('boot-msg');
  if (!box || !out) return;
  out.textContent = String(msg || 'unknown error');
  box.hidden = false;
}
let BOOT_WATCH = 0;

function init() {
  setupCanvas();
  buildWorld();
  REN.staticSprites = REN.sprites.length;
  G.best = loadBest();
  parseKnobs();
  G.mode = 'title';
  initTitleGuests();
  P.x = 0; P.z = -6.05; P.yaw = 0; P.pitch = 0.02;
  startLoop();
  if (typeof setTimeout === 'function') {
    BOOT_WATCH = setTimeout(() => {
      if (!APP.firstFrame) bootFail('No frame was drawn within 3 seconds.');
    }, 3000);
  }
}

if (!HEADLESS) {
  window.addEventListener('error', (e) => bootFail((e.message || 'script error') + (e.lineno ? '  (line ' + e.lineno + ')' : '')));
  const cv = document.getElementById('game');
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  cv.addEventListener('pointerdown', onPointerDown);
  cv.addEventListener('pointermove', onPointerMove);
  cv.addEventListener('pointerup', onPointerUp);
  cv.addEventListener('pointercancel', onPointerUp);
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', () => { if (document.hidden) onBlur(); });
  window.addEventListener('resize', () => layout());
  window.addEventListener('orientationchange', () => setTimeout(layout, 120));
  try {
    init();
  } catch (err) {
    bootFail((err && err.stack) || err);
  }
}

// --------------------------------------------------------------- test api --
const API = {
  REN, APP, G, P, IN, KNOBS, UI, TEX, PAL, ICON, STATIONS, SLOTS, ROOM, COUNTER,
  layout, renderFrame, startLoop, buildWorld, startGame, resetShift,
  setTouch: (v) => { TOUCH = !!v; },
  update: (dt) => updateGame(dt),
  setCam(x, y, z, yaw, pitch) { REN.cam.x = x; REN.cam.y = y; REN.cam.z = z; REN.cam.yaw = yaw; REN.cam.pitch = pitch; },
  prepareShot(opts = {}) {
    // deterministic state for render tests
    if (opts.setup) opts.setup(G, REN);
  },
};
if (typeof globalThis !== 'undefined') globalThis.__MD = API;

// Headless (Node) entry: size the framebuffer and build the world.
if (HEADLESS) {
  layout();
  buildWorld();
  REN.staticSprites = REN.sprites.length;
  G.best = 0;
  G.mode = 'title';
  initTitleGuests();
  P.x = 0; P.z = -6.05;
}
