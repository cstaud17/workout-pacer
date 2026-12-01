// Beeps made with Web Audio, so they need no files and work offline.

export type SoundMode = 'mix' | 'loud';

interface AudioSession {
  type: string;
}

const audioSession = (navigator as Navigator & { audioSession?: AudioSession }).audioSession;

let context: AudioContext | undefined;

/**
 * Must run inside a tap: phones keep audio locked until then, and music can lock it again.
 * 'ambient' plays over music but obeys the silent switch; 'playback' is the reverse.
 */
export async function unlockSound(mode: SoundMode): Promise<AudioContext> {
  const type = mode === 'loud' ? 'playback' : 'ambient';
  if (audioSession && audioSession.type !== type) audioSession.type = type;
  context ??= new AudioContext();
  if (context.state !== 'running') {
    // An interrupted context may never answer, so don't wait for it forever.
    await Promise.race([context.resume(), new Promise((resolve) => setTimeout(resolve, 500))]);
  }
  return context;
}

/** `short` is the 10-second warning. Returns false if the phone wouldn't play it. */
export async function beep(mode: SoundMode, short = false): Promise<boolean> {
  const audio = await unlockSound(mode);
  if (audio.state !== 'running') return false;
  const start = audio.currentTime + 0.02;
  for (const offset of short ? [0] : [0, 0.25, 0.5]) {
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    oscillator.frequency.value = short ? 660 : 880;
    volume.gain.setValueAtTime(0.0001, start + offset);
    volume.gain.exponentialRampToValueAtTime(0.7, start + offset + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.18);
    oscillator.connect(volume).connect(audio.destination);
    oscillator.start(start + offset);
    oscillator.stop(start + offset + 0.2);
  }
  return true;
}
