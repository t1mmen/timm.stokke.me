/** The six things he knows, one for each card. Whoever does one wears the emoji off it. */
import { clamp, dice, inOut, mix } from '../lib/math';
import { comeOver, enlist, inView, linesInView, type Act, type Cue } from './cue';
import { TALL, type Stage, type Timm } from './stage';

/** Whoever does it needs the hat for it, and the hat is on the page. */
async function borrow({ scene, undo }: Cue, el: HTMLElement, timm: Timm) {
  const emoji = el.querySelector<HTMLElement>('.emoji')!;
  emoji.style.visibility = 'hidden';
  timm.hat = undefined;
  timm.borrowed = emoji.textContent!.trim();
  const back = () => {
    emoji.style.visibility = '';
    timm.borrowed = undefined;
  };
  undo(back);
  await scene.wait(0.4);
  return back;
}
const headOf = (stage: Stage, el: HTMLElement) => {
  const { left, top, bottom } = stage.boxOf(el.querySelector('h3')!);
  const line = stage.page.ledges.find(
    ({ y, left: from, right }) => y > top && y < bottom && from < left + 60 && right > left
  );
  return line ?? { left, right: left + 120, y: top + 8 };
};

async function leadThem(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const start = headOf(stage, el);
  await comeOver(cue, start.left + 10, start.y);
  const back = await borrow(cue, el, lead);
  stage.say(lead, 'follow me!', 1.4);
  const team = await Promise.all(
    Array.from({ length: 11 }, async (_, i) => {
      const timm = await enlist(cue, i * 2, start);
      await stage.go(timm, start.left + 24 + i * 15, start.y);
      return timm;
    })
  );
  const lines = linesInView(stage);
  const way = Array.from({ length: 6 }, (_, i) => {
    const line = lines[(i * 7 + 3) % lines.length];
    return { x: i % 2 ? line.left + 12 : line.right - 12, y: line.y };
  });
  way.push({ x: start.left + 10, y: start.y });
  const walk = (timm: Timm, late: number) =>
    (async () => {
      await scene.wait(late);
      for (const { x, y } of way) await stage.go(timm, x, y);
    })();
  lead.speed = 250;
  for (const timm of team) timm.speed = 250;
  scene.wait(3.5).then(() => stage.say(team[6], 'where are we going?', 1.8));
  await Promise.all([walk(lead, 0), ...team.map((timm, i) => walk(timm, 0.16 * (i + 1)))]);
  stage.say(lead, 'here.', 1.3);
  await scene.wait(1.3);
  stage.say(team[2], 'we were here before.', 2);
  await scene.wait(1.8);
  back();
  for (const timm of team) stage.leave(timm);
}

/** It loses a little in every head it goes through. */
async function passItOn(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const chain = [
    'ship it on friday',
    'ship it? on friday?',
    'fish on friday',
    'fish and chips, friday',
    'free chips on friday',
    'free friday',
    'ZUCCHINI FRIDAY!',
  ];
  const line = headOf(stage, el);
  const { left, right } = stage.page;
  const gap = Math.min(70, (right - left - 30) / chain.length);
  await comeOver(cue, left + 12, line.y);
  const back = await borrow(cue, el, lead);
  const team = await Promise.all(
    chain.slice(1).map(async (_, i) => {
      const at = { x: left + 12 + (i + 1) * gap, y: line.y };
      const timm = await enlist(cue, i * 3, at);
      await stage.go(timm, at.x, at.y);
      timm.facing = -1;
      return timm;
    })
  );
  for (const [i, text] of chain.entries()) {
    const timm = i ? team[i - 1] : lead;
    timm.facing = 1;
    timm.pose = 'wave';
    await scene.wait(stage.say(timm, text, 1.25, i === chain.length - 1) + 0.12);
    timm.pose = undefined;
  }
  for (const timm of team) timm.pose = 'reach';
  await scene.wait(1.2);
  back();
  for (const timm of team) stage.leave(timm);
}

