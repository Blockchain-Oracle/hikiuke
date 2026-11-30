/**
 * Call sounds, made in code with WebAudio (no files, no licences): a soft melodic ring while the
 * call connects and until the agent answers, and a short two-note tone when it ends. They are part
 * of the call, like the agent's voice, so they play even when message sounds are off.
 */

/** One ring: a gentle rising phrase of marimba-like notes (Hz), then a pause. */
const RING_NOTES = [659.3, 784.0, 987.8, 1318.5];
const RING_NOTE_GAP_S = 0.13;
const RING_NOTE_LENGTH_S = 0.55;
const RING_PERIOD_MS = 2_600;
const RING_GAIN = 0.07;
/** A quieter octave above each note gives it a bell-like body. */
const OVERTONE_RATIO = 2;
const OVERTONE_GAIN = 0.25;

const HANG_UP_NOTES = [622.3, 466.2];
const HANG_UP_GAP_S = 0.16;
const HANG_UP_LENGTH_S = 0.14;
const HANG_UP_GAIN = 0.06;

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  return context;
}

function note(ctx: AudioContext, frequency: number, at: number, length: number, peak: number) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(peak, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.connect(ctx.destination);
  for (const [ratio, level] of [
    [1, 1],
    [OVERTONE_RATIO, OVERTONE_GAIN],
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
  const now = ctx.currentTime + 0.02;
  RING_NOTES.forEach((frequency, i) => {
    note(ctx, frequency, now + i * RING_NOTE_GAP_S, RING_NOTE_LENGTH_S, RING_GAIN);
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

export function playHangUp() {
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime + 0.02;
  HANG_UP_NOTES.forEach((frequency, i) => {
    note(ctx, frequency, now + i * HANG_UP_GAP_S, HANG_UP_LENGTH_S, HANG_UP_GAIN);
  });
}
