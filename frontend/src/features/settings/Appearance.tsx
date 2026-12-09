import { useState } from 'react';
import { Section, Row, Segmented, Switch, Icon, Slider } from '@/ui';
import { applyAppearance, ACCENTS, type AccentName } from '@/ui/lib/colors';
import { setTheme, getTheme, setAccent, getAccent, setHapticsEnabled, isHapticsEnabled, haptic, type ThemeMode } from '@/app';
import { SubPage, Tile } from './shared';
import { TEXT_SIZES, getTextSize, setTextSize, getReduceMotion, setReduceMotion, type TextSize } from './appearance';

const ACCENT_LABEL: Record<AccentName, string> = { blue: 'Blu', green: 'Verde', orange: 'Arancio', purple: 'Viola', pink: 'Rosa' };

export default function Appearance() {
  const [theme, setT] = useState<ThemeMode>(getTheme());
  const [accent, setA] = useState<AccentName>(getAccent() as AccentName);
  const [ts, setTs] = useState<TextSize>(getTextSize());
  const [hap, setHap] = useState(isHapticsEnabled());
  const [rm, setRm] = useState(getReduceMotion());

  const pickTheme = (v: ThemeMode) => { setT(v); setTheme(v); applyAppearance({ theme: v }); };
  const pickAccent = (v: AccentName) => { setA(v); setAccent(v); applyAppearance({ accent: v }); haptic('selection'); };
  const idx = TEXT_SIZES.findIndex((t) => t.value === ts);

  return (
    <SubPage title="Aspetto">
      <Section title="Tema" footer="Auto segue l'impostazione di iOS.">
        <div className="st-field-row">
          <Segmented<ThemeMode> aria-label="Tema" value={theme} onChange={pickTheme}
            options={[{ value: 'auto', label: 'Auto' }, { value: 'light', label: 'Chiaro' }, { value: 'dark', label: 'Scuro' }]} />
        </div>
      </Section>

      <Section title="Colore principale">
        <div className="st-swatches" role="radiogroup" aria-label="Colore principale">
          {ACCENTS.map((a) => (
            <button key={a} type="button" role="radio" aria-checked={accent === a} aria-label={ACCENT_LABEL[a]} className={`st-swatch pressable${accent === a ? ' is-on' : ''}`}
              style={{ ['--sw' as string]: `var(--c-${a === 'pink' ? 'pink' : a})` }} onClick={() => pickAccent(a)}>
              {accent === a && <Icon name="Check" size={18} strokeWidth={3} />}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Dimensione testo" footer={`${TEXT_SIZES[idx].label}. Si applica a tutta l'app.`}>
        <div className="st-field-row">
          <Slider label="Dimensione testo" min={0} max={TEXT_SIZES.length - 1} step={1} value={idx} valueText={TEXT_SIZES[idx].label}
            onChange={(i) => { const v = TEXT_SIZES[i].value; setTs(v); setTextSize(v); }} />
        </div>
        <div className="st-textsize-preview"><span className="t-body">Anteprima: Spesa supermercato</span><br /><span className="t-footnote t-label-2">Oggi · Conto principale</span></div>
      </Section>

      <Section title="Interazione" footer="Il feedback aptico richiede iOS 18 o successivo.">
        <Row leading={<Tile icon="Smartphone" color="green" />} title="Feedback aptico" accessory={<Switch aria-label="Feedback aptico" checked={hap} onChange={(v) => { setHap(v); setHapticsEnabled(v); if (v) haptic('medium'); }} />} />
        <Row leading={<Tile icon="Wind" color="cyan" />} title="Riduci movimento" subtitle="Meno animazioni di transizione" accessory={<Switch aria-label="Riduci movimento" checked={rm} onChange={(v) => { setRm(v); setReduceMotion(v); }} />} />
      </Section>
    </SubPage>
  );
}
