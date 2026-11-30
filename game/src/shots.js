// Deterministic screenshot scenes. Each one plays the real game forward from a fresh
// world with a scripted autopilot at a fixed 1/60 step, so the frame is what a short
// session really looks like and the same seed always gives the same frame.
//   ?shot=cover  — the golden moment (cover): early night, campfire + shelter built,
//                  pack stocked, wolves circling the firelight, player by the fire
//   ?shot=gather — late afternoon, pack full, chopping the last tree before dark
//   ?shot=build  — campfire and shelter built at dusk, inventory stocked
//   ?shot=night  — deep night, wolves circling the campfire light
import { CYCLE, DAY_SECONDS, PLAYER } from './config.js';
import { createWorld, isNight, startGame, step } from './world.js';

const STEP = 1 / 60;

function nearestNodeOf(world, kinds) {
  const p = world.player;
  let best = null;
  let bestD = Infinity;
  for (const n of world.nodes) {
    if (!kinds.includes(n.kind) || n.hp <= 0) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best;
}

function drive(world, seconds, decide) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = decide(world, i * STEP);
    step(world, STEP, input);
    if (world.screen !== 'play') break;
  }
}

// Walk toward `target` without gathering (used to set up a final chop).
function walkTo(world, target) {
  return () => {
    const p = world.player;
    if (!target) return {};
    const d = Math.hypot(target.x - p.x, target.y - p.y);
    if (d < PLAYER.interactRange - 15) return {};
    return { moveTo: { x: target.x, y: target.y } };
  };
}

// Walk toward `target` and gather when in range.
function seekAndGather(world, target) {
  return () => {
    const p = world.player;
    if (!target) return { gather: false };
    const dx = target.x - p.x;
    const dy = target.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < PLAYER.interactRange - 10) return { gather: true };
    return { moveTo: { x: target.x, y: target.y } };
  };
}

// The cover frame: one readable shot of the whole checklist — the wanderer by
// a lit campfire with the shelter beside it, a stocked pack, and wolves
// circling the firelight at early night. Plays the real game: gather the
// campfire + shelter + a full pack, then hold by the fire until the next
// nightfall + 15s, stoking the fire so it burns bright for the frame.
function stageCover(world) {
  const p = world.player;
  const dist = (t) => Math.hypot(t.x - p.x, t.y - p.y);
  const has = (k) => world.structures.some((s) => s.kind === k);
  const fire = () => world.structures.find((s) => s.kind === 'campfire');
  const shelter = () => world.structures.find((s) => s.kind === 'shelter');
  let shelterSpot = null;
  let frameTime = null;

  const decide = () => {
    if (world.screen !== 'play') return {};
    // Eat before the belly gets low.
    if (p.hunger < 50 && p.inv.berry > 0) return { eat: 'berry' };
    const f = fire();
    const night = isNight(world);
    // Night: stand by the fire, stoke it while it burns low, wait for the frame.
    if (night) {
      if (f) {
        if (f.fuel < 12 && p.inv.wood > 12) return { gather: true }; // stoke
        if (dist(f) > 80) return { moveTo: { x: f.x, y: f.y } };
        return {};
      }
      return {};
    }
    // Day: build the campfire as soon as it is affordable.
    if (!f && p.inv.wood >= 5 && p.inv.stone >= 2) return { build: 'campfire' };
    // Build the shelter a short walk from the fire so both fit in one frame.
    if (f && !has('shelter') && p.inv.wood >= 10 && p.inv.stone >= 5) {
      if (!shelterSpot) {
        // 220px from the fire: both fit in one frame, and standing by the fire
        // at night stays outside the shelter's 130px sleep radius (E must stoke,
        // not sleep, while staging the cover).
        shelterSpot = {
          x: Math.max(90, Math.min(2310, f.x + 220)),
          y: Math.max(90, Math.min(1510, f.y + 40)),
        };
      }
      if (dist(shelterSpot) > 45) return { moveTo: shelterSpot };
      return { build: 'shelter' };
    }
    // Stock the pack: 12 wood + 6 stone + a few berries, keeping 1 spare wood
    // so the fire can be stoked for the frame.
    const needWood = (f ? 0 : 5) + (has('shelter') ? 0 : 10) + 13 - p.inv.wood;
    const needStone = (f ? 0 : 2) + (has('shelter') ? 0 : 5) + 6 - p.inv.stone;
    let target = null;
    if (needWood > 0) target = nearestNodeOf(world, ['tree']);
    else if (needStone > 0) target = nearestNodeOf(world, ['rock']);
    else if (p.inv.berry < 3) target = nearestNodeOf(world, ['bush']);
    if (target) {
      if (dist(target) < PLAYER.interactRange - 10) return { gather: true };
      return { moveTo: { x: target.x, y: target.y } };
    }
    // Ready: drift back to the fire and wait for nightfall.
    if (f && dist(f) > 80) return { moveTo: { x: f.x, y: f.y } };
    return {};
  };

  // Play until the next nightfall + 15s once the camp is ready (or a 420s cap).
  let guard = 0;
  while (guard < 420 * 60 && world.screen === 'play') {
    guard += 1;
    if (frameTime === null) {
      const ready = has('campfire') && has('shelter')
        && p.inv.wood >= 12 && p.inv.stone >= 6 && p.inv.berry >= 3;
      if (ready) {
        const cycle = Math.floor(world.time / CYCLE);
        let nightStart = cycle * CYCLE + DAY_SECONDS;
        if (world.time >= nightStart) nightStart += CYCLE;
        frameTime = nightStart + 15;
      }
    }
    if (frameTime !== null && world.time >= frameTime) break;
    step(world, STEP, decide());
  }
  return world;
}

