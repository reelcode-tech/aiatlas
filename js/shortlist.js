// The executive's saved shortlist: an ordered list of vendor ids kept in
// localStorage, so finalists survive a reload and are there for the meeting.
// Where storage is unavailable (private mode, a sandboxed frame) the list
// still works for the visit and is simply not remembered.

const KEY = 'executive-ai-vendor-atlas:shortlist:v1';

export function createShortlist(isKnown = () => true) {
  let ids = [];
  const listeners = new Set();

  const read = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(raw) ? [...new Set(raw.filter((x) => typeof x === 'string'))] : [];
    } catch {
      return null;
    }
  };
  const write = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(ids));
    } catch {
      /* not remembered this visit */
    }
  };
  const emit = () => listeners.forEach((fn) => fn());

  ids = read() || [];

  // Keep two open tabs in step.
  addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    ids = read() || [];
    emit();
  });

  const api = {
    // Ids of vendors still in the dataset, in the order they were saved.
    ids: () => ids.filter(isKnown),
    has: (id) => ids.includes(id),
    get size() {
      return api.ids().length;
    },
    toggle(id) {
      ids = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
      write();
      emit();
      return ids.includes(id);
    },
    replace(next) {
      ids = [...new Set(next)];
      write();
      emit();
    },
    onChange(fn) {
      listeners.add(fn);
    },
  };
  return api;
}
