/**
 * The music. A 2001 homepage would have borrowed a trance loop, so this one plays
 * its own: 140 to the minute, F minor, no samples. `score` writes one beat at a time.
 */
export const BPM = 140;
export const BEAT = 60 / BPM;

/** Where the show turns. The picture reads these too, so a cut can't miss its sound. */
export const CUE = {
  drop: 16,
  flip: 24,
  globe: 32,
  biggest: 40,
  /** From here the word grows a step to a beat, and every step hits the planet. */
  shove: 44,
  ego: 48,
  boost: 60,
  /** He shoots the biggest word of all to pieces, and the zoom starts. */
  blast: 62,
  recap: 75,
  hush: 84,
  /** All those Timms turn out to be one. */
  one: 86,
  wink: 88,
  /** The last words fly up to where they belong, and are there. */
  lift: 90,
  rest: 91.25,
  home: 93,
  end: 97,
} as const;

/** Backspacing over the last words of the caption, a key to a sixteenth. */
export const ERASE = { from: 0.5, every: 0.25, keys: 9 };

/** Beats where a pistol goes off, and which one: 0 is high, 1 is low, 2 is both. */
export const SHOTS: readonly (readonly [number, 0 | 1 | 2])[] = [
  [16, 2],
  [16.75, 0],
  [17.25, 1],
  [24, 0],
  [24.5, 1],
  [25, 0],
  [25.25, 1],
  [25.5, 0],
  [48, 2],
  [62, 2],
  [63, 0],
  [63.5, 1],
];

const CHORDS = [
  [53, 56, 60],
  [49, 53, 56],
  [56, 60, 63],
  [51, 55, 58],
];
const BASS = [0, 0, 12, 0, 3, 0, 12, 10, 0, 0, 12, 0, 7, 3, -2, 0];
const TUNES = [
  [72, 0, 0, 75, 0, 0, 77, 0, 80, 0, 79, 0, 75, 0, 72, 0],
  [73, 0, 0, 72, 0, 0, 68, 0, 77, 0, 75, 0, 72, 0, 70, 0],
];

const pitch = (note: number) => 440 * 2 ** ((note - 69) / 12);

