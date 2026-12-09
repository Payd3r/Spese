import { Share, SquarePlus, Smartphone } from 'lucide-react';
import { Sheet } from '@/native/sheet/Sheet';
import { useSheetControls, presentSheet } from '@/native/sheet/store';
import { createElement } from 'react';

export const isStandalone = () =>
  (navigator as unknown as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

function InstallSheet() {
  const { dismiss } = useSheetControls();
  return (
    <Sheet detent="auto" title="Installa l'app" trailing={<button className="nv-textbtn is-bold" onClick={dismiss}>Fine</button>}>
      <div className="nv-pad">
        <div className="nv-hero">
          <div className="nv-hero-ico"><Smartphone size={30} strokeWidth={1.75} /></div>
          <div className="t-footnote nv-muted">Aggiungila alla schermata Home per usarla a tutto schermo, offline e con le notifiche.</div>
        </div>
        <div className="nv-steps">
          <div className="nv-step"><span className="nv-step-n">1</span><div className="t-body">Apri questa pagina in <b>Safari</b> e tocca <Share size={17} style={{ display: 'inline', verticalAlign: '-3px' }} /> Condividi.</div></div>
          <div className="nv-step"><span className="nv-step-n">2</span><div className="t-body">Scorri e scegli <SquarePlus size={17} style={{ display: 'inline', verticalAlign: '-3px' }} /> <b>Aggiungi alla schermata Home</b>.</div></div>
          <div className="nv-step"><span className="nv-step-n">3</span><div className="t-body">Tocca <b>Aggiungi</b> e apri l'app dall'icona.</div></div>
        </div>
      </div>
    </Sheet>
  );
}

export function openInstallSheet() { return presentSheet(createElement(InstallSheet)); }

/** Show the guide once, only on iOS Safari outside standalone. */
export function maybeSuggestInstall() {
  if (!isIOS() || isStandalone()) return;
  try {
    if (localStorage.getItem('install_hint_seen')) return;
    localStorage.setItem('install_hint_seen', '1');
  } catch { /* ignore */ }
  window.setTimeout(openInstallSheet, 2500);
}
