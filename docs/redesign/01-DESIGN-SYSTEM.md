# 01 — Design system (contratto A↔B↔feature)

Look: iOS 26 Liquid Glass. Contenuto prima; barre/sheet/controlli flottanti = vetro. Un solo accent. Tipografia SF (system font). Temi: **dark (default OLED)**, light, auto (`data-theme="dark|light"` su `<html>`, auto = prefers-color-scheme). Accent configurabile in Aspetto (blu default, + verde, arancio, viola, rosa) via `--accent`.

## Token CSS (in `styles/tokens.css`, nomi VINCOLANTI)
Colori semantici (dark / light):
`--bg` #000 / #F2F2F7 · `--bg-grouped` #000 / #F2F2F7 · `--surface` #1C1C1E / #FFFFFF · `--surface-2` #2C2C2E / #F2F2F7 · `--surface-3` #3A3A3C / #E5E5EA
`--label` #FFF / #000 · `--label-2` rgba(235,235,245,.60) / rgba(60,60,67,.60) · `--label-3` rgba(235,235,245,.30) / rgba(60,60,67,.30) · `--label-4` rgba(235,235,245,.18) / rgba(60,60,67,.18)
`--separator` rgba(84,84,88,.65) / rgba(60,60,67,.29) · `--fill` rgba(120,120,128,.36) / rgba(120,120,128,.20) · `--fill-2` rgba(120,120,128,.32)/.16 · `--fill-3` .24/.12
`--accent` #0A84FF / #007AFF · `--accent-soft` accent @16% · `--positive` #30D158 / #34C759 · `--negative` #FF453A / #FF3B30 · `--warning` #FF9F0A / #FF9500
Palette categorie (12): `--c-red --c-orange --c-yellow --c-green --c-mint --c-teal --c-cyan --c-blue --c-indigo --c-purple --c-pink --c-brown --c-gray` (valori iOS system colors dark/light).
Vetro: `--glass-bg` rgba(28,28,30,.62) / rgba(255,255,255,.66) · `--glass-blur` saturate(180%) blur(24px) · `--glass-border` rgba(255,255,255,.10)/rgba(0,0,0,.06) · `--glass-highlight` inset 0 .5px 0 rgba(255,255,255,.14) · `--scrim` rgba(0,0,0,.4).
Layout: `--sat --sar --sab --sal` (= env(safe-area-inset-*)), `--vv-h` (altezza visualViewport, scritta da `native/keyboard`), `--kb-h` (altezza tastiera, 0 se chiusa), `--tabbar-h` 49px + sab, `--navbar-h` 44px + sat, `--page-x` 16px.
Raggi: `--r-xs 8 --r-sm 10 --r-md 14 --r-lg 20 --r-xl 26 --r-sheet 38 --r-pill 999`.
Spaziatura 4pt: `--s-1 4 --s-2 8 --s-3 12 --s-4 16 --s-5 20 --s-6 24 --s-8 32`.
Motion: `--ease-spring cubic-bezier(.32,.72,0,1)` `--ease-out cubic-bezier(.22,1,.36,1)` `--dur-1 150ms --dur-2 250ms --dur-3 400ms`. `prefers-reduced-motion` → solo fade.
Z-index: `--z-page 0 --z-nav 10 --z-tabbar 20 --z-sheet 40 --z-menu 50 --z-toast 60 --z-alert 70`.

## Tipografia (classi utility `t-*`, tracking incluso, tabular-nums sui numeri)
`t-large-title` 34/41 700 -0.4 · `t-title1` 28/34 700 · `t-title2` 22/28 600 · `t-title3` 20/25 600 · `t-headline` 17/22 600 · `t-body` 17/22 · `t-callout` 16/21 · `t-subhead` 15/20 · `t-footnote` 13/18 · `t-caption` 12/16 · `t-caption2` 11/13 · `t-amount-hero` 48/52 700 (numeri grandi, tabular). Font: `-apple-system, "SF Pro Text", system-ui`. Importi: `Intl.NumberFormat('it-IT',{style:'currency'})`; centesimi in `label-2` più piccoli nell'hero.

## Primitive `ui/` (export da `ui/index.ts`) — API minima
- Layout: `Page` (scroll container, `overscroll-behavior:contain`, padding safe + tabbar), `NavBar` (large title che collassa a 17px centrato con blur al scroll; slot leading/trailing/`search`), `Section`/`List`/`Row` (gruppi inset raggio 14-16, righe ≥44px, separatore inset, `Row` con leading icon tile colorata 29px raggio 7, title/subtitle, value, accessory chevron/switch/check, stati `:active`), `Card`, `Stack`.
- Controlli: `Button` (primary/tinted/plain/destructive; sizes large 50/medium 44/small 32; loading), `IconButton` (glass circle 44), `Segmented` (h32 raggio 9, thumb animato), `Switch` 51×31, `Stepper`, `Slider`, `Chip`/`Pill`, `Badge`, `Avatar`/`IconTile`, `ProgressBar`/`Ring`.
- Campi: `Field` (label, errore inline, hint), `TextField`, `AmountField` (display grande, inputMode decimal, formattazione it-IT, segno, valuta), `TextArea` (auto-grow), `SearchField` (pill h36, "Annulla"), `DateField` (apre sheet con picker a ruota/calendario nativo-like), `SelectRow` (apre picker sheet). Tutti: font ≥16px, `enterKeyHint`, `autoComplete`, `inputMode` corretti, niente zoom; comunicano focus a `native/keyboard`.
- Feedback: `Skeleton`, `Spinner` (piccolo, mai a pagina intera), `EmptyState` (icona 48 + titolo + riga + CTA), `InlineError`, `Toast` content, `Banner`.
- Dati: `Money` (importo colorato pos/neg, formattato), `Delta`, `Sparkline` (SVG), `BarChart`, `LineChart` (con scrub touch + valore), `DonutChart`, `StackedBar`, `Heatmap`; tutti SVG leggeri, colori da token, `aria-label` riassuntivo. NIENTE recharts nelle nuove schermate.
- Icone: `Icon name=…` (mappa su lucide + set categorie esistente: icone categoria arrivano dal DB come `lucide:Nome` o emoji legacy → `CategoryIcon` fa il fallback).
- Helpers: `lib/format.ts` (money, date relative "Oggi/Ieri/lun 3 dic", compact numbers), `lib/colors.ts` (categoria→token).
Catalogo visuale su rotta `/dev/ui` (solo con `import.meta.env.DEV` o `?dev=1`).

