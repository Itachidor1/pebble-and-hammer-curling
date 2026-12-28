// main-match-loop.js — Pebble & Hammer: a full curling match against an AI skip.
// Six ends (4/6/8 selectable), 8 stones a side an end, hammer and blank-end
// rules, free-guard zone, extra end on a tie. You aim with the mouse, set
// weight and handle, release, then sweep your own stone home — while the
// Northlight skip plans draws, guards, freezes and take-outs by simulation.

import {
  SHEET, makeStone, launchStone, stepStones, anyStoneMoving, stoneSpeed,
  simulateShot, cloneStones, clamp,
} from './physics-stone-motion.js';
import {
  TEAMS, otherTeam, createMatch, teamToThrow, countingNow,
  settleDelivery, finishEnd, startNextEnd,
} from './match-scoring-ends.js';
import { SweepBrush } from './sweeping-brush.js';
import { planAiShot, aiShouldSweep, DIFFICULTIES } from './ai-skip-planner.js';
import { drawScene, VIEW } from './render-ice-sheet.js';
import { DeliveryInput, callTheShot, clampWeight } from './input-aim-weight.js';
import { IceAudio } from './audio-ice-sounds.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.w; canvas.height = VIEW.h;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const G = {
  screen: 'menu',                 // menu | play | help | paused
  menuEnds: 6,
  difficulty: 'pro',
  match: createMatch(6),
  turnTeam: 'north',
  currentStone: null,
  slidingStone: null,
  aimTarget: { x: SHEET.teeX, y: -0.8 },
  weight: 52,
  turn: 1,
  shotCall: 'DRAW to the house',
  predictedPath: [],
  brush: new SweepBrush(),
  audio: new IceAudio(),
  message: 'Welcome to Sheet 3. The ice is keen and the house is waiting.',
  hint: 'Pick your match length and the AI skip, then take the ice.',
  banner: null,
  aiTimer: 0,
  settleTimer: 0,
  bannerTimer: 0,
  beforeSnapshot: null,
  aiPlan: null,
  frozen: false,
  time: 0,
};

function say(message, hint) {
  G.message = message;
  if (hint) G.hint = hint;
  if (statusEl) statusEl.textContent = message;
}

function aimAngle() {
  return Math.atan2(G.aimTarget.y - 0, G.aimTarget.x - SHEET.hackX);
}

function refreshPrediction() {
  if (!G.currentStone || G.match.phase !== 'aim') { G.predictedPath = []; return; }
  const sim = simulateShot(G.match.stones, G.currentStone, aimAngle(), G.weight, G.turn, null);
  G.predictedPath = sim.path;
  G.shotCall = callTheShot(G.weight, G.aimTarget, G.match.stones, otherTeam(G.match.playerTeam));
}

function beginDelivery() {
  const m = G.match;
  G.turnTeam = teamToThrow(m);
  if (!G.turnTeam) return;
  G.currentStone = makeStone(G.turnTeam, SHEET.hackX, 0);
  m.stones.push(G.currentStone);
  m.phase = 'aim';
  G.slidingStone = null;
  G.brush.clearTrail();
  if (G.turnTeam === m.playerTeam) {
    G.aimTarget = { x: SHEET.teeX, y: G.turn > 0 ? -0.85 : 0.85 };
    G.weight = 52;
    const counting = countingNow(m.stones);
    say(
      counting.team === m.playerTeam
        ? `Your stone. You're counting ${counting.count} — protect it or add another.`
        : counting.team
          ? `Your stone. Northlight count ${counting.count}; draw in, freeze, or take it out.`
          : 'Your stone. The house is open — draw to the button or set a guard.',
      'Mouse aims · wheel/↑↓ weight · Q/E handle · SPACE release, then hold to sweep.');
    refreshPrediction();
  } else {
    G.aiPlan = planAiShot(m, G.currentStone, G.difficulty);
    G.aiTimer = 1.15;
    say(`Northlight skip calls: ${G.aiPlan.call}.`,
      `${DIFFICULTIES[G.difficulty].label} is reading the ice…`);
    G.predictedPath = [];
  }
}