export function band(ctx: BaseAudioContext, out: AudioNode) {
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const grain = noise.getChannelData(0);
  for (let i = 0; i < grain.length; i++) grain[i] = Math.random() * 2 - 1;

  const hall = ctx.createBuffer(2, ctx.sampleRate * 1.2, ctx.sampleRate);
  for (let side = 0; side < 2; side++) {
    const wave = hall.getChannelData(side);
    for (let i = 0; i < wave.length; i++)
      wave[i] = (Math.random() * 2 - 1) * (1 - i / wave.length) ** 3.5;
  }

  const gain = (value: number, to: AudioNode) => {
    const node = ctx.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  };
  const drums = gain(0.9, out);
  // Everything tuned ducks under the kick. That breathing is half of the genre.
  const tuned = gain(0.8, out);
  const reverb = ctx.createConvolver();
  reverb.buffer = hall;
  const echo = ctx.createDelay(1);
  echo.delayTime.value = BEAT * 0.75;
  echo.connect(gain(0.36, echo));
  const wet = gain(1, tuned);
  echo.connect(gain(0.3, wet));
  reverb.connect(gain(0.35, wet));
  /** Cut everything that rings, or let it ring again. Silence is half of a punchline. */
  const choke = (at: number, back: number) => {
    wet.gain.cancelScheduledValues(at);
    wet.gain.setTargetAtTime(0, at, 0.02);
    if (back) wet.gain.setValueAtTime(1, back);
  };

  /** A gain that jumps to `peak` and is gone after `length`. */
  const fall = (at: number, peak: number, length: number, to: AudioNode, attack = 0.002) => {
    const node = gain(0, to);
    node.gain.setValueAtTime(0, at);
    node.gain.linearRampToValueAtTime(peak, at + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, at + length);
    return node;
  };
  const filter = (type: BiquadFilterType, hz: number, q: number, to: AudioNode) => {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    node.Q.value = q;
    node.connect(to);
    return node;
  };
  const tone = (
    type: OscillatorType,
    hz: number,
    at: number,
    length: number,
    to: AudioNode,
    detune = 0
  ) => {
    const node = ctx.createOscillator();
    node.type = type;
    node.frequency.setValueAtTime(hz, at);
    node.detune.value = detune;
    node.connect(to);
    node.start(at);
    node.stop(at + length);
    return node;
  };
  const hiss = (at: number, length: number, to: AudioNode) => {
    const node = ctx.createBufferSource();
    node.buffer = noise;
    node.loop = true;
    node.connect(to);
    node.start(at, Math.random());
    node.stop(at + length);
  };

  const duck = (at: number) => {
    tuned.gain.cancelScheduledValues(at);
    tuned.gain.setValueAtTime(0.25, at);
    tuned.gain.linearRampToValueAtTime(0.8, at + BEAT * 0.7);
  };
  const kick = (at: number, loud = 1) => {
    const body = tone('sine', 165, at, 0.32, fall(at, 0.9 * loud, 0.3, drums));
    body.frequency.exponentialRampToValueAtTime(46, at + 0.09);
    hiss(at, 0.02, filter('highpass', 3000, 1, fall(at, 0.25 * loud, 0.015, drums)));
    duck(at);
  };
  const clap = (at: number, loud = 1) => {
    for (const late of [0, 0.011, 0.023])
      hiss(
        at + late,
        0.2,
        filter('bandpass', 1500, 0.9, fall(at + late, 0.42 * loud, late ? 0.16 : 0.03, drums))
      );
  };
  const hat = (at: number, open: boolean, loud = 1) =>
    hiss(
      at,
      0.2,
      filter('highpass', 8500, 0.8, fall(at, (open ? 0.2 : 0.1) * loud, open ? 0.17 : 0.035, drums))
    );
  const bass = (at: number, note: number, bright: number) => {
    const low = filter('lowpass', 220, 9, fall(at, 0.42, BEAT * 0.27, tuned));
    low.frequency.setValueAtTime(260 + 2600 * bright, at);
    low.frequency.exponentialRampToValueAtTime(160, at + BEAT * 0.24);
    tone('sawtooth', pitch(note), at, BEAT * 0.28, low);
    tone('square', pitch(note - 12), at, BEAT * 0.28, low);
  };
  const stab = (at: number, notes: number[], length: number, loud = 1) => {
    const low = filter('lowpass', 900, 2, fall(at, 0.13 * loud, length, tuned, 0.004));
    low.frequency.setValueAtTime(6500, at);
    low.frequency.exponentialRampToValueAtTime(700, at + length);
    low.connect(reverb);
    for (const note of notes)
      for (const detune of [-13, 0, 12]) tone('sawtooth', pitch(note), at, length, low, detune);
  };
  const pluck = (at: number, note: number, loud = 1) => {
    const low = filter('lowpass', 2000, 4, fall(at, 0.055 * loud, 0.24, tuned));
    low.frequency.setValueAtTime(5200, at);
    low.frequency.exponentialRampToValueAtTime(600, at + 0.2);
    low.connect(echo);
    tone('sawtooth', pitch(note), at, 0.25, low, -7);
    tone('sawtooth', pitch(note), at, 0.25, low, 8);
  };
  const lead = (at: number, note: number, length: number) => {
    const low = filter('lowpass', 4200, 1, fall(at, 0.05, length, tuned, 0.01));
    low.connect(echo);
    for (const detune of [-15, -5, 6, 14]) tone('sawtooth', pitch(note), at, length, low, detune);
  };
  const pad = (at: number, notes: number[], length: number, loud = 1) => {
    const swell = gain(0, tuned);
    swell.connect(reverb);
    swell.gain.setValueAtTime(0, at);
    swell.gain.linearRampToValueAtTime(0.045 * loud, at + length * 0.35);
    swell.gain.linearRampToValueAtTime(0, at + length);
    const low = filter('lowpass', 1100, 0.7, swell);
    for (const note of notes)
      for (const detune of [-9, 9]) tone('sawtooth', pitch(note), at, length, low, detune);
  };
  const rise = (at: number, length: number) => {
    const swell = gain(0, drums);
    swell.gain.setValueAtTime(0.0001, at);
    swell.gain.exponentialRampToValueAtTime(0.22, at + length);
    swell.gain.setValueAtTime(0, at + length);
    const band = filter('bandpass', 400, 3, swell);
    band.frequency.setValueAtTime(300, at);
    band.frequency.exponentialRampToValueAtTime(7000, at + length);
    hiss(at, length, band);
  };
  const boom = (at: number, loud = 1) => {
    const body = tone('sine', 95, at, 1.3, fall(at, 0.8 * loud, 1.2, drums));
    body.frequency.exponentialRampToValueAtTime(30, at + 0.6);
    hiss(at, 0.8, filter('lowpass', 420, 0.5, fall(at, 0.5 * loud, 0.6, drums)));
  };
  const shot = (at: number, loud = 1) => {
    const low = filter('lowpass', 7000, 0.6, fall(at, 0.6 * loud, 0.32, drums));
    low.frequency.setValueAtTime(8000, at);
    low.frequency.exponentialRampToValueAtTime(380, at + 0.22);
    low.connect(reverb);
    hiss(at, 0.34, low);
    const body = tone('triangle', 240, at, 0.16, fall(at, 0.5 * loud, 0.14, drums));
    body.frequency.exponentialRampToValueAtTime(50, at + 0.1);
  };
  const blip = (at: number, note: number, loud = 1) =>
    tone('square', pitch(note), at, 0.05, fall(at, 0.05 * loud, 0.045, drums));
  const cock = (at: number) => {
    for (const [late, hz] of [
      [0, 2300],
      [0.07, 3400],
    ])
      hiss(at + late, 0.05, filter('bandpass', hz, 7, fall(at + late, 0.9, 0.04, drums)));
  };
  const ding = (at: number) => {
    for (const [ratio, loud] of [
      [1, 0.12],
      [2.76, 0.035],
      [5.4, 0.012],
    ])
      tone('sine', 1046 * ratio, at, 1.6, fall(at, loud, 1.5 / ratio ** 0.4, drums));
  };

  /** Everything that sounds from beat `n` up to the next one. `at(b)` is when beat `b` is. */
  function score(n: number, at: (beat: number) => number) {
    const bar = Math.floor(n / 4);
    const inBar = n % 4;
    const chord = CHORDS[bar % 4];
    const sixteenths = (play: (step: number, time: number) => void) => {
      for (let i = 0; i < 4; i++) play(inBar * 4 + i, at(n + i / 4));
    };

    for (const [when, gun] of SHOTS)
      if (when >= n && when < n + 1) shot(at(when), gun === 2 ? 1 : 0.62);

    if (n === CUE.ego) choke(at(n), at(50));
    if (n === CUE.hush) choke(at(n), 0);
    if (n === 0) boom(at(0), 0.7);
    if (n < 14) {
      tone('sine', 43.6, at(n), 0.3, fall(at(n), 0.4, 0.28, drums));
      hat(at(n + 0.5), false, 0.7);
      for (const quarter of [0.25, 0.75])
        if ((n * 7 + quarter * 4) % 3 < 2) blip(at(n + quarter), 77 + ((n * 5) % 12), 0.5);
    }
    if (n === 0) pad(at(0), [41, 53, 56], BEAT * 8, 0.8);
    if (n === 8) pad(at(8), [37, 53, 56], BEAT * 6.5, 1);
    if (n === 5 || n === 7) [84, 89].forEach((note, i) => blip(at(n + i / 8), note, 1.4));
    if (n >= 8 && n < 10) for (let i = 0; i < 2; i++) blip(at(n + i / 2), 72, 1.2);
    if (n === 10) [65, 59].forEach((note, i) => blip(at(10.5 + i / 4), note, 2));
    if (n >= 12 && n < 15) blip(at(n), 84 + (n - 12), 1.6);
    if (n === 15) [15, 15.5].forEach(when => cock(at(when)));

    if (n >= CUE.drop && n < CUE.ego) {
      kick(at(n));
      if (inBar % 2) clap(at(n));
      hat(at(n + 0.5), true);
      sixteenths((step, time) => {
        if (step % 4) hat(time, false, 0.8);
        const root = bar < 8 ? 29 : CHORDS[bar % 4][0] - 24;
        bass(time, root + BASS[step], 0.25 + 0.6 * ((n - 16) / 32));
      });
      if (n === CUE.drop) boom(at(n));
      // One hit to a word.
      if ([18, 20, 21, 26, 27].includes(n)) stab(at(n), [...CHORDS[0], 65], 0.42);
      if (n === 28 || n === 29 || n === 30)
        for (let i = 0; i < (n === 30 ? 3 : 4); i++)
          stab(at(n + i / 4), [53 + ((n - 28) * 4 + i), 60 + ((n - 28) * 4 + i)], 0.16, 0.9);
    }
    if (n >= CUE.globe && n < CUE.ego) {
      if (inBar === 0) pad(at(n), chord, BEAT * 4.2, 1.2);
      sixteenths((step, time) =>
        pluck(
          time,
          chord[[0, 1, 2, 1, 0, 2, 1, 2][step % 8]] + (step % 3 ? 12 : 24),
          n < 36 ? 0.7 : 1
        )
      );
      if (n === CUE.globe) boom(at(n), 0.7);
      // A hit to a letter, then one to a step, each on a higher rung of the same chord.
      if (n === CUE.biggest || n === CUE.biggest + 1)
        for (let i = 0; i < (n === CUE.biggest ? 4 : 3); i++) {
          const note = chord[(inBar * 4 + i) % 3] + (inBar ? 12 : 0);
          stab(at(n + i / 4), [note, note + 12], 0.16, 0.8);
        }
      if (n >= CUE.shove) {
        const up = n - CUE.shove;
        const ladder = [...chord, ...chord.map(note => note + 12), chord[0] + 24];
        stab(at(n), ladder.slice(up, up + 4), BEAT * 0.8, 0.8 + up * 0.1);
        boom(at(n), 0.35 + up * 0.12);
      }
      if (n === 47) hiss(at(47), 0.4, filter('highpass', 5000, 1, fall(at(47), 0.12, 0.4, drums)));
    }

    if (n === CUE.ego) pad(at(48.5), [41, 53, 60], BEAT * 7.5, 1.6);
    if (n === 50 || n === 52 || n === 54) boom(at(n), 1.1);
    if (n === 56) {
      pad(at(56), [37, 53, 56, 61], BEAT * 3.6, 2);
      rise(at(56), BEAT * 3.5);
    }
    if (n >= 56 && n < CUE.boost) {
      // Every step up in the letters is a step up in the music.
      for (let i = 0; i < 2; i++) {
        const up = (n - 56) * 2 + i;
        stab(
          at(n + i / 2),
          [29, 41, 53, 60].map(note => note + up),
          BEAT * 0.42,
          0.7 + up * 0.09
        );
      }
      const rolls = n < 58 ? 2 : 4;
      for (let i = 0; i < rolls; i++)
        if (n + i / rolls < 59.5) clap(at(n + i / rolls), 0.25 + (n - 56 + i / rolls) * 0.16);
    }

    // One word, alone. The band waits for him to shoot it.
    if (n === CUE.boost) {
      boom(at(n), 1.25);
      clap(at(n), 1.2);
      stab(at(n), [29, 41, 53, 60, 65, 68], BEAT * 1.9, 1.7);
    }
    if (n >= CUE.boost && n < CUE.blast) kick(at(n), 1.1);
    if (n >= CUE.blast && n < CUE.hush) {
      kick(at(n));
      if (inBar % 2) clap(at(n));
      hat(at(n + 0.5), true, 1.1);
      if (n < CUE.recap) stab(at(n + 0.5), chord, 0.2, 0.75);
      if (n === CUE.blast) boom(at(n));
      sixteenths((step, time) => {
        if (step % 4) hat(time, false);
        bass(time, chord[0] - 24 + (step % 4 === 2 ? 12 : 0), 0.9);
        const note = TUNES[bar % 2][step];
        if (note && n < CUE.recap) lead(time, note, BEAT * 0.8);
        if (n >= 72) pluck(time, chord[step % 3] + 24, 0.7);
      });
      if (n === 76) rise(at(76), BEAT * 8);
      // The whole sentence again, a word to a beat, each one higher.
      if (n >= CUE.recap) {
        const up = n - CUE.recap;
        stab(
          at(n),
          [53, 60, 65, 68].map(note => note + up),
          BEAT * 0.8,
          1.2
        );
        stab(at(n + 0.5), [65 + up], 0.15, 0.8);
      }
    }

    // The end of the caption goes in the first bar, a key at a time, and comes back in the last.
    if (n < 3)
      for (let i = 0; i < 4; i++)
        if (n + i / 4 >= ERASE.from && n + i / 4 < ERASE.from + ERASE.keys * ERASE.every)
          blip(at(n + i / 4), 96 - n * 4 - i, 0.7);
    if (n === CUE.wink - 1) for (const late of [0, 0.5]) blip(at(n + late), 65, 0.5);
    if (n === CUE.wink) ding(at(n));
    if (n === Math.floor(CUE.rest)) blip(at(CUE.rest), 89, 0.6);
    for (let i = 0; i < 4; i++) {
      const key = n + i / 4;
      if (key > CUE.rest && key < CUE.home) blip(at(key), 84 - (key - CUE.rest) * 8, 0.4);
    }
    if (n >= CUE.home && n < CUE.end - 1)
      for (let i = 0; i < 4; i++) blip(at(n + i / 4), 101, 0.25);
  }

  return { score, shot, blip };
}
