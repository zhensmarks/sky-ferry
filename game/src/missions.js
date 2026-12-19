// The three legs of the dusk run: what each one asks, where its gate sits, and
// how an approach and a touchdown are judged.

import { RINGS, STRIPS, sampleTerrainHeight, onRunway, stripPoint, stripFrame } from './world.js';
import { MISSIONS, FLIGHT } from './config.js';

export function legMission(index) {
  return MISSIONS[Math.max(0, Math.min(MISSIONS.length - 1, index))];
}

export function findRing(id) {
  return RINGS.find((ring) => ring.id === id) || RINGS[0];
}

export function findStrip(id) {
  return STRIPS.find((strip) => strip.id === id) || STRIPS[0];
}

export function startStrip(mission) {
  return findStrip(mission.start);
}

export function targetStrip(mission) {
  return findStrip(mission.target);
}

export function legRing(mission) {
  return findRing(mission.ring);
}

export function distanceTo(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function horizontalDistance(a, b) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}

/** A gate counts as flown when the aircraft passes inside its hoop. */
export function gateFlown(flight, ring) {
  if (!ring) return false;
  const dx = flight.x - ring.x;
  const dy = flight.y - ring.y;
  const dz = flight.z - ring.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) < FLIGHT.ringRadius + 14;
}

/** Guidance toward the landing strip: range, how far off the centreline, and the runway heading. */
export function runwayGuidance(flight, strip) {
  const f = stripFrame(strip);
  const dx = strip.x - flight.x;
  const dz = strip.z - flight.z;
  const along = dx * f.alongX + dz * f.alongZ;
  const across = dx * f.acrossX + dz * f.acrossZ;
  let runwayHeading = (strip.heading * Math.PI) / 180;
  if (along < 0) runwayHeading += Math.PI; // land into the opposite threshold when downwind
  const distance = horizontalDistance(flight, strip);
  const threshold = stripPoint(strip, along > 0 ? -1 : 1);
  return {
    distance,
    across,
    along,
    threshold,
    runwayHeading,
    aligned: Math.abs(across) < 260 && distance < 2600,
  };
}

/** Where the target gate sits relative to the nose, for the heading tape's amber mark. */
export function bearingTo(flight, point) {
  const dx = point.x - flight.x;
  const dz = point.z - flight.z;
  let bearing = Math.atan2(dx, -dz);
  if (bearing < 0) bearing += Math.PI * 2;
  return bearing;
}

export function evaluateLanding(flight, mission) {
  const strip = targetStrip(mission);
  const stripHit = onRunway(strip, flight.x, flight.z, 10);
  const anywhere = STRIPS.find((candidate) => onRunway(candidate, flight.x, flight.z, 10));
  const ground = sampleTerrainHeight(flight.x, flight.z);
  return {
    strip,
    stripHit,
    anywhere: anywhere || null,
    ground,
    sinkRate: -flight.verticalSpeed,
    bank: Math.abs(flight.roll) * (180 / Math.PI),
  };
}

/** The one-line task the HUD shows for the leg's current phase. */
export function taskLine(phase, mission, info) {
  const strip = targetStrip(mission);
  const ring = legRing(mission);
  if (phase === 'takeoff') return `Climb out from ${findStrip(mission.start).name} — full throttle, ease back at 70 kt.`;
  if (phase === 'gate') return `Fly through the ${ring.name} — ${Math.round(info.gateDistance || 0)} m out, gate at ${Math.round(ring.y * 3.28084)} ft.`;
  if (phase === 'approach') return `Descend to ${strip.name} — ${(Math.round(info.distance || 0) / 1000).toFixed(2)} km, ${strip.elevation} m elevation.`;
  if (phase === 'rollout') return 'Touchdown — brake, the mail is delivered.';
  return mission.brief;
}

export function legSummary(flight, mission, seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return [
    `${mission.name} complete`,
    `${minutes}:${String(rest).padStart(2, '0')} flight time`,
    `Fuel left ${flight.fuel.toFixed(1)} kg`,
    `Cargo integrity ${Math.round(flight.cargo)}%`,
  ].join(' · ');
}
