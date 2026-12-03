// DRIFTLINE — a top-down arcade racer. The twist: boost is earned, not given.
// The only way to fill the boost meter is to drift through corners; fire it on the
// straights. No pickups, no button-mashing. One file, one job: every number the game
// tunes lives here.

export const STEP = 1 / 60;
export const LAPS = 3;
export const RACERS = 4;

export const VIEW = { width: 1280, height: 800 };

export const WORLD = { width: 3200, height: 2000 };

// The circuit: a clockwise loop with a long bottom straight (start/finish), a tight
// top-right corner, a chicane flick on the top straight and a sweeping left side.
// Catmull-Rom smooths these control points into the centreline. The loop is
// ~6,600 px around: at race speed a lap takes ~20 s, so 3 laps is a real race.
export const TRACK_POINTS = [
  [600, 1560],
  [2500, 1560],
  [2860, 1320],
  [2940, 900],
  [2760, 560],
  [2240, 440],
  [1960, 400],
  [1720, 560],
  [1440, 440],
  [1000, 480],
  [660, 640],
  [500, 1000],
  [560, 1360],
];
export const TRACK_WIDTH = 96;
export const TRACK_HALF = TRACK_WIDTH / 2;

// Car physics (pixels, seconds). Display speed is speed * KMH (430 px/s = 155 km/h).
export const KMH = 0.36;
export const CAR = {
  length: 34,
  width: 18,
  accel: 540,
  brake: 980,
  reverseMax: 190,
  maxSpeed: 430,
  boostMaxSpeed: 620,
  boostAccel: 760,
  drag: 0.28,
  offTrackDrag: 1.9,
  offTrackMax: 180,
  steerMax: 2.7,
  steerMin: 1.45,
  gripNormal: 0.9,
  gripDrift: 0.965,
  driftMinSpeed: 210,
  driftCharge: 30,
  boostMin: 20,
  boostSecondsPerFull: 1.6,
};

// Rivals: same physics, different top speed and a lateral offset from the racing line.
export const RIVALS = [
  { name: 'AZURA', color: '#3b82f6', roof: '#1d4ed8', maxSpeed: 415, offset: -20, skill: 0.97 },
  { name: 'VERDE', color: '#22c55e', roof: '#15803d', maxSpeed: 400, offset: 18, skill: 0.94 },
  { name: 'EMBER', color: '#f97316', roof: '#c2410c', maxSpeed: 425, offset: 0, skill: 1.0 },
];
export const PLAYER = { name: 'YOU', color: '#ef4444', roof: '#991b1b' };

// Rubber-band: a rival behind the player runs up to this much faster, one ahead slower.
export const RUBBER_BAND = 0.07;

export const BEST_KEY = 'driftline-best-lap-ms';
