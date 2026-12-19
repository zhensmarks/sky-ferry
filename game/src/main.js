// Sky Ferry: Dusk Run — the loop, the leg state machine and the staged moments
// the screenshots are taken from (?shot=approach|runway|storm|night&seed=1).

import * as THREE from '../vendor/three.module.min.js';
import { MISSIONS, FLIGHT, WORLD } from './config.js';
import { buildWorld, updateWorld, sampleTerrainHeight, onRunway, startPose, STRIPS, setRunwayLighting } from './world.js';
import { buildAircraft, createFlightState, updateFlightModel } from './aircraft.js';
import { createRenderer, createScene, placeChaseCamera, bindResize, applyLighting } from './render.js';
import { createHud, updateHud, showMessage, showScreen, headingDegrees } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import {
  legMission,
  targetStrip,
  legRing,
  gateFlown,
  runwayGuidance,
  bearingTo,
  taskLine,
  legSummary,
  startStrip,
} from './missions.js';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 1);

// A local error hook: a bad frame is easier to read here than in a console nobody sees.
window.addEventListener('error', (event) => {
  window.__err = `${event.message} @ ${event.filename || ''}:${event.lineno || 0}`;
});

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const stage = createScene(renderer);
bindResize(renderer, stage.camera);
const hud = createHud(document);
const input = createInput();
const audio = createAudio();

const world = buildWorld(stage.scene, SEED);
const aircraft = buildAircraft();
stage.scene.add(aircraft.group);
stage.lighting = { scene: stage.scene, sun: stage.sun, hemi: stage.hemi, sunDisc: stage.sunDisc, stars: stage.stars, fill: stage.fill, ambient: stage.ambient };

function makeRainLayer(count, opacity, minLen, maxLen) {
  const positions = new Float32Array(count * 6);
  const seeds = new Float32Array(count * 3);
  const lengths = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    seeds[i * 3] = (Math.random() - 0.5) * 560;
    seeds[i * 3 + 1] = Math.random() * 300;
    seeds[i * 3 + 2] = (Math.random() - 0.5) * 560;
    lengths[i] = minLen + Math.random() * (maxLen - minLen);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const lines = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({ color: 0xb9d2e6, transparent: true, opacity }),
  );
  lines.frustumCulled = false;
  lines.visible = false;
  stage.scene.add(lines);
  return { count, positions, seeds, lengths, geometry, lines };
}

const rainNear = makeRainLayer(900, 0.55, 26, 48);
const rainFar = makeRainLayer(1100, 0.22, 10, 20);

const state = {
  legIndex: 0,
  phase: 'title',       // title | briefing | takeoff | gate | approach | complete | crashed
  flight: null,
  mission: MISSIONS[0],
  message: '',
  elapsed: 0,
  paused: false,
  seed: SEED,
  shotMode: Boolean(SHOT),
};

function setPhase(phase) {
  state.phase = phase;
}

function beginLeg(index) {
  state.legIndex = Math.max(0, Math.min(MISSIONS.length - 1, index));
  state.mission = legMission(state.legIndex);
  const strip = startStrip(state.mission);
  state.flight = createFlightState(startPose(strip), state.mission);
  state.flight.strip = strip;
  for (const ring of world.rings) {
    ring.passed = false;
    ring.wanted = true;
  }
  world.storm.group.visible = state.mission.storm > 0.2;
  rainNear.lines.visible = state.mission.storm > 0.3;
  rainFar.lines.visible = state.mission.storm > 0.3;
  hud.lede.textContent = state.mission.brief;
  document.getElementById('briefing-title').textContent = state.mission.name;
  showScreen(hud, 'briefing');
  setPhase('briefing');
  applyConditions(state.mission);
}

function startFlight() {
  showScreen(hud, 'flying');
  showMessage(hud, '');
  setPhase('takeoff');
  state.paused = false;
  audio.start();
}

