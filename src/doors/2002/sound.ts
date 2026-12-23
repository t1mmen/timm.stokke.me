/** Small wooden things hitting each other. Every sound is made here, once, and then replayed. */
export type Sound = ReturnType<typeof createSound>;

/** Letters are tuned to five notes, so any word is a small tune. */
const NOTES = [0, 2, 4, 7, 9];

export function createSound(signal: AbortSignal) {
  const context = new AudioContext();
  const out = context.createGain();
  const soft = context.createDynamicsCompressor();
  out.gain.value = 0.5;
  out.connect(soft).connect(context.destination);
  let muted = false;

  /** A knock: a click, then a few partials that die away. `partials` are [frequency, loudness, decay]. */
  const knock = (seconds: number, click: number, partials: [number, number, number][]) => {
    const rate = context.sampleRate;
    const buffer = context.createBuffer(1, Math.ceil(rate * seconds), rate);
    const wave = buffer.getChannelData(0);
    let low = 0;
    for (let i = 0; i < wave.length; i++) {
      const t = i / rate;
      low += (Math.random() * 2 - 1 - low) * 0.45;
      let sum = low * click * Math.exp(-t * 900);
      for (const [f, loud, decay] of partials)
        sum += Math.sin(2 * Math.PI * f * t) * loud * Math.exp(-t * decay);
      wave[i] = sum * Math.min(1, t * 4000) * Math.min(1, (seconds - t) * 200);
    }
    return buffer;
  };
  const kinds = [
    [1850, 2300, 2750].map(f =>
      knock(0.03, 0.7, [
        [f, 0.18, 260],
        [f * 1.71, 0.08, 400],
      ])
    ),
    [430, 520, 610].map(f =>
      knock(0.12, 0.8, [
        [f, 0.5, 60],
        [f * 2.76, 0.25, 110],
      ])
    ),
    [70, 84].map(f =>
      knock(0.3, 0.5, [
        [f, 0.9, 18],
        [f * 2.3, 0.35, 40],
        [390, 0.12, 70],
      ])
    ),
  ];
  const heart = knock(0.34, 0, [
    [46, 1, 13],
    [69, 0.4, 20],
  ]);
  const wood = knock(0.45, 0.6, [
    [440, 0.55, 14],
    [440 * 3.93, 0.16, 45],
    [440 * 9.2, 0.05, 120],
  ]);

  const play = (buffer: AudioBuffer, loud: number, pitch = 1, side = 0, after = 0) => {
    if (muted || context.state !== 'running') return;
    const source = context.createBufferSource();
    const level = context.createGain();
    const pan = context.createStereoPanner();
    source.buffer = buffer;
    source.playbackRate.value = pitch;
    level.gain.value = loud;
    pan.pan.value = side;
    source.connect(level).connect(pan).connect(out);
    source.start(context.currentTime + after);
  };

  const wakeUp = () =>
    void (context.state === 'suspended' && !document.hidden && context.resume().catch(() => {}));
  wakeUp();
  for (const type of ['pointerdown', 'keydown'])
    addEventListener(type, wakeUp, { signal, capture: true });
  document.addEventListener(
    'visibilitychange',
    () =>
      void (document.hidden ? context.suspend().catch(() => {}) : context.resume().catch(() => {})),
    { signal }
  );
  signal.addEventListener('abort', () => void context.close().catch(() => {}));

  let ready = [0, 0, 0];
  return {
    /** What the pile did in the last step. Close together, hits become one rattle. */
    pile(hits: Float32Array, count: number) {
      const now = context.currentTime;
      for (let kind = 0; kind < 3; kind++) {
        const speed = hits[kind];
        if (speed < 150 || now < ready[kind]) continue;
        ready[kind] = now + [0.012, 0.03, 0.07][kind];
        const loud = Math.min(1, (speed - 100) / 1200) ** 1.3 * [0.45, 0.65, 0.9][kind];
        const variants = kinds[kind];
        const times = kind ? 1 : Math.min(3, 1 + count / 40);
        for (let n = 0; n < times; n++)
          play(
            variants[Math.floor(Math.random() * variants.length)],
            loud * (0.5 + Math.random() * 0.5),
            0.85 + Math.random() * 0.4,
            Math.random() * 1.4 - 0.7,
            Math.random() * 0.014
          );
      }
    },
    tick: (loud: number, side = 0) =>
      play(kinds[0][Math.floor(Math.random() * 3)], loud, 0.8 + Math.random() * 0.5, side),
    /** A line set, a tile stacked: one step up the same five notes. */
    note(n: number, loud = 0.4) {
      play(wood, loud, 2 ** ((NOTES[n % 5] + 12 * Math.floor(n / 5) - 12) / 12));
    },
    /** Somebody is calling, on a phone from 2002. */
    ring(seconds: number) {
      if (muted || context.state !== 'running') return;
      const level = context.createGain();
      const from = context.currentTime;
      level.connect(out);
      for (let t = 0; t < seconds; t += 0.05) {
        const tone = context.createOscillator();
        tone.type = 'triangle';
        tone.frequency.value = Math.round(t / 0.05) % 2 ? 1320 : 1056;
        tone.connect(level);
        tone.start(from + t);
        tone.stop(from + t + 0.05);
      }
      level.gain.setValueAtTime(0, from);
      level.gain.linearRampToValueAtTime(0.16, from + 0.01);
      level.gain.setValueAtTime(0.16, from + seconds - 0.03);
      level.gain.linearRampToValueAtTime(0, from + seconds);
    },
    /** A letter clicking into place. */
    snap(char: string) {
      const n = char.toLowerCase().charCodeAt(0) % 11;
      play(wood, 0.55, 2 ** ((NOTES[n % 5] + 12 * Math.floor(n / 5) - 5) / 12));
      play(kinds[1][1], 0.35);
    },
    /** Twice, the second one softer. */
    beat() {
      play(heart, 1);
      play(heart, 0.7, 1.2, 0, 0.19);
    },
    clack: (loud = 0.5) => play(kinds[1][Math.floor(Math.random() * 3)], loud),
    thud: (loud = 0.7) => play(kinds[2][0], loud),
    get muted() {
      return muted;
    },
    set muted(next: boolean) {
      muted = next;
    },
  };
}
