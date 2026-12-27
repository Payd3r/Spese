import { useEffect, useState } from 'react';

const DESKTOP_MQ = '(min-width: 1024px)';
const FINE_POINTER_MQ = '(hover: hover) and (pointer: fine)';

export function isDesktopViewport() {
  return typeof window !== 'undefined' && window.matchMedia(DESKTOP_MQ).matches;
}

export function isFinePointer() {
  return typeof window !== 'undefined' && window.matchMedia(FINE_POINTER_MQ).matches;
}

export function useIsDesktop() {
  const [desktop, setDesktop] = useState<boolean>(isDesktopViewport);
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_MQ);
    const sync = () => setDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return desktop;
}
