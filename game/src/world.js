// Emberwood — world state, generation and simulation.
//
// A seeded forest (2400x1600) the player explores top-down: gather wood,
// stone, berries and herbs by day, build a campfire, a shelter and the Signal
// Pyre, and survive the wolves that hunt after dark. The simulation is a
// plain step function the game loop and the headless autopilot both drive.
import { WORLD, DAY_SECONDS, CYCLE, PLAYER, COSTS, FOOD, WOLF, CAMPFIRE } from './config.js';
import { mulberry32, pick } from './random.js';
import { sfxChop, sfxPickup, sfxEat, sfxBuild, sfxHurt, sfxGrowl, sfxStoke, sfxSleep, sfxWin, sfxLose } from './audio.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

// True while the sun is down: the second part of each 130-second day.
export function isNight(world) {
  return (world.time % CYCLE) >= DAY_SECONDS;
}

function addFloater(world, x, y, text, color) {
  world.floaters.push({ x, y, text, color, life: 1.1, maxLife: 1.1 });
}

function inPond(world, x, y) {
  const pond = world.pond;
  const ex = (x - pond.x) / (pond.rx + 12);
  const ey = (y - pond.y) / (pond.ry + 12);
  return ex * ex + ey * ey < 1;
}

function nearestNode(world, maxDist) {
  const p = world.player;
  let best = null;
  let bestD = maxDist;
  for (const n of world.nodes) {
    if (n.hp <= 0) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best;
}

function nearestWolf(world, maxDist) {
  const p = world.player;
  let best = null;
  let bestD = maxDist;
  for (const w of world.wolves) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d < bestD) { best = w; bestD = d; }
  }
  return best;
}

function nearestStructure(world, kind, maxDist) {
  const p = world.player;
  let best = null;
  let bestD = maxDist;
  for (const s of world.structures) {
    if (s.kind !== kind) continue;
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    if (d < bestD) { best = s; bestD = d; }
  }
  return best;
}

function removeNode(world, node) {
  const i = world.nodes.indexOf(node);
  if (i >= 0) world.nodes.splice(i, 1);
}

// Scatter resource nodes with a seeded RNG, keeping them out of the pond
// and away from the player's clearing so the spawn is always walkable.
function scatterNodes(rng, world, kind, count, radius, hp, extra) {
  for (let i = 0; i < count; i += 1) {
    let x = 0;
    let y = 0;
    let placed = false;
    for (let tries = 0; tries < 48 && !placed; tries += 1) {
      x = 60 + rng() * (WORLD.width - 120);
      y = 60 + rng() * (WORLD.height - 120);
      if (Math.hypot(x - 1200, y - 800) < 210) continue;
      if (inPond(world, x, y)) continue;
      let crowded = false;
      for (const n of world.nodes) {
        if (Math.hypot(n.x - x, n.y - y) < 64) { crowded = true; break; }
      }
      if (!crowded) placed = true;
    }
    const node = { kind, x, y, hp, maxHp: hp, radius, regrow: 0, flash: 0, seed: rng() };
    if (extra) Object.assign(node, extra(rng));
    world.nodes.push(node);
  }
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const world = {
    seed,
    screen: SCREEN_TITLE,
    paused: false,
    time: 0,
    day: 1,
    wasNight: false,
    rng,
    player: {
      x: 1200,
      y: 800,
      hp: PLAYER.maxHp,
      hunger: PLAYER.maxHunger,
      inv: { wood: 0, stone: 0, berry: 0, herb: 0, meat: 0 },
      facing: -Math.PI / 2,
      moving: false,
      swing: 0,
      swingCooldown: 0,
      kills: 0,
      gathered: 0,
    },
    nodes: [],
    pond: {
      x: 560 + rng() * 240,
      y: 380 + rng() * 220,
      rx: 250 + rng() * 60,
      ry: 140 + rng() * 40,
    },
    decor: [],
    structures: [],
    wolves: [],
    floaters: [],
    shake: 0,
  };
  scatterNodes(rng, world, 'tree', 74, 26, 3, (r) => ({ treeKind: pick(r, ['oak', 'pine', 'autumn']) }));
  scatterNodes(rng, world, 'rock', 30, 22, 3, null);
  scatterNodes(rng, world, 'bush', 26, 20, 1, null);
  scatterNodes(rng, world, 'herb', 20, 12, 1, null);
  for (let i = 0; i < 130; i += 1) {
    world.decor.push({ x: 40 + rng() * (WORLD.width - 80), y: 40 + rng() * (WORLD.height - 80), kind: 'tuft', seed: rng() });
  }
  for (let i = 0; i < 48; i += 1) {
    world.decor.push({ x: 40 + rng() * (WORLD.width - 80), y: 40 + rng() * (WORLD.height - 80), kind: 'flower', seed: rng() });
  }
  return world;
}