/** Where the leg stands: one tick of mission logic after the flight model ran. */
function updateMissionTick() {
  const flight = state.flight;
  const mission = state.mission;
  const ring = legRing(mission);
  const strip = targetStrip(mission);

  if (flight.crashed) {
    finishLeg(false, flight.crashReason);
    return;
  }

  const ground = sampleTerrainHeight(flight.x, flight.z);
  const clearance = flight.y - ground;

  if (state.phase === 'takeoff') {
    if (!flight.onGround && clearance > 28) {
      setPhase('gate');
      showMessage(hud, `Gear up — the ${ring.name} is ahead.`, 'info');
    }
  } else if (state.phase === 'gate') {
    if (gateFlown(flight, ring)) {
      ring.passed = true;
      setPhase('approach');
      showMessage(hud, `Gate flown. ${strip.name} is your strip — start down.`, 'good');
    }
  } else if (state.phase === 'approach') {
    if (flight.landed) {
      const onTarget = onRunway(strip, flight.x, flight.z, 12);
      const other = STRIPS.find((candidate) => onRunway(candidate, flight.x, flight.z, 12));
      if (onTarget) {
        setPhase('rollout');
        flight.speed = Math.min(flight.speed, 40);
        setTimeout(() => finishLeg(true, ''), 900);
      } else if (other) {
        finishLeg(false, `Set down at ${other.name} — the mail was billed to ${strip.name}.`);
      } else {
        finishLeg(false, 'Touched down off the runway.');
      }
    }
  }
}

function finishLeg(success, reason) {
  if (state.phase === 'complete' || state.phase === 'crashed') return;
  setPhase(success ? 'complete' : 'crashed');
  const flight = state.flight;
  if (success) {
    document.getElementById('result-title').textContent = `Leg ${state.legIndex + 1} complete`;
    document.getElementById('result-body').textContent = legSummary(flight, state.mission, flight.legTime);
    document.getElementById('result-hint').textContent =
      state.legIndex < MISSIONS.length - 1 ? 'PRESS ENTER FOR THE NEXT LEG' : 'ROUTE COMPLETE — PRESS R TO FLY IT AGAIN';
  } else {
    document.getElementById('result-title').textContent = 'Sortie lost';
    document.getElementById('result-body').textContent = `${reason} Leg ${state.legIndex + 1} of ${MISSIONS.length}.`;
    document.getElementById('result-hint').textContent = 'PRESS R TO TRY THE LEG AGAIN';
  }
  showScreen(hud, 'result');
}

function advanceScreens() {
  if (state.shotMode) return;
  if (state.phase === 'title') {
    beginLeg(0);
    return;
  }
  if (state.phase === 'briefing') {
    startFlight();
    return;
  }
  if (state.phase === 'complete') {
    if (state.legIndex < MISSIONS.length - 1) beginLeg(state.legIndex + 1);
    else beginLeg(0);
    return;
  }
  if (state.phase === 'crashed') {
    beginLeg(state.legIndex);
  }
}

input.on('confirm', advanceScreens);
input.on('restart', () => {
  if (state.shotMode) return;
  beginLeg(state.phase === 'title' ? 0 : state.legIndex);
});
input.on('flaps', () => {
  if (!state.flight) return;
  state.flight.flaps = !state.flight.flaps;
  showMessage(hud, state.flight.flaps ? 'Flaps down' : 'Flaps up', 'info');
  setTimeout(() => showMessage(hud, ''), 900);
});

function applyConditions(mission) {
  applyLighting(stage.lighting, renderer, mission, mission.storm);
  const night = Math.max(0, Math.min(1, (0.55 - mission.daylight) / 0.55));
  setRunwayLighting(world.runways, night);
  aircraft.landingLight.intensity = night * 2.4;
  world.clouds.group.visible = mission.storm < 0.5;
}

function weatherFor(mission) {
  const gust = mission.storm * 5.2 + (mission.wind > 10 ? 1.4 : 0);
  const angle = 0.6 + mission.wind * 0.05;
  return {
    gust,
    windX: Math.cos(angle) * mission.wind * 1.5,
    windZ: Math.sin(angle) * mission.wind * 1.5,
  };
}

