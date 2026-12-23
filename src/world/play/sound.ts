/**
 * What the jungle sounds like, by year. Everything is noise, sine waves and arithmetic, made
 * at the sample rate of its day: 8 kHz and one bird in 1998, wind that never repeats, birds
 * in the trees and the river now. At the cut both years play, each on its own side.
 */
import type { EraId } from '../../data/eras';
import type { World } from '..';
import { river } from '../looks/2026/river/course';

type Bird = 'whistle' | 'coo' | 'trill' | 'warble' | 'chat';
export type Ground = 'grass' | 'wood' | 'rock' | 'water';

interface Year {
  rate: number;
  bits: number;
  wind: number;
  leaves: number;
  birds: Bird[];
  /** Seconds between birds. Without `loose` it is exactly this many. */
  every: number;
  loose?: boolean;
  insects?: number;
  water?: boolean;
}
const years: Record<EraId, Year> = {
  '1998': { rate: 8000, bits: 5, wind: 0.6, leaves: 0, birds: ['whistle'], every: 4 },
  '2000': { rate: 11025, bits: 6, wind: 0.3, leaves: 0.05, birds: ['whistle', 'coo'], every: 4 },
  '2001': { rate: 11025, bits: 6, wind: 0.2, leaves: 0.08, birds: ['trill'], every: 3 },
  '2002': { rate: 22050, bits: 7, wind: 0.34, leaves: 0.1, birds: ['whistle', 'trill'], every: 4 },
  '2003': { rate: 22050, bits: 8, wind: 0.55, leaves: 0.05, birds: ['coo'], every: 7 },
  '2015': { rate: 32000, bits: 12, wind: 0.25, leaves: 0.2, birds: ['warble', 'coo'], every: 5, loose: true }, // prettier-ignore
  '2018': { rate: 32000, bits: 16, wind: 0.1, leaves: 0, birds: [], every: 9 },
  '2023': { rate: 32000, bits: 16, wind: 0.3, leaves: 0.05, birds: ['coo'], every: 9, loose: true, insects: 0.05 }, // prettier-ignore
  '2026': {
    rate: 44100, bits: 24, wind: 0.42, leaves: 0.3, every: 1.9, loose: true, insects: 0.012, water: true,
    birds: ['whistle', 'coo', 'trill', 'warble', 'chat', 'trill', 'chat'],
  }, // prettier-ignore
};

const TAU = Math.PI * 2;

/** Notes as [start, length, from Hz, to Hz, wobble Hz, wobble depth]. */
type Note = [number, number, number, number, number?, number?];
const songs: Record<Bird, Note[]> = {
  whistle: [[0, 0.16, 2900, 3300], [0.22, 0.3, 3150, 2350]], // prettier-ignore
  coo: [[0, 0.22, 470, 540], [0.3, 0.5, 560, 470], [0.95, 0.3, 480, 450]], // prettier-ignore
  trill: Array.from({ length: 9 }, (_, i): Note => [
    i * 0.062,
    0.045,
    3700 + i * 40,
    3150 + i * 30,
  ]),
  warble: [[0, 0.25, 2300, 2700, 26, 260], [0.3, 0.2, 3100, 2500, 31, 200], [0.56, 0.4, 2400, 3000, 22, 320]], // prettier-ignore
  chat: [[0, 0.05, 4600, 3300], [0.11, 0.05, 4500, 3300], [0.2, 0.12, 5200, 4100]], // prettier-ignore
};

/** Fewer bits, bigger steps: the crunch of an old sound card. */
const coarse = (n: number, bits: number) => {
  if (bits > 14) return n;
  const steps = 2 ** (bits - 1);
  return Math.round(n * steps) / steps;
};

export type Sound = ReturnType<typeof makeSound>;

