// Dawncatch — Emberfall Lake. A complete little fishing game: aim and cast
// from the dock, watch the bobber, strike on the bite, then fight the fish
// in on a tension line. Sell the catch, finish the dockmaster's quests,
// upgrade your tackle in the shop, and see what the day was worth in the log.
// Keyboard and mouse, offline, no assets — art and sound are all generated.

import {
  W, H, HORIZON, DAY_SECONDS, DAY_START_HOUR, DAY_END_HOUR,
  SPECIES, RARITIES, RARITY_WEIGHTS, SHOP, TACKLE, QUEST_POOL,
} from './data.js';
import {
  mulberry, paletteAt, rr, panel, text, drawSkyAndLand, drawWaterBase,
  drawWaterLight, drawReeds, drawDock, drawAngler, drawFish, drawBobber,
  drawCoin, DOCK,
} from './art.js';
import { unlockAudio, setMuted, isMuted, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const rng = mulberry(Number(params.get('seed')) || (Date.now() % 2147483647));
const rand = (a, b) => a + rng() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, f) => a + (b - a) * f;

// ---------------------------------------------------------------- state
const G = {
  phase: 'title',           // title | aim | cast | wait | bite | reel | caught | dayend
  overlay: null,            // null | shop | log | help | pause
  time: 0,
  day: 1,
  dayElapsed: 0,
  coins: 40,
  earnedToday: 0,
  catchesToday: [],
  collection: new Map(),    // species id -> best kg
  tackle: { rod: 0, bait: 0, line: 0, charm: 0 },
  quests: [],
  bestWorth: 0,
  aim: { x: 820, y: 470 },
  charging: false,
  power: 0,
  powerDir: 1,
  bobber: { x: 760, y: 452 },
  castAnim: null,
  wait: null,
  bite: null,
  reel: null,
  caught: null,
  dayOverPending: false,
  shadows: [],
  ripples: [],
  particles: [],
  floaters: [],
  toast: null,
  jumper: null,
  jumperTimer: 4,
  buttons: [],
  mouse: { x: W / 2, y: H / 2, down: false },
  keys: new Set(),
  rodAngle: -0.78,
  rodBend: 0,
  shake: 0,
};

try { G.bestWorth = Number(localStorage.getItem('dawncatch-best')) || 0; } catch { /* private mode */ }

function say(msg) { statusEl.textContent = msg; }
function toast(msg, color = '#ffe9c4', dur = 2.6) { G.toast = { msg, color, t: dur }; }
function floater(x, y, str, color = '#ffd94d', size = 22) {
  G.floaters.push({ x, y, str, color, size, t: 0, life: 1.6 });
}
function ripple(x, y, big = 1) { G.ripples.push({ x, y, r: 4, max: 34 * big, t: 0 }); }
function splash(x, y, n = 16, power = 1) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      kind: 'drop', x, y,
      vx: rand(-70, 70) * power, vy: rand(-190, -60) * power,
      t: 0, life: rand(0.35, 0.7), r: rand(1.6, 3.6),
    });
  }
  ripple(x, y, power);
}
function sparkle(x, y, n = 22, color = '#ffd94d') {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, sp = rand(30, 170);
    G.particles.push({ kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, t: 0, life: rand(0.5, 1.1), r: rand(2, 4.4), color });
  }
}
function confetti(x, y, n = 60) {
  const colors = ['#ffd94d', '#e85d3d', '#57b8e6', '#7fd08c', '#f6b8d0', '#b78bf0'];
  for (let i = 0; i < n; i++) {
    G.particles.push({
      kind: 'confetti', x: x + rand(-190, 190), y: y + rand(-30, 10),
      vx: rand(-40, 40), vy: rand(-60, 30), t: 0, life: rand(1.2, 2.2),
      r: rand(3, 6), color: colors[Math.floor(rng() * colors.length)], rot: rng() * 6.28,
    });
  }
}

function spawnShadows() {
  G.shadows = [];
  const pool = SPECIES.filter((s) => s.rarity >= 1);
  for (let i = 0; i < 10; i++) {
    G.shadows.push({
      x: rand(430, 1210), y: rand(368, 648),
      len: rand(44, 118), dir: rng() < 0.5 ? -1 : 1,
      speed: rand(14, 38), phase: rng() * 6.28,
      species: pool[Math.floor(rng() * pool.length)],
      turnTimer: rand(3, 9),
    });
  }
}

function dealQuests() {
  const pool = [...QUEST_POOL];
  G.quests = [];
  for (let i = 0; i < 3; i++) {
    const q = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    G.quests.push({ ...q, progress: 0, done: false });
  }
}

function newDay() {
  G.dayElapsed = 0;
  G.earnedToday = 0;
  G.catchesToday = [];
  G.dayOverPending = false;
  dealQuests();
  G.phase = 'aim';
  G.overlay = null;
  toast(`Day ${G.day} on Emberfall Lake — tight lines!`, '#ffe9c4', 3);
}

function newGame() {
  G.day = 1;
  G.coins = 40;
  G.collection = new Map();
  G.tackle = { rod: 0, bait: 0, line: 0, charm: 0 };
  spawnShadows();
  newDay();
}