export function stageShot(name, seed) {
  const world = createWorld(seed);
  startGame(world);
  if (name === 'cover') return stageCover(world);
  if (name === 'day') {
    drive(world, 26, seekAndGather(world, nearestNodeOf(world, ['tree'])));
    return world;
  }
  if (name === 'gather') {
    // Gather smartly toward a full pack (nearest needed node each step), then
    // walk to a fresh tree and land one more chop so the "+2 Wood" floater is
    // on screen. The whole staging stays inside day 1's daylight.
    const gatherSmart = () => {
      const p = world.player;
      const d = (t) => Math.hypot(t.x - p.x, t.y - p.y);
      let target = null;
      if (p.inv.wood < 12) target = nearestNodeOf(world, ['tree']);
      else if (p.inv.stone < 6) target = nearestNodeOf(world, ['rock']);
      else if (p.inv.berry < 3) target = nearestNodeOf(world, ['bush']);
      if (!target) return {};
      if (d(target) < PLAYER.interactRange - 10) return { gather: true };
      return { moveTo: { x: target.x, y: target.y } };
    };
    drive(world, 52, gatherSmart);
    drive(world, 15, walkTo(world, nearestNodeOf(world, ['tree'])));
    drive(world, 0.6, () => ({ gather: true }));
    return world;
  }
  if (name === 'build') {
    // Gather, build a campfire and a shelter, then idle into dusk.
    drive(world, 22, seekAndGather(world, nearestNodeOf(world, ['tree'])));
    drive(world, 16, seekAndGather(world, nearestNodeOf(world, ['tree'])));
    drive(world, 12, seekAndGather(world, nearestNodeOf(world, ['rock'])));
    drive(world, 10, seekAndGather(world, nearestNodeOf(world, ['bush'])));
    step(world, STEP, { build: 'campfire' });
    drive(world, 6, seekAndGather(world, nearestNodeOf(world, ['tree'])));
    drive(world, 6, seekAndGather(world, nearestNodeOf(world, ['rock'])));
    step(world, STEP, { build: 'shelter' });
    // Idle until dusk (day fraction ~0.9), staying by the fire.
    drive(world, 6, () => ({}));
    return world;
  }
  if (name === 'night') {
    // Same as build, then fast-forward to deep night with wolves out.
    drive(world, 26, seekAndGather(world, nearestNodeOf(world, ['tree'])));
    drive(world, 20, seekAndGather(world, nearestNodeOf(world, ['tree'])));
    drive(world, 14, seekAndGather(world, nearestNodeOf(world, ['rock'])));
    step(world, STEP, { build: 'campfire' });
    // Stay by the fire: the wolves will not enter its light.
    drive(world, 4, () => ({}));
    // Step time forward to night + 20s; wolves spawn on nightfall by the real rules.
    const target = DAY_SECONDS + 20;
    while (world.time < target && world.screen === 'play') {
      step(world, STEP, {});
    }
    // Let the wolves close in for a dramatic frame.
    drive(world, 6, () => ({}));
    return world;
  }
  // Unknown name: title screen is not a shot; default to day.
  return stageShot('day', seed);
}

export function isShotMode() {
  const params = new URLSearchParams(window.location.search);
  return params.get('shot');
}

export function shotParams() {
  const params = new URLSearchParams(window.location.search);
  return { shot: params.get('shot') || 'day', seed: Number(params.get('seed') || 1) };
}

export { isNight };
