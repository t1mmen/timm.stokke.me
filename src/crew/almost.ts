/** Things on the list that they don't have, and what you get instead. */
import { clamp } from '../lib/math';
import { enlist, haul, judge, type Cue } from './orders';
import type { Receipt } from './slot';
import type { Spot } from './tag';
import { drawTag } from './tag';

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const say = (cue: Cue, text: string, seconds?: number) =>
  cue.scene.wait(cue.stage.say(cue.lead, text, seconds) + 0.2);

/** Puts a name on something, for as long as it is there. */
function label({ stage, undo }: Cue, where: () => Spot, name: string) {
  const since = stage.clock;
  const tag = (on: CanvasRenderingContext2D, clock: number) =>
    drawTag(on, where(), name, clamp((clock - since) * 4), stage.page.width);
  const sign = () => {
    const { x, y, w, h } = where();
    return { x, y: y - 17, w: Math.max(w, 80), h: h + 17 };
  };
  stage.props.add(tag);
  stage.signs.add(sign);
  undo(() => {
    stage.props.delete(tag);
    stage.signs.delete(sign);
  });
}

/** It is a dog. They only have dogs. */
export async function unicorn(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const plan = slot.plan(['look up “unicorn”', 'get one', 'check it']);
  await say(cue, 'a unicorn. easy.', 1.5);
  plan.next();
  const { x, y } = lead;
  const side = x > 130 ? -1 : 1;
  const dog = stage.hire({ kind: 'dog', x: side < 0 ? -30 : stage.page.width + 30, y, scene });
  dog.speed = 340;
  cue.undo(() => stage.leave(dog));
  await stage.go(dog, x + side * 46, y);
  dog.facing = -side;
  dog.pose = 'dogSit';
  await scene.wait(0.4);
  label(cue, () => ({ x: dog.x - 24, y: dog.y - 34, w: 48, h: 38 }), 'unicorn 97%');
  await scene.wait(0.8);
  plan.next();
  const wig = await judge(cue, x + side * 92, y);
  wig.facing = -side;
  wig.pose = 'peer';
  await scene.wait(0.8);
  wig.pose = undefined;
  await scene.wait(stage.say(wig, "isn't that a dog?", 1.7) + 0.2);
  await say(cue, 'it says 97%.', 1.7);
  await scene.wait(stage.say(wig, 'oh. my mistake.', 1.6));
  stage.leave(wig);
  return { text: 'One unicorn, as ordered.', passing: true };
}

/** They were on the page the whole time, if you squint. */
export async function keys(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const plan = slot.plan(['ask where you had them last', 'look everywhere', 'stop looking']);
  await say(cue, 'where did you have them last?', 2);
  plan.next();
  const words = stage.page.words.filter(
    ({ text, y, height, loose }) =>
      !loose && /^[a-z]{5,}$/i.test(text) && stage.seen(y + height, -30)
  );
  const word = pick(words) ?? stage.page.words[0];
  const team = await Promise.all(
    [0, 1, 2].map(async i => {
      const at = i ? (pick(words) ?? word) : word;
      const timm = await enlist(cue, i * 5, { x: at.x, y: at.top });
      await stage.go(timm, at.x + at.width / 2, at.top);
      timm.pose = 'peer';
      return timm;
    })
  );
  await scene.wait(0.9);
  // Asked for every time, since the page may change size under it.
  label(cue, () => ({ x: word.x - 3, y: word.y, w: word.width + 6, h: word.height }), 'keys 71%');
  team[0].pose = 'wave';
  await scene.wait(stage.say(team[0], 'found them!', 1.4) + 0.3);
  stage.say(lead, 'always the last place you look.', 2);
  plan.next();
  for (const timm of team) stage.leave(timm);
  await scene.wait(1);
  return { text: 'Found them. They are 71% sure those are keys.', passing: true };
}

/** The only big thing they know how to carry. */
export async function boat(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const plan = slot.plan(['call a guy', 'carry it in', 'not look at it too closely']);
  await say(cue, 'I know a guy.', 1.5);
  plan.next();
  const { spot } = await haul(cue, Math.min(250, stage.page.width * 0.6), 5);
  label(cue, spot, 'boat 88%');
  await scene.wait(0.9);
  plan.next();
  await say(cue, 'it came out a bit green.', 2.2);
  stage.say(lead, "but it's a good one.", 1.8);
  return { text: 'One boat. A bit green, but they are 88% sure.', passing: true };
}

/** Nobody did anything, and everybody has approved it. */
export async function better(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const plan = slot.plan(['read it', 'make it 10x better', 'have it reviewed']);
  lead.pose = 'peer';
  await scene.wait(1.1);
  lead.pose = undefined;
  plan.next();
  await scene.wait(0.6);
  await say(cue, 'done.', 1);
  plan.next();
  const { x, y } = lead;
  const side = x > 230 ? -1 : 1;
  const team = await Promise.all(
    [1, 2, 3, 4].map(async i => {
      const timm = await enlist(cue, i * 6, lead, i < 4 ? 'headset' : 'builder');
      await stage.go(timm, x + side * i * 38, y);
      timm.facing = -side;
      return timm;
    })
  );
  await scene.wait(stage.say(team[0], 'looks good to me.', 1.4));
  await scene.wait(stage.say(team[1], '+1', 0.8));
  await scene.wait(stage.say(team[2], '+1', 0.8));
  await scene.wait(stage.say(team[3], 'what changed?', 1.5) + 0.5);
  await scene.wait(stage.say(team[2], '+1', 0.9));
  for (const timm of team) stage.leave(timm);
  return {
    text: "It's 10x better now. Four of me looked at it, and one of them had a question.",
    clean: true,
  };
}

/** They know the way. It is the red marker. */
export async function travel(cue: Cue): Promise<Receipt> {
  const { slot, stage, lead } = cue;
  const plan = slot.plan(['pack', 'go to 1998']);
  lead.pose = 'wave';
  await say(cue, '1998. hold on to something.', 1.9);
  plan.next();
  stage.say(lead, "I'm staying here.", 1.4);
  return {
    // Gone before this is read, except when somebody turns round at the door.
    text: 'You can come back by the red marker.',
    clean: true,
    after: () => document.querySelector<HTMLElement>('[data-stop="1998"]')!.click(),
  };
}
