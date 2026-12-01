// Emberwood — canvas rendering: the forest, its creatures and structures,
// night lighting with lantern and firelight, the HUD, and the title and
// end screens. All art is drawn in code; nothing is loaded from the network.
import { VIEW, WORLD, DAY_SECONDS, CYCLE, PLAYER, CAMPFIRE } from './config.js';
import { SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER, SCREEN_WIN, isNight } from './world.js';

let lightCanvas = null;

function getLightCanvas() {
  if (!lightCanvas && typeof document !== 'undefined') {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VIEW.width;
    lightCanvas.height = VIEW.height;
  }
  return lightCanvas;
}

// The camera follows the player, clamped to the forest edge — the same
// framing the mouse controls use to turn a click into a world point.
function cameraFor(world) {
  const p = world.player;
  let x = Math.max(0, Math.min(WORLD.width - VIEW.width, p.x - VIEW.width / 2));
  let y = Math.max(0, Math.min(WORLD.height - VIEW.height, p.y - VIEW.height / 2));
  if (world.shake > 0) {
    x += (Math.random() - 0.5) * world.shake;
    y += (Math.random() - 0.5) * world.shake;
  }
  return { x, y };
}

// 0 in full daylight, rising to 0.55 in the deep night, with dawn and dusk
// ramping across ten seconds either side of the change.
function nightDepth(world) {
  const ct = world.time % CYCLE;
  if (ct < DAY_SECONDS - 10) return 0;
  if (ct < DAY_SECONDS) return ((ct - (DAY_SECONDS - 10)) / 10) * 0.55;
  if (ct < CYCLE - 10) return 0.55;
  return ((CYCLE - ct) / 10) * 0.55;
}

