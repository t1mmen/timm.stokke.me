/**
 * What the recording says, and what each key does. Anything about Timm is read
 * straight off the page, so the two can't disagree.
 */
import { eras, NOW } from '../../data/eras';
import type { Music, Sound } from './sound';
import type { Operator } from './operator';

export interface Desk {
  voice: Operator;
  sound: Sound;
  music: Music;
  /** What the keys do right now, shown under the caption. */
  offer(options: Map<string, string>, note?: string): void;
  /** Points at one option while it's being read out. */
  point(key?: string): void;
  show(element: Element): void;
  display(text?: string): void;
  /** What has been typed so far, when leaving a message. */
  draft(text?: string): void;
  wiggle(figure: Element): void;
  scatter(): Promise<void>;
  hold(on: boolean): void;
  /** Adds a player to the hold music. Returns how many there are. */
  improve(): number;
  /** Everything goes dark and quiet, then doesn't. */
  drop(): void;
  /** Goes slowly in on the photo of him, or back out. */
  stare(on: boolean): void;
  charge(): void;
  /** Whether there's a site at the other end of that year. */
  answers(year: string): boolean;
  travel(year: string): void;
}

/** The years with someone to pick up. This one and 2023 are on this end of the line. */
const others = new Intl.ListFormat('en-US', { type: 'disjunction' }).format(
  eras.map(({ id }) => id).filter(id => id !== '2023' && id !== NOW)
);

/** What the recording makes of the music, one key at a time. */
const THANKS = [
  'Thank you. That is better.',
  'Better again. Please continue.',
  'Nobody has complained.',
  'There is nobody else here.',
  'We can still hear the flute.',
  'Please press harder.',
  'One more.',
];

const main = document.querySelector('main')!;
const $ = (selector: string) => main.querySelector(selector)!;
const $$ = (selector: string) => [...main.querySelectorAll(selector)];
const textOf = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
const spell = (digits: string) =>
  [...digits].map(digit => (digit === '*' ? 'star' : digit === '#' ? 'pound' : digit)).join(', ');

const TAPS: Record<string, string> = {
  '1': '.,!?1',
  '2': 'abc2',
  '3': 'def3',
  '4': 'ghi4',
  '5': 'jkl5',
  '6': 'mno6',
  '7': 'pqrs7',
  '8': 'tuv8',
  '9': 'wxyz9',
  '0': ' 0',
};