const dayT = () => clamp(G.dayElapsed / DAY_SECONDS, 0, 1);
const todayKg = () => G.catchesToday.reduce((s, c) => s + c.kg, 0);
const todayWorth = () => G.catchesToday.reduce((s, c) => s + c.value, 0);
function clockLabel() {
  const hour = DAY_START_HOUR + dayT() * (DAY_END_HOUR - DAY_START_HOUR);
  const hh = Math.floor(hour), mm = Math.floor((hour - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- fishing
function depthAt(x, y) {
  return clamp(0.55 * ((x - 430) / 760) + 0.45 * ((y - 345) / 310), 0, 1);
}

function rollSpecies(depth) {
  const bait = TACKLE.bait[G.tackle.bait];
  let total = 0;
  const weights = SPECIES.map((s) => {
    let w = RARITY_WEIGHTS[s.rarity] / SPECIES.filter((o) => o.rarity === s.rarity).length;
    if (s.rarity >= 3) w *= bait.rare;
    if (s.rarity === 0) w /= bait.rare;
    const [lo, hi] = s.depth;
    if (depth >= lo && depth <= hi) w *= 2.3;
    else if (depth < lo - 0.25 || depth > hi + 0.25) w *= 0.3;
    total += w;
    return w;
  });
  let roll = rng() * total;
  for (let i = 0; i < SPECIES.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return SPECIES[i];
  }
  return SPECIES[2];
}

function startCharge() {
  if (G.phase !== 'aim' || G.overlay) return;
  G.charging = true;
  G.power = 0;
  G.powerDir = 1;
}

function releaseCast() {
  if (!G.charging) return;
  G.charging = false;
  const tip = rodTip();
  const f = 0.32 + (G.power / 100) * 0.88;         // ~76 power lands on the mark
  const spread = (3 - G.tackle.rod) * 7;
  const tx = clamp(tip.x + (G.aim.x - tip.x) * f + rand(-spread, spread), 408, 1218);
  const ty = clamp(tip.y + (G.aim.y - tip.y) * f + rand(-spread, spread) * 0.5, 342, 662);
  G.castAnim = { t: 0, dur: 0.72, from: { ...tip }, to: { x: tx, y: ty } };
  G.phase = 'cast';
  sfx.cast();
}

function landBobber() {
  G.bobber = { ...G.castAnim.to };
  G.castAnim = null;
  G.phase = 'wait';
  const bait = TACKLE.bait[G.tackle.bait];
  const depth = depthAt(G.bobber.x, G.bobber.y);
  const waitFor = rand(2.4, 5.6) * bait.bite * (1.12 - depth * 0.3);
  // the nearest shadow becomes the interested fish
  let biter = null, best = Infinity;
  for (const s of G.shadows) {
    const d = Math.hypot(s.x - G.bobber.x, s.y - G.bobber.y);
    if (d < best) { best = d; biter = s; }
  }
  G.wait = {
    t: 0, biteAt: waitFor, depth, biter,
    nibbles: [waitFor * rand(0.35, 0.5), waitFor * rand(0.68, 0.85)],
    nibbleDip: 0, rippleTimer: 0,
  };
  splash(G.bobber.x, G.bobber.y, 10, 0.7);
  sfx.plop();
}

function startBite() {
  G.phase = 'bite';
  G.bite = { t: 0, window: 0.95 + G.tackle.rod * 0.12, species: rollSpecies(G.wait.depth) };
  splash(G.bobber.x, G.bobber.y, 18, 0.9);
  sfx.bite();
  say('A fish is biting — strike now!');
}

function strike() {
  if (G.phase === 'wait') {
    // striking at a nibble usually scares the fish off
    if (rng() < 0.6) {
      toast('Too soon — you scared it off!', '#f2a0a0');
      sfx.escape();
      splash(G.bobber.x, G.bobber.y, 12, 0.8);
      G.phase = 'aim';
      G.wait = null;
    } else {
      G.wait.nibbleDip = 6;
      toast('Just a nibble… wait for the plunge!', '#ffe9c4', 1.6);
    }
    return;
  }
  if (G.phase !== 'bite') return;
  const species = G.bite.species;
  const kg = Math.round(rand(species.kg[0], species.kg[1]) * 10) / 10;
  G.reel = {
    species, kg,
    distance: 100,
    tension: 34,
    fishX: G.bobber.x, fishY: G.bobber.y,
    startX: G.bobber.x, startY: G.bobber.y,
    dir: -1,
    surgeState: 'calm', surgeTimer: rand(1.4, 2.4),
    snapTimer: 0, slackTimer: 0, tickTimer: 0, splashTimer: 0,
  };
  G.bite = null;
  G.wait = null;
  G.phase = 'reel';
  splash(G.bobber.x, G.bobber.y, 26, 1.2);
  sfx.hook();
  say(`Hooked a ${species.name}! Hold to reel, ease off when it surges.`);
}

function loseFish(reason) {
  const name = G.reel ? G.reel.species.name : 'fish';
  toast(reason === 'snap' ? `The line snapped — the ${name} is gone!` : `The ${name} shook free…`,
    '#f2a0a0', 3);
  if (reason === 'snap') sfx.snap(); else sfx.escape();
  splash(G.reel.fishX, G.reel.fishY, 22, 1.1);
  G.reel = null;
  G.phase = G.dayOverPending ? 'dayend' : 'aim';
  if (G.phase === 'dayend') endDay();
}

function landFish() {
  const { species, kg } = G.reel;
  const value = Math.max(1, Math.round(kg * species.perKg * TACKLE.charm[G.tackle.charm].worth));
  const isNew = !G.collection.has(species.id);
  G.collection.set(species.id, Math.max(kg, G.collection.get(species.id) || 0));
  G.catchesToday.push({ species, kg, value });
  G.coins += value;
  G.earnedToday += value;
  G.caught = { species, kg, value, isNew, t: 0 };
  G.reel = null;
  G.phase = 'caught';
  confetti(W / 2, 210, species.rarity >= 3 ? 90 : 46);
  sparkle(W / 2, 300, 26, RARITIES[species.rarity].color);
  sfx.catchJingle(species.rarity);
  setTimeout(() => sfx.coin(), 350);
  say(`Caught a ${species.name}, ${kg.toFixed(1)} kilograms, worth ${value} coins.`);
  checkQuests();
}

function questProgress(q) {
  switch (q.kind) {
    case 'catch': return G.catchesToday.length;
    case 'rare': return G.catchesToday.filter((c) => c.species.rarity >= 3).length;
    case 'kg': return Math.floor(todayKg());
    case 'coins': return G.earnedToday;
    case 'species': return new Set(G.catchesToday.map((c) => c.species.id)).size;
    case 'big': return G.catchesToday.some((c) => c.kg >= q.goal) ? q.goal : Math.floor(Math.max(0, ...G.catchesToday.map((c) => c.kg)));
    default: return 0;
  }
}

function checkQuests() {
  for (const q of G.quests) {
    q.progress = questProgress(q);
    if (!q.done && q.progress >= q.goal) {
      q.done = true;
      G.coins += q.reward;
      floater(W / 2, 128, `Quest done: ${q.text}  +${q.reward}¢`, '#7fd08c', 24);
      sfx.quest();
    }
  }
}

function endDay() {
  G.phase = 'dayend';
  G.overlay = null;
  const worth = todayWorth();
  if (worth > G.bestWorth) {
    G.bestWorth = worth;
    try { localStorage.setItem('dawncatch-best', String(worth)); } catch { /* ignore */ }
  }
  sfx.dayEnd();
  say(`Day ${G.day} over. ${G.catchesToday.length} fish worth ${worth} coins.`);
}

// ---------------------------------------------------------------- update
function rodTip() {
  // mirrors the geometry drawAngler uses, so the line starts at the real tip
  const hand = { x: DOCK.anglerX + 34, y: DOCK.deckY - 10 - 112 + 34 };
  return {
    x: hand.x + Math.cos(G.rodAngle) * 205,
    y: hand.y + Math.sin(G.rodAngle) * 205 + G.rodBend * 46,
  };
}

function update(dt) {
  G.time += dt;
  if (G.toast) { G.toast.t -= dt; if (G.toast.t <= 0) G.toast = null; }
  G.shake = Math.max(0, G.shake - dt * 26);

  // ambient life
  for (const s of G.shadows) {
    s.phase += dt * (2 + s.speed / 14);
    s.turnTimer -= dt;
    if (s.turnTimer <= 0) { s.turnTimer = rand(3, 9); if (rng() < 0.55) s.dir *= -1; }
    let vx = s.dir * s.speed, vy = Math.sin(G.time * 0.6 + s.phase) * 7;
    if (G.phase === 'wait' && G.wait && s === G.wait.biter) {
      const dx = G.bobber.x - s.x, dy = G.bobber.y + 26 - s.y;
      const d = Math.hypot(dx, dy) || 1;
      const pull = d > 46 ? 46 : 8;
      vx = (dx / d) * pull; vy = (dy / d) * pull;
      if (Math.abs(dx) > 6) s.dir = dx > 0 ? 1 : -1;
    }
    s.x += vx * dt;
    s.y = clamp(s.y + vy * dt, 356, 660);
    if (s.x < 416) { s.x = 416; s.dir = 1; }
    if (s.x > 1232) { s.x = 1232; s.dir = -1; }
  }
  G.jumperTimer -= dt;
  if (G.jumperTimer <= 0 && !G.jumper) {
    G.jumperTimer = rand(5, 11);
    const pool = SPECIES.filter((s) => s.rarity >= 1 && s.rarity <= 3);
    G.jumper = { t: 0, x: rand(520, 1140), y: rand(400, 600), dir: rng() < 0.5 ? -1 : 1, species: pool[Math.floor(rng() * pool.length)] };
    splash(G.jumper.x, G.jumper.y, 12, 0.8);
  }
  if (G.jumper) {
    G.jumper.t += dt;
    if (G.jumper.t > 0.85) { splash(G.jumper.x + G.jumper.dir * 66, G.jumper.y, 14, 0.9); G.jumper = null; }
  }
  for (const r of G.ripples) { r.t += dt; r.r = 4 + (r.max - 4) * (r.t / 1.1); }
  G.ripples = G.ripples.filter((r) => r.t < 1.1);
  for (const p of G.particles) {
    p.t += dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind === 'drop') p.vy += 620 * dt;
    if (p.kind === 'confetti') { p.vy += 190 * dt; p.vx *= 0.99; p.rot += dt * 6; }
    if (p.kind === 'spark') { p.vx *= 0.94; p.vy = p.vy * 0.94 + 30 * dt; }
  }
  G.particles = G.particles.filter((p) => p.t < p.life);
  for (const f of G.floaters) f.t += dt;
  G.floaters = G.floaters.filter((f) => f.t < f.life);

  if (G.overlay || G.phase === 'title' || G.phase === 'dayend') {
    G.rodAngle = lerp(G.rodAngle, -0.78, dt * 4);
    G.rodBend = lerp(G.rodBend, 0, dt * 4);
    return;
  }

  // the day clock runs while you fish (not while you admire a catch)
  if (G.phase !== 'caught') {
    G.dayElapsed += dt;
    if (G.dayElapsed >= DAY_SECONDS) {
      G.dayElapsed = DAY_SECONDS;
      if (G.phase === 'aim' || G.phase === 'wait' || G.phase === 'cast') { endDay(); return; }
      G.dayOverPending = true;
    }
  }

  // keyboard aim
  const aimSpeed = 340 * dt;
  if (G.keys.has('arrowleft') || G.keys.has('a')) G.aim.x -= aimSpeed;
  if (G.keys.has('arrowright') || G.keys.has('d')) G.aim.x += aimSpeed;
  if (G.keys.has('arrowup') || G.keys.has('w')) G.aim.y -= aimSpeed * 0.7;
  if (G.keys.has('arrowdown') || G.keys.has('s')) G.aim.y += aimSpeed * 0.7;
  G.aim.x = clamp(G.aim.x, 430, 1190);
  G.aim.y = clamp(G.aim.y, 345, 655);

  let targetAngle = -0.8, targetBend = 0;
  if (G.phase === 'aim') {
    if (G.charging) {
      G.power += G.powerDir * dt * 92;
      if (G.power >= 100) { G.power = 100; G.powerDir = -1; }
      if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
      targetAngle = -0.8 - (G.power / 100) * 0.34;
      targetBend = (G.power / 100) * 0.35;
    }
  } else if (G.phase === 'cast') {
    const c = G.castAnim;
    c.t += dt;
    const f = clamp(c.t / c.dur, 0, 1);
    G.bobber.x = lerp(c.from.x, c.to.x, f);
    G.bobber.y = lerp(c.from.y, c.to.y, f) - Math.sin(f * Math.PI) * 150;
    targetAngle = lerp(-1.15, -0.42, Math.min(1, f * 1.6));
    if (f >= 1) landBobber();
  } else if (G.phase === 'wait') {
    targetAngle = -0.62;
    const w = G.wait;
    w.t += dt;
    w.nibbleDip = Math.max(0, w.nibbleDip - dt * 14);
    w.rippleTimer -= dt;
    if (w.rippleTimer <= 0) { w.rippleTimer = 1.4; ripple(G.bobber.x, G.bobber.y, 0.55); }
    if (w.nibbles.length && w.t >= w.nibbles[0]) {
      w.nibbles.shift();
      w.nibbleDip = 5;
      ripple(G.bobber.x, G.bobber.y, 0.7);
      sfx.nibble();
    }
    if (w.t >= w.biteAt) startBite();
  } else if (G.phase === 'bite') {
    targetAngle = -0.55;
    targetBend = 0.3;
    G.bite.t += dt;
    if (G.bite.t >= G.bite.window) {
      toast('It spat the hook — too slow!', '#f2a0a0');
      sfx.escape();
      splash(G.bobber.x, G.bobber.y, 14, 0.9);
      G.bite = null;
      G.phase = G.dayOverPending ? 'dayend' : 'aim';
      if (G.phase === 'dayend') endDay();
    }
  } else if (G.phase === 'reel') {
    updateReel(dt);
    if (G.phase === 'reel') {
      targetAngle = -0.92;
      targetBend = clamp(G.reel.tension / 125, 0, 1);
    }
  } else if (G.phase === 'caught') {
    G.caught.t += dt;
    targetAngle = -0.7;
  }
  G.rodAngle = lerp(G.rodAngle, targetAngle, dt * 7);
  G.rodBend = lerp(G.rodBend, targetBend, dt * 7);
}

function updateReel(dt) {
  const r = G.reel;
  const rod = TACKLE.rod[G.tackle.rod];
  const line = TACKLE.line[G.tackle.line];
  const fight = r.species.fight;
  const holding = G.mouse.down || G.keys.has(' ');

  r.surgeTimer -= dt;
  if (r.surgeTimer <= 0) {
    if (r.surgeState === 'calm') { r.surgeState = 'warn'; r.surgeTimer = 0.5; }
    else if (r.surgeState === 'warn') {
      r.surgeState = 'surge'; r.surgeTimer = rand(0.8, 1.4) * (0.7 + fight * 0.5);
      splash(r.fishX, r.fishY, 18, 1.1);
      sfx.splash(1.1);
      if (rng() < 0.6) r.dir = rng() < 0.5 ? -1 : 1;
    } else { r.surgeState = 'calm'; r.surgeTimer = rand(1.5, 2.7) / (0.7 + fight * 0.45); }
  }
  const surging = r.surgeState === 'surge';

  if (holding) {
    r.tension += (19 + fight * 8 + (surging ? 27 * fight : 0)) * rod.calm * dt;
    const zone = r.tension < 18 ? 0.45 : r.tension <= 82 ? 1 : 0.72;
    r.distance -= (9.8 * rod.reel * zone * (surging ? 0.32 : 1) / (0.72 + fight * 0.5)) * dt;
    r.tickTimer -= dt;
    if (r.tickTimer <= 0) { r.tickTimer = 0.09; sfx.reelTick(); }
    if (r.tension > 88 && rng() < dt * 3) sfx.strain();
  } else {
    r.tension -= 54 * dt;
    r.distance += (surging ? 2.8 * fight : 0.5) * dt;
  }
  r.tension = clamp(r.tension, 0, line.snap + 14);
  r.distance = clamp(r.distance, 0, 100);

  if (r.tension > 100) {
    r.snapTimer += dt;
    G.shake = Math.min(5, G.shake + dt * 9);
    if (r.snapTimer > line.grace) { loseFish('snap'); return; }
  } else r.snapTimer = Math.max(0, r.snapTimer - dt * 2);

  if (r.tension < 7 && r.distance > 12) {
    r.slackTimer += dt;
    if (r.slackTimer > 3) { loseFish('slack'); return; }
  } else r.slackTimer = 0;

  // where the fish is: distance maps back toward the dock, surges pull away
  const baseX = lerp(408, r.startX, r.distance / 100);
  const sway = Math.sin(G.time * (surging ? 5.2 : 2.1)) * (surging ? 30 : 15);
  r.fishX = clamp(baseX + sway + (surging ? 26 : 0), 392, 1226);
  r.fishY = clamp(r.startY + Math.sin(G.time * 3.1) * 7, 348, 664);
  r.splashTimer -= dt;
  if (r.splashTimer <= 0) {
    r.splashTimer = surging ? 0.16 : 0.42;
    splash(r.fishX, r.fishY, surging ? 9 : 4, surging ? 1 : 0.6);
  }
  if (r.distance <= 0) landFish();
}

// ---------------------------------------------------------------- drawing
function button(x, y, w, h, label, action, { fill = 'rgba(24,40,58,0.88)', color = '#eaf4ff', size = 16, disabled = false } = {}) {
  const hover = !disabled && G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  rr(ctx, x, y, w, h, 11);
  ctx.fillStyle = disabled ? 'rgba(60,66,74,0.75)' : hover ? 'rgba(46,90,110,0.95)' : fill;
  ctx.fill();
  ctx.strokeStyle = hover ? '#ffd94d' : 'rgba(255,255,255,0.28)';
  ctx.lineWidth = hover ? 2.2 : 1.4;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, { size, align: 'center', color: disabled ? '#9aa3ad' : color });
  if (!disabled) G.buttons.push({ x, y, w, h, action });
  return hover;
}

function drawLine(toX, toY, tension01) {
  const tip = rodTip();
  const sag = lerp(74, 6, clamp(tension01, 0, 1));
  ctx.strokeStyle = 'rgba(240,248,255,0.85)';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + toX) / 2, (tip.y + toY) / 2 + sag, toX, toY);
  ctx.stroke();
}

