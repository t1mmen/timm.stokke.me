/** Small dry noises, made here: ticks, pops, a creak, and one very large crash. */
export function createSound(signal: AbortSignal) {
  const audio = new AudioContext();
  const out = audio.createGain();
  const limit = audio.createDynamicsCompressor();
  out.gain.value = 0.5;
  out.connect(limit).connect(audio.destination);
  const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  const wake = () =>
    audio.state === 'suspended' && !document.hidden && audio.resume().catch(() => {});
  addEventListener('pointerdown', wake, { signal });
  addEventListener('keydown', wake, { signal });
  document.addEventListener(
    'visibilitychange',
    () => void (document.hidden ? audio.suspend().catch(() => {}) : audio.resume().catch(() => {})),
    { signal }
  );
  signal.addEventListener('abort', () => {
    out.gain.setTargetAtTime(0, audio.currentTime, 0.02);
    setTimeout(() => audio.close().catch(() => {}), 120);
  });

  let last = 0;
  /** Never more than a few at once, however busy it gets. */
  const mayI = (gap: number) => {
    if (audio.state !== 'running' || audio.currentTime - last < gap) return false;
    last = audio.currentTime;
    return true;
  };
  function envelope(loud: number, attack: number, decay: number, at = audio.currentTime) {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(loud, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    gain.connect(out);
    return gain;
  }
  function tone(type: OscillatorType, from: number, to: number, loud: number, decay: number) {
    const at = audio.currentTime;
    const osc = audio.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + decay);
    osc.connect(envelope(loud, 0.003, decay));
    osc.start(at);
    osc.stop(at + decay + 0.05);
  }
  function hiss(filter: BiquadFilterType, hz: number, q: number, loud: number, decay: number) {
    const at = audio.currentTime;
    const source = audio.createBufferSource();
    const shape = audio.createBiquadFilter();
    source.buffer = noise;
    shape.type = filter;
    shape.frequency.value = hz;
    shape.Q.value = q;
    source.connect(shape).connect(envelope(loud, 0.002, decay));
    source.start(at, Math.random());
    source.stop(at + decay + 0.05);
  }

  // Two sounds that last: the tower complaining, and the tower coming down.
  const creakGain = audio.createGain();
  const creakTone = audio.createOscillator();
  const creakShape = audio.createBiquadFilter();
  creakTone.type = 'sawtooth';
  creakTone.frequency.value = 38;
  creakShape.type = 'bandpass';
  creakShape.frequency.value = 420;
  creakShape.Q.value = 7;
  creakGain.gain.value = 0;
  creakTone.connect(creakShape).connect(creakGain).connect(out);
  creakTone.start();
  const roarGain = audio.createGain();
  const roarShape = audio.createBiquadFilter();
  const roar = audio.createBufferSource();
  roar.buffer = noise;
  roar.loop = true;
  roarShape.type = 'lowpass';
  roarShape.frequency.value = 240;
  roarGain.gain.value = 0;
  roar.connect(roarShape).connect(roarGain).connect(out);
  roar.start();

  // Finished jobs climb this scale, so progress sounds like progress.
  const SCALE = [0, 2, 4, 7, 9];
  let step = 0;

  return {
    mute(quiet: boolean) {
      out.gain.value = quiet ? 0 : 0.5;
    },
    tick() {
      if (!mayI(0.028)) return;
      const n = step++ % 25;
      const hz = 330 * 2 ** ((SCALE[n % 5] + 12 * Math.floor(n / 5)) / 12);
      hiss('highpass', 3500, 1, 0.09, 0.02);
      tone('triangle', hz, hz, 0.13, 0.16);
    },
    pop(big = 1) {
      if (!mayI(0.022)) return;
      const hz = 150 + Math.random() * 380;
      tone('sine', hz * 1.9, hz, 0.2 * big, 0.09);
      hiss('bandpass', 1300, 1.2, 0.1 * big, 0.035);
    },
    scratch: () => mayI(0.05) && hiss('bandpass', 2400 + Math.random() * 1600, 3, 0.05, 0.05),
    thud(hard: number) {
      if (!mayI(0.018)) return;
      tone('sine', 120 + Math.random() * 60, 42, 0.45 * hard, 0.2);
      hiss('lowpass', 500 + hard * 1500, 0.7, 0.4 * hard, 0.12);
    },
    /** A card against the inside of a window. */
    slap(hard: number) {
      if (!mayI(0.02)) return;
      tone('sine', 210 + Math.random() * 60, 70, 0.34 * hard, 0.11);
      hiss('bandpass', 900 + Math.random() * 700, 0.8, 0.5 * hard, 0.05);
    },
    /** A corner coming off a window. */
    peel() {
      if (!mayI(0.03)) return;
      hiss('bandpass', 1500 + Math.random() * 900, 1.6, 0.13, 0.09);
      tone('sine', 190, 330 + Math.random() * 120, 0.07, 0.08);
    },
    /** Somebody holding on to a window with everything they have. */
    squeak() {
      tone('triangle', 740, 1180, 0.05, 0.2);
      hiss('bandpass', 2300, 9, 0.12, 0.2);
    },
    /** One small coin on a very quiet table. */
    tink() {
      tone('sine', 2217, 2210, 0.16, 0.7);
      tone('sine', 5587, 5580, 0.05, 0.35);
      hiss('highpass', 6000, 1, 0.08, 0.015);
    },
    /** A pen, once. */
    done() {
      hiss('bandpass', 2600, 2, 0.3, 0.07);
      setTimeout(() => audio.state === 'running' && hiss('bandpass', 3600, 2, 0.36, 0.13), 90);
    },
    creak(much: number, pitch = 0) {
      const at = audio.currentTime;
      creakGain.gain.setTargetAtTime(much * 0.5, at, 0.05);
      creakTone.frequency.setTargetAtTime(24 + pitch * 60 + Math.random() * 14, at, 0.03);
      creakShape.frequency.setTargetAtTime(300 + pitch * 700, at, 0.1);
    },
    roar(much: number) {
      roarGain.gain.setTargetAtTime(much * 1.6, audio.currentTime, 0.06);
      roarShape.frequency.setTargetAtTime(120 + much * 700, audio.currentTime, 0.08);
    },
  };
}
export type Sound = ReturnType<typeof createSound>;
