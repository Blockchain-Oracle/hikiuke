/**
 * Call sounds, made in code with WebAudio (no files, no licences). The ring has the feel of an
 * iPhone FaceTime call going out (a quick burst of soft pings, then a pause, every three seconds)
 * at its own pitch; a soft two-note chime when the agent picks up; three falling notes when the
 * call ends. They are part of the call, like the agent's voice, so they play even when message
 * sounds are off.
 */

/** One ring: a burst of short sine pings, then quiet until the next. */
const RING_PING_HZ = 349.2;
const RING_PINGS = 8;
const RING_PING_GAP_S = 0.094;
const RING_PING_LENGTH_S = 0.085;
const RING_PERIOD_MS = 3_000;
const RING_GAIN = 0.11;

/** Picked up: two notes a fifth apart. */
const CONNECTED_NOTES = [523.3, 784.0];
const CONNECTED_GAP_S = 0.12;
const CONNECTED_LENGTH_S = 0.45;
const CONNECTED_GAIN = 0.07;

/** Hung up: three falling notes. */
const ENDED_NOTES = [784.0, 659.3, 523.3];
const ENDED_GAP_S = 0.09;
const ENDED_LENGTH_S = 0.22;
const ENDED_GAIN = 0.07;

const ATTACK_S = 0.005;
/** A quiet octave above each note gives it a softer, bell-like body. */
const OVERTONE_GAIN = 0.18;

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  return context;
}

function tone(ctx: AudioContext, frequency: number, at: number, length: number, peak: number) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(peak, at + ATTACK_S);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.connect(ctx.destination);
  for (const [ratio, level] of [
    [1, 1],
    [2, OVERTONE_GAIN],
  ] as const) {
    const osc = ctx.createOscillator();
    const partial = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency * ratio;
    partial.gain.value = level;
    osc.connect(partial).connect(gain);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }
}

function ringOnce(ctx: AudioContext) {
  const start = ctx.currentTime + 0.02;
  for (let i = 0; i < RING_PINGS; i += 1) {
    tone(ctx, RING_PING_HZ, start + i * RING_PING_GAP_S, RING_PING_LENGTH_S, RING_GAIN);
  }
}

function phrase(notes: readonly number[], gap: number, length: number, peak: number) {
  const ctx = audio();
  if (!ctx) return;
  const start = ctx.currentTime + 0.02;
  notes.forEach((frequency, i) => {
    tone(ctx, frequency, start + i * gap, length, peak);
  });
}

/** Rings until the returned function is called. */
export function startRinging(): () => void {
  const ctx = audio();
  if (!ctx) return () => {};
  ringOnce(ctx);
  const timer = setInterval(() => ringOnce(ctx), RING_PERIOD_MS);
  return () => clearInterval(timer);
}

export function playConnected() {
  phrase(CONNECTED_NOTES, CONNECTED_GAP_S, CONNECTED_LENGTH_S, CONNECTED_GAIN);
}

export function playHangUp() {
  phrase(ENDED_NOTES, ENDED_GAP_S, ENDED_LENGTH_S, ENDED_GAIN);
}
