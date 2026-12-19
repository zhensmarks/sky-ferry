// Terrain, sea, islands, runways, target rings and weather for Sky Ferry: Dusk Run.
// Everything is generated from one height field so the physics, the mesh and the
// navigation markers all agree on where the ground is.

import * as THREE from '../vendor/three.module.min.js';
import { WORLD, PALETTE } from './config.js';

/** Small deterministic PRNG so a seed always rebuilds the same archipelago. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iz, seed) {
  let h = ix * 374761393 + iz * 668265263 + seed * 2147483647;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

/** Value noise, bilinearly smoothed, in [0,1]. */
function valueNoise(x, z, seed) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fz = smooth(z - iz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
}

function fbm(x, z, seed, octaves = 4) {
  let sum = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, z * freq, seed + i * 17) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

/** The four islands the courier route visits, as falloff cones with a volcanic core. */
export const ISLANDS = [
  { name: 'Harbour Isle', x: 0, z: 0, radius: 1180, peak: 210, seed: 11, coast: true },
  { name: 'Ash Ridge', x: -520, z: 2150, radius: 1040, peak: 690, seed: 29 },
  { name: 'Windward Cay', x: 1880, z: 880, radius: 760, peak: 380, seed: 41 },
  { name: 'Lantern Isle', x: 320, z: -2050, radius: 900, peak: 280, seed: 53 },
];

/** Runway strips: a flattened bench cut into the island, with an elevation and heading. */
export const STRIPS = [
  { id: 'coast', name: 'Coast strip', island: 0, x: 0, z: -300, heading: 0, elevation: 14, length: 620 },
  { id: 'hill', name: 'Ash Ridge strip', island: 1, x: -520, z: 1250, heading: 4, elevation: 34, length: 560 },
  { id: 'windward', name: 'Windward strip', island: 2, x: 1880, z: 640, heading: 18, elevation: 26, length: 500 },
  { id: 'night', name: 'Lantern strip', island: 3, x: 320, z: -2300, heading: 0, elevation: 18, length: 540 },
];

export const RINGS = [
  { id: 'harbour', name: 'Harbour gate', x: 120, z: 780, y: 190, facing: 3.14 },
  { id: 'strait', name: 'Strait gate', x: 700, z: 1500, y: 700, facing: 0.64 },
  { id: 'coastline', name: 'Coastline gate', x: 420, z: -1080, y: 150, facing: 0.70 },
];

/** Local frame of a strip: unit vectors along and across the runway. */
export function stripFrame(strip) {
  const a = (strip.heading * Math.PI) / 180;
  return {
    alongX: Math.sin(a),
    alongZ: Math.cos(a),
    acrossX: Math.cos(a),
    acrossZ: -Math.sin(a),
  };
}

export function stripPoint(strip, t, side = 0) {
  const f = stripFrame(strip);
  return {
    x: strip.x + f.alongX * t * (strip.length / 2) + f.acrossX * side,
    z: strip.z + f.alongZ * t * (strip.length / 2) + f.acrossZ * side,
    y: strip.elevation,
  };
}

/** Where the aircraft starts each leg: threshold, nose down the runway. */
export function startPose(strip) {
  const p = stripPoint(strip, -0.86);
  return { x: p.x, y: strip.elevation + 1.2, z: p.z, heading: (strip.heading * Math.PI) / 180, pitch: 0, roll: 0, speed: 78 };
}

function islandField(x, z) {
  let h = -48;
  for (const island of ISLANDS) {
    const dx = x - island.x;
    const dz = z - island.z;
    const d = Math.sqrt(dx * dx + dz * dz) / island.radius;
    if (d >= 1.35) continue;
    const falloff = Math.max(0, 1 - d * d);
    const ridge = fbm(x * 0.0016 + 3.1, z * 0.0016 - 1.7, island.seed, 4);
    let cone = island.peak * Math.pow(falloff, 1.65) * (0.55 + 0.75 * ridge);
    if (!island.coast) {
      // A sharper volcanic summit, with a crater notch at the very top.
      const core = Math.max(0, 1 - Math.pow(d * 3.1, 2));
      cone += island.peak * 0.6 * core;
      cone -= island.peak * 0.32 * Math.max(0, 1 - Math.pow(d * 14, 2));
    }
    h = Math.max(h, cone - 6);
  }
  h += fbm(x * 0.006, z * 0.006, 91, 3) * 9 - 4;
  return h;
}

