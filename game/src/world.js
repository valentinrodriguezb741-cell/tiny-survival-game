// Emberwood — world state, generation and simulation.
// A pure-ish simulation: `createWorld(seed)` builds a fresh state, `step(world, dt, input)`
// advances it one fixed step. Rendering and input live in other modules.
import { CAMPFIRE, COSTS, CYCLE, DAY_SECONDS, FOOD, NIGHT_SECONDS, PLAYER, WOLF, WORLD } from './config.js';
import { mulberry32, pick } from './random.js';
import { sfx } from './audio.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const TREE_SPOTS = 74;
const ROCK_SPOTS = 30;
const BUSH_SPOTS = 26;
const HERB_SPOTS = 20;

function scatter(rng, count, minX, minY, maxX, maxY, minGap, placed) {
  const spots = [];
  let guard = 0;
  while (spots.length < count && guard < count * 40) {
    guard += 1;
    const x = minX + rng() * (maxX - minX);
    const y = minY + rng() * (maxY - minY);
    if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < minGap)) continue;
    spots.push({ x, y });
    placed.push({ x, y });
  }
  return spots;
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const placed = [{ x: WORLD.width / 2, y: WORLD.height / 2 }];
  const nodes = [];
  for (const s of scatter(rng, TREE_SPOTS, 80, 80, WORLD.width - 80, WORLD.height - 80, 90, placed)) {
    nodes.push({ kind: 'tree', x: s.x, y: s.y, hp: 3, maxHp: 3, regrow: 0, sway: rng() * Math.PI * 2, variant: Math.floor(rng() * 3), size: 0.85 + rng() * 0.35, flash: 0 });
  }
  for (const s of scatter(rng, ROCK_SPOTS, 80, 80, WORLD.width - 80, WORLD.height - 80, 110, placed)) {
    nodes.push({ kind: 'rock', x: s.x, y: s.y, hp: 3, maxHp: 3, regrow: 0, sway: rng() * Math.PI * 2, variant: Math.floor(rng() * 3), size: 0.8 + rng() * 0.5, flash: 0 });
  }
  for (const s of scatter(rng, BUSH_SPOTS, 80, 80, WORLD.width - 80, WORLD.height - 80, 100, placed)) {
    nodes.push({ kind: 'bush', x: s.x, y: s.y, hp: 1, maxHp: 1, regrow: 0, sway: rng() * Math.PI * 2, variant: 0, size: 1, flash: 0 });
  }
  for (const s of scatter(rng, HERB_SPOTS, 80, 80, WORLD.width - 80, WORLD.height - 80, 90, placed)) {
    nodes.push({ kind: 'herb', x: s.x, y: s.y, hp: 1, maxHp: 1, regrow: 0, sway: rng() * Math.PI * 2, variant: 0, size: 1, flash: 0 });
  }
  // A pond in the north-west, purely decorative.
  const pond = { x: 380, y: 300, rx: 190, ry: 120 };
  return {
    seed,
    rng,
    time: 0,
    day: 1,
    wasNight: false,
    nightSpawned: false,
    player: {
      x: WORLD.width / 2, y: WORLD.height / 2, vx: 0, vy: 0,
      face: -Math.PI / 2, moving: false,
      hp: PLAYER.maxHp, hunger: PLAYER.maxHunger,
      inv: { wood: 0, stone: 0, berry: 0, herb: 0, meat: 0 },
      swing: 0, swingTarget: null, hurtFlash: 0, kills: 0, gathered: 0,
    },
    nodes,
    pond,
    structures: [],
    wolves: [],
    particles: [],
    floaters: [], // rising "+2 Wood" / "-10" texts so every hit and pickup reads instantly
    shake: 0, // screen shake magnitude, decays to 0
    messages: [],
    log: [],
    screen: SCREEN_TITLE,
    paused: false,
    overReason: '',
    winReason: '',
    stats: { chopped: 0, mined: 0, picked: 0, built: 0, wolvesSlain: 0 },
    nightCount: 0,
  };
}

