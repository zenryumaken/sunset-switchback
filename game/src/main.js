// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between five screens: title, countdown, play, paused and results.
//
// ?seed=N fixes the decoration scatter and AI wobble. ?shot=start|action|
// race|finish (with &seed=N) stages that scene instead of running the loop,
// paints it twice with a locked camera and sets window.__shotReady.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createWorld, EVENT_BOOST, EVENT_BUMP, EVENT_CHECKPOINT, EVENT_FINISH } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;
/** How long the GO! flash stays up after the lights go out. */
const GO_SECONDS = 0.7;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
// Size the canvas buffer to the window (capped at 2x for sharpness without
// wasting fill rate); the renderer lays the game out in 1280x720 logical px.
function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();
const random = createRandom(seed);
const track = createTrack(random);
const world = createWorld(random, track);
const renderer = createRenderer(canvas, track);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best time then lasts this visit only.
  }
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function runShot(name) {
  const scene = stageShot(name, world, track);
  renderer.setCamera(scene.camera.x, scene.camera.y, scene.camera.zoom);
  const player = world.state.cars.find((c) => c.driver.name === 'YOU');
  window.__shotInfo = {
    screen: scene.screen,
    lap: player.lap,
    position: player.position,
    speedKmh: Math.round(player.speedKmh),
    raceTime: Math.round(world.state.raceTime * 1000) / 1000,
    finished: world.state.playerFinished,
    lapTimes: player.lapTimes.map((t) => Math.round(t * 1000) / 1000),
  };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false, true);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastCountShown = 3;
  // Debug handle for play-testing: the live state, read-only from the console.
  window.__raceState = world.state;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    world.startRace();
    audio.startEngine();
    screen = SCREEN_COUNTDOWN;
    lastCountShown = 3;
    announce('Countdown. Three, two, one, go!');
  }

  function endGame() {
    screen = SCREEN_RESULTS;
    audio.finish();
    const totalMs = Math.round(world.state.raceTime * 1000);
    if (!best || totalMs < best) {
      best = totalMs;
      saveBest(best);
    }
    const player = world.state.cars.find((c) => c.driver.name === 'YOU');
    announce(`Race complete. Finished ${player.position} of ${world.state.cars.length} in ${world.state.raceTime.toFixed(1)} seconds.`);
  }

  function handleActions() {
    let actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_RESULTS)) {
      startGame();
      return 0;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return actions;
  }

  /** Steering -1..1 and throttle/brake from keys, or toward the pointer. */
  function readDrive() {
    const inputState = input.drive();
    const player = world.state.cars.find((c) => c.driver.name === 'YOU');
    let steer = inputState.steerKeys;
    if (inputState.pointer) {
      const worldPoint = renderer.toWorld(inputState.pointerX, inputState.pointerY);
      const desired = Math.atan2(worldPoint.y - player.y, worldPoint.x - player.x);
      let diff = desired - player.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      steer = clamp(diff * 2.5, -1, 1);
    }
    return {
      steer,
      throttle: inputState.throttle,
      brake: inputState.brake,
      drift: inputState.drift,
    };
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) return;
    const drive = readDrive();
    const events = world.step(STEP, drive, false);
    const player = world.state.cars.find((c) => c.driver.name === 'YOU');
    if (events & EVENT_CHECKPOINT) audio.checkpoint();
    if (events & EVENT_BOOST) audio.boost();
    if (events & EVENT_BUMP) audio.bump();
    if (events & EVENT_FINISH) endGame();
    if (screen === SCREEN_COUNTDOWN && world.state.phase === 'race') {
      if (world.state.countShown === 1 && lastCountShown !== 0) {
        // The lights just went out: GO!
        world.state.countShown = 0;
        lastCountShown = 0;
        audio.countBeep(true);
      }
      if (world.state.raceTime > GO_SECONDS) screen = SCREEN_PLAY;
    } else if (screen === SCREEN_COUNTDOWN && world.state.countShown !== lastCountShown) {
      lastCountShown = world.state.countShown;
      audio.countBeep(false);
    }
    audio.setEngine(Math.abs(player.forwardSpeed) / 520, screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN);
    audio.setSkid(player.drifting || (player.offTrack && Math.abs(player.forwardSpeed) > 90));
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, audio.isMuted(), false);
  }

  // Leaving the tab pauses a running race rather than letting it run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Switchback. Three laps of a coastal circuit. Press Space or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
