import { band, BEAT, CUE } from './score';

/**
 * What time it is in the show, in beats. The sound card decides; without sound a
 * silent clock runs at the same speed, and either can take over from the other.
 */
export function deck(signal: AbortSignal) {
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  const master = ctx.createGain();
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -14;
  limit.ratio.value = 8;
  limit.attack.value = 0.003;
  limit.release.value = 0.12;
  master.connect(limit).connect(ctx.destination);
  const LOUD = 0.32;
  let muted = false;
  master.gain.value = LOUD;
  const music = band(ctx, master);
  const awake = ctx.resume().catch(() => {});

  /** When the show started, by each clock, in seconds. */
  let began = 0;
  let audioBegan = 0;
  let playing = false;
  let next = 0;
  let paused = -1;

  const wall = () => performance.now() / 1000;
  /** How long a sound takes to reach the ear. Wireless headphones make this a lot. */
  const late = () => ctx.outputLatency || ctx.baseLatency || 0;
  const at = (beat: number) => Math.max(ctx.currentTime, audioBegan + beat * BEAT);

  /** Pick up the music where the picture is. */
  function join() {
    playing = true;
    const song = wall() - began;
    audioBegan = ctx.currentTime - late() - song;
    next = song < 0.1 ? 0 : Math.ceil(song / BEAT);
  }
  const sync = () => {
    if (ctx.state === 'running' && paused < 0) join();
    else playing = false;
  };

  const hide = () => {
    if (document.hidden && paused < 0) {
      paused = wall();
      ctx.suspend().catch(() => {});
    } else if (!document.hidden && paused >= 0) {
      began += wall() - paused;
      paused = -1;
      if (!muted) ctx.resume().catch(() => {});
      sync();
    }
  };
  document.addEventListener('visibilitychange', hide, { signal });
  signal.addEventListener('abort', () => ctx.close().catch(() => {}));

  return {
    /** Resolves when the first beat may fall. The browser may well refuse sound; the show goes on. */
    async start() {
      await Promise.race([awake, new Promise(done => setTimeout(done, 250))]);
      if (signal.aborted) return;
      began = wall() + 0.06 + late();
      ctx.addEventListener('statechange', sync, { signal });
      sync();
    },
    get audible() {
      return playing && !muted;
    },
    /** Also the way in for browsers that wanted one more click. */
    toggle() {
      muted = playing && !muted;
      master.gain.setTargetAtTime(muted ? 0 : LOUD, ctx.currentTime, 0.01);
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    },
    beat() {
      if (paused >= 0) return (paused - began) / BEAT;
      if (playing) {
        // The wall clock is smooth and the sound card is right, so ease one toward the other.
        const heard = ctx.currentTime - late() - audioBegan;
        const drift = wall() - began - heard;
        began += Math.abs(drift) > 0.12 ? drift : drift * 0.04;
        while (next < CUE.end && at(next) < ctx.currentTime + 0.3) music.score(next++, at);
      }
      return Math.max(0, (wall() - began) / BEAT);
    },
    /** One more pistol, on the next sixteenth so it can't sound wrong. Returns that beat. */
    shoot(from: number) {
      const when = Math.ceil((from + 0.04) * 4) / 4;
      if (playing) music.shot(at(when), 0.5);
      return when;
    },
  };
}
