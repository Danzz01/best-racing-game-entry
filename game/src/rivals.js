// The rivals' driver: steer at a point ahead on the racing line, brake early for
// corners, drift the hairpins to charge boost, and fire it on the straights.
// One job: turn a rival's race position into the same drive inputs a player gives.

import { sampleAt, curvatureAhead, nearest } from './track.js';
import { CAR, RUBBER_BAND } from './config.js';

/** Aim point on the centreline, `look` ahead, shifted by the rival's lateral offset. */
function aimPoint(track, distance, look, offset) {
  const p = sampleAt(track, distance + look);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  return { x: p.x + nx * offset, y: p.y + ny * offset, angle: p.angle };
}

export function driveRival(track, car, rival, playerDistance) {
  const speed = car.speed;
  const look = 60 + speed * 0.22;
  const aim = aimPoint(track, car.raceDistance, look, rival.offset);
  const dx = aim.x - car.x;
  const dy = aim.y - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Brake early: the sharper the corner ahead, the slower the corner speed.
  const curve = Math.abs(curvatureAhead(track, car.raceDistance, 170));
  const onTrack = Math.abs(nearest(track, car.x, car.y).offset) < track.width / 2;
  let cornerSpeed = CAR.maxSpeed - curve * 2600;
  if (cornerSpeed < 170) cornerSpeed = 170;
  // Rubber-band: a rival behind the player runs a touch faster, one ahead slower,
  // so the field stays close for a whole race.
  const gap = playerDistance - car.raceDistance;
  const band = 1 + Math.max(-RUBBER_BAND, Math.min(RUBBER_BAND, gap * 0.00012));
  let target = Math.min(rival.maxSpeed, cornerSpeed) * rival.skill * band;
  if (!onTrack && target > 200) target = 200;

  const throttle = speed < target ? 1 : 0;
  const brake = speed > target + 40 ? 0.9 : 0;
  // Drift the tight corners to charge boost, fire it on the straights.
  const drift = onTrack && curve > 0.004 && speed > 300 && Math.abs(steer) > 0.5;
  const boost = car.boost > 65 && curve < 0.0012 && speed > 300;
  return { throttle, brake, steer, drift, boost };
}
