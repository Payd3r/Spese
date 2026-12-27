import { pop, navStore, switchTab } from './nav/store';
import { openNewTransaction } from './quick';
import { isDesktopViewport } from './useIsDesktop';

function isTypingTarget(el: EventTarget | null) {
  if (!(el instanceof Element)) return false;
  return !!el.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]');
}

function hasOverlayOpen() {
  const root = document.documentElement;
  return root.classList.contains('sheet-open') || !!document.querySelector('.nv-overlay-host .nv-ov');
}

/** Global keyboard shortcuts active on desktop viewports only. */
export function installDesktopShortcuts() {
  const onKey = (e: KeyboardEvent) => {
    if (!isDesktopViewport()) return;
    if (e.defaultPrevented || hasOverlayOpen()) return;

    // Alt + ArrowLeft: navigate back inside active stack
    if (e.altKey && !e.metaKey && !e.ctrlKey && e.key === 'ArrowLeft') {
      const s = navStore.get();
      if (s.stacks[s.active].length > 1) {
        e.preventDefault();
        pop();
      }
      return;
    }

    if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;

    if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      openNewTransaction('expense');
      return;
    }

    if (e.key === '/') {
      const activeScreen = document.querySelector<HTMLElement>('.nv-stack.is-active .nv-screen.is-top');
      const search = activeScreen?.querySelector<HTMLInputElement>('input[type="search"]');
      e.preventDefault();
      if (search) {
        search.focus();
        search.select();
      } else {
        switchTab('moves');
        window.setTimeout(() => {
          const el = document.querySelector<HTMLInputElement>('.nv-stack[data-tab="moves"] .nv-screen.is-top input[type="search"]');
          el?.focus();
        }, 80);
      }
    }
  };

  document.addEventListener('keydown', onKey);
  return () => document.removeEventListener('keydown', onKey);
}
