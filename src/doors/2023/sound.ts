/** Everything you hear on the line, made here. Nothing is a recording. */

const ROWS = [697, 770, 852, 941];
const COLUMNS = [1209, 1336, 1477];
export const KEYS = '123456789*0#';

export interface Beat {
  at: number;
  /** 0 for the quiet ones, 1 for the ones you nod on. */
  weight: number;
  /** What a caption writer would call it. */
  name?: string;
}

const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);

export function wire(context: BaseAudioContext) {
  const master = new GainNode(context, { gain: 0.8 });
  const squash = new DynamicsCompressorNode(context, { threshold: -16, ratio: 5, release: 0.15 });
  master.connect(squash).connect(context.destination);

  // What a phone line lets through. The drop opens both ends.
  const floor = new BiquadFilterNode(context, { type: 'highpass', frequency: 320, Q: 0.6 });
  const roof = new BiquadFilterNode(context, { type: 'lowpass', frequency: 3300, Q: 0.6 });
  const line = new GainNode(context, { gain: 1 });
  line.connect(floor).connect(roof).connect(master);

  const noise = new AudioBuffer({ length: context.sampleRate * 2, sampleRate: context.sampleRate });
  const grain = noise.getChannelData(0);
  for (let i = 0; i < grain.length; i++) grain[i] = Math.random() * 2 - 1;

  const now = () => context.currentTime + 0.01;

  /** A gain that rises fast, then falls to nothing. */
  function pluck(at: number, peak: number, fall: number, rise = 0.003, out: AudioNode = line) {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + rise);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + rise + fall);
    gain.connect(out);
    return gain;
  }
  /** A gain that is simply on for a while, without clicking at the ends. */
  function hold(at: number, peak: number, length: number, out: AudioNode = line) {
    const gain = new GainNode(context, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + 0.006);
    gain.gain.setValueAtTime(peak, at + length - 0.006);
    gain.gain.linearRampToValueAtTime(0, at + length);
    gain.connect(out);
    return gain;
  }
  function tone(
    out: AudioNode,
    frequency: number,
    at: number,
    length: number,
    type: OscillatorType = 'sine'
  ) {
    const osc = new OscillatorNode(context, { frequency, type });
    osc.connect(out);
    osc.start(at);
    osc.stop(at + length);
    return osc;
  }
  function rush(
    out: AudioNode,
    at: number,
    length: number,
    type: BiquadFilterType,
    frequency: number,
    Q = 0.7
  ) {
    const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
    const filter = new BiquadFilterNode(context, { type, frequency, Q });
    source.connect(filter).connect(out);
    source.start(at, Math.random());
    source.stop(at + length);
    return filter;
  }

  /** Two little bells and a hammer between them, twice. */
  function ring(at = now()) {
    const bells = new GainNode(context, { gain: 1.5 });
    bells.connect(roof);
    for (const start of [0, 0.62])
      for (let i = 0; i < 9; i++) {
        const strike = at + start + i * 0.048;
        const root = i % 2 ? 1568 : 1318.5;
        const swell = 0.6 + 0.4 * Math.sin((i / 8) * Math.PI);
        for (const [ratio, peak, fall] of [
          [1, 0.13, 0.34],
          [2.76, 0.05, 0.16],
          [5.4, 0.02, 0.07],
        ])
          tone(pluck(strike, peak * swell, fall, 0.001, bells), root * ratio, strike, fall + 0.01);
      }
  }
  function touch(key: string) {
    const i = KEYS.indexOf(key);
    const at = now();
    const gain = hold(at, 0.09, 0.15);
    tone(gain, ROWS[Math.floor(i / 3)], at, 0.15);
    tone(gain, COLUMNS[i % 3], at, 0.15);
  }
  function lift() {
    const at = now();
    rush(pluck(at, 0.35, 0.05), at, 0.08, 'bandpass', 1400);
    const thump = tone(pluck(at + 0.05, 0.5, 0.12, 0.002, master), 170, at + 0.05, 0.15);
    thump.frequency.exponentialRampToValueAtTime(60, at + 0.17);
    rush(pluck(at + 0.09, 0.2, 0.04), at + 0.09, 0.06, 'bandpass', 2600);
  }
  /** What a slice of zucchini says when it moves. */
  function pop(note = 60, at = now()) {
    const osc = tone(pluck(at, 0.22, 0.09, 0.002, master), hertz(note), at, 0.12);
    osc.frequency.setValueAtTime(hertz(note) * 0.6, at);
    osc.frequency.exponentialRampToValueAtTime(hertz(note) * 1.5, at + 0.05);
  }
  const bleep = (length: number) => tone(hold(now(), 0.12, length), 1000, now(), length);
  const beep = () => tone(hold(now(), 0.12, 0.45), 880, now(), 0.45);
  /** The three notes every phone network plays before bad news. */
  function sorry() {
    [985.2, 1428.5, 1776.7].forEach((frequency, i) => {
      const at = now() + i * 0.33;
      tone(hold(at, 0.1, 0.31), frequency, at, 0.31);
    });
  }
  /** The other end ringing, as you hear it from this end. */
  function ringing(at = now()) {
    const gain = hold(at, 0.06, 1.1);
    tone(gain, 440, at, 1.1);
    tone(gain, 480, at, 1.1);
  }
  /** Two computers in 1998 agreeing on a speed. Returns how long they take. */
  function modem(at = now()) {
    const loud = 0.075;
    tone(hold(at, loud, 0.3), 1375, at, 0.3);
    const answer = tone(hold(at + 0.4, loud, 0.75), 2100, at + 0.4, 0.75);
    answer.frequency.setValueAtTime(2088, at + 0.75);
    for (let i = 0; i < 26; i++) {
      const bit = at + 1.2 + i * 0.024;
      tone(hold(bit, loud * 0.8, 0.024), (i * 7) % 5 > 2 ? 1180 : 980, bit, 0.024);
      tone(hold(bit, loud * 0.5, 0.024), (i * 3) % 4 > 1 ? 1850 : 1650, bit, 0.024);
    }
    for (const [start, low, high] of [
      [1.85, 600, 3000],
      [2.12, 1200, 2400],
    ])
      for (const frequency of [low, high])
        tone(hold(at + start, loud * 0.7, 0.24), frequency, at + start, 0.24);
    const bong = tone(pluck(at + 2.42, 0.3, 0.3), 420, at + 2.42, 0.32, 'triangle');
    bong.frequency.exponentialRampToValueAtTime(290, at + 2.7);
    const again = tone(pluck(at + 2.68, 0.3, 0.3), 420, at + 2.68, 0.32, 'triangle');
    again.frequency.exponentialRampToValueAtTime(290, at + 2.96);
    const hash = rush(hold(at + 2.98, 0.13, 1.25), at + 2.98, 1.25, 'bandpass', 1700, 0.5);
    hash.frequency.setValueAtTime(1100, at + 3.3);
    hash.frequency.setValueAtTime(2300, at + 3.42);
    hash.frequency.setValueAtTime(1700, at + 3.56);
    tone(hold(at + 2.98, 0.03, 0.55), 1800, at + 2.98, 0.55, 'square');
    return 4.3;
  }

  const hiss = new GainNode(context, { gain: 0 });
  hiss.connect(line);
  {
    const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
    source.connect(hiss);
    source.start();
  }
  const open = (on: boolean) => hiss.gain.setTargetAtTime(on ? 0.006 : 0, now(), 0.05);

  const mute = (on: boolean) =>
    master.gain.setTargetAtTime(on ? 0 : 0.8, context.currentTime, 0.015);

  return {
    context,
    master,
    line,
    floor,
    roof,
    pluck,
    hold,
    tone,
    rush,
    ring,
    touch,
    lift,
    pop,
    bleep,
    beep,
    sorry,
    ringing,
    modem,
    open,
    mute,
  };
}
export type Sound = ReturnType<typeof wire>;

