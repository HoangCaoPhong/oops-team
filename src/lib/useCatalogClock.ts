import { useSyncExternalStore } from 'react';
import { competitions } from '../data';
import { nextCutoff } from '../../server/deadlines.mjs';

// Refresh mounted results at a cutoff, including when resuming a background tab.
const snapshot = () => nextCutoff(competitions);
function subscribe(refresh: () => void) {
  let timer: number;
  function schedule() {
    window.clearTimeout(timer);
    timer = window.setTimeout(wake, Math.max(1, snapshot() - Date.now()));
  }
  function wake() {
    refresh();
    schedule();
  }
  schedule();
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('focus', wake);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('focus', wake);
  };
}
export function useCatalogClock() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
