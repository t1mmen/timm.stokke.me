/** The line under the list: how it is going, and how it went. */

export interface Plan {
  /** On to the next step, or to a new text for the one they are at. */
  next(): void;
  say(text: string): void;
}
export interface Press {
  text: string;
  then: () => void;
}
export interface Receipt {
  text: string;
  link?: { text: string; href: string };
  /** There is nothing to put back. */
  clean?: boolean;
  /** It goes on until there is something else to do. */
  passing?: boolean;
  /** They didn't do it, so it is still to do. */
  undone?: boolean;
  /** What to do about it, when that isn't putting it back. */
  press?: Press;
  /** What comes of it once it is off the list. They may not be here to see it. */
  after?: () => void;
}

export type Slot = ReturnType<typeof makeSlot>;

/** `home` is where someone with a keyboard goes when the button they were on is gone. */
export function makeSlot(box: HTMLElement, home: () => HTMLElement) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => {
    const el = document.createElement(tag);
    el.textContent = text;
    if (className) el.className = className;
    return el;
  };
  const button = ({ text, then }: Press) => {
    const el = make('button', text);
    el.type = 'button';
    el.addEventListener('click', then);
    return el;
  };
  /** Said out loud once, not every time a number moves. */
  const spoken = make('p', '', 'spoken');
  spoken.role = 'status';
  const shown = make('div', '', 'shown');
  box.replaceChildren(shown, spoken);

  function show(...what: HTMLElement[]) {
    const isHere = shown.querySelector(':focus-visible');
    shown.replaceChildren(...what);
    if (isHere) home().focus({ preventScroll: true });
  }

  return {
    /** Nothing going on. The first time nobody needs to hear it, it was there already. */
    rest(text: string, isNews = true) {
      show(make('p', text));
      spoken.textContent = isNews ? text : '';
    },

    /** Only the step they are at. The list above is list enough. */
    plan(steps: string[]): Plan {
      const line = make('p', steps[0], 'step');
      show(line);
      spoken.textContent = 'Working on it.';
      let at = 0;
      return {
        next() {
          at = Math.min(at + 1, steps.length - 1);
          line.textContent = steps[at];
        },
        say(text) {
          line.textContent = text;
        },
      };
    },

    question(text: string, answers: string[]) {
      spoken.textContent = text;
      return new Promise<string>(then =>
        show(
          make('p', text),
          ...answers.map(answer => button({ text: answer, then: () => then(answer) }))
        )
      );
    },

    receipt({ text, link }: Receipt, presses: Press[]) {
      const line = make('p', `${text} `);
      if (link) {
        const a = make('a', link.text);
        a.href = link.href;
        line.append(a);
      }
      show(line, ...presses.map(button));
      spoken.textContent = text;
    },

    note(text: string) {
      const line = shown.querySelector('p');
      if (line) line.textContent = text;
      spoken.textContent = text;
    },
  };
}
