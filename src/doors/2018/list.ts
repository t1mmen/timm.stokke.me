/** The to-do list in the corner. It shows the last few jobs, however fast they go by. */
export function createList(stage: HTMLElement, from: DOMRect, rows: number) {
  const panel = document.createElement('div');
  panel.className = 'todo';
  panel.setAttribute('aria-hidden', 'true');
  panel.innerHTML = `<b>@todo all this</b><ol>${'<li></li>'.repeat(rows)}</ol><p></p>`;
  const lines = [...panel.querySelectorAll('li')];
  const total = panel.querySelector('p')!;
  stage.append(panel);

  const jobs: { name: string; done: boolean }[] = [];
  let stale = true;
  /** The one job that never gets done. It stays at the bottom, unticked. */
  let stuck = '';

  return {
    panel,
    /** Unfold from the words that were touched. */
    open() {
      const to = panel.getBoundingClientRect();
      panel.animate(
        [
          { translate: `${from.left - to.left}px ${from.top - to.top}px`, opacity: 0 },
          { opacity: 1, offset: 0.2 },
          { translate: '0 0' },
        ],
        { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)' }
      );
    },
    add(name: string, done = false) {
      stale = true;
      return jobs.push({ name, done }) - 1;
    },
    tick(job: number) {
      stale = true;
      jobs[job].done = true;
    },
    stick(name: string) {
      stale = true;
      stuck = name;
    },
    /** At most one repaint per frame, no matter how much got done in it. */
    draw() {
      if (!stale) return;
      stale = false;
      const shown = stuck ? rows - 1 : rows;
      const first = Math.max(0, jobs.length - shown);
      lines.forEach((line, i) => {
        const job = i < shown ? jobs[first + i] : { name: stuck, done: false };
        line.hidden = !job;
        if (!job) return;
        line.textContent = job.name;
        line.toggleAttribute('data-done', job.done);
      });
      total.textContent = `${jobs.filter(job => job.done).length} of ${jobs.length + (stuck ? 1 : 0)} done`;
    },
    clear() {
      jobs.length = 0;
      stuck = '';
      stale = true;
    },
  };
}