function drawScene() {
  const pal = paletteAt(dayT());
  ctx.save();
  if (G.shake > 0) ctx.translate(rand(-G.shake, G.shake) * 0.6, rand(-G.shake, G.shake) * 0.6);
  drawSkyAndLand(ctx, G.time, dayT(), pal);
  drawWaterBase(ctx, G.time, dayT(), pal);

  // fish shadows under the surface
  for (const s of G.shadows) {
    const near = G.phase === 'wait' && G.wait && s === G.wait.biter;
    drawFish(ctx, s.x, s.y, s.len, s.species, {
      dir: s.dir, wag: s.phase * 2.4, silhouette: true, alpha: near ? 0.62 : 0.42,
    });
  }
  if (G.jumper) {
    const j = G.jumper, f = j.t / 0.85;
    const x = j.x + j.dir * f * 66;
    const y = j.y - Math.sin(f * Math.PI) * 74;
    drawFish(ctx, x, y, 74, j.species, { dir: j.dir, wag: G.time * 18, tilt: (f - 0.5) * 1.5 });
  }

  drawWaterLight(ctx, G.time, dayT(), pal);

  for (const r of G.ripples) {
    ctx.strokeStyle = `rgba(255,255,255,${0.42 * (1 - r.t / 1.1)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r, r.r * 0.30, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawDock(ctx, G.time, dayT());

  // aim marker
  if (G.phase === 'aim' && !G.overlay) {
    const pulse = 1 + Math.sin(G.time * 4) * 0.08;
    ctx.strokeStyle = 'rgba(255,217,77,0.9)';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(G.aim.x, G.aim.y, 30 * pulse, 10 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(G.aim.x, G.aim.y, 13 * pulse, 4.6 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(G.aim.x, G.aim.y, 3, 0, Math.PI * 2); ctx.fill();
    const depth = depthAt(G.aim.x, G.aim.y);
    const label = depth < 0.33 ? 'shallows' : depth < 0.66 ? 'mid-water' : 'the deep';
    text(ctx, label, G.aim.x, G.aim.y - 26, { size: 14, align: 'center', color: '#ffe9c4' });
  }

  const reelingNow = G.phase === 'reel' && (G.mouse.down || G.keys.has(' '));
  drawAngler(ctx, G.time, G.rodAngle, G.rodBend, reelingNow);

  // line + bobber / hooked fish
  if (G.phase === 'title' || G.phase === 'aim' || G.phase === 'caught' || G.phase === 'dayend') {
    if (G.phase === 'title') {
      drawLine(G.bobber.x, G.bobber.y - 8, 0.25);
      drawBobber(ctx, G.bobber.x, G.bobber.y + Math.sin(G.time * 1.7) * 2.4);
      if (Math.sin(G.time * 0.9) > 0.86) ripple(G.bobber.x, G.bobber.y, 0.6);
    } else {
      const tip = rodTip();
      const dangleX = tip.x + 14 + Math.sin(G.time * 1.6) * 5;
      const dangleY = tip.y + 52;
      drawLine(dangleX, dangleY - 14, 0.05);
      drawBobber(ctx, dangleX, dangleY);
    }
  } else if (G.phase === 'cast') {
    drawLine(G.bobber.x, G.bobber.y - 8, 0.55);
    drawBobber(ctx, G.bobber.x, G.bobber.y);
  } else if (G.phase === 'wait' || G.phase === 'bite') {
    const dip = G.phase === 'bite' ? 13 : (G.wait ? G.wait.nibbleDip : 0);
    const bobY = G.bobber.y + Math.sin(G.time * 2.1) * 2.2;
    drawLine(G.bobber.x, bobY + dip - 10, G.phase === 'bite' ? 0.8 : 0.3);
    drawBobber(ctx, G.bobber.x, bobY, dip);
    if (G.phase === 'bite') {
      const f = 1 - G.bite.t / G.bite.window;
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(G.bobber.x, bobY - 46, 21, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#e23b3b';
      ctx.beginPath(); ctx.arc(G.bobber.x, bobY - 46, 17, 0, Math.PI * 2); ctx.fill();
      text(ctx, '!', G.bobber.x, bobY - 45, { size: 26, align: 'center', color: '#fff' });
    } else if (G.wait && G.wait.nibbleDip > 2) {
      text(ctx, '…', G.bobber.x + 20, bobY - 30, { size: 24, align: 'center', color: '#ffe9c4' });
    }
  } else if (G.phase === 'reel') {
    const r = G.reel;
    const len = 66 + r.kg * 15;
    drawFish(ctx, r.fishX, r.fishY + 8, len, r.species, {
      dir: r.fishX > 470 ? 1 : -1,
      wag: G.time * (r.surgeState === 'surge' ? 21 : 12),
      tilt: Math.sin(G.time * 6) * 0.16,
    });
    drawLine(r.fishX + (r.fishX > 470 ? len * 0.46 : -len * 0.46), r.fishY + 2, r.tension / 100);
    if (r.surgeState === 'warn') {
      text(ctx, 'it is about to run!', r.fishX, r.fishY - 52, { size: 17, align: 'center', color: '#ffd94d' });
    }
  }

  drawReeds(ctx, G.time);

  // particles + floaters
  for (const p of G.particles) {
    const a = 1 - p.t / p.life;
    if (p.kind === 'drop') {
      ctx.fillStyle = `rgba(220,242,255,${0.85 * a})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.t * 5);
      ctx.fillRect(-p.r, -p.r * 0.36, p.r * 2, p.r * 0.72);
      ctx.restore();
    } else if (p.kind === 'confetti') {
      ctx.save();
      ctx.globalAlpha = Math.min(1, a * 1.6);
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      ctx.restore();
    }
  }
  for (const f of G.floaters) {
    text(ctx, f.str, f.x, f.y - f.t * 34, {
      size: f.size, align: 'center', color: f.color, alpha: 1 - (f.t / f.life) ** 2,
    });
  }
  ctx.restore();
}