function tick(dt) {
  const flight = state.flight;
  const mission = state.mission;
  state.elapsed += dt;

  const demand = state.shotMode ? { pitch: 0, roll: 0, rudder: 0, throttleDelta: 0 } : input.readDemand();
  const ground = sampleTerrainHeight(flight.x, flight.z);
  const strip = targetStrip(mission);
  updateFlightModel(
    flight,
    demand,
    dt,
    { ground, onRunway: onRunway(strip, flight.x, flight.z, 8) },
    weatherFor(mission),
  );

  updateMissionTick();

  const active = state.phase !== 'title';
  aircraft.group.position.set(flight.x, flight.y, flight.z);
  aircraft.group.rotation.set(-flight.pitch, flight.heading, -flight.roll);
  aircraft.propeller.rotation.z += dt * (8 + flight.throttle * 46);
  aircraft.beacon.visible = Math.sin(state.elapsed * 4) > 0;

  placeChaseCamera(stage.camera, flight, dt, mission.storm * 0.06);
  applyConditions(mission);
  updateWorld(world, dt, state.elapsed, { ring: mission.ring });
  updateWeatherVisuals(dt, flight, mission);

  if (active) {
    const ring = legRing(mission);
    const guidance = runwayGuidance(flight, strip);
    const info = {
      gateDistance: gateFlown(flight, ring) ? 0 : Math.sqrt((flight.x - ring.x) ** 2 + (flight.z - ring.z) ** 2),
      distance: guidance.distance,
      gateY: ring.y,
      stripElevation: strip.elevation,
      targetHeading: headingDegrees(bearingTo(flight, state.phase === 'approach' ? strip : ring)),
      task: taskLine(state.phase, mission, { gateDistance: Math.sqrt((flight.x - ring.x) ** 2 + (flight.z - ring.z) ** 2), distance: guidance.distance }),
    };
    updateHud(hud, flight, mission, info);
    audio.update(flight, true);
  }
}

function updateWeatherVisuals(dt, flight, mission) {
  const inStorm = mission.storm > 0.25;
  rainNear.lines.visible = inStorm;
  rainFar.lines.visible = inStorm;
  if (!inStorm) return;
  const slant = 0.35 + mission.wind * 0.05;
  for (const layer of [rainNear, rainFar]) {
    const { count, seeds, lengths, lines } = layer;
    const positions = lines.geometry.attributes.position;
    const baseY = layer === rainNear ? flight.y - 40 : flight.y - 10;
    lines.position.set(stage.camera.position.x, baseY, stage.camera.position.z);
    for (let i = 0; i < count; i++) {
      let y = seeds[i * 3 + 1] - dt * 230;
      let x = seeds[i * 3] + dt * 60 * slant;
      if (y < -40) {
        y = 280;
        x = (Math.random() - 0.5) * 560;
        seeds[i * 3 + 2] = (Math.random() - 0.5) * 560;
      }
      if (x > 280) x = -280;
      seeds[i * 3] = x;
      seeds[i * 3 + 1] = y;
      const z = seeds[i * 3 + 2];
      const len = lengths[i];
      positions.setXYZ(i * 2, x, y, z);
      positions.setXYZ(i * 2 + 1, x - slant * len, y + len, z + len * 0.12);
    }
    lines.geometry.attributes.position.needsUpdate = true;
  }
}

function renderFrame() {
  renderer.render(stage.scene, stage.camera);
}

// ---- shot staging: composed frames, not a paused first frame ----

