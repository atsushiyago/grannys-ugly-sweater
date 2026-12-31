// Ages a studio voice: lower, with a wavering pitch, an unsteady volume and less polish.
let ctx = null;
export const wakeAudio = () => { ctx ??= new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); };
export const audioContext = () => ctx;
export const decode = (bytes) => ctx.decodeAudioData(bytes);
// pitch: 1 = as recorded. wobble: 0 = none, 1 = normal, 2 = very shaky.
export function elderly(buffer, { pitch = 0.96, wobble = 1 } = {}) {
  const src = ctx.createBufferSource(); src.buffer = buffer; src.playbackRate.value = pitch;
  const wave = ctx.createDelay(0.05); wave.delayTime.value = 0.01;
  const level = ctx.createGain(); level.gain.value = 0.85;
  const lfos = [];
  const lfo = (hz, depth, target) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = hz; g.gain.value = depth * wobble; o.connect(g).connect(target); o.start(); lfos.push(o); };
  lfo(5.3, 0.0004, wave.delayTime); lfo(1.7, 0.0005, wave.delayTime); lfo(4.6, 0.07, level.gain);
  const filter = (type, hz, gain = 0) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.gain.value = gain; return f; };
  src.connect(wave).connect(level).connect(filter('highpass', 150)).connect(filter('peaking', 1800, 3)).connect(filter('lowpass', 7000)).connect(ctx.destination);
  return { play(onend) { src.onended = () => { lfos.forEach((o) => o.stop()); onend?.(); }; src.start(); }, pause() { try { src.stop(); } catch {} } };
}
