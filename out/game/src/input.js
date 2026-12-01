// Keyboard and mouse: WASD/arrows to move, E to gather, Space to swing the axe,
// click to gather or strike toward the mouse, 1-4 to craft and cook, Q to eat,
// P or Escape to pause, Enter or click to confirm on the title and end screens.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SWING = 4;
export const ACTION_EAT = 8;

const KEY_CRAFT = { Digit1: 'campfire', Digit2: 'torch', Digit3: 'shelter', Digit4: 'cook' };

export function createInput(canvas) {
  const held = new Set();
  const queue = [];
  let mouse = { x: 0, y: 0, down: false };
  let click = null;

  function codeOf(e) {
    return e.code;
  }

  function onKeyDown(e) {
    const code = codeOf(e);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
    if (e.repeat) return;
    held.add(code);
    if (code === 'Space' || code === 'Enter') queue.push({ type: 'action', action: code === 'Space' ? ACTION_SWING : ACTION_CONFIRM });
    else if (code === 'KeyP' || code === 'Escape') queue.push({ type: 'action', action: ACTION_PAUSE });
    else if (code === 'KeyQ') queue.push({ type: 'action', action: ACTION_EAT });
    else if (KEY_CRAFT[code]) queue.push({ type: 'craft', craft: KEY_CRAFT[code] });
  }

  function onKeyUp(e) {
    held.delete(codeOf(e));
  }

  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  }

  function onMouseDown(e) {
    onMouseMove(e);
    mouse.down = true;
    click = { x: mouse.x, y: mouse.y };
  }

  function onMouseUp() {
    mouse.down = false;
  }

  function onBlur() {
    held.clear();
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('blur', onBlur);

  function direction() {
    let x = 0;
    let y = 0;
    if (held.has('KeyA') || held.has('ArrowLeft')) x -= 1;
    if (held.has('KeyD') || held.has('ArrowRight')) x += 1;
    if (held.has('KeyW') || held.has('ArrowUp')) y -= 1;
    if (held.has('KeyS') || held.has('ArrowDown')) y += 1;
    const len = Math.hypot(x, y);
    return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
  }

  return {
    direction,
    gathering() {
      return held.has('KeyE') || mouse.down;
    },
    mouse() {
      return mouse;
    },
    /** One-shot actions since the last call: confirms, pauses, swings, crafts, eats, clicks. */
    takeActions() {
      const out = queue.splice(0, queue.length);
      if (click) {
        out.push({ type: 'click', x: click.x, y: click.y });
        click = null;
      }
      return out;
    },
  };
}
