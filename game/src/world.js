// The race: four cars, three laps, checkpoints, positions, smoke and dust.
// One job: own the race state and advance it one fixed step at a time.

import { CAR, LAPS, PLAYER, RIVALS, STEP } from './config.js';
import { buildTrack, nearest, sampleAt } from './track.js';
import { createCar, stepCar } from './car.js';
import { driveRival } from './rivals.js';

export const EVENT_FINISH = 1;
export const EVENT_LAP = 2;

const CHECKPOINTS = [0.25, 0.5, 0.75];

export function createWorld(random) {
  const track = buildTrack();
  const state = {
    track,
    random,
    time: 0,
    phase: 'countdown',
    countdown: 3.2,
    cars: [],
    particles: [],
    lapTimes: [],
    bestLap: null,
    finishOrder: [],
    winner: null,
    message: '',
    messageTime: 0,
  };
  resetRace(state);
  return state;
}

function placeOnGrid(state) {
  const start = sampleAt(state.track, 0);
  const nx = -Math.sin(start.angle);
  const ny = Math.cos(start.angle);
  const defs = [
    { def: PLAYER, s: -30, off: -22 },
    { def: RIVALS[0], s: -30, off: 22 },
    { def: RIVALS[1], s: -75, off: -22 },
    { def: RIVALS[2], s: -75, off: 22 },
  ];
  state.cars = defs.map(({ def, s, off }) => {
    const p = sampleAt(state.track, s);
    const car = createCar(p.x + nx * off, p.y + ny * off, p.angle);
    car.name = def.name;
    car.color = def.color;
    car.roof = def.roof;
    car.maxSpeed = def.maxSpeed ?? CAR.maxSpeed;
    car.offset = def.offset ?? 0;
    car.skill = def.skill ?? 1;
    car.raceDistance = s;
    car.prevDistance = s;
    car.lap = 1;
    car.lapStart = 0;
    car.checks = [false, false, false];
    car.finished = false;
    car.finishTime = null;
    car.wrongWay = 0;
    return car;
  });
  state.player = state.cars[0];
}

export function resetRace(state) {
  state.time = 0;
  state.phase = 'countdown';
  state.countdown = 3.2;
  state.particles = [];
  state.lapTimes = [];
  state.bestLap = null;
  state.finishOrder = [];
  state.winner = null;
  state.message = '';
  state.messageTime = 0;
  placeOnGrid(state);
}

function onTrackAt(state, car) {
  const near = nearest(state.track, car.x, car.y);
  return Math.abs(near.offset) < state.track.width / 2 + 6;
}

function advanceLap(state, car) {
  const L = state.track.total;
  const near = nearest(state.track, car.x, car.y);
  let delta = near.distance - car.prevDistance;
  if (delta > L / 2) delta -= L;
  if (delta < -L / 2) delta += L;
  car.prevDistance = near.distance;
  car.raceDistance += delta;
  if (delta < -1) car.wrongWay += STEP;
  else car.wrongWay = Math.max(0, car.wrongWay - STEP * 2);

  const inLap = ((car.raceDistance % L) + L) % L;
  const progress = inLap / L;
  for (let i = 0; i < CHECKPOINTS.length; i += 1) {
    if (!car.checks[i] && progress > CHECKPOINTS[i] && progress < CHECKPOINTS[i] + 0.2) car.checks[i] = true;
  }
  const lapDone = Math.floor(car.raceDistance / L) + 1;
  if (lapDone > car.lap && car.checks.every(Boolean)) {
    const lapTime = state.time - car.lapStart;
    car.lapStart = state.time;
    car.lap = lapDone;
    car.checks = [false, false, false];
    if (car === state.player) {
      state.lapTimes.push(lapTime);
      if (state.bestLap === null || lapTime < state.bestLap) state.bestLap = lapTime;
    }
    if (car.lap > LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = state.time;
      state.finishOrder.push(car);
      if (state.finishOrder.length === 1) state.winner = car;
    }
    return true;
  }
  return false;
}

function collideCars(state) {
  const cars = state.cars;
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR.length * 0.82;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const swap = 0.35;
        const avx = a.vx;
        const avy = a.vy;
        a.vx = a.vx * (1 - swap) + b.vx * swap;
        a.vy = a.vy * (1 - swap) + b.vy * swap;
        b.vx = b.vx * (1 - swap) + avx * swap;
        b.vy = b.vy * (1 - swap) + avy * swap;
      }
    }
  }
}

function spawnParticles(state, car) {
  if (car.drifting) {
    const backX = car.x - Math.cos(car.angle) * (CAR.length / 2);
    const backY = car.y - Math.sin(car.angle) * (CAR.length / 2);
    state.particles.push({
      x: backX, y: backY, vx: -car.vx * 0.08, vy: -car.vy * 0.08,
      life: 0.7, max: 0.7, size: 7 + state.random() * 6, kind: 'smoke',
    });
  }
  if (car.offTrack && car.speed > 120) {
    state.particles.push({
      x: car.x, y: car.y, vx: (state.random() - 0.5) * 40, vy: (state.random() - 0.5) * 40,
      life: 0.5, max: 0.5, size: 5 + state.random() * 5, kind: 'dust',
    });
  }
  if (car.boostTime > 0) {
    const backX = car.x - Math.cos(car.angle) * (CAR.length / 2);
    const backY = car.y - Math.sin(car.angle) * (CAR.length / 2);
    state.particles.push({
      x: backX, y: backY, vx: -Math.cos(car.angle) * 160, vy: -Math.sin(car.angle) * 160,
      life: 0.25, max: 0.25, size: 6, kind: 'flame',
    });
  }
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.life -= STEP;
    p.x += p.vx * STEP;
    p.y += p.vy * STEP;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  if (state.particles.length > 320) state.particles.splice(0, state.particles.length - 320);
}

/** Rank the cars by race distance. Returns the player's position (1-based). */
export function positions(state) {
  const order = [...state.cars].sort((a, b) => b.raceDistance - a.raceDistance);
  return { order, playerPos: order.indexOf(state.player) + 1 };
}

/**
 * Advance the race one fixed step. `drive` is the player's inputs; rivals drive
 * themselves. Returns EVENT_FINISH when the player finishes, EVENT_LAP on a lap.
 */
export function stepWorld(state, drive) {
  let events = 0;
  if (state.phase === 'countdown') {
    state.countdown -= STEP;
    if (state.countdown <= 0) {
      state.phase = 'race';
      state.message = 'GO!';
      state.messageTime = 0.9;
    }
    return events;
  }
  if (state.phase !== 'race') return events;
  state.time += STEP;
  if (state.messageTime > 0) state.messageTime -= STEP;

  const player = state.player;
  if (!player.finished) {
    stepCar(player, drive, onTrackAt(state, player));
    if (advanceLap(state, player)) {
      if (player.finished) events |= EVENT_FINISH;
      else events |= EVENT_LAP;
    }
    spawnParticles(state, player);
  }
  for (let i = 1; i < state.cars.length; i += 1) {
    const car = state.cars[i];
    if (car.finished) continue;
    const rivalDrive = driveRival(state.track, car, car, player.raceDistance);
    stepCar(car, rivalDrive, onTrackAt(state, car));
    advanceLap(state, car);
    spawnParticles(state, car);
  }
  collideCars(state);
  if (player.finished && state.phase === 'race') {
    state.phase = 'finished';
  }
  return events;
}