export function makeSound(signal: AbortSignal) {
  let muted = false;
  try {
    muted = sessionStorage.getItem('hush') === '1';
  } catch {}
  const ctx = new AudioContext();
  const master = ctx.createGain();
  const LOUD = 0.55;
  master.gain.value = 0;
  // Nothing that happens all at once may hurt.
  const limit = ctx.createDynamicsCompressor();
  master.connect(limit).connect(ctx.destination);
  const wake = () =>
    void (ctx.state === 'suspended' && !document.hidden && ctx.resume().catch(() => {}));
  for (const name of ['pointerdown', 'keydown', 'touchend'])
    addEventListener(name, wake, { signal, capture: true });
  document.addEventListener(
    'visibilitychange',
    () => void (document.hidden ? ctx.suspend().catch(() => {}) : ctx.resume().catch(() => {})),
    { signal }
  );
  signal.addEventListener('abort', () => {
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    setTimeout(() => ctx.close().catch(() => {}), 700);
  });

  const make = ({ rate, bits }: Year, seconds: number, at: (t: number, i: number) => number) => {
    const count = Math.ceil(rate * seconds);
    const buffer = ctx.createBuffer(1, count, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < count; i++) data[i] = coarse(at(i / rate, i), bits);
    return buffer;
  };
  const song = (year: Year, bird: Bird) => {
    const notes = songs[bird];
    const end = Math.max(...notes.map(([from, long]) => from + long));
    const phases = notes.map(() => 0);
    return make(year, end + 0.02, t => {
      let sum = 0;
      notes.forEach(([from, long, low, high, wobble = 0, deep = 0], n) => {
        const u = (t - from) / long;
        if (u < 0 || u > 1) return;
        phases[n] +=
          (TAU * (low + (high - low) * u + Math.sin(t * TAU * wobble) * deep)) / year.rate;
        const swell = Math.min(1, u * 9) * (1 - u) ** 0.7;
        sum += (Math.sin(phases[n]) + 0.16 * Math.sin(phases[n] * 2)) * swell * 0.7;
      });
      return sum;
    });
  };
  /** One foot on the ground. */
  const foot = (year: Year, ground: Ground) => {
    let slow = 0;
    let fast = 0;
    const tone = 0.8 + Math.random() * 0.4;
    const long = { grass: 0.16, wood: 0.18, rock: 0.09, water: 0.42 }[ground];
    let phase = 0;
    return make(year, long, t => {
      const n = Math.random() * 2 - 1;
      const pull = Math.min(1, 9000 / year.rate);
      slow += (n - slow) * pull * 0.16;
      fast += (n - fast) * pull * 0.6;
      const fade = Math.min(1, t * 300) * (1 - t / long) ** 2;
      if (ground === 'grass')
        return ((fast - slow) * (t < 0.05 ? 0.5 : 0.8) + slow * Math.exp(-t * 45) * 1.6) * fade;
      if (ground === 'rock') return (slow * 1.4 + (n - fast) * 0.3) * fade * Math.exp(-t * 30);
      if (ground === 'wood')
        return (
          (Math.sin(TAU * 118 * tone * t) * 0.6 + Math.sin(TAU * 263 * tone * t) * 0.3) *
            Math.exp(-t * 26) +
          slow * Math.exp(-t * 60)
        );
      phase += (TAU * (380 + 900 * t * tone + 160 * Math.sin(t * 70))) / year.rate;
      return ((fast - slow) * 0.55 + Math.sin(phase) * 0.16 * Math.exp(-t * 7)) * fade;
    });
  };

  class Deck {
    readonly year: Year;
    readonly out = ctx.createGain();
    private pan = ctx.createStereoPanner();
    private hiss: AudioBuffer;
    private songs: AudioBuffer[];
    private feet = new Map<Ground, AudioBuffer[]>();
    private sources: AudioScheduledSourceNode[] = [];
    private wind: GainNode;
    private leaves: GainNode;
    private stream?: GainNode;
    private fall?: GainNode;
    private fallPan?: StereoPannerNode;
    private echo?: ConvolverNode;
    private next = 1.2;
    private turn = 0;

    constructor(readonly era: EraId) {
      const year = (this.year = years[era]);
      this.out.gain.value = 0;
      this.out.connect(this.pan).connect(master);
      this.hiss = make(year, era === '1998' ? 1.4 : 4, () => (Math.random() * 2 - 1) * 0.8);
      this.songs = year.birds.map(bird => song(year, bird));
      this.wind = this.blow('lowpass', year.water ? 420 : 640, 0.6);
      this.leaves = this.blow('bandpass', 2600, 0.7);
      if (year.insects) {
        const chirp = make(
          year,
          1.6,
          t => Math.sin(TAU * 4300 * t) * Math.max(0, Math.sin(TAU * 21 * t)) * Number(t < 0.9)
        );
        this.play(chirp, year.insects * 0.6, 0.4, true);
      }
      if (year.water) {
        this.stream = this.blow('bandpass', 900, 0.5);
        this.fallPan = ctx.createStereoPanner();
        this.fallPan.connect(this.out);
        this.fall = this.blow('lowpass', 1500, 0.2, this.fallPan);
        this.echo = ctx.createConvolver();
        const tail = ctx.createBuffer(2, ctx.sampleRate * 1.6, ctx.sampleRate);
        for (const side of [0, 1]) {
          const data = tail.getChannelData(side);
          let soft = 0;
          for (let i = 0; i < data.length; i++) {
            soft += (Math.random() * 2 - 1 - soft) * 0.4;
            data[i] = soft * (1 - i / data.length) ** 3;
          }
        }
        this.echo.buffer = tail;
        const back = ctx.createGain();
        back.gain.value = 0.35;
        this.echo.connect(back).connect(this.out);
      }
    }

    private blow(type: BiquadFilterType, hz: number, q: number, to: AudioNode = this.out) {
      const source = ctx.createBufferSource();
      source.buffer = this.hiss;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = Math.min(hz, this.year.rate / 2.2);
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(to);
      source.start(0, Math.random());
      this.sources.push(source);
      return gain;
    }
    play(buffer: AudioBuffer, loud: number, side = 0, loop = false, speed = 1, far = 0) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = loop;
      source.playbackRate.value = speed;
      const gain = ctx.createGain();
      gain.gain.value = loud;
      const pan = ctx.createStereoPanner();
      pan.pan.value = side;
      source.connect(gain).connect(pan).connect(this.out);
      if (this.echo && far) {
        const send = ctx.createGain();
        send.gain.value = far;
        pan.connect(send).connect(this.echo);
      }
      source.start();
      if (loop) this.sources.push(source);
    }
    step(ground: Ground, loud: number) {
      const kinds =
        this.feet.get(ground) ??
        Array.from({ length: this.year.water ? 5 : 2 }, () => foot(this.year, ground));
      this.feet.set(ground, kinds);
      this.play(
        kinds[this.turn++ % kinds.length],
        loud * (this.year.water ? 1.7 : 1.2),
        this.turn % 2 ? -0.12 : 0.12,
        false,
        this.year.loose ? 0.92 + Math.random() * 0.16 : 1
      );
    }
    /** Ten times a second. `share` is how much of the screen this year has, `side` where. */
    hear(world: World, time: number, share: number, side: number) {
      const { year } = this;
      const now = ctx.currentTime;
      const set = (param: AudioParam, to: number, slow = 0.12) =>
        param.setTargetAtTime(to, now, slow);
      set(this.out.gain, Math.sqrt(share), 0.05);
      set(this.pan.pan, side, 0.05);
      if (share < 0.02) return;
      // The same slow gusts that the grass feels, or close enough for an ear.
      const gust = year.loose
        ? 0.45 + 0.3 * Math.sin(time * 0.5 + Math.sin(time * 0.23) * 2) + 0.2 * Math.sin(time * 1.3)
        : 0.4 + 0.25 * Math.round(Math.sin(time * 0.7) * 2) * 0.5;
      const { eye, yaw } = world.player;
      const high = Math.min(1, Math.max(0, (eye[1] + 140) / 380));
      set(this.wind.gain, year.wind * (0.35 + gust * (0.5 + high)) * 0.55, 0.3);
      set(this.leaves.gain, year.leaves * gust * gust * 0.5, 0.25);
      const ear = (x: number, z: number) => {
        const [dx, dz] = [x - eye[0], z - eye[2]];
        const far = Math.hypot(dx, dz);
        return { far, side: ((dx * Math.cos(yaw) + dz * Math.sin(yaw)) / (far + 60)) * 0.85 };
      };
      if (this.stream && this.fall) {
        const edge = Math.max(0, river().edge(eye[0], eye[2]));
        const above = Math.max(0, eye[1] + 150) / 160;
        set(this.stream.gain, 0.24 / (1 + (edge / 70) ** 2 + above * above));
        const fall = ear(300, -737);
        set(this.fall.gain, 0.5 / (1 + (fall.far / 230) ** 2));
        set(this.fallPan!.pan, fall.side);
      }
      if (time < this.next || !this.songs.length || ctx.state !== 'running') return;
      this.next = time + year.every * (year.loose ? 0.35 + Math.random() * 1.5 : 1);
      const pick = year.loose
        ? Math.floor(Math.random() * this.songs.length)
        : this.turn % this.songs.length;
      if (!year.loose) return this.play(this.songs[pick], 0.24);
      const { trees } = world.engine.map;
      const tree = ear(...near(trees, eye));
      this.play(
        this.songs[pick],
        0.6 / (1 + (tree.far / 380) ** 1.5),
        tree.side,
        false,
        0.92 + Math.random() * 0.16,
        Math.min(1, tree.far / 700)
      );
    }
    stop() {
      for (const source of this.sources) source.stop();
      this.out.disconnect();
      this.pan.disconnect();
    }
  }
  /** Any tree, but rather a close one. */
  const near = (trees: { x: number; z: number }[], eye: Float32Array): [number, number] => {
    let best = trees[0];
    let least = Infinity;
    for (let i = 0; i < 4; i++) {
      const tree = trees[Math.floor(Math.random() * trees.length)];
      const far = Math.hypot(tree.x - eye[0], tree.z - eye[2]);
      if (far < least) [best, least] = [tree, far];
    }
    return [best.x, best.z];
  };

  const decks = new Map<EraId, Deck>();
  let last = 0;
  const plain = years['2026'];
  let thud: AudioBuffer | undefined;
  let flight: AudioBuffer | undefined;
  /** Eight parrots leave a tree: wings that get faster and further, and what they think of it. */
  const takeOff = () => {
    const birds = Array.from({ length: 8 }, () => ({
      from: Math.random() * 0.6,
      beat: 7.5 + Math.random() * 2.5,
      call: 0.15 + Math.random() * 1.5,
      pitch: 780 + Math.random() * 420,
    }));
    let soft = 0;
    return make({ ...plain, rate: 22050 }, 2.8, t => {
      const n = Math.random() * 2 - 1;
      soft += (n - soft) * 0.22;
      let wings = 0;
      let calls = 0;
      for (const { from, beat, call, pitch } of birds) {
        const up = t - from;
        if (up > 0) wings += Math.max(0, Math.sin(TAU * beat * up)) ** 3 * Math.exp(-up * 1.5);
        const u = (t - call) / 0.26;
        if (u <= 0 || u >= 1) continue;
        // A hoarse note that breaks downwards.
        const phase = pitch * (t - call) * (1.25 - 0.35 * u);
        const rasp = 0.55 + 0.45 * Math.sin(TAU * 74 * t);
        calls += ((phase % 1) * 2 - 1 + n * 0.35) * rasp * Math.sin(Math.PI * u) * (1 - t * 0.3);
      }
      return (soft * wings * 0.55 + calls * 0.13) * Math.min(1, (2.8 - t) * 3);
    });
  };

  return {
    get muted() {
      return muted;
    },
    toggle() {
      muted = !muted;
      try {
        sessionStorage.setItem('hush', muted ? '1' : '0');
      } catch {}
      wake();
      master.gain.setTargetAtTime(muted ? 0 : LOUD, ctx.currentTime, 0.05);
    },
    fadeIn: () => master.gain.setTargetAtTime(muted ? 0 : LOUD, ctx.currentTime, 0.5),
    hear(world: World, time: number, [left, right, seam]: readonly [EraId, EraId, number]) {
      if (time - last < 0.1 && time >= last) return;
      last = time;
      if (muted && !decks.size) return;
      const same = left === right;
      for (const era of same ? [left] : [left, right])
        if (!decks.has(era)) decks.set(era, new Deck(era));
      for (const [era, deck] of decks)
        if (era === left) deck.hear(world, time, same ? 1 : seam, same ? 0 : (seam - 1) * 0.9);
        else if (era === right) deck.hear(world, time, 1 - seam, seam * 0.9);
        else if (deck.out.gain.value > 0.01) deck.hear(world, time, 0, 0);
        else {
          deck.stop();
          decks.delete(era);
        }
    },
    step(ground: Ground, loud: number) {
      if (ctx.state === 'running')
        for (const deck of decks.values()) if (deck.out.gain.value > 0.05) deck.step(ground, loud);
    },
    /** A foot against a computer. */
    kick() {
      if (ctx.state !== 'running') return;
      thud ??= make(plain, 0.35, t => {
        const n = Math.random() * 2 - 1;
        const rattle = n * Math.max(0, Math.sin(TAU * 31 * t)) * Math.exp(-t * 13) * 0.35;
        return Math.sin(TAU * (120 - 130 * t) * t) * Math.exp(-t * 20) + rattle;
      });
      decks
        .values()
        .next()
        .value?.play(thud, 0.8, 0, false, 0.9 + Math.random() * 0.2);
    },
    /** Heard from where `player` stands, and only where there are parrots. */
    parrots({ eye, yaw }: World['player'], { x, z }: { x: number; z: number }) {
      const deck = decks.get('2026');
      if (!deck || ctx.state !== 'running') return;
      const [dx, dz] = [x - eye[0], z - eye[2]];
      const far = Math.hypot(dx, dz) || 1;
      const side = (dx * Math.cos(yaw) + dz * Math.sin(yaw)) / far;
      flight ??= takeOff();
      deck.play(flight, 0.55 / (1 + far / 300), side * 0.8, false, 0.95 + Math.random() * 0.1, 0.5);
    },
    ding() {
      const bell = make(
        plain,
        1.6,
        t => (Math.sin(TAU * 880 * t) + 0.5 * Math.sin(TAU * 1320 * t)) * Math.exp(-t * 3.2) * 0.4
      );
      decks.values().next().value?.play(bell, 0.4);
    },
  };
}