/** Height of the ground at (x,z), with each runway bench cut flat into its island. */
export function sampleTerrainHeight(x, z) {
  let h = islandField(x, z);
  for (const strip of STRIPS) {
    const f = stripFrame(strip);
    const dx = x - strip.x;
    const dz = z - strip.z;
    const along = dx * f.alongX + dz * f.alongZ;
    const across = dx * f.acrossX + dz * f.acrossZ;
    const halfLen = strip.length / 2;

    if (Math.abs(along) > halfLen + 560 || Math.abs(across) > 240) continue;

    if (Math.abs(along) <= halfLen + 40 && Math.abs(across) <= 100) {
      h = strip.elevation;
    } else if (Math.abs(along) <= halfLen + 120 && Math.abs(across) <= 190) {
      const alongEdge = Math.min(1, Math.max(0, (halfLen + 120 - Math.abs(along)) / 80));
      const acrossEdge = Math.min(1, Math.max(0, (190 - Math.abs(across)) / 90));
      const blend = smooth(alongEdge) * smooth(acrossEdge);
      h = h * (1 - blend) + Math.min(strip.elevation, h) * blend;
    } else if (along < -(halfLen + 60) && along > -(halfLen + 540) && Math.abs(across) < 210) {
      // A graded approach ramp: the ground falls away from the threshold so the
      // runway is in sight from the air instead of hidden behind its own crest.
      const run = -along - (halfLen + 60);
      const rampHeight = strip.elevation - run * 0.072;
      const endFade = Math.min(1, Math.max(0, (halfLen + 540 + along) / 120));
      const sideFade = Math.min(1, Math.max(0, (200 - Math.abs(across)) / 80));
      const blend = smooth(sideFade) * smooth(endFade);
      h = Math.min(h, h * (1 - blend) + rampHeight * blend);
    }
  }
  return h;
}

/** True when (x,z) sits on the paved surface of the strip, within `tolerance` metres of its edge. */
export function onRunway(strip, x, z, tolerance = 6) {
  const f = stripFrame(strip);
  const dx = x - strip.x;
  const dz = z - strip.z;
  const along = dx * f.alongX + dz * f.alongZ;
  const across = dx * f.acrossX + dz * f.acrossZ;
  return Math.abs(along) <= strip.length / 2 + tolerance && Math.abs(across) <= 13 + tolerance;
}

function terrainColor(height, slope, x, z, seed, out) {
  const grass = new THREE.Color(PALETTE.grass);
  const rock = new THREE.Color(PALETTE.rock);
  const beach = new THREE.Color(PALETTE.beach);
  const lava = new THREE.Color(PALETTE.lava);
  const snow = new THREE.Color(PALETTE.snow);

  if (height < 3) out.copy(beach);
  else if (height < 120) out.copy(grass).lerp(beach, Math.max(0, 1 - height / 40));
  else out.copy(rock).lerp(grass, Math.max(0, 1 - (height - 120) / 210));

  if (slope > 0.62) out.lerp(rock, Math.min(1, (slope - 0.62) * 2.4));
  if (height > 560) out.lerp(snow, Math.min(1, (height - 560) / 220));
  const vent = fbm(x * 0.012, z * 0.012, seed + 7, 2);
  if (height > 380 && vent > 0.68) out.lerp(lava, Math.min(0.85, (vent - 0.68) * 5.5));
  return out;
}