function releaseStone(aim, weight, turn, callLabel) {
  const m = G.match;
  G.beforeSnapshot = cloneStones(m.stones);
  launchStone(G.currentStone, aim, weight, turn);
  m.stonesThrown[G.turnTeam] += 1;
  m.phase = 'sliding';
  G.slidingStone = G.currentStone;
  G.predictedPath = [];
  G.audio.ensure();
  G.audio.releaseWhoosh();
  say(
    G.turnTeam === m.playerTeam
      ? `${callLabel || G.shotCall} away — sweep it home!`
      : `Northlight throw the ${callLabel || 'shot'}. Watch the line.`,
    G.turnTeam === m.playerTeam
      ? 'Hold SPACE or mouse to sweep: farther and straighter. Lift off to let it curl.'
      : 'Their sweepers will judge the weight…');
}

function afterStoneSettles() {
  const m = G.match;
  const notes = settleDelivery(m, G.slidingStone, G.beforeSnapshot);
  const counting = countingNow(m.stones);
  const thrown = m.stonesThrown.ember + m.stonesThrown.north;
  G.slidingStone = null;
  G.currentStone = null;
  if (thrown >= 16) {
    const { summary } = finishEnd(m);
    G.audio.endSting(counting.team === m.playerTeam);
    G.banner = {
      title: m.phase === 'matchDone' ? 'Match decided' : `End ${m.endScores.length} scored`,
      sub: `${summary}  Emberjacks ${m.score.ember} — ${m.score.north} Northlight.`,
    };
    G.bannerTimer = m.phase === 'matchDone' ? 0 : 3.4;
    say(summary, m.phase === 'matchDone' ? '' : 'Next end coming up — hammer marked on the scoreboard.');
    return;
  }
  if (notes.length) say(notes[0], 'Rulebook applied. Next stone.');
  beginDelivery();
}

function startMatch() {
  G.match = createMatch(G.menuEnds);
  G.screen = 'play';
  G.banner = null;
  G.brush.clearTrail();
  say('End 1. Northlight throw first — you hold the hammer, last stone of the end.',
    'Blank the end to keep hammer, or score big and hand it over.');
  beginDelivery();
}

function update(dt) {
  G.time += dt;
  const m = G.match;
  if (G.screen !== 'play' || G.frozen) return;

  if (G.banner && m.phase === 'endDone') {
    G.bannerTimer -= dt;
    if (G.bannerTimer <= 0) {
      G.banner = null;
      startNextEnd(m);
      say(`End ${m.end}${m.extraEnd ? ' — extra end, winner takes it' : ''}. ${TEAMS[m.hammer].name} have hammer.`,
        'First stone sets the shape of the end: guard, draw, or come around.');
      beginDelivery();
    }
    return;
  }
  if (m.phase === 'matchDone') return;

  if (m.phase === 'aim' && G.turnTeam !== m.playerTeam) {
    G.aiTimer -= dt;
    if (G.aiTimer <= 0 && G.aiPlan) {
      releaseStone(G.aiPlan.aim, G.aiPlan.weight, G.aiPlan.turn, G.aiPlan.call.toLowerCase());
    }
  }

  if (m.phase === 'sliding' && G.slidingStone) {
    const mine = G.slidingStone.team === m.playerTeam;
    const held = mine ? input.sweepHeld : aiShouldSweep(G.slidingStone, G.aiPlan || { weight: 52 }, G.difficulty);
    G.brush.setHeld(held);
    G.brush.update(dt, G.slidingStone);
    const events = [];
    stepStones(m.stones, dt, G.brush.effectFor(G.slidingStone), events);
    for (const e of events) {
      if (e.type === 'hit') G.audio.stoneClack(e.power);
      if (e.type === 'out') say('Through the house and out the back — that one is gone.', 'Weight is everything on keen ice.');
    }
    G.audio.updateSlide(stoneSpeed(G.slidingStone), G.brush.intensity);
    if (!anyStoneMoving(m.stones)) {
      G.settleTimer += dt;
      G.brush.setHeld(false);
      G.audio.updateSlide(0, 0);
      if (G.settleTimer > 0.75) { G.settleTimer = 0; afterStoneSettles(); }
    } else {
      G.settleTimer = 0;
    }
  } else {
    G.brush.update(dt, null);
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last || now)) / 1000);
  frame.last = now;
  update(dt);
  drawScene(ctx, G);
  requestAnimationFrame(frame);
}