export function startGame(world) {
  world.screen = SCREEN_PLAY;
}

// Walk the player, honouring keys first and a click-to-walk target second.
// Trees, rocks and the pond block; the world edge clamps.
function movePlayer(world, dt, input) {
  const p = world.player;
  let dx = 0;
  let dy = 0;
  if (input) {
    if (input.up) dy -= 1;
    if (input.down) dy += 1;
    if (input.left) dx -= 1;
    if (input.right) dx += 1;
  }
  if (dx !== 0 || dy !== 0) {
    if (input) input.moveTo = null;
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
  } else if (input && input.moveTo) {
    const tx = input.moveTo.x - p.x;
    const ty = input.moveTo.y - p.y;
    const d = Math.hypot(tx, ty);
    if (d < 10) input.moveTo = null;
    else {
      dx = tx / d;
      dy = ty / d;
    }
  }
  if (dx === 0 && dy === 0) {
    p.moving = false;
    return;
  }
  p.moving = true;
  p.facing = Math.atan2(dy, dx);
  let nx = p.x + dx * PLAYER.speed * dt;
  let ny = p.y + dy * PLAYER.speed * dt;
  nx = Math.max(PLAYER.radius, Math.min(WORLD.width - PLAYER.radius, nx));
  ny = Math.max(PLAYER.radius, Math.min(WORLD.height - PLAYER.radius, ny));
  const pond = world.pond;
  const ex = (nx - pond.x) / (pond.rx + 24);
  const ey = (ny - pond.y) / (pond.ry + 24);
  const ed = Math.hypot(ex, ey);
  if (ed < 1 && ed > 0.0001) {
    nx = pond.x + (ex / ed) * (pond.rx + 24);
    ny = pond.y + (ey / ed) * (pond.ry + 24);
  }
  for (const n of world.nodes) {
    if (n.hp <= 0) continue;
    if (n.kind !== 'tree' && n.kind !== 'rock') continue;
    const ddx = nx - n.x;
    const ddy = ny - n.y;
    const dd = Math.hypot(ddx, ddy);
    const min = n.radius + PLAYER.radius - 4;
    if (dd < min && dd > 0.0001) {
      nx = n.x + (ddx / dd) * min;
      ny = n.y + (ddy / dd) * min;
    }
  }
  p.x = nx;
  p.y = ny;
}

// At nightfall a pack gathers at the forest edge and hunts the player.
function spawnWolves(world) {
  const rng = world.rng;
  const count = 2 + Math.floor(rng() * 4);
  for (let i = 0; i < count; i += 1) {
    const side = Math.floor(rng() * 4);
    let x;
    let y;
    if (side === 0) { x = 60 + rng() * (WORLD.width - 120); y = 60; }
    else if (side === 1) { x = 60 + rng() * (WORLD.width - 120); y = WORLD.height - 60; }
    else if (side === 2) { x = 60; y = 60 + rng() * (WORLD.height - 120); }
    else { x = WORLD.width - 60; y = 60 + rng() * (WORLD.height - 120); }
    if (Math.hypot(x - world.player.x, y - world.player.y) < 400) {
      x = WORLD.width - x;
      y = WORLD.height - y;
    }
    world.wolves.push({
      x,
      y,
      hp: WOLF.hp,
      maxHp: WOLF.hp,
      radius: WOLF.radius,
      speed: WOLF.speed,
      biteCooldown: 0,
      flash: 0,
      angle: 0,
      walkPhase: rng() * 6,
      orbitDir: rng() < 0.5 ? 1 : -1,
    });
  }
  if (world.wolves.length > 0) sfxGrowl();
}

