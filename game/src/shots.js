// The screenshot scenes behind ?shot=start|day|night|win.
// Each one plays the real rules forward from a fresh world with a simple autopilot
// (walk to the nearest needed resource, gather it, build a fire before dark, swing
// at any wolf that gets close), so the frame is what real play looks like and the
// same seed always gives the same frame. The win scene fast-forwards to the dawn
// of day 6 through the real day rollover, with a fire and shelter already built.
import { COSTS, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

/** The autopilot's next action for this world: move, gather, craft, eat, swing. */
function autopilot(world) {
  const state = world.state;
  const p = state.player;
  const act = { dx: 0, dy: 0, gather: false, swing: false, swingAngle: 0, craft: null, eat: false };

  // A wolf up close is the first priority: swing at it.
  let threat = null;
  let threatD = 110;
  for (const w of state.wolves) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d < threatD) {
      threatD = d;
      threat = w;
    }
  }
  if (threat) {
    act.swing = true;
    act.swingAngle = Math.atan2(threat.y - p.y, threat.x - p.x);
    return act;
  }
  if ((p.health < 55 || p.hunger < 35) && (p.inv.berry > 0 || p.inv.meal > 0)) {
    act.eat = true;
    return act;
  }
  // At night, huddle by the fire: the wolves will not step into its light, and
  // the cold cannot reach you there. Gathering can wait for morning.
  if (world.isNight() && state.fires.length > 0) {
    const f = state.fires[0];
    const d = Math.hypot(f.x - p.x, f.y - p.y);
    if (d > 70) {
      act.dx = (f.x - p.x) / (d || 1);
      act.dy = (f.y - p.y) / (d || 1);
    }
    return act;
  }
  // Build a campfire before dark, as soon as the wood and stone are in hand.
  if (state.fires.length === 0 && p.inv.wood >= COSTS.campfire.wood && p.inv.stone >= COSTS.campfire.stone) {
    act.craft = 'campfire';
    return act;
  }
  // Walk to whatever the camp still needs most, and gather it.
  const needWood = p.inv.wood < 8;
  const needStone = p.inv.stone < 4;
  const needFiber = p.inv.fiber < 6;
  const needBerry = p.inv.berry < 4;
  const lists = [];
  if (needWood) lists.push(state.trees);
  if (needStone) lists.push(state.rocks);
  if (needBerry) lists.push(state.bushes);
  if (needFiber) lists.push(state.grass);
  if (lists.length === 0) lists.push(state.trees, state.bushes);
  let target = null;
  let targetD = Infinity;
  for (const list of lists) {
    for (const n of list) {
      if (n.hitsLeft <= 0) continue;
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d < targetD) {
        targetD = d;
        target = n;
      }
    }
  }
  if (target) {
    if (targetD < 60) act.gather = true;
    else {
      act.dx = (target.x - p.x) / (targetD || 1);
      act.dy = (target.y - p.y) / (targetD || 1);
    }
  }
  return act;
}

function runFor(world, seconds, stopOnWin = true) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, autopilot(world));
    if (events & EVENT_OVER) return 'over';
    if (stopOnWin && events & EVENT_WIN) return 'win';
  }
  return 'play';
}

/**
 * Set `world` to the named scene (start, day, night or win; any other name is start)
 * and return the screen to draw over it and the best nights to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'day' && name !== 'night' && name !== 'win') {
    for (let i = 0; i < 5 / STEP; i += 1) world.step(STEP, { dx: 0, dy: 0 });
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'day') {
    runFor(world, 20);
    world.state.time = 0.28; // late morning: bright, everything readable
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'night') {
    // Gather and build through the first day, then step into the night: the world
    // spawns its wolves itself as dusk falls, and the fire keeps them circling.
    const result = runFor(world, 48);
    if (result !== 'play') return { screen: result === 'over' ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // Win: a fire and a shelter stand, the pack is full, and the last night ends.
  const p = world.state.player;
  p.inv.wood = 12;
  p.inv.stone = 6;
  p.inv.fiber = 8;
  p.inv.berry = 6;
  p.inv.meal = 2;
  p.inv.meat = 2;
  world.state.fires.push({ x: p.x + 60, y: p.y + 30, lit: true });
  world.state.shelters.push({ x: p.x - 70, y: p.y + 40 });
  world.state.stats = { gathered: 41, built: 4, kills: 3, cooked: 3 };
  world.state.day = 5;
  world.state.time = 0.985;
  runFor(world, 3, false);
  return { screen: SCREEN_WIN, best: 5 };
}
