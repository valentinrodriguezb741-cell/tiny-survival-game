// Emberwood — keyboard and mouse input, gathered into one frame of intent.
import { ensureAudio, setMuted, isMuted } from './audio.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, startGame, tryEat, trySleep } from './world.js';

export function createInput(canvas, world, onRestart) {
  const input = {
    up: false, down: false, left: false, right: false,
    gather: false, build: null, eat: null, sleep: false, moveTo: null,
  };
  const keys = new Set();

  function press(action) {
    if (action === 'gather') input.gather = true;
    if (action === 'build-campfire') input.build = 'campfire';
    if (action === 'build-shelter') input.build = 'shelter';
    if (action === 'build-pyre') input.build = 'pyre';
    if (action === 'eat-berry') input.eat = 'berry';
    if (action === 'eat-herb') input.eat = 'herb';
    if (action === 'eat-meat') input.eat = 'meat';
    if (action === 'sleep') input.sleep = true;
  }

  const keyMap = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    KeyE: 'gather', Space: 'gather',
    Digit1: 'build-campfire', Digit2: 'build-shelter', Digit3: 'build-pyre',
    KeyQ: 'eat-berry', KeyZ: 'eat-herb', KeyX: 'eat-meat',
  };

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    ensureAudio();
    if (event.code === 'KeyM') { setMuted(!isMuted()); return; }
    if (event.code === 'KeyP' || event.code === 'Escape') {
      if (world.screen === SCREEN_PLAY) world.paused = !world.paused;
      return;
    }
    if (event.code === 'KeyR') {
      if (world.screen === SCREEN_OVER || world.screen === SCREEN_WIN) onRestart();
      return;
    }
    if (event.code === 'Enter') {
      if (world.screen === SCREEN_TITLE) startGame(world);
      return;
    }
    if (world.screen === SCREEN_TITLE) return;
    if (world.screen !== SCREEN_PLAY || world.paused) return;
    const action = keyMap[event.code];
    if (!action) return;
    if (['up', 'down', 'left', 'right'].includes(action)) {
      keys.add(action);
      input[action] = true;
    } else press(action);
  });
  window.addEventListener('keyup', (event) => {
    const action = keyMap[event.code];
    if (action && ['up', 'down', 'left', 'right'].includes(action)) {
      keys.delete(action);
      input[action] = keys.has(action);
    }
  });

  canvas.addEventListener('pointerdown', (event) => {
    ensureAudio();
    if (world.screen === SCREEN_TITLE) { startGame(world); return; }
    if (world.screen === SCREEN_OVER || world.screen === SCREEN_WIN) return;
    if (world.screen !== SCREEN_PLAY || world.paused) return;
    const rect = canvas.getBoundingClientRect();
    const sx = (event.clientX - rect.left) * (canvas.width / rect.width);
    const sy = (event.clientY - rect.top) * (canvas.height / rect.height);
    // Convert screen point to world point through the camera.
    const p = world.player;
    const camX = Math.max(0, Math.min(2400 - 1280, p.x - 640));
    const camY = Math.max(0, Math.min(1600 - 720, p.y - 360));
    const wx = sx + camX;
    const wy = sy + camY;
    const dist = Math.hypot(wx - p.x, wy - p.y);
    if (dist < 130) {
      // Close click: gather / attack / sleep in place.
      const shelter = world.structures.find((s) => s.kind === 'shelter' && Math.hypot(s.x - p.x, s.y - p.y) < 130);
      if (shelter && world.time % 130 >= 80) trySleep(world);
      else input.gather = true;
    } else {
      input.moveTo = { x: wx, y: wy };
    }
  });
  return input;
}
