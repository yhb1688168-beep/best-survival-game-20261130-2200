// Emberwild boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, play, paused,
// game over and win.
//
// ?seed=N fixes the island. ?shot=start|day|night|win (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, DAYS_TO_WIN, STEP, WORLD } from './config.js';
import { createRandom } from './random.js';
import { ACTION_CONFIRM, ACTION_EAT, ACTION_PAUSE, ACTION_SWING, createInput } from './input.js';
import { EVENT_OVER, EVENT_WIN, createWorld } from './world.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, createRenderer } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function cameraFor(state) {
  const p = state.player;
  const w = canvas.clientWidth || 1280;
  const h = canvas.clientHeight || 800;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  return {
    x: clamp(p.x - w / 2, 0, Math.max(0, WORLD.width - w)),
    y: clamp(p.y - h / 2, 0, Math.max(0, WORLD.height - h)),
  };
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world.daylight());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function nightsSurvived() {
    return world.state.won ? DAYS_TO_WIN : world.state.day - 1;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather wood and stone before dark.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    const nights = nightsSurvived();
    if (nights > best) {
      best = nights;
      saveBest(best);
    }
    announce(won ? 'You survived five nights!' : `Game over. You survived ${nights} nights.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    for (const a of actions) {
      if (a.type === 'action') {
        // Space starts the game from the title and end screens, and swings the axe in play.
        if ((a.action === ACTION_CONFIRM || a.action === ACTION_SWING) && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) startGame();
        else if (a.action === ACTION_PAUSE && screen === SCREEN_PLAY) {
          screen = SCREEN_PAUSED;
          announce('Paused.');
        } else if (a.action === ACTION_PAUSE && screen === SCREEN_PAUSED) {
          screen = SCREEN_PLAY;
          announce('Playing.');
        } else if (a.action === ACTION_SWING && screen === SCREEN_PLAY) {
          world.step(0, { dx: 0, dy: 0, swing: true, swingAngle: world.state.player.face });
        } else if (a.action === ACTION_EAT && screen === SCREEN_PLAY) {
          world.eatBest();
        }
      } else if (a.type === 'craft' && screen === SCREEN_PLAY) {
        if (a.craft === 'cook') {
          // Cook whatever is on hand: berries first, then raw meat.
          const p = world.state.player;
          if (p.inv.berry >= 2) world.craft('berryMeal');
          else world.craft('roastMeat');
        } else {
          world.craft(a.craft);
        }
      } else if (a.type === 'click') {
        if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
        else if (screen === SCREEN_PAUSED) {
          screen = SCREEN_PLAY;
          announce('Playing.');
        } else if (screen === SCREEN_PLAY) {
          // A click swings the axe toward the mouse.
          const cam = cameraFor(world.state);
          const wx = a.x + cam.x;
          const wy = a.y + cam.y;
          const p = world.state.player;
          world.step(0, { dx: 0, dy: 0, swing: true, swingAngle: Math.atan2(wy - p.y, wx - p.x) });
        }
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { dx: 0, dy: 0 });
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const dir = input.direction();
    const act = {
      dx: dir.x,
      dy: dir.y,
      gather: input.gathering(),
      swing: false,
    };
    const events = world.step(STEP, act);
    if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_WIN) endGame(true);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, world.daylight());
  }

  // Leaving the tab pauses a running game rather than letting wolves bite unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberwild. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