export function cycleTime(world) {
  return world.time % CYCLE;
}
export function isNight(world) {
  return cycleTime(world) >= DAY_SECONDS;
}
export function dayProgress(world) {
  const t = cycleTime(world);
  return t < DAY_SECONDS ? t / DAY_SECONDS : 1;
}
export function nightProgress(world) {
  const t = cycleTime(world);
  return t < DAY_SECONDS ? 0 : (t - DAY_SECONDS) / NIGHT_SECONDS;
}

function addMessage(world, text) {
  world.messages.push({ text, t: 0 });
  world.log.push(text);
  if (world.messages.length > 4) world.messages.shift();
}

function addFloater(world, x, y, text, color) {
  world.floaters.push({ x, y, text, color, t: 0, life: 1.1 });
  if (world.floaters.length > 12) world.floaters.shift();
}

function burst(world, x, y, color, count, speed = 90) {
  for (let i = 0; i < count; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const v = speed * (0.4 + world.rng() * 0.8);
    world.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0.5 + world.rng() * 0.4, max: 0.9, color, size: 2 + world.rng() * 3 });
  }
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

export function canAfford(world, cost) {
  return world.player.inv.wood >= (cost.wood || 0) && world.player.inv.stone >= (cost.stone || 0);
}

export function tryBuild(world, kind) {
  const cost = COSTS[kind];
  const p = world.player;
  if (world.screen !== SCREEN_PLAY) return false;
  if (!canAfford(world, cost)) {
    addMessage(world, `Not enough resources for a ${kind} (need ${cost.wood} wood, ${cost.stone} stone).`);
    return false;
  }
  if (kind === 'pyre' && world.structures.some((s) => s.kind === 'pyre')) {
    addMessage(world, 'The Signal Pyre already stands.');
    return false;
  }
  p.inv.wood -= cost.wood;
  p.inv.stone -= cost.stone;
  const angle = p.face;
  const x = Math.max(70, Math.min(WORLD.width - 70, p.x + Math.cos(angle) * 70));
  const y = Math.max(70, Math.min(WORLD.height - 70, p.y + Math.sin(angle) * 70));
  world.structures.push({ kind, x, y, lit: kind !== 'shelter', flame: 0, fuel: kind === 'campfire' ? CAMPFIRE.fuelMax : 0, warnedLow: false });
  world.stats.built += 1;
  sfx.build();
  burst(world, x, y, '#ffb347', 14, 70);
  if (kind === 'campfire') addMessage(world, 'Campfire built — its light keeps the wolves away. Feed it wood (E) when it burns low.');
  if (kind === 'shelter') addMessage(world, 'Shelter built — rest here at night (E) to sleep till dawn.');
  if (kind === 'pyre') {
    world.screen = SCREEN_WIN;
    world.winReason = 'The Signal Pyre blazes against the night sky. At dawn, a rescue boat answers your fire — you are going home.';
    sfx.win();
  }
  return true;
}

// Feed a burning-low (or burnt-out) campfire 1 wood for +45s of light and safety:
// wood spent here is wood that cannot become the Signal Pyre.
export function tryStoke(world) {
  const fire = nearestStructure(world, 'campfire', 130);
  const p = world.player;
  if (!fire || p.inv.wood <= 0) return false;
  if (fire.fuel >= CAMPFIRE.stokeBelow) return false;
  p.inv.wood -= 1;
  fire.fuel = Math.min(CAMPFIRE.fuelMax, fire.fuel + CAMPFIRE.stokeSeconds);
  fire.lit = true;
  fire.warnedLow = false;
  addMessage(world, 'Fed the campfire. (+45s of light)');
  addFloater(world, fire.x, fire.y - 30, '+45s', '#ffb347');
  sfx.build();
  burst(world, fire.x, fire.y - 10, '#ffb347', 10, 70);
  return true;
}

