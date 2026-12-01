// Emberwood — deterministic screenshot staging.
//
// With ?shot=<name>&seed=<n> in the URL the game does not start normally:
// it builds a fresh seeded world and arranges one composed scene — the
// cover, a gather, a build, or a night — then renders that single frame.
// The shots are real renders of the game's own code: the scene is set up by
// placing the player, structures, wolves and inventory, and the normal
// renderer draws it.
import { createWorld, startGame } from './world.js';

function queryParams() {
  if (typeof window === 'undefined' || !window.location) return null;
  return new URLSearchParams(window.location.search);
}

export function isShotMode() {
  const params = queryParams();
  return !!params && params.has('shot');
}

export function shotParams() {
  const params = queryParams();
  const shot = (params && params.get('shot')) || 'cover';
  const seed = Number((params && params.get('seed')) || 1) || 1;
  return { shot, seed };
}

function addCampfire(world, x, y, fuel) {
  const fire = { kind: 'campfire', x, y, fuel: fuel || 60, lit: true };
  world.structures.push(fire);
  return fire;
}

function addShelter(world, x, y) {
  const shelter = { kind: 'shelter', x, y };
  world.structures.push(shelter);
  return shelter;
}

// Wolves circling a fire at a fixed distance, facing it — the threat the
// night shots are built around.
function circleWolves(world, cx, cy, count, radius) {
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2 + 0.5;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius * 0.8;
    world.wolves.push({
      x,
      y,
      hp: 30,
      maxHp: 30,
      radius: 15,
      speed: 152,
      biteCooldown: 0,
      flash: 0,
      angle: Math.atan2(cy - y, cx - x),
      walkPhase: i * 1.7,
      orbitDir: i % 2 === 0 ? 1 : -1,
    });
  }
}

function stageCover(world) {
  world.time = 84;
  const p = world.player;
  p.inv = { wood: 12, stone: 7, berry: 3, herb: 2, meat: 0 };
  const fire = addCampfire(world, p.x + 95, p.y + 35, 60);
  addShelter(world, p.x - 125, p.y + 65);
  circleWolves(world, fire.x, fire.y, 3, 285);
}

function stageGather(world) {
  world.time = 30;
  const p = world.player;
  let pine = null;
  let bestD = Infinity;
  for (const n of world.nodes) {
    if (n.kind !== 'tree' || n.hp <= 0) continue;
    if (n.treeKind !== 'pine' && pine) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (n.treeKind === 'pine' && d < bestD) {
      pine = n;
      bestD = d;
    } else if (!pine && d < bestD) {
      pine = n;
      bestD = d;
    }
  }
  if (pine) {
    p.x = pine.x - 72;
    p.y = pine.y + 26;
    p.facing = Math.atan2(pine.y - p.y, pine.x - p.x);
    p.swing = 0.2;
    pine.hp = 2;
    pine.flash = 0.5;
    world.floaters.push({ x: pine.x, y: pine.y - 44, text: '+2 Wood', color: '#ffd9a0', life: 1.1, maxLife: 1.1 });
  }
  p.inv = { wood: 16, stone: 6, berry: 3, herb: 0, meat: 0 };
}

function stageBuild(world) {
  world.time = 74;
  const p = world.player;
  p.inv = { wood: 3, stone: 5, berry: 3, herb: 0, meat: 0 };
  addCampfire(world, p.x + 90, p.y + 30, 70);
  addShelter(world, p.x - 120, p.y + 60);
}

function stageNight(world) {
  world.time = 115;
  const p = world.player;
  p.inv = { wood: 8, stone: 4, berry: 2, herb: 1, meat: 0 };
  const fire = addCampfire(world, p.x + 85, p.y + 30, 55);
  circleWolves(world, fire.x, fire.y, 3, 265);
}

function stageDay(world) {
  world.time = 30;
  const p = world.player;
  p.inv = { wood: 4, stone: 2, berry: 1, herb: 0, meat: 0 };
}

export function stageShot(shot, seed) {
  const world = createWorld(seed);
  startGame(world);
  world.day = 1;
  if (shot === 'cover') stageCover(world);
  else if (shot === 'gather') stageGather(world);
  else if (shot === 'build') stageBuild(world);
  else if (shot === 'night') stageNight(world);
  else stageDay(world);
  return world;
}
