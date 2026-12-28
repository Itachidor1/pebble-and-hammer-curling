// input-aim-weight.js — mouse and keyboard, mapped to a curling delivery.
// Mouse positions the skip's broom (the aim point), wheel / arrow keys set
// weight, Q/E choose the handle turn, SPACE releases and then becomes the
// sweep hold while the stone runs. Clicks are reported in canvas coordinates
// so menus and buttons can share the same surface.

import { fromPx, VIEW } from './render-ice-sheet.js';
import { clamp } from './physics-stone-motion.js';

export class DeliveryInput {
  constructor(canvas, hooks) {
    this.hooks = hooks;
    this.mouse = { x: 900, y: 316, down: false };
    this.sweepHeld = false;
    this.keys = new Set();

    const toCanvas = e => {
      const rect = canvas.getBoundingClientRect();
      return [
        (e.clientX - rect.left) * (VIEW.w / rect.width),
        (e.clientY - rect.top) * (VIEW.h / rect.height),
      ];
    };

    canvas.addEventListener('mousemove', e => {
      const [x, y] = toCanvas(e);
      this.mouse.x = x; this.mouse.y = y;
      hooks.onAimMove(fromPx(x, y));
    });
    canvas.addEventListener('mousedown', e => {
      const [x, y] = toCanvas(e);
      this.mouse.down = true;
      this.sweepHeld = true;
      hooks.onPress(x, y);
    });
    window.addEventListener('mouseup', () => {
      this.mouse.down = false;
      if (!this.keys.has(' ')) this.sweepHeld = false;
    });
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      hooks.onWeightDelta(e.deltaY < 0 ? 1.6 : -1.6);
    }, { passive: false });
    canvas.addEventListener('touchstart', e => {
      const t = e.touches[0];
      const [x, y] = toCanvas(t);
      this.mouse.x = x; this.mouse.y = y; this.sweepHeld = true;
      hooks.onAimMove(fromPx(x, y));
      hooks.onPress(x, y);
    }, { passive: true });
    canvas.addEventListener('touchmove', e => {
      const t = e.touches[0];
      const [x, y] = toCanvas(t);
      hooks.onAimMove(fromPx(x, y));
    }, { passive: true });
    canvas.addEventListener('touchend', () => { this.sweepHeld = false; });

    window.addEventListener('keydown', e => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(key);
      if (key === ' ') { this.sweepHeld = true; hooks.onReleaseKey(); }
      else if (key === 'q') hooks.onTurnDelta(-1);
      else if (key === 'e') hooks.onTurnDelta(1);
      else if (key === 'ArrowUp' || key === 'w') hooks.onWeightDelta(2);
      else if (key === 'ArrowDown' || key === 's') hooks.onWeightDelta(-2);
      else if (key === 'ArrowLeft' || key === 'a') hooks.onAimNudge(-0.12);
      else if (key === 'ArrowRight' || key === 'd') hooks.onAimNudge(0.12);
      else if (key === 'h') hooks.onToggleHelp();
      else if (key === 'p' || key === 'Escape') hooks.onTogglePause();
      else if (key === 'm') hooks.onToggleMute();
      else if (key === 'r') hooks.onRestart();
      else if (key === 'Enter') hooks.onConfirm();
    });
    window.addEventListener('keyup', e => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      this.keys.delete(key);
      if (key === ' ' && !this.mouse.down) this.sweepHeld = false;
    });
  }
}

// Name the shot the current weight + line describes, the way a skip calls it.
export function callTheShot(weight, aimTarget, stones, foeTeam) {
  const nearStone = stones.find(s => s.live && s.team === foeTeam
    && Math.hypot(s.x - aimTarget.x, s.y - aimTarget.y) < 1.1);
  if (weight >= 90) return nearStone ? 'PEEL — clear the guard' : 'PEEL weight';
  if (weight >= 74) return nearStone ? 'TAKE-OUT on the nose' : 'TAKE-OUT weight';
  if (weight >= 63) return 'HIT AND ROLL';
  if (weight >= 49) return nearStone ? 'FREEZE to their stone' : 'DRAW to the house';
  if (weight >= 43) return 'GUARD — protect the house';
  if (weight >= 38) return 'SHORT GUARD — hog-line risk';
  return 'TOO LIGHT — hog-line trouble';
}

export function clampWeight(w) { return clamp(w, 8, 100); }
