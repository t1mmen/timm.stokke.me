/**
 * The recorded voice. It is the browser's own speech, so it sounds like nobody
 * in particular. Every line is also a caption, and with the sound off or no
 * voice installed the captions keep the same pace by themselves.
 */
import type { Sound } from './sound';

interface Word {
  text: string;
  /** Where the word stands on the page, when it's being read from there. */
  node?: Text;
  start?: number;
  /** Follows the previous word without a space. */
  glued?: boolean;
  bleep?: boolean;
}
export type Line = string | Element;

const VOICES = [
  /samantha/i,
  /karen|moira|tessa|serena/i,
  /zira|aria|jenny|sonia/i,
  /google us english/i,
  /female/i,
];
const synth = window.speechSynthesis as SpeechSynthesis | undefined;

function pickVoice() {
  const english = synth?.getVoices().filter(voice => /^en\b/i.test(voice.lang)) ?? [];
  for (const name of VOICES) {
    const voice = english.find(voice => name.test(voice.name));
    if (voice) return voice;
  }
  return english.find(voice => voice.localService) ?? english[0];
}

const wordsOf = (text: string): Word[] => text.match(/\S+/g)?.map(text => ({ text })) ?? [];

/** The words of an element, each still knowing its place on the page. */
function wordsOn(element: Element) {
  const words: Word[] = [];
  const walker = document.createTreeWalker(
    element,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    node =>
      node instanceof Element && node.getAttribute('aria-hidden') === 'true'
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT
  );
  let spaced = true;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    // The one word a phone company would never let through.
    if (node instanceof Element) {
      if (node.getAttribute('role') === 'img') words.push({ text: '[bleep]', bleep: true });
      continue;
    }
    if ((node.parentElement as Element).closest('[role=img]')) continue;
    const text = node.nodeValue!;
    for (const match of text.matchAll(/\S+/g)) {
      const glued = match.index === 0 && !spaced && words.length > 0;
      words.push({ text: match[0], node: node as Text, start: match.index, glued });
    }
    spaced = /\s$/.test(text) || (spaced && !text.trim());
  }
  return words;
}

