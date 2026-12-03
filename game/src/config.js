// Sunset Switchback — every tuning number and the palette in one place.
// A top-down circuit racer: 3 laps of a coastal cliff circuit at golden hour.

/** Fixed simulation step, seconds. */
export const STEP = 1 / 60;
/** Laps in a race. */
export const TOTAL_LAPS = 3;
/** How many AI opponents share the grid. */
export const AI_COUNT = 3;
/** Full width of the asphalt ribbon, pixels. */
export const TRACK_WIDTH = 150;
/** Canvas size the game is laid out for. */
export const VIEW_W = 1280;
export const VIEW_H = 720;
/** localStorage key for the best total race time, milliseconds. */
export const BEST_KEY = 'sunset-switchback-best-ms';
/** Checkpoints per lap (fractions of the lap) that gate lap counting. */
export const CHECKPOINT_FRACTIONS = [1 / 8, 2 / 8, 3 / 8, 4 / 8, 5 / 8, 6 / 8, 7 / 8];
/** A lap counts when at least this many checkpoints were hit. */
export const CHECKPOINTS_TO_COUNT = 5;

/** Car physics, all in pixels and seconds. */
export const CAR = {
  length: 38,
  width: 20,
  radius: 20,
  accel: 470,
  brake: 760,
  reverseMax: 170,
  maxSpeed: 520,
  offTrackMaxSpeed: 235,
  offTrackAccel: 0.45,
  boostMaxSpeed: 760,
  boostAccel: 1.7,
  boostSeconds: 1.0,
  /** Steering rate at full lock, radians per second at reference speed. */
  turnRate: 2.9,
  /** Speed where steering is at full authority. */
  turnRefSpeed: 210,
  /** Lateral grip: how fast sideways slide dies (per second). */
  grip: 8.5,
  driftGrip: 2.1,
  offTrackGrip: 5.0,
  drag: 0.22,
};

/** The grid: the player starts last, three AI cars ahead. */
export const DRIVERS = [
  { name: 'YOU', color: '#ffc93c', accent: '#b97e0e', number: 7, skill: 1.0 },
  { name: 'MIRA', color: '#ff5a5a', accent: '#8f1d1d', number: 12, skill: 0.965 },
  { name: 'KAITO', color: '#2ec5d3', accent: '#0e6e78', number: 27, skill: 0.94 },
  { name: 'ZOLA', color: '#a06bff', accent: '#4d2a9e', number: 44, skill: 0.91 },
];

/** Golden-hour palette. */
export const PALETTE = {
  grass: '#8fae5f',
  grassDark: '#7d9c50',
  sand: '#e0c08a',
  sea: '#2e7fa8',
  seaDeep: '#1f5f84',
  asphalt: '#3b4048',
  asphaltEdge: '#2c3038',
  curbRed: '#d8443c',
  curbWhite: '#f2ede2',
  centerLine: '#e8d44f',
  boost: '#39e6ff',
  startLine: '#f5f2e8',
  text: '#fff6e0',
  textDim: '#ffe9b8',
  panel: 'rgba(20, 16, 32, 0.72)',
  panelEdge: 'rgba(255, 201, 60, 0.55)',
  accent: '#ffc93c',
  danger: '#ff5a5a',
};
