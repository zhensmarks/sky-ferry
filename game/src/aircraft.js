// The courier aircraft: its built-up model, and the flight model that gives the
// sortie its decisions — throttle against airspeed, bank against turn radius,
// stall below 55 knots, fuel against distance.

import * as THREE from '../vendor/three.module.min.js';
import { PALETTE, FLIGHT } from './config.js';

const DEG = Math.PI / 180;

/** A light single-engine mail plane, assembled from primitives so it reads as built. */
export function buildAircraft() {
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';

  const body = new THREE.MeshStandardMaterial({ color: PALETTE.aircraftBody, roughness: 0.42, metalness: 0.25 });
  const accent = new THREE.MeshStandardMaterial({ color: PALETTE.aircraftAccent, roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: PALETTE.aircraftDark, roughness: 0.6 });

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.6, 9.4, 12), body);
  fuselage.rotation.x = Math.PI / 2;
  group.add(fuselage);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.1, 12), accent);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -5.6;
  group.add(nose);

  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 10), dark);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -6.9;
  group.add(spinner);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.28, 2.5), accent);
  wing.position.set(0, 0.35, -0.6);
  group.add(wing);
  // Dihedral: two half-wings lifted a few degrees so the silhouette looks flown.
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 2.4), accent);
    tip.position.set(side * 6.1, 0.62, -0.6);
    tip.rotation.z = side * 5 * DEG;
    group.add(tip);
    const tipLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 8, 8),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff4a4a : 0x4affa2 }),
    );
    tipLight.position.set(side * 7.05, 0.66, -0.6);
    group.add(tipLight);
  }

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.3, 1.7), body);
  fin.position.set(0, 1.35, 3.9);
  group.add(fin);
  const finTop = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.9, 1.2), accent);
  finTop.position.set(0, 2.35, 4.2);
  group.add(finTop);

  const stab = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.2, 1.2), body);
  stab.position.set(0, 0.5, 4.3);
  group.add(stab);

  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.78, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x22303f, roughness: 0.12, metalness: 0.8 }),
  );
  canopy.scale.set(0.85, 0.7, 1.8);
  canopy.position.set(0, 0.72, -1.6);
  group.add(canopy);

  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.1, 6), dark);
    strut.position.set(side * 0.9, -0.62, -0.7);
    strut.rotation.z = side * 18 * DEG;
    group.add(strut);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.26, 10), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 1.35, -1.2, -0.7);
    group.add(wheel);
  }

  const propeller = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.7, 0.06), dark);
    blade.rotation.z = (i / 3) * Math.PI;
    propeller.add(blade);
  }
  propeller.position.z = -6.6;
  group.add(propeller);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xffb347 }),
  );
  beacon.position.set(0, 2.9, 4.0);
  group.add(beacon);

  // A landing light: it earns its place on the night leg, where the strip is dark.
  const landingLight = new THREE.SpotLight(0xfff0cf, 0, 900, Math.PI / 7, 0.45, 1.2);
  landingLight.position.set(0, -0.6, -5.6);
  landingLight.target.position.set(0, -14, -320);
  group.add(landingLight);
  group.add(landingLight.target);

  return { group, propeller, beacon, landingLight };
}

