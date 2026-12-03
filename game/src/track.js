// The Sunset Switchback circuit: a closed Catmull-Rom centreline through
// hand-placed control points, sampled dense so every query (nearest point,
// progress along the lap, racing line) is a short walk over an array.
//
// The loop runs east along the start straight, climbs the right-hand hairpin,
// sweeps west through the top S-curves past the lighthouse, and drops back
// down the left side. Sample 0 is the start/finish line, mid-straight.

import { CHECKPOINT_FRACTIONS, TRACK_WIDTH } from './config.js';

/** Control points of the loop, in world pixels (world is 2600 x 1800). */
const CONTROL = [
  [300, 1300], [800, 1330], [1350, 1310],
  [1800, 1240], [2080, 1080], [2140, 820],
  [2040, 560], [1780, 420],
  [1450, 330], [1150, 360],
  [900, 300], [680, 380],
  [520, 560], [420, 820],
  [340, 1050],
];

const SAMPLES_PER_SEGMENT = 28;
/** Where the start/finish line sits along the loop, as a fraction. */
const START_FRACTION = 0.03;
/** Boost pads: fractions along the lap where a pad crosses the track. */
const BOOST_FRACTIONS = [0.06, 0.58];
const BOOST_HALF_LENGTH = 26;
/** World scale: the loop is drawn large so a lap takes ~25 s at race speed. */
const SCALE = 1.6;

export const WORLD_W = Math.round(2600 * SCALE);
export const WORLD_H = Math.round(1800 * SCALE);

/** One Catmull-Rom sample step. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCentreline() {
  const n = CONTROL.length;
  const scaled = CONTROL.map(([x, y]) => [x * SCALE, y * SCALE]);
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = scaled[(i - 1 + n) % n];
    const p1 = scaled[i];
    const p2 = scaled[(i + 1) % n];
    const p3 = scaled[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  // Cumulative distance along the loop.
  const cum = [0];
  for (let i = 1; i <= raw.length; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[raw.length];
  // Rotate the samples so index 0 is the start/finish line.
  const startDist = total * START_FRACTION;
  let startIndex = 0;
  for (let i = 0; i < raw.length; i += 1) {
    if (cum[i] >= startDist) { startIndex = i; break; }
  }
  const pts = [];
  const dist = [];
  for (let i = 0; i < raw.length; i += 1) {
    const idx = (startIndex + i) % raw.length;
    pts.push(raw[idx]);
    dist.push((cum[idx] - cum[startIndex] + total) % total);
  }
  // dist must be increasing: rebuild it from the rotated points.
  const cum2 = [0];
  for (let i = 1; i <= pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i % pts.length];
    cum2.push(cum2[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return { points: pts, cum: cum2.slice(0, pts.length), total: cum2[pts.length], count: pts.length };
}

/**
 * Create the track: centreline, checkpoints, boost pads and the fixed
 * landmarks, with the decorative scatter seeded so it never moves.
 */