export function switchboard(desk: Desk) {
  const { voice, sound, music } = desk;
  const { say, pause } = voice;
  let choices: Record<string, () => void> = {};
  /** For 9, which on every phone menu ever is "to hear this again". */
  let again: () => void = home;
  /** A message being left. It listens from the tone on. */
  let typing:
    { text: string; key?: string; tap: number; at: number; listening?: boolean } | undefined;
  let broken = 0;

  function menu(options: [key: string, label: string, go: () => void][], note?: string) {
    choices = Object.fromEntries(options.map(([key, , go]) => [key, go]));
    desk.offer(new Map(options.map(([key, label]) => [key, label])), note);
  }
  async function offerAloud(lines: [key: string, line: string][]) {
    for (const [key, line] of lines) {
      desk.point(key);
      await say(line);
    }
    desk.point();
  }
  async function wait() {
    await pause(15000);
    await say('Are you still there?');
    await pause(12000);
    await say("Take your time. I'm a recording.");
  }
  const back: [string, string, () => void] = ['*', 'back', () => home()];

  async function greet() {
    again = home;
    front();
    await say(
      'Thank you for calling Timm.',
      'This is not Timm. This is a recording, inside a zucchini.',
      'Please listen carefully, as our menu has not changed since 2023.'
    );
    home();
  }

  const departments: [key: string, label: string, go: () => void][] = [
    ['1', 'work', does],
    ['2', 'skills', knows],
    ['3', 'writing', wrote],
    ['4', 'beliefs', believes],
    ['5', 'find him', find],
    ['6', 'photos', photos],
    ['0', 'a human, after the music', human],
  ];
  const front = () => menu(departments, 'or dial a year: 1998');
  async function home() {
    desk.hold(false);
    again = home;
    front();
    await offerAloud([
      ['1', 'For what he does, press 1.'],
      ['2', 'For what he knows, press 2.'],
      ['3', 'For what he wrote, press 3.'],
      ['4', 'For what he believes, press 4.'],
      ['5', 'To find him, press 5.'],
      ['6', 'For photos of him, press 6.'],
      ['0', 'For a human, after the music, press zero.'],
      ['year', 'For any other year, dial the year.'],
    ]);
    await pause(9000);
    await say('You have not pressed anything.', 'I will put you on hold.');
    human();
  }

  async function does() {
    again = does;
    menu([back, ['9', 'again', does]]);
    desk.show($('.intro'));
    await say('What he does.', 'He writes, quote:', $('.lead'), $('.work'), 'End quote.');
    await say('That was all of it. Press star to go back.');
    await wait();
  }

  async function knows() {
    again = knows;
    const skills = $$('.skills li');
    const section = $('.skills');
    menu([
      ...skills.map((skill, i): [string, string, () => void] => [
        `${i + 1}`,
        textOf(skill.querySelector('h3')!).replace(/^\P{L}+/u, ''),
        async () => {
          desk.show(section);
          await say(skill.querySelector('h3')!, skill.querySelector('p')!);
          await say('For more things he knows, press another number.');
          await wait();
        },
      ]),
      back,
    ]);
    desk.show(section);
    await say(section.querySelector('h2')!, section.querySelector('.intro-line')!);
    await offerAloud(
      skills.map((skill, i) => [
        `${i + 1}`,
        `For ${textOf(skill.querySelector('h3')!).replace(/^\P{L}+/u, '')}, press ${i + 1}.`,
      ])
    );
    await wait();
  }

  async function wrote() {
    again = wrote;
    const section = $('.writing');
    const posts = $$('.writing li');
    const pick = (post: Element, i: number) => async () => {
      const link = post.querySelector('a')!;
      desk.show(post);
      menu([['#', 'read it', () => open(link)], back]);
      await say(post.querySelector('h3')!, post.querySelector('p')!, post.querySelector('time')!);
      await say(
        i ? 'To read it, press pound.' : 'To read it, press pound. I would, but I am a zucchini.'
      );
      await wait();
    };
    menu([
      ...posts.map((post, i): [string, string, () => void] => [
        `${i + 1}`,
        textOf(post.querySelector('h3')!),
        pick(post, i),
      ]),
      back,
    ]);
    desk.show(section);
    await say(section.querySelector('h2')!);
    await offerAloud(
      posts.map((post, i) => [
        `${i + 1}`,
        `For ${textOf(post.querySelector('h3')!)}, press ${i + 1}.`,
      ])
    );
    await wait();
  }

  async function believes() {
    again = believes;
    menu([back, ['9', 'again', believes]]);
    desk.show($('.philosophy'));
    await say('Philosophy and mission.', ...$$('.philosophy p'));
    await pause(500);
    await say('One word was removed by the phone company.');
    await wait();
  }

  async function open(link: HTMLAnchorElement) {
    await say(`Connecting you to ${textOf(link).replace(/ me$/, '')}. Goodbye.`);
    link.click();
    // An email opens somewhere else, and the call is still here afterwards.
    await pause(2500);
    home();
  }
  async function find() {
    again = find;
    const links = $$('.contact a') as HTMLAnchorElement[];
    const next = `${links.length + 1}`;
    menu([
      ...links.map((link, i): [string, string, () => void] => [
        `${i + 1}`,
        textOf(link),
        () => open(link),
      ]),
      [next, 'leave a message', message],
      back,
    ]);
    desk.show($('.contact'));
    await say($('.contact h2'));
    await offerAloud([
      ...links.map((link, i): [string, string] => [
        `${i + 1}`,
        `For ${textOf(link).replace(/ me$/, '')}, press ${i + 1}.`,
      ]),
      [next, `To leave a message, press ${next}.`],
    ]);
    await wait();
  }

  function photos() {
    again = photos;
    const figures = $$('.photos figure');
    const from = async (i: number) => {
      const figure = figures[i];
      const more = i + 1 < figures.length;
      menu([
        ...(more ? [['#', 'next photo', () => from(i + 1)] as [string, string, () => void]] : []),
        back,
      ]);
      desk.show(figure);
      desk.wiggle(figure);
      const caption = figure.querySelector('figcaption')!.cloneNode(true) as Element;
      caption.querySelector('time')!.remove();
      await say(`Photo ${i + 1}.`, `${figure.querySelector('img')!.alt}.`, 'He adds:', caption);
      if (figure.matches('li:nth-child(3) > *')) await say('You are calling this photo.');
      await pause(500);
      if (more) return from(i + 1);
      await say('There are no more photos. Several exist, and that was several.');
      await wait();
    };
    say(`There are ${figures.length} photos. I can't see them, so I'll read the labels.`).then(() =>
      from(0)
    );
    menu([['#', 'skip ahead', () => from(0)], back]);
    desk.show($('.photos'));
  }

  async function human() {
    again = human;
    menu([['*', 'give up', () => home()]], 'please hold');
    desk.show($('.photos li:nth-child(3) figure'));
    await say('Please hold for a human.');
    desk.hold(true);
    menu([['*', 'give up', () => home()]], 'any other key: better music');
    voice.note('(bossa nova)');
    await pause(1200);
    desk.point('note');
    await say('Press any key to improve the music.');
    voice.note('(more bossa nova)');
    await pause(6500);
    desk.point();
    await say('You are number one in the queue.');
    voice.note('(still bossa nova)');
    await pause(6000);
    await say('You are also the only one in the queue.');
    voice.note('(flute)');
    await pause(8000);
    await say('Your call is important to us. There is no us. This is a personal website.');
    voice.note('(more flute)');
    await pause(8000);
    shocked();
  }
  /** Any key while on hold. */
  async function improve() {
    if (music.dropped) return void desk.improve();
    voice.hush();
    const players = desk.improve();
    if (players > THANKS.length) return void jungle();
    menu([['*', 'give up', () => home()]], 'any other key: better music');
    await pause(2300);
    await say(THANKS[players - 1]);
    desk.point('note');
    await pause(11000);
    desk.point();
    await say('Your call is important to us. There is no us. This is a personal website.');
    await pause(9000);
    shocked();
  }
  async function shocked() {
    menu([['*', 'back', () => home()]]);
    desk.hold(false);
    voice.note('');
    desk.stare(true);
    await pause(2600);
    await say('He has seen that you are calling.');
    await pause(900);
    await say('He looks shocked.');
    await pause(2200);
    desk.stare(false);
    await pause(700);
    message();
  }

  async function message() {
    again = message;
    typing = { text: '', tap: 0, at: 0 };
    menu([
      ['#', 'send', send],
      ['*', 'back', () => home()],
    ]);
    await say(
      'Please leave a message after the tone.',
      'Spell it on the keys, the old way, or type it.',
      'Press pound when you are done.'
    );
    listen();
  }
  /** The tone. Nobody has to sit through the instructions to get here. */
  function listen() {
    if (!typing || typing.listening) return;
    typing.listening = true;
    voice.hush();
    sound.beep();
    desk.offer(
      new Map([
        ['#', 'send'],
        ['*', 'delete'],
      ])
    );
    desk.draft('');
  }
  async function send() {
    const text = typing?.text.trim();
    typing = undefined;
    desk.draft();
    if (!text) {
      await say('You said nothing. I will tell him.');
      return home();
    }
    const email = document.createElement('a');
    const link = $('.contact a[href^="mailto:"]') as HTMLAnchorElement;
    email.href = `${link.href}&body=${encodeURIComponent(text)}`;
    email.click();
    await say('Your message is in your email now. You still have to press send. I have no arms.');
    home();
  }
  function type(key: string) {
    if (!typing) return;
    listen();
    if (key === '*') typing.text = typing.text.slice(0, -1);
    else if (key in TAPS) {
      const letters = TAPS[key];
      const now = performance.now();
      if (typing.key === key && now - typing.at < 900) {
        typing.tap = (typing.tap + 1) % letters.length;
        typing.text = typing.text.slice(0, -1) + letters[typing.tap];
      } else {
        typing.tap = 0;
        typing.text += letters[0];
      }
      typing.key = key;
      typing.at = now;
    }
    desk.draft(typing.text);
  }

  async function dial(to: string) {
    menu([]);
    desk.display(to);
    const old = Number(to) < 2010;
    music.stop();
    await say(`Connecting you to ${to}.`, 'Please hold on to your zucchini.');
    desk.charge();
    if (old) {
      desk.offer(new Map(), 'two computers are talking');
      await pause(sound.modem() * 1000);
    } else {
      sound.ringing();
      await pause(1700);
      sound.lift();
      await pause(400);
    }
    desk.travel(to);
  }
  async function elsewhen(year: string) {
    desk.hold(false);
    const works = year === '2016';
    menu(
      works ? [['1', 'work', does], back] : [back],
      works ? undefined : 'dial a year, like 1998'
    );
    const notes: Record<string, string> = {
      '1997': 'He started building for the web in 1997. Nothing from then picks up.',
      '1999':
        'June 27, 1999. Timm made an official Counter-Strike map, The Desert Hit. Three hostages are still on hold. To pick them up, dial 2000.',
      '2007': 'In January 2007 he won an online poker tournament. He is not picking up.',
      '2016': 'In 2016 he started at Timely. He is still there. Press 1.',
      '2023': 'You are already in 2023. You are holding it.',
    };
    if (notes[year]) await say(notes[year]);
    else {
      sound.sorry();
      await pause(1100);
      await say(`Nobody picks up in ${year}.`);
    }
    if (!works && year !== '1999') await say(`Try ${others}.`);
    await wait();
  }

  async function jungle() {
    menu([['*', 'make it stop', enough]], 'please hold');
    desk.show($('.photos li:nth-child(3) figure'));
    voice.note('');
    desk.drop();
    await pause(350);
    await say('Please hold.');
    await pause(11000);
    await say('This is still hold music.');
    await pause(9000);
    await say('In 1998 he made a Quake 2 map called Welcome to the Jungle. Dial 1998.');
    await pause(20000);
    await say('Your call is important to us.');
    await pause(20000);
    await say('Press star when the music is good enough.');
  }
  async function enough() {
    desk.hold(false);
    front();
    await say('Thank you for holding.');
    home();
  }

  async function read(...lines: Parameters<Operator['say']>) {
    desk.hold(false);
    menu([back]);
    await say(...lines);
    await wait();
  }
  const dog = (n: number) => () => {
    const figure = $(`.photos li:nth-child(${n}) figure`);
    const caption = figure.querySelector('figcaption')!.cloneNode(true) as Element;
    caption.querySelector('time')!.remove();
    desk.show(figure);
    desk.wiggle(figure);
    read(caption);
  };
  /** Words, on the letters of the keys. Longer than any choice in a menu, so they work anywhere. */
  const words: Record<string, () => void> = {
    '586453': jungle,
    '337378': () => elsewhen('1999'),
    '8466': () => {
      desk.show($('.photos li:nth-child(3) figure'));
      desk.wiggle($('.photos li:nth-child(3) figure'));
      read('Timm is on the other line.', 'It is also a zucchini.');
    },
    '816636': () => read('T1 M M E N. That is his name everywhere else.'),
    '98224464': () =>
      read(
        'You dialled zucchini.',
        'Speaking.',
        'Botanically, I am a fruit. This is a talk on the fruit.'
      ),
    '4639': dog(4),
    '627539': dog(2),
    '46773': dog(5),
    '12345': () => read('That is not a phone number. That is counting.'),
    '80085': () => read('Very mature.'),
  };
  /** Too short to listen for in the middle of other things. */
  const numbers: Record<string, () => void> = {
    ...Object.fromEntries(
      ['112', '911', '999', '110', '113'].map(number => [
        number,
        () =>
          read(
            'This is a picture of a zucchini. It cannot call anyone.',
            'If you need help, please use a real phone.'
          ),
      ])
    ),
    '404': () => read('Not found.'),
    '1337': () => read('Elite.'),
    '42': () => read('Correct.'),
  };

  return {
    greet,
    improve,
    get typing() {
      return !!typing;
    },
    /** One key on its own. */
    choose(key: string) {
      if (typing && (typing.listening || key in TAPS)) return key === '#' ? send() : type(key);
      typing = undefined;
      // Where there are no numbers to choose from, the ones from the front still work.
      const numbered = Object.keys(choices).some(key => /[1-8]/.test(key));
      const go = choices[key] ?? (numbered ? undefined : departments.find(([k]) => k === key)?.[2]);
      if (go) return go();
      if (key === '*') return home();
      if (key === '0') return human();
      if (key === '9') return again();
      read(
        key === '#'
          ? 'Pound does nothing here.'
          : `There is no option ${key}. There has never been an option ${key}.`,
        'Press star for the options we do have.'
      );
    },
    write(letter: string) {
      if (!typing || (!typing.listening && !/^\S$/.test(letter))) return;
      listen();
      typing.text = letter === 'Backspace' ? typing.text.slice(0, -1) : typing.text + letter;
      typing.key = undefined;
      desk.draft(typing.text);
    },
    /** A number that means something, whatever was going on. */
    find(trail: string) {
      const year = trail.slice(-4);
      if (/^(19[89]|20[0-4])\d$/.test(year))
        return () => (desk.answers(year) ? dial(year) : elsewhen(year));
      const word = Object.keys(words).find(word => trail.endsWith(word));
      return word && words[word];
    },
    async number(digits: string) {
      const known = numbers[digits];
      if (known) return known();
      menu([back]);
      sound.sorry();
      await pause(1150);
      await say(
        `The number you have dialled, ${spell(digits)}, is not in service.`,
        'It has never been in service. You are pressing a zucchini.'
      );
      await wait();
    },
    async mash() {
      menu([]);
      await Promise.all([
        desk.scatter(),
        say(['You broke it.', 'Again.', 'I am running out of zucchini.'][Math.min(broken++, 2)]),
      ]);
      await say('Please press one at a time.');
      home();
    },
  };
}
export type Switchboard = ReturnType<typeof switchboard>;
