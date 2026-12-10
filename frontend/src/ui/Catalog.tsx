import { useState } from 'react';
import { Page } from './Page';
import { NavBar } from './NavBar';
import { Section, Row, Card, Stack } from './layout';
import { Button, IconButton, Segmented, Switch, Stepper, Slider, Chip, Badge, IconTile, ProgressBar, Ring, Avatar } from './controls';
import { TextField, AmountField, TextArea, SearchField, DateField, SelectRow } from './fields';
import { Skeleton, Spinner, EmptyState, InlineError, Banner } from './feedback';
import { SkeletonRows, SkeletonRow, SkeletonList, SkeletonSection, SkeletonCard, SkeletonChart, SkeletonHero } from './skeletons';
import { Money, Delta, Sparkline, LineChart, BarChart, DonutChart, StackedBar, Heatmap } from './data';
import { Icon, CategoryIcon } from './Icon';
import { applyAppearance, ACCENTS, CATEGORY_TOKENS, type AccentName } from './lib/colors';
import { formatDayRelative, toISODate } from './lib/format';

const series = Array.from({ length: 30 }, (_, i) => 1200 + Math.sin(i / 3) * 180 + i * 22);
const days = series.map((_, i) => `${i + 1} dic`);
const months = ['G', 'F', 'M', 'A', 'M', 'G', 'L', 'A', 'S', 'O', 'N', 'D'].map((l, i) => ({ label: l, value: 400 + ((i * 137) % 600) }));
const slices = [{ label: 'Casa', value: 820 }, { label: 'Cibo', value: 430 }, { label: 'Trasporti', value: 210 }, { label: 'Svago', value: 160 }];