// ---- input wiring -----------------------------------------------------------
const input = new DeliveryInput(canvas, {
  onAimMove([x, y]) {
    if (G.screen !== 'play' || G.match.phase !== 'aim' || G.turnTeam !== G.match.playerTeam) return;
    G.aimTarget = { x: clamp(x, 8, SHEET.length), y: clamp(y, -SHEET.halfWidth, SHEET.halfWidth) };
    refreshPrediction();
  },
  onAimNudge(dy) {
    G.aimTarget.y = clamp(G.aimTarget.y + dy, -SHEET.halfWidth, SHEET.halfWidth);
    refreshPrediction();
  },
  onWeightDelta(d) {
    if (G.screen !== 'play') return;
    G.weight = clampWeight(G.weight + d);
    refreshPrediction();
  },
  onTurnDelta(d) {
    G.turn = clamp(G.turn + d, -1, 1);
    if (G.turn !== 0) G.aimTarget.y = G.turn > 0 ? -Math.abs(G.aimTarget.y || 0.85) : Math.abs(G.aimTarget.y || 0.85);
    refreshPrediction();
  },
  onReleaseKey() {
    G.audio.ensure();
    if (G.screen === 'menu') { startMatch(); return; }
    if (G.banner && G.match.phase === 'endDone') { G.bannerTimer = 0; return; }
    if (G.screen === 'play' && G.match.phase === 'aim' && G.turnTeam === G.match.playerTeam) {
      releaseStone(aimAngle(), G.weight, G.turn);
    }
  },
  onConfirm() {
    if (G.screen === 'menu') startMatch();
    else if (G.match.phase === 'matchDone') { G.screen = 'menu'; G.match = createMatch(G.menuEnds); }
  },
  onToggleHelp() {
    G.screen = G.screen === 'help' ? (G.match.phase === 'matchDone' ? 'play' : 'play') : 'help';
  },
  onTogglePause() {
    if (G.screen === 'play') G.screen = 'paused';
    else if (G.screen === 'paused') G.screen = 'play';
  },
  onToggleMute() {
    G.audio.ensure();
    say(G.audio.toggleMute() ? 'Sound off.' : 'Sound on — granite, brushes and all.', G.hint);
  },
  onRestart() {
    G.screen = 'menu';
    G.match = createMatch(G.menuEnds);
    G.banner = null;
    say('New match. Pick your ends and the AI skip.', 'H for how an end is won.');
  },
  onPress(x, y) {
    G.audio.ensure();
    if (G.screen === 'help') { G.screen = 'play'; return; }
    if (G.screen === 'menu') {
      // Ends selector (y 348), difficulty selector (y 402), start button.
      const pick = (rowY, options) => {
        if (y < rowY || y > rowY + 32) return null;
        for (let i = 0; i < options.length; i++) {
          const bx = 640 - 170 + i * 118;
          if (x >= bx && x <= bx + 108) return options[i];
        }
        return null;
      };
      const ends = pick(336, ['4', '6', '8']);
      if (ends) { G.menuEnds = Number(ends); return; }
      const diff = pick(382, ['club', 'pro', 'legend']);
      if (diff) { G.difficulty = diff; return; }
      if (x >= 500 && x <= 780 && y >= 432 && y <= 486) startMatch();
      return;
    }
    if (G.match.phase === 'matchDone') {
      if (x >= 490 && x <= 790 && y >= 386 && y <= 440) { G.screen = 'menu'; G.match = createMatch(G.menuEnds); }
      return;
    }
    if (G.banner && G.match.phase === 'endDone') { G.bannerTimer = 0; return; }
    if (G.screen !== 'play') return;
    // Turn buttons.
    if (y >= 672 && y <= 702) {
      for (let i = -1; i <= 1; i++) {
        const bx = 640 + (i + 1) * 118;
        if (x >= bx && x <= bx + 110) { G.turn = i; refreshPrediction(); return; }
      }
      // Weight meter click-to-set.
      if (x >= 28 && x <= 588) {
        G.weight = clampWeight(((x - 28) / 560) * 100);
        refreshPrediction();
        return;
      }
    }
    // Release button.
    if (x >= 1030 && x <= 1252 && y >= 600 && y <= 662
      && G.match.phase === 'aim' && G.turnTeam === G.match.playerTeam) {
      releaseStone(aimAngle(), G.weight, G.turn);
    }
  },
});

