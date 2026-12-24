import { useSettings } from '../state/settings';
import { isNative } from '../native/platform';

/**
 * Sound + haptic feedback. Sounds are synthesised with the Web Audio API (no audio
 * files, works offline): short, soft, professional tones.
 */

export type Cue = 'in' | 'out' | 'transfer' | 'delete' | 'undo' | 'success' | 'error' | 'tap' | 'toggle';

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

interface Note {
  f: number;
  at: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  slide?: number;
}

function play(notes: Note[], volume: number) {
  const ac = audio();
  if (!ac) return;
  const master = ac.createGain();
  master.gain.value = Math.max(0, Math.min(1, volume)) * 0.32;
  master.connect(ac.destination);
  const t0 = ac.currentTime + 0.005;
  for (const n of notes) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = n.type ?? 'sine';
    osc.frequency.setValueAtTime(n.f, t0 + n.at);
    if (n.slide) osc.frequency.exponentialRampToValueAtTime(n.slide, t0 + n.at + n.dur);
    const peak = n.gain ?? 0.9;
    g.gain.setValueAtTime(0.0001, t0 + n.at);
    g.gain.exponentialRampToValueAtTime(peak, t0 + n.at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0 + n.at);
    osc.stop(t0 + n.at + n.dur + 0.02);
  }
}

const CUES: Record<Cue, Note[]> = {
  // Warm rising chime — money in.
  in: [
    { f: 784, at: 0, dur: 0.18, type: 'sine' },
    { f: 1175, at: 0.08, dur: 0.32, type: 'sine', gain: 0.7 },
    { f: 2350, at: 0.08, dur: 0.18, type: 'sine', gain: 0.12 },
  ],
  // Soft descending tick — money out.
  out: [
    { f: 660, at: 0, dur: 0.12, type: 'triangle', gain: 0.8 },
    { f: 495, at: 0.07, dur: 0.22, type: 'sine', gain: 0.6 },
  ],
  transfer: [
    { f: 587, at: 0, dur: 0.12, type: 'sine' },
    { f: 880, at: 0.09, dur: 0.18, type: 'sine', gain: 0.6 },
  ],
  delete: [{ f: 220, at: 0, dur: 0.22, type: 'sine', slide: 110, gain: 0.9 }],
  undo: [
    { f: 440, at: 0, dur: 0.1, type: 'sine' },
    { f: 660, at: 0.06, dur: 0.14, type: 'sine', gain: 0.6 },
  ],
  success: [
    { f: 523, at: 0, dur: 0.16, type: 'sine', gain: 0.7 },
    { f: 659, at: 0.09, dur: 0.16, type: 'sine', gain: 0.7 },
    { f: 784, at: 0.18, dur: 0.34, type: 'sine', gain: 0.7 },
  ],
  error: [
    { f: 196, at: 0, dur: 0.14, type: 'triangle' },
    { f: 165, at: 0.12, dur: 0.2, type: 'triangle' },
  ],
  tap: [{ f: 1800, at: 0, dur: 0.025, type: 'sine', gain: 0.18 }],
  toggle: [{ f: 1200, at: 0, dur: 0.05, type: 'sine', gain: 0.3 }],
};

const HAPTICS: Partial<Record<Cue, number | number[]>> = {
  in: 18,
  out: 18,
  transfer: 18,
  delete: [12, 40, 12],
  undo: 10,
  success: [10, 30, 16],
  error: [30, 50, 30],
  tap: 6,
  toggle: 8,
};

export function feedback(cue: Cue): void {
  const { sounds, volume, haptics } = useSettings.getState().s;
  if (sounds) play(CUES[cue], volume);
  if (!haptics) return;
  if (isNative) {
    void nativeHaptic(cue);
    return;
  }
  if (HAPTICS[cue] !== undefined && 'vibrate' in navigator) {
    try {
      navigator.vibrate(HAPTICS[cue]!);
    } catch {
      /* not supported */
    }
  }
}

/** A very light tick with no sound, for sliding along a chart. */
export function tick(): void {
  if (!useSettings.getState().s.haptics) return;
  if (isNative) void nativeHaptic('tap');
  else if ('vibrate' in navigator) {
    try {
      navigator.vibrate(4);
    } catch {
      /* not supported */
    }
  }
}

/** Android: real haptic engine (crisper than raw vibration). */
async function nativeHaptic(cue: Cue): Promise<void> {
  try {
    const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
    if (cue === 'success') await Haptics.notification({ type: NotificationType.Success });
    else if (cue === 'error') await Haptics.notification({ type: NotificationType.Error });
    else if (cue === 'delete') await Haptics.impact({ style: ImpactStyle.Medium });
    else if (cue === 'tap' || cue === 'toggle') await Haptics.selectionChanged();
    else await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    /* haptics unavailable */
  }
}