/** Builds the terrain mesh, sea, runways, rings and clouds, returning the handles the game updates. */
export function buildWorld(scene, seed = 1) {
  const size = WORLD.half * 2;
  const segs = WORLD.segments;
  const geometry = new THREE.PlaneGeometry(size, size, segs, segs);
  geometry.rotateX(-Math.PI / 2);

  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const colour = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = sampleTerrainHeight(x, z);
    pos.setY(i, Math.max(h, -60));
    const hx = sampleTerrainHeight(x + 8, z) - h;
    const hz = sampleTerrainHeight(x, z + 8) - h;
    const slope = Math.min(1, Math.sqrt(hx * hx + hz * hz) / 8);
    terrainColor(h, slope, x, z, seed, colour);
    colors[i * 3] = colour.r;
    colors[i * 3 + 1] = colour.g;
    colors[i * 3 + 2] = colour.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const terrainMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    flatShading: false,
  });
  const terrain = new THREE.Mesh(geometry, terrainMaterial);
  terrain.receiveShadow = false;
  scene.add(terrain);

  // Sea: a wide plane with a slow-moving normal-ish shimmer baked into its colour.
  const seaGeometry = new THREE.PlaneGeometry(size * 3, size * 3, 1, 1);
  seaGeometry.rotateX(-Math.PI / 2);
  const seaMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.seaDeep,
    roughness: 0.46,
    metalness: 0.22,
    transparent: true,
    opacity: 0.96,
  });
  const sea = new THREE.Mesh(seaGeometry, seaMaterial);
  sea.position.y = WORLD.seaLevel;
  scene.add(sea);

  const runways = STRIPS.map((strip) => buildRunway(scene, strip));
  const rings = RINGS.map((ring) => buildRing(scene, ring));
  const clouds = buildClouds(scene, seed);
  const storm = buildStorm(scene, seed);
  const smoke = buildVolcanoSmoke(scene, seed);
  const vegetation = buildVegetation(scene, seed);

  return { terrain, sea, runways, rings, clouds, storm, smoke, vegetation };
}

function buildRunway(scene, strip) {
  const group = new THREE.Group();
  const f = stripFrame(strip);
  const yaw = (strip.heading * Math.PI) / 180;

  const asphalt = new THREE.Mesh(
    new THREE.BoxGeometry(24, 0.8, strip.length),
    new THREE.MeshStandardMaterial({ color: PALETTE.runway, roughness: 0.85, emissive: 0x39404a, emissiveIntensity: 1 }),
  );
  group.add(asphalt);

  // Threshold bars and centreline dashes: readable from the air and by runway light at night.
  const markMaterial = new THREE.MeshBasicMaterial({ color: PALETTE.runwayMark });
  for (let i = 0; i < 8; i++) {
    for (const side of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 14), markMaterial);
      bar.position.set(side * (4 + i * 1.9), 0.45, -strip.length / 2 + 22);
      group.add(bar);
      const bar2 = bar.clone();
      bar2.position.z = strip.length / 2 - 22;
      group.add(bar2);
    }
  }
  for (let i = -10; i <= 10; i++) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 12), markMaterial);
    dash.position.set(0, 0.45, i * 26);
    group.add(dash);
  }

  // Edge lights: the night leg depends on them being visible.
  const lightMaterial = new THREE.MeshBasicMaterial({ color: 0xffe9b0 });
  const lights = [];
  for (let i = 0; i <= 16; i++) {
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.5, 6, 6), lightMaterial.clone());
      lamp.position.set(side * 12.5, 1.2, -strip.length / 2 + (i * strip.length) / 16);
      lamp.material.color.setHex(0xffd27a);
      group.add(lamp);
      lights.push(lamp);
    }
  }
  // Centreline lamps: the line a pilot tracks on a dark approach.
  for (let i = 1; i < 20; i++) {
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.9, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xfff4d6 }),
    );
    lamp.position.set(0, 0.9, -strip.length / 2 + (i * strip.length) / 20);
    group.add(lamp);
    lights.push(lamp);
  }
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(1.6, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x6fe6ff }),
  );
  beacon.position.set(0, 2, -strip.length / 2 - 6);
  group.add(beacon);

  group.position.set(strip.x, strip.elevation, strip.z);
  group.rotation.y = yaw;
  scene.add(group);
  return { strip, group, lights, beacon, asphalt, frame: f };
}

