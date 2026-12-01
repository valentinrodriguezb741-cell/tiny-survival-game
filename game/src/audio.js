// Emberwood — synthesized sound effects. Every sound is made with WebAudio:
// no audio files, no network requests. Silent no-op when there is no audio
// device (headless tests) or while muted.
let audioCtx = null;
let muted = false;

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = !!value;
}

// Lazily open the audio context on the first user gesture. Returns null
// when this machine has no audio (a headless run) instead of throwing.
export function ensureAudio() {
  try {
    if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') return null;
    if (!audioCtx) audioCtx = new window.AudioContext();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    return audioCtx;
  } catch {
    return null;
  }
}

// One short oscillator blip, optionally sliding down in pitch.
function tone(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ac.currentTime + dur);
    gain.gain.setValueAtTime(vol || 0.1, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur + 0.02);
  } catch {
    // Audio is decoration: never let a sound break the game.
  }
}

// A burst of filtered noise, for chops, rustles and crackles.
function noiseBurst(dur, vol, cutoff) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  try {
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff || 1200;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol || 0.08, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start();
  } catch {
    // Audio is decoration: never let a sound break the game.
  }
}

// A soft two-note chime, used for pickups and building.
function chime(first, second, vol) {
  tone(first, 0.12, 'triangle', vol || 0.1);
  setTimeout(() => tone(second, 0.18, 'triangle', vol || 0.1), 90);
}

export function sfxChop() {
  noiseBurst(0.09, 0.16, 900);
  tone(140, 0.08, 'square', 0.05, 70);
}

export function sfxPickup() {
  chime(660, 880, 0.09);
}

export function sfxEat() {
  tone(320, 0.1, 'sine', 0.09, 240);
  setTimeout(() => tone(420, 0.12, 'sine', 0.08, 300), 80);
}

export function sfxBuild() {
  noiseBurst(0.12, 0.1, 700);
  chime(392, 523, 0.1);
}

export function sfxHurt() {
  tone(180, 0.22, 'sawtooth', 0.12, 60);
  noiseBurst(0.15, 0.1, 500);
}

export function sfxGrowl() {
  tone(95, 0.5, 'sawtooth', 0.07, 55);
  tone(140, 0.4, 'square', 0.04, 70);
}

export function sfxStoke() {
  noiseBurst(0.25, 0.1, 2400);
  tone(220, 0.2, 'triangle', 0.06, 330);
}

export function sfxSleep() {
  tone(523, 0.3, 'sine', 0.07, 392);
  setTimeout(() => tone(392, 0.4, 'sine', 0.07, 311), 220);
}

export function sfxWin() {
  const notes = [523, 659, 784, 1047];
  notes.forEach((freq, i) => setTimeout(() => tone(freq, 0.35, 'triangle', 0.11), i * 140));
}

export function sfxLose() {
  const notes = [392, 330, 262, 196];
  notes.forEach((freq, i) => setTimeout(() => tone(freq, 0.4, 'sine', 0.1), i * 180));
}
