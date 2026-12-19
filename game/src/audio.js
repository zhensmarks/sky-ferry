// Engine and wind, synthesised with WebAudio: a sawtooth that follows the
// throttle, filtered noise for the slipstream, and a stall horn.

export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let windGain = null;
  let stallOsc = null;
  let stallGain = null;
  let started = false;

  function noiseBuffer(context) {
    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  function start() {
    if (started) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
    } catch {
      return;
    }
    started = true;

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 70;

    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 620;

    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    const wind = ctx.createBufferSource();
    wind.buffer = noiseBuffer(ctx);
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0.0;
    wind.connect(windFilter).connect(windGain).connect(ctx.destination);
    wind.start();

    stallOsc = ctx.createOscillator();
    stallOsc.type = 'square';
    stallOsc.frequency.value = 880;
    stallGain = ctx.createGain();
    stallGain.gain.value = 0.0;
    stallOsc.connect(stallGain).connect(ctx.destination);
    stallOsc.start();
  }

  let engineOsc = null;

  function update(flight, running) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const throttle = running && !flight.crashed ? flight.throttle : 0;
    if (engineGain) {
      engineGain.gain.setTargetAtTime(0.055 + throttle * 0.09, now, 0.12);
      if (engineOsc) engineOsc.frequency.setTargetAtTime(52 + throttle * 120 + flight.speed * 0.12, now, 0.2);
    }
    if (windGain) {
      const wind = running ? Math.min(0.16, flight.speed / 1400) : 0;
      windGain.gain.setTargetAtTime(wind, now, 0.2);
    }
    if (stallGain) {
      const stalled = running && flight.speed < 55 && !flight.onGround && !flight.crashed;
      stallGain.gain.setTargetAtTime(stalled ? 0.03 : 0, now, 0.05);
    }
  }

  function setMuted(muted) {
    if (!ctx) return;
    ctx.resume();
    if (ctx.destination && ctx.state === 'suspended') ctx.resume();
    if (engineGain) engineGain.gain.value = muted ? 0 : engineGain.gain.value;
  }

  return { start, update, setMuted };
}
