/**
 * Everything you hear, made on the spot. Wind, crickets, feet in sand, three people
 * who mumble, and a tune they carry between them: every hostage who follows you brings
 * an instrument, and it stops dead when you do.
 */
const TEMPO = 112;
/** An eighth note, in seconds. */
const EIGHTH = 60 / TEMPO / 2;
export const BEAT = EIGHTH * 2;

const note = (n: number) => 440 * 2 ** ((n - 69) / 12);
const [Am, Dm, E, F] = [
  [45, 40, 57, 60, 64],
  [50, 45, 57, 62, 65],
  [40, 47, 56, 59, 64],
  [41, 48, 57, 60, 65],
];
const chords = [Am, Am, Dm, E, Am, F, E, Am];
/** Note and length in eighths. 0 is a breath. */
const tune = [
  [69, 2], [72, 2], [76, 3], [74, 1],
  [72, 2], [71, 1], [69, 1], [64, 4],
  [65, 2], [69, 2], [74, 3], [72, 1],
  [71, 2], [68, 1], [71, 1], [64, 4],
  [69, 1], [0, 1], [69, 1], [0, 1], [72, 2], [76, 2],
  [77, 3], [76, 1], [74, 2], [72, 2],
  [71, 1], [72, 1], [74, 1], [71, 1], [68, 2], [64, 2],
  [69, 3], [0, 5],
]; // prettier-ignore
const melody = new Map<number, [number, number]>();
let filled = 0;
for (const [pitch, length] of tune) {
  if (pitch) melody.set(filled, [pitch, length]);
  filled += length;
}
const SONG = chords.length * 8;

export type Sound = ReturnType<typeof createSound>;

