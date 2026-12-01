// Emberwild renderer: one canvas, drawn shapes only, no image assets.
// The camera follows the player; night is a dark overlay with warm light cut out
// around fires, the torch and the survivor.
import { DAYS_TO_WIN, LIGHT, PLAYER, VIEW, WORLD, WORLD_GEN } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const TAU = Math.PI * 2;

// Fixed star field for the night sky (same stars every night).
const STARS = [];
{
  let s = 1234567;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 130; i += 1) STARS.push({ x: rnd(), y: rnd() * 0.55, r: 0.6 + rnd() * 1.3 });
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function camera(state) {
    const p = state.player;
    const w = canvas.clientWidth || VIEW.width;
    const h = canvas.clientHeight || VIEW.height;
    return {
      x: clamp(p.x - w / 2, 0, Math.max(0, WORLD.width - w)),
      y: clamp(p.y - h / 2, 0, Math.max(0, WORLD.height - h)),
      w,
      h,
    };
  }

  function bar(x, y, w, h, frac, fill, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#20242a';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, Math.max(0, w * clamp(frac, 0, 1)), h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 6, y + h / 2 + 0.5);
  }

  function drawGround(cam, state, daylight) {
    // Meadow with two tones of grass, patched by the daylight.
    const g = ctx.createLinearGradient(0, 0, 0, cam.h);
    g.addColorStop(0, '#6da055');
    g.addColorStop(1, '#557f43');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cam.w, cam.h);
    ctx.fillStyle = 'rgba(0,0,0,0.07)';
    for (let i = 0; i < 40; i += 1) {
      const gx = ((i * 397) % WORLD.width) - cam.x;
      const gy = ((i * 613) % WORLD.height) - cam.y;
      if (gx < -80 || gy < -80 || gx > cam.w + 80 || gy > cam.h + 80) continue;
      ctx.beginPath();
      ctx.ellipse(gx, gy, 90 + (i % 5) * 22, 46 + (i % 3) * 18, 0, 0, TAU);
      ctx.fill();
    }
    // The pond, south-east.
    const pond = WORLD_GEN.pond;
    ctx.fillStyle = '#3f7fa8';
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.rx, pond.ry, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.ellipse(pond.x - cam.x - 40, pond.y - cam.y - 30, pond.rx * 0.55, pond.ry * 0.4, 0, 0, TAU);
    ctx.fill();
    // World edge: dark treeline border.
    ctx.strokeStyle = '#2c4a26';
    ctx.lineWidth = 26;
    ctx.strokeRect(-cam.x - 13, -cam.y - 13, WORLD.width + 26, WORLD.height + 26);
    void daylight;
  }

  function drawNode(n, cam, kind) {
    const x = n.x - cam.x;
    const y = n.y - cam.y;
    if (x < -70 || y < -70 || x > cam.w + 70 || y > cam.h + 70) return;
    if (n.hitsLeft <= 0) {
      if (kind === 'tree') {
        ctx.fillStyle = '#6b4a2a';
        ctx.fillRect(x - 4, y - 8, 8, 16);
      }
      return;
    }
    if (kind === 'tree') {
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(x - 4, y - 6, 8, 18);
      ctx.fillStyle = '#2f6b2e';
      ctx.beginPath();
      ctx.moveTo(x, y - 44);
      ctx.lineTo(x - 20, y - 4);
      ctx.lineTo(x + 20, y - 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3a7d33';
      ctx.beginPath();
      ctx.moveTo(x, y - 56);
      ctx.lineTo(x - 14, y - 22);
      ctx.lineTo(x + 14, y - 22);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'rock') {
      ctx.fillStyle = '#8d8d94';
      ctx.beginPath();
      ctx.moveTo(x - 18, y + 8);
      ctx.lineTo(x - 10, y - 14);
      ctx.lineTo(x + 10, y - 12);
      ctx.lineTo(x + 18, y + 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#b9b9c0';
      ctx.beginPath();
      ctx.moveTo(x - 10, y - 14);
      ctx.lineTo(x + 2, y - 16);
      ctx.lineTo(x + 10, y - 12);
      ctx.lineTo(x - 2, y - 4);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'bush') {
      ctx.fillStyle = '#3c7a35';
      ctx.beginPath();
      ctx.arc(x - 8, y, 12, 0, TAU);
      ctx.arc(x + 8, y - 2, 12, 0, TAU);
      ctx.arc(x, y - 10, 12, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#d6455a';
      for (let i = 0; i < n.hitsLeft; i += 1) {
        ctx.beginPath();
        ctx.arc(x - 10 + i * 10, y - 4 - (i % 2) * 6, 3.2, 0, TAU);
        ctx.fill();
      }
    } else if (kind === 'grass') {
      ctx.strokeStyle = '#c9b458';
      ctx.lineWidth = 2.5;
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x + i * 6, y + 6);
        ctx.quadraticCurveTo(x + i * 8, y - 8, x + i * 11, y - 14);
        ctx.stroke();
      }
    } else if (kind === 'mushroom') {
      ctx.fillStyle = '#e8e0c8';
      ctx.fillRect(x - 2, y - 4, 4, 10);
      ctx.fillStyle = '#c73e2e';
      ctx.beginPath();
      ctx.arc(x, y - 4, 9, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x - 3, y - 8, 1.6, 0, TAU);
      ctx.arc(x + 4, y - 6, 1.6, 0, TAU);
      ctx.fill();
    }
    // Gathering progress ring over the node being worked.
    // (The world hands the active node to the HUD via state.gather.)
  }

  function drawFire(f, cam, t) {
    const x = f.x - cam.x;
    const y = f.y - cam.y;
    ctx.fillStyle = '#5a4632';
    ctx.beginPath();
    ctx.arc(x, y + 4, 20, 0, TAU);
    ctx.fill();
    const flick = 1 + Math.sin(t * 9 + f.x) * 0.12;
    ctx.fillStyle = '#e86a17';
    ctx.beginPath();
    ctx.moveTo(x, y - 30 * flick);
    ctx.quadraticCurveTo(x + 12, y - 8, x + 6, y + 4);
    ctx.quadraticCurveTo(x - 6, y + 4, x - 12, y - 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f7c948';
    ctx.beginPath();
    ctx.moveTo(x, y - 18 * flick);
    ctx.quadraticCurveTo(x + 7, y - 4, x + 3, y + 4);
    ctx.quadraticCurveTo(x - 3, y + 4, x - 7, y - 4);
    ctx.closePath();
    ctx.fill();
  }

  function drawShelter(s, cam) {
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    ctx.fillStyle = '#8a6f4d';
    ctx.beginPath();
    ctx.moveTo(x, y - 34);
    ctx.lineTo(x - 34, y + 10);
    ctx.lineTo(x + 34, y + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5d4a33';
    ctx.beginPath();
    ctx.moveTo(x, y - 34);
    ctx.lineTo(x - 12, y + 10);
    ctx.lineTo(x + 12, y + 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#4a3826';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y - 40);
    ctx.lineTo(x, y - 30);
    ctx.stroke();
  }

  function drawWolf(w, cam) {
    const x = w.x - cam.x;
    const y = w.y - cam.y;
    ctx.fillStyle = w.flash > 0 ? '#e8e8e8' : '#6f6f78';
    ctx.beginPath();
    ctx.ellipse(x, y, 20, 12, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 18, y - 4);
    ctx.lineTo(x - 30, y - 2);
    ctx.lineTo(x - 18, y + 4);
    ctx.closePath();
    ctx.fill();
    // Head faces the player: draw it toward the left or right by velocity sign.
    const hx = x + 18;
    ctx.beginPath();
    ctx.arc(hx, y - 4, 9, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx - 5, y - 11);
    ctx.lineTo(hx - 2, y - 18);
    ctx.lineTo(hx + 2, y - 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff5340';
    ctx.beginPath();
    ctx.arc(hx + 3, y - 6, 2, 0, TAU);
    ctx.fill();
  }

  function drawPlayer(state, cam) {
    const p = state.player;
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    // Soft shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, 14, 5, 0, 0, TAU);
    ctx.fill();
    // Hooded cloak, facing the move direction.
    ctx.fillStyle = '#c96a1e';
    ctx.beginPath();
    ctx.moveTo(x, y - 20);
    ctx.quadraticCurveTo(x + 14, y - 4, x + 11, y + 13);
    ctx.lineTo(x - 11, y + 13);
    ctx.quadraticCurveTo(x - 14, y - 4, x, y - 20);
    ctx.fill();
    ctx.fillStyle = '#f2c98a';
    ctx.beginPath();
    ctx.arc(x + Math.cos(p.face) * 4, y - 8, 6.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#7a3b12';
    ctx.beginPath();
    ctx.arc(x + Math.cos(p.face) * 4, y - 10, 6.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    // Axe swing arc.
    if (p.swing > 0) {
      const prog = 1 - p.swing / 0.28;
      const a0 = p.swingAngle - 1.1 + prog * 2.2;
      ctx.strokeStyle = 'rgba(230,230,230,0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, 46, a0 - 0.5, a0 + 0.5);
      ctx.stroke();
    }
    // Torch flame in hand.
    if (p.torch) {
      const tx = x + Math.cos(p.face) * 20;
      const ty = y + Math.sin(p.face) * 20 - 6;
      ctx.fillStyle = '#f7c948';
      ctx.beginPath();
      ctx.arc(tx, ty, 5, 0, TAU);
      ctx.fill();
    }
    // Gathering progress ring.
    if (state.gather) {
      const n = state.gather.node;
      const gx = n.x - cam.x;
      const gy = n.y - cam.y - 34;
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(gx, gy, 13, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#f7c948';
      ctx.beginPath();
      ctx.arc(gx, gy, 13, -Math.PI / 2, -Math.PI / 2 + TAU * state.gather.progress);
      ctx.stroke();
    }
  }

  function drawParticles(state, cam) {
    for (const pt of state.particles) {
      const x = pt.x - cam.x;
      const y = pt.y - cam.y;
      const a = clamp(pt.life / pt.max, 0, 1);
      if (pt.kind === 'smoke') {
        ctx.fillStyle = `rgba(200,200,200,${0.35 * a})`;
        ctx.beginPath();
        ctx.arc(x, y, 6 + (1 - a) * 8, 0, TAU);
        ctx.fill();
      } else if (pt.kind === 'gather') {
        ctx.fillStyle = `rgba(247,201,72,${a})`;
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, TAU);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(255,83,64,${a})`;
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawNight(state, cam, daylight) {
    const night = 1 - daylight;
    if (night <= 0.02) return;
    const w = cam.w;
    const h = cam.h;
    // Stars first, then the dark veil.
    ctx.fillStyle = `rgba(255,255,255,${0.75 * night})`;
    for (const s of STARS) {
      ctx.fillRect(s.x * w, s.y * h, s.r, s.r);
    }
    ctx.fillStyle = `rgba(7,11,34,${0.58 * night})`;
    ctx.fillRect(0, 0, w, h);
    // Warm light pools, additive over the dark.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, colour, strength) => {
      const g = ctx.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, colour.replace('A', String(strength)));
      g.addColorStop(1, colour.replace('A', '0'));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    };
    const p = state.player;
    for (const f of state.fires) {
      const flick = 0.85 + Math.sin(state.elapsed * 8 + f.x) * 0.1;
      glow(f.x - cam.x, f.y - cam.y, LIGHT.fireRadius, `rgba(255,150,40,A)`, 0.5 * flick * night);
    }
    if (p.torch) glow(p.x - cam.x, p.y - cam.y, LIGHT.torchRadius, 'rgba(255,180,70,A)', 0.42 * night);
    glow(p.x - cam.x, p.y - cam.y, LIGHT.playerRadius, 'rgba(255,200,120,A)', 0.16 * night);
    ctx.restore();
  }

  function drawHud(state, daylight) {
    const p = state.player;
    const w = canvas.clientWidth || VIEW.width;
    // Top-left: health, hunger, warmth.
    bar(16, 16, 220, 16, p.health / PLAYER.maxHealth, '#d64545', `HEALTH ${Math.ceil(p.health)}`);
    bar(16, 38, 220, 16, p.hunger / PLAYER.maxHunger, '#e8912d', `HUNGER ${Math.ceil(p.hunger)}`);
    if (daylight < 0.6 || p.warmth < 99) {
      bar(16, 60, 220, 16, p.warmth / PLAYER.maxWarmth, '#4aa3df', `WARMTH ${Math.ceil(p.warmth)}`);
    }
    // Top-centre: day and the sun/moon dial.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(w / 2 - 130, 12, 260, 34);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`DAY ${Math.min(state.day, DAYS_TO_WIN)} / ${DAYS_TO_WIN}`, w / 2 - 52, 30);
    const dialX = w / 2 + 78;
    const dialY = 29;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dialX, dialY, 11, Math.PI, 0);
    ctx.stroke();
    const ang = Math.PI + state.time * Math.PI;
    const sx = dialX + Math.cos(ang) * 11;
    const sy = dialY + Math.sin(ang) * 11;
    ctx.fillStyle = daylight > 0.45 ? '#f7c948' : '#dfe6ff';
    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, TAU);
    ctx.fill();
    // Top-right: the goal.
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const goal = state.day >= DAYS_TO_WIN ? 'Survive this last night!' : `Survive ${DAYS_TO_WIN} nights — gather by day, fire by night`;
    const gw = ctx.measureText(goal).width + 20;
    ctx.fillRect(w - gw - 16, 12, gw, 30);
    ctx.fillStyle = '#fff';
    ctx.font = '13px sans-serif';
    ctx.fillText(goal, w - 26, 28);
    // Bottom: inventory and crafting.
    const inv = p.inv;
    const items = [
      ['WOOD', inv.wood],
      ['STONE', inv.stone],
      ['FIBER', inv.fiber],
      ['BERRY', inv.berry],
      ['MEAL', inv.meal],
      ['MEAT', inv.meat],
    ];
    ctx.textAlign = 'left';
    const invY = (canvas.clientHeight || VIEW.height) - 58;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(16, invY - 4, 430, 50);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    let ix = 28;
    for (const [name, n] of items) {
      ctx.fillText(`${name} ${n}`, ix, invY + 20);
      ix += ctx.measureText(`${name} ${n}`).width + 18;
    }
    // Craft hints on the right of the inventory bar.
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('[1] Fire 5W 2S   [2] Torch 2W 1F   [3] Shelter 8W 4F   [4] Cook at fire   [Q] Eat', 470, invY + 20);
    // Recent messages.
    ctx.font = '13px sans-serif';
    ctx.fillStyle = '#fff';
    state.log.forEach((line, i) => {
      ctx.globalAlpha = 1 - i * 0.22;
      ctx.fillText(line, 20, invY - 18 - i * 18);
    });
    ctx.globalAlpha = 1;
    // Hurt flash.
    if (p.hurtFlash > 0) {
      ctx.fillStyle = `rgba(214,69,69,${p.hurtFlash * 0.5})`;
      ctx.fillRect(0, 0, w, canvas.clientHeight || VIEW.height);
    }
  }

  function drawScreen(state, screen, best) {
    const w = canvas.clientWidth || VIEW.width;
    const h = canvas.clientHeight || VIEW.height;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(6,14,10,0.72)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f7c948';
      ctx.font = 'bold 64px sans-serif';
      ctx.fillText('EMBERWILD', w / 2, h / 2 - 120);
      ctx.fillStyle = '#fff';
      ctx.font = '20px sans-serif';
      ctx.fillText('Survive five nights on a wild island.', w / 2, h / 2 - 72);
      ctx.font = '15px sans-serif';
      ctx.fillStyle = '#cfe3c0';
      const lines = [
        'WASD / arrows — move      E or click — gather and chop',
        'Space / click a wolf — swing the axe      Q — eat',
        '1 — campfire    2 — torch    3 — shelter    4 — cook at a fire',
        'Gather wood, stone and berries by day. At night the wolves come —',
        'stay warm by the fire, or the cold takes you first.',
      ];
      lines.forEach((line, i) => ctx.fillText(line, w / 2, h / 2 - 28 + i * 24));
      ctx.fillStyle = '#f7c948';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('Click or press Space to start', w / 2, h / 2 + 118);
      if (best > 0) {
        ctx.fillStyle = '#fff';
        ctx.font = '14px sans-serif';
        ctx.fillText(`Best: survived ${best} night${best === 1 ? '' : 's'}`, w / 2, h / 2 + 148);
      }
    } else if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 40px sans-serif';
      ctx.fillText('PAUSED', w / 2, h / 2 - 10);
      ctx.font = '16px sans-serif';
      ctx.fillText('Press P or click to keep playing', w / 2, h / 2 + 30);
    } else if (screen === SCREEN_OVER) {
      ctx.fillStyle = 'rgba(20,4,4,0.78)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ff6b5e';
      ctx.font = 'bold 52px sans-serif';
      ctx.fillText('THE WILD TOOK YOU', w / 2, h / 2 - 70);
      ctx.fillStyle = '#fff';
      ctx.font = '18px sans-serif';
      ctx.fillText(`You survived ${state.day - 1} night${state.day - 1 === 1 ? '' : 's'} — gathered ${state.stats.gathered}, built ${state.stats.built}, felled ${state.stats.kills} wolves.`, w / 2, h / 2 - 16);
      ctx.fillStyle = '#f7c948';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('Click or press Space to try again', w / 2, h / 2 + 34);
    } else if (screen === SCREEN_WIN) {
      ctx.fillStyle = 'rgba(6,20,10,0.78)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f7c948';
      ctx.font = 'bold 52px sans-serif';
      ctx.fillText('YOU SURVIVED FIVE NIGHTS!', w / 2, h / 2 - 70);
      ctx.fillStyle = '#fff';
      ctx.font = '18px sans-serif';
      ctx.fillText(`Gathered ${state.stats.gathered}, built ${state.stats.built}, cooked ${state.stats.cooked}, felled ${state.stats.kills} wolves.`, w / 2, h / 2 - 16);
      ctx.fillStyle = '#f7c948';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('Click or press Space to play again', w / 2, h / 2 + 34);
    }
  }

  function draw(state, screen, best, daylight) {
    resize();
    const cam = camera(state);
    drawGround(cam, state, daylight);
    for (const n of state.grass) drawNode(n, cam, 'grass');
    for (const n of state.mushrooms) drawNode(n, cam, 'mushroom');
    for (const n of state.bushes) drawNode(n, cam, 'bush');
    for (const n of state.rocks) drawNode(n, cam, 'rock');
    for (const n of state.trees) drawNode(n, cam, 'tree');
    for (const s of state.shelters) drawShelter(s, cam);
    for (const f of state.fires) drawFire(f, cam, state.elapsed);
    for (const w of state.wolves) drawWolf(w, cam);
    drawPlayer(state, cam);
    drawParticles(state, cam);
    drawNight(state, cam, daylight);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state, daylight);
    if (screen !== SCREEN_PLAY) drawScreen(state, screen, best);
  }

  return { draw };
}