function drawHUD() {
  if (G.phase === 'title') return;
  // day + clock, top-left
  panel(ctx, 16, 14, 252, 74);
  text(ctx, `Day ${G.day}`, 32, 38, { size: 23, color: '#ffe9c4' });
  text(ctx, clockLabel(), 122, 38, { size: 23, color: '#fff' });
  text(ctx, G.dayOverPending ? 'last fish!' : 'dusk 20:00', 252, 39, { size: 12.5, align: 'right', color: '#a8c8e0' });
  rr(ctx, 32, 58, 220, 10, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
  const grad = ctx.createLinearGradient(32, 0, 252, 0);
  grad.addColorStop(0, '#ffb36b'); grad.addColorStop(0.5, '#ffe9a8'); grad.addColorStop(1, '#e88a5e');
  rr(ctx, 32, 58, Math.max(10, 220 * dayT()), 10, 5);
  ctx.fillStyle = grad; ctx.fill();
  ctx.fillStyle = '#fff7d6';
  ctx.beginPath(); ctx.arc(32 + 220 * dayT(), 63, 7, 0, Math.PI * 2); ctx.fill();

  // quests under the clock
  panel(ctx, 16, 98, 252, 30 + G.quests.length * 27);
  text(ctx, "Dockmaster's quests", 32, 116, { size: 14.5, color: '#ffd94d' });
  G.quests.forEach((q, i) => {
    const y = 142 + i * 27;
    const prog = q.done ? q.goal : Math.min(questProgress(q), q.goal);
    text(ctx, q.done ? '✓' : '•', 34, y, { size: 16, align: 'center', color: q.done ? '#7fd08c' : '#a8c8e0' });
    text(ctx, q.text, 48, y, { size: 14.5, color: q.done ? '#7fd08c' : '#eaf4ff', weight: 600 });
    text(ctx, q.done ? `+${q.reward}¢` : `${prog}/${q.goal}`, 252, y, { size: 14, align: 'right', color: q.done ? '#7fd08c' : '#a8c8e0' });
  });

  // coins + catch counter, top-right
  panel(ctx, W - 316, 14, 300, 74);
  drawCoin(ctx, W - 290, 40, 13);
  text(ctx, `${G.coins}¢`, W - 270, 40, { size: 25, color: '#ffd94d' });
  drawFish(ctx, W - 158, 40, 46, SPECIES[3], { wag: G.time * 6 });
  text(ctx, `${G.catchesToday.length} caught`, W - 126, 40, { size: 19, color: '#fff' });
  text(ctx, `today: ${todayKg().toFixed(1)} kg · worth ${todayWorth()}¢`, W - 166, 70, { size: 15, align: 'center', color: '#ffe9c4' });

  // buttons
  const by = 98;
  button(W - 316, by, 92, 38, 'Shop  B', () => { G.overlay = 'shop'; sfx.click(); });
  button(W - 216, by, 92, 38, 'Log  L', () => { G.overlay = 'log'; sfx.click(); });
  button(W - 116, by, 100, 38, isMuted() ? 'Sound off' : 'Sound on', () => { setMuted(!isMuted()); });
  button(W - 316, by + 46, 92, 38, 'Help  H', () => { G.overlay = 'help'; sfx.click(); });
  button(W - 216, by + 46, 92, 38, 'Pause  P', () => { G.overlay = 'pause'; sfx.click(); });
  panel(ctx, W - 116, by + 46, 100, 38, { fill: 'rgba(16,26,40,0.62)' });
  text(ctx, `${SHOP.map((s) => '').join('')}${G.tackle.rod + G.tackle.bait + G.tackle.line + G.tackle.charm}/8 tackle`, W - 66, by + 66, { size: 13.5, align: 'center', color: '#a8c8e0' });

  // toast
  if (G.toast) {
    const wdt = Math.max(300, G.toast.msg.length * 10.4);
    panel(ctx, W / 2 - wdt / 2, 18, wdt, 44, { fill: 'rgba(16,26,40,0.82)' });
    text(ctx, G.toast.msg, W / 2, 41, { size: 19, align: 'center', color: G.toast.color });
  }

  drawContextBar();
}

function drawContextBar() {
  if (G.overlay || G.phase === 'caught' || G.phase === 'dayend') return;
  let prompt = '';
  if (G.phase === 'aim') prompt = G.charging ? 'Release in the golden zone to land on your mark!' : 'Move the mouse to aim · hold mouse / Space to charge your cast';
  else if (G.phase === 'cast') prompt = '…';
  else if (G.phase === 'wait') prompt = 'Watch the bobber… strike (click / Space) the instant it plunges!';
  else if (G.phase === 'bite') prompt = 'STRIKE! Click or press Space — now!';
  else if (G.phase === 'reel') prompt = 'Hold to reel · ease off when it surges · keep tension in the green';
  if (prompt) {
    const wdt = Math.max(360, prompt.length * 8.6);
    panel(ctx, W / 2 - wdt / 2, H - 52, wdt, 38, { fill: 'rgba(16,26,40,0.72)' });
    text(ctx, prompt, W / 2, H - 32, { size: 16.5, align: 'center', color: G.phase === 'bite' ? '#ffd94d' : '#eaf4ff' });
  }

  if (G.phase === 'aim' && G.charging) {
    const x = W / 2 - 230, y = H - 108, w = 460, h = 26;
    panel(ctx, x - 14, y - 34, w + 28, h + 58);
    text(ctx, 'CAST POWER', W / 2, y - 16, { size: 14, align: 'center', color: '#ffd94d' });
    rr(ctx, x, y, w, h, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
    rr(ctx, x + w * 0.68, y, w * 0.16, h, 4);                 // golden zone
    ctx.fillStyle = 'rgba(255,217,77,0.55)'; ctx.fill();
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#57b8e6'); grad.addColorStop(0.7, '#7fd08c'); grad.addColorStop(1, '#e85d3d');
    rr(ctx, x, y, Math.max(12, w * G.power / 100), h, 9);
    ctx.fillStyle = grad; ctx.fill();
    text(ctx, `${Math.round(G.power)}`, x + w * G.power / 100, y + h / 2 + 1, { size: 15, align: 'center', color: '#10202e' });
  }

  if (G.phase === 'reel' && G.reel) {
    const r = G.reel;
    const line = TACKLE.line[G.tackle.line];
    // tension meter, right side
    const x = W - 92, y = 240, w = 34, h = 302;
    panel(ctx, x - 16, y - 44, w + 32, h + 66);
    text(ctx, 'TENSION', x + w / 2, y - 24, { size: 13.5, align: 'center', color: '#ffd94d' });
    const zone = (from, to, color) => {
      const y1 = y + h - (to / line.snap) * h;
      const y2 = y + h - (from / line.snap) * h;
      ctx.fillStyle = color;
      ctx.fillRect(x, y1, w, y2 - y1);
    };
    rr(ctx, x, y, w, h, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill();
    ctx.save();
    rr(ctx, x, y, w, h, 8); ctx.clip();
    zone(0, 18, 'rgba(87,184,230,0.55)');
    zone(18, 82, 'rgba(127,208,140,0.65)');
    zone(82, 100, 'rgba(242,163,65,0.75)');
    zone(100, line.snap, 'rgba(226,59,59,0.85)');
    const fillH = (clamp(r.tension, 0, line.snap) / line.snap) * h;
    ctx.fillStyle = r.tension > 100 ? '#ff5a4d' : '#fff7d6';
    ctx.fillRect(x, y + h - fillH, w, 5);
    ctx.restore();
    text(ctx, r.tension > 100 ? 'SNAP!' : r.tension < 18 ? 'slack' : r.tension <= 82 ? 'perfect' : 'careful', x + w / 2, y + h + 20,
      { size: 14, align: 'center', color: r.tension > 100 ? '#ff8a7d' : '#eaf4ff' });

    // distance bar, bottom centre
    const bx = W / 2 - 260, bw = 520, byy = H - 104;
    panel(ctx, bx - 16, byy - 36, bw + 32, 62);
    text(ctx, `Reeling in the ${r.species.name} — ${r.kg.toFixed(1)} kg`, W / 2, byy - 17, { size: 15.5, align: 'center', color: '#ffe9c4' });
    rr(ctx, bx, byy, bw, 16, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
    rr(ctx, bx, byy, Math.max(14, bw * (1 - r.distance / 100)), 16, 8);
    ctx.fillStyle = '#7fd08c'; ctx.fill();
    drawFish(ctx, bx + bw * (1 - r.distance / 100), byy + 8, 40, r.species, { wag: G.time * 10 });
    if (r.slackTimer > 0.4) {
      text(ctx, 'Too slack — it is shaking the hook loose!', W / 2, byy + 40, { size: 15, align: 'center', color: '#8fd0f2' });
    }
  }
}

// ---------------------------------------------------------------- overlays
function dim() {
  ctx.fillStyle = 'rgba(8,14,24,0.55)';
  ctx.fillRect(0, 0, W, H);
}

function drawTitle() {
  ctx.fillStyle = 'rgba(8,14,24,0.34)';
  ctx.fillRect(0, 0, W, H);
  const cx = W / 2;
  // logo
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 104px "Trebuchet MS", Verdana, sans-serif';
  const grad = ctx.createLinearGradient(0, 96, 0, 210);
  grad.addColorStop(0, '#fff3cf');
  grad.addColorStop(0.55, '#ffb36b');
  grad.addColorStop(1, '#e85d3d');
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#40260f';
  ctx.fillText('DAWNCATCH', cx, 158);
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = grad;
  ctx.fillText('DAWNCATCH', cx, 152);
  ctx.restore();
  drawFish(ctx, cx - 352, 152, 92, SPECIES[11], { dir: 1, wag: G.time * 7 });
  drawFish(ctx, cx + 352, 152, 92, SPECIES[5], { dir: -1, wag: G.time * 7 + 2 });
  text(ctx, '· Emberfall Lake ·', cx, 226, { size: 27, align: 'center', color: '#ffe9c4' });
  text(ctx, 'Cast at dawn, fight the fish on a singing line, and see what the day was worth by dusk.',
    cx, 266, { size: 18, align: 'center', color: '#d8ecf7', weight: 600 });

  panel(ctx, cx - 300, 300, 600, 196, { fill: 'rgba(14,24,38,0.82)' });
  const lines = [
    ['1', 'Aim with the mouse, hold to charge, release in the golden zone.'],
    ['2', 'Wait for the bobber to plunge — then strike, fast!'],
    ['3', 'Hold to reel. Ease off when the fish surges, or the line snaps.'],
    ['4', 'Sell your catch, finish quests, upgrade tackle at the shop.'],
  ];
  lines.forEach(([n, s], i) => {
    const y = 336 + i * 40;
    ctx.fillStyle = '#f2a541';
    ctx.beginPath(); ctx.arc(cx - 258, y, 14, 0, Math.PI * 2); ctx.fill();
    text(ctx, n, cx - 258, y + 1, { size: 16, align: 'center', color: '#40260f' });
    text(ctx, s, cx - 232, y, { size: 17.5, color: '#eaf4ff', weight: 600 });
  });

  button(cx - 150, 522, 300, 62, '▶  Start fishing', () => { unlockAudio(); sfx.click(); newGame(); },
    { fill: 'rgba(46,125,80,0.92)', size: 24 });
  button(cx - 150, 598, 300, 46, 'How to play  (H)', () => { G.overlay = 'help'; sfx.click(); }, { size: 17 });
  if (G.bestWorth > 0) text(ctx, `Best day so far: ${G.bestWorth}¢ of fish`, cx, 672, { size: 16, align: 'center', color: '#ffd94d' });
  text(ctx, 'Keyboard + mouse · Space casts and reels · B shop · L log · P pause · M mute',
    cx, 700, { size: 14.5, align: 'center', color: '#a8c8e0', weight: 600 });
}

function drawCaught() {
  const c = G.caught;
  const rar = RARITIES[c.species.rarity];
  dim();
  const x = W / 2 - 330, y = 104, w = 660, h = 470;
  panel(ctx, x, y, w, h, { fill: 'rgba(14,26,40,0.94)', stroke: rar.color, r: 20 });
  text(ctx, c.species.rarity === 0 ? 'You caught… something' : 'You caught a fish!', W / 2, y + 42,
    { size: 21, align: 'center', color: '#a8c8e0' });
  // rarity banner
  const bw = 300;
  rr(ctx, W / 2 - bw / 2, y + 62, bw, 34, 17);
  ctx.fillStyle = rar.color; ctx.fill();
  text(ctx, `${rar.name.toUpperCase()}${rar.stars ? '  ' + '★'.repeat(rar.stars) : ''}`, W / 2, y + 80,
    { size: 17, align: 'center', color: '#1c2430' });
  if (c.isNew && c.species.rarity > 0) {
    rr(ctx, W / 2 + 168, y + 62, 128, 34, 17);
    ctx.fillStyle = '#e23b3b'; ctx.fill();
    text(ctx, 'NEW SPECIES!', W / 2 + 232, y + 80, { size: 14.5, align: 'center', color: '#fff' });
  }
  // the fish, big and proud, over a ripple
  ctx.strokeStyle = 'rgba(140,200,230,0.5)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(W / 2, y + 252, 150 + i * 44 + Math.sin(G.time * 2 + i) * 5, 22 + i * 9, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  const pop = Math.min(1, c.t * 3.2);
  const ease = 1 - (1 - pop) ** 3;
  drawFish(ctx, W / 2, y + 208 + Math.sin(G.time * 2.4) * 5, (190 + c.kg * 16) * ease, c.species,
    { wag: G.time * 9, tilt: Math.sin(G.time * 2.4) * 0.05 });
  text(ctx, c.species.name, W / 2, y + 308, { size: 40, align: 'center', color: '#fff' });
  text(ctx, `“${c.species.blurb}”`, W / 2, y + 342, { size: 16, align: 'center', color: '#a8c8e0', weight: 600 });
  // weight + value
  panel(ctx, W / 2 - 236, y + 364, 220, 58, { fill: 'rgba(255,255,255,0.07)' });
  text(ctx, `${c.kg.toFixed(1)} kg`, W / 2 - 126, y + 386, { size: 26, align: 'center', color: '#8fd0f2' });
  text(ctx, 'weight', W / 2 - 126, y + 410, { size: 13, align: 'center', color: '#a8c8e0' });
  panel(ctx, W / 2 + 16, y + 364, 220, 58, { fill: 'rgba(255,217,77,0.12)' });
  drawCoin(ctx, W / 2 + 74, y + 386, 13);
  text(ctx, `+${c.value}`, W / 2 + 146, y + 386, { size: 26, align: 'center', color: '#ffd94d' });
  text(ctx, 'sold at the dock', W / 2 + 126, y + 410, { size: 13, align: 'center', color: '#a8c8e0' });
  text(ctx, `Catch #${G.catchesToday.length} today · the day is worth ${todayWorth()}¢ so far`,
    W / 2, y + 446, { size: 16, align: 'center', color: '#ffe9c4' });
  button(W / 2 - 130, y + h + 18, 260, 52, G.dayOverPending ? 'See the day’s tally' : 'Cast again  (Space)',
    continueAfterCatch, { fill: 'rgba(46,125,80,0.92)', size: 19 });
}

function continueAfterCatch() {
  sfx.click();
  G.caught = null;
  if (G.dayOverPending) endDay();
  else G.phase = 'aim';
}

function drawShop() {
  dim();
  const x = 92, y = 62, w = 1096, h = 596;
  panel(ctx, x, y, w, h, { fill: 'rgba(14,26,40,0.95)', r: 20 });
  text(ctx, 'Dockside Shop', x + 36, y + 46, { size: 34, color: '#ffe9c4' });
  text(ctx, 'Better tackle, braver fish. Keys 1–4 buy too.', x + 36, y + 82, { size: 15.5, color: '#a8c8e0', weight: 600 });
  drawCoin(ctx, x + w - 196, y + 44, 15);
  text(ctx, `${G.coins} coins`, x + w - 172, y + 45, { size: 24, color: '#ffd94d' });
  button(x + w - 150, y + h - 66, 118, 44, 'Close  B', () => { G.overlay = null; sfx.click(); });

  SHOP.forEach((cat, i) => {
    const rowY = y + 112 + i * 104;
    const tier = G.tackle[cat.id];
    const cur = cat.tiers[tier];
    const next = cat.tiers[tier + 1];
    panel(ctx, x + 30, rowY, 716, 92, { fill: 'rgba(255,255,255,0.055)' });
    // icon medallion
    ctx.fillStyle = 'rgba(242,165,65,0.18)';
    ctx.beginPath(); ctx.arc(x + 82, rowY + 46, 34, 0, Math.PI * 2); ctx.fill();
    drawShopIcon(cat.icon, x + 82, rowY + 46);
    text(ctx, `${i + 1}. ${cat.label}`, x + 132, rowY + 26, { size: 15, color: '#a8c8e0' });
    text(ctx, cur.name, x + 132, rowY + 52, { size: 22, color: '#fff' });
    for (let p = 0; p < 3; p++) {
      ctx.fillStyle = p <= tier ? '#ffd94d' : 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.arc(x + 140 + p * 20, rowY + 76, 5.5, 0, Math.PI * 2); ctx.fill();
    }
    if (next) {
      text(ctx, `→ ${next.name}`, x + 398, rowY + 34, { size: 19, color: '#ffe9c4' });
      text(ctx, next.note, x + 398, rowY + 62, { size: 14, color: '#a8c8e0', weight: 600 });
      const afford = G.coins >= next.price;
      button(x + 600, rowY + 22, 128, 48, `Buy ${next.price}¢`, () => buy(cat.id),
        { fill: afford ? 'rgba(46,125,80,0.92)' : undefined, disabled: !afford, size: 17 });
    } else {
      text(ctx, 'Best there is — the lake respects you.', x + 420, rowY + 46, { size: 16, color: '#7fd08c', weight: 600 });
    }
  });

  // today's log, right column: what the day is worth
  const lx = x + 766, lw = 300;
  panel(ctx, lx, y + 112, lw, 404, { fill: 'rgba(255,217,77,0.07)', stroke: 'rgba(255,217,77,0.35)' });
  text(ctx, "Today's catch log", lx + 20, y + 140, { size: 19, color: '#ffd94d' });
  const rows = G.catchesToday.slice(-9);
  if (!rows.length) text(ctx, 'Nothing yet — the fish are waiting.', lx + 20, y + 176, { size: 14.5, color: '#a8c8e0', weight: 600 });
  rows.forEach((c, i) => {
    const ry = y + 172 + i * 30;
    drawFish(ctx, lx + 34, ry, 42, c.species, { wag: G.time * 5 + i });
    text(ctx, c.species.name, lx + 66, ry, { size: 14.5, color: '#eaf4ff', weight: 600 });
    text(ctx, `${c.kg.toFixed(1)}kg · ${c.value}¢`, lx + lw - 16, ry, { size: 14, align: 'right', color: '#ffe9c4' });
  });
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath(); ctx.moveTo(lx + 18, y + 452); ctx.lineTo(lx + lw - 18, y + 452); ctx.stroke();
  text(ctx, `${G.catchesToday.length} fish · ${todayKg().toFixed(1)} kg`, lx + 20, y + 476, { size: 16, color: '#eaf4ff' });
  text(ctx, `worth ${todayWorth()}¢`, lx + lw - 16, y + 476, { size: 19, align: 'right', color: '#ffd94d' });
  text(ctx, 'The day pauses while you shop.', x + 36, y + h - 42, { size: 14, color: '#a8c8e0', weight: 600 });
}

function drawShopIcon(icon, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  if (icon === 'rod') {
    ctx.strokeStyle = '#a87c50'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-20, 20); ctx.quadraticCurveTo(2, -6, 24, -22); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,248,255,0.8)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(24, -22); ctx.quadraticCurveTo(26, 2, 20, 16); ctx.stroke();
    ctx.fillStyle = '#e23b3b';
    ctx.beginPath(); ctx.arc(20, 18, 5, 0, Math.PI * 2); ctx.fill();
  } else if (icon === 'bait') {
    ctx.strokeStyle = '#f2a0b5'; ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-18, 8);
    ctx.quadraticCurveTo(-6, -14, 4, 2);
    ctx.quadraticCurveTo(12, 14, 20, -6);
    ctx.stroke();
    ctx.fillStyle = '#2b2b33';
    ctx.beginPath(); ctx.arc(20, -8, 2.4, 0, Math.PI * 2); ctx.fill();
  } else if (icon === 'line') {
    ctx.strokeStyle = '#d8dee6'; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.ellipse(0, -8 + i * 9, 19 - i * 3, 6, 0, 0, Math.PI * 2); ctx.stroke();
    }
  } else {
    const g = ctx.createRadialGradient(-6, -8, 2, 0, 0, 22);
    g.addColorStop(0, '#fff6e0'); g.addColorStop(0.6, '#f6c9d8'); g.addColorStop(1, '#d88cae');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(-7, -8, 6, 4, -0.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function buy(catId) {
  const cat = SHOP.find((s) => s.id === catId);
  const tier = G.tackle[catId];
  const next = cat.tiers[tier + 1];
  if (!next) return;
  if (G.coins < next.price) { sfx.deny(); toast('Not enough coins — catch a few more fish!', '#f2a0a0'); return; }
  G.coins -= next.price;
  G.tackle[catId] = tier + 1;
  sfx.buy();
  sparkle(W / 2, 200, 18);
  toast(`${next.name} is yours!`, '#7fd08c');
}

function drawLog() {
  dim();
  const x = 92, y = 62, w = 1096, h = 596;
  panel(ctx, x, y, w, h, { fill: 'rgba(14,26,40,0.95)', r: 20 });
  text(ctx, `Catch Log — Day ${G.day}`, x + 36, y + 46, { size: 34, color: '#ffe9c4' });
  text(ctx, `${G.catchesToday.length} fish · ${todayKg().toFixed(1)} kg · the day is worth ${todayWorth()}¢ · ${G.coins} coins in your purse`,
    x + 36, y + 84, { size: 17, color: '#a8c8e0', weight: 600 });
  button(x + w - 150, y + h - 66, 118, 44, 'Close  L', () => { G.overlay = null; sfx.click(); });

  // today's catches, left
  const rows = G.catchesToday.slice(-11);
  if (!rows.length) text(ctx, 'No catches yet today. The lake is patient; be patient back.', x + 36, y + 140, { size: 16, color: '#a8c8e0', weight: 600 });
  rows.forEach((c, i) => {
    const ry = y + 128 + i * 38;
    panel(ctx, x + 30, ry - 16, 500, 34, { fill: 'rgba(255,255,255,0.05)', r: 9 });
    drawFish(ctx, x + 66, ry + 1, 52, c.species, { wag: G.time * 5 + i });
    text(ctx, c.species.name, x + 104, ry + 1, { size: 16, color: '#eaf4ff' });
    text(ctx, RARITIES[c.species.rarity].name, x + 330, ry + 1, { size: 13.5, color: RARITIES[c.species.rarity].color });
    text(ctx, `${c.kg.toFixed(1)} kg · ${c.value}¢`, x + 514, ry + 1, { size: 15.5, align: 'right', color: '#ffe9c4' });
  });

  // collection, right
  const cx = x + 566;
  text(ctx, `Emberfall collection — ${G.collection.size}/${SPECIES.length} species`, cx, y + 122, { size: 19, color: '#ffd94d' });
  SPECIES.forEach((s, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const px = cx + col * 172, py = y + 146 + row * 104;
    const known = G.collection.has(s.id);
    panel(ctx, px, py, 160, 94, { fill: known ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.025)', r: 12 });
    drawFish(ctx, px + 80, py + 34, 86, s, { wag: G.time * 5 + i, silhouette: !known, alpha: known ? 1 : 0.55 });
    text(ctx, known ? s.name : '???', px + 80, py + 68, { size: 13.5, align: 'center', color: known ? '#eaf4ff' : '#7d8a96' });
    text(ctx, known ? `best ${G.collection.get(s.id).toFixed(1)} kg` : RARITIES[s.rarity].name,
      px + 80, py + 84, { size: 12, align: 'center', color: RARITIES[s.rarity].color, weight: 600 });
  });
}

function drawHelp() {
  dim();
  const x = W / 2 - 400, y = 74, w = 800, h = 560;
  panel(ctx, x, y, w, h, { fill: 'rgba(14,26,40,0.96)', r: 20 });
  text(ctx, 'How to fish Emberfall Lake', W / 2, y + 48, { size: 31, align: 'center', color: '#ffe9c4' });
  const rows = [
    ['Aim & cast', 'Move the mouse (or WASD / arrows) to pick a spot. Hold mouse or Space to charge, release in the golden zone to land on your mark. Deep water hides rarer fish.'],
    ['The bite', 'Fish nibble first — ignore the dips. When the bobber plunges and the red ! appears, click or press Space instantly to hook it.'],
    ['The fight', 'Hold to reel the fish in. Tension in the green reels fastest. When the fish shakes and runs, let go or the line snaps. Too slack for too long and it shakes free.'],
    ['The day', 'You fish 06:00–20:00. Every catch is sold at the dock and written in the log (L). Finish the dockmaster’s quests for bonus coins.'],
    ['The shop', 'Spend coins (B) on a better rod, bait, line and charm. Bait draws rarer fish; a charm makes every fish worth more.'],
    ['Keys', 'Space cast / strike / reel · B shop · L log · H help · P pause · M mute · 1–4 buy in the shop · Esc closes panels.'],
  ];
  rows.forEach(([title, body], i) => {
    const ry = y + 104 + i * 66;
    text(ctx, title, x + 40, ry, { size: 18, color: '#ffd94d' });
    wrapText(body, x + 40, ry + 26, w - 80, 15.5, '#d8ecf7');
  });
  button(W / 2 - 110, y + h - 64, 220, 46, 'Back to the lake', () => { G.overlay = null; sfx.click(); }, { size: 17 });
}

function wrapText(str, x, y, maxWidth, size, color) {
  ctx.save();
  ctx.font = `600 ${size}px "Trebuchet MS", Verdana, sans-serif`;
  const words = str.split(' ');
  let line = '', ly = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxWidth && line) {
      text(ctx, line, x, ly, { size, color, weight: 600 });
      line = word; ly += size + 5;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) text(ctx, line, x, ly, { size, color, weight: 600 });
  ctx.restore();
}

function drawPause() {
  dim();
  const x = W / 2 - 230, y = 170, w = 460, h = 360;
  panel(ctx, x, y, w, h, { fill: 'rgba(14,26,40,0.96)', r: 20 });
  text(ctx, 'Paused', W / 2, y + 56, { size: 38, align: 'center', color: '#ffe9c4' });
  text(ctx, 'The fish wait. They are good at that.', W / 2, y + 96, { size: 15.5, align: 'center', color: '#a8c8e0', weight: 600 });
  button(W / 2 - 150, y + 130, 300, 52, 'Keep fishing  (P)', () => { G.overlay = null; sfx.click(); }, { size: 19 });
  button(W / 2 - 150, y + 196, 300, 52, 'Restart the day', () => { G.overlay = null; newDay(); sfx.click(); }, { size: 18 });
  button(W / 2 - 150, y + 262, 300, 52, 'Back to title', () => { G.overlay = null; G.phase = 'title'; sfx.click(); }, { size: 18 });
}

function drawDayEnd() {
  dim();
  const x = W / 2 - 380, y = 84, w = 760, h = 512;
  panel(ctx, x, y, w, h, { fill: 'rgba(14,26,40,0.95)', r: 20 });
  text(ctx, `Day ${G.day} — the tally`, W / 2, y + 52, { size: 36, align: 'center', color: '#ffe9c4' });
  const best = G.catchesToday.reduce((a, c) => (c.value > (a?.value || 0) ? c : a), null);
  if (best) {
    drawFish(ctx, W / 2, y + 150, 190 + best.kg * 12, best.species, { wag: G.time * 7 });
    text(ctx, `Best of the day: ${best.species.name}, ${best.kg.toFixed(1)} kg, ${best.value}¢`,
      W / 2, y + 216, { size: 18, align: 'center', color: RARITIES[best.species.rarity].color });
  } else {
    text(ctx, 'An empty creel. Even the boot stayed home.', W / 2, y + 160, { size: 19, align: 'center', color: '#a8c8e0' });
  }
  const stats = [
    ['Fish caught', `${G.catchesToday.length}`],
    ['Total weight', `${todayKg().toFixed(1)} kg`],
    ['The day was worth', `${todayWorth()}¢`],
    ['Quests finished', `${G.quests.filter((q) => q.done).length} / ${G.quests.length}`],
    ['Coins in your purse', `${G.coins}¢`],
    ['Species collected', `${G.collection.size} / ${SPECIES.length}`],
  ];
  stats.forEach(([label, value], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const px = x + 52 + col * 348, py = y + 252 + row * 62;
    panel(ctx, px, py, 320, 52, { fill: 'rgba(255,255,255,0.055)' });
    text(ctx, label, px + 18, py + 27, { size: 15, color: '#a8c8e0', weight: 600 });
    text(ctx, value, px + 302, py + 27, { size: 20, align: 'right', color: '#ffe9c4' });
  });
  if (G.bestWorth > 0) text(ctx, `Best day ever: ${G.bestWorth}¢`, W / 2, y + 452, { size: 15, align: 'center', color: '#ffd94d' });
  button(W / 2 - 240, y + h + 18, 230, 54, `Start day ${G.day + 1}`, () => { G.day += 1; newDay(); sfx.click(); },
    { fill: 'rgba(46,125,80,0.92)', size: 20 });
  button(W / 2 + 10, y + h + 18, 230, 54, 'Open the shop  B', () => { G.overlay = 'shop'; sfx.click(); }, { size: 18 });
}

function render() {
  G.buttons = [];
  ctx.clearRect(0, 0, W, H);
  drawScene();
  drawHUD();
  if (G.phase === 'title') drawTitle();
  if (G.phase === 'caught') drawCaught();
  if (G.phase === 'dayend') drawDayEnd();
  if (G.overlay === 'shop') drawShop();
  else if (G.overlay === 'log') drawLog();
  else if (G.overlay === 'help') drawHelp();
  else if (G.overlay === 'pause') drawPause();
}

// ---------------------------------------------------------------- input
function toGame(e) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / W, rect.height / H);
  const ox = (rect.width - W * scale) / 2, oy = (rect.height - H * scale) / 2;
  return { x: (e.clientX - rect.left - ox) / scale, y: (e.clientY - rect.top - oy) / scale };
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  const scale = Math.min(canvas.width / W, canvas.height / H);
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - W * scale) / 2, (canvas.height - H * scale) / 2);
}
addEventListener('resize', resize);
resize();