/** The whole page on a napkin. */
async function napkin(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const line = headOf(stage, el);
  await comeOver(cue, line.left + 60, line.y);
  const back = await borrow(cue, el, lead);
  await scene.wait(stage.say(lead, 'what if it was simpler?', 1.5));
  const near = inView(stage).filter(word => !word.loose);
  const photos = stage.page.photos.filter(
    ({ top, bottom }) => bottom > stage.view.top && top < stage.view.bottom
  );
  const hidden = photos.map(({ el }) => el);
  const show = () => hidden.forEach(img => (img.style.opacity = ''));
  cue.undo(show);
  const roll = dice(3);
  const wobble = near.map(() => [roll(), roll(), roll()]);
  let drawn = 0;
  let to = 1;
  const x0 = lead.x;
  const y0 = lead.y;
  const late = (x: number, y: number) => Math.min(0.8, Math.hypot(x - x0, y - y0) / 1100);
  const pencil = (on: CanvasRenderingContext2D) => {
    on.strokeStyle = stage.colors.ink;
    on.lineCap = 'round';
    near.forEach((word, i) => {
      const part = clamp((drawn - late(word.x, word.y)) / 0.2);
      if (!part) return;
      if (part > 0.3 && to) stage.lift(word);
      word.away = part > 0.3;
      const [a, b, c] = wobble[i];
      const y = word.baseline - word.height * 0.2;
      on.lineWidth = Math.max(1.5, word.height * 0.055);
      on.beginPath();
      on.moveTo(word.x, y + a * 3);
      on.quadraticCurveTo(
        word.x + word.width * b,
        y - 4 + c * 8,
        word.x + word.width * part,
        y + b * 3
      );
      on.stroke();
    });
    on.lineWidth = 2;
    for (const { left, right, top, bottom, el } of photos) {
      const part = clamp((drawn - late(left, top)) / 0.2);
      if (!part) continue;
      el.style.opacity = String(1 - part);
      on.globalAlpha = part;
      on.beginPath();
      on.moveTo(left + 3, top - 2);
      on.lineTo(right + 2, top + 3);
      on.lineTo(right - 3, bottom + 2);
      on.lineTo(left - 2, bottom - 3);
      on.closePath();
      on.moveTo(left + 3, top - 2);
      on.lineTo(right - 3, bottom + 2);
      on.moveTo(right + 2, top + 3);
      on.lineTo(left - 2, bottom - 3);
      on.stroke();
      on.globalAlpha = 1;
    }
  };
  stage.props.add(pencil);
  cue.undo(() => stage.props.delete(pencil));
  await scene.each(dt => (drawn = Math.min(1, drawn + dt / 1.5)) === 1);
  await scene.wait(stage.say(lead, 'done. it says everything.', 2.2) + 0.7);
  const other = await enlist(cue, 0, { x: x0 + 40, y: y0 }, 'builder');
  await stage.go(other, x0 + 42, y0);
  other.facing = -1;
  await scene.wait(stage.say(other, 'it says nothing.', 1.7));
  await scene.wait(stage.say(lead, 'phase two, then.', 1.4));
  to = 0;
  await scene.each(dt => {
    drawn = Math.max(0, drawn - dt / 1.1);
    for (const word of near) if (drawn <= late(word.x, word.y)) stage.drop(word);
    return !drawn;
  });
  for (const word of near) stage.drop(word);
  stage.props.delete(pencil);
  show();
  back();
  stage.leave(other);
}

async function nudge(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const line = headOf(stage, el);
  const box = stage.boxOf(el);
  await comeOver(cue, line.left - 14 > 14 ? line.left - 14 : line.left + 8, line.y);
  const back = await borrow(cue, el, lead);
  const other = await enlist(cue, 0, { x: box.right, y: line.y }, 'beret');
  await stage.go(other, Math.min(line.right + 22, box.right), line.y);
  other.facing = -1;
  cue.undo(() => (el.style.translate = ''));
  let at = 0;
  const shove = async (timm: Timm, to: number, text: string) => {
    stage.say(timm, text, 1.1);
    timm.pose = 'skid';
    const from = at;
    let t = 0;
    const { x } = timm;
    await scene.each(dt => {
      t = Math.min(1, t + dt * 3);
      at = mix(from, to, inOut(t));
      el.style.translate = `${at}px 0`;
      timm.x = x + at - from;
      return t === 1;
    });
    timm.pose = undefined;
    timm.x = x;
    await scene.wait(0.55);
  };
  await shove(lead, 14, 'one pixel right.');
  await shove(other, -10, 'too much.');
  await shove(lead, 6, 'a hair.');
  await shove(other, -3, 'half a hair.');
  await shove(lead, 0, 'there.');
  await scene.wait(0.6);
  lead.pose = other.pose = 'peer';
  await scene.wait(stage.say(other, "perfect. that's where it was.", 2.2));
  lead.pose = undefined;
  back();
  stage.leave(other);
}

