import { useEffect } from 'react';

/**
 * While a lesson or training run is in progress, phones hide the app's top bar and bottom tabs
 * (see `body.focus` in index.css) so the board and the coach's explanation fit on one screen.
 */
export function useFocusMode(active: boolean) {
  useEffect(() => {
    if (!active) return;
    document.body.classList.add('focus');
    if (window.matchMedia('(max-width: 720px)').matches) window.scrollTo({ top: 0 });
    return () => document.body.classList.remove('focus');
  }, [active]);
}
