/** Everything he makes a noise with. Built from oscillators and one second of noise. */

/** Each dot is the next note, so fetching them all plays the tune. In steps of a major scale. */
const TUNE = [
  0, 2, 4, 7, 4, 2, 4, 1, 3, 5, 8, 5, 3, 4, 2, 4, 7, 9, 7, 5, 4, 2, 3, 1, 0, 2, 4, 5, 7, 9, 11, 14,
];
const SCALE = [0, 2, 4, 5, 7, 9, 11];
const pitch = (step: number, base = 392) =>
  base * 2 ** (Math.floor(step / 7) + SCALE[((step % 7) + 7) % 7] / 12);

export function makeSound(signal: AbortSignal) {
  let muted = false;
  try {
    muted = sessionStorage.getItem('hush') === '1';
  } catch {}

  // The first one takes the browser a tenth of a second or two. That is now, before he moves,
  // and not at the first key, when he is running.
  const ctx = new AudioContext();
  void ctx.suspend().catch(() => {});
  const out = ctx.createGain();
  out.gain.value = muted ? 0 : 0.5;
  out.connect(ctx.destination);
  const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = hiss.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  /** Browsers allow this from a click or a key, never before. */
  function wake() {
    if (!signal.aborted && !document.hidden) void ctx.resume().catch(() => {});
  }
  signal.addEventListener('abort', () => {
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    setTimeout(() => ctx.close().catch(() => {}), 250);
  });

  interface Note {
    to?: number;
    type?: OscillatorType;
    gain?: number;
    long?: number;
    after?: number;
    soft?: number;
  }
  function note(
    from: number,
    { to = from, type = 'sine', gain = 0.1, long = 0.2, after = 0, soft = 0.004 }: Note = {}
  ) {
    if (muted || signal.aborted || ctx.state !== 'running') return;
    const at = ctx.currentTime + after;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + long * 0.8);
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(gain, at + soft);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + long);
    osc.connect(amp).connect(out);
    osc.start(at);
    osc.stop(at + long + 0.02);
  }
  function rustle(hz: number, gain: number, long: number, q = 1) {
    if (muted || signal.aborted || ctx.state !== 'running') return;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    source.buffer = hiss;
    filter.type = 'bandpass';
    filter.frequency.value = hz;
    filter.Q.value = q;
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + long);
    source.connect(filter).connect(amp).connect(out);
    source.start(0, Math.random() * 0.5, long);
  }
  const star = (step: number, after = 0, gain = 0.07) => {
    note(pitch(step), { gain, long: 1.1, after });
    note(pitch(step) * 2, { gain: gain * 0.35, long: 0.7, after });
    note(pitch(step) * 3.01, { gain: gain * 0.12, long: 0.3, after });
  };

  return {
    wake,
    hush: () => void ctx.suspend().catch(() => {}),
    get muted() {
      return muted;
    },
    toggle() {
      muted = !muted;
      try {
        sessionStorage.setItem('hush', muted ? '1' : '0');
      } catch {}
      wake();
      out.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.02);
    },
    grow: (i: number) => note(220 * 1.5 ** i, { to: 330 * 1.5 ** i, type: 'triangle', long: 0.12 }),
    jump: () => note(260, { to: 560, type: 'triangle', gain: 0.09, long: 0.13 }),
    land(speed: number) {
      const hard = Math.min(1, speed / 600);
      rustle(300 + hard * 200, 0.12 + hard * 0.3, 0.05 + hard * 0.05);
      note(130, { to: 60, gain: 0.05 + hard * 0.14, long: 0.09 });
    },
    /** Through a line. Every next one is a little higher, and a little harder. */
    crunch(stomp: number) {
      const n = Math.min(stomp, 12);
      rustle(650 + n * 110, 0.2 + n * 0.012, 0.09, 0.9);
      note(pitch(n - 1, 98), { to: 45, type: 'triangle', gain: 0.17, long: 0.12 });
    },
    step: () => rustle(1900 + Math.random() * 700, 0.05, 0.025, 2),
    grab: () => rustle(900, 0.2, 0.05, 2),
    slide: () => rustle(3200, 0.12, 0.35, 0.8),
    boing() {
      note(140, { to: 620, type: 'triangle', gain: 0.16, long: 0.34 });
      note(146, { to: 640, type: 'sine', gain: 0.12, long: 0.4, after: 0.02 });
    },
    /** The window is a box, and this is its lid. */
    bonk() {
      rustle(700, 0.2, 0.05, 4);
      note(420, { to: 300, type: 'triangle', gain: 0.1, long: 0.09 });
    },
    /** An old phone, for as long as one ring. */
    ring() {
      for (let i = 0; i < 12; i++)
        note(i % 2 ? 1180 : 1480, {
          gain: 0.035,
          long: 0.09,
          after: i * 0.045 + (i > 5 ? 0.16 : 0),
        });
    },
    pickUp() {
      rustle(1500, 0.2, 0.04, 3);
      note(440, { gain: 0.05, long: 0.5, after: 0.08 });
    },
    /** Up, and not far enough. */
    fizzle: (n: number) => note(pitch(n + 4), { to: pitch(n - 3), gain: 0.05, long: 1 }),
    /** Paws, faster and faster. */
    gallop(long: number) {
      for (let at = 0, i = 0; at < long; at += 0.21 - 0.08 * (at / long), i++) {
        note(i % 2 ? 190 : 150, { to: 90, gain: 0.05, long: 0.06, after: at });
        note(i % 2 ? 190 : 150, { to: 90, gain: 0.035, long: 0.06, after: at + 0.06 });
      }
    },
    /** Morning, and a dot is back at the end of its sentence. */
    tick: () => rustle(2600 + Math.random() * 900, 0.05, 0.03, 4),
    dot: (n: number) => star(TUNE[n % TUNE.length]),
    star: (n: number) => star(TUNE[n % TUNE.length], 0, 0.05),
    snore: () => note(95, { to: 70, type: 'sawtooth', gain: 0.012, long: 0.7, soft: 0.3 }),
    /** A picture knocked against the wall. */
    knock: () => {
      rustle(500, 0.25, 0.04, 3);
      note(190, { to: 120, type: 'triangle', gain: 0.09, long: 0.07 });
    },
    /** A year going by. */
    year: (i: number) => note(pitch(i, 98), { type: 'triangle', gain: 0.1, long: 0.4 }),
    /** One short, low syllable. */
    woof(gain = 0.12, after = 0) {
      note(330, { to: 150, type: 'sawtooth', gain: gain * 0.5, long: 0.1, after });
      note(240, { to: 120, type: 'triangle', gain, long: 0.13, after });
    },
    /** The evening: four slow chords. */
    dusk() {
      [
        [0, 4, 9],
        [3, 7, 9],
        [5, 9, 11],
        [0, 7, 11],
      ].forEach((chord, bar) =>
        chord.forEach((step, i) =>
          note(pitch(step, 98), {
            type: i ? 'sine' : 'triangle',
            gain: 0.09,
            long: bar === 3 ? 6 : 3.4,
            after: bar * 2.4 + i * 0.05,
            soft: 1.1,
          })
        )
      );
    },
    chord: () => [0, 4, 7, 9, 14].forEach((step, i) => star(step, i * 0.07, 0.06)),
  };
}
export type Sound = ReturnType<typeof makeSound>;
