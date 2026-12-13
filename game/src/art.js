// Dawncatch art: the whole lake is drawn with canvas paths — gradient sky
// that changes with the hour, layered hills and pines, shimmering water,
// a wooden dock, the angler, and every fish. No images, nothing fetched.

import { W, H, HORIZON, SKY } from './data.js';

/** Deterministic little RNG so the scenery is the same lake every visit. */
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexRgb(color) {
  if (color.startsWith('rgb')) return color.match(/\d+/g).slice(0, 3).map(Number);
  return [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)];
}
function mix(a, b, f) {
  const ca = hexRgb(a), cb = hexRgb(b);
  return `rgb(${ca.map((v, i) => Math.round(v + (cb[i] - v) * f)).join(',')})`;
}

/** The palette for a moment of the day (dayT 0 = dawn … 1 = dusk). */
export function paletteAt(dayT) {
  let i = 0;
  while (i < SKY.length - 2 && dayT > SKY[i + 1].t) i++;
  const a = SKY[i], b = SKY[i + 1];
  const f = Math.min(1, Math.max(0, (dayT - a.t) / (b.t - a.t)));
  const out = {};
  for (const k of Object.keys(a)) if (k !== 't') out[k] = mix(a[k], b[k], f);
  return out;
}

export function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, { fill = 'rgba(16,26,40,0.78)', stroke = 'rgba(255,255,255,0.16)', r = 14 } = {}) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function text(ctx, str, x, y, { size = 16, color = '#fff', align = 'left', weight = 700, alpha = 1, shadow = true } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (shadow) { ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1; }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

// ---- fixed scenery, seeded once -------------------------------------------
const rng = mulberry(20261213);
const PINES_FAR = Array.from({ length: 90 }, () => ({ x: rng() * W, s: 0.5 + rng() * 0.9, y: HORIZON - 6 - rng() * 26 }));
const PINES_NEAR = Array.from({ length: 46 }, () => ({ x: rng() * W, s: 0.9 + rng() * 1.3, y: HORIZON + 2 - rng() * 8 }));
const CLOUDS = Array.from({ length: 9 }, () => ({ x: rng() * (W + 300), y: 34 + rng() * 150, s: 0.6 + rng() * 1.1, v: 2 + rng() * 4 }));
const LILIES = Array.from({ length: 14 }, () => ({ x: 420 + rng() * 800, y: 560 + rng() * 130, s: 0.6 + rng() * 0.9, flower: rng() < 0.3 }));
const REEDS = Array.from({ length: 60 }, (_, i) => ({
  x: i < 34 ? 6 + rng() * 150 : W - 130 + rng() * 124,
  h: 60 + rng() * 110, lean: (rng() - 0.5) * 22, cattail: rng() < 0.4, phase: rng() * 6.28,
}));
const STARS = Array.from({ length: 70 }, () => ({ x: rng() * W, y: rng() * 200, r: 0.6 + rng() * 1.4, p: rng() * 6.28 }));

function pine(ctx, x, baseY, s, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 2 * s, baseY - 10 * s, 4 * s, 10 * s);
  for (let i = 0; i < 3; i++) {
    const wdt = (30 - i * 7) * s, y = baseY - 8 * s - i * 15 * s;
    ctx.beginPath();
    ctx.moveTo(x - wdt / 2, y);
    ctx.lineTo(x, y - 26 * s);
    ctx.lineTo(x + wdt / 2, y);
    ctx.closePath();
    ctx.fill();
  }
}

