// Keep native swipe and horizontal scroll. Navigate by actual column edges,
// including a partially visible last column, without moving keyboard focus.
export function attachComparison(grid, onStep) {
  if (!grid || grid.childElementCount < 2) return null;
  const nav = document.createElement('div');
  nav.className = 'compare-nav';
  nav.hidden = true;
  nav.innerHTML = `
    <button type="button" class="btn btn-line" aria-label="Previous vendor" aria-controls="vendor-columns">Previous</button>
    <p role="status" aria-atomic="true"><strong></strong><span></span></p>
    <button type="button" class="btn btn-line" aria-label="Next vendor" aria-controls="vendor-columns">Next</button>`;
  grid.id = 'vendor-columns';
  grid.before(nav);
  const [prev, counter, next] = nav.children;
  const items = [...grid.children];
  const [who, where] = counter.children;
  let stride = 0, width = 0, limit = 0, position = 0;
  const update = () => {
    if (nav.hidden) return;
    const x = grid.scrollLeft;
    // Announce the fully visible range. A tiny partial edge is not readable.
    const first = Math.min(items.length, 1 + Math.ceil((x - 2) / stride));
    const last = Math.max(first, 1 + Math.floor((x + grid.clientWidth - width + 2) / stride));
    const index = first === last ? String(first) : `${first}–${Math.min(last, items.length)}`;
    const text = `${index} of ${items.length}`;
    if (where.textContent !== text) {
      where.textContent = text;
      who.textContent = first === last ? items[first - 1].querySelector('h3')?.textContent || '' : '';
    }
    prev.setAttribute('aria-disabled', String(x <= 1));
    next.setAttribute('aria-disabled', String(x >= limit - 1));
  };
  const measure = () => {
    limit = grid.scrollWidth - grid.clientWidth;
    nav.hidden = limit <= 1;
    if (!nav.hidden) {
      const first = items[0].getBoundingClientRect();
      stride = items[1].getBoundingClientRect().left - first.left;
      width = first.width;
      if (!stride) { nav.hidden = true; return; }
    }
    position = grid.scrollLeft;
    update();
  };
  const go = (dir) => {
    if (nav.hidden) return;
    const x = grid.scrollLeft;
    const stop = dir > 0 ? (Math.floor((x + 2) / stride) + 1) * stride : (Math.ceil((x - 2) / stride) - 1) * stride;
    grid.scrollLeft = Math.max(0, Math.min(limit, stop));
    update();
  };
  prev.onclick = () => go(-1);
  next.onclick = () => go(1);
  grid.addEventListener('keydown', (event) => {
    if (nav.hidden || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    go(event.key === 'ArrowLeft' ? -1 : 1);
  });
  let timer;
  grid.addEventListener('scroll', () => {
    update();
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!nav.hidden && Math.abs(grid.scrollLeft - position) >= Math.min(width / 2, limit - 1)) onStep();
      position = grid.scrollLeft;
    }, 180);
  }, { passive: true });
  const observer = new ResizeObserver(measure);
  observer.observe(grid);
  measure();
  const stop = () => { clearTimeout(timer); observer.disconnect(); };
  // Jump to one vendor from the at-a-glance table and put the reader there.
  stop.show = (i) => {
    const col = items[i];
    if (!col) return;
    grid.scrollLeft = Math.min(limit, i * stride);
    update();
    const h = col.querySelector('h3');
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
    (nav.hidden ? grid : nav).scrollIntoView({ block: 'start' });
  };
  return stop;
}