export function createSound(signal: AbortSignal) {
  let audio: AudioContext | undefined;
  let out: GainNode;
  let noise: AudioBuffer;
  let parts: GainNode[] = [];
  let band: GainNode;
  let fire: GainNode;
  let wind: GainNode;
  let muted = false;
  let step = 0;
  let due = 0;
  let playing = 0;
  let nextChirp = 0;

  /** Someone who leaves at once closes the sound before it has begun. */
  const gone = () => {};

  /** Browsers only allow sound after a touch or a key. */
  const wake = () => {
    if (audio) {
      if (audio.state === 'suspended' && !document.hidden) audio.resume().catch(gone);
      return;
    }
    audio = new AudioContext();
    const soft = new DynamicsCompressorNode(audio, { threshold: -18, ratio: 5 });
    out = new GainNode(audio, { gain: muted ? 0 : 0.7 });
    out.connect(soft).connect(audio.destination);
    noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const hiss = (low: number, q: number, type: BiquadFilterType) => {
      const source = new AudioBufferSourceNode(audio!, { buffer: noise, loop: true });
      const filter = new BiquadFilterNode(audio!, { type, frequency: low, Q: q });
      const gain = new GainNode(audio!, { gain: 0 });
      source.connect(filter).connect(gain).connect(out);
      source.start(0, Math.random());
      return { filter, gain };
    };
    const air = hiss(320, 0.7, 'bandpass');
    wind = air.gain;
    const sway = new OscillatorNode(audio, { frequency: 0.07 });
    sway.connect(new GainNode(audio, { gain: 130 })).connect(air.filter.frequency);
    sway.start();
    wind.gain.setTargetAtTime(0.085, audio.currentTime, 1.5);
    fire = hiss(900, 0.5, 'bandpass').gain;

    band = new GainNode(audio, { gain: 0 });
    band.connect(out);
    parts = [0, 1, 2].map(() => {
      const part = new GainNode(audio!, { gain: 0 });
      part.connect(band);
      return part;
    });
  };
  const listen = { signal, capture: true } as const;
  for (const kind of ['pointerdown', 'pointerup', 'keydown', 'touchend'] as const)
    addEventListener(kind, wake, listen);
  if (navigator.userActivation?.isActive) wake();
  document.addEventListener(
    'visibilitychange',
    () => void (document.hidden ? audio?.suspend() : audio?.resume())?.catch(gone),
    { signal }
  );
  signal.addEventListener('abort', () => void audio?.close().catch(gone));

  const pan = (side: number) => {
    const node = new StereoPannerNode(audio!, { pan: Math.max(-1, Math.min(1, side)) });
    node.connect(out);
    return node;
  };
  /** A burst of filtered noise: steps, thuds, shakers. */
  const puff = (
    to: AudioNode,
    at: number,
    frequency: number,
    length: number,
    loud: number,
    type: BiquadFilterType = 'bandpass'
  ) => {
    const source = new AudioBufferSourceNode(audio!, { buffer: noise });
    const filter = new BiquadFilterNode(audio!, { type, frequency, Q: 0.8 });
    const gain = new GainNode(audio!, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(gain).connect(to);
    source.start(at, Math.random() * 1.5, length + 0.05);
  };
  const tone = (
    to: AudioNode,
    at: number,
    pitch: number,
    length: number,
    loud: number,
    type: OscillatorType,
    vibrato = 0
  ) => {
    const voice = new OscillatorNode(audio!, { type, frequency: note(pitch) });
    const gain = new GainNode(audio!, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud, at + (vibrato ? 0.05 : 0.012));
    gain.gain.setValueAtTime(loud, at + length * 0.6);
    gain.gain.linearRampToValueAtTime(0, at + length);
    if (vibrato) {
      const shake = new OscillatorNode(audio!, { frequency: 5.6 });
      shake.connect(new GainNode(audio!, { gain: vibrato })).connect(voice.frequency);
      shake.start(at);
      shake.stop(at + length);
      voice.frequency.setValueAtTime(note(pitch) * 0.95, at);
      voice.frequency.exponentialRampToValueAtTime(note(pitch), at + 0.06);
    }
    voice.connect(gain).connect(to);
    voice.start(at);
    voice.stop(at + length + 0.02);
  };

  const play = (at: number, i: number) => {
    const chord = chords[Math.floor(i / 8) % chords.length];
    const on = i % 8;
    // The first hostage is the tuba, the second the shaker and the block, the third whistles.
    if (on % 4 === 0) {
      tone(parts[0], at, chord[on ? 1 : 0], EIGHTH * 1.3, 0.34, 'triangle');
      tone(parts[0], at, chord[on ? 1 : 0] + 12, EIGHTH * 0.9, 0.05, 'sawtooth');
    }
    if (on % 4 === 2)
      for (const n of chord.slice(2)) tone(parts[0], at, n, EIGHTH * 0.5, 0.055, 'square');
    puff(parts[1], at, 6200, on % 2 ? 0.05 : 0.09, on % 2 ? 0.1 : 0.17, 'highpass');
    if (on === 3 || on === 6 || on === 7)
      tone(parts[1], at, on === 6 ? 84 : 79, 0.07, 0.16, 'sine');
    const sung = melody.get(i);
    if (sung) tone(parts[2], at, sung[0] + 12, sung[1] * EIGHTH * 0.92, 0.12, 'sine', 9);
  };

  /** How near something is and on which side. The director fills it in. */
  let where: (x: number, z: number) => { loud: number; side: number } = () => ({
    loud: 0,
    side: 0,
  });

  return {
    /** Lets the ears follow the camera. */
    listen(ears: typeof where) {
      where = ears;
    },
    where: (x: number, z: number) => where(x, z),
    get muted() {
      return muted;
    },
    set muted(value: boolean) {
      muted = value;
      if (audio) out.gain.setTargetAtTime(value ? 0 : 0.7, audio.currentTime, 0.03);
    },
    /**
     * Once a frame. `players` says who carries the tune, `quiet` stops it, `heat` is how
     * near a fire is and `roof` is 1 inside the bunker.
     */
    update(players: readonly boolean[], quiet: boolean, heat: number, roof: number) {
      if (!audio || audio.state !== 'running') return;
      const now = audio.currentTime;
      wind.gain.setTargetAtTime(roof ? 0.02 : 0.085, now, 0.4);
      fire.gain.setTargetAtTime(heat * (0.05 + Math.random() * 0.12), now, 0.03);
      let count = 0;
      for (let i = 0; i < parts.length; i++) {
        count += Number(players[i]);
        parts[i].gain.setTargetAtTime(Number(players[i]), now, 0.05);
      }
      band.gain.setTargetAtTime(count && !quiet ? 0.5 : 0, now, quiet ? 0.015 : 0.1);
      if (count && !quiet) {
        // They start again from the top of the phrase, as if nothing happened.
        if (!playing) [step, due] = [0, now + 0.12];
        playing = 1;
        if (due < now) due = now + 0.05;
        while (due < now + 0.14) {
          play(due + (step % 2 ? EIGHTH * 0.16 : 0), step % SONG);
          step++;
          due += EIGHTH;
        }
      } else playing = 0;
      if (now > nextChirp) {
        const side = Math.random() * 2 - 1;
        const high = 100 + Math.random() * 3;
        const far = pan(side);
        if (!roof)
          for (let i = 0; i < 4; i++)
            tone(far, now + i * 0.055, high, 0.04, quiet ? 0.035 : 0.012, 'sine');
        nextChirp = now + (quiet ? 0.7 : 1.4) + Math.random() * 2;
      }
    },
    /** Beats since the tune began, for dancing. Undefined without sound. */
    get beat() {
      return audio?.state === 'running' && playing
        ? (step - (due - audio.currentTime) / EIGHTH) / 2
        : undefined;
    },
    foot(loud: number, side: number, hard: boolean) {
      if (!audio || loud < 0.02) return;
      const to = pan(side);
      const at = audio.currentTime;
      puff(to, at, hard ? 1500 : 620, hard ? 0.07 : 0.13, loud * (hard ? 0.35 : 0.5));
      if (hard) puff(to, at, 180, 0.06, loud * 0.5, 'lowpass');
    },
    bump(loud: number, side: number) {
      if (!audio || loud < 0.02) return;
      const to = pan(side);
      puff(to, audio.currentTime, 140, 0.16, loud * 1.4, 'lowpass');
      tone(to, audio.currentTime, 38, 0.1, loud * 0.4, 'sine');
    },
    /** Three men leave a doorway. Or a zucchini turns out to fit. */
    pop(loud: number, side: number) {
      if (!audio || loud < 0.02) return;
      const to = pan(side);
      const now = audio.currentTime;
      const cork = new OscillatorNode(audio, { frequency: 240 });
      const gain = new GainNode(audio, { gain: loud * 0.5 });
      cork.frequency.exponentialRampToValueAtTime(980, now + 0.07);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      cork.connect(gain).connect(to);
      cork.start(now);
      cork.stop(now + 0.13);
      puff(to, now, 1200, 0.08, loud * 0.4);
    },
    /** Something soft slides down something hard. */
    slide(loud: number, side: number) {
      if (!audio || loud < 0.02) return;
      const to = pan(side);
      const now = audio.currentTime;
      const squeak = new OscillatorNode(audio, { type: 'triangle', frequency: 1150 });
      const gain = new GainNode(audio, { gain: loud * 0.14 });
      squeak.frequency.exponentialRampToValueAtTime(260, now + 0.55);
      gain.gain.linearRampToValueAtTime(0, now + 0.6);
      squeak.connect(gain).connect(to);
      squeak.start(now);
      squeak.stop(now + 0.62);
    },
    /** A few syllables through a small mouth. Never a word. */
    mumble(who: number, loud: number, side: number, mood: 'hello' | 'hm' | 'oh' = 'hm') {
      if (!audio || loud < 0.03) return;
      const to = pan(side);
      const base = [96, 158, 122][who];
      let at = audio.currentTime + 0.02;
      const count = mood === 'hello' ? 4 : mood === 'oh' ? 1 : 2;
      for (let i = 0; i < count; i++) {
        const length = 0.09 + Math.random() * 0.1 + (mood === 'oh' ? 0.12 : 0);
        const from =
          base * (0.94 + Math.random() * 0.28) * (mood === 'hello' ? 1.15 + i * 0.05 : 1);
        const voice = new OscillatorNode(audio, { type: 'sawtooth', frequency: from });
        voice.frequency.linearRampToValueAtTime(
          from * (mood === 'oh' ? 0.7 : 0.9 + Math.random() * 0.3),
          at + length
        );
        const gain = new GainNode(audio, { gain: 0 });
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(loud, at + 0.025);
        gain.gain.linearRampToValueAtTime(0, at + length);
        const vowel = Math.floor(Math.random() * 3);
        for (const [formant, q] of [
          [[420, 620, 500][vowel], 6],
          [[900, 1150, 1750][vowel], 8],
        ]) {
          const mouth = new BiquadFilterNode(audio, { type: 'bandpass', frequency: formant, Q: q });
          voice.connect(mouth).connect(gain);
        }
        gain.connect(to);
        voice.start(at);
        voice.stop(at + length + 0.02);
        at += length + 0.02 + Math.random() * 0.05;
      }
    },
    /** Somebody is saved, or everybody is. */
    chime(all: boolean) {
      if (!audio) return;
      const now = audio.currentTime + 0.03;
      const notes = all ? [57, 64, 69, 73, 76, 81] : [69, 76];
      notes.forEach((n, i) =>
        tone(out, now + i * 0.085, n, all ? 1.4 - i * 0.1 : 0.5, 0.09, 'triangle')
      );
    },
  };
}
