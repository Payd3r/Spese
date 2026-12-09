import { ChevronUp, ChevronDown } from 'lucide-react';
import { useKeyboard, blurActive, focusSibling, hasSibling } from './keyboard';
import { haptic } from './haptics';

/** Glass bar above the keyboard: ‹ › between fields + "Fine". */
export function KeyboardAccessory() {
  const kb = useKeyboard();
  const show = kb.open && kb.field;
  const prev = show && hasSibling(-1);
  const next = show && hasSibling(1);
  return (
    <div className={`nv-kb-acc glass ${show ? 'is-on' : ''}`} aria-hidden={!show} {...(!show ? ({ inert: '' } as object) : {})}>
      <div className="nv-kb-nav">
        <button aria-label="Campo precedente" disabled={!prev} onPointerDown={(e) => e.preventDefault()} onClick={() => { haptic('selection'); focusSibling(-1); }}><ChevronUp size={22} /></button>
        <button aria-label="Campo successivo" disabled={!next} onPointerDown={(e) => e.preventDefault()} onClick={() => { haptic('selection'); focusSibling(1); }}><ChevronDown size={22} /></button>
      </div>
      <button className="nv-kb-done t-headline" onPointerDown={(e) => e.preventDefault()} onClick={() => blurActive()}>Fine</button>
    </div>
  );
}
