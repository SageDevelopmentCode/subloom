/** One moment of the opening: when it starts and how long it takes, in milliseconds. */
export type Beat = readonly [start: number, length: number];

/** A moment that is over before the opening begins. */
const DONE: Beat = [0, 0];

const full = {
  length: 4500,
  farHill: [0, 600],
  middleHill: [100, 600],
  nearHill: [200, 600],
  glow: [0, 1700],
  sun: [300, 1000],
  clouds: [300, 1000],
  leafyTree: [600, 450],
  pine: [700, 450],
  school: [750, 500],
  bell: [1200, 1300],
  sunflower: [1100, 500],
  tulip: [1200, 500],
  poppy: [1300, 500],
  daisy: [1400, 500],
  petals: [1500, 600],
  flight: [1900, 1200],
  stepIn: DONE,
  click: [3100, 500],
  word: [3200, 500],
  leave: [3350, 750],
} as const satisfies Record<string, Beat | number>;

type Opening = { length: number } & Record<Exclude<keyof typeof full, 'length'>, Beat>;

/** The whole story is for the first time the app is opened. After that, only the logo moves. */
export const OPENINGS: Record<'full' | 'short', Opening> = {
  full,
  short: {
    length: 1500,
    farHill: DONE,
    middleHill: DONE,
    nearHill: DONE,
    glow: DONE,
    sun: DONE,
    clouds: DONE,
    leafyTree: DONE,
    pine: DONE,
    school: DONE,
    bell: DONE,
    sunflower: DONE,
    tulip: DONE,
    poppy: DONE,
    daisy: DONE,
    petals: [0, 450],
    flight: DONE,
    stepIn: [350, 450],
    click: [750, 400],
    word: [600, 450],
    leave: DONE,
  },
};

/** How far through a moment the clock is, from 0 to 1. */
export function progress(clock: number, [start, length]: Beat) {
  'worklet';
  if (length === 0) return 1;
  return Math.min(Math.max((clock - start) / length, 0), 1);
}

function smooth(t: number) {
  'worklet';
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * (3 - 2 * x);
}

/** Where the flight passes lowest, over the sunflower. */
const DIP = 0.25;

/**
 * Where the bee is on its way to the logo. It starts off the left edge, dips to the sunflower, loops
 * once and slows down into the gap. `x` runs from -1 to 0 and `y` from 1, at its lowest, to 0. `loop`
 * is how far around the loop it is, in radians.
 */
export function flightAt(t: number) {
  'worklet';
  return {
    x: -Math.pow(1 - t, 1.6),
    y: t < DIP ? 1 - 0.22 * Math.pow(1 - t / DIP, 2) : 1 - smooth((t - DIP) / (1 - DIP)),
    loop: smooth((t - 0.4) / 0.42) * 2 * Math.PI,
  };
}