## Regole visive
Titoli grandi sinistra; importi allineati a destra tabular; max 1 bottone primario per schermata/sheet; destructive sempre in action sheet; liste raggruppate per giorno con header sticky in vetro; grafici sobri monocromatici + accent (i colori categoria solo nel donut/legenda); contrasto ≥4.5:1; niente ombre pesanti (solo hairline + glass-highlight); niente FAB, hamburger, tooltip, hover.


## Round 4 (DS) — aggiunte
- **NavBar**: barra compatta 44px (+sat) sticky; senza `leading/back` il large title è tirato su sotto la riga vuota della barra (`.is-merged`, margin-top −36px) e i `trailing` vivono SOLO nella barra (scivolano dalla riga del titolo alla linea centrale della barra durante lo scroll, niente duplicati/salti). Vetro leggero (`--bg` 74% + blur 20) e hairline compaiono tra 14 e 36px di scroll; titolo piccolo centrato in cross-fade col large.
- **Tab bar**: icona 24 + etichetta 10pt SEMPRE visibili su tutti i tab; l'attivo cambia solo colore/sfondo (nessun layout shift). Icone `TabToday/TabMoves/TabWealth/TabInsights/TabMore` custom.
- **Icone custom** (`ui/icons/custom.tsx`, registry in `ui/icons/index.ts`, API invariata `<Icon name>`): `AppLogo`, `Wallet`, `Home`, `ShoppingCart`, `ShoppingBag`, `Car`, `Utensils`, `Receipt`, `PiggyBank`, `Plane`, `Banknote`, `Sync` (+ `Tab*`). Sovrascrivono i glifi lucide omonimi (anche le categorie salvate nel DB come `lucide:Home` ecc.). Griglia 24, stroke 1.75, round cap/join.
- **Sheet/alert/action sheet**: raggi concentrici con lo schermo (`--screen-r` 55). Sheet flottante inset `--sheet-m` 8 → raggio 47 (angoli alti e bassi uguali); action sheet idem (gruppo 47, Annulla a pillola); alert `--r-alert` 34. Con tastiera aperta (`html.kb-open`) lo sheet si aggancia alla tastiera: full width, angoli bassi 0, alti 38.
- **Menu/context menu**: padding 6, voci 44px con label `flex:1` e icona in box 24×24 centrata verticalmente (`.nv-menu-label`, `.nv-menu-ico`).
- **ProgressBar**: raggio sempre pieno (= height), fill con `min-width = height` se >0, `display:block; align-self:stretch`. Nuove props `label` + `valueLabel` (riga sopra la barra, baseline, gap 6): usarle al posto di label ad hoc.
- **Money**: la classe tono (`t-positive/t-negative`, da `colored`, nuova prop `tone="positive|negative|neutral"` o `className`) sta sul wrapper: segno, intero, virgola, centesimi e simbolo sono tutti colorati (hero incluso). Hero senza tono: centesimi/simbolo in `label-2`.
- **Skeleton** (`ui/skeletons.tsx`, export da `@/ui`): `Skeleton` (shimmer sobrio via transform, statico con reduced-motion), `SkeletonRow {leading,subtitle,value,titleWidth}`, `SkeletonList {count,…}` (= `ui-list`), `SkeletonSection {title,action,count,…}` (= `Section`), `SkeletonCard {lines,height,children}` (= `Card`), `SkeletonChart {kind:'line'|'bar'|'donut',height,axis,legend}` (stessa altezza di Line/Bar/Donut), `SkeletonHero {label,caption,align}` (riga 52px come `t-amount-hero`). Le barre stanno in line-box con la line-height reale → zero layout shift. `SkeletonRows` resta come alias di `SkeletonList`.
- **Splash**: `#splash` inline in `index.html` (sfondo chiaro/scuro da `data-theme` + `prefers-color-scheme`, logo wallet 92pt centrato). `native/splash.ts` → `hideSplash()` (idempotente, fade 260ms poi rimuove il nodo, fallback automatico a 3s dall'avvio), `isSplashVisible()`; ri-esportati da `@/native`. Startup image iOS in `public/apple-splash-{w}-{h}.png` (dark) e `apple-splash-light-{w}-{h}.png` (light) per 11 formati iPhone, link con media query `prefers-color-scheme` in `index.html`.
