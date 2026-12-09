import { useEffect, useRef } from 'react';
import { SheetCtx, sheetApis, sheetStore } from './store';
import { pushLayer } from '../history';

/** Renders every presented sheet; owns history layers and background inertness. */
export function SheetHost() {
  const sheets = sheetStore.use((s) => s.sheets);
  const known = useRef(new Set<string>());

  useEffect(() => {
    const ids = new Set(sheets.map((s) => s.id));
    sheets.forEach((s) => {
      if (known.current.has(s.id)) return;
      known.current.add(s.id);
      const bind = () => pushLayer(s.id, () => {
        const api = sheetApis.get(s.id);
        if (!api) return;
        api.attempt().then((ok) => { if (!ok && sheetApis.has(s.id)) bind(); });
      });
      bind();
    });
    known.current.forEach((id) => { if (!ids.has(id)) known.current.delete(id); });
    document.documentElement.classList.toggle('sheet-open', sheets.length > 0);
    const root = document.getElementById('nv-app-root');
    if (root) { if (sheets.length) root.setAttribute('inert', ''); else root.removeAttribute('inert'); }
  }, [sheets]);

  return (
    <div className="nv-sheet-host vv-box" data-open={sheets.length > 0}>
      {sheets.map((s, i) => (
        <SheetCtx.Provider
          key={s.id}
          value={{ id: s.id, index: i, covered: i < sheets.length - 1, isTop: i === sheets.length - 1 }}
        >
          {s.element}
        </SheetCtx.Provider>
      ))}
    </div>
  );
}
