// Emberwood — tuning constants. All times in seconds, distances in pixels.
export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2400, height: 1600 };
export const DAY_SECONDS = 80;
export const NIGHT_SECONDS = 50;
export const CYCLE = DAY_SECONDS + NIGHT_SECONDS;
export const PLAYER = {
  speed: 175,
  radius: 16,
  maxHp: 100,
  maxHunger: 100,
  hungerDrain: 0.42, // per second
  starveDrain: 2.5, // hp per second while hunger is 0
  axeRange: 110,
  axeDamage: 15,
  swingCooldown: 0.45,
  interactRange: 115,
};
export const COSTS = {
  campfire: { wood: 5, stone: 2 },
  shelter: { wood: 10, stone: 5 },
  pyre: { wood: 12, stone: 6 },
};
export const FOOD = { berry: 30, meat: 45, herbHeal: 25 };
export const WOLF = {
  speed: 152,
  radius: 15,
  hp: 30,
  bite: 10,
  biteCooldown: 1.2,
  repelRadius: 200, // wolves will not enter a lit campfire's light
};
export const CAMPFIRE = {
  lightRadius: 230, healRadius: 150, healRate: 2,
  fuelMax: 75, // seconds a fresh campfire burns before it goes out
  stokeSeconds: 45, // seconds of light one wood buys when you feed the fire (E)
  lowFuel: 25, // below this the game warns the fire is burning low
  stokeBelow: 12, // E beside the fire feeds it only when fuel is below this (or out)
};
export const SHOTS = ['cover', 'gather', 'build', 'night'];
