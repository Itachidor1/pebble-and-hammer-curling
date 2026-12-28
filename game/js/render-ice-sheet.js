// render-ice-sheet.js — the rink seen from the rafters.
// Pebbled ice, painted house rings, hog lines and hack, granite stones with
// coloured handles, the brushes and their polished trail, a scoreboard in
// the sport's own spirit (ends across the top, hammer marked, stones left as
// pips), and the shot deck where weight, turn and call are set before release.

import { SHEET, stoneSpeed, distanceToButton } from './physics-stone-motion.js';
import { TEAMS, countingNow, stonesRemaining, STONES_PER_END } from './match-scoring-ends.js';

export const VIEW = { w: 1280, h: 720, scale: 39, originX: 56, centreY: 316 };
export const toPx = (x, y) => [VIEW.originX + x * VIEW.scale, VIEW.centreY + y * VIEW.scale];
export const fromPx = (px, py) => [(px - VIEW.originX) / VIEW.scale, (py - VIEW.centreY) / VIEW.scale];

const INK = '#12233d';
let pebbleLayer = null;

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function buildPebbleLayer() {
  const c = document.createElement('canvas');
  c.width = VIEW.w; c.height = VIEW.h;
  const g = c.getContext('2d');
  const [x0, yTop] = toPx(-0.4, -SHEET.halfWidth);
  const [x1, yBot] = toPx(SHEET.length + 0.4, SHEET.halfWidth);
  const rnd = seededRandom(20261228);
  // Frosty gradient down the sheet, brighter at the house end.
  const grad = g.createLinearGradient(x0, 0, x1, 0);
  grad.addColorStop(0, '#dfeaf2'); grad.addColorStop(0.55, '#eef5f9'); grad.addColorStop(1, '#f7fbfd');
  g.fillStyle = grad; g.fillRect(x0, yTop, x1 - x0, yBot - yTop);
  // Pebble: thousands of frozen droplets catching the light.
  for (let i = 0; i < 5200; i++) {
    const x = x0 + rnd() * (x1 - x0), y = yTop + rnd() * (yBot - yTop);
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(160,190,215,0.35)';
    g.beginPath(); g.arc(x, y, 0.6 + rnd() * 1.5, 0, 7); g.fill();
  }
  // Skate scratches and old slide paths.
  g.strokeStyle = 'rgba(150,180,205,0.20)'; g.lineWidth = 1;
  for (let i = 0; i < 46; i++) {
    const y = yTop + rnd() * (yBot - yTop);
    g.beginPath(); g.moveTo(x0 + rnd() * 300, y);
    g.bezierCurveTo(x0 + 400, y + (rnd() - 0.5) * 30, x1 - 400, y + (rnd() - 0.5) * 30, x1 - rnd() * 200, y + (rnd() - 0.5) * 16);
    g.stroke();
  }
  return c;
}

export function drawScene(ctx, G) {
  if (!pebbleLayer) pebbleLayer = buildPebbleLayer();
  drawArena(ctx, G);
  ctx.drawImage(pebbleLayer, 0, 0);
  drawSheetMarkings(ctx);
  drawBrushTrail(ctx, G);
  if (G.screen === 'play' && G.match.phase === 'aim' && G.turnTeam === G.match.playerTeam) drawAimGuide(ctx, G);
  drawStones(ctx, G);
  if (G.slidingStone) drawSweepers(ctx, G);
  drawScoreboard(ctx, G);
  drawShotDeck(ctx, G);
  if (G.banner) drawBanner(ctx, G);
  if (G.screen === 'menu') drawMenu(ctx, G);
  if (G.screen === 'help') drawHelp(ctx, G);
  if (G.screen === 'paused') drawPaused(ctx, G);
  if (G.match.phase === 'matchDone') drawMatchEnd(ctx, G);
}

