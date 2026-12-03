// The circuit: a closed Catmull-Rom loop through the control points, sampled into a
// polyline. One job: answer "where am I on the track?" for any point — the distance
// along the loop, the sideways offset, the tangent — which the physics, the laps,
// the AI and the minimap all read.

import { TRACK_POINTS, TRACK_WIDTH } from './config.js';

const SAMPLES_PER_SEGMENT = 16;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  // Cumulative length along the loop; sample i sits at cum[i].
  const cum = [0];
  for (let i = 1; i <= samples.length; i += 1) {
    const a = samples[i - 1];
    const b = samples[i % samples.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[samples.length];
  return { samples, cum, total, width: TRACK_WIDTH };
}

/** Point + tangent at `distance` along the loop (wraps). */
export function sampleAt(track, distance) {
  const d = ((distance % track.total) + track.total) % track.total;
  let lo = 0;
  let hi = track.cum.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid] <= d) lo = mid;
    else hi = mid;
  }
  const i = lo % track.samples.length;
  const j = (i + 1) % track.samples.length;
  const a = track.samples[i];
  const b = track.samples[j];
  const seg = track.cum[i + 1] - track.cum[i] || 1;
  const t = (d - track.cum[i]) / seg;
  return {
    x: a[0] + (b[0] - a[0]) * t,
    y: a[1] + (b[1] - a[1]) * t,
    angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
  };
}

/** Closest sample to (x, y): distance along the loop and signed sideways offset. */
export function nearest(track, x, y) {
  let best = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < track.samples.length; i += 1) {
    const s = track.samples[i];
    const d2 = (s[0] - x) * (s[0] - x) + (s[1] - y) * (s[1] - y);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const a = track.samples[best];
  const b = track.samples[(best + 1) % track.samples.length];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  // Sideways offset: positive is left of the direction of travel.
  const off = ((x - a[0]) * -dy + (y - a[1]) * dx) / len;
  return { distance: track.cum[best], offset: off, index: best };
}

/** How sharply the track turns ahead of `distance` (radians per pixel, signed). */
export function curvatureAhead(track, distance, ahead) {
  const a = sampleAt(track, distance + 8).angle;
  const b = sampleAt(track, distance + ahead).angle;
  let diff = b - a;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  return diff / Math.max(1, ahead - 8);
}