function cloud(ctx, x, y, s, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  for (const [dx, dy, r] of [[0, 0, 34], [36, 6, 26], [-38, 8, 24], [12, -14, 24], [-14, -10, 20]]) {
    ctx.beginPath();
    ctx.ellipse(x + dx * s, y + dy * s, r * s, r * 0.52 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Sun position for a moment of the day. */
export function sunPos(dayT) {
  return { x: 170 + dayT * 940, y: HORIZON - 26 - Math.sin(Math.PI * Math.min(1, Math.max(0, dayT))) * 185 };
}

/**
 * Sky, hills, forest, water and its light. `view` carries the animation
 * clock and day progress; fish shadows and ripples are drawn by the caller
 * between drawWaterBase and drawWaterLight so they sit *in* the lake.
 */
export function drawSkyAndLand(ctx, time, dayT, pal) {
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON + 30);
  sky.addColorStop(0, pal.top);
  sky.addColorStop(0.55, pal.mid);
  sky.addColorStop(1, pal.low);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, HORIZON + 30);

  // early/late stars
  const starAlpha = Math.max(0, 0.75 - Math.sin(Math.PI * dayT) * 1.6);
  if (starAlpha > 0.02) {
    ctx.fillStyle = '#ffffff';
    for (const s of STARS) {
      ctx.globalAlpha = starAlpha * (0.5 + 0.5 * Math.sin(time * 1.7 + s.p));
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const sun = sunPos(dayT);
  const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 190);
  glow.addColorStop(0, pal.sun);
  glow.addColorStop(0.25, 'rgba(255,214,150,0.35)');
  glow.addColorStop(1, 'rgba(255,214,150,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sun.x - 200, sun.y - 200, 400, 400);
  ctx.fillStyle = pal.sun;
  ctx.beginPath(); ctx.arc(sun.x, sun.y, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.arc(sun.x, sun.y, 23, 0, Math.PI * 2); ctx.fill();

  for (const c of CLOUDS) {
    const x = ((c.x + time * c.v) % (W + 340)) - 170;
    cloud(ctx, x, c.y, c.s, '#ffffff', 0.32);
    cloud(ctx, x, c.y + 8 * c.s, c.s * 0.92, pal.low, 0.20);
  }

  // birds riding the morning
  ctx.strokeStyle = 'rgba(30,40,60,0.65)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const bx = ((time * (14 + i * 3) + i * 270) % (W + 120)) - 60;
    const by = 74 + i * 26 + Math.sin(time * 0.9 + i * 2) * 7;
    const flap = Math.sin(time * 7 + i * 1.7) * 5;
    ctx.beginPath();
    ctx.moveTo(bx - 11, by + flap);
    ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 4, bx + 11, by + flap);
    ctx.stroke();
  }

  // far mountains, then two hill/forest layers
  ctx.fillStyle = pal.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, HORIZON);
  const peaks = [[0, 210], [150, 128], [300, 196], [470, 108], [640, 188], [810, 122], [980, 200], [1130, 138], [1280, 205]];
  for (const [x, y] of peaks) ctx.lineTo(x, y);
  ctx.lineTo(W, HORIZON);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (const [x, y] of [[150, 128], [470, 108], [810, 122], [1130, 138]]) {
    ctx.beginPath();
    ctx.moveTo(x - 26, y + 30); ctx.lineTo(x, y); ctx.lineTo(x + 26, y + 30);
    ctx.lineTo(x + 9, y + 22); ctx.lineTo(x, y + 30); ctx.lineTo(x - 10, y + 21);
    ctx.closePath(); ctx.fill();
  }
  for (const p of PINES_FAR) pine(ctx, p.x, p.y + 34, p.s, pal.hillNear);

  ctx.fillStyle = pal.hillNear;
  ctx.beginPath();
  ctx.moveTo(0, HORIZON + 4);
  ctx.quadraticCurveTo(320, HORIZON - 52, 680, HORIZON - 18);
  ctx.quadraticCurveTo(1020, HORIZON - 58, W, HORIZON - 22);
  ctx.lineTo(W, HORIZON + 6);
  ctx.closePath();
  ctx.fill();
  for (const p of PINES_NEAR) pine(ctx, p.x, p.y + 16, p.s, pal.tree);

  // far shore + mist
  ctx.fillStyle = pal.tree;
  ctx.fillRect(0, HORIZON - 2, W, 7);
  const mist = ctx.createLinearGradient(0, HORIZON - 16, 0, HORIZON + 26);
  mist.addColorStop(0, 'rgba(255,255,255,0)');
  mist.addColorStop(0.5, 'rgba(255,255,255,0.20)');
  mist.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, HORIZON - 16, W, 42);
}