// Wolves chase the player but will not step into a lit campfire's light:
// they circle the fire instead, waiting for the fuel to run out.
function updateWolves(world, dt) {
  const p = world.player;
  for (const w of world.wolves) {
    if (w.biteCooldown > 0) w.biteCooldown -= dt;
    if (w.flash > 0) w.flash -= dt;
    let fire = null;
    let fireD = Infinity;
    for (const s of world.structures) {
      if (s.kind === 'campfire' && s.lit) {
        const d = Math.hypot(s.x - w.x, s.y - w.y);
        if (d < fireD) { fireD = d; fire = s; }
      }
    }
    let mx;
    let my;
    const toPlayerX = p.x - w.x;
    const toPlayerY = p.y - w.y;
    const toPlayerD = Math.hypot(toPlayerX, toPlayerY) || 1;
    if (fire && fireD < WOLF.repelRadius + 40) {
      const fx = w.x - fire.x;
      const fy = w.y - fire.y;
      const fd = Math.hypot(fx, fy) || 1;
      mx = (-fy / fd) * w.orbitDir;
      my = (fx / fd) * w.orbitDir;
      if (fireD < WOLF.repelRadius) {
        mx += (fx / fd) * 0.6;
        my += (fy / fd) * 0.6;
      }
      const ml = Math.hypot(mx, my) || 1;
      mx /= ml;
      my /= ml;
    } else {
      mx = toPlayerX / toPlayerD;
      my = toPlayerY / toPlayerD;
    }
    w.x += mx * w.speed * dt;
    w.y += my * w.speed * dt;
    w.x = Math.max(w.radius, Math.min(WORLD.width - w.radius, w.x));
    w.y = Math.max(w.radius, Math.min(WORLD.height - w.radius, w.y));
    w.angle = Math.atan2(my, mx);
    w.walkPhase += dt * 9;
    const pd = Math.hypot(p.x - w.x, p.y - w.y);
    if (pd < w.radius + PLAYER.radius + 4 && w.biteCooldown <= 0) {
      p.hp -= WOLF.bite;
      w.biteCooldown = WOLF.biteCooldown;
      world.shake = 9;
      addFloater(world, p.x, p.y - 44, '-10', '#ff6b6b');
      sfxHurt();
    }
  }
  for (let i = 0; i < world.wolves.length; i += 1) {
    for (let j = i + 1; j < world.wolves.length; j += 1) {
      const a = world.wolves[i];
      const b = world.wolves[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = a.radius + b.radius;
      if (d < min && d > 0.01) {
        const push = (min - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
      }
    }
  }
}

// Build at the player's feet, in front of where they face. The pyre wins
// the game the moment it is lit.
function buildStructure(world, kind) {
  const p = world.player;
  const cost = COSTS[kind];
  if (!cost) return false;
  if (p.inv.wood < cost.wood || p.inv.stone < cost.stone) {
    addFloater(world, p.x, p.y - 40, `Need ${cost.wood} wood, ${cost.stone} stone`, '#ff7b7b');
    return false;
  }
  p.inv.wood -= cost.wood;
  p.inv.stone -= cost.stone;
  let angle = p.facing;
  let x = p.x;
  let y = p.y;
  for (let tries = 0; tries < 8; tries += 1) {
    x = p.x + Math.cos(angle) * 56;
    y = p.y + Math.sin(angle) * 56;
    x = Math.max(40, Math.min(WORLD.width - 40, x));
    y = Math.max(40, Math.min(WORLD.height - 40, y));
    if (!inPond(world, x, y)) break;
    angle += Math.PI / 4;
  }
  const s = { kind, x, y };
  if (kind === 'campfire' || kind === 'pyre') {
    s.fuel = CAMPFIRE.fuelMax;
    s.lit = true;
  }
  world.structures.push(s);
  addFloater(world, x, y - 44, kind === 'campfire' ? 'Campfire built' : kind === 'shelter' ? 'Shelter built' : 'Signal Pyre lit!', '#ffe9a8');
  sfxBuild();
  if (kind === 'pyre') {
    world.screen = SCREEN_WIN;
    sfxWin();
  }
  return true;
}

// One press of E / Space / close click, in priority order: sleep by the
// shelter at night, feed a low or burnt-out fire, swing the axe at a wolf,
// then gather the nearest resource in reach.
function doGather(world) {
  const p = world.player;
  // Sleeping and stoking are interactions, not axe swings: they work even
  // while the axe is still recovering from the last swing.
  if (isNight(world)) {
    const shelter = nearestStructure(world, 'shelter', PLAYER.interactRange);
    if (shelter) {
      trySleep(world);
      return;
    }
  }
  const fire = nearestStructure(world, 'campfire', PLAYER.interactRange);
  if (fire && (!fire.lit || fire.fuel < CAMPFIRE.stokeBelow) && p.inv.wood > 0) {
    p.inv.wood -= 1;
    fire.fuel = Math.min(CAMPFIRE.fuelMax, (fire.lit ? fire.fuel : 0) + CAMPFIRE.stokeSeconds);
    fire.lit = true;
    p.swing = 0.25;
    p.swingCooldown = PLAYER.swingCooldown;
    addFloater(world, fire.x, fire.y - 40, '+45s fire', '#ffb347');
    sfxStoke();
    return;
  }
  // The axe itself is gated by the swing cooldown.
  if (p.swingCooldown > 0) return;
  const wolf = nearestWolf(world, PLAYER.axeRange);
  if (wolf) {
    p.swing = 0.25;
    p.swingCooldown = PLAYER.swingCooldown;
    wolf.hp -= PLAYER.axeDamage;
    wolf.flash = 0.2;
    const ka = Math.atan2(wolf.y - p.y, wolf.x - p.x);
    wolf.x += Math.cos(ka) * 26;
    wolf.y += Math.sin(ka) * 26;
    sfxChop();
    if (wolf.hp <= 0) {
      world.wolves.splice(world.wolves.indexOf(wolf), 1);
      p.inv.meat += 2;
      p.gathered += 2;
      p.kills += 1;
      addFloater(world, wolf.x, wolf.y - 30, '+2 Meat', '#e8b4b8');
      sfxPickup();
    }
    return;
  }
  const node = nearestNode(world, PLAYER.interactRange);
  if (node) {
    p.swing = 0.25;
    p.swingCooldown = PLAYER.swingCooldown;
    node.flash = 0.25;
    if (node.kind === 'tree') {
      node.hp -= 1;
      p.inv.wood += 2;
      p.gathered += 2;
      addFloater(world, node.x, node.y - 44, '+2 Wood', '#ffd9a0');
      sfxChop();
      if (node.hp <= 0) removeNode(world, node);
    } else if (node.kind === 'rock') {
      node.hp -= 1;
      p.inv.stone += 2;
      p.gathered += 2;
      addFloater(world, node.x, node.y - 36, '+2 Stone', '#dfe6ee');
      sfxChop();
      if (node.hp <= 0) removeNode(world, node);
    } else if (node.kind === 'bush') {
      node.hp = 0;
      node.regrow = 60;
      p.inv.berry += 3;
      p.gathered += 3;
      addFloater(world, node.x, node.y - 34, '+3 Berries', '#ff8fa3');
      sfxPickup();
    } else if (node.kind === 'herb') {
      node.hp = 0;
      node.regrow = 60;
      p.inv.herb += 1;
      p.gathered += 1;
      addFloater(world, node.x, node.y - 28, '+1 Herb', '#b8f5c8');
      sfxPickup();
    }
    return;
  }
  p.swing = 0.25;
  p.swingCooldown = PLAYER.swingCooldown;
}

export function tryEat(world, kind) {
  const p = world.player;
  if (!p || world.screen !== SCREEN_PLAY) return false;
  if (kind === 'berry') {
    if (p.inv.berry <= 0) return false;
    p.inv.berry -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.berry);
    addFloater(world, p.x, p.y - 40, '+30 Food', '#ffb347');
  } else if (kind === 'herb') {
    if (p.inv.herb <= 0) return false;
    p.inv.herb -= 1;
    p.hp = Math.min(PLAYER.maxHp, p.hp + FOOD.herbHeal);
    addFloater(world, p.x, p.y - 40, '+25 HP', '#8dff9e');
  } else if (kind === 'meat') {
    if (p.inv.meat <= 0) return false;
    p.inv.meat -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.meat);
    addFloater(world, p.x, p.y - 40, '+45 Food', '#ffb347');
  } else {
    return false;
  }
  sfxEat();
  return true;
}

