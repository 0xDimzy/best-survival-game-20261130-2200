// Everything on screen. The renderer owns the canvas, the camera that follows the
// player, the day/night lighting and the rain, and every HUD element. It never changes
// game state: it reads the world and draws what it sees. The ground's texture comes
// from a tiny integer hash of the tile coordinates, so the same clearing always paints
// the same, with no per-tile storage.

import {
  BEST_KEY, FIELD, FONT, INV_SLOTS, ITEM_NAMES, NIGHT_END, NIGHT_START,
  PALETTE, PLAYER, POND, RECIPES, VITALS, WORLD,
} from './config.js';

const TAU = Math.PI * 2;

/** A stable pseudo-random value in [0, 1) for a tile, from its coordinates. */
function tileHash(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177);
  h = (h ^ (h >> 16)) >>> 0;
  return h / 4294967296;
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(str, x + 1, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function drawMeter(ctx, x, y, w, h, frac, fill, back) {
  ctx.fillStyle = back;
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = fill;
    roundRectPath(ctx, x, y, Math.max(h, w * frac), h, h / 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.stroke();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  // A second, offscreen canvas holds the night: it is painted dark, then holes
  // are punched out of it around the player and the fires, and the result is
  // laid over the world. The holes must be cut from this layer alone — cutting
  // them on the main canvas would erase the world itself.
  const darkLayer = document.createElement('canvas');
  const darkCtx = darkLayer.getContext('2d');
  let dpr = 1;
  let frame = 0;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(FIELD.width * dpr);
    canvas.height = Math.floor(FIELD.height * dpr);
    darkLayer.width = Math.floor(FIELD.width * dpr);
    darkLayer.height = Math.floor(FIELD.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();

  // ---- world pieces -------------------------------------------------------

  function drawGround(ctx, camX, camY, time) {
    const tile = 128;
    const x0 = Math.max(0, Math.floor(camX / tile) * tile);
    const y0 = Math.max(0, Math.floor(camY / tile) * tile);
    const x1 = Math.min(WORLD.width, camX + FIELD.width + tile);
    const y1 = Math.min(WORLD.height, camY + FIELD.height + tile);
    for (let ty = y0; ty < y1; ty += tile) {
      for (let tx = x0; tx < x1; tx += tile) {
        const h = tileHash(tx / tile, ty / tile);
        ctx.fillStyle = h < 0.16 ? PALETTE.grassDry : h < 0.58 ? PALETTE.grassLight : PALETTE.grassDark;
        ctx.fillRect(tx, ty, tile, tile);
      }
    }
    // Worn dirt patches, same places every run.
    for (let i = 0; i < 26; i += 1) {
      const px = tileHash(i, 7) * WORLD.width;
      const py = tileHash(i, 13) * WORLD.height;
      const pr = 34 + tileHash(i, 29) * 58;
      ctx.fillStyle = 'rgba(138,107,72,0.35)';
      ctx.beginPath();
      ctx.ellipse(px, py, pr, pr * 0.62, tileHash(i, 31) * 3, 0, TAU);
      ctx.fill();
    }
    // The pond, north-east.
    ctx.fillStyle = PALETTE.waterDeep;
    ctx.beginPath(); ctx.ellipse(POND.x, POND.y, POND.rx, POND.ry, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath(); ctx.ellipse(POND.x, POND.y, POND.rx - 14, POND.ry - 10, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      const wob = Math.sin(time * 0.9 + i * 2.1) * 6;
      ctx.beginPath();
      ctx.ellipse(POND.x - 60 + i * 55, POND.y - 30 + i * 28 + wob * 0.2, 52 - i * 11, 9, 0, 0, Math.PI);
      ctx.stroke();
    }
  }

  function drawFlora(ctx, state) {
    for (const g of state.grass) {
      const sway = Math.sin(state.elapsed * 1.4 + g.sway) * 2;
      ctx.strokeStyle = '#6d9a55';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(g.x, g.y);
      ctx.lineTo(g.x + sway, g.y - 9);
      ctx.moveTo(g.x + 4, g.y);
      ctx.lineTo(g.x + 4 + sway, g.y - 7);
      ctx.stroke();
    }
    for (const f of state.flowers) {
      ctx.fillStyle = f.color;
      ctx.beginPath(); ctx.arc(f.x, f.y, 3, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(f.x, f.y, 1.4, 0, TAU); ctx.fill();
    }
  }

  function drawTree(ctx, t, time) {
    const sway = Math.sin(time * 0.8 + t.sway) * 3 * t.size;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(t.x + 4, t.y + 4, 18 * t.size, 7 * t.size, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.treeTrunk;
    ctx.fillRect(t.x - 3 * t.size, t.y - 8, 6 * t.size, 16);
    const cx = t.x + sway;
    ctx.fillStyle = PALETTE.treeLeafDark;
    ctx.beginPath(); ctx.arc(cx - 12 * t.size, t.y - 22 * t.size, 15 * t.size, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 12 * t.size, t.y - 22 * t.size, 15 * t.size, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.treeLeaf;
    ctx.beginPath(); ctx.arc(cx, t.y - 34 * t.size, 19 * t.size, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.treeLeafLight;
    ctx.beginPath(); ctx.arc(cx - 6 * t.size, t.y - 40 * t.size, 9 * t.size, 0, TAU); ctx.fill();
    if (t.hits < t.maxHits) {
      drawMeter(ctx, t.x - 14, t.y - 58 * t.size, 28, 4, t.hits / t.maxHits, '#ffd166', 'rgba(0,0,0,0.5)');
    }
  }

  function drawRock(ctx, r) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(r.x + 3, r.y + 6, 20 * r.size, 7 * r.size, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.rockDark;
    ctx.beginPath(); ctx.arc(r.x, r.y, 17 * r.size, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath(); ctx.arc(r.x - 3 * r.size, r.y - 4 * r.size, 13 * r.size, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(r.x - 7 * r.size, r.y - 8 * r.size, 5 * r.size, 0, TAU); ctx.fill();
    if (r.hits < r.maxHits) {
      drawMeter(ctx, r.x - 14, r.y - 26 * r.size, 28, 4, r.hits / r.maxHits, '#ffd166', 'rgba(0,0,0,0.5)');
    }
  }

  function drawBush(ctx, b) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(b.x + 3, b.y + 5, 20 * b.size, 6 * b.size, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.bush;
    ctx.beginPath(); ctx.arc(b.x - 10 * b.size, b.y - 4, 11 * b.size, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(b.x + 10 * b.size, b.y - 4, 11 * b.size, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(b.x, b.y - 12 * b.size, 13 * b.size, 0, TAU); ctx.fill();
    if (b.hits > 0) {
      ctx.fillStyle = PALETTE.berry;
      for (let i = 0; i < 4; i += 1) {
        const a = i * 1.7;
        ctx.beginPath();
        ctx.arc(b.x + Math.cos(a) * 11 * b.size, b.y - 8 + Math.sin(a) * 6, 3, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawMushroom(ctx, m) {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(m.x + 2, m.y + 3, 10 * m.size, 3.5 * m.size, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#efe3c8';
    ctx.fillRect(m.x - 2 * m.size, m.y - 6 * m.size, 4 * m.size, 8 * m.size);
    ctx.fillStyle = PALETTE.mushroomCap;
    ctx.beginPath(); ctx.arc(m.x, m.y - 5 * m.size, 8 * m.size, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(m.x - 3 * m.size, m.y - 8 * m.size, 1.4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(m.x + 3 * m.size, m.y - 7 * m.size, 1.2, 0, TAU); ctx.fill();
  }

  function drawFire(ctx, f, time) {
    const flick = Math.sin(time * 11 + f.flicker) * 2 + Math.sin(time * 23 + f.flicker * 2) * 1.2;
    const glow = ctx.createRadialGradient(f.x, f.y - 8, 8, f.x, f.y - 8, 130);
    glow.addColorStop(0, 'rgba(255,180,60,0.5)');
    glow.addColorStop(1, 'rgba(255,180,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(f.x, f.y - 8, 130, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(f.x, f.y + 6, 24, 8, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#5a3d22';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(f.x - 14, f.y + 4); ctx.lineTo(f.x + 14, f.y - 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(f.x + 14, f.y + 4); ctx.lineTo(f.x - 14, f.y - 2); ctx.stroke();
    ctx.fillStyle = PALETTE.fireOuter;
    ctx.beginPath(); ctx.arc(f.x, f.y - 12 + flick * 0.4, 13 + flick * 0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath(); ctx.arc(f.x, f.y - 12 + flick * 0.5, 8 + flick * 0.4, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath(); ctx.arc(f.x, f.y - 10 + flick * 0.6, 4.5 + flick * 0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 3; i += 1) {
      const a = f.flicker + i * 2.1 + time * 2;
      ctx.globalAlpha = 0.8;
      ctx.fillRect(f.x + Math.cos(a) * 16, f.y - 30 - ((time * 22 + i * 13) % 26), 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawWall(ctx, w) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(w.x - 24, w.y + 20, 52, 6);
    ctx.fillStyle = PALETTE.wallDark;
    ctx.fillRect(w.x - 26, w.y - 26, 52, 52);
    ctx.fillStyle = PALETTE.wall;
    ctx.fillRect(w.x - 24, w.y - 24, 48, 48);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w.x - 24, w.y - 8); ctx.lineTo(w.x + 24, w.y - 8);
    ctx.moveTo(w.x - 24, w.y + 8); ctx.lineTo(w.x + 24, w.y + 8);
    ctx.moveTo(w.x, w.y - 24); ctx.lineTo(w.x, w.y - 8);
    ctx.moveTo(w.x - 12, w.y + 8); ctx.lineTo(w.x - 12, w.y + 24);
    ctx.moveTo(w.x + 12, w.y + 8); ctx.lineTo(w.x + 12, w.y + 24);
    ctx.stroke();
  }

  function drawWolf(ctx, w) {
    const bob = Math.sin(w.phase) * 2;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(w.x + 3, w.y + 12, 20, 6, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(w.x, w.y + bob);
    ctx.fillStyle = PALETTE.wolf;
    ctx.beginPath(); ctx.ellipse(0, 0, 22, 11, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-20, -2, 12, 5, -0.5, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(18, -4, 10, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath(); ctx.moveTo(12, -12); ctx.lineTo(16, -20); ctx.lineTo(20, -11); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(20, -12); ctx.lineTo(24, -20); ctx.lineTo(26, -10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.beginPath(); ctx.arc(21, -6, 2.2, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath(); ctx.arc(28, -2, 2.4, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawPlayer(ctx, p, time) {
    const bob = p.vx !== 0 || p.vy !== 0 ? Math.sin(time * 12) * 2 : Math.sin(time * 2) * 1;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(p.x + 2, p.y + 14, 16, 6, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.rotate(p.face);
    // The swing: a brief arc of the hand or the axe.
    if (p.swing > 0) {
      const prog = 1 - p.swing / PLAYER.swingTime;
      const a = -1.1 + prog * 2.2;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = p.hasAxe ? '#9aa2ad' : PALETTE.playerSkin;
      ctx.beginPath(); ctx.arc(26, 0, p.hasAxe ? 7 : 5, 0, TAU); ctx.fill();
      if (p.hasAxe) {
        ctx.fillStyle = '#6b4a2f';
        ctx.fillRect(14, -2, 18, 4);
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 34, -1.1, -1.1 + prog * 2.2); ctx.stroke();
    }
    ctx.fillStyle = PALETTE.playerCloak;
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 12, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.playerHood;
    ctx.beginPath(); ctx.arc(8, 0, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.playerSkin;
    ctx.beginPath(); ctx.arc(12, 0, 6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2b2b2b';
    ctx.beginPath(); ctx.arc(14, -2, 1.3, 0, TAU); ctx.fill();
    ctx.restore();
    // The torch's light travels with the player.
    if (p.hasTorch) {
      const glow = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, 120);
      glow.addColorStop(0, 'rgba(255,190,80,0.28)');
      glow.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, 120, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(p.x + Math.cos(p.face) * 22, p.y + Math.sin(p.face) * 22, 4, 0, TAU); ctx.fill();
    }
  }

  function drawParticles(ctx, state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawFloats(ctx, state) {
    for (const f of state.floats) {
      if (!f.active) continue;
      ctx.globalAlpha = Math.min(1, f.life);
      text(ctx, f.text, f.x, f.y, 14, f.color, 'center', 700);
    }
    ctx.globalAlpha = 1;
  }

  // ---- light, weather, HUD --------------------------------------------------

  function drawLighting(ctx, state, ui) {
    const dark = ui.darkness;
    if (dark <= 0.01) return;
    // Paint the dark layer, punch light holes out of it, lay it over the world.
    darkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    darkCtx.globalCompositeOperation = 'source-over';
    darkCtx.clearRect(0, 0, FIELD.width, FIELD.height);
    darkCtx.fillStyle = `rgba(6,10,28,${(dark * 0.92).toFixed(3)})`;
    darkCtx.fillRect(0, 0, FIELD.width, FIELD.height);
    darkCtx.globalCompositeOperation = 'destination-out';
    const p = state.player;
    const punch = (wx, wy, radius, strength) => {
      const sx = wx - ui.camX;
      const sy = wy - ui.camY;
      const g = darkCtx.createRadialGradient(sx, sy, 4, sx, sy, radius);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.7, `rgba(0,0,0,${(strength * 0.7).toFixed(3)})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      darkCtx.fillStyle = g;
      darkCtx.beginPath(); darkCtx.arc(sx, sy, radius, 0, TAU); darkCtx.fill();
    };
    for (const f of state.fires) punch(f.x, f.y, 210, 1);
    punch(p.x, p.y, p.hasTorch ? 300 : 185, 0.9);
    darkCtx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(darkLayer, 0, 0);
    ctx.restore();
  }

  function drawRain(ctx, state) {
    if (state.rain <= 0.02) return;
    ctx.strokeStyle = `rgba(170,200,230,${(0.35 * state.rain).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 70; i += 1) {
      const rx = (tileHash(i, frame) * FIELD.width + frame * 3) % FIELD.width;
      const ry = (tileHash(i, frame + 7) * FIELD.height + frame * 11) % FIELD.height;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 12);
    }
    ctx.stroke();
  }

  function drawDayBar(ctx, state) {
    const x = 16;
    const y = 16;
    const w = 210;
    const h = 34;
    ctx.fillStyle = 'rgba(13,20,32,0.72)';
    roundRectPath(ctx, x, y, w, h, 9);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    roundRectPath(ctx, x, y, w, h, 9);
    ctx.stroke();
    const night = state.time >= NIGHT_START && state.time < NIGHT_END;
    text(ctx, night ? '🌙' : '☀️', x + 18, y + 24, 16, '#fff', 'center');
    text(ctx, `Day ${state.day}`, x + 34, y + 23, 15, PALETTE.text, 'left', 700);
    const tx = x + 92;
    const tw = w - 102;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRectPath(ctx, tx, y + 12, tw, 8, 4);
    ctx.fill();
    const frac = state.time;
    ctx.fillStyle = night ? '#8fa8d8' : '#ffd166';
    roundRectPath(ctx, tx, y + 12, Math.max(8, tw * frac), 8, 4);
    ctx.fill();
    const hour = Math.floor(6 + frac * 24) % 24;
    text(ctx, `${String(hour).padStart(2, '0')}:00`, x + w - 8, y + 23, 12, PALETTE.muted, 'right');
  }

  function drawScore(ctx, state) {
    const best = Number(localStorage.getItem(BEST_KEY) || 0);
    const label = `Score ${state.score}   •   Best ${Math.max(best, state.day)} day${Math.max(best, state.day) === 1 ? '' : 's'}`;
    text(ctx, label, FIELD.width - 16, 30, 14, PALETTE.text, 'right', 700);
    text(ctx, `Wolves ${state.wolvesSlain}   •   Built ${state.built}   •   Gathered ${state.gathered}`, FIELD.width - 16, 50, 12, PALETTE.muted, 'right');
  }

  function drawBars(ctx, state) {
    const p = state.player;
    const x = 16;
    // The bars and the pack sit 78px up from the bottom, so the pack's item names
    // (drawn below the slots) still fit inside the frame.
    const y = FIELD.height - 78;
    drawMeter(ctx, x, y, 190, 14, p.hp / VITALS.maxHp, PALETTE.hp, PALETTE.hpBack);
    text(ctx, `HP ${Math.ceil(p.hp)}`, x + 8, y + 11, 11, '#fff', 'left', 700);
    drawMeter(ctx, x, y + 20, 190, 14, p.hunger / VITALS.maxHunger, PALETTE.hunger, PALETTE.hungerBack);
    text(ctx, `Food ${Math.ceil(p.hunger)}`, x + 8, y + 31, 11, '#fff', 'left', 700);
    if (p.hunger <= 0) text(ctx, 'STARVING — eat something!', x + 200, y + 31, 12, '#ff8a7a', 'left', 700);
  }

  function drawInventory(ctx, state) {
    const slot = 52;
    const gap = 6;
    const total = INV_SLOTS.length * slot + (INV_SLOTS.length - 1) * gap;
    let x = (FIELD.width - total) / 2;
    const y = FIELD.height - 78;
    for (const key of INV_SLOTS) {
      const n = state.inv[key];
      ctx.fillStyle = 'rgba(13,20,32,0.72)';
      roundRectPath(ctx, x, y, slot, slot, 8);
      ctx.fill();
      ctx.strokeStyle = n > 0 ? PALETTE.panelEdge : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      roundRectPath(ctx, x, y, slot, slot, 8);
      ctx.stroke();
      const icon = { wood: '🪵', stone: '🪨', fiber: '🧵', berry: '🫐', mushroom: '🍄', meat: '🥩', meal: '🍲' }[key];
      text(ctx, icon, x + slot / 2, y + 26, 20, '#fff', 'center');
      text(ctx, String(n), x + slot - 6, y + slot - 6, 13, n > 0 ? PALETTE.text : PALETTE.muted, 'right', 700);
      text(ctx, ITEM_NAMES[key], x + slot / 2, y + slot + 14, 10, PALETTE.muted, 'center');
      x += slot + gap;
    }
  }

  function drawToasts(ctx, state) {
    let y = 64;
    for (const t of state.toasts) {
      if (!t.active) continue;
      ctx.globalAlpha = Math.min(1, t.life);
      ctx.fillStyle = 'rgba(13,20,32,0.78)';
      const w = ctx.measureText(t.text).width + 28;
      roundRectPath(ctx, (FIELD.width - w) / 2, y, w, 30, 8);
      ctx.fill();
      text(ctx, t.text, FIELD.width / 2, y + 20, 13, PALETTE.toast, 'center');
      y += 36;
    }
    ctx.globalAlpha = 1;
  }

  function drawHints(ctx, state, ui) {
    const p = state.player;
    const hints = [];
    if (ui.gather) hints.push(`E — ${ui.gather.kind === 'tree' ? 'Chop tree' : ui.gather.kind === 'rock' ? 'Mine rock' : ui.gather.kind === 'bush' ? 'Pick berries' : 'Pick mushroom'}${p.hasAxe ? ' (axe ×2)' : ''}`);
    if (ui.wolfNear) hints.push('E — Attack wolf!');
    if (ui.canCook) hints.push('C — Cook a meal (mushroom + fire)');
    if (state.inv.berry > 0) hints.push('Q — Eat berry (+22 food)');
    if (state.inv.meal > 0) hints.push('F — Eat meal (+48 food, +12 HP)');
    if (state.inv.meat > 0) hints.push('R — Eat raw meat (+10 food)');
    if (state.buildMode) {
      const recipe = RECIPES.find((r) => r.id === state.buildMode);
      hints.push(`${recipe.name}: ${recipe.hint}`);
      hints.push('Click / Enter — place   •   B / Esc — cancel');
    } else {
      hints.push('B — Build menu   •   M — Mute   •   P — Pause');
    }
    const y = FIELD.height - 96;
    text(ctx, hints.join('    •    '), FIELD.width / 2, y, 12, 'rgba(242,234,216,0.85)', 'center');
  }

  function drawBuildMenu(ctx, state) {
    const w = 560;
    // 46 for the title, 62 per recipe row, 26 for the close line underneath —
    // the close line must sit clear of the last row's hint, not on top of it.
    const h = 46 + RECIPES.length * 62 + 26;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2 - 30;
    ctx.fillStyle = 'rgba(8,12,20,0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.panel;
    roundRectPath(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    roundRectPath(ctx, x, y, w, h, 12);
    ctx.stroke();
    text(ctx, 'Build  —  press 1–4', x + 20, y + 30, 17, PALETTE.text, 'left', 700);
    let ry = y + 46;
    for (const r of RECIPES) {
      const afford = canAffordRecipe(state, r);
      const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${ITEM_NAMES[k]}`).join(' + ');
      ctx.fillStyle = afford ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.02)';
      roundRectPath(ctx, x + 12, ry, w - 24, 54, 8);
      ctx.fill();
      text(ctx, `[${r.key}] ${r.name}`, x + 26, ry + 22, 15, afford ? PALETTE.text : PALETTE.muted, 'left', 700);
      text(ctx, cost, x + w - 26, ry + 22, 13, afford ? '#ffd166' : '#8a7a6a', 'right', 700);
      text(ctx, r.hint, x + 26, ry + 42, 11, PALETTE.muted, 'left');
      ry += 62;
    }
    text(ctx, 'B / Esc — close', x + w / 2, y + h - 12, 12, PALETTE.muted, 'center');
  }

  function canAffordRecipe(state, recipe) {
    for (const [k, v] of Object.entries(recipe.cost)) if ((state.inv[k] ?? 0) < v) return false;
    return true;
  }

  function drawPause(ctx) {
    ctx.fillStyle = 'rgba(8,12,20,0.66)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text(ctx, 'Paused', FIELD.width / 2, FIELD.height / 2 - 10, 34, PALETTE.text, 'center', 800);
    text(ctx, 'P — resume   •   R — restart run', FIELD.width / 2, FIELD.height / 2 + 24, 14, PALETTE.muted, 'center');
  }

  function drawTitle(ctx, state) {
    ctx.fillStyle = 'rgba(6,10,20,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text(ctx, 'EMBERWILD', FIELD.width / 2, 190, 64, '#ffd166', 'center', 800);
    text(ctx, 'Survive the clearing. Gather by day. Endure the night.', FIELD.width / 2, 228, 17, PALETTE.text, 'center');
    const best = Number(localStorage.getItem(BEST_KEY) || 0);
    if (best > 0) text(ctx, `Best run: ${best} day${best === 1 ? '' : 's'}`, FIELD.width / 2, 258, 14, PALETTE.muted, 'center');
    const lines = [
      'WASD / Arrows — move    •    Shift — sprint    •    Mouse — aim',
      'E — chop / mine / pick / attack    •    Q — eat berry    •    F — eat meal',
      'B — build (campfire keeps wolves away)    •    C — cook by the fire    •    P — pause',
    ];
    let y = 330;
    for (const line of lines) {
      text(ctx, line, FIELD.width / 2, y, 15, 'rgba(242,234,216,0.9)', 'center');
      y += 28;
    }
    const pulse = 0.65 + Math.sin(state.elapsed * 3) * 0.35;
    ctx.globalAlpha = pulse;
    text(ctx, 'Press SPACE or click to begin', FIELD.width / 2, 452, 19, '#ffe9a8', 'center', 700);
    ctx.globalAlpha = 1;
    text(ctx, 'Wolves hunt after dark. A campfire is worth more than a sword.', FIELD.width / 2, FIELD.height - 36, 13, PALETTE.muted, 'center');
  }

  function drawGameOver(ctx, state) {
    ctx.fillStyle = 'rgba(8,6,10,0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text(ctx, 'The clearing claims another.', FIELD.width / 2, 250, 36, '#ff8a7a', 'center', 800);
    text(ctx, `You survived ${state.day} day${state.day === 1 ? '' : 's'}  •  Score ${state.score}`, FIELD.width / 2, 292, 18, PALETTE.text, 'center');
    text(ctx, `Wolves slain ${state.wolvesSlain}   •   Built ${state.built}   •   Gathered ${state.gathered}`, FIELD.width / 2, 322, 14, PALETTE.muted, 'center');
    const pulse = 0.65 + Math.sin(state.elapsed * 3) * 0.35;
    ctx.globalAlpha = pulse;
    text(ctx, 'Press SPACE to try again', FIELD.width / 2, 392, 19, '#ffe9a8', 'center', 700);
    ctx.globalAlpha = 1;
  }

  // ---- the frame ------------------------------------------------------------

  function draw(state, ui) {
    frame += 1;
    const p = state.player;
    const camX = Math.max(0, Math.min(WORLD.width - FIELD.width, p.x - FIELD.width / 2));
    const camY = Math.max(0, Math.min(WORLD.height - FIELD.height, p.y - FIELD.height / 2));
    ui.camX = camX;
    ui.camY = camY;

    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.save();
    ctx.translate(-camX, -camY);
    drawGround(ctx, camX, camY, state.elapsed);
    drawFlora(ctx, state);
    for (const f of state.fires) drawFire(ctx, f, state.elapsed);
    for (const w of state.walls) drawWall(ctx, w);
    for (const t of state.trees) if (t.hits > 0) drawTree(ctx, t, state.elapsed);
    for (const r of state.rocks) if (r.hits > 0) drawRock(ctx, r);
    for (const b of state.bushes) if (b.hits > 0) drawBush(ctx, b);
    for (const m of state.mushrooms) if (m.hits > 0) drawMushroom(ctx, m);
    // Build ghost: the outline of what is about to be placed.
    if (state.buildMode === 'campfire' || state.buildMode === 'wall') {
      const g = state.buildGhost;
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = g.ok ? '#7cc46a' : '#e2483a';
      ctx.fillRect(g.x - 26, g.y - 26, 52, 52);
      ctx.globalAlpha = 1;
    }
    for (const w of state.wolves) drawWolf(ctx, w);
    drawPlayer(ctx, p, state.elapsed);
    drawParticles(ctx, state);
    drawFloats(ctx, state);
    ctx.restore();

    drawLighting(ctx, state, ui);
    drawRain(ctx, state);
    if (ui.mode === 'title') { drawTitle(ctx, state); return; }
    drawDayBar(ctx, state);
    drawScore(ctx, state);
    drawBars(ctx, state);
    drawInventory(ctx, state);
    drawToasts(ctx, state);
    drawHints(ctx, state, ui);
    if (ui.mode === 'build') drawBuildMenu(ctx, state);
    if (ui.mode === 'paused') drawPause(ctx);
    if (ui.mode === 'over') drawGameOver(ctx, state);
  }

  return { draw, resize };
}