function drawArena(ctx, G) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#0d1b30'); grad.addColorStop(0.5, '#16294a'); grad.addColorStop(1, '#0a1626');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Neighbouring sheets, dimmed, above and below — a real rink has company.
  for (const cy of [118, 514]) {
    ctx.fillStyle = 'rgba(210,228,240,0.16)';
    roundRect(ctx, 40, cy - 34, 1200, 68, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(210,228,240,0.25)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(56 + SHEET.teeX * VIEW.scale, cy, 30, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(56 + SHEET.teeX * VIEW.scale, cy, 17, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(56 + SHEET.teeX * VIEW.scale, cy, 6, 0, 7); ctx.stroke();
  }
  // Boards around the playing sheet.
  const [bx, by] = toPx(-0.55, -SHEET.halfWidth - 0.28);
  const [bx2, by2] = toPx(SHEET.length + 0.55, SHEET.halfWidth + 0.28);
  ctx.fillStyle = '#274b73'; roundRect(ctx, bx - 8, by - 8, bx2 - bx + 16, by2 - by + 16, 14); ctx.fill();
  ctx.fillStyle = '#f4c542';
  ctx.fillRect(bx - 8, by - 8, bx2 - bx + 16, 5); ctx.fillRect(bx - 8, by2 + 3, bx2 - bx + 16, 5);
  // Rink banners.
  ctx.font = '700 15px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(244,197,66,0.85)';
  ctx.fillText('· PEBBLE & HAMMER CURLING CLUB · EST. ON THIN ICE ·', 640, 104);
  ctx.fillStyle = 'rgba(190,215,240,0.55)';
  ctx.font = '600 12px Verdana, sans-serif';
  ctx.fillText('SHEET 3 — EMBERJACKS v NORTHLIGHT', 640, 534);
}

function drawSheetMarkings(ctx) {
  const [x0, yTop] = toPx(-0.4, -SHEET.halfWidth);
  const [x1, yBot] = toPx(SHEET.length + 0.4, SHEET.halfWidth);
  const line = (x, colour, width, dash) => {
    const [px] = toPx(x, 0);
    ctx.strokeStyle = colour; ctx.lineWidth = width;
    ctx.setLineDash(dash || []);
    ctx.beginPath(); ctx.moveTo(px, yTop); ctx.lineTo(px, yBot); ctx.stroke();
    ctx.setLineDash([]);
  };
  // Centre line and tee line.
  ctx.strokeStyle = 'rgba(90,130,170,0.45)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x0, VIEW.centreY); ctx.lineTo(x1, VIEW.centreY); ctx.stroke();
  line(SHEET.teeX, 'rgba(90,130,170,0.5)', 2);
  line(SHEET.nearHogX, '#d64541', 7);          // hog lines: cross them or burn
  line(SHEET.farHogX, '#d64541', 7);
  line(SHEET.backLineX, 'rgba(40,70,110,0.8)', 3);
  line(0.4, 'rgba(40,70,110,0.55)', 2);
  // The house: blue twelve-foot, white, red four-foot, white button.
  const [hx, hy] = toPx(SHEET.teeX, 0);
  const ring = (r, colour) => {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(hx, hy, r * VIEW.scale, 0, 7); ctx.fill();
  };
  ring(SHEET.houseRadius, '#2e6fd8');
  ring(SHEET.houseRadius * 0.66, '#f4f8fb');
  ring(SHEET.houseRadius * 0.40, '#d64541');
  ring(SHEET.houseRadius * 0.15, '#f4f8fb');
  ctx.strokeStyle = 'rgba(18,35,61,0.35)'; ctx.lineWidth = 1.5;
  for (const r of [1, 0.66, 0.40]) { ctx.beginPath(); ctx.arc(hx, hy, SHEET.houseRadius * r * VIEW.scale, 0, 7); ctx.stroke(); }
  // Hack: the foothold every delivery starts from.
  const [hackX, hackY] = toPx(SHEET.hackX, 0);
  ctx.fillStyle = '#33475f';
  roundRect(ctx, hackX - 16, hackY - 7, 30, 14, 4); ctx.fill();
  ctx.fillStyle = '#9fb8cc'; ctx.fillRect(hackX - 16, hackY - 2, 30, 4);
  // Labels a new curler can learn from.
  ctx.font = '700 11px Verdana, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(160,50,45,0.85)';
  ctx.fillText('HOG LINE', ...toPx(SHEET.farHogX, -SHEET.halfWidth + 0.32));
  ctx.fillText('HOG LINE', ...toPx(SHEET.nearHogX, SHEET.halfWidth - 0.28));
  ctx.fillStyle = 'rgba(40,70,110,0.8)';
  ctx.fillText('BACK LINE', ...toPx(SHEET.backLineX, -SHEET.halfWidth + 0.32));
  ctx.fillText('THE HOUSE', hx, hy + SHEET.houseRadius * VIEW.scale + 20);
  ctx.fillText('HACK', hackX, hackY + 30);
}

function drawBrushTrail(ctx, G) {
  // Polished streaks where the brushes have worked — brighter when fresh.
  for (const t of G.brush.trail) {
    const [x, y] = toPx(t.x, t.y);
    const alpha = Math.max(0, 0.5 - t.age * 0.035);
    ctx.save(); ctx.translate(x, y); ctx.rotate(t.angle);
    ctx.fillStyle = `rgba(190,235,255,${alpha})`;
    roundRect(ctx, -16, -t.width * VIEW.scale * 0.5, 32, t.width * VIEW.scale, 8); ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (const p of G.brush.spray) {
    const [x, y] = toPx(p.x, p.y);
    ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill();
  }
}

function drawAimGuide(ctx, G) {
  const path = G.predictedPath || [];
  ctx.fillStyle = 'rgba(228,87,46,0.85)';
  path.forEach((p, i) => {
    if (i === 0) return;
    const [x, y] = toPx(p.x, p.y);
    ctx.beginPath(); ctx.arc(x, y, Math.max(2, 5 - i * 0.12), 0, 7); ctx.fill();
  });
  // The skip's broom: the target the thrower aims at.
  const [bx, by] = toPx(G.aimTarget.x, G.aimTarget.y);
  ctx.strokeStyle = '#e4572e'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(bx, by, 15, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(bx - 22, by); ctx.lineTo(bx - 7, by);
  ctx.moveTo(bx + 7, by); ctx.lineTo(bx + 22, by);
  ctx.moveTo(bx, by - 22); ctx.lineTo(bx, by - 7);
  ctx.moveTo(bx, by + 7); ctx.lineTo(bx, by + 22);
  ctx.stroke();
  ctx.font = '700 12px Verdana, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#e4572e';
  ctx.fillText('AIM HERE', bx, by - 30);
}

function drawStones(ctx, G) {
  const counting = countingNow(G.match.stones);
  const sorted = [...G.match.stones].filter(s => s.live)
    .sort((a, b) => distanceToButton(b) - distanceToButton(a));
  for (const s of sorted) drawStone(ctx, s, counting.shotRock === s);
}

function drawStone(ctx, s, isShotRock) {
  const [x, y] = toPx(s.x, s.y);
  const r = SHEET.stoneRadius * VIEW.scale;
  const team = TEAMS[s.team];
  ctx.fillStyle = 'rgba(20,40,70,0.28)';
  ctx.beginPath(); ctx.ellipse(x + 3, y + 6, r * 0.98, r * 0.82, 0, 0, 7); ctx.fill();
  const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r);
  grad.addColorStop(0, '#c9d2d9'); grad.addColorStop(0.65, '#8d99a4'); grad.addColorStop(1, '#5d6a75');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(30,45,60,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  // Granite speckle, fixed per stone.
  const rnd = seededRandom(s.id * 7919);
  ctx.fillStyle = 'rgba(40,55,70,0.5)';
  for (let i = 0; i < 14; i++) {
    const a = rnd() * 7, d = rnd() * r * 0.8;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.1, 0, 7); ctx.fill();
  }
  // Running band and the coloured handle, turning as the stone curls.
  ctx.strokeStyle = 'rgba(240,246,250,0.75)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(x, y, r * 0.72, 0, 7); ctx.stroke();
  ctx.save(); ctx.translate(x, y); ctx.rotate(s.angle);
  ctx.fillStyle = team.dark;
  roundRect(ctx, -r * 0.62, -r * 0.20, r * 1.24, r * 0.40, r * 0.18); ctx.fill();
  ctx.fillStyle = team.handle;
  roundRect(ctx, -r * 0.58, -r * 0.16, r * 1.16, r * 0.32, r * 0.15); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.14, 0, 7); ctx.fill();
  ctx.restore();
  if (isShotRock) {
    ctx.strokeStyle = '#f4c542'; ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(x, y, r + 7, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '800 11px Verdana, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#8a6200';
    ctx.fillText('SHOT ROCK', x, y - r - 14);
  }
}

function drawSweepers(ctx, G) {
  const s = G.slidingStone;
  if (!s || !s.live) return;
  const speed = stoneSpeed(s);
  if (speed < 0.15) return;
  const ux = s.vx / speed, uy = s.vy / speed;
  const sweeping = G.brush.intensity > 0.12;
  // Two sweepers flank the stone, brushes down when sweeping.
  for (const side of [-1, 1]) {
    const px = s.x + ux * 0.55 - uy * side * 0.85;
    const py = s.y + uy * 0.55 + ux * side * 0.85;
    const [x, y] = toPx(px, py);
    const stroke = sweeping ? Math.sin(G.brush.phase + side) * 9 : 0;
    // Brush head on the ice ahead of the stone.
    const [hx, hy] = toPx(s.x + ux * 0.78 - uy * side * 0.34, s.y + uy * 0.78 + ux * side * 0.34);
    ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(hx + stroke * 0.4, hy + stroke); ctx.stroke();
    ctx.save(); ctx.translate(hx + stroke * 0.4, hy + stroke); ctx.rotate(Math.atan2(uy, ux));
    ctx.fillStyle = sweeping ? '#f4c542' : '#c9a227';
    roundRect(ctx, -5, -17, 10, 34, 4); ctx.fill();
    ctx.restore();
    // Sweeper from above: team jacket, head, cap.
    const team = TEAMS[s.team];
    ctx.fillStyle = 'rgba(20,40,70,0.25)';
    ctx.beginPath(); ctx.ellipse(x + 2, y + 5, 15, 11, 0, 0, 7); ctx.fill();
    ctx.fillStyle = team.colour;
    ctx.beginPath(); ctx.ellipse(x, y, 15, 11.5, Math.atan2(uy, ux), 0, 7); ctx.fill();
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath(); ctx.arc(x, y, 7.5, 0, 7); ctx.fill();
    ctx.fillStyle = team.dark;
    ctx.beginPath(); ctx.arc(x, y, 7.5, Math.PI * 0.9, Math.PI * 1.9); ctx.fill();
  }
  if (sweeping) {
    const [x, y] = toPx(s.x, s.y);
    ctx.font = '900 22px Verdana, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#b91c1c';
    ctx.fillText('SWEEP! SWEEP!', x, y - 52);
  }
}

function drawScoreboard(ctx, G) {
  const m = G.match;
  ctx.fillStyle = 'rgba(8,18,34,0.92)';
  ctx.fillRect(0, 0, VIEW.w, 76);
  ctx.fillStyle = '#f4c542'; ctx.fillRect(0, 76, VIEW.w, 3);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f7fbfd';
  ctx.font = '900 25px Georgia, serif';
  ctx.fillText('PEBBLE & HAMMER', 26, 34);
  ctx.font = '600 12px Verdana, sans-serif';
  ctx.fillStyle = '#9fc3e8';
  ctx.fillText(`${m.totalEnds} ends · 8 stones a side · sweeping bends the line`, 27, 56);

  // Team blocks with score, hammer mark and stones-left pips.
  const counting = countingNow(m.stones);
  ['ember', 'north'].forEach((id, i) => {
    const x = 430 + i * 300, team = TEAMS[id];
    ctx.fillStyle = team.colour;
    roundRect(ctx, x, 10, 282, 56, 9); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(ctx, x, 10, 282, 26, 9); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
    ctx.font = '900 19px Verdana, sans-serif';
    ctx.fillText(team.name.toUpperCase(), x + 14, 34);
    ctx.font = '700 11px Verdana, sans-serif';
    ctx.fillText(id === m.playerTeam ? 'YOU' : 'AI SKIP', x + 15, 54);
    ctx.textAlign = 'right';
    ctx.font = '900 38px Verdana, sans-serif';
    ctx.fillText(String(m.score[id]), x + 268, 52);
    if (m.hammer === id) {
      ctx.font = '900 13px Verdana, sans-serif'; ctx.textAlign = 'left';
      ctx.fillStyle = '#ffe27a';
      ctx.fillText('⚒ HAMMER', x + 92, 54);
    }
    // Stones remaining as little granite pips.
    const left = stonesRemaining(m, id);
    for (let k = 0; k < STONES_PER_END; k++) {
      ctx.beginPath();
      ctx.arc(x + 196 + k * 10, 20, 3.6, 0, 7);
      ctx.fillStyle = k < left ? '#fff' : 'rgba(255,255,255,0.28)';
      ctx.fill();
    }
  });

  // End indicator and live counting readout.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f7fbfd';
  ctx.font = '900 21px Verdana, sans-serif';
  ctx.fillText(m.extraEnd ? 'EXTRA END' : `END ${Math.min(m.end, m.totalEnds)} / ${m.totalEnds}`, 1254, 34);
  ctx.font = '700 13px Verdana, sans-serif';
  ctx.fillStyle = counting.team ? TEAMS[counting.team].handle : '#9fc3e8';
  ctx.fillText(counting.team
    ? `${TEAMS[counting.team].name} counting ${counting.count}`
    : 'House is empty', 1254, 58);
  // Per-end score strip.
  ctx.textAlign = 'left'; ctx.font = '700 11px Verdana, sans-serif';
  ctx.fillStyle = '#9fc3e8';
  const strip = m.endScores.map((e, i) => `E${i + 1} ${e.ember}-${e.north}`).join('   ');
  if (strip) ctx.fillText(strip, 27, 71);
}

function drawShotDeck(ctx, G) {
  const m = G.match;
  ctx.fillStyle = 'rgba(8,18,34,0.94)';
  ctx.fillRect(0, 556, VIEW.w, 164);
  ctx.fillStyle = '#f4c542'; ctx.fillRect(0, 556, VIEW.w, 3);
  ctx.textAlign = 'left';
  // Commentary / call line.
  ctx.fillStyle = '#f7fbfd';
  ctx.font = '700 19px Georgia, serif';
  wrapText(ctx, G.message, 28, 590, 760, 24, 2);
  ctx.font = '600 12.5px Verdana, sans-serif';
  ctx.fillStyle = '#9fc3e8';
  ctx.fillText(G.hint, 28, 648);

  if (G.screen !== 'play') return;
  const yourAim = m.phase === 'aim' && G.turnTeam === m.playerTeam;
  // Weight meter with the sport's landmarks.
  const mx = 28, my = 672, mw = 560;
  ctx.fillStyle = '#9fc3e8'; ctx.font = '800 12px Verdana, sans-serif';
  ctx.fillText('WEIGHT', mx, my - 8);
  const grad = ctx.createLinearGradient(mx, 0, mx + mw, 0);
  grad.addColorStop(0, '#3d7ea6'); grad.addColorStop(0.52, '#57b06a');
  grad.addColorStop(0.75, '#f4c542'); grad.addColorStop(1, '#d64541');
  ctx.fillStyle = grad; roundRect(ctx, mx, my, mw, 18, 8); ctx.fill();
  ctx.fillStyle = 'rgba(8,18,34,0.85)'; ctx.font = '800 10.5px Verdana, sans-serif'; ctx.textAlign = 'center';
  for (const [w, label] of [[44, 'GUARD'], [57, 'DRAW'], [68, 'HIT & ROLL'], [84, 'TAKE-OUT'], [95, 'PEEL']]) {
    const x = mx + (w / 100) * mw;
    ctx.fillText(label, x, my + 13);
    ctx.fillRect(x - 1, my - 4, 2, 5);
  }
  const wx = mx + (G.weight / 100) * mw;
  ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(wx, my - 12); ctx.lineTo(wx - 8, my - 24); ctx.lineTo(wx + 8, my - 24); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillRect(wx - 2, my - 4, 4, 26);

  // Turn selector and shot call.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fc3e8'; ctx.font = '800 12px Verdana, sans-serif';
  ctx.fillText('HANDLE TURN (Q / E)', 640, 664);
  for (const [i, label] of [[-1, '↺ IN-TURN'], [0, 'STRAIGHT'], [1, 'OUT-TURN ↻']]) {
    const x = 640 + (i + 1) * 118;
    ctx.fillStyle = G.turn === i ? '#e4572e' : '#22385c';
    roundRect(ctx, x, 672, 110, 30, 8); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '800 12px Verdana, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(label, x + 55, 692);
    ctx.textAlign = 'left';
  }
  ctx.fillStyle = '#ffe27a'; ctx.font = '800 14px Verdana, sans-serif';
  ctx.fillText(yourAim ? `CALL: ${G.shotCall}` : (m.phase === 'sliding' ? 'STONE RUNNING…' : ''), 640, 644);

  // Release button / sweep meter share the right corner.
  if (yourAim) {
    ctx.fillStyle = '#e4572e';
    roundRect(ctx, 1030, 600, 222, 62, 14); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = '900 24px Verdana, sans-serif';
    ctx.fillText('RELEASE ▸', 1141, 631);
    ctx.font = '700 12px Verdana, sans-serif';
    ctx.fillText('SPACE or click', 1141, 652);
  } else if (m.phase === 'sliding') {
    ctx.fillStyle = '#9fc3e8'; ctx.font = '800 13px Verdana, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(G.slidingStone && G.slidingStone.team === m.playerTeam
      ? 'HOLD SPACE / MOUSE TO SWEEP' : 'AI SWEEPERS AT WORK', 1030, 620);
    ctx.fillStyle = '#22385c'; roundRect(ctx, 1030, 630, 222, 20, 9); ctx.fill();
    ctx.fillStyle = '#57c7e8';
    if (G.brush.intensity > 0.02) { roundRect(ctx, 1030, 630, 222 * G.brush.intensity, 20, 9); ctx.fill(); }
    ctx.fillStyle = '#d9ecf7'; ctx.font = '600 11.5px Verdana, sans-serif';
    ctx.fillText('Sweeping: farther + straighter', 1030, 668);
  }
  ctx.textAlign = 'left';
}

function drawBanner(ctx, G) {
  ctx.fillStyle = 'rgba(8,18,34,0.82)';
  roundRect(ctx, 340, 238, 600, 128, 18); ctx.fill();
  ctx.strokeStyle = '#f4c542'; ctx.lineWidth = 3;
  roundRect(ctx, 340, 238, 600, 128, 18); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f7fbfd'; ctx.font = '900 34px Georgia, serif';
  ctx.fillText(G.banner.title, 640, 292);
  ctx.fillStyle = '#cfe4f5'; ctx.font = '600 17px Verdana, sans-serif';
  wrapText(ctx, G.banner.sub, 640, 326, 540, 22, 2, true);
}

function drawMenu(ctx, G) {
  ctx.fillStyle = 'rgba(6,14,28,0.55)'; ctx.fillRect(0, 79, VIEW.w, 477);
  ctx.fillStyle = 'rgba(10,24,46,0.96)';
  roundRect(ctx, 300, 118, 680, 412, 22); ctx.fill();
  ctx.strokeStyle = '#f4c542'; ctx.lineWidth = 3;
  roundRect(ctx, 300, 118, 680, 412, 22); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f7fbfd'; ctx.font = '900 52px Georgia, serif';
  ctx.fillText('PEBBLE & HAMMER', 640, 196);
  ctx.fillStyle = '#ffe27a'; ctx.font = '700 17px Verdana, sans-serif';
  ctx.fillText('6 ends · 16 stones an end · sweeping bends the line', 640, 228);
  ctx.fillStyle = '#cfe4f5'; ctx.font = '600 15.5px Verdana, sans-serif';
  wrapText(ctx, 'Out-plan the Northlight AI skip: guard, draw behind cover, freeze to shot rock, or peel it all away. Hammer — last stone — changes hands with every score; blank an end to keep it.', 640, 262, 580, 22, 3, true);
  // Selectors.
  selectorRow(ctx, 'ENDS', ['4', '6', '8'], String(G.menuEnds), 640, 336);
  selectorRow(ctx, 'AI SKIP', ['club', 'pro', 'legend'], G.difficulty, 640, 382,
    { club: 'Club', pro: 'Pro', legend: 'Legend' });
  ctx.fillStyle = '#e4572e';
  roundRect(ctx, 500, 432, 280, 54, 14); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '900 23px Verdana, sans-serif';
  ctx.fillText('TAKE THE ICE ▸', 640, 467);
  ctx.fillStyle = '#9fc3e8'; ctx.font = '600 12.5px Verdana, sans-serif';
  ctx.fillText('Mouse aims · wheel / ↑↓ weight · Q/E handle · SPACE release & sweep · H help', 640, 514);
}

function selectorRow(ctx, label, options, current, cx, y, labels) {
  ctx.textAlign = 'right'; ctx.fillStyle = '#9fc3e8';
  ctx.font = '800 13px Verdana, sans-serif';
  ctx.fillText(label, cx - 190, y + 21);
  options.forEach((opt, i) => {
    const x = cx - 170 + i * 118;
    ctx.fillStyle = opt === current ? '#e4572e' : '#22385c';
    roundRect(ctx, x, y, 108, 32, 9); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = '800 14px Verdana, sans-serif';
    ctx.fillText(labels ? labels[opt] : opt, x + 54, y + 21);
  });
  ctx.textAlign = 'left';
}

function drawHelp(ctx, G) {
  ctx.fillStyle = 'rgba(6,14,28,0.72)'; ctx.fillRect(0, 79, VIEW.w, 477);
  ctx.fillStyle = 'rgba(10,24,46,0.97)';
  roundRect(ctx, 250, 104, 780, 430, 20); ctx.fill();
  ctx.strokeStyle = '#f4c542'; ctx.lineWidth = 3;
  roundRect(ctx, 250, 104, 780, 430, 20); ctx.stroke();
  ctx.textAlign = 'left'; ctx.fillStyle = '#f7fbfd';
  ctx.font = '900 30px Georgia, serif';
  ctx.fillText('How an end is won', 292, 152);
  const lines = [
    ['AIM', 'Move the mouse — the dotted line is your stone\'s curling path. The broom is where you aim; the stone bends away from it.'],
    ['WEIGHT', 'Wheel or ↑/↓. Guard ≈47, draw to the button ≈52, take-out ≈84. Weight you set is the shot you play.'],
    ['HANDLE', 'Q / E picks in-turn, straight or out-turn. Rotation is what makes the stone curl late.'],
    ['RELEASE', 'SPACE or the RELEASE button. Then hold SPACE / mouse to SWEEP: farther and straighter, live.'],
    ['SCORING', 'Only the team closest to the button scores — one per stone beating the opponent\'s best.'],
    ['HAMMER', 'Last stone of the end. Score and it passes over; blank the end and you keep it.'],
    ['RULES', 'Short of the far hog line = burned. Guards in the free-guard zone are protected for 4 stones.'],
    ['KEYS', 'P pause · M mute · H help · R new match. Tied after the last end? Extra end.'],
  ];
  lines.forEach(([k, v], i) => {
    const y = 192 + i * 40;
    ctx.fillStyle = '#ffe27a'; ctx.font = '900 14px Verdana, sans-serif';
    ctx.fillText(k, 292, y);
    ctx.fillStyle = '#d9ecf7'; ctx.font = '600 14.5px Verdana, sans-serif';
    wrapText(ctx, v, 402, y, 580, 19, 2);
  });
  ctx.textAlign = 'center'; ctx.fillStyle = '#9fc3e8';
  ctx.font = '700 13px Verdana, sans-serif';
  ctx.fillText('Press H or click to return to the ice', 640, 520);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(6,14,28,0.6)'; ctx.fillRect(0, 79, VIEW.w, 477);
  ctx.textAlign = 'center'; ctx.fillStyle = '#f7fbfd';
  ctx.font = '900 44px Georgia, serif';
  ctx.fillText('PAUSED — brooms down', 640, 320);
  ctx.font = '600 16px Verdana, sans-serif'; ctx.fillStyle = '#cfe4f5';
  ctx.fillText('Press P to resume', 640, 356);
}

function drawMatchEnd(ctx, G) {
  const m = G.match;
  const youWon = m.winner === m.playerTeam;
  ctx.fillStyle = 'rgba(6,14,28,0.55)'; ctx.fillRect(0, 79, VIEW.w, 477);
  ctx.fillStyle = 'rgba(10,24,46,0.96)';
  roundRect(ctx, 330, 150, 620, 320, 22); ctx.fill();
  ctx.strokeStyle = '#f4c542'; ctx.lineWidth = 3;
  roundRect(ctx, 330, 150, 620, 320, 22); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = youWon ? '#ffe27a' : '#cfe4f5';
  ctx.font = '900 46px Georgia, serif';
  ctx.fillText(youWon ? '🏆 YOU TAKE THE CLUB TROPHY' : 'NORTHLIGHT TAKE IT', 640, 222);
  ctx.fillStyle = '#f7fbfd'; ctx.font = '900 34px Verdana, sans-serif';
  ctx.fillText(`Emberjacks ${m.score.ember} — ${m.score.north} Northlight`, 640, 282);
  ctx.fillStyle = '#cfe4f5'; ctx.font = '600 16px Verdana, sans-serif';
  wrapText(ctx, youWon
    ? 'Shot rock when it mattered, hammer defended, brushes on time. The skip would nod at that.'
    : 'The AI skip read the ice a touch better. Guard earlier, protect shot rock, and steal one back.', 640, 322, 520, 23, 2, true);
  ctx.fillStyle = '#e4572e';
  roundRect(ctx, 490, 386, 300, 54, 14); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '900 21px Verdana, sans-serif';
  ctx.fillText('REMATCH ▸', 640, 421);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines, centred) {
  const words = String(text).split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
    else line = test;
  }
  if (line) lines.push(line);
  lines.slice(0, maxLines).forEach((l, i) => {
    ctx.fillText(l, centred ? x : x, y + i * lineHeight);
  });
}
