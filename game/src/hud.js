// The instrument panel and the words the courier reads: airspeed, altitude,
// heading tape, fuel, cargo, leg progress and the messages that end a sortie.

import { FLIGHT } from './config.js';

const CARDINALS = [
  [0, 'N'],
  [45, 'NE'],
  [90, 'E'],
  [135, 'SE'],
  [180, 'S'],
  [225, 'SW'],
  [270, 'W'],
  [315, 'NW'],
];

export function createHud(document_) {
  const hud = document_.getElementById('hud');
  return {
    root: hud,
    airspeed: document_.getElementById('airspeed-value'),
    airspeedUnit: document_.getElementById('airspeed-unit'),
    altitude: document_.getElementById('altitude-value'),
    vertical: document_.getElementById('vertical-value'),
    heading: document_.getElementById('heading-value'),
    compass: document_.getElementById('compass'),
    attitude: document_.getElementById('attitude'),
    gateInfo: document_.getElementById('gate-info'),
    stripInfo: document_.getElementById('strip-info'),
    fuelFill: document_.getElementById('fuel-fill'),
    fuelValue: document_.getElementById('fuel-value'),
    cargoFill: document_.getElementById('cargo-fill'),
    cargoValue: document_.getElementById('cargo-value'),
    throttleFill: document_.getElementById('throttle-fill'),
    throttleValue: document_.getElementById('throttle-value'),
    legName: document_.getElementById('leg-name'),
    legTask: document_.getElementById('leg-task'),
    message: document_.getElementById('message'),
    stall: document_.getElementById('stall-warning'),
    title: document_.getElementById('title-screen'),
    briefing: document_.getElementById('briefing-screen'),
    result: document_.getElementById('result-screen'),
    resultTitle: document_.getElementById('result-title'),
    resultBody: document_.getElementById('result-body'),
    resultHint: document_.getElementById('result-hint'),
    lede: document_.getElementById('briefing-lede'),
  };
}

function pad(n, width = 3) {
  const s = String(Math.round(n));
  return s.length >= width ? s : '0'.repeat(width - s.length) + s;
}

export function headingDegrees(heading) {
  let deg = (heading * 180) / Math.PI;
  deg %= 360;
  if (deg < 0) deg += 360;
  return deg;
}

export function headingLabel(heading) {
  const deg = headingDegrees(heading);
  let nearest = CARDINALS[0];
  for (const entry of CARDINALS) {
    const diff = Math.min(Math.abs(entry[0] - deg), 360 - Math.abs(entry[0] - deg));
    const best = Math.min(Math.abs(nearest[0] - deg), 360 - Math.abs(nearest[0] - deg));
    if (diff < best) nearest = entry;
  }
  return `${pad(deg)}° ${nearest[1]}`;
}