function pressAction() {
  unlockAudio();
  // buttons first
  for (const b of G.buttons) {
    if (G.mouse.x >= b.x && G.mouse.x <= b.x + b.w && G.mouse.y >= b.y && G.mouse.y <= b.y + b.h) {
      b.action();
      return true;
    }
  }
  if (G.overlay || G.phase === 'title' || G.phase === 'dayend') return false;
  if (G.phase === 'aim') startCharge();
  else if (G.phase === 'wait' || G.phase === 'bite') strike();
  else if (G.phase === 'caught') continueAfterCatch();
  return false;
}

canvas.addEventListener('mousemove', (e) => {
  const p = toGame(e);
  G.mouse.x = p.x; G.mouse.y = p.y;
  if (G.phase === 'aim' && !G.overlay) {
    G.aim.x = clamp(p.x, 430, 1190);
    G.aim.y = clamp(p.y, 345, 655);
  }
});
canvas.addEventListener('mousedown', (e) => {
  const p = toGame(e);
  G.mouse.x = p.x; G.mouse.y = p.y;
  G.mouse.down = true;
  pressAction();
});
addEventListener('mouseup', () => {
  G.mouse.down = false;
  if (G.charging) releaseCast();
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('touchstart', (e) => {
  const t = e.touches[0];
  const p = toGame(t);
  G.mouse.x = p.x; G.mouse.y = p.y; G.mouse.down = true;
  if (G.phase === 'aim' && !G.overlay) { G.aim.x = clamp(p.x, 430, 1190); G.aim.y = clamp(p.y, 345, 655); }
  pressAction();
  e.preventDefault();
}, { passive: false });
canvas.addEventListener('touchend', (e) => {
  G.mouse.down = false;
  if (G.charging) releaseCast();
  e.preventDefault();
}, { passive: false });

addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) e.preventDefault();
  if (e.repeat) return;
  G.keys.add(key);
  unlockAudio();
  if (key === 'm') { setMuted(!isMuted()); return; }
  if (key === 'escape') {
    if (G.overlay) G.overlay = null;
    else if (G.phase !== 'title') G.overlay = 'pause';
    return;
  }
  if (key === 'b' && G.phase !== 'title') { G.overlay = G.overlay === 'shop' ? null : 'shop'; return; }
  if (key === 'l' && G.phase !== 'title') { G.overlay = G.overlay === 'log' ? null : 'log'; return; }
  if (key === 'h') { G.overlay = G.overlay === 'help' ? null : 'help'; return; }
  if (key === 'p' && G.phase !== 'title') { G.overlay = G.overlay === 'pause' ? null : 'pause'; return; }
  if (G.overlay === 'shop' && ['1', '2', '3', '4'].includes(key)) { buy(SHOP[Number(key) - 1].id); return; }
  if (key === 'enter') {
    if (G.phase === 'title' && !G.overlay) { newGame(); return; }
    if (G.phase === 'caught' && !G.overlay) { continueAfterCatch(); return; }
    if (G.phase === 'dayend' && !G.overlay) { G.day += 1; newDay(); return; }
  }
  if (key === ' ') pressAction();
});
addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  G.keys.delete(key);
  if (key === ' ' && G.charging) releaseCast();
});

