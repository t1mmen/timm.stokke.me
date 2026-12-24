/** The few lines under the box: what to ask for, how it is going, and what it cost. */

export interface Plan {
  /** On to the next step, or to a new text for the one they are at. */
  next(): void;
  say(text: string): void;
}
export interface Receipt {
  text: string;
  link?: { text: string; href: string };
  /** There is nothing to put back. */
  clean?: boolean;
  /** It goes on until there is something else to do. */
  passing?: boolean;
}

export type Slot = ReturnType<typeof makeSlot>;

export function makeSlot(box: HTMLElement, field: HTMLElement, ask: (text: string) => void) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => {
    const el = document.createElement(tag);
    el.textContent = text;
    if (className) el.className = className;
    return el;
  };
  const press = (text: string, then: () => void) => {
    const button = make('button', text);
    button.type = 'button';
    button.addEventListener('click', then);
    return button;
  };
  /** Said out loud once, not every time a number moves. */
  const spoken = make('p', '', 'spoken');
  spoken.role = 'status';
  const shown = make('div', '', 'shown');
  box.replaceChildren(shown, spoken);
  let reply: ((said: string) => boolean) | undefined;

  function show(...what: HTMLElement[]) {
    // Pressed with the keyboard, the button that is about to go is where someone is.
    const isHere = shown.querySelector(':focus-visible');
    shown.replaceChildren(...what);
    reply = undefined;
    if (isHere) field.focus({ preventScroll: true });
  }

  return {
    offer(orders: string[], news = '') {
      show(make('span', 'Try'), ...orders.map(order => press(order, () => ask(order))));
      spoken.textContent = news;
    },

    plan(steps: string[]): Plan {
      const list = make('ol');
      const items = steps.map(step => make('li', step));
      list.append(...items);
      show(list);
      spoken.textContent = 'Working on it.';
      let at = 0;
      items[0].dataset.is = 'now';
      return {
        next() {
          if (items[at]) items[at].dataset.is = 'done';
          at++;
          if (items[at]) items[at].dataset.is = 'now';
        },
        say(text) {
          if (items[at]) items[at].textContent = text;
        },
      };
    },

    /** The first answer is the yes, and the last one is the no. */
    question(text: string, answers: string[]) {
      spoken.textContent = text;
      return new Promise<string>(then => {
        show(make('span', text), ...answers.map(answer => press(answer, () => then(answer))));
        reply = said => {
          const isYes = /^(y|yes|yeah|yep|ja|ok|okay|sure|do it|go)\b/i.test(said);
          const isNo = /^(n|no|nope|nei|don'?t|wait|never)\b/i.test(said);
          if (isYes || isNo) then(isYes ? answers[0] : answers.at(-1)!);
          return isYes || isNo;
        };
      });
    },
    /** Some would rather type it. */
    answer: (said: string) => !!reply?.(said),

    receipt({ text, link, clean }: Receipt, undo: () => void, more: string[]) {
      const line = make('p', `${text} `);
      if (link) {
        const a = make('a', link.text);
        a.href = link.href;
        line.append(a);
      }
      const row = make('div');
      if (!clean) row.append(press('put it back', undo));
      row.append(...more.map(order => press(order, () => ask(order))));
      show(line, row);
      spoken.textContent = text;
    },

    note(text: string) {
      const line = shown.querySelector('p');
      if (line) line.textContent = text;
      spoken.textContent = text;
    },
  };
}
