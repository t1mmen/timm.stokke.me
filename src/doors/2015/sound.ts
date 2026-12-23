/** A dial that clicks, a chord that grows a note per step, wind, and one big thump. */
import { keepAwake, whiteNoise } from '../../lib/sound';

const NOTES = [73.42, 110, 146.83, 185, 220, 277.18, 329.63, 369.99, 440, 493.88, 659.26];

export function tune(signal: AbortSignal) {
  const context = new AudioContext();
  const master = context.createGain();
  const squash = context.createDynamicsCompressor();
  master.gain.value = 0.5;
  master.connect(squash).connect(context.destination);

  const hiss = whiteNoise(context);
  const noise = (type: BiquadFilterType, pitch: number, q: number) => {
    const source = context.createBufferSource();
    source.buffer = hiss;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = pitch;
    filter.Q.value = q;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    return { filter, gain };
  };
  const wind = noise('bandpass', 300, 0.8);
  const rush = noise('bandpass', 500, 1.4);

  const pad = context.createBiquadFilter();
  pad.type = 'lowpass';
  pad.frequency.value = 900;
  pad.connect(master);
  const voices = NOTES.map((pitch, i) => {
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(pad);
    for (const cents of [-5, 6]) {
      const voice = context.createOscillator();
      voice.type = i < 3 ? 'triangle' : 'sine';
      voice.frequency.value = pitch;
      voice.detune.value = cents;
      voice.connect(gain);
      voice.start();
    }
    return gain.gain;
  });

  keepAwake(context, signal, { out: master, fade: 0.05, after: 300 });

  const blip = (pitch: number, to: number, seconds: number, loud: number) => {
    const now = context.currentTime;
    const voice = context.createOscillator();
    const gain = context.createGain();
    voice.frequency.setValueAtTime(pitch, now);
    voice.frequency.exponentialRampToValueAtTime(to, now + seconds);
    gain.gain.setValueAtTime(loud, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    voice.connect(gain).connect(master);
    voice.start();
    voice.stop(now + seconds);
  };
  const sweep = (from: number, to: number, seconds: number, loud: number) => {
    const now = context.currentTime;
    const { filter, gain } = rush;
    filter.frequency.cancelScheduledValues(now);
    filter.frequency.setValueAtTime(from, now);
    filter.frequency.exponentialRampToValueAtTime(to, now + seconds);
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(loud, now + seconds * 0.3);
    gain.gain.linearRampToValueAtTime(0, now + seconds);
  };

  return {
    turnTo(level: number) {
      const now = context.currentTime;
      blip(1500 + level * 90, 700, 0.035, 0.16);
      if (level) sweep(240 + level * 50, 700 + level * 130, 0.5, 0.05 + level * 0.008);
      voices.forEach((voice, i) =>
        voice.setTargetAtTime(i < level ? 0.05 / (1 + i * 0.12) : 0, now, 0.5)
      );
      pad.frequency.setTargetAtTime(500 + level * 190, now, 0.6);
    },
    /** The page comes loose, and more of it each time. */
    knock(hard: number) {
      blip(150 - hard * 6, 38, 0.12 + hard * 0.02, 0.12 + hard * 0.05);
      blip(2400, 300, 0.02, 0.05 + hard * 0.012);
    },
    /** All quiet, then something gives. */
    hush() {
      for (const voice of voices) voice.setTargetAtTime(0, context.currentTime, 0.08);
    },
    strain(seconds: number) {
      const now = context.currentTime;
      const voice = context.createOscillator();
      const gain = context.createGain();
      const shake = context.createOscillator();
      const depth = context.createGain();
      voice.type = 'sawtooth';
      voice.frequency.setValueAtTime(48, now);
      voice.frequency.exponentialRampToValueAtTime(190, now + seconds);
      shake.frequency.setValueAtTime(9, now);
      shake.frequency.linearRampToValueAtTime(31, now + seconds);
      depth.gain.value = 0.05;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.07, now + seconds);
      gain.gain.linearRampToValueAtTime(0, now + seconds + 0.03);
      shake.connect(depth).connect(gain.gain);
      voice.connect(gain).connect(pad);
      for (const part of [voice, shake]) {
        part.start();
        part.stop(now + seconds + 0.05);
      }
    },
    /** Over the edge. */
    drop() {
      sweep(1400, 170, 2.2, 0.22);
      blip(110, 30, 1.6, 0.5);
    },
    /** One piece hits the page. */
    hit(big: boolean, n: number) {
      if (big) {
        blip(150 - n * 9, 45, 0.16, 0.5);
        blip(1700, 220, 0.03, 0.2);
      } else blip(2300 + (n % 5) * 260, 900, 0.018, 0.1);
    },
    whoosh() {
      sweep(420, 1500, 0.7, 0.2);
    },
    /** How fast the page is flying by, from 0 to 1. */
    blow(speed: number) {
      const now = context.currentTime;
      wind.gain.gain.setTargetAtTime(speed * 0.16, now, 0.25);
      wind.filter.frequency.setTargetAtTime(220 + speed * 700, now, 0.4);
    },
    rewind() {
      sweep(180, 3200, 1.3, 0.34);
      for (const voice of voices) voice.setTargetAtTime(0, context.currentTime, 0.4);
    },
    fall() {
      for (const voice of voices) voice.setTargetAtTime(0, context.currentTime, 0.12);
      wind.gain.gain.setTargetAtTime(0, context.currentTime, 0.1);
      sweep(2400, 160, 0.46, 0.3);
    },
    land() {
      blip(120, 34, 0.5, 0.9);
      blip(950, 90, 0.05, 0.25);
    },
    mute(quiet: boolean) {
      master.gain.setTargetAtTime(quiet ? 0 : 0.5, context.currentTime, 0.03);
    },
  };
}
export type Tune = ReturnType<typeof tune>;