/** A bar of hold music: chord, bass note, and eighth notes of tune (0 rests, 1 holds). */
const BARS: [chord: number[], root: number, tune: number[]][] = [
  [[57, 60, 64, 67], 41, [72, 1, 1, 76, 1, 74, 72, 1]],
  [[57, 60, 65, 64], 38, [69, 1, 1, 1, 0, 67, 69, 72]],
  [[58, 62, 65, 69], 43, [70, 1, 1, 74, 1, 72, 70, 1]],
  [[58, 62, 64, 69], 36, [69, 1, 67, 1, 1, 1, 0, 0]],
  [[60, 64, 67, 71], 45, [76, 1, 1, 79, 1, 77, 76, 1]],
  [[60, 66, 69, 64], 38, [74, 1, 1, 1, 0, 72, 74, 76]],
  [[58, 62, 65, 69], 43, [77, 1, 76, 74, 1, 72, 70, 1]],
  [[58, 64, 67, 62], 36, [72, 1, 1, 1, 67, 1, 1, 0]],
];
/** The polite part goes through a phone line, which eats most of it. */
const LOUNGE = 1.3;
const CLAVE = [0, 3, 6, 10, 13];
/** Two bars of sixteenths. Lower case is a ghost note. */
const BREAK = 'K-K-S--s-sKKS--sK-K-S--s-sK---Ss';
/** What each pressed key adds to the bossa nova, and the bar it then keeps playing. */
export const PLAYERS = [
  ['shaker', 'x-xxx-xxx-xxx-xx'],
  ['bongo', 'x--x--xx---x-xx-'],
  ['cowbell', '--x---x-x---x-x-'],
  ['clap', '----x--x----x---'],
  ['whistle', '------------x---'],
  ['big drum', 'x---x---x---x---'],
  ['bigger drum', 'x--x--x-x--x--xx'],
  ['everything', 'xxxxxxxxxxxxxxxx'],
] as const;
/** Beats a minute: as it starts, more for every key, and after the drop. */
const POLITE = 116;
const EAGER = 6;
const JUNGLE = 172;