/** Runway lighting follows the light: bright paved surface and lamps after dark. */
export function setRunwayLighting(runways, nightFactor) {
  for (const runway of runways) {
    runway.asphalt.material.emissiveIntensity = 0.35 + nightFactor * 2.8;
    for (const lamp of runway.lights) lamp.scale.setScalar(1 + nightFactor * 1.6);
    runway.beacon.scale.setScalar(1 + nightFactor * 0.8);
  }
}

function buildRing(scene, ring) {
  const group = new THREE.Group();
  const radius = 62;
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 4.2, 12, 56),
    new THREE.MeshBasicMaterial({ color: 0x35d6c4 }),
  );
  group.add(torus);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 6.4, 8, 56),
    new THREE.MeshBasicMaterial({ color: 0x06171c, transparent: true, opacity: 0.55 }),
  );
  rim.position.z = -0.6;
  group.add(rim);

  const inner = new THREE.Mesh(
    new THREE.TorusGeometry(radius - 11, 1.0, 6, 44),
    new THREE.MeshBasicMaterial({ color: 0xd8fff8, transparent: true, opacity: 0.75 }),
  );
  group.add(inner);

  for (let i = 0; i < 8; i++) {
    const tick = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 13, 2.0),
      new THREE.MeshBasicMaterial({ color: 0xbafff5 }),
    );
    const a = (i / 8) * Math.PI * 2;
    tick.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    tick.rotation.z = a;
    group.add(tick);
  }

  group.position.set(ring.x, ring.y, ring.z);
  group.rotation.y = ring.facing;
  scene.add(group);
  return { ring, group, torus, passed: false };
}

/** Scatter of trees and boulders so the islands read as places, not smooth cones. */
function buildVegetation(scene, seed) {
  const rng = mulberry32(seed * 431 + 13);
  const treeGeometry = new THREE.ConeGeometry(2.6, 11, 6);
  const treeMaterial = new THREE.MeshStandardMaterial({ color: 0x1c3a2a, roughness: 0.95 });
  const rockGeometry = new THREE.DodecahedronGeometry(3.4, 0);
  const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x4a423c, roughness: 1 });

  const trees = new THREE.InstancedMesh(treeGeometry, treeMaterial, 2200);
  const rocks = new THREE.InstancedMesh(rockGeometry, rockMaterial, 900);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const position = new THREE.Vector3();
  let treeCount = 0;
  let rockCount = 0;

  for (let attempt = 0; attempt < 14000 && (treeCount < 2200 || rockCount < 900); attempt++) {
    const x = (rng() - 0.5) * WORLD.half * 1.9;
    const z = (rng() - 0.5) * WORLD.half * 1.9;
    const h = sampleTerrainHeight(x, z);
    if (h < 6 || h > 420) continue;
    const slopeX = sampleTerrainHeight(x + 9, z) - h;
    const slopeZ = sampleTerrainHeight(x, z + 9) - h;
    const slope = Math.sqrt(slopeX * slopeX + slopeZ * slopeZ) / 9;
    if (stripPad(x, z)) continue;
    if (slope < 0.5 && h < 330 && treeCount < 2200) {
      position.set(x, h + 4.4, z);
      quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI);
      const s = 0.7 + rng() * 0.9;
      scale.set(s, s * (0.8 + rng() * 0.6), s);
      matrix.compose(position, quaternion, scale);
      trees.setMatrixAt(treeCount++, matrix);
    } else if (rockCount < 900) {
      position.set(x, h + 2.0, z);
      quaternion.setFromEuler(new THREE.Euler(rng(), rng() * 3, rng()));
      const s = 0.6 + rng() * 1.6;
      scale.set(s, s * 0.8, s);
      matrix.compose(position, quaternion, scale);
      rocks.setMatrixAt(rockCount++, matrix);
    }
  }
  trees.count = treeCount;
  rocks.count = rockCount;
  trees.instanceMatrix.needsUpdate = true;
  rocks.instanceMatrix.needsUpdate = true;
  scene.add(trees);
  scene.add(rocks);
  return { trees, rocks };
}

