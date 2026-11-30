// Emberwood — entry point: game loop, shot mode, restart.
import { VIEW } from './config.js';
import { createWorld, startGame, step, SCREEN_OVER, SCREEN_WIN } from './world.js';
import { render } from './render.js';
import { createInput } from './input.js';
import { isShotMode, shotParams, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

let world;
let input;
let last = performance.now();
let elapsed = 0;

function newGame(seed) {
  world = createWorld(seed);
  input = createInput(canvas, world, () => {
    newGame((Math.random() * 1e9) | 0);
  });
  last = performance.now();
  elapsed = 0;
}

if (isShotMode()) {
  const { shot, seed } = shotParams();
  world = stageShot(shot, seed);
  input = createInput(canvas, world, () => {});
  // Render the staged frame once, then keep rendering (flames flicker, time frozen).
  render(ctx, world, 1.2);
  document.title = `Emberwood — shot ${shot}`;
  window.__emberwoodShot = { shot, seed, screen: world.screen, day: world.day, wolves: world.wolves.length };
} else {
  newGame((Math.random() * 1e9) | 0);
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    elapsed += dt;
    if (world.screen === 'play' && !world.paused) step(world, dt, input);
    render(ctx, world, elapsed);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// Expose for automated play-testing.
window.__emberwood = {
  get world() { return world; },
  start() { if (world.screen === 'title') startGame(world); },
  restart(seed) { newGame(seed ?? 1); },
};
