// The screenshot scenes behind ?shot=start|drift|pack|finish. Each one plays the
// real race forward from a fresh grid for a fixed number of steps, steered by a
// simple autopilot (follow the racing line, drift the corners, fire boost on the
// straights), so the frame is what a real race looks like and the same seed always
// gives the same frame.

import { STEP } from './config.js';
import { nearest, sampleAt } from './track.js';
import { resetRace, stepWorld } from './world.js';
import { SCREEN_FINISH, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 2.6;
const DRIFT_SECONDS = 34;
const PACK_SECONDS = 52;
const FINISH_SECONDS = 150;

function autopilot(state, car) {
  const track = state.track;
  const speed = car.speed;
  const look = 70 + speed * 0.25;
  const p = sampleAt(track, car.raceDistance + look);
  const dx = p.x - car.x;
  const dy = p.y - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const ahead = sampleAt(track, car.raceDistance + 200);
  let turn = ahead.angle - sampleAt(track, car.raceDistance + 20).angle;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  const corner = Math.abs(turn) > 0.5;
  return {
    throttle: speed < 400 ? 1 : 0,
    brake: corner && speed > 300 ? 0.8 : 0,
    steer,
    drift: corner && speed > 260,
    boost: car.boost > 70 && !corner && speed > 280,
  };
}

/** Run the race forward `seconds` with the autopilot driving the player. */
function playForward(state, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (state.phase === 'countdown') {
      stepWorld(state, { throttle: 0, brake: 0, steer: 0, drift: false, boost: false });
      continue;
    }
    if (state.phase !== 'race') break;
    stepWorld(state, autopilot(state, state.player));
  }
}

/**
 * Play forward until `ready(state)` is true (but at least `minSeconds` in, and
 * never past `maxSeconds`): the scene stops on the moment it is meant to show,
 * not on a blind clock.
 */
function playUntil(state, minSeconds, maxSeconds, ready) {
  const minSteps = Math.floor(minSeconds / STEP);
  const maxSteps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < maxSteps; i += 1) {
    if (state.phase === 'countdown') {
      stepWorld(state, { throttle: 0, brake: 0, steer: 0, drift: false, boost: false });
      continue;
    }
    if (state.phase !== 'race') break;
    stepWorld(state, autopilot(state, state.player));
    if (i >= minSteps && ready(state)) break;
  }
}

/**
 * Set the world to the named scene and return the screen to draw over it.
 * start: the grid at the countdown lights. drift: lap 2, mid-drift with the
 * boost meter charging. pack: the four cars nose to tail. finish: the player
 * crossing the line on lap 3.
 */
export function stageShot(name, state) {
  resetRace(state);
  if (name === 'start') {
    // A couple of countdown ticks in, lights on, cars on the grid.
    for (let i = 0; i < 18; i += 1) {
      stepWorld(state, { throttle: 0, brake: 0, steer: 0, drift: false, boost: false });
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'drift') {
    // Stop the moment the player is mid-drift with the meter charging, so the
    // frame shows the twist: smoke, the DRIFT shout and a filling boost meter.
    playUntil(state, 12, 90, (s) => s.player.drifting && s.player.speed > 260 && s.player.boost > 25 && s.cars.every((c) => Math.abs(nearest(s.track, c.x, c.y).offset) < s.track.width / 2));
    return { screen: SCREEN_PLAY };
  }
  if (name === 'pack') {
    // Stop when the field is nose to tail: the spread across all four cars is
    // under 420 px of race distance, so the frame shows a real battle.
    playUntil(state, 8, 90, (s) => {
      const ds = s.cars.filter((c) => !c.finished).map((c) => c.raceDistance);
      return Math.max(...ds) - Math.min(...ds) < 420;
    });
    return { screen: SCREEN_PLAY };
  }
  if (name === 'finish') {
    playForward(state, FINISH_SECONDS);
    return { screen: state.phase === 'finished' ? SCREEN_FINISH : SCREEN_PLAY };
  }
  return { screen: SCREEN_TITLE };
}
