export const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);

export function whiteNoise(context: BaseAudioContext, seconds = 2) {
  const noise = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

/** Whether they turned the sound off, for the rooms that remember it. */
export function wasMuted() {
  try {
    return sessionStorage.getItem('hush') === '1';
  } catch {
    return false;
  }
}
export function rememberMuted(muted: boolean) {
  try {
    sessionStorage.setItem('hush', muted ? '1' : '0');
  } catch {}
}

interface Manners {
  /** Faded out before the end. Left out, it ends at once. */
  out?: GainNode;
  /** How quickly that goes, in seconds, and when it is over, in milliseconds. */
  fade?: number;
  after?: number;
  /** What wakes it, next to a press and a key. */
  also?: string[];
  /** It has nothing to say any more, and stays asleep. */
  done?: () => boolean;
}
/** Sound starts at a touch or a key, sleeps with the tab, and ends when they leave. */
export function keepAwake(
  context: AudioContext,
  signal: AbortSignal,
  { out, fade = 0, after = 0, also = [], done = () => false }: Manners = {}
) {
  const quietly = () => {};
  const wake = () => {
    // Not only when it is suspended: a phone call leaves it interrupted.
    if (context.state !== 'running' && !document.hidden && !done()) context.resume().catch(quietly);
  };
  for (const name of ['pointerdown', 'keydown', ...also])
    addEventListener(name, wake, { signal, capture: true });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) context.suspend().catch(quietly);
      else if (!done()) context.resume().catch(quietly);
    },
    { signal }
  );
  signal.addEventListener('abort', () => {
    const close = () => void context.close().catch(quietly);
    if (!out) return close();
    out.gain.setTargetAtTime(0, context.currentTime, fade);
    setTimeout(close, after);
  });
  return wake;
}