export function tryEat(world, item) {
  const p = world.player;
  if (world.screen !== SCREEN_PLAY) return false;
  if (item === 'berry' && p.inv.berry > 0) {
    p.inv.berry -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.berry);
    addMessage(world, 'Ate berries. (+30 food)');
    sfx.eat();
    return true;
  }
  if (item === 'meat' && p.inv.meat > 0) {
    p.inv.meat -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.meat);
    addMessage(world, 'Ate cooked wolf meat. (+45 food)');
    sfx.eat();
    return true;
  }
  if (item === 'herb' && p.inv.herb > 0) {
    p.inv.herb -= 1;
    p.hp = Math.min(PLAYER.maxHp, p.hp + FOOD.herbHeal);
    addMessage(world, 'Chewed a healing herb. (+25 health)');
    sfx.eat();
    return true;
  }
  addMessage(world, `No ${item}s in your pack.`);
  return false;
}

export function trySleep(world) {
  const shelter = nearestStructure(world, 'shelter', 130);
  if (!shelter) return false;
  if (!isNight(world)) {
    addMessage(world, 'You can only sleep at night.');
    return false;
  }
  // Fast-forward to dawn.
  world.time += NIGHT_SECONDS - nightProgress(world) * NIGHT_SECONDS + 0.01;
  world.player.hunger = Math.max(0, world.player.hunger - 25);
  world.player.hp = Math.min(PLAYER.maxHp, world.player.hp + 10);
  world.wolves = [];
  addMessage(world, 'You slept in the shelter till dawn. (-25 food, +10 health)');
  return true;
}

function gather(world) {
  const p = world.player;
  if (p.swing > 0) return;
  // Resting takes priority: E beside your shelter at night sleeps till dawn.
  if (isNight(world) && nearestStructure(world, 'shelter', 130)) {
    trySleep(world);
    return;
  }
  const wolf = nearestWolf(world, PLAYER.axeRange);
  if (wolf) {
    p.swing = PLAYER.swingCooldown;
    p.swingTarget = { x: wolf.x, y: wolf.y };
    wolf.hp -= PLAYER.axeDamage;
    wolf.flash = 0.18;
    addFloater(world, wolf.x, wolf.y - 26, `-${PLAYER.axeDamage}`, '#ff6b5e');
    burst(world, wolf.x, wolf.y, '#e05252', 8, 110);
    sfx.chop();
    if (wolf.hp <= 0) {
      wolf.dead = true;
      p.kills += 1;
      p.inv.meat += 2;
      world.stats.wolvesSlain += 1;
      addMessage(world, 'Wolf slain! +2 meat.');
      addFloater(world, wolf.x, wolf.y - 40, '+2 Meat', '#f2a541');
      sfx.wolfDie();
      burst(world, wolf.x, wolf.y, '#c9a227', 12, 90);
    }
    return;
  }
  // A campfire burning low (or out) takes priority over gathering: E feeds it.
  if (tryStoke(world)) return;
  const node = nearestNode(world, PLAYER.interactRange);
  if (!node) return;
  p.swing = PLAYER.swingCooldown;
  p.swingTarget = { x: node.x, y: node.y };
  p.face = Math.atan2(node.y - p.y, node.x - p.x);
  node.hp -= 1;
  node.flash = 0.15;
  p.gathered += 1;
  if (node.kind === 'tree') {
    p.inv.wood += 2;
    world.stats.chopped += 1;
    addFloater(world, node.x, node.y - 46, '+2 Wood', '#9be26a');
    burst(world, node.x, node.y - 20, '#7ec850', 8, 80);
    sfx.chop();
    if (node.hp <= 0) { node.regrow = 90; addMessage(world, 'Tree felled. +2 wood.'); }
  } else if (node.kind === 'rock') {
    p.inv.stone += 2;
    world.stats.mined += 1;
    addFloater(world, node.x, node.y - 30, '+2 Stone', '#d7d7de');
    burst(world, node.x, node.y, '#b8b8b8', 8, 90);
    sfx.rock();
    if (node.hp <= 0) { node.regrow = 120; addMessage(world, 'Rock broken. +2 stone.'); }
  } else if (node.kind === 'bush') {
    p.inv.berry += 3;
    world.stats.picked += 1;
    node.regrow = 60;
    node.hp = 0;
    addFloater(world, node.x, node.y - 24, '+3 Berries', '#ff8a80');
    burst(world, node.x, node.y - 10, '#e05252', 8, 70);
    sfx.pickup();
    addMessage(world, 'Picked berries. +3 berries.');
  } else if (node.kind === 'herb') {
    p.inv.herb += 1;
    world.stats.picked += 1;
    node.regrow = 45;
    node.hp = 0;
    addFloater(world, node.x, node.y - 28, '+1 Herb', '#d9a7f5');
    burst(world, node.x, node.y - 10, '#b678e0', 8, 70);
    sfx.pickup();
    addMessage(world, 'Picked a healing herb. +1 herb.');
  }
}

