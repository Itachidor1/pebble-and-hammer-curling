// ai-skip-planner.js — the opposing skip thinks before it throws.
// The AI does not pick a random shot: it builds a menu of real curling calls
// (draw to the button, draw behind cover, guard, freeze, take-out, peel),
// ghost-simulates every one through the same physics the player faces, grades
// the resulting house, and throws the best — with execution error scaled by
// difficulty, so a Club skip misses lines a Legend skip paints.

import { SHEET, simulateShot, distanceToButton, inTheHouse, clamp } from './physics-stone-motion.js';
import { countingNow, otherTeam, STONES_PER_END } from './match-scoring-ends.js';

export const DIFFICULTIES = {
  club:   { label: 'Club skip',   aimError: 0.011, weightError: 3.4, sweepSkill: 0.45 },
  pro:    { label: 'Pro skip',    aimError: 0.006, weightError: 2.0, sweepSkill: 0.75 },
  legend: { label: 'Legend skip', aimError: 0.003, weightError: 1.1, sweepSkill: 0.95 },
};

// How good is this house for `team`? Shot rock and counting stones dominate;
// guards in front of counting stones and buried stones are worth real points,
// because they are what makes the next shot hard.
export function gradeHouse(stones, team) {
  const foe = otherTeam(team);
  const { team: counting, count } = countingNow(stones);
  let grade = 0;
  if (counting === team) grade += 3.2 + count * 1.7;
  if (counting === foe) grade -= 3.2 + count * 1.7;
  for (const s of stones) {
    if (!s.live) continue;
    const d = distanceToButton(s);
    const sign = s.team === team ? 1 : -1;
    if (inTheHouse(s)) grade += sign * Math.max(0, 1.5 - d * 0.55);
    // A guard only matters if it sits on the line to something that counts.
    if (s.x > SHEET.farHogX && s.x < SHEET.teeX - 0.6 && Math.abs(s.y) < 1.6) {
      const protects = stones.some(o => o.live && o.team === s.team && inTheHouse(o)
        && Math.abs(o.y - s.y) < 0.85 && o.x > s.x);
      grade += sign * (protects ? 0.85 : 0.28);
    }
    if (s.x > SHEET.teeX + 1.4 && inTheHouse(s)) grade += sign * 0.2; // back weight, hard to remove
  }
  return grade;
}

function aimAt(from, tx, ty) { return Math.atan2(ty - from.y, tx - from.x); }

// Weight that stops a stone near x if thrown straight, from the friction model.
function drawWeightTo(targetX) {
  const dist = Math.max(4, targetX - SHEET.hackX);
  const speed = Math.sqrt(2 * 1.12 * dist) * 1.01;
  return clamp((speed - 2.2) / 0.101, 18, 96);
}

export function planAiShot(match, shooter, difficultyKey, rng = Math.random) {
  const team = shooter.team, foe = otherTeam(team);
  const diff = DIFFICULTIES[difficultyKey] || DIFFICULTIES.pro;
  const stonesLeft = STONES_PER_END - match.stonesThrown[team];
  const lastStone = stonesLeft === 1;
  const candidates = [];
  const add = (call, tx, ty, weight, turn) => {
    // Aim wide of the target by the expected curl so the stone bends onto it.
    const curlAllowance = turn * clamp(weight < 60 ? 0.85 : 0.3, 0, 1);
    candidates.push({
      call, turn, weight,
      aim: aimAt(shooter, tx, ty - curlAllowance),
    });
  };

  // Draws: button, both sides of the four-foot, behind existing cover.
  for (const turn of [1, -1]) {
    add('Draw to the button', SHEET.teeX, 0, drawWeightTo(SHEET.teeX), turn);
    add('Draw to the four-foot', SHEET.teeX - 0.4, turn * 0.75, drawWeightTo(SHEET.teeX - 0.2), turn);
    add('Draw top of the house', SHEET.teeX - 1.35, turn * 0.5, drawWeightTo(SHEET.teeX - 1.2), turn);
  }
  // Guards: centre and corner, early in the end or to protect shot rock.
  const counting = countingNow(match.stones);
  if (!lastStone) {
    add('Centre guard', SHEET.teeX - 3.1, 0, drawWeightTo(SHEET.teeX - 3.0), 1);
    add('Corner guard', SHEET.teeX - 2.9, 1.25, drawWeightTo(SHEET.teeX - 2.8), -1);
    add('Corner guard', SHEET.teeX - 2.9, -1.25, drawWeightTo(SHEET.teeX - 2.8), 1);
  }
  // Take-outs and freezes on every opponent stone that matters.
  for (const s of match.stones) {
    if (!s.live || s.team !== foe) continue;
    if (inTheHouse(s)) {
      add('Take-out', s.x, s.y, 84, s.y > 0 ? -1 : 1);
      add('Hit and roll', s.x - 0.1, s.y + (s.y > 0 ? -0.35 : 0.35), 74, s.y > 0 ? 1 : -1);
      add('Freeze to shot rock', s.x - 0.95, s.y, drawWeightTo(s.x - 0.8), s.y > 0 ? -1 : 1);
    } else if (s.x > SHEET.farHogX && Math.abs(s.y) < 1.7 && match.stonesThrown[team] >= 2) {
      add('Peel the guard', s.x, s.y, 88, 1);
    }
  }
  // With hammer and last stone, a draw for the win outranks everything else
  // in the grading below; without hammer late, force the blank-or-one game.
  let best = null;
  for (const c of candidates) {
    const sim = simulateShot(match.stones, shooter, c.aim, c.weight, c.turn, null);
    let grade = gradeHouse(sim.stones, team);
    if (lastStone && match.hammer === team) grade += counting.team === team ? 0 : 0.6;
    if (c.call.includes('guard') && counting.team === team) grade += 0.5;
    if (!best || grade > best.grade) best = { ...c, grade };
  }

  // Execution error: the skip calls the right shot, the arm is human.
  const gauss = () => (rng() + rng() + rng() - 1.5) / 1.5;
  return {
    call: best.call,
    aim: best.aim + gauss() * diff.aimError * 2.2,
    weight: clamp(best.weight + gauss() * diff.weightError, 16, 98),
    turn: best.turn,
    plannedGrade: best.grade,
  };
}

// While its stone slides, the AI sweeps when the line needs help: short of
// weight, or curling away from the called target.
export function aiShouldSweep(stone, plan, difficultyKey, rng = Math.random) {
  const diff = DIFFICULTIES[difficultyKey] || DIFFICULTIES.pro;
  if (rng() > diff.sweepSkill) return false;
  const speed = Math.hypot(stone.vx, stone.vy);
  const projectedStopX = stone.x + (speed * speed) / (2 * 1.12);
  const wantsDistance = plan.weight < 68 && projectedStopX < SHEET.teeX - 0.4;
  const curlingOff = Math.abs(stone.y) > 1.15 && stone.x > SHEET.farHogX - 3;
  return wantsDistance || curlingOff;
}