/**
 * The hold music. It is a polite bossa nova until `drop`, which lets the whole
 * song through the wire at twice the speed.
 */
export function music(sound: Sound, onBeat: (beat: Beat) => void) {
  const { context, line, floor, roof, pluck, hold, tone, rush } = sound;
  const out = new GainNode(context, { gain: 0 });
  out.connect(line);
  const low = new GainNode(context, { gain: 0 });
  low.connect(sound.master);
  let step = 0;
  let next = 0;
  let fast = false;
  let timer = 0;
  let level = 0;

  function electricPiano(note: number, at: number, peak: number, length: number) {
    const frequency = hertz(note);
    const gain = pluck(at, peak, length, 0.004, out);
    const carrier = tone(gain, frequency, at, length);
    const bend = pluck(at, frequency * 1.6, length * 0.35, 0.002, out);
    bend.disconnect();
    bend.connect(carrier.frequency);
    tone(bend, frequency * 2, at, length);
  }
  function flute(note: number, at: number, length: number) {
    const gain = hold(at, 0.05, length, out);
    const osc = tone(gain, hertz(note), at, length, 'triangle');
    const sway = new GainNode(context, { gain: hertz(note) * 0.006 });
    tone(sway, 5.4, at + 0.12, Math.max(0.05, length - 0.12));
    sway.connect(osc.frequency);
    rush(hold(at, 0.012, Math.min(length, 0.08), out), at, 0.08, 'bandpass', 2400);
  }

  const players: ((at: number, loud: number) => void)[] = [
    (at, loud) => rush(pluck(at, 0.09 * loud, 0.045, 0.01, out), at, 0.07, 'highpass', 6000),
    (at, loud) => {
      const skin = tone(pluck(at, 0.2 * loud, 0.11, 0.001, out), 430, at, 0.13);
      skin.frequency.setValueAtTime(step % 4 === 3 ? 620 : 430, at);
    },
    (at, loud) => {
      const bell = pluck(at, 0.055 * loud, 0.13, 0.001, out);
      tone(bell, 562, at, 0.15, 'square');
      tone(bell, 845, at, 0.15, 'square');
    },
    (at, loud) => {
      for (const late of [0, 0.011, 0.023])
        rush(pluck(at + late, 0.24 * loud, 0.07, 0.001, out), at + late, 0.09, 'bandpass', 1500);
    },
    (at, loud) => {
      const pea = tone(hold(at, 0.026 * loud, 0.34, out), 2350, at, 0.34);
      const roll = new GainNode(context, { gain: 190 });
      tone(roll, 34, at, 0.34);
      roll.connect(pea.frequency);
    },
    (at, loud) => {
      const drum = tone(pluck(at, 0.5 * loud, 0.2, 0.001, low), 120, at, 0.24);
      drum.frequency.exponentialRampToValueAtTime(52, at + 0.1);
    },
    (at, loud) => {
      const drum = tone(pluck(at, 0.5 * loud, 0.3, 0.001, low), 88, at, 0.34, 'triangle');
      drum.frequency.exponentialRampToValueAtTime(38, at + 0.14);
      rush(pluck(at, 0.16 * loud, 0.09, 0.001, low), at, 0.1, 'highpass', 1400);
    },
    (at, loud) => {
      rush(pluck(at, 0.34 * loud, 0.5, 0.001, low), at, 0.5, 'highpass', 3500);
      rush(pluck(at, 0.3 * loud, 0.12, 0.001, low), at, 0.14, 'bandpass', 900);
    },
  ];

  function lounge(at: number, sixteenth: number) {
    const [chord, root, tune] = BARS[Math.floor(step / 16) % BARS.length];
    const s = step % 16;
    if (CLAVE.includes(s)) for (const note of chord) electricPiano(note, at, 0.075, 0.7);
    if (s === 0 || s === 8) tone(pluck(at, 0.26, 0.5, 0.008, out), hertz(root + 12), at, 0.55);
    if (s === 6 || s === 14) tone(pluck(at, 0.2, 0.25, 0.008, out), hertz(root + 19), at, 0.3);
    if (s % 2 === 0)
      rush(pluck(at, s % 4 === 2 ? 0.05 : 0.025, 0.05, 0.012, out), at, 0.07, 'highpass', 5000);
    if (s === 4 || s === 12) tone(pluck(at, 0.05, 0.03, 0.001, out), 1700, at, 0.04, 'triangle');
    if (s % 2 === 0) {
      const eighth = s / 2;
      const note = tune[eighth];
      if (note > 1) {
        let beats = 1;
        while (tune[eighth + beats] === 1) beats++;
        flute(note, at, beats * 2 * sixteenth * 0.94);
      }
    }
    for (let i = 0; i < level; i++) if (PLAYERS[i][1][s] === 'x') players[i](at, 0.7);
    if (s % 4 === 0) onBeat({ at, weight: s % 8 === 0 ? 0.5 : 0.25 });
  }
  function jungle(at: number, sixteenth: number) {
    // The tune keeps its own tempo: the drums run at double time underneath it.
    const [chord, root] = BARS[Math.floor(step / 32) % BARS.length];
    const s = step % 32;
    const hit = BREAK[s];
    if (hit === 'K') {
      const kick = tone(pluck(at, 0.85, 0.2, 0.001, low), 155, at, 0.22);
      kick.frequency.exponentialRampToValueAtTime(46, at + 0.09);
      rush(pluck(at, 0.2, 0.012, 0.001, low), at, 0.02, 'highpass', 1500);
    }
    if (hit === 'S' || hit === 's') {
      const peak = hit === 'S' ? 0.6 : 0.16;
      rush(pluck(at, peak, 0.13, 0.001, low), at, 0.15, 'highpass', 1300);
      tone(pluck(at, peak * 0.9, 0.08, 0.001, low), 215, at, 0.1, 'triangle');
    }
    if (s % 2 === 0)
      rush(pluck(at, 0.17, s % 8 === 4 ? 0.12 : 0.035, 0.001, low), at, 0.14, 'highpass', 7500);
    if ([0, 6, 12, 22].includes(s)) {
      const length = (s === 12 ? 9 : 5) * sixteenth;
      const sub = hold(at, 0.17, length, low);
      const osc = tone(sub, hertz(s === 22 ? root + 7 : root), at, length);
      if (s === 12) osc.frequency.setTargetAtTime(hertz(root - 5), at + length * 0.55, 0.06);
      tone(hold(at, 0.028, length, low), hertz(root) * 2.01, at, length, 'sawtooth');
    }
    if (s === 0)
      for (const note of chord) {
        const pad = hold(at, 0.016, 32 * sixteenth, low);
        tone(pad, hertz(note + 12) * 1.003, at, 32 * sixteenth, 'triangle');
        tone(pad, hertz(note + 12) * 0.997, at, 32 * sixteenth, 'triangle');
      }
    if (s === 3 || s === 14 || s === 27)
      for (const note of chord) electricPiano(note + 12, at, 0.1, 0.4);
    if (hit === 'K' || hit === 'S') onBeat({ at, weight: 1, name: hit === 'K' ? 'boom' : 'ka' });
  }

  function fill() {
    const sixteenth = 60 / (fast ? JUNGLE : POLITE + level * EAGER) / 4;
    while (next < context.currentTime + 0.25) {
      (fast ? jungle : lounge)(next, sixteenth);
      next += sixteenth;
      step++;
    }
  }
  return {
    get playing() {
      return timer > 0;
    },
    get dropped() {
      return fast;
    },
    /** How much quicker it goes than when it started. */
    get pace() {
      return 1 + (level * EAGER) / POLITE;
    },
    /** One more player, who can't wait for the bar to come round. Returns how many there are. */
    improve() {
      if (fast || level === players.length) return level;
      players[level++](context.currentTime + 0.005, 1.6);
      if (level === 6) low.gain.setTargetAtTime(0.5, context.currentTime, 0.02);
      return level;
    },
    fill,
    start() {
      if (timer) return;
      step = level = 0;
      next = context.currentTime + 0.1;
      out.gain.setTargetAtTime(LOUNGE, context.currentTime, 0.05);
      timer = window.setInterval(fill, 60);
      fill();
    },
    /** Under the voice. */
    duck(on: boolean) {
      if (timer) out.gain.setTargetAtTime(on ? LOUNGE / 3 : LOUNGE, context.currentTime, 0.12);
      if (timer && fast) low.gain.setTargetAtTime(on ? 0.35 : 0.72, context.currentTime, 0.12);
    },
    /** All of it stops. Then, `silence` seconds later, the other song. */
    drop(silence: number) {
      this.start();
      if (fast) return;
      fast = true;
      const at = context.currentTime + silence;
      for (const { gain } of [out, low]) {
        gain.cancelScheduledValues(0);
        gain.setTargetAtTime(0, context.currentTime, 0.008);
      }
      floor.frequency.setTargetAtTime(20, at, 0.05);
      roof.frequency.setTargetAtTime(18000, at, 0.05);
      out.gain.setValueAtTime(1, at);
      low.gain.setValueAtTime(0.72, at);
      step = 0;
      next = at;
    },
    stop() {
      clearInterval(timer);
      timer = 0;
      fast = false;
      const at = context.currentTime;
      for (const { gain } of [out, low]) {
        gain.cancelScheduledValues(0);
        gain.setTargetAtTime(0, at, 0.04);
      }
      floor.frequency.cancelScheduledValues(0);
      roof.frequency.cancelScheduledValues(0);
      floor.frequency.setTargetAtTime(320, at, 0.05);
      roof.frequency.setTargetAtTime(3300, at, 0.05);
    },
  };
}
export type Music = ReturnType<typeof music>;