function spawnWolves(world) {
  const count = Math.min(2 + world.day, 5);
  for (let i = 0; i < count; i += 1) {
    const edge = Math.floor(world.rng() * 4);
    let x;
    let y;
    if (edge === 0) { x = 100 + world.rng() * (WORLD.width - 200); y = 100; }
    else if (edge === 1) { x = 100 + world.rng() * (WORLD.width - 200); y = WORLD.height - 100; }
    else if (edge === 2) { x = 100; y = 100 + world.rng() * (WORLD.height - 200); }
    else { x = WORLD.width - 100; y = 100 + world.rng() * (WORLD.height - 200); }
    world.wolves.push({ x, y, hp: WOLF.hp, biteCd: 0, growl: 0, flash: 0, phase: world.rng() * Math.PI * 2 });
  }
  addMessage(world, `Night ${world.nightCount}: wolves prowl the Emberwood!`);
  sfx.growl();
  sfx.night();
  sfx.wind();
}

function campfireNear(world, x, y, radius) {
  return world.structures.some((s) => s.kind === 'campfire' && s.lit && Math.hypot(s.x - x, s.y - y) < radius);
}

export function step(world, dt, input) {
  const p = world.player;
  if (world.screen !== SCREEN_PLAY || world.paused) return;
  world.time += dt;
  // Day rollover.
  if (world.time >= world.day * CYCLE) {
    world.day += 1;
    world.nightSpawned = false;
    addMessage(world, `Day ${world.day} — the sun rises over the Emberwood.`);
  }
  const night = isNight(world);
  if (night && !world.wasNight) {
    world.nightCount += 1;
    if (!world.nightSpawned) {
      world.nightSpawned = true;
      spawnWolves(world);
    }
  }
  if (!night && world.wasNight) {
    world.wolves = [];
    addMessage(world, 'Dawn breaks. The wolves melt back into the trees.');
  }
  world.wasNight = night;

  // Movement.
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  if (input.moveTo) {
    const dx = input.moveTo.x - p.x;
    const dy = input.moveTo.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 12) { mx = dx / d; my = dy / d; } else { input.moveTo = null; }
  }
  const len = Math.hypot(mx, my);
  p.moving = len > 0;
  if (len > 0) {
    mx /= len;
    my /= len;
    p.face = Math.atan2(my, mx);
    p.x = Math.max(24, Math.min(WORLD.width - 24, p.x + mx * PLAYER.speed * dt));
    p.y = Math.max(24, Math.min(WORLD.height - 24, p.y + my * PLAYER.speed * dt));
  }
  if (input.gather) {
    gather(world);
    input.gather = false;
  }
  if (input.build) { tryBuild(world, input.build); input.build = null; }
  if (input.eat) { tryEat(world, input.eat); input.eat = null; }
  if (input.sleep) { trySleep(world); input.sleep = false; }
  if (p.swing > 0) p.swing -= dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt;

  // Hunger and health.
  p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * dt);
  if (p.hunger <= 0) p.hp -= PLAYER.starveDrain * dt;
  if (campfireNear(world, p.x, p.y, CAMPFIRE.healRadius)) {
    p.hp = Math.min(PLAYER.maxHp, p.hp + CAMPFIRE.healRate * dt);
  }
  if (p.hp <= 0) {
    p.hp = 0;
    world.screen = SCREEN_OVER;
    world.overReason = p.hunger <= 0
      ? 'Hunger took you in the end. The Emberwood keeps its wanderers.'
      : 'The wolves of the Emberwood proved too many. Your campfire burns on without you.';
    sfx.lose();
    return;
  }

  // Node regrowth.
  for (const n of world.nodes) {
    if (n.hp <= 0 && n.regrow > 0) {
      n.regrow -= dt;
      if (n.regrow <= 0) n.hp = n.maxHp;
    }
  }
  // Structures flicker, and campfires burn down their fuel.
  for (const s of world.structures) {
    s.flame += dt;
    if (s.kind === 'campfire' && s.lit) {
      s.fuel -= dt;
      if (s.fuel <= CAMPFIRE.lowFuel && !s.warnedLow && s.fuel > 0) {
        s.warnedLow = true;
        addMessage(world, 'Your campfire is burning low — feed it wood (E).');
      }
      if (s.fuel <= 0) {
        s.fuel = 0;
        s.lit = false;
        addMessage(world, 'Your campfire has gone out! Press E beside it to relight it (1 wood).');
        sfx.fireOut();
      }
    }
  }
  // Campfire embers + smoke, and the night's fireflies / day's drifting pollen.
  if (world.rng() < dt * 6) {
    const fire = pick(world.rng, world.structures.filter((s) => s.lit));
    if (fire) world.particles.push({ kind: 'ember', x: fire.x + (world.rng() - 0.5) * 20, y: fire.y - 8, vx: (world.rng() - 0.5) * 12, vy: -28 - world.rng() * 20, life: 0.8, max: 0.8, color: pick(world.rng, ['#ffb347', '#ff7b2f', '#ffd97a']), size: 2 + world.rng() * 2 });
  }
  if (world.rng() < dt * 2.5) {
    const fire = pick(world.rng, world.structures.filter((s) => s.lit));
    if (fire) world.particles.push({ kind: 'smoke', x: fire.x + (world.rng() - 0.5) * 10, y: fire.y - 30, vx: (world.rng() - 0.5) * 6 + 6, vy: -22 - world.rng() * 10, life: 2.2, max: 2.2, color: '#9a9aa2', size: 5 + world.rng() * 3 });
  }
  if (night) {
    if (world.rng() < dt * 2.2) {
      world.particles.push({ kind: 'fly', x: p.x + (world.rng() - 0.5) * 1100, y: p.y + (world.rng() - 0.5) * 750, vx: (world.rng() - 0.5) * 14, vy: (world.rng() - 0.5) * 10, life: 3.5, max: 3.5, color: '#d8f79a', size: 2 });
    }
    if (world.rng() < dt * 0.7) sfx.cricket();
  } else if (world.rng() < dt * 1.6) {
    world.particles.push({ kind: 'mote', x: p.x + (world.rng() - 0.5) * 1100, y: p.y + (world.rng() - 0.5) * 750, vx: 8 + world.rng() * 10, vy: 4 + world.rng() * 6, life: 4, max: 4, color: '#ffffff', size: 1.6 });
  }
  // Fire crackle when the wanderer stands by a lit fire.
  if (world.rng() < dt * 1.4 && campfireNear(world, p.x, p.y, 260)) sfx.crackle();

  // Wolves.
  for (const w of world.wolves) {
    if (w.dead) continue;
    w.biteCd -= dt;
    w.growl -= dt;
    if (w.flash > 0) w.flash -= dt;
    const d = Math.hypot(p.x - w.x, p.y - w.y);
    const inFire = campfireNear(world, w.x, w.y, WOLF.repelRadius);
    let tx;
    let ty;
    if (inFire) {
      // Circle the firelight, unwilling to enter it.
      const fire = world.structures.find((s) => s.kind === 'campfire' && Math.hypot(s.x - w.x, s.y - w.y) < WOLF.repelRadius);
      const a = Math.atan2(w.y - fire.y, w.x - fire.x) + dt * 0.7;
      tx = fire.x + Math.cos(a) * (WOLF.repelRadius + 12);
      ty = fire.y + Math.sin(a) * (WOLF.repelRadius + 12);
    } else {
      tx = p.x;
      ty = p.y;
    }
    const dd = Math.hypot(tx - w.x, ty - w.y);
    if (dd > 4) {
      w.x += ((tx - w.x) / dd) * WOLF.speed * dt;
      w.y += ((ty - w.y) / dd) * WOLF.speed * dt;
    }
    w.face = Math.atan2(p.y - w.y, p.x - w.x);
    if (d < WOLF.radius + PLAYER.radius + 6 && w.biteCd <= 0 && !inFire) {
      w.biteCd = WOLF.biteCooldown;
      p.hp -= WOLF.bite;
      p.hurtFlash = 0.35;
      world.shake = 7;
      addFloater(world, p.x, p.y - 34, `-${WOLF.bite}`, '#ff6b5e');
      addMessage(world, 'A wolf bites you! (-10 health)');
      sfx.hurt();
      burst(world, p.x, p.y, '#e05252', 6, 80);
    }
    if (w.growl <= 0 && d < 420) {
      w.growl = 4 + world.rng() * 4;
      sfx.growl();
    }
  }
  world.wolves = world.wolves.filter((w) => !w.dead);

  // Particles: embers rise, smoke drifts up and spreads, fireflies wander.
  for (const pt of world.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.kind === 'smoke') { pt.vy -= 6 * dt; pt.size += 3 * dt; }
    else if (pt.kind === 'fly') { pt.vx += (world.rng() - 0.5) * 30 * dt; pt.vy += (world.rng() - 0.5) * 20 * dt; }
    else pt.vy += 40 * dt;
    pt.life -= dt;
  }
  world.particles = world.particles.filter((pt) => pt.life > 0);
  if (world.particles.length > 240) world.particles.splice(0, world.particles.length - 240);
  // Node hit-flashes decay.
  for (const n of world.nodes) if (n.flash > 0) n.flash -= dt;
  // Floating texts rise and fade.
  for (const f of world.floaters) f.t += dt;
  world.floaters = world.floaters.filter((f) => f.t < f.life);
  // Screen shake decays.
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 22);
  // Messages fade.
  for (const m of world.messages) m.t += dt;
  world.messages = world.messages.filter((m) => m.t < 6);
}

export function objectiveText(world) {
  const p = world.player;
  const hasPyre = world.structures.some((s) => s.kind === 'pyre');
  if (hasPyre) return 'The Signal Pyre is lit!';
  const fire = world.structures.find((s) => s.kind === 'campfire');
  if (fire && !fire.lit) return 'Your campfire went out! Press E beside it to relight it (1 wood).';
  if (fire && fire.fuel < CAMPFIRE.stokeBelow) return 'Your campfire is burning low — feed it 1 wood (E).';
  if (isNight(world)) {
    if (fire) return 'Night: stay near your campfire — wolves fear its light.';
    return 'Night: wolves are hunting! Build a campfire (1) or run.';
  }
  if (world.structures.some((s) => s.kind === 'shelter')) return 'Goal: gather 12 wood + 6 stone, build the Signal Pyre (3).';
  if (p.inv.wood >= 5 && p.inv.stone >= 2) return 'You can build a campfire (1). Shelter costs 10 wood + 5 stone (2).';
  return 'Goal: gather wood + stone, build a campfire before dark.';
}

export function startGame(world) {
  world.screen = SCREEN_PLAY;
  addMessage(world, 'Day 1 — gather wood and stone, build a campfire before dark.');
}