function stripPad(x, z) {
  for (const strip of STRIPS) {
    const f = stripFrame(strip);
    const dx = x - strip.x;
    const dz = z - strip.z;
    const along = dx * f.alongX + dz * f.alongZ;
    const across = dx * f.acrossX + dz * f.acrossZ;
    if (Math.abs(along) < strip.length / 2 + 90 && Math.abs(across) < 120) return true;
  }
  return false;
}

function buildClouds(scene, seed) {
  const rng = mulberry32(seed * 977 + 3);
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: 0xfff1e2,
    emissive: 0x5a4436,
    emissiveIntensity: 0.35,
    roughness: 1,
    transparent: true,
    opacity: 0.9,
  });
  for (let i = 0; i < 22; i++) {
    const puff = new THREE.Group();
    const parts = 4 + Math.floor(rng() * 3);
    for (let p = 0; p < parts; p++) {
      const r = 42 + rng() * 52;
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(r, 9, 7), material);
      sphere.position.set((rng() - 0.5) * 160, (rng() - 0.5) * 30, (rng() - 0.5) * 130);
      sphere.scale.y = 0.5;
      puff.add(sphere);
    }
    puff.position.set((rng() - 0.5) * 5600, 780 + rng() * 380, (rng() - 0.5) * 5600);
    group.add(puff);
  }
  scene.add(group);
  return { group, drift: 3.2 };
}

function buildStorm(scene, seed) {
  const rng = mulberry32(seed * 131 + 9);
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color: 0x2a3038, transparent: true, opacity: 0.95 });
  const belly = new THREE.MeshBasicMaterial({ color: 0x1b2027, transparent: true, opacity: 0.95 });
  const cells = [];
  for (let i = 0; i < 9; i++) {
    const cell = new THREE.Group();
    for (let p = 0; p < 5; p++) {
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(150 + rng() * 140, 8, 6), p < 2 ? belly : material);
      sphere.position.set((rng() - 0.5) * 340, (rng() - 0.5) * 120 - (p < 2 ? 60 : 0), (rng() - 0.5) * 320);
      sphere.scale.y = 0.7;
      cell.add(sphere);
    }
    cell.position.set(600 + (rng() - 0.5) * 2200, 520 + rng() * 500, 1200 + (rng() - 0.5) * 900);
    group.add(cell);
    cells.push({ mesh: cell, drift: 8 + rng() * 6, phase: rng() * Math.PI * 2 });
  }
  group.visible = false;
  scene.add(group);
  return { group, cells };
}

function buildVolcanoSmoke(scene, seed) {
  const rng = mulberry32(seed * 313 + 5);
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 1, transparent: true, opacity: 0.55 });
  const vents = [ISLANDS[1], ISLANDS[3]];
  for (const island of vents) {
    for (let i = 0; i < 14; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(26 + rng() * 34, 7, 6), material);
      puff.position.set(
        island.x + (rng() - 0.5) * 90,
        island.peak * 1.12 + i * 34 + rng() * 20,
        island.z + (rng() - 0.5) * 90,
      );
      group.add(puff);
    }
  }
  scene.add(group);
  return { group, material };
}

/** Animated updates: ring spin, cloud drift, storm movement. */
export function updateWorld(world, dt, elapsed, mission) {
  for (const ring of world.rings) {
    ring.torus.rotation.z += dt * 0.6;
    const armed = mission && mission.ring === ring.ring.id && !ring.passed;
    ring.torus.material.color.setHex(armed ? PALETTE.ringArmed : 0x35d6c4);
    if (ring.torus.material.emissive) {
      ring.torus.material.emissive.setHex(armed ? PALETTE.ringArmed : PALETTE.ring);
    }
    ring.group.visible = ring.wanted !== false;
  }
  world.clouds.group.children.forEach((puff, i) => {
    puff.position.x += Math.sin(elapsed * 0.05 + i) * dt * world.clouds.drift;
  });
  if (world.storm.group.visible) {
    for (const cell of world.storm.cells) {
      cell.mesh.position.x += cell.drift * dt;
      if (cell.mesh.position.x > 2600) cell.mesh.position.x = -400;
    }
  }
}
