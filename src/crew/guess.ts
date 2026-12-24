/**
 * What they do when they have no idea what you mean. Admitting it is not one of the options:
 * they do something else, and are very sure about it.
 */
import { clamp } from '../lib/math';
import { eras } from '../data/eras';
import { enlist, haul, judge, orders, type Cue, type Order } from './orders';
import type { Receipt } from './slot';
import { drawTag, type Spot } from './tag';

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const capital = (text: string) => text.replace(/^./, first => first.toUpperCase());
const say = (cue: Cue, text: string, seconds?: number) =>
  cue.scene.wait(cue.stage.say(cue.lead, text, seconds) + 0.2);
/** The real one, for when they are out of ideas. */
const askHim = (said: string) => ({
  text: 'ask the real one',
  href: `mailto:timm@stokke.me?subject=${encodeURIComponent(said)}`,
});

// ── Norwegian ──────────────────────────────────────────────────────────────

const norsk: Record<string, string> = {
  alle: 'everyone',
  angre: 'undo',
  blå: 'blue',
  blått: 'blue',
  brun: 'brown',
  dans: 'dance',
  fjern: 'delete',
  feil: 'bug',
  gjør: 'make',
  grå: 'gray',
  grønn: 'green',
  grønt: 'green',
  gul: 'yellow',
  gult: 'yellow',
  hjelp: 'help',
  hvem: 'who',
  hvit: 'white',
  hvitt: 'white',
  innlegg: 'post',
  kaffe: 'coffee',
  kort: 'short',
  kortere: 'shorter',
  legg: 'add',
  lilla: 'purple',
  lys: 'light',
  lyset: 'light',
  mindre: 'smaller',
  mørk: 'dark',
  mørkt: 'dark',
  oransje: 'orange',
  overrask: 'surprise',
  rød: 'red',
  rødt: 'red',
  rosa: 'pink',
  sjef: 'boss',
  skriv: 'write',
  slett: 'delete',
  snø: 'snow',
  stopp: 'stop',
  større: 'bigger',
  svart: 'black',
};
/** Word for word, which is as far as it goes. */
export function translate(said: string) {
  let isNorsk = false;
  const text = said.replace(/\p{L}+/gu, word => {
    const known = norsk[word.toLowerCase()];
    if (known) isNorsk = true;
    return known ?? word;
  });
  return { text, isNorsk };
}

// ── Things they don't have ─────────────────────────────────────────────────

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
async function asDog(cue: Cue, thing: string): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const plan = slot.plan([`look up “${thing}”`, 'get one', 'check it']);
  await say(cue, `${thing}. easy.`, 1.5);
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
  label(cue, () => ({ x: dog.x - 24, y: dog.y - 34, w: 48, h: 38 }), `${thing} 97%`);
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
  plan.next();
  return { text: `${capital(thing)}, as ordered.`, passing: true };
}
/** It was on the page the whole time, if you squint. */
async function asWord(cue: Cue, thing: string): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const plan = slot.plan([`look for “${thing}”`, 'look again', 'stop looking']);
  await say(cue, "didn't we have one of those?", 2);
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
  label(
    cue,
    () => ({ x: word.x - 3, y: word.y, w: word.width + 6, h: word.height }),
    `${thing} 71%`
  );
  team[0].pose = 'wave';
  await scene.wait(stage.say(team[0], 'found it!', 1.4) + 0.3);
  stage.say(lead, 'told you.', 1.6);
  plan.next();
  for (const timm of team) stage.leave(timm);
  await scene.wait(1);
  plan.next();
  return {
    text: `No need to add “${thing}”. It was here already, and they are 71% sure of it.`,
    passing: true,
  };
}
/** The only other thing they know how to carry. */
async function asZucchini(cue: Cue, thing: string): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const plan = slot.plan([`order “${thing}”`, 'carry it in', 'not look at it too closely']);
  await say(cue, 'I know a guy.', 1.5);
  plan.next();
  const { spot } = await haul(cue, Math.min(250, stage.page.width * 0.6), 5);
  label(cue, spot, `${thing} 88%`);
  await scene.wait(0.9);
  plan.next();
  await say(cue, 'it came out a bit green.', 2.2);
  stage.say(lead, "but it's a good one.", 1.8);
  plan.next();
  return { text: `${capital(thing)}. A bit green, but they are 88% sure.`, passing: true };
}
const ways = [asDog, asWord, asZucchini];
let way = 0;

// ── Everything else ────────────────────────────────────────────────────────

