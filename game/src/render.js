// Sunset Switchback — everything the eye sees: the coastal circuit, the cars,
// the HUD (lap counter, speed readout, position, times, minimap) and the
// title / countdown / pause / results screens. Plain canvas, no images.

import { CAR, PALETTE, TOTAL_LAPS, TRACK_WIDTH, VIEW_H, VIEW_W } from './config.js';
import { WORLD_H, WORLD_W } from './track.js';
import { formatTime } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

function hash2(ix, iy) {
  let h = (ix * 374761393 + iy * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) % 1000) / 1000;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  const camera = { x: 1200, y: 900, zoom: 0.85 };
  let time = 0;

  function setCamera(x, y, zoom) {
    camera.x = x;
    camera.y = y;
    camera.zoom = zoom;
  }

  function toWorld(px, py) {
    const cw = canvas.width;
    const ch = canvas.height;
    const scale = Math.min(cw / VIEW_W, ch / VIEW_H);
    const ox = (cw - VIEW_W * scale) / 2;
    const oy = (ch - VIEW_H * scale) / 2;
    return {
      x: (px - ox) / scale / camera.zoom - VIEW_W / 2 / camera.zoom + camera.x,
      y: (py - oy) / scale / camera.zoom - VIEW_H / 2 / camera.zoom + camera.y,
    };
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
  }

  function drawGround() {
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    // Mown patches: a deterministic speckle from a cell hash.
    const cell = 90;
    const x0 = Math.max(0, Math.floor((camera.x - VIEW_W / camera.zoom / 2) / cell));
    const x1 = Math.min(Math.ceil(WORLD_W / cell), Math.ceil((camera.x + VIEW_W / camera.zoom / 2) / cell));
    const y0 = Math.max(0, Math.floor((camera.y - VIEW_H / camera.zoom / 2) / cell));
    const y1 = Math.min(Math.ceil(WORLD_H / cell), Math.ceil((camera.y + VIEW_H / camera.zoom / 2) / cell));
    for (let ix = x0; ix < x1; ix += 1) {
      for (let iy = y0; iy < y1; iy += 1) {
        const h = hash2(ix, iy);
        if (h < 0.42) {
          ctx.fillStyle = h < 0.2 ? PALETTE.grassDark : 'rgba(255, 220, 150, 0.10)';
          ctx.beginPath();
          ctx.arc(ix * cell + 45, iy * cell + 45, 34 + h * 22, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // The beach and the sea along the east edge.
    const beachX = WORLD_W * 0.85;
    const seaX = WORLD_W * 0.925;
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(beachX, 0, seaX - beachX, WORLD_H);
    ctx.fillStyle = PALETTE.sea;
    ctx.fillRect(seaX, 0, WORLD_W - seaX, WORLD_H);
    ctx.fillStyle = PALETTE.seaDeep;
    for (let y = 0; y < WORLD_H; y += 90) {
      ctx.beginPath();
      ctx.arc(seaX + 70, y + 45 + Math.sin(time * 0.8 + y * 0.05) * 8, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    // The lake in the infield.
    ctx.fillStyle = '#7fc4d8';
    ctx.beginPath();
    ctx.ellipse(track.lake.x, track.lake.y, track.lake.rx, track.lake.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a5d8e8';
    ctx.beginPath();
    ctx.ellipse(track.lake.x, track.lake.y, track.lake.rx - 26, track.lake.ry - 20, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawTrackPath(width) {
    ctx.beginPath();
    ctx.moveTo(track.points[0][0], track.points[0][1]);
    for (let i = 1; i < track.points.length; i += 1) ctx.lineTo(track.points[i][0], track.points[i][1]);
    ctx.closePath();
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  function drawTrack() {
    // Red/white curbs, then asphalt, then the centre dashes.
    ctx.strokeStyle = PALETTE.curbRed;
    drawTrackPath(TRACK_WIDTH + 18);
    ctx.strokeStyle = PALETTE.curbWhite;
    ctx.setLineDash([46, 46]);
    drawTrackPath(TRACK_WIDTH + 18);
    ctx.setLineDash([]);
    ctx.strokeStyle = PALETTE.asphalt;
    drawTrackPath(TRACK_WIDTH);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    drawTrackPath(TRACK_WIDTH - 14);
    ctx.strokeStyle = PALETTE.centerLine;
    ctx.lineWidth = 4;
    ctx.setLineDash([30, 36]);
    ctx.beginPath();
    ctx.moveTo(track.points[0][0], track.points[0][1]);
    for (let i = 1; i < track.points.length; i += 1) ctx.lineTo(track.points[i][0], track.points[i][1]);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    // Boost pads: cyan chevron strips across the asphalt.
    for (const pad of track.boostPads) {
      const mid = (pad.start + pad.end) / 2;
      const p = track.pointAhead(mid, 0);
      const pulse = 0.65 + Math.sin(time * 5) * 0.2;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = PALETTE.boost;
      for (let k = -1; k <= 1; k += 1) {
        ctx.beginPath();
        ctx.moveTo(k * 22 - 8, -TRACK_WIDTH / 2 + 12);
        ctx.lineTo(k * 22 + 8, -TRACK_WIDTH / 2 + 12);
        ctx.lineTo(k * 22 + 20, 0);
        ctx.lineTo(k * 22 + 8, TRACK_WIDTH / 2 - 12);
        ctx.lineTo(k * 22 - 8, TRACK_WIDTH / 2 - 12);
        ctx.lineTo(k * 22 - 20, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    // The start/finish line: a chequered band across the track.
    const s = track.startPoint;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(track.startAngle);
    const cols = 8;
    const rows = 2;
    const cw = 14;
    const chh = TRACK_WIDTH / rows;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f2e8';
        ctx.fillRect(-cols * cw / 2 + c * cw, -TRACK_WIDTH / 2 + r * chh, cw, chh);
      }
    }
    ctx.restore();
  }

  function drawLandmarks() {
    // Tyre stacks outside the hairpin.
    for (const t of track.tyres) {
      ctx.fillStyle = '#22242a';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a3d45';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#181a1f';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // The grandstand along the start straight.
    const g = track.grandstand;
    ctx.fillStyle = '#5d4a8a';
    roundRect(ctx, g.x - 10, g.y - 14, g.w + 20, g.h + 28, 8);
    ctx.fill();
    ctx.fillStyle = '#e8e2d2';
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 44; c += 1) {
        const h = hash2(c, r + 7);
        ctx.fillStyle = ['#ff5a5a', '#ffc93c', '#2ec5d3', '#f2ede2'][Math.floor(h * 4)];
        ctx.fillRect(g.x + 8 + c * 20, g.y + 4 + r * 18, 10, 10);
      }
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SUNSET SWITCHBACK  ·  GRANDSTAND', g.x + g.w / 2, g.y + g.h + 10);

    // The lighthouse on the cliff above the top-right bend.
    const l = track.lighthouse;
    ctx.fillStyle = 'rgba(255, 240, 180, 0.16)';
    ctx.beginPath();
    ctx.arc(l.x, l.y, 90 + Math.sin(time * 1.4) * 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2ede2';
    ctx.beginPath();
    ctx.arc(l.x, l.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d8443c';
    ctx.beginPath();
    ctx.arc(l.x, l.y, 26, Math.PI * 0.15, Math.PI * 0.85);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(l.x, l.y, 26, Math.PI * 1.15, Math.PI * 1.85);
    ctx.fill();
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath();
    ctx.arc(l.x, l.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText('LIGHTHOUSE BEND', l.x, l.y + 48);

    // Trees and rocks.
    for (const t of track.trees) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.beginPath();
      ctx.ellipse(t.x + 4, t.y + 5, 15 * t.s, 10 * t.s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = t.hue < 0.5 ? '#4e7d3a' : '#6da24a';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 14 * t.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7fbf5e';
      ctx.beginPath();
      ctx.arc(t.x - 4 * t.s, t.y - 4 * t.s, 7 * t.s, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const r of track.rocks) {
      ctx.fillStyle = '#9a938a';
      ctx.beginPath();
      ctx.arc(r.x, r.y, 9 * r.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b5aea2';
      ctx.beginPath();
      ctx.arc(r.x - 2, r.y - 2, 5 * r.s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSkidMarks(marks) {
    ctx.strokeStyle = 'rgba(20, 18, 16, 0.5)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const m of marks) {
      ctx.globalAlpha = Math.max(0, m.life) * 0.55;
      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawCar(car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(2, 4, CAR.length / 2 + 2, CAR.width / 2 + 3, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    if (isPlayer) {
      ctx.strokeStyle = '#ffe9a8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, CAR.length / 2 + 7, CAR.width / 2 + 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Body: nose to the right, spoiler at the rear.
    ctx.fillStyle = car.driver.color;
    roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 6);
    ctx.fill();
    ctx.fillStyle = car.driver.accent;
    ctx.fillRect(-CAR.length / 2 - 3, -CAR.width / 2 + 2, 5, CAR.width - 4);
    // Nose stripe and cockpit.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(2, -2, CAR.length / 2 - 4, 4);
    ctx.fillStyle = '#20242e';
    roundRect(ctx, -6, -7, 16, 14, 4);
    ctx.fill();
    // Headlights.
    ctx.fillStyle = '#fff8c8';
    ctx.fillRect(CAR.length / 2 - 2, -CAR.width / 2 + 3, 3, 4);
    ctx.fillRect(CAR.length / 2 - 2, CAR.width / 2 - 7, 3, 4);
    // Number on the roof.
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.driver.number), 2, 0);
    ctx.restore();
    // Name tag above the car, so the field is readable at a glance.
    ctx.fillStyle = isPlayer ? '#ffe9a8' : 'rgba(255, 246, 224, 0.92)';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(isPlayer ? 'YOU' : car.driver.name, car.x, car.y - CAR.width / 2 - 12);
  }

  function drawParticles(particles) {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.85;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawMinimap(state) {
    const mx = VIEW_W - 218;
    const my = 16;
    const mw = 202;
    const mh = 122;
    panel(mx, my, mw, mh);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of track.points) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
    }
    const sx = (x) => mx + 10 + ((x - minX) / (maxX - minX)) * (mw - 20);
    const sy = (y) => my + 10 + ((y - minY) / (maxY - minY)) * (mh - 20);
    ctx.strokeStyle = '#e8e2d2';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(sx(track.points[0][0]), sy(track.points[0][1]));
    for (let i = 1; i < track.points.length; i += 1) ctx.lineTo(sx(track.points[i][0]), sy(track.points[i][1]));
    ctx.closePath();
    ctx.stroke();
    for (const car of state.cars) {
      const isPlayer = car.driver.name === 'YOU';
      ctx.fillStyle = car.driver.color;
      ctx.beginPath();
      ctx.arc(sx(car.x), sy(car.y), isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  function drawHud(state, muted) {
    const player = state.cars.find((c) => c.driver.name === 'YOU');
    ctx.textBaseline = 'alphabetic';
    // Lap counter + position, top-left.
    panel(16, 16, 216, 92);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText('LAP', 32, 40);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.fillText(`${player.lap} / ${TOTAL_LAPS}`, 32, 74);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(ordinal(player.position), 216, 72);
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(`of ${state.cars.length}`, 216, 94);

    // Race time, top-centre.
    panel(VIEW_W / 2 - 110, 16, 220, 52);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('TIME', VIEW_W / 2, 36);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText(formatTime(state.raceTime), VIEW_W / 2, 60);

    // Minimap + best lap, top-right.
    drawMinimap(state);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(`BEST LAP  ${state.bestLap ? formatTime(state.bestLap) : '--:--.---'}`, VIEW_W - 16, 158);

    // Speed readout, bottom-right: big number, km/h, boost bar.
    panel(VIEW_W - 216, VIEW_H - 108, 200, 92);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = '800 52px system-ui, sans-serif';
    ctx.fillText(String(Math.round(player.speedKmh)), VIEW_W - 76, VIEW_H - 52);
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('km/h', VIEW_W - 68, VIEW_H - 52);
    const boostFrac = player.boostTime > 0 ? player.boostTime : 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    roundRect(ctx, VIEW_W - 200, VIEW_H - 40, 168, 10, 5);
    ctx.fill();
    if (boostFrac > 0) {
      ctx.fillStyle = PALETTE.boost;
      roundRect(ctx, VIEW_W - 200, VIEW_H - 40, 168 * boostFrac, 10, 5);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(player.boostTime > 0 ? 'BOOST!' : 'BOOST PAD', VIEW_W - 200, VIEW_H - 24);

    // Controls hint + off-track warning, bottom-left.
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255, 246, 224, 0.85)';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText('Arrows / WASD drive · Space drift · P pause · M mute', 18, VIEW_H - 20);
    if (muted) ctx.fillText('MUTED', 18, VIEW_H - 40);
    if (player.offTrack && state.phase === 'race') {
      ctx.fillStyle = PALETTE.danger;
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('OFF TRACK — SLOW!', VIEW_W / 2, VIEW_H - 130);
    }
  }

  function drawCountdown(state) {
    const n = state.countShown;
    ctx.textAlign = 'center';
    if (n > 0) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = '800 150px system-ui, sans-serif';
      ctx.fillText(String(n), VIEW_W / 2, VIEW_H / 2 + 50);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '700 26px system-ui, sans-serif';
      ctx.fillText('GET READY', VIEW_W / 2, VIEW_H / 2 + 100);
    } else {
      ctx.fillStyle = '#7dff8a';
      ctx.font = '800 150px system-ui, sans-serif';
      ctx.fillText('GO!', VIEW_W / 2, VIEW_H / 2 + 50);
    }
  }

  function overlay(alpha) {
    ctx.fillStyle = `rgba(12, 8, 24, ${alpha})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  function drawTitle(state, bestMs) {
    overlay(0.45);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = '800 72px system-ui, sans-serif';
    ctx.fillText('SUNSET SWITCHBACK', VIEW_W / 2, 190);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 26px system-ui, sans-serif';
    ctx.fillText('A 3-lap coastal circuit race at golden hour', VIEW_W / 2, 232);
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText('4 drivers  ·  3 laps  ·  2 boost pads  ·  beat the field to the chequered flag', VIEW_W / 2, 268);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText('Press SPACE or click to race', VIEW_W / 2, 400);
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText('Arrows / WASD — drive      Space — drift      P — pause      M — mute', VIEW_W / 2, 440);
    ctx.fillText('Mouse steers toward the cursor; hold the button for throttle', VIEW_W / 2, 468);
    if (bestMs) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = '700 19px system-ui, sans-serif';
      ctx.fillText(`Best race: ${formatTime(bestMs / 1000)}`, VIEW_W / 2, 520);
    }
    ctx.fillStyle = 'rgba(255, 246, 224, 0.7)';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText('Brake early for the hairpin, ride the boost pads, mind the lighthouse bend.', VIEW_W / 2, 640);
  }

  function drawPaused() {
    overlay(0.55);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText('Press P or SPACE to resume', VIEW_W / 2, VIEW_H / 2 + 44);
  }

  function drawResults(state, bestMs) {
    const player = state.cars.find((c) => c.driver.name === 'YOU');
    overlay(0.55);
    panel(VIEW_W / 2 - 300, 96, 600, 500);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = '800 52px system-ui, sans-serif';
    ctx.fillText('RACE COMPLETE', VIEW_W / 2, 168);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.fillText(`You finished ${ordinal(player.position)}`, VIEW_W / 2, 228);
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText('TOTAL TIME', VIEW_W / 2, 276);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '800 40px system-ui, sans-serif';
    ctx.fillText(formatTime(state.raceTime), VIEW_W / 2, 320);
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText(`BEST LAP   ${state.bestLap ? formatTime(state.bestLap) : '--:--.---'}`, VIEW_W / 2, 356);
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '600 17px system-ui, sans-serif';
    player.lapTimes.forEach((t, i) => {
      ctx.fillText(`Lap ${i + 1}:  ${formatTime(t)}`, VIEW_W / 2, 392 + i * 26);
    });
    if (bestMs) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = '700 18px system-ui, sans-serif';
      ctx.fillText(`All-time best: ${formatTime(bestMs / 1000)}`, VIEW_W / 2, 500);
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText('Press SPACE to race again', VIEW_W / 2, 556);
  }

  /**
   * Paint one frame. `screen` is one of the SCREEN_* constants; `bestMs` is
   * the stored best total race time (or 0); `muted` shows the mute state.
   * `lockCamera` keeps the camera where it was put (screenshot scenes).
   */
  function draw(state, screen, bestMs, muted, lockCamera) {
    time += 1 / 60;
    const cw = canvas.width;
    const ch = canvas.height;
    const scale = Math.min(cw / VIEW_W, ch / VIEW_H);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#241a2e';
    ctx.fillRect(0, 0, cw, ch);
    ctx.setTransform(scale, 0, 0, scale, (cw - VIEW_W * scale) / 2, (ch - VIEW_H * scale) / 2);
    // The logical backdrop is grass, so looking past the world's edge still
    // reads as open countryside, never a void.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Follow the player, easing out with speed so the road ahead is visible.
    const player = state.cars.find((c) => c.driver.name === 'YOU');
    if (player && screen !== SCREEN_TITLE && !lockCamera) {
      const targetZoom = 0.8 - Math.min(0.18, Math.abs(player.forwardSpeed) / CAR.maxSpeed * 0.18);
      camera.zoom += (targetZoom - camera.zoom) * 0.06;
      const lookX = player.x + Math.cos(player.angle) * 90;
      const lookY = player.y + Math.sin(player.angle) * 90;
      camera.x += (lookX - camera.x) * 0.12;
      camera.y += (lookY - camera.y) * 0.12;
    }
    camera.x = Math.max(320, Math.min(WORLD_W - 320, camera.x));
    camera.y = Math.max(220, Math.min(WORLD_H - 220, camera.y));

    ctx.save();
    ctx.translate(VIEW_W / 2, VIEW_H / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);
    drawGround();
    drawTrack();
    drawLandmarks();
    drawSkidMarks(state.skidMarks);
    const ordered = [...state.cars].sort((a, b) => (a.driver.name === 'YOU' ? 1 : 0) - (b.driver.name === 'YOU' ? 1 : 0));
    for (const car of ordered) drawCar(car, car.driver.name === 'YOU');
    drawParticles(state.particles);
    ctx.restore();

    if (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN || screen === SCREEN_PAUSED) {
      drawHud(state, muted);
    }
    if (screen === SCREEN_COUNTDOWN) drawCountdown(state);
    if (screen === SCREEN_TITLE) drawTitle(state, bestMs);
    if (screen === SCREEN_PAUSED) drawPaused();
    if (screen === SCREEN_RESULTS) drawResults(state, bestMs);
  }

  return { draw, setCamera, toWorld, camera };
}