// ---- staged screenshots (?shot=cover|aim|sweep|score) ----------------------
// Real game states, arranged so the maker screenshots show a complete match:
// house full of both teams, brush trail down, end/hammer/score on screen.
function stageStone(team, x, y, angle) {
  const s = makeStone(team, x, y);
  s.delivered = true;
  s.angle = angle;
  G.match.stones.push(s);
  return s;
}
function layBrushTrail(fromX, toX, curve) {
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    G.brush.trail.push({
      x: fromX + (toX - fromX) * t,
      y: curve(t),
      angle: 0.06, age: (1 - t) * 5, width: 0.55,
    });
  }
}
function stageShot(kind) {
  G.screen = 'play';
  G.frozen = true;
  const m = G.match;
  if (kind === 'cover' || kind === 'sweep') {
    m.end = 4; m.score = { ember: 5, north: 4 }; m.hammer = 'ember';
    m.endScores = [{ ember: 2, north: 0 }, { ember: 0, north: 3 }, { ember: 3, north: 1 }];
    m.stonesThrown = { ember: 5, north: 6 };
    stageStone('ember', SHEET.teeX - 0.25, 0.35, 0.7);       // shot rock
    stageStone('north', SHEET.teeX + 0.75, -0.85, 2.1);
    stageStone('ember', SHEET.teeX - 1.15, -1.05, -0.4);
    stageStone('north', SHEET.teeX - 1.7, 0.95, 1.2);
    stageStone('ember', SHEET.teeX + 1.35, 0.9, 2.8);
    stageStone('north', SHEET.teeX - 3.05, -0.25, 0.2);      // centre guard
    stageStone('ember', SHEET.teeX - 3.6, 1.35, -1.1);       // corner guard
    const live = stageStone('ember', kind === 'cover' ? 20.6 : 23.4, kind === 'cover' ? -0.55 : -0.3, 0.5);
    live.vx = 4.6; live.vy = 0.35; live.spin = 1;
    G.slidingStone = live; G.currentStone = live; G.turnTeam = 'ember';
    m.phase = 'sliding';
    G.brush.intensity = 1; G.brush.phase = 2.2;
    layBrushTrail(9, live.x - 0.4, t => -0.95 + t * 0.45 + Math.sin(t * 5) * 0.05);
    say(kind === 'cover'
      ? 'End 4, hammer in hand: the draw is curling behind the guard — sweepers on it!'
      : 'SWEEP! Holding the line straight as it bends toward shot rock.',
    'Hold SPACE or mouse to sweep: farther and straighter. Lift off to let it curl.');
  } else if (kind === 'aim') {
    m.end = 2; m.score = { ember: 2, north: 0 }; m.hammer = 'north';
    m.endScores = [{ ember: 2, north: 0 }];
    m.stonesThrown = { ember: 3, north: 3 };
    stageStone('north', SHEET.teeX - 0.5, 0.55, 1.9);
    stageStone('ember', SHEET.teeX - 1.5, -0.8, 0.3);
    stageStone('north', SHEET.teeX - 3.1, 0.15, 2.6);
    stageStone('ember', SHEET.teeX + 1.2, 1.15, -0.8);
    G.turnTeam = 'ember';
    G.currentStone = makeStone('ember', SHEET.hackX, 0);
    m.stones.push(G.currentStone);
    m.phase = 'aim';
    G.weight = 54; G.turn = 1;
    G.aimTarget = { x: SHEET.teeX, y: -1.05 };
    say('Your stone. Northlight count 1 behind their guard — draw around it or freeze.',
      'Mouse aims · wheel/↑↓ weight · Q/E handle · SPACE release, then hold to sweep.');
    refreshPrediction();
  } else if (kind === 'score') {
    m.end = 4; m.score = { ember: 7, north: 4 }; m.hammer = 'north';
    m.endScores = [{ ember: 2, north: 0 }, { ember: 0, north: 3 }, { ember: 3, north: 1 }, { ember: 2, north: 0 }];
    m.stonesThrown = { ember: 8, north: 8 };
    stageStone('ember', SHEET.teeX - 0.2, 0.3, 0.7);
    stageStone('ember', SHEET.teeX - 0.95, -0.75, -0.5);
    stageStone('north', SHEET.teeX + 0.95, -1.0, 2.2);
    stageStone('north', SHEET.teeX - 1.8, 1.0, 1.1);
    stageStone('ember', SHEET.teeX - 3.2, -0.2, 0.1);
    m.phase = 'endDone';
    G.banner = { title: 'End 4 scored', sub: 'Emberjacks score 2 with hammer.  Emberjacks 7 — 4 Northlight.' };
    layBrushTrail(12, 24.5, t => 0.7 - t * 0.55);
    say('Emberjacks score 2 with hammer. Hammer passes to Northlight for End 5.',
      'Blank an end to keep hammer — score, and it changes hands.');
  }
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot);
requestAnimationFrame(frame);