// ---------------------------------------------------------------- shot staging
function presetCatch(id, kg) {
  const species = SPECIES.find((s) => s.id === id);
  return { species, kg, value: Math.round(kg * species.perKg * 1.25) };
}

function stageShot(name) {
  spawnShadows();
  dealQuests();
  G.time = 14.6;
  if (name === 'title') {
    G.phase = 'title';
    G.dayElapsed = DAY_SECONDS * 0.14;
    G.bobber = { x: 1052, y: 548 };
    G.rodAngle = -0.72;
    ripple(1052, 548, 0.9);
    for (const r of G.ripples) r.t = 0.45;
    return;
  }
  G.day = 2;
  G.tackle = { rod: 1, bait: 1, line: 0, charm: 1 };
  G.collection = new Map(SPECIES.slice(2, 9).map((s) => [s.id, 1.4]));
  if (name === 'reel') {
    G.dayElapsed = DAY_SECONDS * 0.34;
    G.coins = 486;
    G.catchesToday = [
      presetCatch('sunperch', 1.1), presetCatch('darter', 0.7), presetCatch('koi', 2.3),
      presetCatch('minnow', 0.4), presetCatch('trout', 1.9), presetCatch('sunperch', 0.9),
      presetCatch('catfish', 3.8),
    ];
    G.earnedToday = todayWorth();
    G.quests[0] = { kind: 'catch', goal: 9, reward: 120, text: 'Catch 9 fish', progress: 7, done: false };
    G.quests[1] = { kind: 'rare', goal: 1, reward: 90, text: 'Catch a Rare+ fish', progress: 0, done: false };
    G.quests[2] = { kind: 'kg', goal: 8, reward: 90, text: 'Land 8 kg of fish', progress: 8, done: true };
    const species = SPECIES.find((s) => s.id === 'pike');
    G.phase = 'reel';
    G.reel = {
      species, kg: 3.4, distance: 44, tension: 61,
      fishX: 836, fishY: 486, startX: 1010, startY: 486, dir: 1,
      surgeState: 'surge', surgeTimer: 1, snapTimer: 0, slackTimer: 0, tickTimer: 0, splashTimer: 0,
    };
    G.rodAngle = -0.92;
    G.rodBend = 0.52;
    splash(836, 486, 34, 1.35);
    splash(790, 500, 14, 0.9);
    for (const p of G.particles) {           // freeze the splash mid-air
      p.t = p.life * 0.38;
      p.x += p.vx * 0.22;
      p.y += p.vy * 0.22 + 34;
    }
    ripple(836, 492, 1.6);
    ripple(756, 524, 0.9);
    for (const r of G.ripples) r.t = 0.4;
    floater(836, 408, 'Prism Pike!', '#b78bf0', 24);
    return;
  }
  if (name === 'catch') {
    G.dayElapsed = DAY_SECONDS * 0.58;
    G.coins = 1042;
    G.catchesToday = [
      presetCatch('sunperch', 1.1), presetCatch('koi', 2.3), presetCatch('trout', 1.9),
      presetCatch('catfish', 3.8), presetCatch('darter', 0.7), presetCatch('eel', 1.6),
      presetCatch('sunperch', 0.9),
    ];
    const species = SPECIES.find((s) => s.id === 'lantern');
    const value = Math.round(5.2 * species.perKg * 1.25);
    G.catchesToday.push({ species, kg: 5.2, value });
    G.collection.set('lantern', 5.2);
    G.earnedToday = todayWorth();
    G.quests[0] = { kind: 'catch', goal: 9, reward: 120, text: 'Catch 9 fish', progress: 8, done: false };
    G.quests[1] = { kind: 'rare', goal: 1, reward: 90, text: 'Catch a Rare+ fish', progress: 1, done: true };
    G.quests[2] = { kind: 'species', goal: 4, reward: 110, text: 'Catch 4 species', progress: 4, done: true };
    G.phase = 'caught';
    G.caught = { species, kg: 5.2, value, isNew: true, t: 1.4 };
    G.rodAngle = -0.7;
    confetti(W / 2, 190, 80);
    for (const p of G.particles) { p.t = p.life * 0.35; p.y += 90; }
    return;
  }
  // shop (default for any other name): overlay over a golden-hour lake,
  // with the day's log and its worth in the right column
  G.dayElapsed = DAY_SECONDS * 0.8;
  G.coins = 734;
  G.catchesToday = [
    presetCatch('sunperch', 1.1), presetCatch('darter', 0.7), presetCatch('koi', 2.3),
    presetCatch('trout', 1.9), presetCatch('catfish', 3.8), presetCatch('eel', 1.6),
    presetCatch('minnow', 0.4), presetCatch('koi', 1.7), presetCatch('pike', 2.9),
  ];
  G.earnedToday = todayWorth();
  G.phase = 'aim';
  G.overlay = 'shop';
  G.rodAngle = -0.8;
}

// ---------------------------------------------------------------- boot
spawnShadows();
dealQuests();
if (SHOT) {
  stageShot(SHOT);
  render();
  window.__shotReady = true;
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
