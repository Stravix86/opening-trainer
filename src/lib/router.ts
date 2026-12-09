import { useSyncExternalStore } from 'react';

function read() {
  const h = window.location.hash.replace(/^#/, '') || '/';
  const [path, qs] = h.split('?');
  return { path, parts: path.split('/').filter(Boolean), query: new URLSearchParams(qs ?? '') };
}

let current = read();
const listeners = new Set<() => void>();
window.addEventListener('hashchange', () => {
  const prevPath = current.path;
  current = read();
  listeners.forEach((l) => l());
  // Only a new page starts at the top. Links that just change a tab, filter or move on the same
  // page (?for=…, ?moves=…) keep the scroll position instead of jumping.
  if (current.path !== prevPath) window.scrollTo({ top: 0 });
});

export function useRoute() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
}

export function navigate(to: string) {
  window.location.hash = to;
}

/** Replace query without adding history entries or scrolling. */
export function replaceQuery(params: Record<string, string | undefined>) {
  const q = new URLSearchParams(current.query);
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === '') q.delete(k);
    else q.set(k, v);
  }
  const s = q.toString();
  const url = `#${current.path}${s ? '?' + s : ''}`;
  history.replaceState(null, '', url);
  current = read();
  listeners.forEach((l) => l());
}

export const movesParam = (sans: string[]) => sans.join(',');
export const parseMovesParam = (s: string | null) => (s ? s.split(',').filter(Boolean) : []);

export function href(path: string, params?: Record<string, string | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) if (v) q.set(k, v);
  const s = q.toString();
  return `#${path}${s ? '?' + s : ''}`;
}