function stageShot(name) {
  const setups = {
    // Harbour gate 300 m ahead, banked onto the centreline above the coast island.
    approach: { leg: 0, x: 118, y: 196, z: 480, heading: Math.PI, speed: 138, pitch: -0.055, roll: 0.16, vertical: -2.2, phase: 'gate' },
    // Short final for the hill strip: threshold bars, edge lights and the runway ahead.
    runway: { leg: 0, x: -560, y: 74, z: 800, heading: 3.07, speed: 104, pitch: -0.05, roll: 0.02, vertical: -2.8, phase: 'approach' },
    // Inside the squall line, gate just ahead of the nose, wings kicked by the gust.
    storm: { leg: 1, x: 532, y: 690, z: 1276, heading: 2.5, speed: 132, pitch: 0.03, roll: -0.09, vertical: 1.4, phase: 'gate' },
    // Night approach: runway lights strung across the dark, stars out.
    night: { leg: 2, x: 372, y: 118, z: -1960, heading: -0.15, speed: 101, pitch: -0.05, roll: 0.04, vertical: -2.6, phase: 'approach' },
  };
  const setup = setups[name] || setups.approach;
  beginLeg(setup.leg);
  showScreen(hud, 'flying');
  state.phase = setup.phase;
  const flight = state.flight;
  flight.x = setup.x;
  flight.z = setup.z;
  flight.y = setup.y;
  flight.heading = setup.heading;
  flight.pitch = setup.pitch;
  flight.roll = setup.roll;
  flight.speed = setup.speed;
  flight.verticalSpeed = setup.vertical;
  flight.onGround = false;
  flight.throttle = name === 'night' ? 0.58 : 0.76;
  flight.fuel = name === 'night' ? 31.4 : state.mission.fuelStart - 21;
  flight.cargo = name === 'storm' ? 88 : 97;
  flight.legTime = name === 'storm' ? 142 : 96;

  const ring = legRing(state.mission);
  const strip = targetStrip(state.mission);
  if (name === 'approach') ring.y = flight.y + 24;
  if (name === 'storm') ring.y = flight.y + 8;
  world.rings.forEach((handle) => {
    const active = handle.ring.id === ring.id;
    handle.wanted = active;
    handle.group.position.set(handle.ring.x, ring.y, handle.ring.z);
    handle.group.visible = active;
  });

  aircraft.group.position.set(flight.x, flight.y, flight.z);
  aircraft.group.rotation.set(-flight.pitch, flight.heading, -flight.roll);
  const cp = Math.cos(flight.pitch);
  const forward = { x: Math.sin(flight.heading) * cp, y: Math.sin(flight.pitch), z: -Math.cos(flight.heading) * cp };
  stage.camera.position.set(flight.x - forward.x * 26, flight.y + 7.4, flight.z - forward.z * 26);
  stage.camera.up.set(Math.sin(-flight.roll) * 0.55, 1, 0);
  stage.camera.lookAt(flight.x + forward.x * 55, flight.y + forward.y * 55 - 5.0, flight.z + forward.z * 55);
  applyConditions(state.mission);
  updateWorld(world, 0.016, state.elapsed, { ring: state.mission.ring });
  updateWeatherVisuals(0.016, flight, state.mission);

  const gateDistance = Math.round(Math.sqrt((flight.x - ring.x) ** 2 + (flight.z - ring.z) ** 2));
  const distance = Math.round(Math.sqrt((flight.x - strip.x) ** 2 + (flight.z - strip.z) ** 2));
  updateHud(hud, flight, state.mission, {
    gateDistance,
    distance,
    gateY: ring.y,
    stripElevation: strip.elevation,
    targetHeading: headingDegrees(bearingTo(flight, state.phase === 'approach' ? strip : ring)),
    task: taskLine(state.phase, state.mission, { gateDistance, distance }),
  });
  showMessage(hud, '');
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.shotMode) {
    if (state.flight && ['takeoff', 'gate', 'approach', 'rollout'].includes(state.phase)) tick(dt);
    else if (state.flight) {
      aircraft.group.position.set(state.flight.x, state.flight.y, state.flight.z);
      aircraft.group.rotation.set(-state.flight.pitch, state.flight.heading, -state.flight.roll);
    }
  }
  renderFrame();
  requestAnimationFrame(frame);
}

if (SHOT) {
  stageShot(SHOT);
  // A couple of frames so textures and the sky are settled before the capture.
  renderFrame();
  requestAnimationFrame(() => {
    renderFrame();
    requestAnimationFrame(renderFrame);
  });
  window.__skyFerryReady = true;
} else {
  beginLeg(0);
  showScreen(hud, 'title');
  setPhase('title');
  requestAnimationFrame(frame);
  window.__skyFerry = { state, world, renderer, stage, step: (dt) => tick(dt) };
}

// Expose a tiny hook for local capture scripts.
window.__skyFerryShoot = (name) => {
  stageShot(name);
  renderFrame();
};
