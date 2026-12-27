// Vendor marks. Each vendor may have a PNG at assets/marks/<vendor-id>.png.
// A vendor without one (a new entry in next quarter's vendors.json, say)
// gets a typeset monogram instead, so the atlas never shows a broken image.

const missing = new Set();
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function markHtml(v, cls = '') {
  const gone = missing.has(v.id);
  return (
    `<span class="mark${cls ? ` ${cls}` : ''}${gone ? ' is-missing' : ''}" data-mark="${esc(v.id)}" data-tone="${v.tone}" aria-hidden="true">` +
    (gone ? '' : `<img src="${esc(v.mark)}" alt="" width="96" height="96" decoding="async" draggable="false">`) +
    `<span class="mark-mono">${esc(v.mono)}</span></span>`
  );
}

// One listener for the whole page: when a mark fails to load, every copy of
// it on screen switches to the monogram and later renders skip the request.
export function watchMarks() {
  document.addEventListener(
    'error',
    (e) => {
      const box = e.target instanceof HTMLImageElement ? e.target.closest('.mark') : null;
      if (!box) return;
      const id = box.dataset.mark;
      missing.add(id);
      for (const m of document.querySelectorAll('.mark')) {
        if (m.dataset.mark !== id) continue;
        m.classList.add('is-missing');
        m.querySelector('img')?.remove();
      }
    },
    true,
  );
}
