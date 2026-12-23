import type { Pose } from './people';

/** Ways to stand and move. Each one fills in a pose for this moment and nothing else. */
const { sin, cos, abs, max, PI } = Math;

export function idle(p: Pose, time: number, seed: number) {
  const breath = sin(time * 1.7 + seed);
  p.clear().chest(breath * 0.02, 0, sin(time * 0.6 + seed) * 0.03);
  p.head(-0.03 + breath * 0.02, sin(time * 0.43 + seed * 3) * 0.5);
  for (const side of [0, 1]) p.arm(side, 0.04 + breath * 0.03, 0.12, 0.22).leg(side, 0, 0, 0.05);
}

/** `phase` goes round once every two steps. */
export function run(p: Pose, phase: number, seed: number) {
  p.clear();
  p.sink = abs(sin(phase)) * 2.6 - 2.2;
  p.hips(-0.1, sin(phase) * 0.16).chest(-0.12, sin(phase) * -0.4, cos(phase) * 0.05);
  p.head(0.2, sin(phase) * 0.22);
  for (const side of [0, 1]) {
    const swing = sin(phase + side * PI);
    const lift = max(0, cos(phase + side * PI));
    p.leg(side, swing * 0.95 + 0.18, 0.25 + lift * 1.35, 0.02);
    // One of them never learned what to do with his arms.
    if (seed === 1) p.arm(side, 0.5 - swing * 0.5, 0.75 + swing * 0.2, 1.5);
    else p.arm(side, -swing * 0.95, 0.16, 1.25 + swing * 0.3);
  }
}

export function walk(p: Pose, phase: number) {
  p.clear();
  p.sink = abs(sin(phase)) * 1.2 - 1.2;
  p.chest(-0.02, sin(phase) * -0.15).head(0.02);
  for (const side of [0, 1]) {
    const swing = sin(phase + side * PI);
    p.leg(side, swing * 0.5 + 0.05, 0.1 + max(0, cos(phase + side * PI)) * 0.7);
    p.arm(side, -swing * 0.45, 0.1, 0.3);
  }
}

export function jump(p: Pose, rising: boolean) {
  p.clear()
    .chest(rising ? 0.08 : -0.16)
    .head(rising ? 0.25 : -0.2);
  for (const side of [0, 1]) {
    p.arm(side, rising ? 2.7 : 1.2, rising ? 0.3 : 1, 0.3);
    p.leg(side, side ? 0.9 : 0.3, side ? 1.5 : 0.8, 0.1);
  }
}

/** Against a wall, knees up, waiting. */
export function sit(p: Pose, time: number, seed: number) {
  p.clear();
  p.sink = -25.5;
  p.hips(0.12).chest(-0.1 + sin(time * 1.4 + seed) * 0.02);
  p.head(-0.35 + sin(time * 0.5 + seed) * 0.12, sin(time * 0.31 + seed) * 0.5);
  for (const side of [0, 1]) p.leg(side, 2.0, 2.05, 0.1).arm(side, 1.15, 0.05, 0.75);
}

export function wave(p: Pose, time: number, seed: number) {
  idle(p, time, seed);
  p.head(0.1).chest(0.06);
  p.arm(1, 0, 2.65 + sin(time * 13) * 0.34, 0.25).arm(
    0,
    0,
    2.65 - sin(time * 13 + 0.6) * 0.34,
    0.25
  );
}

/** What you got when the game could not find the animation. */
export function lost(p: Pose) {
  p.clear()
    .arm(0, 0, PI / 2, 0)
    .arm(1, 0, PI / 2, 0);
}

export function sneak(p: Pose, phase: number) {
  p.clear();
  p.sink = -5 + sin(phase * 2) * 1.2;
  p.hips(-0.35)
    .chest(-0.55, sin(phase) * 0.2)
    .head(0.85, sin(phase * 0.5) * 0.7);
  for (const side of [0, 1]) {
    const swing = sin(phase + side * PI);
    p.leg(side, 0.75 + swing * 0.75, 0.9 + max(0, cos(phase + side * PI)) * 1.1);
    p.arm(side, 1.25 + swing * 0.25, 0.25, 1.35);
  }
}

