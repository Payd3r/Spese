/**
 * History layers: every "back-able" thing (pushed screen, sheet, alert) owns one history entry.
 * Browser back / popstate closes the top layer; programmatic closing pops the entry silently.
 */
type Layer = { id: string; onBack: () => void; dead?: boolean };
const layers: Layer[] = [];
let ignore = 0;
let installed = false;

function popTopDead() {
  while (layers.length && layers[layers.length - 1].dead) {
    layers.pop();
    ignore++;
    history.back();
  }
}

export function installHistory() {
  if (installed) return;
  installed = true;
  history.replaceState({ ...(history.state || {}), d: 0 }, '');
  window.addEventListener('popstate', () => {
    if (ignore > 0) { ignore--; return; }
    const d = (history.state && history.state.d) || 0;
    while (layers.length > d) {
      const l = layers.pop()!;
      if (!l.dead) l.onBack();
    }
    popTopDead();
  });
}

export function pushLayer(id: string, onBack: () => void, url?: string) {
  layers.push({ id, onBack });
  history.pushState({ d: layers.length }, '', url ?? location.href);
}

/** Remove a layer because the UI closed it (not because of popstate). */
export function popLayer(id: string) {
  const i = layers.findIndex((l) => l.id === id);
  if (i < 0) return;
  if (i === layers.length - 1) {
    layers.pop();
    ignore++;
    history.back();
    popTopDead();
  } else {
    layers[i].dead = true;
  }
}

export function hasLayer(id: string) { return layers.some((l) => l.id === id); }

export function replaceUrl(url: string) {
  if (location.pathname + location.search !== url) history.replaceState(history.state, '', url);
}
