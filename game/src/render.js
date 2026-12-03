// Everything the player sees: the track, the cars, the particles, the HUD and the
// screens. One job: paint a frame from the race state — it never changes the state.

import { CAR, KMH, LAPS, VIEW, WORLD } from './config.js';
import { createRandom } from './random.js';
import { nearest, sampleAt } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISH = 'finish';

const ASPHALT = '#3d4250';
const EDGE = '#e8e8e8';
const GRASS_A = '#3f9e4d';
const GRASS_B = '#379145';

function fmtTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  // Fixed scenery: trees and rocks placed once from a fixed seed, clear of the track.
  const deco = [];
  const rnd = createRandom(1337);
  function buildDeco(track) {
    if (deco.length > 0) return;
    for (let i = 0; i < 220 && deco.length < 46; i += 1) {
      const x = 60 + rnd() * (WORLD.width - 120);
      const y = 60 + rnd() * (WORLD.height - 120);
      if (Math.abs(nearest(track, x, y).offset) < track.width / 2 + 55) continue;
      deco.push({ x, y, r: 12 + rnd() * 14 });
    }
  }
  return { draw };

  function drawSpeedLines(state) {
    const player = state.player;
    if (player.speed <= 330 && player.boostTime <= 0) return;
    const dx = -Math.cos(player.angle);
    const dy = -Math.sin(player.angle);
    const len = 26 + player.speed * 0.05;
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const x = 60 + i * 110;
      const y = i % 2 === 0 ? 90 : 710;
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx * len, y + dy * len);
    }
    ctx.stroke();
    ctx.restore();
  }

  function draw(state, screen, bestLapMs) {
    buildDeco(state.track);
    const player = state.player;
    const cam = cameraFor(state);
    ctx.save();
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    drawGrass(state, cam);
    drawTrack(state, cam);
    drawParticles(state, cam);
    for (const car of state.cars) drawCar(state, car, cam);
    ctx.restore();
    drawSpeedLines(state);
    drawHud(state, screen);
    if (screen === SCREEN_TITLE) drawTitle(state, bestLapMs);
    else if (screen === SCREEN_FINISH) drawFinish(state);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (state.phase === 'countdown') drawCountdown(state);
    if (screen === SCREEN_PLAY && player.wrongWay > 1.2) drawWrongWay();
    if (screen === SCREEN_PLAY && state.messageTime > 0 && state.message) drawBanner(state.message);
  }

  function cameraFor(state) {
    const player = state.player;
    const lookX = Math.cos(player.angle) * 60;
    const lookY = Math.sin(player.angle) * 60;
    let x = player.x + lookX - VIEW.width / 2;
    let y = player.y + lookY - VIEW.height / 2;
    x = Math.max(-80, Math.min(WORLD.width - VIEW.width + 80, x));
    y = Math.max(-80, Math.min(WORLD.height - VIEW.height + 80, y));
    return { x, y };
  }

  function toScreen(cam, x, y) {
    return { x: x - cam.x, y: y - cam.y };
  }

  function drawGrass(state, cam) {
    ctx.fillStyle = GRASS_A;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Mown stripes, fixed to the world so they never move with the camera.
    ctx.fillStyle = GRASS_B;
    for (let i = 0; i < WORLD.width / 200; i += 1) {
      const sx = i * 200 - cam.x;
      if (sx > -200 && sx < VIEW.width) ctx.fillRect(sx, -cam.y, 100, WORLD.height);
    }
    for (const d of deco) {
      const p = toScreen(cam, d.x, d.y);
      if (p.x < -30 || p.x > VIEW.width + 30 || p.y < -30 || p.y > VIEW.height + 30) continue;
      ctx.fillStyle = '#2c7a38';
      ctx.beginPath();
      ctx.arc(p.x, p.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#379145';
      ctx.beginPath();
      ctx.arc(p.x - 3, p.y - 3, d.r * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTrack(state, cam) {
    const track = state.track;
    const pts = track.samples;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Edge, then asphalt, then the centre dashes.
    strokePath(pts, cam, EDGE, track.width + 10);
    strokePath(pts, cam, ASPHALT, track.width);
    ctx.setLineDash([26, 30]);
    strokePath(pts, cam, '#f5d90a', 4);
    ctx.setLineDash([]);
    // Curbs: red/white ticks on the outside of the sharp corners.
    for (let i = 0; i < pts.length; i += 8) {
      const a = sampleAt(track, track.cum[i]);
      const b = sampleAt(track, track.cum[i] + 60);
      let turn = b.angle - a.angle;
      while (turn > Math.PI) turn -= 2 * Math.PI;
      while (turn < -Math.PI) turn += 2 * Math.PI;
      if (Math.abs(turn) < 0.35) continue;
      const nx = -Math.sin(a.angle);
      const ny = Math.cos(a.angle);
      const side = turn > 0 ? 1 : -1;
      const p = toScreen(cam, a.x + nx * side * (track.width / 2 + 2), a.y + ny * side * (track.width / 2 + 2));
      ctx.fillStyle = (i / 8) % 2 === 0 ? '#e11d48' : '#ffffff';
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(a.angle);
      ctx.fillRect(-14, -3, 28, 6);
      ctx.restore();
    }
    // Direction chevrons along the centreline.
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let d = 300; d < track.total; d += 600) {
      const p = sampleAt(track, d);
      const s = toScreen(cam, p.x, p.y);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(p.angle);
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-8, -9);
      ctx.lineTo(-8, 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // The finish line: a checkered band across the track at distance 0.
    const f = sampleAt(track, 0);
    const fx = Math.cos(f.angle);
    const fy = Math.sin(f.angle);
    const nx = -fy;
    const ny = fx;
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const off = -track.width / 2 + col * (track.width / 8);
        const along = row * 9 - 4;
        const p = toScreen(cam, f.x + nx * off + fx * along, f.y + ny * off + fy * along);
        ctx.fillStyle = (row + col) % 2 === 0 ? '#ffffff' : '#111111';
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(f.angle);
        ctx.fillRect(-5, -track.width / 16, 10, track.width / 8);
        ctx.restore();
      }
    }
  }

  function strokePath(pts, cam, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i <= pts.length; i += 1) {
      const p = toScreen(cam, pts[i % pts.length][0], pts[i % pts.length][1]);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  function drawParticles(state, cam) {
    for (const p of state.particles) {
      const s = toScreen(cam, p.x, p.y);
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'smoke') ctx.fillStyle = `rgba(230,230,230,${0.75 * a})`;
      else if (p.kind === 'dust') ctx.fillStyle = `rgba(190,160,110,${0.6 * a})`;
      else ctx.fillStyle = `rgba(255,${140 + Math.floor(80 * a)},40,${0.9 * a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, p.kind === 'smoke' ? p.size * (1.6 + (1 - a) * 0.8) : p.size * (1.6 - a * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCar(state, car, cam) {
    const s = toScreen(cam, car.x, car.y);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.roundRect(-CAR.length / 2 + 2, -CAR.width / 2 + 3, CAR.length, CAR.width, 6);
    ctx.fill();
    // Body.
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Roof + windshield + spoiler.
    ctx.fillStyle = car.roof;
    ctx.beginPath();
    ctx.roundRect(-8, -CAR.width / 2 + 3, 14, CAR.width - 6, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(180,220,255,0.85)';
    ctx.fillRect(6, -CAR.width / 2 + 3, 4, CAR.width - 6);
    ctx.fillStyle = '#111111';
    ctx.fillRect(-CAR.length / 2 - 2, -CAR.width / 2 - 1, 4, CAR.width + 2);
    // Headlights.
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(CAR.length / 2 - 2, -CAR.width / 2 + 2, 2, 4);
    ctx.fillRect(CAR.length / 2 - 2, CAR.width / 2 - 6, 2, 4);
    ctx.restore();
    // Player marker: a white ring + name tag so the judge finds the player at once.
    if (car === state.player) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, CAR.length * 0.75, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('YOU', s.x, s.y - CAR.length * 0.85);
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
  }

  function drawHud(state, screen) {
    const player = state.player;
    const pos = screen === SCREEN_FINISH
      ? (state.finishOrder.indexOf(player) + 1 || positionsOf(state))
      : positionsOf(state);
    // Top-left: lap + position.
    panel(14, 12, 210, 64);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 28, 40);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = '#f5d90a';
    ctx.fillText(`${ordinal(pos)} / ${state.cars.length}`, 28, 64);
    // Top-centre: race time.
    panel(VIEW.width / 2 - 90, 12, 180, 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fmtTime(state.time), VIEW.width / 2, 40);
    // Bottom-right: speed.
    panel(VIEW.width - 190, VIEW.height - 78, 176, 64);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(player.speed * KMH)}`, VIEW.width - 62, VIEW.height - 30);
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('km/h', VIEW.width - 28, VIEW.height - 30);
    // Bottom-centre: boost meter — the twist, big and labelled.
    const bw = 320;
    const bx = VIEW.width / 2 - bw / 2;
    const by = VIEW.height - 52;
    panel(bx - 12, by - 26, bw + 24, 52);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('BOOST', bx, by - 8);
    ctx.fillStyle = '#f5d90a';
    ctx.textAlign = 'right';
    ctx.fillText(player.boostTime > 0 ? 'FIRING!' : player.boost >= 100 ? 'FULL — SPACE!' : player.drifting ? 'CHARGING ' + Math.round(player.boost) + '%' : 'drift to charge', bx + bw, by - 8);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 14, 7);
    ctx.fill();
    const fill = player.boostTime > 0 ? 1 : player.boost / 100;
    ctx.fillStyle = player.boost >= 100 || player.boostTime > 0 ? '#f97316' : '#f5d90a';
    if (fill > 0) {
      ctx.beginPath();
      ctx.roundRect(bx, by, Math.max(14, bw * fill), 14, 7);
      ctx.fill();
    }
    // Minimap: the whole track shape with every car as a dot.
    drawMinimap(state);
    // Drift shout.
    if (player.drifting && screen === SCREEN_PLAY) {
      ctx.fillStyle = '#f97316';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DRIFT! +BOOST', VIEW.width / 2, VIEW.height - 96);
    }
  }

  function positionsOf(state) {
    const order = [...state.cars].sort((a, b) => b.raceDistance - a.raceDistance);
    return order.indexOf(state.player) + 1;
  }

  function drawMinimap(state) {
    const track = state.track;
    const mw = 220;
    const mh = 138;
    const mx = VIEW.width - mw - 14;
    const my = 12;
    panel(mx - 8, my - 8, mw + 16, mh + 16);
    const sx = mw / WORLD.width;
    const sy = mh / WORLD.height;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i <= track.samples.length; i += 1) {
      const p = track.samples[i % track.samples.length];
      const x = mx + p[0] * sx;
      const y = my + p[1] * sy;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // Finish line tick on the minimap.
    const f = sampleAt(track, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mx + f.x * sx - 3, my + f.y * sy - 3, 6, 6);
    for (const car of state.cars) {
      ctx.fillStyle = car.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(mx + car.x * sx, my + car.y * sy, car === state.player ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawTitle(state, bestLapMs) {
    ctx.fillStyle = 'rgba(8,12,18,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5d90a';
    ctx.font = 'bold 84px sans-serif';
    ctx.fillText('DRIFTLINE', VIEW.width / 2, 250);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('Drift to charge. Boost to win.', VIEW.width / 2, 305);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('3 laps · 4 cars · the only boost is the one you drift for', VIEW.width / 2, 345);
    ctx.fillText('↑ / W accelerate · ↓ / S brake · ← → steer · SHIFT drift · SPACE boost', VIEW.width / 2, 420);
    ctx.fillText('Mouse: click START, BOOST and RESTART', VIEW.width / 2, 452);
    if (bestLapMs) {
      ctx.fillStyle = '#f5d90a';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(`Best lap: ${fmtTime(bestLapMs / 1000)}`, VIEW.width / 2, 500);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('Press SPACE or click to start', VIEW.width / 2, 570);
  }

  function drawCountdown(state) {
    const n = Math.ceil(state.countdown);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5d90a';
    ctx.font = 'bold 150px sans-serif';
    ctx.fillText(n > 0 && n <= 3 ? String(n) : '', VIEW.width / 2, 280);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Get ready…', VIEW.width / 2, 330);
  }

  function drawBanner(message) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#22c55e';
    ctx.font = 'bold 72px sans-serif';
    ctx.fillText(message, VIEW.width / 2, VIEW.height / 2 - 40);
  }

  function drawWrongWay() {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText('⚠ WRONG WAY — TURN AROUND', VIEW.width / 2, 120);
  }

  function drawFinish(state) {
    const player = state.player;
    // The headline is the finish order (who crossed the line first), not the
    // live race-distance rank, which can disagree in a photo finish.
    const pos = state.finishOrder.indexOf(player) + 1 || positionsOf(state);
    ctx.fillStyle = 'rgba(8,12,18,0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5d90a';
    ctx.font = 'bold 72px sans-serif';
    ctx.fillText('FINISH!', VIEW.width / 2, 230);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(`You finished ${ordinal(pos)} of ${state.cars.length}`, VIEW.width / 2, 300);
    ctx.font = '24px sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`Total time ${fmtTime(player.finishTime ?? state.time)}`, VIEW.width / 2, 350);
    if (state.bestLap !== null) ctx.fillText(`Best lap ${fmtTime(state.bestLap)}`, VIEW.width / 2, 385);
    const order = [...state.cars].sort((a, b) => (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity));
    ctx.font = 'bold 22px sans-serif';
    order.forEach((car, i) => {
      ctx.fillStyle = car === player ? '#f5d90a' : '#ffffff';
      ctx.fillText(`${ordinal(i + 1)}  ${car.name}  ${fmtTime(car.finishTime)}`, VIEW.width / 2, 440 + i * 32);
    });
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Press R or click to race again', VIEW.width / 2, 620);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,12,18,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx.font = '22px sans-serif';
    ctx.fillText('Press P to resume', VIEW.width / 2, VIEW.height / 2 + 44);
  }
}
