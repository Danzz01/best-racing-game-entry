// One car: position, heading, speed, boost. One job: turn driver inputs
// (throttle, brake, steer, drift, boost) into motion — the same step drives the
// player and every rival.

import { CAR, STEP } from './config.js';

export function createCar(x, y, angle) {
  return {
    x, y, angle,
    vx: 0, vy: 0,
    speed: 0,
    boost: 0,
    boostTime: 0,
    drifting: false,
    offTrack: false,
    steer: 0,
  };
}

/**
 * Advance one fixed step. `drive` is { throttle 0..1, brake 0..1, steer -1..1,
 * drift bool, boost bool }. Returns nothing; the car is mutated.
 */
export function stepCar(car, drive, onTrack) {
  const dt = STEP;
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const forwardSpeed = car.vx * forwardX + car.vy * forwardY;
  const lateralX = -forwardY;
  const lateralY = forwardX;
  const lateralSpeed = car.vx * lateralX + car.vy * lateralY;

  // Steering bites harder at low speed, less at full speed.
  const speedFactor = 1 - 0.45 * Math.min(1, Math.abs(forwardSpeed) / CAR.maxSpeed);
  const steerRate = (CAR.steerMin + (CAR.steerMax - CAR.steerMin) * speedFactor) * drive.steer;
  car.steer = drive.steer;
  if (Math.abs(forwardSpeed) > 20) {
    car.angle += steerRate * dt * Math.sign(forwardSpeed) * Math.min(1, Math.abs(forwardSpeed) / 120);
  }

  // Drifting: hard steering at speed with the drift key held (or already sliding).
  const wantDrift = drive.drift && Math.abs(drive.steer) > 0.45 && Math.abs(forwardSpeed) > CAR.driftMinSpeed;
  car.drifting = wantDrift || (car.drifting && Math.abs(lateralSpeed) > 60 && Math.abs(forwardSpeed) > CAR.driftMinSpeed * 0.8);

  // Boost: firing it spends the meter for a burst of speed.
  if (drive.boost && car.boost >= CAR.boostMin && car.boostTime <= 0) {
    car.boostTime = (car.boost / 100) * CAR.boostSecondsPerFull;
    car.boost = 0;
  }
  const boosting = car.boostTime > 0;
  if (boosting) car.boostTime -= dt;

  // Lengthwise: engine, brakes, drag, off-track drag.
  let accel = drive.throttle * CAR.accel;
  if (boosting) accel += CAR.boostAccel;
  if (drive.brake > 0) {
    accel -= forwardSpeed > 30 ? drive.brake * CAR.brake : drive.brake * CAR.accel * 0.6;
  }
  let top = boosting ? CAR.boostMaxSpeed : CAR.maxSpeed;
  if (!onTrack) top = Math.min(top, CAR.offTrackMax);
  let newForward = forwardSpeed + accel * dt;
  const drag = onTrack ? CAR.drag : CAR.offTrackDrag;
  newForward -= newForward * drag * dt;
  if (newForward > top) newForward = top;
  if (newForward < -CAR.reverseMax) newForward = -CAR.reverseMax;

  // Sideways: the tyres kill lateral slide fast — slowly while drifting, so the
  // tail steps out and the car slides. Drifting is what charges the boost meter.
  const grip = car.drifting ? CAR.gripDrift : CAR.gripNormal;
  const newLateral = lateralSpeed * Math.pow(grip, dt * 60);
  if (car.drifting) car.boost = Math.min(100, car.boost + CAR.driftCharge * dt);

  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  car.vx = nx * newForward + -ny * newLateral;
  car.vy = ny * newForward + nx * newLateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.offTrack = !onTrack;
}