/** One breath at a time: a sentence, or whatever is on either side of a bleep. */
function breaths(words: Word[]) {
  const all: Word[][] = [];
  let breath: Word[] = [];
  words.forEach((word, i) => {
    if (word.bleep && breath.length) all.push(breath.splice(0));
    breath.push(word);
    const ends = word.bleep || (/[.!?]["']?$/.test(word.text) && !words[i + 1]?.glued);
    if (ends) all.push(breath.splice(0));
  });
  if (breath.length) all.push(breath);
  return all;
}

export function operator({
  sound,
  caption,
  aloud,
  signal,
  onWord,
  onTalk,
}: {
  sound: Sound;
  caption: HTMLElement;
  /** The same words for a screen reader, a whole line at a time. */
  aloud: HTMLElement;
  signal: AbortSignal;
  /** Where on the page the word is, if it's there. */
  onWord(place?: Range): void;
  onTalk(on: boolean): void;
}) {
  let turn = 0;
  let quiet = false;
  let talking = false;
  let skipVoice: (() => void) | undefined;
  /** What the line being said is waiting for. Only one is ever being said. */
  let timer = 0;
  let voice = pickVoice();
  synth?.addEventListener('voiceschanged', () => (voice = pickVoice()), { signal });

  const lit = 'highlights' in CSS ? new Highlight() : undefined;
  if (lit) CSS.highlights.set('on-air', lit);
  signal.addEventListener('abort', () => {
    hush();
    CSS.highlights?.delete('on-air');
  });

  function show(words: Word[]) {
    const line = document.createElement('p');
    const spans = words.map(word => {
      const span = document.createElement('span');
      span.textContent = word.text;
      if (!word.glued) line.append(' ');
      line.append(span);
      return span;
    });
    caption.replaceChildren(line);
    let last = -1;
    return (index: number) => {
      if (index <= last) return;
      for (let i = Math.max(0, last); i < index; i++) spans[i].dataset.said = '';
      delete spans[last]?.dataset.now;
      const word = words[index];
      last = index;
      lit?.clear();
      if (!word) return;
      spans[index].dataset.now = '';
      if (!word.node?.isConnected) return onWord();
      const range = new Range();
      range.setStart(word.node, word.start!);
      range.setEnd(word.node, word.start! + word.text.length);
      lit?.add(range);
      onWord(range);
    };
  }

  /** Says one breath. Ends when the voice does, or when a reader would have. */
  function utter(words: Word[], mine: number) {
    const point = show(words);
    return new Promise<void>(done => {
      let text = '';
      const starts = words.map(word => {
        if (text && !word.glued) text += ' ';
        text += word.text;
        return text.length - word.text.length;
      });
      let index = 0;
      const finish = () => {
        if (mine !== turn) return;
        clearTimeout(timer);
        skipVoice = undefined;
        point(words.length);
        done();
      };
      const walk = (from: number) => {
        if (mine !== turn) return;
        index = from;
        clearTimeout(timer);
        point(index);
        if (index >= words.length) return finish();
        const { text } = words[index];
        const rest = /[.!?]$/.test(text) ? 420 : /[,:;]$/.test(text) ? 220 : 0;
        timer = window.setTimeout(walk, 130 + text.length * 38 + rest, index + 1);
      };
      if (words[0].bleep) {
        point(0);
        sound.bleep(0.6);
        timer = window.setTimeout(finish, 620);
        return;
      }
      if (quiet || !synth || !voice) return walk(0);

      const speech = new SpeechSynthesisUtterance(text);
      speech.voice = voice;
      speech.lang = voice.lang;
      speech.rate = 0.98;
      speech.pitch = 0.9;
      speech.volume = 0.9;
      let heard = false;
      const alone = () => {
        if (mine !== turn) return;
        skipVoice = undefined;
        speech.onend = speech.onerror = speech.onboundary = speech.onstart = null;
        synth.cancel();
        walk(index);
      };
      skipVoice = alone;
      // Some browsers accept a line and never say it.
      timer = window.setTimeout(alone, 2500);
      speech.onstart = () => {
        if (mine !== turn) return;
        clearTimeout(timer);
        point(0);
        // Voices that don't report their words get them estimated.
        const guess = () => {
          if (heard || index >= words.length - 1) return;
          point(++index);
          timer = window.setTimeout(guess, 90 + words[index].text.length * 45);
        };
        timer = window.setTimeout(guess, 500);
      };
      speech.onboundary = ({ charIndex, name }) => {
        if (mine !== turn || name === 'sentence') return;
        heard = true;
        index = Math.max(
          0,
          starts.findLastIndex(start => start <= charIndex)
        );
        point(index);
      };
      speech.onend = finish;
      speech.onerror = alone;
      synth.speak(speech);
    });
  }

  function hush() {
    turn++;
    talking = false;
    onTalk(false);
    skipVoice = undefined;
    clearTimeout(timer);
    synth?.cancel();
    lit?.clear();
  }

  return {
    get talking() {
      return talking;
    },
    hush,
    /** Something that isn't said, like music. */
    note(text: string) {
      hush();
      aloud.textContent = text;
      const line = document.createElement('p');
      line.dataset.said = '';
      line.textContent = text;
      caption.replaceChildren(line);
    },
    /** Resolves when it has all been said. Never resolves if someone interrupts, so what follows is dropped. */
    async say(...lines: Line[]) {
      hush();
      const mine = turn;
      talking = true;
      onTalk(true);
      const spoken = lines.map(line => (typeof line === 'string' ? wordsOf(line) : wordsOn(line)));
      aloud.textContent = spoken
        .flat()
        .map(word => (word.glued ? '' : ' ') + word.text)
        .join('');
      for (const words of spoken)
        for (const breath of breaths(words)) {
          await utter(breath, mine);
          if (mine !== turn) await never;
        }
      talking = false;
      onTalk(false);
    },
    /** Phones only let a page talk if it first said something during a tap. */
    prime() {
      if (!synth || quiet) return;
      const nothing = new SpeechSynthesisUtterance(' ');
      nothing.volume = 0;
      synth.speak(nothing);
    },
    /** A silence that ends early in the same way. */
    async pause(ms: number) {
      const mine = turn;
      await new Promise(done => setTimeout(done, ms));
      if (mine !== turn) await never;
    },
    mute(on: boolean) {
      quiet = on;
      if (on) skipVoice?.();
    },
    sleep(on: boolean) {
      if (on) synth?.pause();
      else synth?.resume();
    },
  };
}
export type Operator = ReturnType<typeof operator>;
const never = new Promise<never>(() => {});
