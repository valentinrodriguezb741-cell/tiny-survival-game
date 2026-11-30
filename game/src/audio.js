// Tiny synthesized sound effects (WebAudio, no audio files, no network).
// Every sound is built from oscillators/noise at play time.
let context = null;
let muted = false;

export function ensureAudio() {
  if (!context) {
    try {
      context = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      context = null;
    }
  }
  if (context && context.state === 'suspended') context.resume().catch(() => {});
  return context;
}

export function setMuted(value) {
  muted = value;
}
export function isMuted() {
  return muted;
}

function tone(freq, dur, type, gain, slideTo) {
  if (muted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur);
}

function noise(dur, gain, filterFreq, type = 'lowpass') {
  if (muted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const size = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < size; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / size);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start();
}

export const sfx = {
  chop() { noise(0.08, 0.25, 900); tone(140, 0.08, 'triangle', 0.2, 70); },
  rock() { tone(220, 0.07, 'square', 0.12, 110); noise(0.05, 0.15, 2500); },
  pickup() { tone(620, 0.09, 'sine', 0.18, 940); },
  eat() { tone(330, 0.1, 'sine', 0.15, 520); tone(520, 0.12, 'sine', 0.12, 760); },
  build() { tone(180, 0.12, 'triangle', 0.22, 120); noise(0.15, 0.2, 700); },
  hurt() { tone(160, 0.25, 'sawtooth', 0.2, 60); },
  wolfDie() { tone(300, 0.3, 'sawtooth', 0.15, 60); },
  // A low, two-voice growl: two detuned saws under a breath of noise.
  growl() {
    tone(85, 0.55, 'sawtooth', 0.11, 52);
    tone(92, 0.5, 'sawtooth', 0.08, 58);
    noise(0.4, 0.05, 300);
  },
  fire() { noise(0.4, 0.06, 1200); },
  // One fire crackle pop, called at random while the wanderer stands by a fire.
  crackle() { noise(0.05, 0.09, 3200, 'bandpass'); tone(900 + Math.random() * 500, 0.03, 'square', 0.03, 500); },
  // One night cricket chirp: two quick high notes.
  cricket() {
    const f = 3800 + Math.random() * 600;
    tone(f, 0.04, 'sine', 0.035, f * 0.9);
    setTimeout(() => tone(f, 0.04, 'sine', 0.03, f * 0.9), 70);
  },
  // A campfire going out: a short falling sigh.
  fireOut() { tone(220, 0.45, 'triangle', 0.14, 80); noise(0.5, 0.05, 500); },
  // A slow wind swell for nightfall and dawn.
  wind() { noise(1.4, 0.05, 400); },
  win() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => { tone(f, 0.3, 'sine', 0.2); tone(f / 2, 0.3, 'triangle', 0.08); }, i * 130));
  },
  lose() {
    [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.18), i * 160));
    tone(98, 1.2, 'sine', 0.1, 65);
  },
  night() { tone(220, 0.6, 'sine', 0.1, 110); },
  click() { tone(800, 0.05, 'sine', 0.1); },
};
