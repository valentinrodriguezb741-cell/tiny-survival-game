// Emberwood — canvas rendering: world, entities, night lighting, HUD, screens.
import { CAMPFIRE, COSTS, CYCLE, DAY_SECONDS, PLAYER, VIEW, WOLF, WORLD } from './config.js';
import { cycleTime, dayProgress, isNight, nightProgress, objectiveText, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 6);
  ctx.fill();
  ctx.fillStyle = '#2a2118';
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0) {
    roundRect(ctx, x, y, Math.max(6, w * Math.max(0, Math.min(1, frac))), h, 4);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 0.5);
  if (text) {
    ctx.textAlign = 'right';
    ctx.fillText(text, x + w - 6, y + h / 2 + 0.5);
  }
}

function drawTree(ctx, n, t) {
  const sway = Math.sin(t * 0.9 + n.sway) * 2;
  const s = n.size || 1;
  ctx.save();
  ctx.translate(n.x, n.y);
  ctx.scale(s, s);
  ctx.fillStyle = '#5d3f24';
  ctx.fillRect(-4, -6, 8, 22);
  if (n.variant === 1) {
    // Pine: stacked triangles, darker green.
    ctx.fillStyle = n.hp <= 0 ? '#8a7a5a' : '#256b2e';
    for (let i = 0; i < 3; i += 1) {
      const w = 26 - i * 7;
      const y = -6 - i * 16;
      ctx.beginPath();
      ctx.moveTo(-w, y);
      ctx.lineTo(0, y - 22);
      ctx.lineTo(w, y);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // Oak (variant 0) or autumn tree (variant 2): round canopy.
    ctx.fillStyle = n.hp <= 0 ? '#8a7a5a' : (n.variant === 2 ? '#b5722e' : '#2f7a33');
    ctx.beginPath();
    ctx.arc(sway, -26, 22, 0, Math.PI * 2);
    ctx.arc(-12 + sway, -12, 15, 0, Math.PI * 2);
    ctx.arc(13 + sway, -12, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = n.variant === 2 ? 'rgba(255,220,120,0.25)' : 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(-8 + sway, -32, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  // Axe-hit flash: a white blink on the canopy the instant a chop lands.
  if (n.flash > 0) {
    ctx.globalAlpha = Math.min(0.7, n.flash * 4);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(sway, -22, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (n.hp > 0 && n.hp < n.maxHp) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${n.hp}/3`, n.x, n.y - 52 * s);
  }
}

function drawRock(ctx, n) {
  const s = n.size || 1;
  ctx.save();
  ctx.translate(n.x, n.y);
  ctx.scale(s, s);
  ctx.rotate((n.variant || 0) * 0.5 - 0.5);
  ctx.fillStyle = '#8d8d94';
  ctx.beginPath();
  ctx.moveTo(-20, 8);
  ctx.lineTo(-12, -14);
  ctx.lineTo(6, -18);
  ctx.lineTo(20, 4);
  ctx.lineTo(10, 12);
  ctx.lineTo(-14, 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a9a9b0';
  ctx.beginPath();
  ctx.moveTo(-12, -14);
  ctx.lineTo(6, -18);
  ctx.lineTo(2, -4);
  ctx.lineTo(-8, -4);
  ctx.closePath();
  ctx.fill();
  if (n.flash > 0) {
    ctx.globalAlpha = Math.min(0.7, n.flash * 4);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, -4, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (n.hp > 0 && n.hp < n.maxHp) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${n.hp}/3`, n.x, n.y - 26 * s);
  }
}

function drawBush(ctx, n, t) {
  const sway = Math.sin(t * 1.2 + n.sway) * 1.5;
  ctx.fillStyle = '#2e6b2f';
  ctx.beginPath();
  ctx.arc(n.x - 10 + sway, n.y, 13, 0, Math.PI * 2);
  ctx.arc(n.x + 10 + sway, n.y, 13, 0, Math.PI * 2);
  ctx.arc(n.x + sway, n.y - 9, 14, 0, Math.PI * 2);
  ctx.fill();
  if (n.hp > 0) {
    ctx.fillStyle = '#e05252';
    for (const [dx, dy] of [[-8, -4], [6, -8], [10, 2], [-2, 4]]) {
      ctx.beginPath();
      ctx.arc(n.x + dx + sway, n.y + dy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (n.flash > 0) {
    ctx.globalAlpha = Math.min(0.7, n.flash * 4);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(n.x, n.y - 4, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawHerb(ctx, n, t) {
  const sway = Math.sin(t * 1.4 + n.sway) * 2;
  ctx.strokeStyle = '#3f8f43';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(n.x, n.y);
  ctx.lineTo(n.x + sway, n.y - 16);
  ctx.stroke();
  if (n.hp > 0) {
    ctx.fillStyle = '#c98bf0';
    for (const a of [0, 1.26, 2.51, 3.77, 5.03]) {
      ctx.beginPath();
      ctx.arc(n.x + sway + Math.cos(a) * 5, n.y - 18 + Math.sin(a) * 5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath();
    ctx.arc(n.x + sway, n.y - 18, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (n.flash > 0) {
    ctx.globalAlpha = Math.min(0.7, n.flash * 4);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(n.x, n.y - 12, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawFlame(ctx, x, y, t, scale) {
  const f = 1 + Math.sin(t * 9 + x) * 0.12;
  ctx.fillStyle = '#ff7b2f';
  ctx.beginPath();
  ctx.moveTo(x - 13 * scale * f, y);
  ctx.quadraticCurveTo(x - 10 * scale, y - 26 * scale * f, x, y - 34 * scale * f);
  ctx.quadraticCurveTo(x + 10 * scale, y - 26 * scale * f, x + 13 * scale * f, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd97a';
  ctx.beginPath();
  ctx.moveTo(x - 7 * scale, y);
  ctx.quadraticCurveTo(x - 5 * scale, y - 14 * scale * f, x, y - 20 * scale * f);
  ctx.quadraticCurveTo(x + 5 * scale, y - 14 * scale * f, x + 7 * scale, y);
  ctx.closePath();
  ctx.fill();
}

function drawStructure(ctx, s, t) {
  if (s.kind === 'campfire') {
    ctx.fillStyle = '#6e6e76';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(s.x + Math.cos(a) * 16, s.y + Math.sin(a) * 10, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#4a3220';
    ctx.fillRect(s.x - 14, s.y - 2, 28, 5);
    ctx.fillRect(s.x - 14, s.y + 2, 28, 5);
    if (s.lit) {
      drawFlame(ctx, s.x, s.y - 4, t, 1);
      // Fuel bar: how much light is left before the fire needs wood.
      const frac = Math.max(0, Math.min(1, (s.fuel || 0) / CAMPFIRE.fuelMax));
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(s.x - 18, s.y - 52, 36, 6);
      ctx.fillStyle = frac < 0.2 ? '#ff5b4d' : '#ffb347';
      ctx.fillRect(s.x - 17, s.y - 51, 34 * frac, 4);
    } else {
      // Burnt-out fire: cold logs, a wisp of smoke, no light.
      ctx.fillStyle = '#3a3a40';
      ctx.beginPath();
      ctx.arc(s.x, s.y - 6, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('OUT — press E (1 wood)', s.x, s.y - 44);
    }
  } else if (s.kind === 'shelter') {
    ctx.fillStyle = '#8a6b42';
    ctx.beginPath();
    ctx.moveTo(s.x - 34, s.y + 16);
    ctx.lineTo(s.x, s.y - 30);
    ctx.lineTo(s.x + 34, s.y + 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6b4f2e';
    ctx.beginPath();
    ctx.moveTo(s.x - 34, s.y + 16);
    ctx.lineTo(s.x, s.y - 30);
    ctx.lineTo(s.x, s.y + 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2b1d10';
    ctx.beginPath();
    ctx.moveTo(s.x - 10, s.y + 16);
    ctx.lineTo(s.x, s.y - 6);
    ctx.lineTo(s.x + 10, s.y + 16);
    ctx.closePath();
    ctx.fill();
  } else if (s.kind === 'pyre') {
    ctx.fillStyle = '#6e6e76';
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(s.x + Math.cos(a) * 22, s.y + Math.sin(a) * 13, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#5d3f24';
    ctx.fillRect(s.x - 16, s.y - 26, 32, 26);
    drawFlame(ctx, s.x, s.y - 24, t, 1.7);
  }
}

function drawPlayer(ctx, p, t) {
  const bob = p.moving ? Math.sin(t * 12) * 2 : 0;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  if (p.hurtFlash > 0) ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 40);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body (green tunic).
  ctx.fillStyle = '#3e7d44';
  ctx.beginPath();
  ctx.arc(0, 0, PLAYER.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c5a30';
  ctx.beginPath();
  ctx.arc(0, 2, PLAYER.radius - 4, 0, Math.PI);
  ctx.fill();
  // Head.
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(0, -4, 9, 0, Math.PI * 2);
  ctx.fill();
  // Hood.
  ctx.fillStyle = '#2c5a30';
  ctx.beginPath();
  ctx.arc(0, -6, 9.5, Math.PI, 0);
  ctx.fill();
  // Axe in hand, pointing where the player faces.
  const ax = Math.cos(p.face) * 18;
  const ay = Math.sin(p.face) * 18;
  ctx.strokeStyle = '#6e4a1f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ax * 0.4, ay * 0.4);
  ctx.lineTo(ax, ay);
  ctx.stroke();
  ctx.fillStyle = '#c8c8ce';
  ctx.beginPath();
  ctx.arc(ax, ay, 6, 0, Math.PI * 2);
  ctx.fill();
  // Swing arc.
  if (p.swing > 0) {
    const frac = 1 - p.swing / 0.45;
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 34, p.face - 1.1 + frac * 1.6, p.face - 0.4 + frac * 1.6);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWolf(ctx, w, t) {
  const bob = Math.sin(t * 10 + w.phase) * 1.5;
  ctx.save();
  ctx.translate(w.x, w.y + bob);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 10, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(w.face || 0);
  // Bigger, darker silhouette than the wanderer, with a shaggy back ridge.
  ctx.fillStyle = '#565660';
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6f6f78';
  ctx.beginPath();
  ctx.ellipse(-4, -6, 14, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ears.
  ctx.fillStyle = '#565660';
  ctx.beginPath();
  ctx.moveTo(14, -8);
  ctx.lineTo(21, -17);
  ctx.lineTo(24, -5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(14, 8);
  ctx.lineTo(21, 17);
  ctx.lineTo(24, 5);
  ctx.closePath();
  ctx.fill();
  // Snout.
  ctx.fillStyle = '#45454e';
  ctx.beginPath();
  ctx.ellipse(24, 0, 8, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Glowing eyes — the thing you see first in the dark.
  ctx.save();
  ctx.shadowColor = '#ff3b30';
  ctx.shadowBlur = 9;
  ctx.fillStyle = '#ff5b4d';
  ctx.beginPath();
  ctx.arc(14, -5, 2.8, 0, Math.PI * 2);
  ctx.arc(14, 5, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Tail.
  ctx.strokeStyle = '#565660';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.quadraticCurveTo(-32, -7 + Math.sin(t * 6 + w.phase) * 4, -35, -14);
  ctx.stroke();
  // Axe-hit flash.
  if (w.flash > 0) {
    ctx.globalAlpha = Math.min(0.7, w.flash * 4);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // HP bar.
  if (w.hp < WOLF.hp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(w.x - 16, w.y - 32, 32, 5);
    ctx.fillStyle = '#e05252';
    ctx.fillRect(w.x - 16, w.y - 32, 32 * (w.hp / WOLF.hp), 5);
  }
}

function drawWorld(ctx, world, cam, t) {
  const night = isNight(world);
  const dayFrac = night ? 1 : dayProgress(world);
  // Ground: grass with patch variation.
  const g = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  if (night) { g.addColorStop(0, '#1d3320'); g.addColorStop(1, '#16261a'); }
  else if (dayFrac > 0.85) { g.addColorStop(0, '#7fae56'); g.addColorStop(1, '#6b9a48'); }
  else { g.addColorStop(0, '#8fbf62'); g.addColorStop(1, '#79a94f'); }
  ctx.fillStyle = g;
  ctx.fillRect(cam.x, cam.y, VIEW.width, VIEW.height);
  // Dawn and dusk tint the whole world warm for a few seconds at each edge.
  if (!night) {
    const df = dayProgress(world);
    if (df > 0.82) {
      ctx.fillStyle = `rgba(255,110,40,${((df - 0.82) / 0.18) * 0.18})`;
      ctx.fillRect(cam.x, cam.y, VIEW.width, VIEW.height);
    } else if (df < 0.08) {
      ctx.fillStyle = `rgba(255,170,120,${((0.08 - df) / 0.08) * 0.12})`;
      ctx.fillRect(cam.x, cam.y, VIEW.width, VIEW.height);
    }
  }
  // Grass tufts (deterministic pseudo-random from position).
  ctx.fillStyle = night ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
  for (let gx = Math.floor(cam.x / 90) * 90; gx < cam.x + VIEW.width; gx += 90) {
    for (let gy = Math.floor(cam.y / 90) * 90; gy < cam.y + VIEW.height; gy += 90) {
      const h = ((gx * 31 + gy * 17) % 97) / 97;
      if (h < 0.4) {
        ctx.beginPath();
        ctx.arc(gx + 30 + h * 40, gy + 25 + h * 30, 14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Pond.
  ctx.fillStyle = night ? '#16324a' : '#4a90c2';
  ctx.beginPath();
  ctx.ellipse(world.pond.x, world.pond.y, world.pond.rx, world.pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = night ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.ellipse(world.pond.x - 30, world.pond.y - 20, 90, 40, 0, 0, Math.PI * 2);
  ctx.fill();
  // Reeds and lily pads on the pond's edge.
  ctx.strokeStyle = night ? '#2c5a30' : '#3f8f43';
  ctx.lineWidth = 3;
  for (const [rx, ry, rh] of [[-150, 60, 26], [-120, 78, 32], [140, -70, 28], [165, -40, 22], [60, 105, 24]]) {
    ctx.beginPath();
    ctx.moveTo(world.pond.x + rx, world.pond.y + ry);
    ctx.lineTo(world.pond.x + rx + 3, world.pond.y + ry - rh);
    ctx.stroke();
  }
  ctx.fillStyle = night ? '#1f5c2a' : '#2f7a33';
  for (const [lx, ly] of [[-60, 55], [40, -60], [90, 40]]) {
    ctx.beginPath();
    ctx.ellipse(world.pond.x + lx, world.pond.y + ly, 16, 8, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // World border: dark forest edge.
  ctx.strokeStyle = night ? '#0e1f12' : '#2f5d2a';
  ctx.lineWidth = 26;
  ctx.strokeRect(13, 13, WORLD.width - 26, WORLD.height - 26);

  const drawables = [];
  for (const n of world.nodes) drawables.push({ y: n.y, draw: () => {
    if (n.kind === 'tree') drawTree(ctx, n, t);
    else if (n.kind === 'rock') drawRock(ctx, n);
    else if (n.kind === 'bush') drawBush(ctx, n, t);
    else drawHerb(ctx, n, t);
  } });
  for (const s of world.structures) drawables.push({ y: s.y, draw: () => drawStructure(ctx, s, t) });
  for (const w of world.wolves) drawables.push({ y: w.y, draw: () => drawWolf(ctx, w, t) });
  drawables.push({ y: world.player.y, draw: () => drawPlayer(ctx, world.player, t) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();

  // Particles: embers, smoke, fireflies and drifting pollen, each drawn its own way.
  for (const pt of world.particles) {
    if (pt.kind === 'smoke') {
      ctx.globalAlpha = Math.max(0, (pt.life / pt.max) * 0.22);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'fly') {
      const tw = 0.5 + 0.5 * Math.sin(t * 6 + pt.x);
      ctx.globalAlpha = Math.max(0, (pt.life / pt.max) * tw);
      ctx.save();
      ctx.shadowColor = '#d8f79a';
      ctx.shadowBlur = 8;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (pt.kind === 'mote') {
      ctx.globalAlpha = Math.max(0, (pt.life / pt.max) * 0.4);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Floating pickup / damage texts rise and fade above the world.
  ctx.textAlign = 'center';
  ctx.font = 'bold 14px system-ui, sans-serif';
  for (const f of world.floaters) {
    const frac = f.t / f.life;
    ctx.globalAlpha = Math.max(0, 1 - frac);
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, f.x, f.y - frac * 34);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - frac * 34);
  }
  ctx.globalAlpha = 1;

  // Night darkness + lights.
  if (night) {
    const np = nightProgress(world);
    const dark = 0.2 + 0.45 * Math.min(1, np * 2);
    ctx.fillStyle = `rgba(4,8,24,${dark})`;
    ctx.fillRect(cam.x, cam.y, VIEW.width, VIEW.height);
    // Stars.
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 70; i += 1) {
      const sx = ((i * 173) % WORLD.width);
      const sy = ((i * 311) % WORLD.height);
      if (sx < cam.x - 5 || sx > cam.x + VIEW.width + 5 || sy < cam.y - 5 || sy > cam.y + VIEW.height + 5) continue;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + i));
      ctx.globalAlpha = tw * 0.8;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
    // Lantern + fire light (cut holes in the dark with destination-out).
    // The lantern flickers, and only a lit fire gives light.
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const flicker = 1 + Math.sin(t * 13) * 0.03 + Math.sin(t * 7.7) * 0.02;
    const lights = [{ x: world.player.x, y: world.player.y, r: 190 * flicker }];
    for (const s of world.structures) {
      if (s.kind === 'campfire' && s.lit) lights.push({ x: s.x, y: s.y, r: CAMPFIRE.lightRadius * (1 + Math.sin(t * 9 + s.x) * 0.03) });
      if (s.kind === 'pyre') lights.push({ x: s.x, y: s.y, r: 300 });
    }
    for (const l of lights) {
      const grad = ctx.createRadialGradient(l.x, l.y, 10, l.x, l.y, l.r);
      grad.addColorStop(0, 'rgba(0,0,0,0.95)');
      grad.addColorStop(0.7, 'rgba(0,0,0,0.55)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Warm tint over the lit areas.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of lights) {
      const grad = ctx.createRadialGradient(l.x, l.y, 10, l.x, l.y, l.r);
      grad.addColorStop(0, 'rgba(255,170,60,0.10)');
      grad.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Re-draw the lit focal points on top of the dark so the fire, the
    // wanderer and the wolves read clearly in the night frame.
    for (const s of world.structures) {
      if (s.kind === 'campfire' && s.lit) drawFlame(ctx, s.x, s.y - 4, t, 1);
      if (s.kind === 'pyre') drawFlame(ctx, s.x, s.y - 24, t, 1.7);
    }
    ctx.save();
    ctx.globalAlpha = 0.95;
    for (const w of world.wolves) drawWolf(ctx, w, t);
    ctx.restore();
    drawPlayer(ctx, world.player, t);
  }
}

function drawHud(ctx, world, t, cam) {
  const p = world.player;
  const night = isNight(world);
  // Top-left: health + hunger.
  ctx.textAlign = 'left';
  bar(ctx, 16, 14, 240, 20, p.hp / PLAYER.maxHp, p.hp < 30 ? '#e05252' : '#5ec95e', '♥ HP', `${Math.ceil(p.hp)}`);
  bar(ctx, 16, 40, 240, 20, p.hunger / PLAYER.maxHunger, '#f2a541', '🍗 Food', `${Math.ceil(p.hunger)}`);
  // Top-center: day + clock dial.
  const cx = VIEW.width / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, cx - 130, 12, 260, 50, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Day ${world.day} — ${night ? '🌙 Night' : '☀️ Day'}`, cx, 30);
  // Dial.
  const ct = cycleTime(world);
  const ang = (ct / CYCLE) * Math.PI * 2 - Math.PI / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, 48, 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = night ? '#9db8ff' : '#ffd97a';
  ctx.beginPath();
  ctx.moveTo(cx, 48);
  ctx.lineTo(cx + Math.cos(ang) * 9, 48 + Math.sin(ang) * 9);
  ctx.stroke();
  ctx.fillStyle = night ? '#9db8ff' : '#ffd97a';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(ang) * 9, 48 + Math.sin(ang) * 9, 3, 0, Math.PI * 2);
  ctx.fill();
  // Top-right: objective.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  const obj = objectiveText(world);
  ctx.font = '13px system-ui, sans-serif';
  const ow = Math.min(360, ctx.measureText(obj).width + 24);
  roundRect(ctx, VIEW.width - ow - 16, 12, ow, 34, 10);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.textAlign = 'right';
  ctx.fillText(obj, VIEW.width - 28, 30);
  // Wolves warning.
  if (world.wolves.length > 0) {
    ctx.fillStyle = '#ff5b4d';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`⚠ ${world.wolves.length} ${world.wolves.length === 1 ? 'wolf' : 'wolves'} nearby!`, cx, 84);
  }
  // Off-screen wolves: red edge markers so the camera warns of danger
  // before it arrives. Each marker points toward its wolf.
  if (cam) {
    const pulse = 0.65 + 0.35 * Math.sin(t * 6);
    for (const w of world.wolves) {
      const sx = w.x - cam.x;
      const sy = w.y - cam.y;
      if (sx > -20 && sx < VIEW.width + 20 && sy > -20 && sy < VIEW.height + 20) continue;
      const mx = Math.max(28, Math.min(VIEW.width - 28, sx));
      const my = Math.max(28, Math.min(VIEW.height - 28, sy));
      const a = Math.atan2(sy - my, sx - mx);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(a);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = '#ff5b4d';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-8, -10);
      ctx.lineTo(-8, 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🐺', mx, my - 16);
      ctx.globalAlpha = 1;
    }
  }
  // Messages.
  ctx.textAlign = 'left';
  ctx.font = '13px system-ui, sans-serif';
  world.messages.forEach((m, i) => {
    ctx.globalAlpha = Math.max(0.25, 1 - m.t / 6);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const w = ctx.measureText(m.text).width + 16;
    roundRect(ctx, 16, 76 + i * 26, w, 22, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(m.text, 24, 91 + i * 26);
  });
  ctx.globalAlpha = 1;
  // Bottom: inventory bar.
  const items = [
    { icon: '🪵', name: 'Wood', n: p.inv.wood },
    { icon: '🪨', name: 'Stone', n: p.inv.stone },
    { icon: '🫐', name: 'Berry', n: p.inv.berry },
    { icon: '🌿', name: 'Herb', n: p.inv.herb },
    { icon: '🍖', name: 'Meat', n: p.inv.meat },
  ];
  const bw = 96;
  const bx = (VIEW.width - items.length * (bw + 8)) / 2;
  const by = VIEW.height - 96;
  items.forEach((it, i) => {
    const x = bx + i * (bw + 8);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x, by, bw, 46, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(it.icon, x + 8, by + 29);
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`${it.name} ${it.n}`, x + 36, by + 25);
  });
  // Build + eat hints.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, 16, VIEW.height - 34, 640, 22, 8);
  ctx.fill();
  ctx.fillStyle = '#ddd';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD move · E/Space gather & fight · Click: move / gather · 1 campfire · 2 shelter · 3 signal pyre · Q berry · Z herb · X meat · P pause · M sound', 24, VIEW.height - 19);
  // Sleep prompt.
  const shelter = world.structures.find((s) => s.kind === 'shelter' && Math.hypot(s.x - p.x, s.y - p.y) < 130);
  if (shelter && night) {
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Press E near your shelter to sleep until dawn', cx, VIEW.height - 116);
  }
  if (world.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused', cx, VIEW.height / 2);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Press P to continue', cx, VIEW.height / 2 + 34);
  }
}

function drawTitle(ctx, world, t) {
  ctx.fillStyle = '#1d3320';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Decorative trees.
  for (let i = 0; i < 14; i += 1) {
    const x = 60 + i * 90 + Math.sin(i * 7) * 20;
    const y = VIEW.height - 60 - (i % 3) * 26;
    ctx.fillStyle = '#2f7a33';
    ctx.beginPath();
    ctx.arc(x, y - 30, 34, 0, Math.PI * 2);
    ctx.arc(x - 20, y - 12, 24, 0, Math.PI * 2);
    ctx.arc(x + 20, y - 12, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5d3f24';
    ctx.fillRect(x - 5, y - 8, 10, 30);
  }
  drawFlame(ctx, VIEW.width / 2, VIEW.height - 190, t, 2.2);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('EMBERWOOD', VIEW.width / 2, 150);
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillStyle = '#ffd97a';
  ctx.fillText('Survive three nights in the whispering forest', VIEW.width / 2, 190);
  ctx.fillStyle = '#e8e8e8';
  ctx.font = '16px system-ui, sans-serif';
  const lines = [
    'Gather wood, stone, berries and herbs by day.',
    'Build a campfire to keep the wolves at bay, a shelter to sleep in,',
    'and the Signal Pyre (12 wood + 6 stone) to call the rescue boat home.',
    'A campfire burns wood — feed it (E) when it runs low, or it goes out.',
    '',
    'Move: WASD / arrows / click   ·   Gather & fight: E or Space',
    'Build: 1 campfire · 2 shelter · 3 signal pyre   ·   Eat: Q berry · Z herb · X meat',
    '',
    'Click or press Enter to begin',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 250 + i * 26));
}

function drawEnd(ctx, world, won) {
  ctx.fillStyle = won ? 'rgba(20,50,25,0.82)' : 'rgba(30,8,8,0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  if (won) drawFlame(ctx, VIEW.width / 2, 130, 1.2, 2.2);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText(won ? 'You survived!' : 'The forest claims you', VIEW.width / 2, 200);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9a8';
  const words = world.winReason || world.overReason;
  const wrapped = wrapText(ctx, words, 760);
  wrapped.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 250 + i * 26));
  ctx.fillStyle = '#fff';
  ctx.font = '16px system-ui, sans-serif';
  const p = world.player;
  const stats = `Days survived: ${world.day}   ·   Resources gathered: ${p.gathered}   ·   Wolves slain: ${p.kills}   ·   Built: ${world.stats.built}`;
  ctx.fillText(stats, VIEW.width / 2, 250 + wrapped.length * 26 + 30);
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('Press R to play again', VIEW.width / 2, 250 + wrapped.length * 26 + 70);
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export function render(ctx, world, t) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  if (world.screen === SCREEN_TITLE) {
    drawTitle(ctx, world, t);
    return;
  }
  const p = world.player;
  const cam = {
    x: Math.max(0, Math.min(WORLD.width - VIEW.width, p.x - VIEW.width / 2)),
    y: Math.max(0, Math.min(WORLD.height - VIEW.height, p.y - VIEW.height / 2)),
  };
  ctx.save();
  // Screen shake on a wolf bite: a short jolt, decaying in world.shake.
  const sh = world.shake || 0;
  const ox = sh > 0 ? (Math.random() - 0.5) * sh : 0;
  const oy = sh > 0 ? (Math.random() - 0.5) * sh : 0;
  ctx.translate(-cam.x + ox, -cam.y + oy);
  drawWorld(ctx, world, cam, t);
  ctx.restore();
  drawHud(ctx, world, t, cam);
  if (world.screen === SCREEN_OVER) drawEnd(ctx, world, false);
  if (world.screen === SCREEN_WIN) drawEnd(ctx, world, true);
}
