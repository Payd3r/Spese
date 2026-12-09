import { useSyncExternalStore } from 'react';

/** Minimal external store (no deps). */
export function createStore<T>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  const get = () => state;
  const set = (next: Partial<T> | ((s: T) => T)) => {
    const value = typeof next === 'function' ? (next as (s: T) => T)(state) : { ...state, ...next };
    if (value === state) return;
    state = value;
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  const use = <S = T>(selector: (s: T) => S = (s) => s as unknown as S): S =>
    useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
  return { get, set, subscribe, use };
}
