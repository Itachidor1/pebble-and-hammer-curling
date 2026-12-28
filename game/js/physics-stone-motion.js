// physics-stone-motion.js — granite on pebbled ice.
// A stone is slowed by kinetic friction, bent sideways by its own rotation
// (the curl grows as the stone slows, exactly when a draw starts to bite),
// and trades momentum with any stone it touches. Sweeping is applied from
// sweeping-brush.js as a temporary friction/curl modifier on the live stone.

export const SHEET = {
  length: 30,            // hack end (x=0) to back boards (x=30), in sheet units
  halfWidth: 3.55,       // centre line to side line
  hackX: 1.6,            // where every delivery starts
  nearHogX: 6.4,
  farHogX: 22.7,         // a stone that stops short of here is burned
  teeX: 26.4,            // centre of the house (the button)
  backLineX: 28.9,
  houseRadius: 2.25,     // outer ring; exaggerated a touch so the house reads
  stoneRadius: 0.42,
};

export const FRICTION = 1.12;        // units/s^2 of ice drag on an unswept stone
export const CURL_STRENGTH = 0.052;  // lateral accel scale from rotation
export const RESTITUTION = 0.93;     // granite-on-granite bounciness

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++, team, x, y, vx: 0, vy: 0,
    angle: Math.random() * Math.PI * 2, spin: 0,
    live: true, delivered: false, swept: 0,
  };
}

export function stoneSpeed(s) { return Math.hypot(s.vx, s.vy); }
export function distanceToButton(s) { return Math.hypot(s.x - SHEET.teeX, s.y); }
export function inTheHouse(s) { return distanceToButton(s) <= SHEET.houseRadius + SHEET.stoneRadius * 0.55; }
export function inFreeGuardZone(s) {
  return s.live && s.x > SHEET.farHogX && s.x < SHEET.teeX && !inTheHouse(s);
}

// Weight (0..100 on the meter) -> launch speed. 52 is dead draw weight to the
// button, ~45 a guard in front of the house, 80+ a firm take-out.
export function weightToSpeed(weight) { return 2.2 + weight * 0.101; }
export function speedToWeight(speed) { return (speed - 2.2) / 0.101; }

export function launchStone(stone, aimAngle, weight, turn) {
  const speed = weightToSpeed(weight);
  stone.vx = Math.cos(aimAngle) * speed;
  stone.vy = Math.sin(aimAngle) * speed;
  stone.spin = turn;                 // +1 clockwise handle, -1 counter, 0 straight
  stone.delivered = true;
  stone.angle = aimAngle + (turn > 0 ? -0.5 : turn < 0 ? 0.5 : 0);
}

// One physics step for every live stone. `sweep` = {stoneId, intensity 0..1}
// while the brushes are down on that stone: swept ice is slicker and straighter.
export function stepStones(stones, dt, sweep, events) {
  const sub = 4, h = dt / sub;
  for (let k = 0; k < sub; k++) {
    for (const s of stones) {
      if (!s.live) continue;
      const speed = stoneSpeed(s);
      if (speed <= 0) continue;
      const swept = sweep && sweep.stoneId === s.id ? sweep.intensity : 0;
      if (swept > 0) s.swept += h * swept;
      const drag = FRICTION * (1 - 0.18 * swept);
      // Curl: perpendicular to travel, stronger as the stone slows and the
      // running band grips; sweeping mostly kills it, which is the point.
      const grip = Math.max(0, 1 - speed / 11);
      const curl = s.spin * CURL_STRENGTH * (0.35 + grip) * (1 - 0.72 * swept);
      const ux = s.vx / speed, uy = s.vy / speed;
      s.vx += (-uy * curl - ux * drag) * h;
      s.vy += (ux * curl - uy * drag) * h;
      if (stoneSpeed(s) < drag * h * 1.15 && speed < 0.35) { s.vx = 0; s.vy = 0; }
      s.x += s.vx * h; s.y += s.vy * h;
      s.angle += s.spin * h * (0.55 + speed * 0.06);
      if (Math.abs(s.y) > SHEET.halfWidth + SHEET.stoneRadius * 0.4 || s.x > SHEET.backLineX + 0.55) {
        if (s.live && events) events.push({ type: 'out', stone: s });
        s.live = false; s.vx = 0; s.vy = 0;
      }
    }
    resolveStoneCollisions(stones, events);
  }
}

// Equal-mass elastic collisions: the normal component of velocity swaps,
// scaled by restitution, so a nose hit drives the target straight back and
// the shooter dies, while a thin hit rolls the shooter sideways — the two
// shots every take-out plan is built on.
export function resolveStoneCollisions(stones, events) {
  const min = SHEET.stoneRadius * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i]; if (!a.live) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j]; if (!b.live) continue;
      let dx = b.x - a.x, dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      if (d >= min || d === 0) continue;
      dx /= d; dy /= d;
      const overlap = (min - d) / 2;
      a.x -= dx * overlap; a.y -= dy * overlap;
      b.x += dx * overlap; b.y += dy * overlap;
      const rel = (a.vx - b.vx) * dx + (a.vy - b.vy) * dy;
      if (rel <= 0) continue;
      const impulse = rel * (1 + RESTITUTION) / 2;
      a.vx -= impulse * dx; a.vy -= impulse * dy;
      b.vx += impulse * dx; b.vy += impulse * dy;
      // A struck stone picks up a whisper of the shooter's rotation.
      b.spin = clamp(b.spin + a.spin * 0.25, -1, 1);
      if (events) events.push({ type: 'hit', a, b, power: rel });
    }
  }
}

export function anyStoneMoving(stones) {
  return stones.some(s => s.live && stoneSpeed(s) > 0.02);
}

export function cloneStones(stones) {
  return stones.map(s => ({ ...s }));
}

// Ghost-simulate a delivery (no rendering) — used for the player's dotted
// predicted line and by the AI skip to grade candidate shots.
export function simulateShot(stones, shooter, aimAngle, weight, turn, sweepPlan) {
  const sim = cloneStones(stones);
  const shot = sim.find(s => s.id === shooter.id) || sim[sim.length - 1];
  launchStone(shot, aimAngle, weight, turn);
  const path = [{ x: shot.x, y: shot.y }];
  let t = 0;
  while (anyStoneMoving(sim) && t < 16) {
    const sweep = sweepPlan && sweepPlan(shot, t) ? { stoneId: shot.id, intensity: 0.9 } : null;
    stepStones(sim, 1 / 60, sweep, null);
    t += 1 / 60;
    if (path.length === 0 || Math.hypot(shot.x - path[path.length - 1].x, shot.y - path[path.length - 1].y) > 0.55) {
      path.push({ x: shot.x, y: shot.y });
    }
  }
  return { stones: sim, shot, path, seconds: t };
}

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
