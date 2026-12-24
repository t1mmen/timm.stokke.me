/** Under the list, until something is going on. */
export const how = (hands: number) => `Tick one, and ${hands} small versions of me get it done.`;

/**
 * What can be done to the 2026 page, by ticking it. A handful at a time, and there is an end to
 * it. How each is done is in src/crew.
 */
export const todo = [
  {
    name: 'To do on this page',
    things: {
      pink: 'Make it pink',
      delete: 'Delete everything',
      dogs: 'Get more dogs',
      shorter: 'Make it shorter',
    },
  },
  {
    name: 'To do for the client',
    things: {
      logo: 'Make the logo bigger',
      pop: 'Make it pop',
      unicorn: 'Add a unicorn',
      better: 'Make it 10x better',
    },
  },
  {
    name: 'To do this sprint',
    things: {
      bug: 'Find the bug',
      ai: 'Add AI',
      everyone: 'Get everyone on it',
      ship: 'Ship it',
    },
  },
  {
    name: 'Not to do',
    things: {
      knock: 'Knock everything over',
      lights: 'Flip the light switch',
      flip: 'Turn it upside down',
      manager: 'Make me a manager',
    },
  },
  {
    name: 'To do at some point',
    things: {
      blog: 'Write a blog post',
      keys: 'Find my keys',
      boat: 'Buy a boat',
      zucchini: 'Ring the zucchini',
    },
  },
  {
    name: 'To do before I go',
    things: {
      snow: 'Let it snow',
      dance: 'Dance',
      travel: 'Go back to 1998',
      home: 'Send everyone home',
    },
  },
] as const;

type KeyOf<T> = T extends unknown ? keyof T : never;
export type Thing = KeyOf<(typeof todo)[number]['things']>;