/** Push one down and another one comes up. */
async function whack(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const line = headOf(stage, el);
  await comeOver(cue, line.left + 60, line.y);
  const back = await borrow(cue, el, lead);
  const heads = [...document.querySelectorAll<HTMLElement>('.skills li')].filter(li =>
    stage.seen(stage.boxOf(li).top, -30)
  );
  cue.undo(() => heads.forEach(li => (li.style.translate = '')));
  const ease = 'cubic-bezier(.3,1.7,.5,1)';
  const lift = (li: HTMLElement, y: number) => {
    li.animate(
      { translate: [getComputedStyle(li).translate, `0 ${y}px`] },
      { duration: 260, easing: ease }
    );
    li.style.translate = y ? `0 ${y}px` : '';
  };
  let up = el;
  lift(up, -13);
  await scene.wait(stage.say(lead, 'this one sticks out.', 1.3));
  const lines = ['fixed.', 'huh.', 'fixed!', 'ok. that one too.', 'who wrote this?', 'fixed?'];
  for (const [i, text] of lines.entries()) {
    const at = headOf(stage, up);
    lead.speed = 420;
    await stage.go(lead, at.left + 50, at.y);
    lead.pose = 'stomp';
    lift(up, 0);
    stage.say(lead, text, 1);
    await scene.wait(0.12);
    const others = heads.filter(li => li !== up);
    up = others[(i * 2 + 1) % others.length] ?? up;
    if (i < lines.length - 1) lift(up, -13);
    await scene.wait(0.55);
    lead.pose = undefined;
  }
  lead.speed = 220;
  await scene.wait(stage.say(lead, 'nobody move.', 1.8));
  back();
}

/** Everybody finds out what it does when it stops. */
async function outage(cue: Cue) {
  const { stage, scene, lead, el } = cue;
  const line = headOf(stage, el);
  await comeOver(cue, line.left + 50, line.y);
  const back = await borrow(cue, el, lead);
  await scene.wait(stage.say(lead, 'what does this one do?', 1.5));
  let dark = 0;
  const roll = dice(11);
  const { width } = stage.page;
  const eyes = Array.from({ length: 13 }, () => ({
    x: mix(30, width - 30, roll()),
    y: mix(stage.view.top + 60, stage.view.bottom - 40, roll()),
    on: 0.7 + roll() * 1.6,
    blink: 1.7 + roll() * 2,
  }));
  const began = { at: 0 };
  const night = (on: CanvasRenderingContext2D, clock: number) => {
    began.at ||= clock;
    on.fillStyle = `rgb(6 7 14 / ${dark})`;
    on.fillRect(0, stage.view.top - 300, width, innerHeight + 600);
    if (dark < 0.9) return;
    on.fillStyle = '#fff';
    for (const { x, y, on: from, blink } of eyes) {
      const age = clock - began.at - from;
      if (age < 0 || age % blink < 0.12) continue;
      on.fillRect(x - 6, y, 4, 4);
      on.fillRect(x + 2, y, 4, 4);
    }
  };
  stage.props.add(night);
  cue.undo(() => stage.props.delete(night));
  await scene.each(dt => (dark = Math.min(0.97, dark + dt * 9)) === 0.97);
  // Heard, not seen.
  const voices = eyes
    .slice(0, 5)
    .map(({ x, y }) => stage.hire({ x, y: y + TALL + 6, scene, behind: -999, busy: true }));
  const cast = [
    [1.6, 'who touched production?'],
    [1.2, 'not me.'],
    [1.0, 'not me.'],
    [1.2, 'it works on my machine.'],
    [1.5, '…define touched.'],
  ] as const;
  await scene.wait(1.6);
  for (const [i, [seconds, text]] of cast.entries())
    await scene.wait(stage.say(voices[i], text, seconds + 0.5) + 0.15);
  for (let k = 0; k < 3; k++) {
    dark = 0.3;
    await scene.wait(0.06);
    dark = 0.97;
    await scene.wait(0.1);
  }
  stage.props.delete(night);
  for (const timm of voices) stage.fire(timm);
  lead.pose = 'peer';
  await scene.wait(stage.say(lead, 'turned it off and on.', 2));
  lead.pose = undefined;
  back();
}

export const skills: Record<string, Act> = {
  leading: {
    play: leadThem,
    told: 'Eleven of them follow one with a compass all over the page, and end up where they started.',
  },
  telling: {
    play: passItOn,
    told: '“Ship it on friday” is passed on six times, and comes out as “zucchini friday”.',
  },
  napkin: {
    play: napkin,
    told: 'The page turns into a pencil sketch, which says everything, or nothing, and back again.',
  },
  pixels: {
    play: nudge,
    told: 'Two of them push this card back and forth by a few pixels. It ends up where it was.',
  },
  fixing: {
    play: whack,
    told: 'One of them fixes a card that sticks out, and another one pops up.',
  },
  outage: {
    play: outage,
    told: 'Somebody unplugs the page. In the dark, nobody has touched anything. Then it is back.',
  },
};
