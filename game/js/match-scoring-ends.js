// match-scoring-ends.js — ends, hammer, and who is counting.
// Real curling structure: 8 stones a team an end, alternating deliveries,
// the team without hammer throws first, only the team with the stone closest
// to the button scores (one per stone closer than the opponent's best),
// a blank end keeps the hammer where it is, and a tied match plays an extra end.

import { distanceToButton, inTheHouse, inFreeGuardZone, SHEET } from './physics-stone-motion.js';

export const TEAMS = {
  ember: { id: 'ember', name: 'Emberjacks', short: 'EMBER', colour: '#e4572e', dark: '#9c3418', handle: '#f2762e' },
  north: { id: 'north', name: 'Northlight', short: 'NORTH', colour: '#2e6fd8', dark: '#1b4390', handle: '#4d8ef0' },
};
export const otherTeam = t => (t === 'ember' ? 'north' : 'ember');
export const STONES_PER_END = 8;

export function createMatch(totalEnds, playerTeam = 'ember') {
  return {
    totalEnds, playerTeam,
    end: 1, extraEnd: false,
    score: { ember: 0, north: 0 },
    endScores: [],                 // [{ember, north}] per finished end
    hammer: playerTeam,            // you start with last stone; defend it
    stonesThrown: { ember: 0, north: 0 },
    stones: [],
    phase: 'aim',                  // aim | sliding | endDone | matchDone
    lastEndSummary: '',
    winner: null,
  };
}

export function teamToThrow(match) {
  const thrown = match.stonesThrown.ember + match.stonesThrown.north;
  if (thrown >= STONES_PER_END * 2) return null;
  const first = otherTeam(match.hammer);
  return thrown % 2 === 0 ? first : match.hammer;
}

export function stonesRemaining(match, team) {
  return STONES_PER_END - match.stonesThrown[team];
}

// Who is counting right now, and how many — the live "shot rock" readout.
export function countingNow(stones) {
  const inHouse = stones.filter(s => s.live && inTheHouse(s))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  if (!inHouse.length) return { team: null, count: 0, shotRock: null };
  const best = inHouse[0];
  let count = 0;
  for (const s of inHouse) {
    if (s.team !== best.team) break;
    count++;
  }
  return { team: best.team, count, shotRock: best, inHouse };
}

export function scoreEnd(stones) {
  const { team, count } = countingNow(stones);
  return { team, points: team ? count : 0 };
}

// After a delivery settles: burn short stones, enforce the free-guard zone
// for the first four stones of the end, and report what happened.
export function settleDelivery(match, shooter, beforeSnapshot) {
  const notes = [];
  if (shooter.live && shooter.x < SHEET.farHogX) {
    shooter.live = false;
    notes.push('Burned — short of the hog line.');
  }
  const thrownTotal = match.stonesThrown.ember + match.stonesThrown.north;
  if (thrownTotal <= 4 && beforeSnapshot) {
    for (const before of beforeSnapshot) {
      if (before.team === shooter.team || !before.live) continue;
      if (!inFreeGuardZone(before)) continue;
      const now = match.stones.find(s => s.id === before.id);
      if (now && (!now.live || Math.hypot(now.x - before.x, now.y - before.y) > 0.9)) {
        // Opponent guard in the free-guard zone was removed too early:
        // restore it and pull the shooter, as the rulebook says.
        now.live = true; now.x = before.x; now.y = before.y; now.vx = 0; now.vy = 0;
        shooter.live = false;
        notes.push('Free-guard zone: guard restored, shooter pulled.');
      }
    }
  }
  return notes;
}

// Close the end, move the hammer, and decide whether the match is over.
export function finishEnd(match) {
  const { team, points } = scoreEnd(match.stones);
  const line = { ember: 0, north: 0 };
  if (team) line[team] = points;
  match.endScores.push(line);
  if (team) match.score[team] += points;

  const hammerTeam = match.hammer;
  let summary;
  if (!team) {
    summary = `Blank end — ${TEAMS[hammerTeam].name} keep the hammer.`;
    // hammer unchanged
  } else if (team === hammerTeam) {
    summary = `${TEAMS[team].name} score ${points} with hammer.`;
    match.hammer = otherTeam(team);
  } else {
    summary = `${TEAMS[team].name} steal ${points} without hammer!`;
    match.hammer = otherTeam(team);
  }
  match.lastEndSummary = summary;

  const lastRegulation = match.end >= match.totalEnds;
  if (lastRegulation && match.score.ember !== match.score.north) {
    match.winner = match.score.ember > match.score.north ? 'ember' : 'north';
    match.phase = 'matchDone';
  } else if (lastRegulation) {
    match.extraEnd = true;
    match.end += 1;
    match.phase = 'endDone';
    match.lastEndSummary += ' Tied — extra end!';
  } else {
    match.end += 1;
    match.phase = 'endDone';
  }
  return { team, points, summary };
}

export function startNextEnd(match) {
  match.stones = [];
  match.stonesThrown = { ember: 0, north: 0 };
  match.phase = 'aim';
}
