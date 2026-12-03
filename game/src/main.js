// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and finish. Mouse clicks on the big buttons work the same as the keys.
//
// ?seed=N fixes the race. ?shot=start|drift|pack|finish (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FINISH, resetRace, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_FINISH, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, readBest());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetRace(world);
    screen = SCREEN_PLAY;
    announce('Racing. Drift the corners to charge boost, Space to fire it.');
  }

  function finishGame() {
    screen = SCREEN_FINISH;
    if (world.bestLap !== null) {
      const bestMs = Math.round(world.bestLap * 1000);
      if (best === 0 || bestMs < best) {
        best = bestMs;
        saveBest(best);
      }
    }
    announce(`Finished. You placed ${world.finishOrder.indexOf(world.player) + 1} of ${world.cars.length}.`);
  }

  // Clickable buttons, drawn on the canvas: start (title), boost (bottom centre),
  // restart (finish). A click anywhere else on the title/finish screens confirms.
  function clickAction() {
    const c = input.takeClick();
    if (!c) return false;
    if (screen === SCREEN_PLAY) {
      const bw = 320;
      const bx = 1280 / 2 - bw / 2;
      if (c.x >= bx - 12 && c.x <= bx + bw + 12 && c.y >= 800 - 78 && c.y <= 800 - 26) {
        return 'boost';
      }
      return false;
    }
    return 'confirm';
  }

  function handleActions() {
    const actions = input.takeActions();
    const clicked = clickAction();
    if (actions & ACTION_RESTART) {
      startGame();
      return;
    }
    if (clicked === 'boost') {
      // A mouse boost: fire it now by holding the boost key for this frame.
      boostClick = true;
      return;
    }
    if ((actions & ACTION_CONFIRM || clicked === 'confirm') && (screen === SCREEN_TITLE || screen === SCREEN_FINISH)) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  let boostClick = false;
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        const drive = input.drive();
        if (boostClick) {
          drive.boost = true;
          boostClick = false;
        }
        const events = stepWorld(world, drive);
        if (events & EVENT_FINISH) finishGame();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('DRIFTLINE. Press Space or click to start. Drift the corners to charge boost.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
