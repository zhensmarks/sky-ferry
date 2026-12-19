// The scene the pilot looks out of: sky, sun, fog, and the chase camera that
// answers to bank and speed without ever fighting the stick.

import * as THREE from '../vendor/three.module.min.js';
import { PALETTE, WORLD } from './config.js';

const DEG = Math.PI / 180;

const SKY_MODES = {
  dusk: { top: 0x1b2a55, horizon: 0xf2a05a, low: 0x54708a },
  storm: { top: 0x1c2229, horizon: 0x4a5259, low: 0x6a707a },
  night: { top: 0x03060e, horizon: 0x101a2c, low: 0x1a2438 },
};

function makeSkyTexture(mode) {
  const palette = SKY_MODES[mode] || SKY_MODES.dusk;
  const topHex = palette.top;
  const horizonHex = palette.horizon;
  const lowHex = palette.low;
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, '#' + topHex.toString(16).padStart(6, '0'));
  gradient.addColorStop(0.42, '#' + horizonHex.toString(16).padStart(6, '0'));
  gradient.addColorStop(0.62, '#' + lowHex.toString(16).padStart(6, '0'));
  gradient.addColorStop(1, '#0a1017');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // A little dither breaks the visible banding a stretched gradient shows on a big sky.
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < image.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 4;
    image.data[i] = Math.max(0, Math.min(255, image.data[i] + n));
    image.data[i + 1] = Math.max(0, Math.min(255, image.data[i + 1] + n));
    image.data[i + 2] = Math.max(0, Math.min(255, image.data[i + 2] + n));
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Re-skins the sky for the leg's weather; the texture is cached per mode. */
const skyCache = new Map();
export function setSky(scene, mode) {
  const chosen = SKY_MODES[mode] ? mode : 'dusk';
  if (!skyCache.has(chosen)) skyCache.set(chosen, makeSkyTexture(chosen));
  if (scene.userData.skyMode === chosen) return;
  scene.userData.skyMode = chosen;
  scene.background = skyCache.get(chosen);
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = false;
  return renderer;
}

export function createScene(renderer) {
  const scene = new THREE.Scene();
  setSky(scene, 'dusk');
  scene.fog = new THREE.FogExp2(0x9a7c74, 0.00019);

  const ambient = new THREE.AmbientLight(0x8fa6c8, 0.28);
  scene.add(ambient);

  const hemi = new THREE.HemisphereLight(0xffd6a8, 0x223040, 0.85);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(PALETTE.sun, 1.9);
  sun.position.set(-1600, 900, -2300);
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0x6a86b8, 0.45);
  fill.position.set(1200, 400, 1600);
  scene.add(fill);

  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(120, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xffe6bd }),
  );
  sunDisc.position.set(-2600, 460, -3400);
  scene.add(sunDisc);

  // Stars come out for the night leg; they are always there, just washed out by day.
  const starGeometry = new THREE.BufferGeometry();
  const starCount = 900;
  const positions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 0.9);
    const r = 6500;
    positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    positions[i * 3 + 1] = Math.cos(phi) * r + 900;
    positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const stars = new THREE.Points(
    starGeometry,
    new THREE.PointsMaterial({ color: 0xdfe9ff, size: 14, sizeAttenuation: true, transparent: true, opacity: 0 }),
  );
  scene.add(stars);

  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.6, 12000);
  camera.position.set(0, 40, 60);

  return { scene, camera, sun, hemi, sunDisc, stars, fill, ambient };
}

/** Place the camera behind and a little above the aircraft, trailing its bank. */
export function placeChaseCamera(camera, flight, dt, shake = 0) {
  const cp = Math.cos(flight.pitch);
  const forward = { x: Math.sin(flight.heading) * cp, y: Math.sin(flight.pitch), z: -Math.cos(flight.heading) * cp };
  const back = 19 + flight.speed * 0.035;
  const up = 6.2;
  const targetX = flight.x - forward.x * back;
  const targetY = flight.y - forward.y * back + up;
  const targetZ = flight.z - forward.z * back;

  const lag = Math.min(1, dt * 6.5);
  camera.position.x += (targetX - camera.position.x) * lag;
  camera.position.y += (targetY - camera.position.y) * lag;
  camera.position.z += (targetZ - camera.position.z) * lag;

  if (shake > 0) {
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake;
  }

  const lookX = flight.x + forward.x * 55;
  const lookY = flight.y + forward.y * 55 - 1.5;
  const lookZ = flight.z + forward.z * 55;
  camera.up.set(Math.sin(-flight.roll) * 0.55, 1, 0);
  camera.lookAt(lookX, lookY, lookZ);
  const targetFov = 60 + Math.min(16, Math.max(0, (flight.speed - 90) * 0.14));
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 2);
  camera.updateProjectionMatrix();
}

/** Resize hooks: the canvas always fills the window, so screenshots never letterbox. */
export function bindResize(renderer, camera) {
  const apply = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', apply);
  apply();
}

/** Weather and time of day, driven by the leg's daylight and storm settings. */
export function applyLighting(lighting, renderer, mission, stormFactor) {
  const daylight = mission.daylight;
  const mode = stormFactor > 0.45 ? 'storm' : daylight < 0.25 ? 'night' : 'dusk';
  if (lighting.scene) setSky(lighting.scene, mode);

  lighting.sun.intensity = (0.25 + daylight * 1.85) * (1 - stormFactor * 0.65);
  lighting.sun.color.setHex(daylight > 0.6 ? 0xffd9a0 : daylight > 0.2 ? 0xff9d63 : 0x9fb4dd);
  lighting.hemi.intensity = 0.3 + daylight * 0.6;
  lighting.hemi.color.setHex(daylight > 0.4 ? 0xffd6a8 : 0x5a6f9a);
  lighting.hemi.groundColor.setHex(daylight > 0.4 ? 0x223040 : 0x141b26);
  lighting.ambient.intensity = 0.3 + (1 - daylight) * 0.5;
  lighting.stars.material.opacity = Math.max(0, 1 - daylight * 1.9);
  lighting.sunDisc.material.color.setHex(daylight > 0.5 ? 0xffe6bd : 0xff8d5a);
  lighting.sunDisc.visible = daylight > 0.16 && stormFactor < 0.45;
  renderer.toneMappingExposure = 0.78 + daylight * 0.5;

  const fogColour = new THREE.Color(0x9a7c74).lerp(new THREE.Color(0x1a2230), 1 - daylight);
  if (lighting.scene && lighting.scene.fog) {
    lighting.scene.fog.color.copy(fogColour).lerp(new THREE.Color(0x39424c), stormFactor * 0.8);
    lighting.scene.fog.density = 0.00016 + stormFactor * 0.0007;
  }
  lighting.fill.intensity = 0.14 + daylight * 0.36;
}
