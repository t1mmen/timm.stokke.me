export type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

/** Where something is on the page, however far it is scrolled. */
export function boxOf(el: Element): Box {
  const { left, right, top, bottom } = el.getBoundingClientRect();
  return { left, right, top: top + scrollY, bottom: bottom + scrollY };
}

/** Makes an element and puts it at the end of another. */
export function add<K extends keyof HTMLElementTagNameMap>(
  to: Element,
  tag: K,
  className = '',
  text = ''
) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  to.append(element);
  return element;
}
