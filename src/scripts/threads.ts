/**
 * While something dated is being read, its date shows: a thread hangs down the
 * page at that point of the axis and touches the line.
 */
const plot = document.querySelector<HTMLElement>('.plot')!;
const dated = document.querySelectorAll<HTMLElement>('main [style*="--at"]');

const layer = document.createElement('div');
layer.className = 'threads';
layer.setAttribute('aria-hidden', 'true');
document.body.prepend(layer);

const threads = new Map<string, { ends: HTMLElement[]; seen: Set<Element> }>();
for (const el of dated) {
  const at = el.style.getPropertyValue('--at');
  if (threads.has(at)) continue;
  const ends = [layer, plot].map(parent => {
    const thread = document.createElement('i');
    thread.className = 'thread';
    thread.style.setProperty('--at', at);
    parent.append(thread);
    return thread;
  });
  threads.set(at, { ends, seen: new Set() });
}

const watch = new IntersectionObserver(
  entries => {
    for (const { target, isIntersecting } of entries) {
      const { ends, seen } = threads.get((target as HTMLElement).style.getPropertyValue('--at'))!;
      if (isIntersecting) seen.add(target);
      else seen.delete(target);
      for (const end of ends) end.toggleAttribute('data-on', seen.size > 0);
    }
  },
  { rootMargin: '-12% 0px -18%' }
);
for (const el of dated) watch.observe(el);