/** Nobody did anything, and everybody has approved it. */
async function approve(cue: Cue, how: string): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const plan = slot.plan(['read it', `make it ${how}`, 'have it reviewed']);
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
  plan.next();
  return {
    text: `It's ${how} now. Four of me looked at it, and one of them had a question.`,
    clean: true,
  };
}

/** The most polite way there is of not knowing. */
async function admire(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const plan = slot.plan(['think', 'think with others', 'answer it']);
  await say(cue, 'great question.', 1.5);
  plan.next();
  const { x, y } = lead;
  const side = x > 200 ? -1 : 1;
  const team = await Promise.all(
    [1, 2, 3].map(async i => {
      const timm = await enlist(cue, i * 6, lead);
      await stage.go(timm, x + side * i * 42, y);
      timm.facing = -side;
      return timm;
    })
  );
  await scene.wait(stage.say(team[0], 'GREAT question.', 1.4));
  await scene.wait(stage.say(team[2], 'such a good question.', 1.6));
  await scene.wait(stage.say(team[1], 'so what do we say?', 1.6) + 0.6);
  await say(cue, "that it's a great question.", 2);
  for (const timm of team) stage.leave(timm);
  plan.next();
  plan.next();
  return {
    text: 'They have talked about it, and it is a great question. For an answer,',
    link: askHim(cue.said),
    clean: true,
  };
}

/** Heard something, did something. */
async function mishear(cue: Cue, untried: Order[]): Promise<Receipt> {
  const heard = cue.said.length > 26 ? `${cue.said.slice(0, 24).trim()}…` : cue.said;
  await say(cue, `“${heard}”. say no more.`, 2);
  const { chip, play } = pick(untried);
  const receipt = await play(cue);
  return { ...receipt, text: `You said “${heard}”. They heard “${chip}”.` };
}

async function takeIt(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  const plan = slot.plan(['read it', 'read it out loud', 'file it']);
  await say(cue, 'wow.', 1.1);
  plan.next();
  const { x, y } = lead;
  const wig = await judge(cue, x + (x > 130 ? -44 : 44), y);
  wig.facing = Math.sign(x - wig.x);
  await say(cue, 'I want to report a visitor.', 1.9);
  await scene.wait(stage.say(wig, 'what did they say?', 1.6));
  await say(cue, "I'm not repeating it.", 1.7);
  plan.next();
  await scene.wait(stage.say(wig, "noted. I'm also HR.", 1.7));
  stage.leave(wig);
  plan.next();
  return { text: 'Your feedback has been filed. The bin is called Feedback.', clean: true };
}

/** Not everything is a joke. */
export const grave =
  /\b(suicid\w*|kill(ing)? myself|end my life|(want|going) to die|selvmord\w*|ta livet)\b/i;
export async function listen({ stage, scene, slot, lead }: Cue): Promise<Receipt> {
  slot.plan(['put everything down']);
  await scene.wait(stage.say(lead, 'hey.', 1.4) + 0.3);
  return {
    text: "This is a silly box, and that isn't a silly thing to type. Please talk to someone. There is a person for it where you live:",
    link: { text: 'findahelpline.com', href: 'https://findahelpline.com' },
    clean: true,
  };
}

async function greet(cue: Cue): Promise<Receipt> {
  const { stage, scene, slot, lead } = cue;
  slot.plan(['say hello', 'say it again']).next();
  const { x, y } = lead;
  lead.pose = 'wave';
  const side = x > 230 ? -1 : 1;
  stage.say(lead, 'hei!', 1.4);
  const team = await Promise.all(
    [1, 2, 3, 4, 5].map(async i => {
      const timm = await enlist(cue, i * 9, lead);
      await stage.go(timm, x + side * i * 34, y);
      timm.facing = -side;
      timm.pose = 'wave';
      stage.say(timm, pick(['hei!', 'hello!', 'hi!', 'hey.', 'hei hei!']), 1.3);
      return timm;
    })
  );
  await scene.wait(1.6);
  await say(cue, 'ok. enough.', 1.4);
  lead.pose = undefined;
  for (const timm of team) stage.leave(timm);
  return {
    text: `Hello. There are ${cue.crew} of them, so this was the short version.`,
    clean: true,
  };
}

async function explain(cue: Cue): Promise<Receipt> {
  cue.slot.plan(['say what they can do']);
  await say(cue, 'we can do anything.', 1.7);
  await cue.scene.wait(0.5);
  await say(cue, 'how well is another matter.', 2.2);
  return {
    text: 'Any colour, dogs, gravity, the lights, a blog post, snow. Ask for something else and you get something else.',
    clean: true,
  };
}

