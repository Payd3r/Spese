import { useState } from 'react';
import {
  Sheet, useSheet, useSheetControls, alert, confirm, actionSheet, confirmDiscard, useLongPressMenu,
  toast, toastUndo, haptic, Copyable, PullToRefresh, useNav, useKeyboard, useOnline,
} from '@/app';

function DemoSheet({ detent, depth = 0 }: { detent: 'medium' | 'large' | 'auto'; depth?: number }) {
  const { present } = useSheet();
  const { dismiss } = useSheetControls();
  const [v, setV] = useState('');
  return (
    <Sheet
      detent={detent} title={`Sheet ${detent} #${depth}`}
      leading={<button className="nv-textbtn" onClick={dismiss}>Annulla</button>}
      trailing={<button className="nv-textbtn is-bold" onClick={dismiss}>Salva</button>}
      onDismissAttempt={() => (v ? confirmDiscard() : true)}
      footer={<button className="nv-btn" onClick={() => { toast.success('Salvato'); dismiss(); }}>Salva</button>}
    >
      <div className="nv-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <input id="demo-in" value={v} onChange={(e) => setV(e.target.value)} placeholder="Titolo (scrivi per attivare il guard)" style={{ height: 44, borderRadius: 12, border: 0, padding: '0 12px', background: 'var(--fill-3)', fontSize: 16 }} />
        <input placeholder="Nota" style={{ height: 44, borderRadius: 12, border: 0, padding: '0 12px', background: 'var(--fill-3)', fontSize: 16 }} />
        <button className="nv-btn is-tinted" onClick={() => present(<DemoSheet detent="medium" depth={depth + 1} />)}>Apri sheet sopra</button>
        {detent !== 'auto' && Array.from({ length: 14 }, (_, i) => <div key={i} className="t-body nv-muted">Riga {i + 1}</div>)}
      </div>
    </Sheet>
  );
}

export default function DevPlayground() {
  const { present } = useSheet();
  const nav = useNav();
  const kb = useKeyboard();
  const online = useOnline();
  const lp = useLongPressMenu(() => [
    { label: 'Modifica', onSelect: () => toast('Modifica') },
    { label: 'Duplica', onSelect: () => toast('Duplica') },
    { label: 'Elimina', destructive: true, onSelect: () => toastUndo('Eliminato', () => toast('Ripristinato')) },
  ]);
  const B = ({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button className="nv-btn is-tinted" {...p}>{children}</button>;
  return (
    <PullToRefresh onRefresh={() => new Promise((r) => setTimeout(r, 1200))} style={{ paddingTop: 'var(--sat)' }}>
      <div className="nv-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingBottom: 140 }}>
        <h1 className="t-large-title" style={{ paddingTop: 12 }}>Playground</h1>
        <div className="t-footnote nv-muted">online {String(online)} · kb {kb.open ? kb.height : 'chiusa'} · tab {nav.tab}</div>
        <B onClick={() => present(<DemoSheet detent="medium" />)}>Sheet medium</B>
        <B onClick={() => present(<DemoSheet detent="large" />)}>Sheet large</B>
        <B onClick={() => present(<DemoSheet detent="auto" />)}>Sheet auto</B>
        <B onClick={async () => toast(String(await confirm({ title: 'Eliminare?', message: 'Azione di test', destructive: true, confirmLabel: 'Elimina' })))}>Confirm</B>
        <B onClick={() => alert({ title: 'Attenzione', message: 'Alert a un bottone' })}>Alert</B>
        <B onClick={async () => toast(String(await actionSheet({ title: 'Azioni', actions: [{ id: 'a', label: 'Modifica' }, { id: 'd', label: 'Elimina', destructive: true }] })))}>Action sheet</B>
        <B onClick={() => toast.success('Fatto')}>Toast</B>
        <B onClick={() => toastUndo('Movimento eliminato', () => toast('Annullato'))}>Toast con Annulla</B>
        <B onClick={() => haptic('success')}>Haptic</B>
        <B onClick={() => nav.push('/moves/42')}>Push /moves/42</B>
        <div className="nv-group" {...lp} style={{ margin: 0 }}><div className="nv-row"><div className="nv-row-main t-body">Tieni premuto: context menu</div></div></div>
        <div className="t-body">IBAN: <Copyable value="IT60X0542811101000000123456">IT60 X054 2811 1010 0000 0123 456</Copyable></div>
        <div className="t-body nv-muted">Questo testo non è selezionabile.</div>
        <textarea placeholder="Campo in fondo" style={{ height: 80, borderRadius: 12, border: 0, padding: 12, background: 'var(--fill-3)', fontSize: 16 }} />
      </div>
    </PullToRefresh>
  );
}
