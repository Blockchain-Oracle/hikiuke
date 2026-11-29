/**
 * Small sounds made in code with WebAudio (messenger.md §5): a soft swoosh on send, two bell notes
 * when the agent answers, three rising notes when something needs you. No audio files to load.
 * Each device can turn them off (Settings › Notifications and sounds).
 */

export type SoundKind = 'send' | 'answer' | 'needs_you';

export const SOUNDS_STORAGE_KEY = 'hikiuke.sounds';

const BELL_A = 880;
const BELL_E = 1318.5;
const RISING = [659.3, 830.6, 987.8];
const NOTE_GAP_S = 0.11;
const NOTE_LENGTH_S = 0.32;
const PEAK_GAIN = 0.08;
const SWOOSH_LENGTH_S = 0.18;

let context: AudioContext | null = null;

export function soundsEnabled(): boolean {
  try {
    return localStorage.getItem(SOUNDS_STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundsEnabled(on: boolean) {
  try {
    localStorage.setItem(SOUNDS_STORAGE_KEY, on ? 'on' : 'off');
  } catch {}
}

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  return context;
}

function bell(ctx: AudioContext, frequency: number, at: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(PEAK_GAIN, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + NOTE_LENGTH_S);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + NOTE_LENGTH_S);
}

function swoosh(ctx: AudioContext, at: number) {
  const length = Math.floor(ctx.sampleRate * SWOOSH_LENGTH_S);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(800, at);
  filter.frequency.exponentialRampToValueAtTime(3200, at + SWOOSH_LENGTH_S);
  const gain = ctx.createGain();
  gain.gain.value = PEAK_GAIN * 0.8;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(at);
}

export function playSound(kind: SoundKind) {
  if (!soundsEnabled()) return;
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (kind === 'send') swoosh(ctx, now);
  if (kind === 'answer') {
    bell(ctx, BELL_A, now);
    bell(ctx, BELL_E, now + NOTE_GAP_S);
  }
  if (kind === 'needs_you') {
    RISING.forEach((f, i) => {
      bell(ctx, f, now + i * NOTE_GAP_S);
    });
  }
}
