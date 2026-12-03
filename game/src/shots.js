// The deterministic screenshot scenes behind ?shot=start|action|race|finish.
// Each one plays the real rules forward from a fresh world for a fixed time,
// the player steered by the same autopilot the AI uses, so the frame is what
// a real race looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { autopilotDrive } from './world.js';
import { SCREEN_COUNTDOWN, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

const ACTION_SECONDS = 26;
const RACE_SECONDS = 30;
const FINISH_LIMIT_SECONDS = 300;

/** Put the world into race phase immediately (no countdown) for staging. */
function skipCountdown(world) {
  world.startRace();
  world.state.phase = 'race';
  world.state.raceTime = 0;
  world.state.countdown = 0;
  world.state.countShown = 0;
  for (const car of world.state.cars) car.lapStartTime = 0;
}

function simulate(world, track, seconds) {
  const player = world.state.cars.find((c) => c.driver.name === 'YOU');
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const drive = autopilotDrive(track, player, 1.0, 0, player.wobblePhase, world.state.raceTime);
    world.step(STEP, drive, false);
    if (world.state.playerFinished) break;
  }
  return player;
}

function shotCamera(player, zoom) {
  return {
    x: player.x + Math.cos(player.angle) * 70,
    y: player.y + Math.sin(player.angle) * 70,
    zoom,
  };
}

/**
 * Set `world` to the named scene and return the screen to draw, the camera
 * to lock, and the best race time to show.
 */
export function stageShot(name, world, track) {
  world.reset();
  if (name !== 'action' && name !== 'race' && name !== 'finish') {
    // Title screen: the grid waits on the start straight, camera wide.
    const player = world.state.cars.find((c) => c.driver.name === 'YOU');
    return { screen: SCREEN_TITLE, camera: { x: player.x + 420, y: player.y - 100, zoom: 0.42 }, best: 0 };
  }
  skipCountdown(world);
  if (name === 'finish') {
    simulate(world, track, FINISH_LIMIT_SECONDS);
    const player = world.state.cars.find((c) => c.driver.name === 'YOU');
    return { screen: SCREEN_RESULTS, camera: shotCamera(player, 0.62), best: 0 };
  }
  const seconds = name === 'race' ? RACE_SECONDS : ACTION_SECONDS;
  const player = simulate(world, track, seconds);
  const zoom = name === 'race' ? 0.62 : 0.55;
  return { screen: SCREEN_PLAY, camera: shotCamera(player, zoom), best: 0 };
}