/** The heading tape: a scrolling compass strip with cardinal marks and a centre caret. */
export function drawCompassStrip(canvas, heading, targetHeading = null) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const deg = headingDegrees(heading);
  const pixelsPerDegree = w / 120;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(8, 18, 24, 0.62)';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(120, 226, 208, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let d = -70; d <= 70; d += 5) {
    const value = Math.round((deg + d) / 5) * 5;
    const x = w / 2 + (value - deg) * pixelsPerDegree;
    if (x < 8 || x > w - 8) continue;
    const major = value % 30 === 0;
    ctx.strokeStyle = major ? 'rgba(190, 244, 236, 0.85)' : 'rgba(190, 244, 236, 0.35)';
    ctx.beginPath();
    ctx.moveTo(x, h - 4);
    ctx.lineTo(x, h - (major ? 18 : 10));
    ctx.stroke();
    if (major) {
      const norm = ((value % 360) + 360) % 360;
      const card = CARDINALS.find((c) => c[0] === norm);
      ctx.fillStyle = card ? '#ffe6ad' : 'rgba(220, 250, 245, 0.9)';
      ctx.font = card ? 'bold 15px ui-monospace, Menlo, Consolas, monospace' : '12px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText(card ? card[1] : String(norm).padStart(3, '0'), x, 12);
    }
  }

  if (targetHeading !== null) {
    let delta = targetHeading - deg;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    const tx = w / 2 + delta * pixelsPerDegree;
    if (tx > 10 && tx < w - 10) {
      ctx.fillStyle = 'rgba(255, 194, 74, 0.95)';
      ctx.beginPath();
      ctx.moveTo(tx, h - 2);
      ctx.lineTo(tx - 6, h - 12);
      ctx.lineTo(tx + 6, h - 12);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.fillStyle = '#ffe6ad';
  ctx.beginPath();
  ctx.moveTo(w / 2, 2);
  ctx.lineTo(w / 2 - 7, 12);
  ctx.lineTo(w / 2 + 7, 12);
  ctx.closePath();
  ctx.fill();
}

/** The attitude indicator: a horizon bar that banks and pitches with the aircraft. */
export function drawAttitude(canvas, pitch, roll) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const cx = w / 2;
  const cy = h / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, w / 2 - 3, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = '#123049';
  ctx.fillRect(0, 0, w, h);

  ctx.translate(cx, cy);
  ctx.rotate(roll);
  const offset = Math.max(-h, Math.min(h, pitch * 120));
  ctx.fillStyle = '#6b5a44';
  ctx.fillRect(-w, offset, w * 2, h * 2);
  ctx.strokeStyle = '#e8d9b5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-w, offset);
  ctx.lineTo(w, offset);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = 'rgba(120, 226, 208, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, w / 2 - 3, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#ffe6ad';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy);
  ctx.lineTo(cx - 8, cy);
  ctx.moveTo(cx + 8, cy);
  ctx.lineTo(cx + 26, cy);
  ctx.moveTo(cx, cy - 4);
  ctx.lineTo(cx, cy + 4);
  ctx.stroke();

  ctx.fillStyle = '#ffe6ad';
  ctx.beginPath();
  ctx.moveTo(cx, 6);
  ctx.lineTo(cx - 5, 15);
  ctx.lineTo(cx + 5, 15);
  ctx.closePath();
  ctx.fill();
}

/** Refresh every instrument from the flight state. */
export function updateHud(hud, flight, mission, info) {
  const kt = Math.max(0, Math.round(flight.speed));
  hud.airspeed.textContent = String(kt);
  hud.altitude.textContent = String(Math.round(Math.max(0, flight.y * 3.28084)));
  const vs = Math.round(flight.verticalSpeed * 196);
  hud.vertical.textContent = `${vs >= 0 ? '+' : ''}${vs}`;
  hud.heading.textContent = headingLabel(flight.heading);
  drawCompassStrip(hud.compass, flight.heading, info && info.targetHeading != null ? info.targetHeading : null);
  drawAttitude(hud.attitude, flight.pitch, -flight.roll);
  if (info) {
    if (info.gateY != null) hud.gateInfo.textContent = `GATE ${Math.round(info.gateY * 3.28084)} FT`;
    if (info.stripElevation != null) hud.stripInfo.textContent = `STRIP ${Math.round(info.stripElevation)} M`;
  }

  const fuelShare = Math.max(0, Math.min(1, flight.fuel / 150));
  hud.fuelFill.style.width = `${(fuelShare * 100).toFixed(1)}%`;
  hud.fuelFill.style.background = fuelShare < 0.22 ? '#ff6b52' : fuelShare < 0.4 ? '#ffc24a' : '#54e0d0';
  hud.fuelValue.textContent = `${flight.fuel.toFixed(1)} kg`;

  hud.cargoFill.style.width = `${flight.cargo.toFixed(1)}%`;
  hud.cargoFill.style.background = flight.cargo < 60 ? '#ff6b52' : '#9be37a';
  hud.cargoValue.textContent = `${Math.round(flight.cargo)}%`;

  hud.throttleFill.style.width = `${(flight.throttle * 100).toFixed(0)}%`;
  hud.throttleValue.textContent = `${Math.round(flight.throttle * 100)}%`;

  hud.legName.textContent = mission ? mission.name : '';
  hud.legTask.textContent = info && info.task ? info.task : '';

  const stalled = flight.speed < FLIGHT.stallSpeed && !flight.onGround && !flight.crashed;
  hud.stall.style.opacity = stalled ? '1' : '0';
  hud.airspeed.classList.toggle('low', stalled);
}

export function showMessage(hud, text, tone = 'info') {
  hud.message.textContent = text;
  hud.message.dataset.tone = tone;
  hud.message.style.opacity = text ? '1' : '0';
}

export function showScreen(hud, which) {
  for (const key of ['title', 'briefing', 'result']) {
    hud[key].style.display = hud[key] === hud[which] ? 'flex' : 'none';
  }
  hud.root.style.display = which === 'title' ? 'none' : 'block';
}