/** A fresh flight state for a leg, starting on the ground at a runway threshold. */
export function createFlightState(pose, mission) {
  return {
    x: pose.x,
    y: pose.y,
    z: pose.z,
    heading: pose.heading,
    pitch: 0,
    roll: 0,
    speed: pose.speed,
    throttle: 0.55,
    verticalSpeed: 0,
    fuel: mission.fuelStart,
    cargo: 100,
    onGround: true,
    landed: false,
    crashed: false,
    crashReason: '',
    touchdownSink: 0,
    legTime: 0,
    wind: mission.wind,
    gust: 0,
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function forwardVector(heading, pitch) {
  const cp = Math.cos(pitch);
  return { x: Math.sin(heading) * cp, y: Math.sin(pitch), z: -Math.cos(heading) * cp };
}

/**
 * The flight model, one tick at a time.
 * `input` carries pitch, roll, rudder (-1..1) and throttleDelta.
 */
export function updateFlightModel(state, input, dt, terrainAt, weather) {
  if (state.crashed || state.landed) {
    state.speed = Math.max(0, state.speed - 18 * dt);
    return state;
  }

  state.legTime += dt;

  // Throttle lever: held keys move it, and it stays where the pilot leaves it.
  state.throttle = clamp(state.throttle + input.throttleDelta * dt, FLIGHT.throttleIdle, 1);

  // Control authority falls off as the wing unloads: slow flight answers with a mush.
  const authority = clamp((state.speed - 30) / 66, 0.18, 1.25);

  state.pitch = clamp(state.pitch + input.pitch * FLIGHT.pitchRate * DEG * dt * authority, -62 * DEG, 58 * DEG);
  state.roll = clamp(state.roll + input.roll * FLIGHT.rollRate * DEG * dt * authority, -74 * DEG, 74 * DEG);
  if (input.roll === 0) state.roll *= 1 - 0.85 * dt; // wings level themselves a little

  // A banked wing turns: yaw rate = g·tan(bank)/v, doubled for a game's feel.
  const bankTurn = (FLIGHT.gravity * Math.tan(state.roll)) / Math.max(30, state.speed * FLIGHT.metresPerKnot);
  const rudderTurn = input.rudder * FLIGHT.rudderRate * DEG * authority;
  state.heading += (bankTurn * 2.05 + rudderTurn) * dt;
  if (state.heading > Math.PI) state.heading -= Math.PI * 2;
  if (state.heading < -Math.PI) state.heading += Math.PI * 2;

  // Speed: thrust against drag, and gravity along the flight path.
  const thrust = 26 * state.throttle * (state.onGround ? 0.8 : 1);
  const drag = 0.075 * state.speed + (state.speed > FLIGHT.cruiseSpeed ? 0.09 * (state.speed - FLIGHT.cruiseSpeed) : 0);
  const gravityAlong = Math.sin(state.pitch) * 46;
  state.speed = clamp(state.speed + (thrust - drag - gravityAlong) * dt, 0, FLIGHT.maxSpeed);

  // Lift deficit below the stall speed: the nose can be up and the aircraft still sinks.
  const stallDeficit = Math.max(0, FLIGHT.stallSpeed - state.speed);
  const baseClimb = state.speed * FLIGHT.metresPerKnot * Math.sin(state.pitch) * 1.55;
  const stallSink = stallDeficit * 0.42;
  const gustSink = weather && weather.gust ? weather.gust * 1.6 : 0;
  state.verticalSpeed = baseClimb - stallSink - gustSink;

  if (state.onGround) {
    state.verticalSpeed = 0;
    state.y = terrainAt.x && terrainAt.ground !== undefined ? terrainAt.ground + 1.35 : state.y;
    if (state.speed > 66 && state.pitch > 2.4 * DEG) {
      state.onGround = false;
      state.y += 1.0;
    }
  } else {
    state.y += state.verticalSpeed * dt;
  }

  const groundY = terrainAt.ground;
  const forward = forwardVector(state.heading, state.pitch);
  state.x += forward.x * state.speed * FLIGHT.metresPerKnot * dt;
  state.z += forward.z * state.speed * FLIGHT.metresPerKnot * dt;

  // Wind nudges the aircraft off the runway centreline and rocks the wings.
  if (weather) {
    state.x += weather.windX * dt * (state.onGround ? 0.2 : 1);
    state.z += weather.windZ * dt * (state.onGround ? 0.2 : 1);
    state.roll += weather.gust * 0.0009 * Math.sin(state.legTime * 3.1);
  }

  // Fuel: idle burn plus the throttle's share.
  state.fuel = Math.max(0, state.fuel - (0.06 + state.throttle * 0.42) * dt);
  if (state.fuel <= 0) {
    state.crashed = true;
    state.crashReason = 'Fuel exhausted — the engine quit short of the strip.';
    return state;
  }

  // Contact with the ground ends the sortie one way or the other.
  const clearance = state.y - groundY;
  if (clearance <= 1.5 && !state.onGround) {
    const onStrip = terrainAt.onRunway;
    const sink = -state.verticalSpeed;
    if (onStrip && sink < FLIGHT.touchdownSinkLimit && Math.abs(state.roll) < FLIGHT.touchdownBankLimit * DEG && state.speed < 165) {
      state.onGround = true;
      state.landed = true;
      state.y = groundY + 1.35;
      state.touchdownSink = sink;
      state.cargo = Math.max(0, state.cargo - Math.max(0, sink - 1.6) * 7);
    } else {
      state.crashed = true;
      state.crashReason = onStrip
        ? `Hard landing: ${Math.round(sink * 196)} ft/min onto the runway, gear collapsed.`
        : 'Flew into the terrain below the glide path.';
    }
  }

  if (clearance < 0.6 && state.onGround) {
    state.y = groundY + 1.35;
  }

  return state;
}
