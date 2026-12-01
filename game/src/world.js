// Emberwild world: one island, one survivor, five nights.
// The state is plain data; step() advances it by dt seconds from one input action.
// Screens (title/play/over/win) live in main.js; this file only knows the world.
import { COSTS, DAY_LENGTH, DAYS_TO_WIN, FOOD, LIGHT, PLAYER, STEP, WOLF, WORLD, WORLD_GEN } from './config.js';

export const EVENT_OVER = 1;
export const EVENT_WIN = 2;
export const EVENT_HIT = 4;
export const EVENT_GATHER = 8;

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_GRASS = 'grass';
export const KIND_MUSHROOM = 'mushroom';

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** A resource node the player can gather from. hitsLeft counts yields, not hit points. */
function node(kind, x, y, hits, yieldItem, yieldCount) {
  return { kind, x, y, hitsLeft: hits, maxHits: hits, yieldItem, yieldCount, regrow: 0 };
}

export function createWorld(random) {
  const state = {
    random,
    day: 1,
    time: 0.12, // 0..1 through the day: 0 dawn, 0.5 noon, 0.75 dusk, 0.9 deep night
    elapsed: 0,
    player: null,
    trees: [],
    rocks: [],
    bushes: [],
    grass: [],
    mushrooms: [],
    fires: [],
    shelters: [],
    wolves: [],
    particles: [],
    log: [],
    stats: { gathered: 0, built: 0, kills: 0, cooked: 0 },
    over: false,
    won: false,
    gather: null, // { node, progress } while gathering
    swing: 0, // axe swing timer, counts down
    swingAngle: 0,
    hurtFlash: 0,
    nightSpawned: 0, // wolves spawned this night
  };

  function scatter(count, minGap, place) {
    const placed = [];
    let guard = 0;
    while (placed.length < count && guard < count * 60) {
      guard += 1;
      const x = 120 + random.next() * (WORLD.width - 240);
      const y = 120 + random.next() * (WORLD.height - 240);
      const pond = WORLD_GEN.pond;
      const inPond = ((x - pond.x) / pond.rx) ** 2 + ((y - pond.y) / pond.ry) ** 2 < 1.15;
      if (inPond) continue;
      if (placed.some((p) => dist(p.x, p.y, x, y) < minGap)) continue;
      const item = place(x, y);
      placed.push(item);
    }
    return placed;
  }

  function reset() {
    state.day = 1;
    state.time = 0.12;
    state.elapsed = 0;
    state.over = false;
    state.won = false;
    state.gather = null;
    state.swing = 0;
    state.hurtFlash = 0;
    state.nightSpawned = 0;
    state.log = [];
    state.stats = { gathered: 0, built: 0, kills: 0, cooked: 0 };
    state.player = {
      x: WORLD.width / 2,
      y: WORLD.height / 2,
      vx: 0,
      vy: 0,
      face: -Math.PI / 2,
      health: PLAYER.maxHealth,
      hunger: PLAYER.maxHunger,
      warmth: PLAYER.maxWarmth,
      torch: false,
      moving: false,
      inv: { wood: 0, stone: 0, fiber: 0, berry: 0, meal: 0, meat: 0 },
    };
    state.trees = scatter(WORLD_GEN.trees, 110, (x, y) => node(KIND_TREE, x, y, 3, 'wood', 1));
    state.rocks = scatter(WORLD_GEN.rocks, 130, (x, y) => node(KIND_ROCK, x, y, 2, 'stone', 1));
    state.bushes = scatter(WORLD_GEN.bushes, 120, (x, y) => node(KIND_BUSH, x, y, 3, 'berry', 1));
    state.grass = scatter(WORLD_GEN.grass, 70, (x, y) => node(KIND_GRASS, x, y, 1, 'fiber', 2));
    state.mushrooms = scatter(WORLD_GEN.mushrooms, 130, (x, y) => node(KIND_MUSHROOM, x, y, 1, 'mushroom', 1));
    state.fires = [];
    state.shelters = [];
    state.wolves = [];
    state.particles = [];
  }

  function say(text) {
    state.log.unshift(text);
    if (state.log.length > 4) state.log.pop();
  }

  function addParticle(x, y, kind) {
    state.particles.push({ x, y, kind, life: 0.7, max: 0.7 });
  }

  /** Fraction of daylight right now: 1 at noon, 0 at midnight. */
  function daylight() {
    // time 0 = dawn, 0.25 = noon, 0.5 = dusk, 0.75 = midnight, 1 = dawn
    const t = state.time;
    if (t < 0.25) return 0.35 + (t / 0.25) * 0.65;
    if (t < 0.5) return 1 - ((t - 0.25) / 0.25) * 0.65;
    if (t < 0.75) return 0.35 - ((t - 0.5) / 0.25) * 0.35;
    return (t - 0.75) / 0.25 * 0.35;
  }

  function isNight() {
    return daylight() < 0.45;
  }

  function nearestNode(x, y, list, range) {
    let best = null;
    let bestD = range;
    for (const n of list) {
      if (n.hitsLeft <= 0) continue;
      const d = dist(x, y, n.x, n.y);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  function nearestGatherable(x, y) {
    const lists = [state.trees, state.rocks, state.bushes, state.grass, state.mushrooms];
    let best = null;
    let bestD = PLAYER.gatherRange;
    for (const list of lists) {
      const n = nearestNode(x, y, list, bestD);
      if (n) {
        bestD = dist(x, y, n.x, n.y);
        best = n;
      }
    }
    return best;
  }

  function canAfford(cost) {
    const inv = state.player.inv;
    return Object.entries(cost).every(([item, n]) => (inv[item] ?? 0) >= n);
  }

  function pay(cost) {
    const inv = state.player.inv;
    for (const [item, n] of Object.entries(cost)) inv[item] -= n;
  }

  function nearFire(x, y, radius) {
    return state.fires.some((f) => dist(x, y, f.x, f.y) < radius);
  }

  function craft(kind) {
    const p = state.player;
    if (kind === 'campfire') {
      if (!canAfford(COSTS.campfire)) {
        say('Campfire needs 5 wood and 2 stone.');
        return false;
      }
      pay(COSTS.campfire);
      state.fires.push({ x: p.x + Math.cos(p.face) * 44, y: p.y + Math.sin(p.face) * 44, lit: true });
      state.stats.built += 1;
      say('Campfire built — its light keeps the wolves back.');
      return true;
    }
    if (kind === 'torch') {
      if (p.torch) return false;
      if (!canAfford(COSTS.torch)) {
        say('Torch needs 2 wood and 1 fiber.');
        return false;
      }
      pay(COSTS.torch);
      p.torch = true;
      state.stats.built += 1;
      say('Torch lit — you carry your own light now.');
      return true;
    }
    if (kind === 'shelter') {
      if (!canAfford(COSTS.shelter)) {
        say('Shelter needs 8 wood and 4 fiber.');
        return false;
      }
      pay(COSTS.shelter);
      state.shelters.push({ x: p.x + Math.cos(p.face) * 52, y: p.y + Math.sin(p.face) * 52 });
      state.stats.built += 1;
      say('Shelter built — rest near it to heal.');
      return true;
    }
    if (kind === 'berryMeal' || kind === 'roastMeat') {
      if (!nearFire(p.x, p.y, 130)) {
        say('Cook at a campfire — stand close to the flames.');
        return false;
      }
      const cost = kind === 'berryMeal' ? COSTS.berryMeal : COSTS.roastMeat;
      if (!canAfford(cost)) {
        say(kind === 'berryMeal' ? 'A berry meal needs 2 berries.' : 'Roast meat needs 1 raw meat.');
        return false;
      }
      pay(cost);
      if (kind === 'berryMeal') {
        p.inv.meal += 1;
        say('Cooked a berry meal (+45 hunger).');
      } else {
        p.inv.meal += 1;
        say('Roasted the wolf meat (+34 hunger).');
      }
      state.stats.cooked += 1;
      return true;
    }
    return false;
  }

  function eatBest() {
    const p = state.player;
    if (p.inv.meal > 0) {
      p.inv.meal -= 1;
      p.hunger = clamp(p.hunger + FOOD.mealHunger, 0, PLAYER.maxHunger);
      p.health = clamp(p.health + FOOD.mealHealth, 0, PLAYER.maxHealth);
      say('Ate a cooked meal. Warm and full.');
      return true;
    }
    if (p.inv.berry > 0) {
      p.inv.berry -= 1;
      p.hunger = clamp(p.hunger + FOOD.berryHunger, 0, PLAYER.maxHunger);
      say('Ate berries (+18 hunger).');
      return true;
    }
    say('Nothing to eat — pick berries from the bushes.');
    return false;
  }

  function swingAxe(angle) {
    const p = state.player;
    p.swing = 0.28;
    p.swingAngle = angle;
    p.face = angle;
    let hitAnything = false;
    for (const w of state.wolves) {
      const d = dist(p.x, p.y, w.x, w.y);
      if (d > PLAYER.axeRange + WOLF.radius) continue;
      let diff = Math.atan2(w.y - p.y, w.x - p.x) - angle;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      if (Math.abs(diff) > PLAYER.axeArc / 2 + 0.3) continue;
      w.health -= PLAYER.axeDamage;
      w.flash = 0.15;
      addParticle(w.x, w.y, 'hit');
      hitAnything = true;
      if (w.health <= 0) {
        w.dead = true;
        state.stats.kills += 1;
        p.inv.meat += 2;
        say('Wolf down — 2 raw meat. Cook it at a fire.');
      }
    }
    return hitAnything;
  }

  function spawnWolves() {
    const want = Math.min(2 + state.day, 5);
    while (state.nightSpawned < want) {
      state.nightSpawned += 1;
      const angle = state.random.next() * TAU;
      const d = 620 + state.random.next() * 220;
      const p = state.player;
      state.wolves.push({
        x: clamp(p.x + Math.cos(angle) * d, 60, WORLD.width - 60),
        y: clamp(p.y + Math.sin(angle) * d, 60, WORLD.height - 60),
        health: WOLF.maxHealth,
        biteTimer: 0,
        flash: 0,
        dead: false,
        howl: 0,
      });
    }
    if (want > 0) say(`Night ${state.day}: something howls in the dark…`);
  }

  function step(dt, act) {
    const p = state.player;
    let events = 0;
    if (state.over || state.won) return events;
    state.elapsed += dt;

    // --- clock: one day per DAY_LENGTH seconds; dawn of day 6 is the win ---
    const prevTime = state.time;
    state.time += dt / DAY_LENGTH;
    if (state.time >= 1) {
      state.time -= 1;
      state.day += 1;
      state.nightSpawned = 0;
      if (state.day > DAYS_TO_WIN) {
        state.won = true;
        return EVENT_WIN;
      }
      say(`Day ${state.day} — the sun rises again.`);
    }
    // Night begins as daylight falls past the dusk line.
    if (prevTime < 0.55 && state.time >= 0.55 && state.day <= DAYS_TO_WIN) spawnWolves();

    // --- movement ---
    const mx = act.dx ?? 0;
    const my = act.dy ?? 0;
    const len = Math.hypot(mx, my);
    p.moving = len > 0.01;
    if (p.moving) {
      const nx = mx / (len || 1);
      const ny = my / (len || 1);
      p.x = clamp(p.x + nx * PLAYER.speed * dt, 24, WORLD.width - 24);
      p.y = clamp(p.y + ny * PLAYER.speed * dt, 24, WORLD.height - 24);
      p.face = Math.atan2(ny, nx);
      state.gather = null; // walking away stops gathering
    }

    // --- gathering: hold E (or click) near a node, yield after gatherTime ---
    if (act.gather) {
      const n = nearestGatherable(p.x, p.y);
      if (n) {
        p.face = Math.atan2(n.y - p.y, n.x - p.x);
        if (!state.gather || state.gather.node !== n) state.gather = { node: n, progress: 0 };
        state.gather.progress += dt / PLAYER.gatherTime;
        if (state.gather.progress >= 1) {
          state.gather.progress = 0;
          n.hitsLeft -= 1;
          if (n.kind === KIND_MUSHROOM) {
            // Mushrooms go straight to the belly: risky wild food.
            p.hunger = clamp(p.hunger + FOOD.mushroomHunger, 0, PLAYER.maxHunger);
            p.health = clamp(p.health + FOOD.mushroomHealth, 0, PLAYER.maxHealth);
            say('Ate a wild mushroom… (+20 hunger, -8 health).');
          } else {
            p.inv[n.yieldItem] = (p.inv[n.yieldItem] ?? 0) + n.yieldCount;
            state.stats.gathered += n.yieldCount;
            if (n.kind === KIND_BUSH && n.hitsLeft === 0) n.regrow = 60;
          }
          addParticle(n.x, n.y, 'gather');
          events |= EVENT_GATHER;
        }
      } else {
        state.gather = null;
      }
    } else if (!act.swing) {
      state.gather = null;
    }

    // --- axe swing ---
    if (act.swing && p.swing <= 0) {
      const angle = act.swingAngle ?? p.face;
      if (swingAxe(angle)) events |= EVENT_HIT;
    }
    if (p.swing > 0) p.swing -= dt;

    // --- crafting and eating ---
    if (act.craft) craft(act.craft);
    if (act.eat) eatBest();

    // --- berry bushes regrow ---
    for (const b of state.bushes) {
      if (b.hitsLeft === 0 && b.regrow > 0) {
        b.regrow -= dt;
        if (b.regrow <= 0) b.hitsLeft = 3;
      }
    }

    // --- hunger, warmth, cold, shelter rest ---
    p.hunger = clamp(p.hunger - PLAYER.hungerDrain * dt, 0, PLAYER.maxHunger);
    if (p.hunger <= 0) p.health -= PLAYER.starveDrain * dt;
    const night = isNight();
    const nearWarmFire = nearFire(p.x, p.y, LIGHT.fireWarmth);
    if (night && !nearWarmFire) {
      p.warmth = clamp(p.warmth - PLAYER.warmthDrainNight * dt, 0, PLAYER.maxWarmth);
      if (p.warmth <= 0) p.health -= PLAYER.coldDrain * dt;
    } else if (nearWarmFire) {
      p.warmth = clamp(p.warmth + PLAYER.warmthRegenFire * dt, 0, PLAYER.maxWarmth);
    } else if (!night) {
      p.warmth = clamp(p.warmth + 6 * dt, 0, PLAYER.maxWarmth);
    }
    if (state.shelters.some((s) => dist(p.x, p.y, s.x, s.y) < 120)) {
      p.health = clamp(p.health + PLAYER.shelterHeal * dt, 0, PLAYER.maxHealth);
    }

    // --- wolves: hunt the player, keep away from firelight, bite up close ---
    for (const w of state.wolves) {
      if (w.dead) continue;
      if (w.flash > 0) w.flash -= dt;
      if (w.biteTimer > 0) w.biteTimer -= dt;
      const d = dist(p.x, p.y, w.x, w.y);
      const nearFireNow = nearFire(w.x, w.y, WOLF.fireKeepAway);
      let dirX = 0;
      let dirY = 0;
      if (d < WOLF.senseRange && !nearFireNow) {
        dirX = (p.x - w.x) / (d || 1);
        dirY = (p.y - w.y) / (d || 1);
      } else if (nearFireNow) {
        // Circle the firelight, waiting for the survivor to step out.
        const f = state.fires[0];
        const fd = dist(w.x, w.y, f.x, f.y) || 1;
        dirX = (w.x - f.x) / fd;
        dirY = (w.y - f.y) / fd;
      } else {
        w.howl += dt;
        dirX = Math.cos(w.howl * 0.4);
        dirY = Math.sin(w.howl * 0.4);
      }
      w.x = clamp(w.x + dirX * WOLF.speed * dt, 24, WORLD.width - 24);
      w.y = clamp(w.y + dirY * WOLF.speed * dt, 24, WORLD.height - 24);
      if (d < WOLF.biteRange + PLAYER.radius && w.biteTimer <= 0) {
        w.biteTimer = WOLF.biteCooldown;
        p.health -= WOLF.biteDamage;
        p.hurtFlash = 0.35;
        addParticle(p.x, p.y, 'hit');
        say('A wolf bites you! (-9 health)');
        events |= EVENT_HIT;
      }
    }
    state.wolves = state.wolves.filter((w) => !w.dead);

    // --- fire smoke and ember particles ---
    for (const f of state.fires) {
      if (state.random.next() < dt * 6) {
        state.particles.push({
          x: f.x + state.random.range(-8, 8),
          y: f.y - 10,
          kind: 'smoke',
          life: 1.1,
          max: 1.1,
        });
      }
    }
    for (const pt of state.particles) {
      pt.life -= dt;
      if (pt.kind === 'smoke') pt.y -= 26 * dt;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);
    if (p.hurtFlash > 0) p.hurtFlash -= dt;

    // --- death ---
    if (p.health <= 0) {
      p.health = 0;
      state.over = true;
      return events | EVENT_OVER;
    }
    return events;
  }

  reset();
  return {
    state,
    reset,
    step,
    daylight,
    isNight,
    craft,
    eatBest,
    say,
    // Exposed for the screenshot scenes, which stage real play through these.
    nearestGatherable,
  };
}
