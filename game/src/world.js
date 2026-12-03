// Sunset Switchback — the race itself: car physics with drift, AI opponents
// that follow the racing line, lap counting gated by checkpoints so cutting
// the grass cannot steal a lap, boost pads, collisions, dust and skid marks.

import { AI_COUNT, CAR, CHECKPOINT_FRACTIONS, CHECKPOINTS_TO_COUNT, DRIVERS, TOTAL_LAPS, TRACK_WIDTH } from './config.js';

export const EVENT_CHECKPOINT = 1;
export const EVENT_LAP = 2;
export const EVENT_FINISH = 4;
export const EVENT_BUMP = 8;
export const EVENT_BOOST = 16;

/** "1:23.456" from seconds. */
export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.---';
  const totalMs = Math.round(seconds * 1000);
  const m = Math.floor(totalMs / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** The autopilot / AI drive for one car: steer at a point up the track, brake for sharp bends. */
export function autopilotDrive(track, car, skill, lateralOffset, wobblePhase, time) {
  const lookahead = 120 + Math.abs(car.forwardSpeed) * 0.38;
  const target = track.pointAhead(car.nearAlong, lookahead);
  const wobble = Math.sin(time * 0.7 + wobblePhase) * 6;
  const tx = target.x + -Math.sin(target.angle) * (lateralOffset + wobble);
  const ty = target.y + Math.cos(target.angle) * (lateralOffset + wobble);
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const steer = clamp(angleDiff(desired, car.angle) * 2.4, -1, 1);
  // Brake when the road ahead bends hard and we are carrying speed.
  const aheadAngle = track.pointAhead(car.nearAlong, lookahead * 2.1).angle;
  const bend = Math.abs(angleDiff(aheadAngle, car.angle));
  const brake = bend > 0.55 && Math.abs(car.forwardSpeed) > 300 * skill;
  return { steer, throttle: !brake, brake, drift: false };
}

export function createWorld(random, track) {
  const state = {
    phase: 'title',
    countdown: 0,
    countShown: 4,
    raceTime: 0,
    cars: [],
    particles: [],
    skidMarks: [],
    playerFinished: false,
    finishedOrder: [],
    bestLap: null,
  };

  function makeCar(driver, slot) {
    return {
      driver,
      slot,
      x: 0,
      y: 0,
      angle: 0,
      vx: 0,
      vy: 0,
      forwardSpeed: 0,
      lateralSpeed: 0,
      dist: 0,
      prevAlong: 0,
      nearAlong: 0,
      nearIndex: 0,
      hint: 0,
      lap: 1,
      completedLaps: 0,
      lapStartTime: 0,
      lapTimes: [],
      checkpointsHit: 0,
      nextCheckpoint: 0,
      boostTime: 0,
      offTrack: false,
      drifting: false,
      finished: false,
      finishTime: null,
      lateralOffset: driver.name === 'YOU' ? 0 : random.range(-26, 26),
      wobblePhase: random.range(0, Math.PI * 2),
      position: slot + 1,
      speedKmh: 0,
    };
  }

  function placeOnGrid(car) {
    const back = 50 + car.slot * 58;
    const lateral = car.slot % 2 === 0 ? -30 : 30;
    const along = (((-back) % track.total) + track.total) % track.total;
    const point = track.pointAhead(along, 0);
    car.x = point.x + -Math.sin(point.angle) * lateral;
    car.y = point.y + Math.cos(point.angle) * lateral;
    car.angle = point.angle;
    car.vx = 0;
    car.vy = 0;
    car.forwardSpeed = 0;
    car.lateralSpeed = 0;
    car.dist = -back;
    car.prevAlong = along;
    car.nearAlong = along;
    car.nearIndex = 0;
    car.hint = 0;
    car.lap = 1;
    car.completedLaps = 0;
    car.lapStartTime = 0;
    car.lapTimes = [];
    car.checkpointsHit = 0;
    car.nextCheckpoint = 0;
    car.boostTime = 0;
    car.offTrack = false;
    car.drifting = false;
    car.finished = false;
    car.finishTime = null;
    car.position = car.slot + 1;
    car.speedKmh = 0;
  }

  function reset() {
    state.phase = 'title';
    state.countdown = 0;
    state.countShown = 4;
    state.raceTime = 0;
    state.cars = DRIVERS.slice(0, AI_COUNT + 1).map((driver, i) => makeCar(driver, i));
    // Player starts last on the grid; the AI cars fill the rows ahead.
    state.cars.sort((a, b) => a.slot - b.slot);
    state.cars[0].slot = 3; // YOU, last row
    state.cars[1].slot = 0;
    state.cars[2].slot = 1;
    state.cars[3].slot = 2;
    for (const car of state.cars) placeOnGrid(car);
    state.particles = [];
    state.skidMarks = [];
    state.playerFinished = false;
    state.finishedOrder = [];
    state.bestLap = null;
  }

  function startRace() {
    state.phase = 'countdown';
    state.countdown = 3.0;
    state.countShown = 3;
    state.raceTime = 0;
  }

  function addParticle(x, y, vx, vy, life, size, color) {
    if (state.particles.length > 320) state.particles.shift();
    state.particles.push({ x, y, vx, vy, life, maxLife: life, size, color });
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.skidMarks.length - 1; i >= 0; i -= 1) {
      state.skidMarks[i].life -= dt * 0.25;
      if (state.skidMarks[i].life <= 0) state.skidMarks.splice(i, 1);
    }
  }

  function updatePositions() {
    const player = state.cars.find((c) => c.driver.name === 'YOU');
    const ranked = [...state.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.dist - a.dist;
    });
    ranked.forEach((car, i) => {
      car.position = i + 1;
    });
    return player;
  }

  function stepCar(car, drive, dt, events) {
    if (car.finished) return events;
    const fwdX = Math.cos(car.angle);
    const fwdY = Math.sin(car.angle);
    const rightX = -fwdY;
    const rightY = fwdX;
    let vf = car.vx * fwdX + car.vy * fwdY;
    let vr = car.vx * rightX + car.vy * rightY;

    const near = track.nearest(car.x, car.y, car.hint);
    car.hint = near.index;
    car.nearAlong = near.along;
    car.nearIndex = near.index;
    car.offTrack = near.dist > TRACK_WIDTH / 2;

    const pad = track.boostAt(car.x, car.y, car.hint);
    if (pad && car.boostTime <= 0) {
      car.boostTime = CAR.boostSeconds;
      events |= EVENT_BOOST;
      for (let i = 0; i < 14; i += 1) {
        addParticle(car.x - fwdX * 20, car.y - fwdY * 20, -fwdX * random.range(60, 160) + random.range(-40, 40), -fwdY * random.range(60, 160) + random.range(-40, 40), 0.5, random.range(3, 6), '#39e6ff');
      }
    }
    if (car.boostTime > 0) car.boostTime -= dt;

    const skill = car.driver.skill;
    let maxSpeed = CAR.maxSpeed * skill;
    if (car.boostTime > 0) maxSpeed = CAR.boostMaxSpeed;
    else if (car.offTrack) maxSpeed = CAR.offTrackMaxSpeed;
    // Rubber-band the AI a touch so the field stays close all race.
    if (car.driver.name !== 'YOU' && state.cars.length > 1) {
      const player = state.cars.find((c) => c.driver.name === 'YOU');
      if (player && !player.finished) {
        if (car.dist < player.dist - 420) maxSpeed *= 1.045;
        else if (car.dist > player.dist + 420) maxSpeed *= 0.955;
      }
    }

    const accelScale = (car.offTrack ? CAR.offTrackAccel : 1) * (car.boostTime > 0 ? CAR.boostAccel : 1);
    if (drive.throttle) vf += CAR.accel * accelScale * dt;
    if (drive.brake) {
      if (vf > 5) vf -= CAR.brake * dt;
      else vf -= CAR.accel * 0.55 * dt;
    }
    vf -= vf * CAR.drag * dt;
    if (vf > maxSpeed) vf = maxSpeed;
    if (vf < -CAR.reverseMax) vf = -CAR.reverseMax;
    if (!drive.throttle && !drive.brake) vf *= Math.exp(-0.35 * dt);

    const authority = clamp(Math.abs(vf) / CAR.turnRefSpeed, 0, 1) * (1 - 0.32 * (Math.abs(vf) / CAR.maxSpeed));
    car.angle += drive.steer * CAR.turnRate * authority * (vf >= 0 ? 1 : -1) * dt;

    car.drifting = Boolean(drive.drift) && Math.abs(vf) > 180;
    const grip = car.drifting ? CAR.driftGrip : car.offTrack ? CAR.offTrackGrip : CAR.grip;
    vr *= Math.exp(-grip * dt);

    const nFwdX = Math.cos(car.angle);
    const nFwdY = Math.sin(car.angle);
    const nRightX = -nFwdY;
    const nRightY = nFwdX;
    car.vx = nFwdX * vf + nRightX * vr;
    car.vy = nFwdY * vf + nRightY * vr;
    car.forwardSpeed = vf;
    car.lateralSpeed = vr;
    car.speedKmh = Math.abs(vf) * 0.36;

    const prevX = car.x;
    const prevY = car.y;
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.x = clamp(car.x, 24, track.worldW - 24);
    car.y = clamp(car.y, 24, track.worldH - 24);

    // Skid marks from the rear axle while sliding.
    if ((car.drifting || Math.abs(vr) > 130) && Math.abs(vf) > 120) {
      const rx = car.x - nFwdX * 14;
      const ry = car.y - nFwdY * 14;
      if (state.skidMarks.length > 260) state.skidMarks.shift();
      state.skidMarks.push({ x1: prevX - nFwdX * 14, y1: prevY - nFwdY * 14, x2: rx, y2: ry, life: 1 });
    }
    // Dust kicked up off the asphalt.
    if (car.offTrack && Math.abs(vf) > 90 && random.next() < 0.5) {
      addParticle(car.x + random.range(-12, 12), car.y + random.range(-12, 12), random.range(-30, 30), random.range(-30, 30), 0.7, random.range(4, 9), '#cbb98a');
    }
    // Boost flames.
    if (car.boostTime > 0) {
      addParticle(car.x - nFwdX * 22, car.y - nFwdY * 22, -nFwdX * 120 + random.range(-25, 25), -nFwdY * 120 + random.range(-25, 25), 0.3, random.range(4, 8), random.next() < 0.5 ? '#39e6ff' : '#ffd75e');
    }

    // ---- Progress, checkpoints and laps ----
    const prevAlong = car.prevAlong;
    let delta = near.along - prevAlong;
    if (delta > track.total / 2) delta -= track.total;
    if (delta < -track.total / 2) delta += track.total;
    const maxDelta = (Math.abs(vf) + 80) * dt + 10;
    delta = clamp(delta, -maxDelta, maxDelta);
    car.dist += delta;
    car.prevAlong = near.along;

    const prevFrac = prevAlong / track.total;
    const newFrac = near.along / track.total;
    const crossedLine = newFrac < prevFrac - 0.5;
    const collect = (from, to) => {
      while (car.nextCheckpoint < CHECKPOINT_FRACTIONS.length) {
        const f = CHECKPOINT_FRACTIONS[car.nextCheckpoint];
        if (f > from && f <= to) {
          car.nextCheckpoint += 1;
          car.checkpointsHit += 1;
          if (car.driver.name === 'YOU') events |= EVENT_CHECKPOINT;
        } else break;
      }
    };
    if (crossedLine) collect(prevFrac, 1);
    else collect(prevFrac, newFrac);
    if (crossedLine) {
      const lapTime = state.raceTime - car.lapStartTime;
      if (car.checkpointsHit >= CHECKPOINTS_TO_COUNT) {
        car.completedLaps += 1;
        car.lapTimes.push(lapTime);
        if (car.driver.name === 'YOU') {
          events |= EVENT_LAP;
          if (state.bestLap === null || lapTime < state.bestLap) state.bestLap = lapTime;
        }
        if (car.completedLaps >= TOTAL_LAPS) {
          car.finished = true;
          car.finishTime = state.raceTime;
          state.finishedOrder.push(car);
          if (car.driver.name === 'YOU') {
            events |= EVENT_FINISH;
            state.playerFinished = true;
            state.phase = 'finished';
          }
        }
      }
      car.lapStartTime = state.raceTime;
      car.lap = Math.min(car.completedLaps + 1, TOTAL_LAPS);
      car.checkpointsHit = 0;
      car.nextCheckpoint = 0;
      if (crossedLine && newFrac < 0.5) collect(0, newFrac);
    }
    return events;
  }

  function collideCars() {
    const cars = state.cars;
    let bumped = false;
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        if (a.finished && b.finished) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = CAR.radius * 2 - 4;
        if (d > 0.01 && d < min) {
          const nx = dx / d;
          const ny = dy / d;
          const overlap = (min - d) / 2;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
          const relVx = b.vx - a.vx;
          const relVy = b.vy - a.vy;
          const rel = relVx * nx + relVy * ny;
          if (rel < 0) {
            const push = -rel * 0.45;
            a.vx -= nx * push;
            a.vy -= ny * push;
            b.vx += nx * push;
            b.vy += ny * push;
            if (Math.abs(rel) > 150) {
              bumped = true;
              const mx = (a.x + b.x) / 2;
              const my = (a.y + b.y) / 2;
              for (let k = 0; k < 8; k += 1) {
                addParticle(mx, my, random.range(-140, 140), random.range(-140, 140), 0.35, random.range(2, 4), '#ffd75e');
              }
            }
          }
        }
      }
    }
    return bumped;
  }

  /**
   * Advance the race one fixed step. `drive` is the player's input
   * ({steer, throttle, brake, drift}); `attract` steps the title-screen
   * backdrop without racing. Returns an event bitmask.
   */
  function step(dt, drive, attract) {
    let events = 0;
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      const shown = Math.ceil(state.countdown);
      if (shown !== state.countShown && shown >= 0) state.countShown = shown;
      if (state.countdown <= 0) {
        state.phase = 'race';
        state.raceTime = 0;
        for (const car of state.cars) car.lapStartTime = 0;
      }
      updateParticles(dt);
      return events;
    }
    if (state.phase !== 'race' || attract) {
      updateParticles(dt);
      return events;
    }
    state.raceTime += dt;
    const player = state.cars.find((c) => c.driver.name === 'YOU');
    for (const car of state.cars) {
      if (car.finished) continue;
      if (car === player) {
        events = stepCar(car, drive, dt, events);
      } else {
        const aiDrive = autopilotDrive(track, car, car.driver.skill, car.lateralOffset, car.wobblePhase, state.raceTime);
        events = stepCar(car, aiDrive, dt, events);
      }
    }
    if (collideCars()) {
      const p = state.cars.find((c) => c.driver.name === 'YOU');
      if (p && Math.abs(p.forwardSpeed) > 60) events |= EVENT_BUMP;
    }
    updatePositions();
    updateParticles(dt);
    return events;
  }

  reset();
  return { state, reset, startRace, step, updatePositions, formatTime };
}
