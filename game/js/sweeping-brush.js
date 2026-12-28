// sweeping-brush.js — the brushes, and what they do to the line.
// Holding sweep while your stone slides warms the pebble in front of it:
// friction drops (the stone travels farther) and curl mostly dies (the line
// straightens). Every sweep leaves a polished trail on the ice that fades
// slowly, so a screenshot can show where the brushes have been working.

export class SweepBrush {
  constructor() {
    this.active = false;        // brushes down right now
    this.intensity = 0;         // 0..1, ramps up while held, decays when lifted
    this.trail = [];            // polished streaks {x, y, angle, age, width}
    this.spray = [];            // ice crystals kicked up {x,y,vx,vy,age}
    this.side = 1;              // which side of the stone the brush works
    this.phase = 0;             // brush stroke oscillation
  }

  setHeld(held) { this.active = held; }

  update(dt, stone) {
    this.intensity = clamp01(this.intensity + (this.active && stone ? dt * 3.2 : -dt * 2.4));
    this.phase += dt * (this.intensity > 0.1 ? 17 : 2);
    for (const t of this.trail) t.age += dt;
    this.trail = this.trail.filter(t => t.age < 14);
    for (const p of this.spray) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; }
    this.spray = this.spray.filter(p => p.age < 0.7);

    if (stone && this.intensity > 0.25 && Math.hypot(stone.vx, stone.vy) > 0.4) {
      const speed = Math.hypot(stone.vx, stone.vy);
      const ux = stone.vx / speed, uy = stone.vy / speed;
      // Polished streak just ahead of the running band.
      this.trail.push({
        x: stone.x + ux * 0.55, y: stone.y + uy * 0.55,
        angle: Math.atan2(uy, ux), age: 0, width: 0.34 + this.intensity * 0.3,
      });
      if (this.trail.length > 420) this.trail.splice(0, this.trail.length - 420);
      for (let i = 0; i < 3; i++) {
        this.spray.push({
          x: stone.x + ux * 0.6 + (Math.random() - 0.5) * 0.5,
          y: stone.y + uy * 0.6 + (Math.random() - 0.5) * 0.5,
          vx: ux * 0.6 + (Math.random() - 0.5) * 1.6,
          vy: uy * 0.6 + (Math.random() - 0.5) * 1.6,
          age: 0,
        });
      }
    }
  }

  // Physics hook: what the ice feels like under this stone right now.
  effectFor(stone) {
    return stone && this.intensity > 0.05
      ? { stoneId: stone.id, intensity: this.intensity }
      : null;
  }

  clearTrail() { this.trail = []; this.spray = []; }
}

function clamp01(v) { return Math.max(0, Math.min(1, v)); }
