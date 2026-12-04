// Beeps made with Web Audio, so they need no files and work offline.

export type SoundMode = 'mix' | 'loud';

interface AudioSession {
  type: string;
}

const audioSession = (navigator as Navigator & { audioSession?: AudioSession }).audioSession;

let context: AudioContext | undefined;

/** An interrupted context may never answer, so don't wait for it forever. */
async function tryResume(audio: AudioContext): Promise<void> {
  await Promise.race([audio.resume().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 500))]);
}

/**
 * Must run inside a tap: phones keep audio locked until then, and music can lock it again.
 * 'ambient' plays over music but obeys the silent switch; 'playback' is the reverse.
 */
export async function unlockSound(mode: SoundMode, fromTap = true): Promise<AudioContext> {
  const type = mode === 'loud' ? 'playback' : 'ambient';
  if (audioSession && audioSession.type !== type) audioSession.type = type;
  context ??= new AudioContext();
  if (context.state !== 'running') await tryResume(context);
  // Only during a tap: a context made at any other time starts out locked, and phones limit how many exist.
  if (context.state !== 'running' && fromTap) {
    // A lock, call or music change can leave iPhone sound stuck. A fresh
    // context made during a tap starts working again.
    void context.close().catch(() => undefined);
    context = new AudioContext();
    await tryResume(context);
  }
  return context;
}

/** `short` is the 10-second warning. Returns false if the phone wouldn't play it. */
export async function beep(mode: SoundMode, short = false): Promise<boolean> {
  const audio = await unlockSound(mode, false);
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
