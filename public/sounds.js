// Every noise is synthesised here, so there are no samples to license or download.
const LEVEL = 0.9; // keeps the wool quieter than Granny

function noise(ctx, out, at, { hz, q = 1, length, gain, to = hz, crackle = false }) {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate), d = buf.getChannelData(0);
  let grain = 1;
  for (let i = 0; i < d.length; i++) {
    if (crackle && i % Math.ceil(ctx.sampleRate / 110) === 0) grain = Math.random() < 0.35 ? 0.08 : 0.5 + Math.random() / 2; // threads snapping one by one
    d[i] = (Math.random() * 2 - 1) * grain;
  }
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(hz, at); f.frequency.exponentialRampToValueAtTime(to, at + length);
  g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.001, at + length);
  src.connect(f).connect(g).connect(out); src.start(at);
}
function tone(ctx, out, at, { hz, to = hz, length, gain, type = 'sine' }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(hz, at); o.frequency.exponentialRampToValueAtTime(to, at + length);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + 0.006); g.gain.exponentialRampToValueAtTime(0.001, at + length);
  o.connect(g).connect(out); o.start(at); o.stop(at + length + 0.02);
}

// A knitting machine: the carriage buzzes across, clacks at the edge and comes back.
const PASS = 0.8; // seconds per trip across
const HUM = 0.42; // quieter than the results, which are the joke
function machine(ctx, speakers, start, seconds) {
  const out = ctx.createGain(); out.connect(speakers); // starts softly, so nobody jumps
  out.gain.setValueAtTime(0.08, start); out.gain.linearRampToValueAtTime(1, start + PASS);
  const end = start + seconds, trips = Math.round(seconds / PASS), trip = seconds / trips;
  const bus = ctx.createGain(); bus.gain.setValueAtTime(0, start); bus.connect(out);
  const teeth = ctx.createOscillator(), chop = ctx.createGain(), depth = ctx.createGain(); // the "zzz": wool noise chopped by passing needles
  teeth.type = 'sawtooth'; depth.gain.value = 0.5; chop.gain.value = 0.5; teeth.connect(depth).connect(chop.gain);
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const wool = ctx.createBufferSource(), band = ctx.createBiquadFilter(), hiss = ctx.createGain();
  wool.buffer = buf; wool.loop = true; band.type = 'bandpass'; band.frequency.value = 2600; band.Q.value = 1.2; hiss.gain.value = 0.55;
  wool.connect(band).connect(chop).connect(hiss).connect(bus);
  const motor = ctx.createOscillator(), dull = ctx.createBiquadFilter(), hum = ctx.createGain();
  motor.type = 'sawtooth'; dull.type = 'lowpass'; dull.frequency.value = 1100; hum.gain.value = 0.13;
  motor.connect(dull).connect(hum).connect(bus);
  for (let i = 0; i < trips; i++) {
    const t = start + i * trip, up = i % 2 ? 1.12 : 1; // the way back is a touch higher
    for (const [o, hz] of [[teeth, 58], [motor, 116]]) {
      o.frequency.setValueAtTime(hz * up * 0.8, t); o.frequency.linearRampToValueAtTime(hz * up, t + 0.1); o.frequency.setValueAtTime(hz * up, t + trip - 0.1); o.frequency.linearRampToValueAtTime(hz * up * 0.8, t + trip);
    }
    bus.gain.setValueAtTime(0.0, t); bus.gain.linearRampToValueAtTime(HUM, t + 0.05); bus.gain.setValueAtTime(HUM, t + trip - 0.09); bus.gain.linearRampToValueAtTime(0, t + trip - 0.03);
    noise(ctx, out, t + trip - 0.04, { hz: 1500, q: 2, length: 0.035, gain: 0.8 }); // clack
  }
  for (const n of [teeth, motor, wool]) { n.start(start); n.stop(end); }
}
// How each result sounds, and how long to leave before the next one.
const RESULTS = {
  patch: { gap: 0.5, play(ctx, out, at) { // stitch, stitch, stitch, tug
    [0, 0.09, 0.18].forEach((d, i) => noise(ctx, out, at + d, { hz: 3000 + i * 500, to: 5000 + i * 500, q: 2, length: 0.05, gain: 0.9 }));
    tone(ctx, out, at + 0.29, { hz: 700, to: 1250, length: 0.13, gain: 0.22 });
  } },
  pom: { gap: 0.2, play(ctx, out, at) { // pop
    tone(ctx, out, at, { hz: 260, to: 820, length: 0.1, gain: 0.55 });
    noise(ctx, out, at, { hz: 1200, length: 0.02, gain: 0.35 });
  } },
  hole: { gap: 0.6, play(ctx, out, at) { // rip, then a sorry little droop
    noise(ctx, out, at, { hz: 2600, to: 700, q: 0.8, length: 0.3, gain: 1.2, crackle: true });
    tone(ctx, out, at + 0.24, { hz: 392, to: 175, length: 0.36, gain: 0.3, type: 'triangle' });
  } },
};

// Queues the whole performance on the audio clock: the machine for `seconds`, then
// patches, pom-poms and, as the punchline, holes. `end` is when Granny may speak.
export function knitting(ctx, row, seconds) {
  const out = ctx.createGain(); out.gain.value = LEVEL; out.connect(ctx.destination);
  const start = ctx.currentTime + 0.03;
  if (seconds > 0.5) machine(ctx, out, start, seconds);
  const queue = [
    ...row.patched.map(() => 'patch'),
    ...row.stitches.filter((s) => s.done).map(() => 'pom'),
    ...row.stitches.filter((s) => !s.done).map(() => 'hole'),
  ];
  const squeeze = Math.min(1, 2.4 / queue.reduce((sum, k) => sum + RESULTS[k].gap, 0)); // a long list must not stall Granny
  let at = start + seconds;
  for (const k of queue) { RESULTS[k].play(ctx, out, at); at += RESULTS[k].gap * squeeze; }
  return { end: at + 0.35, stop() { out.disconnect(); } };
}
