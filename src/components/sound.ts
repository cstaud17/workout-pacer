// Beeps made with Web Audio, so they need no files and work offline.

interface AudioSession {
  type: string;
}

const audioSession = (navigator as Navigator & { audioSession?: AudioSession }).audioSession;
export const canTrySilentMode = audioSession !== undefined;

let context: AudioContext | undefined;

/** Must first run inside a tap: phones keep audio locked until then. */
export async function unlockSound(): Promise<AudioContext> {
  context ??= new AudioContext();
  if (context.state !== 'running') await context.resume();
  return context;
}

/** `throughSilent` asks iOS to play despite the silent switch; it may interrupt music. */
export async function beep(throughSilent = false): Promise<void> {
  if (audioSession) audioSession.type = throughSilent ? 'playback' : 'auto';
  const audio = await unlockSound();
  const start = audio.currentTime + 0.02;
  for (const offset of [0, 0.25]) {
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    oscillator.frequency.value = 880;
    volume.gain.setValueAtTime(0.0001, start + offset);
    volume.gain.exponentialRampToValueAtTime(0.5, start + offset + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.18);
    oscillator.connect(volume).connect(audio.destination);
    oscillator.start(start + offset);
    oscillator.stop(start + offset + 0.2);
  }
}