/** Visual catalog of the design system. Mount on /dev/ui (DEV or ?dev=1). */
export default function Catalog() {
  const [theme, setTheme] = useState<'dark' | 'light' | 'auto'>('dark');
  const [accent, setAccent] = useState<AccentName>('blue');
  const [seg, setSeg] = useState('exp');
  const [sw, setSw] = useState(true);
  const [step, setStep] = useState(2);
  const [sl, setSl] = useState(40);
  const [chip, setChip] = useState('all');
  const [txt, setTxt] = useState('');
  const [amt, setAmt] = useState('1234.5');
  const [note, setNote] = useState('');
  const [q, setQ] = useState('');
  const [date, setDate] = useState(toISODate(new Date()));
  const [sel, setSel] = useState('a');
  const [loading, setLoading] = useState(false);

  const set = (t: typeof theme, a: AccentName) => { setTheme(t); setAccent(a); applyAppearance({ theme: t, accent: a }); };

  return (
    <Page tabbar={false} onRefresh={() => new Promise((r) => setTimeout(r, 1200))}>
      <NavBar title="Design system" subtitle="Catalogo /dev/ui" trailing={<IconButton icon="Plus" label="Aggiungi" />} search={<SearchField value={q} onChange={setQ} />} />

      <Section title="Aspetto">
        <div className="ui-row"><Segmented aria-label="Tema" value={theme} onChange={(t) => set(t, accent)} options={[{ value: 'dark', label: 'Scuro' }, { value: 'light', label: 'Chiaro' }, { value: 'auto', label: 'Auto' }]} className="" /></div>
        <div className="ui-row" style={{ gap: 12 }}>
          {ACCENTS.map(a => <Chip key={a} selected={a === accent} onClick={() => set(theme, a)}>{a}</Chip>)}
        </div>
      </Section>

      <Section title="Tipografia" list={false}>
        <Card><Stack gap={4}>
          <div className="t-large-title">Large title</div><div className="t-title1">Title 1</div><div className="t-title2">Title 2</div><div className="t-title3">Title 3</div>
          <div className="t-headline">Headline</div><div className="t-body">Body</div><div className="t-callout">Callout</div><div className="t-subhead">Subhead</div>
          <div className="t-footnote">Footnote</div><div className="t-caption">Caption</div><div className="t-caption2">Caption 2</div>
        </Stack></Card>
      </Section>

      <Section title="Importi" list={false}>
        <Card><Stack gap={8}>
          <Money hero value={12847.35} />
          <Money hero value={-1284.35} colored /><Money hero value={4210.07} colored sign="always" />
          <Stack dir="h" gap={12} align="center"><Money value={-42.9} colored /><Money value={1250} sign="always" colored /><Delta value={0.124} /><Delta value={0.08} inverse /><Delta value={-35.2} mode="money" /></Stack>
        </Stack></Card>
      </Section>

      <Section title="Righe" footer="Footer della sezione, 13pt.">
        <Row leading={<IconTile icon="Wallet" color="blue" />} title="Conto corrente" subtitle="Fineco" value="€ 3.420,10" accessory="chevron" onClick={() => {}} />
        <Row leading={<IconTile icon="Utensils" color="orange" />} title="Ristoranti" subtitle="Cibo" accessory="check" onClick={() => {}} />
        <Row leading={<IconTile icon="🍕" color="gradient-pink" />} title="Categoria con emoji legacy" onClick={() => {}} />
        <Row title="Notifiche" accessory={<Switch checked={sw} onChange={setSw} aria-label="Notifiche" />} />
        <Row title="Elimina conto" destructive onClick={() => {}} />
        <SelectRow label="Categoria" value={sel === 'a' ? 'Casa' : undefined} onPress={() => setSel(sel === 'a' ? 'b' : 'a')} />
        <SelectRow label="Valuta" options={[{ value: 'EUR', label: 'Euro' }, { value: 'USD', label: 'Dollaro' }]} selected="EUR" onSelect={() => {}} />
        <DateField value={date} onChange={setDate} />
      </Section>

      <Section title="Icone categoria" list={false}>
        <div className="cat-block"><Stack dir="h" gap={10} wrap>
          {CATEGORY_TOKENS.map(c => <IconTile key={c} icon="Tag" color={c} size={40} />)}
          <IconTile icon="lucide:Pizza" color="red" size={40} soft /><Avatar name="Andrea Mauri" /><CategoryIcon icon="🛒" size={28} /><Icon name="Wallet" />
        </Stack></div>
      </Section>

      <Section title="Pulsanti" list={false}>
        <Stack gap={12}>
          <Button fullWidth>Salva</Button>
          <Button fullWidth variant="tinted">Tinted</Button>
          <Button fullWidth variant="gray" size="medium">Gray medium</Button>
          <Button fullWidth variant="destructive" size="medium">Elimina</Button>
          <Stack dir="h" gap={12} align="center" wrap>
            <Button variant="plain" size="small">Plain</Button><Button size="small">Small</Button>
            <Button size="medium" loading={loading} onClick={() => { setLoading(true); setTimeout(() => setLoading(false), 1500); }}>Loading</Button>
            <Button disabled size="medium">Disabled</Button>
            <IconButton icon="Search" label="Cerca" /><IconButton icon="Filter" label="Filtri" badge={3} variant="tinted" />
          </Stack>
        </Stack>
      </Section>

      <Section title="Controlli" list={false}>
        <Card><Stack gap={16}>
          <Segmented<string> aria-label="Tipo" value={seg} onChange={setSeg} options={[{ value: 'exp', label: 'Spesa' }, { value: 'inc', label: 'Entrata' }, { value: 'tr', label: 'Giro' }]} />
          <Stack dir="h" gap={16} align="center" justify="space-between"><Switch checked={sw} onChange={setSw} aria-label="Switch" /><Stepper value={step} onChange={setStep} min={0} max={9} label="Quantità" /><span className="t-body tabular">{step}</span></Stack>
          <Slider label="Soglia" value={sl} onChange={setSl} />
          <Stack dir="h" gap={8} wrap align="center">
            {['all', 'exp', 'inc'].map(c => <Chip key={c} selected={chip === c} onClick={() => setChip(c)}>{c}</Chip>)}
            <Chip onRemove={() => {}}>Filtro</Chip><Badge tone="accent">3</Badge><Badge tone="negative">9+</Badge><Badge tone="positive">OK</Badge><Badge dot tone="warning">avviso</Badge>
          </Stack>
          <ProgressBar value={0.62} aria-label="62%" />
          <ProgressBar value={0.04} height={8} tone="positive" label="Restituito" valueLabel="€ 40 / € 1.000" />
          <ProgressBar value={0.8} height={4} tone="negative" label="Budget" valueLabel="80%" />
          <Stack dir="h" gap={16}><Ring value={0.72} aria-label="72%"><span className="t-footnote">72%</span></Ring><Ring value={1.2} tone="negative" size={44} stroke={5} /></Stack>
        </Stack></Card>
      </Section>

      <Section title="Campi" list={false}>
        <Stack gap={16}>
          <AmountField value={amt} onChange={setAmt} sign="expense" label="Importo" onCurrencyPress={() => {}} />
          <TextField label="Titolo" value={txt} onChange={setTxt} placeholder="Es. Spesa Esselunga" clearable hint="Suggerimento breve" />
          <TextField label="Con errore" value="abc" onChange={() => {}} error="Valore non valido" />
          <TextArea label="Note" value={note} onChange={setNote} placeholder="Aggiungi una nota" />
          <InlineError>Errore inline</InlineError>
        </Stack>
      </Section>

      <Section title="Feedback" list={false}>
        <Stack gap={12}>
          <Banner tone="warning" title="Sei offline" message="Le modifiche verranno sincronizzate al ritorno online." />
          <Banner tone="negative" title="Sync fallita" action={<Button size="small" variant="tinted">Riprova</Button>} onDismiss={() => {}} />
          <Card><Stack dir="h" gap={12} align="center"><Spinner label="Caricamento" /><Skeleton width={120} height={14} /></Stack></Card>
          <SkeletonRows count={3} />
          <Card><EmptyState icon="Inbox" title="Nessun movimento" message="Aggiungi la prima spesa." action={<Button size="medium">Nuovo movimento</Button>} /></Card>
        </Stack>
      </Section>

      <Section title="Icone custom" list={false}>
        <Card><div className="cat-block"><Stack dir="h" gap={18} wrap>
          {['AppLogo', 'Wallet', 'Home', 'ShoppingCart', 'ShoppingBag', 'Car', 'Utensils', 'Receipt', 'PiggyBank', 'Plane', 'Banknote', 'Sync', 'TabToday', 'TabMoves', 'TabWealth', 'TabInsights', 'TabMore'].map((n) => <Icon key={n} name={n} size={28} label={n} />)}
        </Stack></div></Card>
      </Section>

      <Section title="Skeleton" list={false}>
        <Stack gap={16}>
          <SkeletonHero />
          <SkeletonCard lines={2}><SkeletonChart kind="line" /></SkeletonCard>
          <SkeletonCard lines={1}><SkeletonChart kind="bar" /></SkeletonCard>
          <SkeletonCard lines={1}><SkeletonChart kind="donut" legend={3} /></SkeletonCard>
          <SkeletonSection count={3} />
          <SkeletonList count={2} leading={false} subtitle={false} />
          <div className="ui-list"><SkeletonRow leading="circle" /></div>
        </Stack>
      </Section>

      <Section title="Grafici" list={false}>
        <Stack gap={16}>
          <Card><Stack gap={8}><div className="t-footnote t-label-2">Sparkline</div><Sparkline values={series} aria-label="Ultimi 30 giorni" /></Stack></Card>
          <Card><Stack gap={8}><div className="t-footnote t-label-2">Line chart (trascina)</div><LineChart values={series} labels={days} format={(v) => `€ ${Math.round(v)}`} /></Stack></Card>
          <Card><Stack gap={8}><div className="t-footnote t-label-2">Bar chart (tieni premuto)</div><BarChart data={months} highlight={11} format={(v) => `€ ${Math.round(v)}`} /></Stack></Card>
          <Card><DonutChart slices={slices} legend format={(v) => `€ ${v}`}><div className="t-footnote t-label-2">Totale</div><div className="t-headline">€ 1.620</div></DonutChart></Card>
          <Card><StackedBar segments={slices} legend /></Card>
          <Card><Heatmap values={Array.from({ length: 28 * 3 }, (_, i) => (i % 5 === 0 ? 0 : (i * 7) % 11))} /></Card>
        </Stack>
      </Section>
      <p className="t-footnote t-label-2" style={{ textAlign: 'center', padding: 16 }}>{formatDayRelative(new Date())}</p>
    </Page>
  );
}