export function createTrack(random) {
  const line = buildCentreline();
  const { points, cum, total, count } = line;
  const spacing = total / count;

  const checkpoints = CHECKPOINT_FRACTIONS.map((f) => Math.floor(f * count));
  const boostPads = BOOST_FRACTIONS.map((f) => ({
    start: f * total - BOOST_HALF_LENGTH,
    end: f * total + BOOST_HALF_LENGTH,
  }));

  /** Nearest centreline sample to (x, y); `hint` is the last known index. */
  function nearest(x, y, hint) {
    let best = hint ?? 0;
    let bestD = Infinity;
    // A window around the hint covers a car moving at full speed; scan the
    // whole loop when the hint is stale (a reset, a big cut across the grass).
    const window = 48;
    const scan = (from, to) => {
      for (let i = from; i < to; i += 1) {
        const idx = ((i % count) + count) % count;
        const dx = points[idx][0] - x;
        const dy = points[idx][1] - y;
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = idx; }
      }
    };
    if (hint === undefined || hint === null) scan(0, count);
    else {
      scan(best - window, best + window);
      if (bestD > 320 * 320) scan(0, count);
    }
    return { index: best, dist: Math.sqrt(bestD), along: cum[best] };
  }

  /** Point and heading on the centreline `ahead` pixels past `along`. */
  function pointAhead(along, ahead) {
    const target = (((along + ahead) % total) + total) % total;
    let lo = 0;
    let hi = count - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const idx = Math.max(0, lo - 1);
    const next = (idx + 1) % count;
    const segLen = Math.max(1, (cum[next] - cum[idx] + total) % total || spacing);
    const t = Math.min(1, Math.max(0, (target - cum[idx]) / segLen));
    const x = points[idx][0] + (points[next][0] - points[idx][0]) * t;
    const y = points[idx][1] + (points[next][1] - points[idx][1]) * t;
    const angle = Math.atan2(points[next][1] - points[idx][1], points[next][0] - points[idx][0]);
    return { x, y, angle };
  }

  /** Heading of the centreline at sample `index`. */
  function tangentAt(index) {
    const a = points[((index - 1) % count + count) % count];
    const b = points[(index + 1) % count];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  }

  /** Is (x, y) on a boost pad? Returns the pad or null. */
  function boostAt(x, y, hint) {
    const near = nearest(x, y, hint);
    if (near.dist > TRACK_WIDTH / 2) return null;
    for (const pad of boostPads) {
      if (near.along >= pad.start && near.along <= pad.end) return pad;
    }
    return null;
  }

  /** Is (x, y) on the asphalt? */
  function onTrack(x, y, hint) {
    return nearest(x, y, hint).dist <= TRACK_WIDTH / 2;
  }

  // ---- Landmarks and decoration (fixed, seeded once) ----
  const trees = [];
  const rocks = [];
  const isNearTrack = (x, y) => nearest(x, y).dist < TRACK_WIDTH / 2 + 55;
  const lake = { x: 1000 * SCALE, y: 830 * SCALE, rx: 210 * SCALE, ry: 130 * SCALE };
  const grandstand = { x: 700 * SCALE, y: 1470 * SCALE, w: 900 * SCALE, h: 64 };
  const inLake = (x, y) => {
    const dx = (x - lake.x) / lake.rx;
    const dy = (y - lake.y) / lake.ry;
    return dx * dx + dy * dy < 1;
  };
  for (let i = 0; i < 420; i += 1) {
    const x = random.range(40, WORLD_W - 40);
    const y = random.range(40, WORLD_H - 40);
    if (x > WORLD_W * 0.85) continue; // the beach and sea stay clear
    if (isNearTrack(x, y) || inLake(x, y)) continue;
    if (y > grandstand.y - 60 && x > grandstand.x - 100 && x < grandstand.x + grandstand.w + 100) continue; // the grandstand lawn
    if (random.next() < 0.82) trees.push({ x, y, s: random.range(0.8, 1.5), hue: random.next() });
    else rocks.push({ x, y, s: random.range(0.7, 1.4) });
  }
  // Tyre stacks guarding the outside of the hairpin.
  const tyres = [];
  for (let i = 0; i < 7; i += 1) {
    const a = Math.PI * (0.08 + i * 0.13);
    tyres.push({ x: 2140 * SCALE + Math.cos(a) * 150 * SCALE, y: 950 * SCALE + Math.sin(a) * 150 * SCALE });
  }

  return {
    points,
    cum,
    total,
    count,
    spacing,
    worldW: WORLD_W,
    worldH: WORLD_H,
    checkpoints,
    boostPads,
    trees,
    rocks,
    tyres,
    nearest,
    pointAhead,
    tangentAt,
    boostAt,
    onTrack,
    startAngle: tangentAt(0),
    startPoint: { x: points[0][0], y: points[0][1] },
    lake,
    lighthouse: { x: 1930 * SCALE, y: 250 * SCALE },
    grandstand,
  };
}
