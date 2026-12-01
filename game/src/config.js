// Emberwild tuning: one place for every number the game plays by.
// Survive 5 nights on a wild island: gather by day, keep a fire lit at night.
export const STEP = 1 / 60;
export const WORLD = { width: 2600, height: 1900 };
export const VIEW = { width: 1280, height: 800 };
export const DAY_LENGTH = 90; // seconds per day
export const DAYS_TO_WIN = 5;
export const BEST_KEY = 'emberwild-best-days';

export const PLAYER = {
  speed: 175,
  radius: 16,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  hungerDrain: 0.45, // per second
  starveDrain: 2.0, // health per second at 0 hunger
  coldDrain: 2.5, // health per second at 0 warmth, at night
  warmthDrainNight: 5.0, // warmth per second at night away from fire
  warmthRegenFire: 12.0, // warmth per second near a fire
  shelterHeal: 2.0, // health per second near a shelter
  axeDamage: 14,
  axeRange: 78,
  axeArc: 1.9, // radians of the swing
  gatherRange: 76,
  gatherTime: 0.85, // seconds per yield
};

export const WOLF = {
  speed: 128,
  radius: 15,
  maxHealth: 30,
  biteDamage: 9,
  biteRange: 34,
  biteCooldown: 1.1,
  senseRange: 520,
  fireKeepAway: 150, // will not step closer to a lit fire than this
};

export const COSTS = {
  campfire: { wood: 5, stone: 2 },
  torch: { wood: 2, fiber: 1 },
  shelter: { wood: 8, fiber: 4 },
  berryMeal: { berry: 2 }, // cooked at a campfire
  roastMeat: { meat: 1 }, // cooked at a campfire
};

export const FOOD = {
  berryHunger: 18,
  mealHunger: 45,
  mealHealth: 8,
  meatHunger: 34,
  meatHealth: 6,
  mushroomHunger: 20,
  mushroomHealth: -8, // risky wild food
};

export const LIGHT = {
  fireRadius: 270,
  fireWarmth: 230,
  torchRadius: 165,
  playerRadius: 90,
};

export const WORLD_GEN = {
  trees: 26,
  rocks: 16,
  bushes: 14,
  grass: 30,
  mushrooms: 9,
  pond: { x: 2050, y: 1450, rx: 300, ry: 190 },
};