/** They know the way. It is the red marker. */
async function timeTravel(cue: Cue, year: string): Promise<Receipt> {
  const { slot, stage, lead } = cue;
  const plan = slot.plan(['pack', `go to ${year}`]);
  lead.pose = 'wave';
  await say(cue, `${year}. hold on to something.`, 1.9);
  plan.next();
  stage.say(lead, "I'm staying here.", 1.4);
  document.querySelector<HTMLElement>(`[data-stop="${year}"]`)!.click();
  // Gone before this is read, except when somebody turns round at the door.
  return { text: 'You can come back by the red marker.', clean: true };
}

const old = eras.slice(0, -1).map(({ id }) => id as string);
const yearIn = (said: string) => {
  const named = said.match(/\b(19|20)\d\d\b/)?.[0];
  if (named) return old.findLast(year => year <= named) ?? old[0];
  if (/\b(90s|nineties|90-tallet)\b/i.test(said)) return old[0];
  if (
    /\b(retro|vintage|old(er|en)?|past|history|time (travel|machine)|previous|gamle?)\b/i.test(said)
  )
    return pick(old);
};

/** From what was typed to what they make of it. */
export function guess(said: string, tried: Set<string>): Order['play'] {
  const plain = said
    .replace(/^(sudo|please|ok(ay)?|now|just|and|then)\s+/i, '')
    .replace(/^(can|could|would|will) (you|we|i)( please| just)*\s+/i, '')
    .replace(
      /^(i want|i need|i'd like|i would like|how about|what about|let's)( you)?( to)?\s+/i,
      'add '
    )
    .replace(/[?!.\s]+$/, '');
  const untried = orders.filter(
    ({ chip }) => chip && /dog|logo|knock|every|pop|upside|dance|pixel|bug/.test(chip)
  );
  const fresh = untried.filter(({ chip }) => !tried.has(chip!));
  const some = fresh.length ? fresh : untried;

  const year = yearIn(said);
  if (year) return cue => timeTravel(cue, year);
  if (
    /\b(fuck\w*|shit\w*|idiot\w*|stupid|suck\w*|hate|ugly|terrible|awful|boring|lame|crap\w*|dumb|worst|nazi\w*|hitler|racis\w*|rape\w*|porn\w*|nudes?|naked|faen|helvete|dritt\w*|jævl\w*|stygg\w*|kjedelig\w*)/i.test(
      said
    )
  )
    return takeIt;
  if (
    /^(hi|hello|hey+|yo|hei\w*|hallo\w*|halla|howdy|sup|good (morning|evening|day)|god (dag|morgen|kveld))\b/i.test(
      said
    )
  )
    return greet;
  if (
    /^(help|commands?|menu|options|info|\?+)$|\bwhat (can|do) (you|they)\b|\bwhat else\b/i.test(
      said
    ) ||
    /^[?!.]+$/.test(said)
  )
    return explain;
  if (
    /\b(surprise|random|whatever|anything|something|you (choose|decide|pick)|your (choice|call))\b/i.test(
      said
    )
  )
    return pick(some).play;

  /** The words that matter, up to where the sentence starts to go into detail. */
  const short = (text: string) =>
    text
      .replace(
        /^(me|us|him|them|it|in|to|til|a|an|en|et|ei|some|the|more|another|any|my|your|one|bit of|\s)+\s+/i,
        ''
      )
      .split(
        /\s+(?:in|on|at|to|for|with|behind|under|next|please|and|that|which|here|there|instead|so|because|på|i|til)\b/i
      )[0]
      .replace(/[^\p{L}\p{N}\s'&+-]/gu, '')
      .trim()
      .split(/\s+/)
      .slice(0, 3)
      .join(' ')
      .slice(0, 24)
      .toLowerCase();
  const [, how] =
    plain.match(
      /^(?:make|turn|get|keep|set)\s+(?:it|this|that|them|den|det|everything|(?:the|this|your) (?:page|site|website|text|design|whole thing))\s+(?:look |feel |be |more |a (?:bit|little|lot) |much |mer )*(.+)$/i
    ) ?? [];
  if (how && short(how)) return cue => approve(cue, short(how));
  const [, thing] =
    plain.match(
      /^(?:add|give|get|bring|put|show|have|buy|find|make|build|create|include|insert|play|order)\s+(.+)$/i
    ) ?? [];
  if (thing && short(thing)) return cue => ways[way++ % ways.length](cue, short(thing));
  if (
    /^(why|how|what|when|where|who|which|is|are|do you|does|did|should|hvorfor|hva|hvordan|når|hvor)\b|\?$/i.test(
      said
    )
  )
    return admire;
  return cue => mishear(cue, some);
}