/** Three in one doorway, all of them first. */
export function jam(p: Pose, phase: number, seed: number) {
  run(p, phase + seed * 2, 0);
  const shove = sin(phase * 0.7 + seed * 2.1);
  p.chest(-0.35, shove * 0.35, shove * 0.12).head(0.45, sin(phase * 0.5 + seed) * 0.5);
  for (const side of [0, 1]) p.arm(side, 2.2 + sin(phase + side * 2 + seed) * 0.5, 0.25, 0.6);
}

/** Behind something half as high as they are. */
export function hide(p: Pose, time: number, seed: number) {
  p.clear();
  p.sink = -17 + max(0, sin(time * 1.6 + seed * 2)) * 5;
  p.hips(-0.2)
    .chest(-0.35)
    .head(0.5, sin(time * 0.9 + seed) * 0.6);
  for (const side of [0, 1]) p.leg(side, 1.9, 2.1, 0.25).arm(side, 1.5, 0.1, 1.1);
}

/** That jump was not high enough. */
export function slip(p: Pose, time: number) {
  p.clear().chest(0.12).head(0.5);
  for (const side of [0, 1])
    p.arm(side, 2.6 + sin(time * 26 + side * 3) * 0.3, 0.5, 0.2).leg(
      side,
      side ? 0.5 : -0.3,
      0.7,
      0.35
    );
}

/** The right arm belongs to the zucchini: at the ear, or over the shoulder. */
export function hold(p: Pose, phone: number) {
  p.arm(1, 1.15 + phone * 0.05, 0.3 + phone * 0.25, 2.2 + phone * 0.2, -0.3 * phone);
}

/** Hands on hips, head to one side. */
export function admire(p: Pose, time: number) {
  p.clear().hips(0, 0, 0.06).chest(0.1, 0, -0.06);
  p.head(0.14 + sin(time * 1.1) * 0.05, sin(time * 0.7) * 0.18, 0.2);
  p.arm(0, -0.5, 0.75, 1.5, 0.9).arm(1, 1.35, -0.25, 2.1, -0.4);
  p.leg(0, 0, 0, 0.12).leg(1, 0.12, 0.1, 0.14);
}

/** Upright, arms down, looking right at you. The head is turned afterwards. */
export function stare(p: Pose, time: number, seed: number) {
  p.clear().chest(-0.05 + sin(time * 1.5 + seed) * 0.015);
  for (const side of [0, 1]) p.arm(side, 0, 0.04, 0.05);
}

/** Four moves, four beats each. All in step, but for the one who is always a bit late. */
export function dance(p: Pose, beat: number, who: number) {
  const b = beat - (who === 1 ? 0.3 : 0);
  const move = Math.floor(Math.max(0, b) / 4) % 4;
  const on = b * PI;
  const bounce = abs(sin(on));
  p.clear();
  p.sink = -3 + bounce * 2.4;
  for (const side of [0, 1]) p.leg(side, 0.38 - bounce * 0.3, 0.76 - bounce * 0.6, 0.12);
  if (move === 0) {
    // The chicken.
    p.chest(-0.1, 0, sin(on) * 0.14).head(sin(on * 2) * 0.3);
    for (const side of [0, 1]) p.arm(side, 0.1, 0.55 + abs(sin(on)) * 0.85, 2.1);
  } else if (move === 1) {
    // Point at the sky, point at the ground.
    const up = sin(on * 0.5) > 0;
    p.hips(0, 0, sin(on) * 0.16)
      .chest(0, sin(on * 0.5) * 0.5)
      .head(up ? 0.35 : -0.3, 0.3);
    p.arm(1, up ? 2.5 : 0.5, up ? 0.7 : -0.5, 0.05).arm(0, -0.4, 0.7, 1.6, 0.8);
  } else if (move === 2) {
    // Running on the spot, very pleased.
    const swing = sin(on);
    p.chest(0.12, swing * 0.4).head(0.2, -swing * 0.3);
    for (const side of [0, 1]) {
      const s = side ? swing : -swing;
      p.leg(side, 0.3 + max(0, s) * 1.2, 0.3 + max(0, s) * 1.5).arm(side, 1.3 - s * 0.8, 0.3, 1.5);
    }
  } else {
    // Both hands from side to side.
    const s = sin(on * 0.5);
    p.hips(0, 0, -s * 0.2)
      .chest(0, 0, s * 0.22)
      .head(0.1, 0, s * 0.35);
    p.arm(0, 0, 2.6 - s * 0.45, 0.2).arm(1, 0, 2.6 + s * 0.45, 0.2);
  }
}