function isDuskOrDawn(world) {
  const ct = world.time % CYCLE;
  return (ct >= DAY_SECONDS - 10 && ct < DAY_SECONDS) || ct >= CYCLE - 10;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

function drawGround(ctx, cam, world, t) {
  ctx.fillStyle = '#4d7a3d';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const tile = 160;
  const x0 = Math.floor(cam.x / tile) * tile;
  const y0 = Math.floor(cam.y / tile) * tile;
  for (let tx = x0; tx < cam.x + VIEW.width + tile; tx += tile) {
    for (let ty = y0; ty < cam.y + VIEW.height + tile; ty += tile) {
      const h = Math.abs(Math.sin(tx * 12.9898 + ty * 78.233) * 43758.5453) % 1;
      if (h > 0.45) {
        ctx.fillStyle = h > 0.75 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.045)';
        ctx.fillRect(tx - cam.x, ty - cam.y, tile, tile);
      }
    }
  }
  for (const d of world.decor) {
    const sx = d.x - cam.x;
    const sy = d.y - cam.y;
    if (sx < -20 || sx > VIEW.width + 20 || sy < -20 || sy > VIEW.height + 20) continue;
    if (d.kind === 'tuft') {
      ctx.strokeStyle = 'rgba(30,70,25,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx - 4, sy);
      ctx.lineTo(sx - 6, sy - 8 - (d.seed * 4));
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy - 10 - (d.seed * 4));
      ctx.moveTo(sx + 4, sy);
      ctx.lineTo(sx + 6, sy - 8 - (d.seed * 4));
      ctx.stroke();
    } else {
      const petal = d.seed > 0.66 ? '#e8e8f2' : d.seed > 0.33 ? '#e6a8c8' : '#f2d06b';
      ctx.fillStyle = petal;
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(sx + Math.cos(a) * 3, sy + Math.sin(a) * 3, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f2c14e';
      ctx.beginPath();
      ctx.arc(sx, sy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPond(ctx, cam, world, t) {
  const pond = world.pond;
  const sx = pond.x - cam.x;
  const sy = pond.y - cam.y;
  ctx.fillStyle = '#3f7d8c';
  ellipse(ctx, sx, sy, pond.rx, pond.ry);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ellipse(ctx, sx - pond.rx * 0.25, sy - pond.ry * 0.3, pond.rx * 0.55, pond.ry * 0.4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,60,40,0.55)';
  ctx.lineWidth = 3;
  ellipse(ctx, sx, sy, pond.rx, pond.ry);
  ctx.stroke();
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2 + 0.4;
    const lx = sx + Math.cos(a) * pond.rx * 0.82;
    const ly = sy + Math.sin(a) * pond.ry * 0.82;
    ctx.fillStyle = '#5da24a';
    ellipse(ctx, lx, ly, 12, 7);
    ctx.fill();
  }
  ctx.strokeStyle = '#4a7c3a';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i += 1) {
    const rx = sx - pond.rx + 30 + i * 46;
    const sway = Math.sin(t * 1.4 + i * 1.7) * 3;
    ctx.beginPath();
    ctx.moveTo(rx, sy + pond.ry * 0.55);
    ctx.lineTo(rx + sway, sy + pond.ry * 0.55 - 26);
    ctx.stroke();
  }
}

function drawShadow(ctx, x, y, rx) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ellipse(ctx, x, y, rx, rx * 0.36);
  ctx.fill();
}

function drawTree(ctx, n, sx, sy, t) {
  drawShadow(ctx, sx, sy + 12, 26);
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(sx - 5, sy - 26, 10, 30);
  const sway = Math.sin(t * 0.9 + n.seed * 9) * 2;
  if (n.treeKind === 'pine') {
    const greens = ['#2d5a34', '#356b3d', '#3f7a46'];
    for (let i = 0; i < 3; i += 1) {
      const w = 44 - i * 10;
      const y = sy - 18 - i * 20;
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.moveTo(sx - w / 2 + sway, y + 16);
      ctx.lineTo(sx + sway, y - 18);
      ctx.lineTo(sx + w / 2 + sway, y + 16);
      ctx.closePath();
      ctx.fill();
    }
  } else if (n.treeKind === 'autumn') {
    const cols = ['#c96a2e', '#d98a3d', '#b8542e'];
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = cols[i];
      ctx.beginPath();
      ctx.arc(sx - 16 + i * 16 + sway, sy - 34 - (i % 2) * 10, 17, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const cols = ['#4a7c3a', '#5a8f47', '#3f6e33'];
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = cols[i];
      ctx.beginPath();
      ctx.arc(sx - 18 + i * 18 + sway, sy - 36 - (i % 2) * 12, 19, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (n.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.7, n.flash * 2.4)})`;
    ellipse(ctx, sx + sway, sy - 30, 26, 34);
    ctx.fill();
  }
}

function drawRock(ctx, n, sx, sy) {
  drawShadow(ctx, sx, sy + 8, 22);
  ctx.fillStyle = '#8a8f96';
  ctx.beginPath();
  const j = n.seed * 10;
  ctx.moveTo(sx - 20, sy + 8);
  ctx.lineTo(sx - 14 - j * 0.4, sy - 12);
  ctx.lineTo(sx + 2, sy - 18 - j * 0.3);
  ctx.lineTo(sx + 18, sy - 8);
  ctx.lineTo(sx + 16, sy + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.moveTo(sx - 14 - j * 0.4, sy - 12);
  ctx.lineTo(sx + 2, sy - 18 - j * 0.3);
  ctx.lineTo(sx + 8, sy - 4);
  ctx.lineTo(sx - 6, sy - 2);
  ctx.closePath();
  ctx.fill();
  if (n.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.7, n.flash * 2.4)})`;
    ellipse(ctx, sx, sy - 4, 20, 14);
    ctx.fill();
  }
}

function drawBush(ctx, n, sx, sy) {
  drawShadow(ctx, sx, sy + 6, 18);
  if (n.hp > 0) {
    ctx.fillStyle = '#3d6e33';
    ctx.beginPath();
    ctx.arc(sx - 10, sy - 6, 12, 0, Math.PI * 2);
    ctx.arc(sx + 10, sy - 6, 12, 0, Math.PI * 2);
    ctx.arc(sx, sy - 14, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e5484d';
    for (let i = 0; i < 5; i += 1) {
      const a = n.seed * 6 + i * 1.9;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(a) * 11, sy - 8 + Math.sin(a) * 7, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = '#5a4632';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(sx + i * 6, sy + 4);
      ctx.lineTo(sx + i * 10, sy - 12);
      ctx.stroke();
    }
  }
}

function drawHerb(ctx, n, sx, sy) {
  ctx.strokeStyle = '#3d6e33';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx, sy - 12);
  ctx.stroke();
  if (n.hp > 0) {
    const petal = n.seed > 0.5 ? '#c98ae6' : '#f2f2f2';
    ctx.fillStyle = petal;
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + n.seed;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(a) * 4, sy - 14 + Math.sin(a) * 4, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.arc(sx, sy - 14, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawNode(ctx, n, cam, t) {
  const sx = n.x - cam.x;
  const sy = n.y - cam.y;
  if (sx < -70 || sx > VIEW.width + 70 || sy < -90 || sy > VIEW.height + 70) return;
  if (n.kind === 'tree') drawTree(ctx, n, sx, sy, t);
  else if (n.kind === 'rock') drawRock(ctx, n, sx, sy);
  else if (n.kind === 'bush') drawBush(ctx, n, sx, sy);
  else if (n.kind === 'herb') drawHerb(ctx, n, sx, sy);
}

function drawFlame(ctx, x, y, size, t, phase) {
  const flick = 1 + Math.sin(t * 13 + phase) * 0.12 + Math.sin(t * 29 + phase * 2) * 0.06;
  const layers = [
    { c: '#ffdd55', s: 0.45 },
    { c: '#ff9a2e', s: 0.75 },
    { c: '#e5484d', s: 1 },
  ];
  for (const layer of layers) {
    ctx.fillStyle = layer.c;
    const s = size * layer.s * flick;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.55, y);
    ctx.quadraticCurveTo(x - s * 0.5, y - s * 1.1, x, y - s * 1.5);
    ctx.quadraticCurveTo(x + s * 0.5, y - s * 1.1, x + s * 0.55, y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawStructure(ctx, s, cam, t) {
  const sx = s.x - cam.x;
  const sy = s.y - cam.y;
  if (sx < -160 || sx > VIEW.width + 160 || sy < -160 || sy > VIEW.height + 160) return;
  if (s.kind === 'campfire') {
    drawShadow(ctx, sx, sy + 8, 30);
    ctx.fillStyle = '#7d838c';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(a) * 22, sy + Math.sin(a) * 12 + 4, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(sx - 14, sy + 6);
    ctx.lineTo(sx + 14, sy - 2);
    ctx.moveTo(sx + 14, sy + 6);
    ctx.lineTo(sx - 14, sy - 2);
    ctx.stroke();
    if (s.lit) drawFlame(ctx, sx, sy - 2, 20, t, s.x * 0.01);
    else {
      ctx.strokeStyle = 'rgba(200,200,200,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 6);
      ctx.quadraticCurveTo(sx + 6, sy - 26, sx - 2, sy - 40);
      ctx.stroke();
    }
  } else if (s.kind === 'shelter') {
    drawShadow(ctx, sx, sy + 8, 34);
    ctx.fillStyle = '#a9804f';
    ctx.beginPath();
    ctx.moveTo(sx - 34, sy + 10);
    ctx.lineTo(sx, sy - 34);
    ctx.lineTo(sx + 34, sy + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7d5a33';
    ctx.beginPath();
    ctx.moveTo(sx - 12, sy + 10);
    ctx.lineTo(sx, sy - 14);
    ctx.lineTo(sx + 12, sy + 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5a4632';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 34);
    ctx.lineTo(sx, sy - 44);
    ctx.stroke();
  } else if (s.kind === 'pyre') {
    drawShadow(ctx, sx, sy + 10, 40);
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 7;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(sx + i * 10, sy + 12);
      ctx.lineTo(sx - i * 4, sy - 34);
      ctx.stroke();
    }
    drawFlame(ctx, sx, sy - 30, 30, t, s.x * 0.013);
  }
}

function drawPlayer(ctx, world, cam, t) {
  const p = world.player;
  const sx = p.x - cam.x;
  const sy = p.y - cam.y;
  const bob = p.moving ? Math.sin(t * 11) * 1.6 : 0;
  drawShadow(ctx, sx, sy + 14, 15);
  const fx = Math.cos(p.facing);
  const fy = Math.sin(p.facing);
  ctx.fillStyle = '#2e6b5e';
  ctx.beginPath();
  ctx.moveTo(sx - 13, sy + 12 + bob);
  ctx.quadraticCurveTo(sx - 15, sy - 8 + bob, sx, sy - 12 + bob);
  ctx.quadraticCurveTo(sx + 15, sy - 8 + bob, sx + 13, sy + 12 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#245548';
  ctx.beginPath();
  ctx.arc(sx + fx * 2, sy - 14 + bob, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a1a22';
  ctx.beginPath();
  ctx.arc(sx + fx * 4, sy - 13 + bob, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2e6c9';
  ctx.beginPath();
  ctx.arc(sx + fx * 5 - 2.4, sy - 14 + bob, 1.2, 0, Math.PI * 2);
  ctx.arc(sx + fx * 5 + 2.4, sy - 14 + bob, 1.2, 0, Math.PI * 2);
  ctx.fill();
  const swing = p.swing > 0 ? Math.sin((p.swing / 0.25) * Math.PI) * 1.2 : 0;
  const ax = sx + fx * 14;
  const ay = sy + 2 + bob - swing * 8;
  const aAng = p.facing + (p.swing > 0 ? -0.9 + (0.25 - p.swing) * 6 : 0.5);
  ctx.strokeStyle = '#7a5a34';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sx + fx * 8, sy + 4 + bob);
  ctx.lineTo(ax + Math.cos(aAng) * 14, ay + Math.sin(aAng) * 14);
  ctx.stroke();
  ctx.fillStyle = '#b9c0c9';
  ctx.beginPath();
  ctx.arc(ax + Math.cos(aAng) * 16, ay + Math.sin(aAng) * 16, 6, 0, Math.PI * 2);
  ctx.fill();
}

function drawWolf(ctx, w, cam, t) {
  const sx = w.x - cam.x;
  const sy = w.y - cam.y;
  if (sx < -60 || sx > VIEW.width + 60 || sy < -60 || sy > VIEW.height + 60) return;
  const legSwing = Math.sin(w.walkPhase) * 4;
  drawShadow(ctx, sx, sy + 12, 18);
  ctx.fillStyle = '#3a3f4a';
  ellipse(ctx, sx, sy, 20, 12);
  ctx.fill();
  const hx = sx + Math.cos(w.angle) * 20;
  const hy = sy + Math.sin(w.angle) * 12;
  ctx.fillStyle = '#33373f';
  ctx.beginPath();
  ctx.moveTo(hx - 6, hy - 6);
  ctx.lineTo(hx - 9, hy - 16);
  ctx.lineTo(hx - 1, hy - 9);
  ctx.moveTo(hx + 6, hy - 6);
  ctx.lineTo(hx + 9, hy - 16);
  ctx.lineTo(hx + 1, hy - 9);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hx, hy, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c3038';
  ctx.beginPath();
  ctx.ellipse(hx + Math.cos(w.angle) * 8, hy + Math.sin(w.angle) * 5, 6, 4.4, w.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#33373f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sx - Math.cos(w.angle) * 18, sy - Math.sin(w.angle) * 10);
  ctx.lineTo(sx - Math.cos(w.angle) * 30, sy - Math.sin(w.angle) * 10 - 6 + legSwing * 0.4);
  ctx.stroke();
  ctx.fillStyle = '#ff3b30';
  ctx.shadowColor = '#ff3b30';
  ctx.shadowBlur = 6;
  const ex = Math.cos(w.angle);
  const ey = Math.sin(w.angle);
  ctx.beginPath();
  ctx.arc(hx + ex * 4 - ey * 3.4, hy + ey * 4 + ex * 3.4, 1.8, 0, Math.PI * 2);
  ctx.arc(hx + ex * 4 + ey * 3.4, hy + ey * 4 - ex * 3.4, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  if (w.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.7, w.flash * 2.4)})`;
    ellipse(ctx, sx, sy, 20, 12);
    ctx.fill();
  }
}

function drawFloaters(ctx, world, cam) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px system-ui, sans-serif';
  for (const f of world.floaters) {
    const a = Math.max(0, f.life / f.maxLife);
    ctx.globalAlpha = a;
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
  }
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, world, t) {
  const depth = nightDepth(world);
  if (depth > 0.15) {
    ctx.fillStyle = '#ffe27a';
    for (let i = 0; i < 26; i += 1) {
      const px = (i * 173.3 + Math.sin(t * 0.7 + i * 2.1) * 26 + 1280) % 1280;
      const py = (i * 97.7 + Math.cos(t * 0.5 + i * 1.3) * 20 + 720) % 720;
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 2.4 + i * 1.9);
      ctx.beginPath();
      ctx.arc(px, py, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 18; i += 1) {
      const px = (i * 211.7 + t * 9 + 1280) % 1280;
      const py = (i * 131.3 + Math.sin(t * 0.6 + i) * 14 + 720) % 720;
      ctx.beginPath();
      ctx.arc(px, py, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// The night itself: a dark wash over the world with holes of warm light
// around the wanderer's lantern and every lit fire.
function drawLighting(ctx, world, cam, t) {
  const depth = nightDepth(world);
  const lc = getLightCanvas();
  if (!lc) return;
  const lctx = lc.getContext('2d');
  if (depth > 0.01) {
    lctx.clearRect(0, 0, VIEW.width, VIEW.height);
    lctx.fillStyle = `rgba(7,11,34,${depth})`;
    lctx.fillRect(0, 0, VIEW.width, VIEW.height);
    lctx.globalCompositeOperation = 'destination-out';
    const holes = [];
    holes.push({ x: world.player.x - cam.x, y: world.player.y - cam.y, r: 200 });
    for (const s of world.structures) {
      if (s.kind === 'campfire' && s.lit) holes.push({ x: s.x - cam.x, y: s.y - cam.y, r: CAMPFIRE.lightRadius + 30 });
      if (s.kind === 'pyre' && s.lit) holes.push({ x: s.x - cam.x, y: s.y - cam.y, r: 340 });
    }
    for (const h of holes) {
      const g = lctx.createRadialGradient(h.x, h.y, h.r * 0.25, h.x, h.y, h.r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      lctx.fill();
    }
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lc, 0, 0);
  }
  if (isDuskOrDawn(world)) {
    ctx.fillStyle = 'rgba(255,140,60,0.10)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

function drawBar(ctx, x, y, w, h, frac, color, label, valueText) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, h, 7);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x + 3, y + 3, Math.max(0, (w - 6) * Math.max(0, Math.min(1, frac))), h - 6, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 7);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 8, y + h / 2 + 5);
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w - 8, y + h / 2 + 5);
}

function drawDial(ctx, world) {
  const cx = VIEW.width - 52;
  const cy = 52;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.stroke();
  const ct = world.time % CYCLE;
  const prog = ct / CYCLE;
  const ang = -Math.PI / 2 + prog * Math.PI * 2;
  const night = isNight(world);
  const ix = cx + Math.cos(ang) * 20;
  const iy = cy + Math.sin(ang) * 20;
  ctx.fillStyle = night ? '#e8e8f2' : '#ffd94d';
  ctx.beginPath();
  ctx.arc(ix, iy, 9, 0, Math.PI * 2);
  ctx.fill();
  if (night) {
    ctx.fillStyle = 'rgba(7,11,34,0.85)';
    ctx.beginPath();
    ctx.arc(ix + 4, iy - 3, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Day ${world.day}`, cx, cy + 52);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = night ? '#cfe0ff' : '#ffe9a8';
  ctx.fillText(night ? 'Night' : 'Daylight', cx, cy + 70);
}

// What the E key would do right now, so the player never has to guess.
function promptFor(world) {
  const p = world.player;
  if (world.screen !== SCREEN_PLAY || world.paused) return null;
  if (isNight(world)) {
    const shelter = world.structures.find((s) => s.kind === 'shelter' && Math.hypot(s.x - p.x, s.y - p.y) < 130);
    if (shelter) return '[E] Sleep until dawn  (−25 food, +10 health)';
  }
  const fire = world.structures.find((s) => s.kind === 'campfire' && Math.hypot(s.x - p.x, s.y - p.y) < PLAYER.interactRange);
  if (fire && (!fire.lit || fire.fuel < CAMPFIRE.lowFuel) && p.inv.wood > 0) {
    return fire.lit ? '[E] Feed the fire  (1 wood, +45s)' : '[E] Relight the fire  (1 wood)';
  }
  if (fire && fire.lit && fire.fuel < CAMPFIRE.lowFuel) return 'The fire is burning low!';
  if (p.hunger < 25) return 'You are starving — eat berries (Q) or meat (X)!';
  return null;
}

function drawHUD(ctx, world, t) {
  const p = world.player;
  drawBar(ctx, 16, 16, 210, 22, p.hp / PLAYER.maxHp, '#d94f3d', '♥ HP', `${Math.ceil(p.hp)}`);
  drawBar(ctx, 16, 44, 210, 22, p.hunger / PLAYER.maxHunger, '#e8912d', '🍗 Food', `${Math.ceil(p.hunger)}`);
  drawDial(ctx, world);
  if (world.wolves.length > 0) {
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 5);
    ctx.fillStyle = '#ff3b30';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`⚠ ${world.wolves.length} ${world.wolves.length === 1 ? 'wolf' : 'wolves'} nearby!`, VIEW.width / 2, 34);
    ctx.globalAlpha = 1;
  }
  const slots = [
    ['Wood', p.inv.wood],
    ['Stone', p.inv.stone],
    ['Berry', p.inv.berry],
    ['Herb', p.inv.herb],
    ['Meat', p.inv.meat],
  ];
  const slotW = 92;
  const totalW = slots.length * slotW + (slots.length - 1) * 8;
  let x = (VIEW.width - totalW) / 2;
  const y = VIEW.height - 58;
  for (const [label, count] of slots) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x, y, slotW, 44, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, slotW, 44, 8);
    ctx.stroke();
    ctx.fillStyle = '#cfe0c0';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label.toUpperCase(), x + slotW / 2, y + 17);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(String(count), x + slotW / 2, y + 37);
    x += slotW + 8;
  }
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('1 Campfire (5 wood, 2 stone)    2 Shelter (10 wood, 5 stone)    3 Signal Pyre (12 wood, 6 stone)', VIEW.width / 2, VIEW.height - 66);
  const prompt = promptFor(world);
  if (prompt) {
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(prompt, VIEW.width / 2, VIEW.height - 88);
  }
  if (world.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused', VIEW.width / 2, VIEW.height / 2 - 8);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Press P to resume', VIEW.width / 2, VIEW.height / 2 + 24);
  }
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(6,14,8,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('EMBERWOOD', VIEW.width / 2, 210);
  ctx.fillStyle = '#fff';
  ctx.font = 'italic 24px Georgia, serif';
  ctx.fillText('Survive Three Nights', VIEW.width / 2, 252);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#d8e8d0';
  ctx.fillText('Lost in the forest. Gather by day, build a fire, and light the Signal Pyre', VIEW.width / 2, 310);
  ctx.fillText('before the wolves — and the hunger — find you first.', VIEW.width / 2, 336);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press Enter to begin', VIEW.width / 2, 410);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#cfe0c0';
  ctx.fillText('WASD move · E gather / chop / build · 1 campfire · 2 shelter · 3 Signal Pyre', VIEW.width / 2, 462);
  ctx.fillText('Q eat a berry · Z herb · X meat · P pause · M mute', VIEW.width / 2, 488);
}

function drawEnd(ctx, world, won) {
  ctx.fillStyle = won ? 'rgba(10,26,14,0.78)' : 'rgba(20,8,8,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffe9a8' : '#ff8f8f';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText(won ? 'Rescued!' : 'The forest claims you', VIEW.width / 2, 220);
  ctx.fillStyle = '#fff';
  ctx.font = '20px Georgia, serif';
  ctx.fillText(
    won
      ? 'The Signal Pyre burns bright — the rescue boat answers your fire.'
      : 'Your health reached zero in the Emberwood.',
    VIEW.width / 2,
    264,
  );
  const p = world.player;
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#d8e8d0';
  ctx.fillText(`Days survived: ${world.day}    ·    Resources gathered: ${p.gathered}    ·    Wolves slain: ${p.kills}    ·    Structures built: ${world.structures.length}`, VIEW.width / 2, 330);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('Press R to play again', VIEW.width / 2, 400);
}

export function render(ctx, world, t) {
  const cam = cameraFor(world);
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawGround(ctx, cam, world, t);
  drawPond(ctx, cam, world, t);
  const drawables = [];
  for (const n of world.nodes) {
    if (n.hp > 0) drawables.push({ y: n.y, draw: () => drawNode(ctx, n, cam, t) });
  }
  for (const s of world.structures) {
    drawables.push({ y: s.y, draw: () => drawStructure(ctx, s, cam, t) });
  }
  for (const w of world.wolves) {
    drawables.push({ y: w.y, draw: () => drawWolf(ctx, w, cam, t) });
  }
  drawables.push({ y: world.player.y, draw: () => drawPlayer(ctx, world, cam, t) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  drawFloaters(ctx, world, cam);
  drawParticles(ctx, world, t);
  drawLighting(ctx, world, cam, t);
  if (world.screen === SCREEN_TITLE) drawTitle(ctx, world);
  else if (world.screen === SCREEN_WIN) drawEnd(ctx, world, true);
  else if (world.screen === SCREEN_OVER) drawEnd(ctx, world, false);
  else if (world.screen === SCREEN_PLAY) drawHUD(ctx, world, t);
}