// Sleep by the shelter through the night: dawn comes, the wolves are gone,
// the belly is emptier and the body a little mended. The fire burns on
// while the player sleeps.
export function trySleep(world) {
  const p = world.player;
  if (world.screen !== SCREEN_PLAY || !isNight(world)) return false;
  const shelter = nearestStructure(world, 'shelter', 130);
  if (!shelter) return false;
  const jumped = (Math.floor(world.time / CYCLE) + 1) * CYCLE - world.time;
  world.time = (Math.floor(world.time / CYCLE) + 1) * CYCLE;
  world.day = Math.floor(world.time / CYCLE) + 1;
  world.wolves = [];
  world.wasNight = false;
  p.hunger = Math.max(0, p.hunger - 25);
  p.hp = Math.min(PLAYER.maxHp, p.hp + 10);
  for (const s of world.structures) {
    if (s.kind === 'campfire' && s.lit) {
      s.fuel -= jumped;
      if (s.fuel <= 0) {
        s.fuel = 0;
        s.lit = false;
      }
    }
  }
  addFloater(world, p.x, p.y - 40, 'You sleep until dawn', '#cfe8ff');
  sfxSleep();
  return true;
}

// Advance the simulation one tick. `input` is the frame's intent: held
// directions, a click-to-walk target, and one-shot actions the loop clears.
export function step(world, dt, input) {
  if (world.screen !== SCREEN_PLAY) return;
  const p = world.player;
  const stepDt = Math.min(dt, 0.1);
  world.time += stepDt;
  world.day = Math.floor(world.time / CYCLE) + 1;
  const night = isNight(world);
  if (night && !world.wasNight) spawnWolves(world);
  if (!night && world.wasNight) world.wolves = [];
  world.wasNight = night;
  p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * stepDt);
  if (p.hunger <= 0) p.hp -= PLAYER.starveDrain * stepDt;
  let nearFire = false;
  for (const s of world.structures) {
    if (s.kind !== 'campfire') continue;
    if (s.lit) {
      s.fuel -= stepDt;
      if (s.fuel <= 0) {
        s.fuel = 0;
        s.lit = false;
      } else if (Math.hypot(s.x - p.x, s.y - p.y) < CAMPFIRE.healRadius) {
        nearFire = true;
      }
    }
  }
  if (nearFire && p.hp > 0) p.hp = Math.min(PLAYER.maxHp, p.hp + CAMPFIRE.healRate * stepDt);
  for (const n of world.nodes) {
    if (n.hp <= 0 && n.regrow > 0) {
      n.regrow -= stepDt;
      if (n.regrow <= 0) {
        n.hp = n.maxHp;
        n.regrow = 0;
      }
    }
    if (n.flash > 0) n.flash -= stepDt;
  }
  if (p.swing > 0) p.swing -= stepDt;
  if (p.swingCooldown > 0) p.swingCooldown -= stepDt;
  movePlayer(world, stepDt, input);
  if (input) {
    if (input.eat) {
      tryEat(world, input.eat);
      input.eat = null;
    }
    if (input.build) {
      buildStructure(world, input.build);
      input.build = null;
    }
    if (input.sleep) {
      trySleep(world);
      input.sleep = false;
    }
    if (input.gather) {
      doGather(world);
      input.gather = false;
    }
  }
  updateWolves(world, stepDt);
  for (let i = world.floaters.length - 1; i >= 0; i -= 1) {
    const f = world.floaters[i];
    f.life -= stepDt;
    f.y -= 26 * stepDt;
    if (f.life <= 0) world.floaters.splice(i, 1);
  }
  if (world.shake > 0) world.shake = Math.max(0, world.shake - 30 * stepDt);
  if (p.hp <= 0) {
    p.hp = 0;
    world.screen = SCREEN_OVER;
    sfxLose();
  }
}