export function drawWaterBase(ctx, time, dayT, pal) {
  const water = ctx.createLinearGradient(0, HORIZON, 0, H);
  water.addColorStop(0, pal.waterTop);
  water.addColorStop(0.35, mix(pal.waterTop, pal.waterDeep, 0.55));
  water.addColorStop(1, pal.waterDeep);
  ctx.fillStyle = water;
  ctx.fillRect(0, HORIZON, W, H - HORIZON);

  // reflected hills, smeared and wobbling
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = pal.hillNear;
  for (let i = 0; i < 26; i++) {
    const y = HORIZON + 4 + i * 5;
    const wob = Math.sin(time * 1.3 + i * 1.7) * 7;
    ctx.fillRect(wob - 10, y, W + 20, 2.4);
  }
  ctx.restore();
}

/** Sun glitter, wavelets, lilies — drawn over the fish shadows. */
export function drawWaterLight(ctx, time, dayT, pal) {
  const sun = sunPos(dayT);
  const r = mulberry(777);
  ctx.save();
  ctx.lineCap = 'round';
  for (let row = 0; row < 34; row++) {
    const y = HORIZON + 10 + row * 12.5;
    const spread = 26 + row * 7;
    for (let i = 0; i < 7; i++) {
      const seed = r();
      const phase = Math.sin(time * 2.2 + row * 1.31 + i * 2.17 + seed * 9);
      if (phase < 0.15) continue;
      const x = sun.x + (seed - 0.5) * 2 * spread + Math.sin(time + row) * 4;
      const len = (8 + seed * 26) * (0.5 + row / 40);
      ctx.strokeStyle = `rgba(255,226,170,${0.16 + phase * 0.42})`;
      ctx.lineWidth = 2.4 + row / 13;
      ctx.beginPath(); ctx.moveTo(x - len / 2, y); ctx.lineTo(x + len / 2, y); ctx.stroke();
    }
  }
  // general wavelets
  for (let i = 0; i < 70; i++) {
    const seed = r();
    const x = seed * W + Math.sin(time * 0.7 + i) * 9;
    const y = HORIZON + 16 + r() * (H - HORIZON - 30);
    const len = 14 + seed * 34;
    ctx.strokeStyle = `rgba(255,255,255,${0.08 + 0.10 * Math.abs(Math.sin(time * 1.4 + i * 2.3))})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x - len / 2, y); ctx.lineTo(x + len / 2, y); ctx.stroke();
  }
  ctx.restore();

  for (const l of LILIES) {
    const bob = Math.sin(time * 1.2 + l.x) * 1.6;
    ctx.fillStyle = 'rgba(46,110,66,0.9)';
    ctx.beginPath();
    ctx.ellipse(l.x, l.y + bob, 21 * l.s, 7.5 * l.s, 0, 0.35, Math.PI * 2 - 0.35);
    ctx.lineTo(l.x, l.y + bob);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(90,160,100,0.85)';
    ctx.beginPath();
    ctx.ellipse(l.x - 3 * l.s, l.y + bob - 1.5, 15 * l.s, 5 * l.s, 0, 0.4, Math.PI * 2 - 0.4);
    ctx.lineTo(l.x - 3 * l.s, l.y + bob - 1.5);
    ctx.closePath(); ctx.fill();
    if (l.flower) {
      ctx.fillStyle = '#f6b8d0';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(l.x + Math.cos(a) * 4.5 * l.s, l.y + bob - 4 + Math.sin(a) * 2.4 * l.s, 4.4 * l.s, 2.6 * l.s, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.arc(l.x, l.y + bob - 4, 2.6 * l.s, 0, Math.PI * 2); ctx.fill();
    }
  }
}

export function drawReeds(ctx, time) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const reed of REEDS) {
    const sway = Math.sin(time * 1.1 + reed.phase) * 5;
    const topX = reed.x + reed.lean + sway;
    const topY = H - reed.h;
    ctx.strokeStyle = 'rgba(38,84,54,0.95)';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(reed.x, H + 4);
    ctx.quadraticCurveTo(reed.x + reed.lean * 0.4, H - reed.h * 0.55, topX, topY);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(74,140,84,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(reed.x + 4, H + 4);
    ctx.quadraticCurveTo(reed.x + 8, H - reed.h * 0.4, topX + 13, topY + reed.h * 0.34);
    ctx.stroke();
    if (reed.cattail) {
      ctx.fillStyle = '#6e4a2f';
      rr(ctx, topX - 3.4, topY - 4, 6.8, 30, 3.4);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ---- the dock and the angler ------------------------------------------------
export const DOCK = { deckY: 478, endX: 372, anglerX: 272 };

export function drawDock(ctx, time, dayT) {
  const { deckY, endX } = DOCK;
  // posts and their reflections
  for (const px of [36, 150, 262, 352]) {
    ctx.fillStyle = 'rgba(40,30,24,0.35)';
    ctx.fillRect(px - 5, deckY + 26, 10, 66 + Math.sin(time * 1.6 + px) * 4);
    ctx.fillStyle = '#5d4433';
    ctx.fillRect(px - 6, deckY - 2, 12, 96);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(px - 6, deckY - 2, 3, 96);
  }
  // deck planks
  const deck = ctx.createLinearGradient(0, deckY - 12, 0, deckY + 14);
  deck.addColorStop(0, '#9a7250');
  deck.addColorStop(1, '#6f4f36');
  ctx.fillStyle = deck;
  ctx.beginPath();
  ctx.moveTo(-6, deckY - 10);
  ctx.lineTo(endX, deckY - 10);
  ctx.lineTo(endX + 16, deckY + 12);
  ctx.lineTo(-6, deckY + 12);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,26,0.55)';
  ctx.lineWidth = 2;
  for (let x = 8; x < endX; x += 34) {
    ctx.beginPath(); ctx.moveTo(x, deckY - 10); ctx.lineTo(x + 3, deckY + 12); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,230,190,0.35)';
  ctx.beginPath(); ctx.moveTo(0, deckY - 10); ctx.lineTo(endX, deckY - 10); ctx.stroke();

  // lantern post: lit at the ends of the day
  const lit = Math.max(0, 1 - Math.sin(Math.PI * dayT) * 2.2);
  ctx.fillStyle = '#4e3828';
  ctx.fillRect(52, deckY - 128, 7, 118);
  ctx.fillRect(52, deckY - 128, 34, 6);
  const lx = 84, ly = deckY - 104 + Math.sin(time * 1.4) * 2;
  ctx.strokeStyle = '#3a2c20'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(84, deckY - 122); ctx.lineTo(lx, ly - 12); ctx.stroke();
  if (lit > 0.03) {
    const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, 74);
    g.addColorStop(0, `rgba(255,196,110,${0.55 * lit})`);
    g.addColorStop(1, 'rgba(255,196,110,0)');
    ctx.fillStyle = g;
    ctx.fillRect(lx - 76, ly - 76, 152, 152);
  }
  ctx.fillStyle = '#2f2a33';
  rr(ctx, lx - 10, ly - 13, 20, 26, 4); ctx.fill();
  ctx.fillStyle = lit > 0.1 ? '#ffca7a' : '#cfd8dc';
  rr(ctx, lx - 6.5, ly - 9, 13, 18, 3); ctx.fill();

  // bucket, crate, coiled rope, sign
  ctx.fillStyle = '#7d8a96';
  ctx.beginPath();
  ctx.moveTo(196, deckY - 34); ctx.lineTo(228, deckY - 34); ctx.lineTo(223, deckY - 10); ctx.lineTo(201, deckY - 10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5f9db8';
  ctx.beginPath(); ctx.ellipse(212, deckY - 34, 16, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a6544';
  ctx.fillRect(116, deckY - 42, 44, 32);
  ctx.strokeStyle = 'rgba(60,40,26,0.6)'; ctx.lineWidth = 2;
  ctx.strokeRect(116, deckY - 42, 44, 32);
  ctx.beginPath(); ctx.moveTo(116, deckY - 42); ctx.lineTo(160, deckY - 10); ctx.moveTo(160, deckY - 42); ctx.lineTo(116, deckY - 10); ctx.stroke();
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 3.4;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.ellipse(330, deckY - 12 - i * 3, 17 - i * 3.4, 5.4 - i, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#5d4433';
  ctx.fillRect(24, deckY - 74, 6, 64);
  ctx.fillStyle = '#8a6544';
  rr(ctx, 2, deckY - 96, 118, 26, 5); ctx.fill();
  text(ctx, 'EMBERFALL LAKE', 61, deckY - 82, { size: 12.5, align: 'center', color: '#ffe9c4' });
}

/**
 * The angler and rod. `rodAngle` points the rod (radians, 0 = right),
 * `bend` 0..1 curves it under load. Returns the rod tip and hand position
 * so the caller can draw the line from exactly the right place.
 */
export function drawAngler(ctx, time, rodAngle, bend, reeling) {
  const x = DOCK.anglerX;
  const feetY = DOCK.deckY - 10;
  const bob = Math.sin(time * 1.8) * 1.6;
  const hipY = feetY - 62 + bob;
  const shoulderY = feetY - 112 + bob;

  ctx.save();
  // soft shadow on the planks
  ctx.fillStyle = 'rgba(30,20,14,0.30)';
  ctx.beginPath(); ctx.ellipse(x + 4, feetY + 4, 34, 6, 0, 0, Math.PI * 2); ctx.fill();

  // legs and boots
  ctx.strokeStyle = '#3d4a63';
  ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 4, hipY); ctx.lineTo(x - 12, feetY - 12); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 7, hipY); ctx.lineTo(x + 16, feetY - 12); ctx.stroke();
  ctx.fillStyle = '#4a3524';
  rr(ctx, x - 24, feetY - 13, 24, 11, 4); ctx.fill();
  rr(ctx, x + 6, feetY - 13, 26, 11, 4); ctx.fill();

  // coat
  const coat = ctx.createLinearGradient(x - 20, shoulderY, x + 22, hipY + 14);
  coat.addColorStop(0, '#2e7d86');
  coat.addColorStop(1, '#1f5a63');
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(x - 19, hipY + 16);
  ctx.quadraticCurveTo(x - 23, shoulderY + 16, x - 13, shoulderY);
  ctx.quadraticCurveTo(x + 2, shoulderY - 8, x + 15, shoulderY + 2);
  ctx.quadraticCurveTo(x + 22, shoulderY + 34, x + 19, hipY + 16);
  ctx.quadraticCurveTo(x, hipY + 23, x - 19, hipY + 16);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2a541';                       // belt + pocket
  ctx.fillRect(x - 18, hipY + 6, 37, 6);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  rr(ctx, x + 2, hipY - 16, 14, 14, 3); ctx.fill();

  // scarf
  ctx.fillStyle = '#e85d3d';
  rr(ctx, x - 13, shoulderY - 6, 30, 11, 5); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 12, shoulderY + 2);
  ctx.quadraticCurveTo(x - 26 + Math.sin(time * 2.2) * 3, shoulderY + 26, x - 18, shoulderY + 44);
  ctx.lineTo(x - 6, shoulderY + 40);
  ctx.quadraticCurveTo(x - 8, shoulderY + 20, x - 2, shoulderY + 4);
  ctx.closePath(); ctx.fill();

  // head and hat
  const headY = shoulderY - 24;
  ctx.fillStyle = '#f0bd93';
  ctx.beginPath(); ctx.arc(x + 2, headY, 16, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2c22';                       // hair at the back
  ctx.beginPath(); ctx.arc(x - 6, headY - 2, 12, Math.PI * 0.6, Math.PI * 1.65); ctx.fill();
  ctx.fillStyle = '#2b2b33';                       // eye, looking at the water
  ctx.beginPath(); ctx.arc(x + 11, headY - 1, 2.1, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b97a52'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x + 8, headY + 6, 5, 0.15, Math.PI * 0.75); ctx.stroke();
  ctx.fillStyle = '#e8b34b';                       // wide-brim hat
  ctx.beginPath(); ctx.ellipse(x + 1, headY - 11, 27, 6.5, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 15, headY - 12);
  ctx.quadraticCurveTo(x - 13, headY - 30, x + 2, headY - 31);
  ctx.quadraticCurveTo(x + 17, headY - 30, x + 17, headY - 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c7432a';
  ctx.fillRect(x - 15, headY - 17, 32, 5);

  // arms to the rod handle
  const hand = { x: x + 34, y: shoulderY + 34 };
  ctx.strokeStyle = '#25636c';
  ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(x + 12, shoulderY + 12); ctx.quadraticCurveTo(x + 30, shoulderY + 22, hand.x, hand.y); ctx.stroke();
  ctx.strokeStyle = '#1f5a63';
  ctx.beginPath(); ctx.moveTo(x + 8, shoulderY + 16); ctx.quadraticCurveTo(x + 24, shoulderY + 40, hand.x - 12, hand.y + 12); ctx.stroke();
  ctx.fillStyle = '#f0bd93';
  ctx.beginPath(); ctx.arc(hand.x, hand.y, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(hand.x - 12, hand.y + 12, 6, 0, Math.PI * 2); ctx.fill();

  // rod: a quadratic curve that bends toward the fish under load
  const rodLen = 205;
  const tip = {
    x: hand.x + Math.cos(rodAngle) * rodLen,
    y: hand.y + Math.sin(rodAngle) * rodLen + bend * 46,
  };
  const ctrl = {
    x: hand.x + Math.cos(rodAngle) * rodLen * 0.55,
    y: hand.y + Math.sin(rodAngle) * rodLen * 0.55 + bend * 10,
  };
  ctx.strokeStyle = '#6e4a2f';
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hand.x - Math.cos(rodAngle) * 26, hand.y - Math.sin(rodAngle) * 26);
  ctx.quadraticCurveTo(ctrl.x, ctrl.y, tip.x, tip.y);
  ctx.stroke();
  ctx.strokeStyle = '#a87c50';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(hand.x, hand.y); ctx.quadraticCurveTo(ctrl.x, ctrl.y, tip.x, tip.y); ctx.stroke();
  // guides
  ctx.fillStyle = '#d8dee6';
  for (const f of [0.35, 0.58, 0.8, 1]) {
    const gx = (1 - f) * (1 - f) * hand.x + 2 * (1 - f) * f * ctrl.x + f * f * tip.x;
    const gy = (1 - f) * (1 - f) * hand.y + 2 * (1 - f) * f * ctrl.y + f * f * tip.y;
    ctx.beginPath(); ctx.arc(gx, gy + 3, 2.6, 0, Math.PI * 2); ctx.fill();
  }
  // reel, spinning while you wind
  const reelX = hand.x - 8, reelY = hand.y + 13;
  ctx.fillStyle = '#39424e';
  ctx.beginPath(); ctx.arc(reelX, reelY, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c8d2dc';
  ctx.beginPath(); ctx.arc(reelX, reelY, 5.4, 0, Math.PI * 2); ctx.fill();
  const spin = reeling ? time * 22 : 0.7;
  ctx.strokeStyle = '#39424e'; ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(reelX, reelY);
  ctx.lineTo(reelX + Math.cos(spin) * 13, reelY + Math.sin(spin) * 13);
  ctx.stroke();
  ctx.fillStyle = '#e85d3d';
  ctx.beginPath(); ctx.arc(reelX + Math.cos(spin) * 13, reelY + Math.sin(spin) * 13, 3.4, 0, Math.PI * 2); ctx.fill();

  ctx.restore();
  return { tip, hand };
}

// ---- fish -------------------------------------------------------------------
/**
 * Draw one fish centred at (x, y), `len` long, facing `dir` (1 right).
 * `wag` animates the tail; `silhouette` paints it as an underwater shadow.
 */
export function drawFish(ctx, x, y, len, species, { dir = 1, wag = 0, silhouette = false, alpha = 1, tilt = 0 } = {}) {
  const hgt = len * 0.38;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt * dir);
  ctx.scale(dir, 1);
  ctx.globalAlpha = alpha;

  if (species.id === 'boot' || species.id === 'kettle') {
    drawJunk(ctx, len, species, silhouette);
    ctx.restore();
    return;
  }

  const body = silhouette ? '#16303f' : species.body;
  const fin = silhouette ? '#122836' : species.fin;
  const belly = silhouette ? '#1d3d4f' : species.belly;
  const tailSwing = Math.sin(wag) * len * 0.07;

  if (!silhouette && species.pattern === 'glow') {
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, len * 0.85);
    g.addColorStop(0, 'rgba(140,255,214,0.38)');
    g.addColorStop(1, 'rgba(140,255,214,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-len, -len * 0.8, len * 2, len * 1.6);
  }

  // tail fin
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.34, 0);
  ctx.quadraticCurveTo(-len * 0.52, -hgt * 0.52 + tailSwing, -len * 0.58, -hgt * 0.62 + tailSwing);
  ctx.quadraticCurveTo(-len * 0.47, 0, -len * 0.58, hgt * 0.62 + tailSwing);
  ctx.quadraticCurveTo(-len * 0.52, hgt * 0.52 + tailSwing, -len * 0.34, 0);
  ctx.closePath(); ctx.fill();

  // dorsal fin
  ctx.beginPath();
  ctx.moveTo(-len * 0.16, -hgt * 0.40);
  ctx.quadraticCurveTo(len * 0.02, -hgt * 0.78, len * 0.20, -hgt * 0.38);
  ctx.quadraticCurveTo(len * 0.02, -hgt * 0.30, -len * 0.16, -hgt * 0.40);
  ctx.closePath(); ctx.fill();

  // body
  const grad = ctx.createLinearGradient(0, -hgt / 2, 0, hgt / 2);
  grad.addColorStop(0, body);
  grad.addColorStop(0.62, body);
  grad.addColorStop(1, belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-len * 0.40, 0);
  ctx.quadraticCurveTo(-len * 0.10, -hgt * 0.58, len * 0.24, -hgt * 0.42);
  ctx.quadraticCurveTo(len * 0.50, -hgt * 0.16, len * 0.50, 0);
  ctx.quadraticCurveTo(len * 0.50, hgt * 0.20, len * 0.22, hgt * 0.44);
  ctx.quadraticCurveTo(-len * 0.12, hgt * 0.58, -len * 0.40, 0);
  ctx.closePath(); ctx.fill();

  // pattern, clipped to the body
  if (!silhouette && species.pattern !== 'plain') {
    ctx.save();
    ctx.clip();
    if (species.pattern === 'stripes') {
      ctx.fillStyle = 'rgba(40,30,20,0.28)';
      for (let i = 0; i < 4; i++) {
        const sx = -len * 0.22 + i * len * 0.16;
        ctx.beginPath();
        ctx.ellipse(sx, 0, len * 0.045, hgt * 0.62, 0.18, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (species.pattern === 'spots') {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      const r = mulberry(species.id.length * 131 + 7);
      for (let i = 0; i < 16; i++) {
        ctx.beginPath();
        ctx.arc(-len * 0.34 + r() * len * 0.72, (r() - 0.5) * hgt * 0.72, 1.6 + r() * len * 0.022, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (species.pattern === 'glow') {
      ctx.fillStyle = 'rgba(170,255,225,0.95)';
      for (let i = 0; i < 6; i++) {
        const sx = -len * 0.30 + i * len * 0.13;
        ctx.beginPath(); ctx.arc(sx, Math.sin(i * 1.4) * hgt * 0.14, len * 0.028, 0, Math.PI * 2); ctx.fill();
      }
    }
    // sheen along the back
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath();
    ctx.ellipse(len * 0.02, -hgt * 0.30, len * 0.34, hgt * 0.13, -0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // pectoral fin, gill, eye, mouth (details capped so big fish stay handsome)
  const detail = Math.min(len, 150);
  ctx.fillStyle = fin;
  ctx.save();
  ctx.translate(len * 0.16, hgt * 0.16);
  ctx.rotate(0.7 + Math.sin(wag * 1.3) * 0.25);
  ctx.beginPath();
  ctx.ellipse(0, detail * 0.07, detail * 0.05, detail * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = silhouette ? 'rgba(0,0,0,0.3)' : 'rgba(30,30,40,0.35)';
  ctx.lineWidth = Math.max(1.4, len * 0.016);
  ctx.beginPath();
  ctx.arc(len * 0.26, 0, hgt * 0.34, -1.1, 1.1);
  ctx.stroke();
  if (!silhouette) {
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(len * 0.36, -hgt * 0.13, detail * 0.052, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c2430';
    ctx.beginPath(); ctx.arc(len * 0.36 + detail * 0.016, -hgt * 0.13, detail * 0.030, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(len * 0.36 + detail * 0.026, -hgt * 0.13 - detail * 0.014, detail * 0.011, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(30,30,40,0.5)';
    ctx.lineWidth = Math.max(1.2, len * 0.014);
    ctx.beginPath(); ctx.arc(len * 0.44, hgt * 0.10, len * 0.045, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();
  }
  ctx.restore();
}

function drawJunk(ctx, len, species, silhouette) {
  const body = silhouette ? '#16303f' : species.body;
  const dark = silhouette ? '#122836' : species.fin;
  if (species.id === 'boot') {
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-len * 0.16, -len * 0.34);
    ctx.lineTo(len * 0.10, -len * 0.34);
    ctx.lineTo(len * 0.12, len * 0.10);
    ctx.quadraticCurveTo(len * 0.44, len * 0.16, len * 0.44, len * 0.30);
    ctx.lineTo(-len * 0.16, len * 0.30);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = dark;
    ctx.fillRect(-len * 0.18, len * 0.28, len * 0.64, len * 0.09);
    ctx.fillRect(-len * 0.18, -len * 0.40, len * 0.32, len * 0.09);
    if (!silhouette) {
      ctx.strokeStyle = '#d8c9a8'; ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-len * 0.08, -len * 0.24 + i * len * 0.13);
        ctx.lineTo(len * 0.04, -len * 0.17 + i * len * 0.13);
        ctx.stroke();
      }
    }
  } else {
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, len * 0.06, len * 0.30, len * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();                                   // spout
    ctx.moveTo(len * 0.24, -len * 0.02);
    ctx.lineTo(len * 0.46, -len * 0.24);
    ctx.lineTo(len * 0.50, -len * 0.14);
    ctx.lineTo(len * 0.30, len * 0.10);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = len * 0.045;
    ctx.beginPath(); ctx.arc(-len * 0.05, -len * 0.16, len * 0.20, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.arc(0, -len * 0.22, len * 0.07, 0, Math.PI * 2); ctx.fill();
  }
}

/** A bobber: red top, white belly, little antenna. */
export function drawBobber(ctx, x, y, dip = 0) {
  ctx.save();
  ctx.translate(x, y + dip);
  ctx.strokeStyle = '#333'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, -17); ctx.stroke();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.arc(0, -18, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e23b3b';
  ctx.beginPath(); ctx.arc(0, 0, 8, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4f6f8';
  ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath(); ctx.ellipse(-3, -3.4, 2.6, 1.8, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** Coin icon used in the HUD, shop and catch card. */
export function drawCoin(ctx, x, y, r = 10) {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
  g.addColorStop(0, '#ffe9a8');
  g.addColorStop(0.7, '#f2c14e');
  g.addColorStop(1, '#d99a26');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#b97e1a'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(x, y, r - 2.4, 0, Math.PI * 2); ctx.stroke();
  text(ctx, '¢', x, y + 0.5, { size: r * 1.15, align: 'center', color: '#8a5c10', shadow: false });
}
