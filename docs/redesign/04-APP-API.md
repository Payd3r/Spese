# 04 — API di `app/` e `native/` (contratto per i feature-agent)

Import unico: `import { … } from '@/app'` (riesporta anche tutto `@/native`). Primitive visive da `@/ui`. Mai importare `pages/` o `components/` vecchi.
Verifica rapida: playground `/dev/native` e catalogo `/dev/ui` (solo DEV o `?dev=1`).

## 1. Schermate e rotte
Ogni feature dichiara le sue rotte in `features/<x>/routes.ts` (caricato automaticamente con `import.meta.glob`, nessun file centrale da toccare):
```ts
import { lazy } from 'react';
import { registerRoute } from '@/app';
registerRoute({ path: '/moves/:id', tab: 'moves', component: lazy(() => import('./Detail')) });
```
- `RouteDef { path: string; component: ComponentType<any>; tab?: 'today'|'moves'|'wealth'|'insights'|'more' }`. `tab` di default = primo segmento del path (`/`→today, `/moves…`→moves, … qualsiasi altro→more). Pattern: `:param`, `*`.
- Radici dei tab (già registrate dai segnaposto, il feature-agent sostituisce solo il componente): `/` today · `/moves` · `/wealth` · `/insights` · `/more`. Sottorotte: `/moves/:id`, `/moves/review`, `/more/accounts`, `/more/categories`, … `/banking/callback` (tab more).
- Il componente riceve `{ params, query: URLSearchParams, ...props }` (props = secondo argomento di `nav.push`). Disegna da sé `<Page>` + `<NavBar>` di `@/ui` (la shell fornisce solo il contenitore a schermo intero, sfondo opaco, stack/animazioni/swipe-back).
- Hook dentro una schermata: `useRoute()` → `{ params, query, path, props, isTop, isActive, depth }`; `useScreenActive()` → true solo se la schermata è visibile (per sospendere polling/refetch).
- Stato preservato: gli stack di ogni tab restano montati al cambio tab. Tap sul tab attivo = pop-to-root, o scroll-to-top se già in root (la shell cerca `[data-scroll-root]`, messo da `ui/Page`).
- Il tab bar resta visibile nelle schermate pushate (come iOS). Ha badge: `setTabBadge('moves', n | null)` (es. n. da rivedere), `setTabBadge('more', n)` (errori sync).

## 2. Navigazione — `useNav()`
```ts
const nav = useNav();            // anche non-hook: import { nav } from '@/app'
nav.push('/moves/12', { from: 'today' }) // push su stack del tab proprietario (cambia tab se serve)
nav.pop(); nav.replace(path, props?); nav.popToRoot(tab?); nav.switchTab('wealth');
nav.present(<MySheet/>)          // = presentSheet
nav.tab; nav.canGoBack; nav.path
```
Push: parallax -30% + ombra, **swipe-back interattivo** dal bordo sinistro (24px) automatico, URL e `history` sincronizzati (deep link `/moves/123`; `?tx=ID` da push notification apre `/moves/ID`). Il back del browser/gesto di sistema pop-pa lo stack, non esce dall'app.
Nuovo movimento (ovunque): `openNewTransaction('expense'|'income'|'transfer'|'loan', ctx?)`. Il feature **moves** registra la factory in `routes.ts`: `registerNewTransaction((kind, ctx) => <TransactionSheet kind={kind} {...ctx} />)`; il “+” della tab bar (tap = spesa, long-press = menu Spesa/Entrata/Giroconto/Prestito) la usa.
Indicatore sync per le navbar: `<SyncIndicator />` (cerchio che ruota / pallino coda / cloud-off; tap → SyncSheet). `openSyncSheet()`, `openInstallSheet()`, `openUpdateSheet()`.

## 3. Sheet
```tsx
const { present, dismiss, dismissAll } = useSheet();
present(<MySheet onPick={…} />);   // → id; da fuori React: presentSheet(el)

function MySheet() {
  const { dismiss, requestDismiss } = useSheetControls();   // dismiss() = chiude senza guard
  return (
    <Sheet
      detent="medium" // 'medium' (~56%, trascinabile a large) | 'large' | 'auto' (altezza contenuto, default)
      title="Nuovo movimento"
      leading={<button className="…" onClick={dismiss}>Annulla</button>}
      trailing={…}
      footer={<Button …>Salva</Button>}        // sticky, resta SOPRA la tastiera; il contenuto scrolla
      onDismissAttempt={() => (dirty ? confirmDiscard() : true)}  // false/Promise<false> blocca drag/scrim/Esc/back
      dismissible={true} hideGrabber noScroll expandable onClosed={…}
    >…contenuto…</Sheet>
  );
}
```
Comportamento: grabber 36×5, raggio 38, drag con velocity + rubber-band, drag-down chiude (solo se scrollTop=0), medium→large trascinando su; con tastiera aperta passa a large; stack di sheet (quello sotto scala 0.93 e si scurisce); `inert` sullo sfondo, focus trap + restore, Esc, entry di history (back chiude il sheet). Attributo `data-no-sheet-drag` su un elemento = non avvia il drag (es. slider orizzontali).
Il corpo ha scroll proprio (`overscroll-behavior: contain`); per liste lunghe basta metterle dentro. Il footer può contenere `ui/Button` (max 1 primario).

## 4. Conferme, action sheet, menu contestuali (Promise-based)
```ts
await confirm({ title, message?, confirmLabel?, cancelLabel?, destructive? }) : boolean      // Alert 270px
await alert({ title, message?, buttons?: {label,value?,style?:'default'|'cancel'|'destructive'}[] }) : value|undefined
await actionSheet({ title?, message?, actions: [{id?,label,icon?,destructive?,disabled?,onSelect?}], cancelLabel? }) : id|null
await confirmDestructive({ title, message?, label? }) : boolean    // "Elimina" in action sheet (preferito per i delete)
await confirmDiscard() : boolean                                   // per onDismissAttempt
await contextMenu({ anchor: HTMLElement, actions, preview? })      // blur + clone anteprima + menu 250px, icone a destra
const lp = useLongPressMenu(() => [{ label:'Modifica', onSelect }, …]);  <Row {...lp} />   // long-press 420ms + haptic
```
Azione "Copia": `onSelect: () => copyText(tx.title)` (feedback toast + haptic).

## 5. Toast, haptics, clipboard
```ts
toast('Salvato'); toast.success(…); toast.error(…); toast('Offline', { kind:'offline', duration });
toastUndo('Movimento eliminato', () => restore(), { label?: 'Annulla', duration?: 5000 });   // swipe-giù per chiudere
haptic('light'|'medium'|'selection'|'success'|'error')   // no-op fuori da iOS 18; setHapticsEnabled(bool) per Aspetto
<Copyable value="IT60…" label="IBAN copiato">testo</Copyable>   // long-press (o copyOnTap) copia; abilita selezione
copyText(text, label?)
```
Politica: `user-select:none` globale, callout/link-preview/drag disattivati, `copy` negato fuori da input e `[data-copyable]`; `.selectable` riabilita la selezione. L'utente copia solo via `Copyable`/azione "Copia".

## 6. Tastiera, online, pull-to-refresh, tema
- `useKeyboard()` → `{ open, height, field }`. CSS: `--vv-h`, `--vv-top`, `--kb-h`, `--acc-h` (44px con accessory bar), `--app-h`, classe `html.kb-open`. Il layout è dentro `.vv-box` (= visual viewport), quindi niente salti. Accessory bar (‹ › Fine) automatica quando un campo di testo è a fuoco. Blur su drag verso il basso / tap fuori / "Fine". Per focus programmatico: `focusNoScroll(el)`, `scrollFocusedIntoView(el?)`. Tab bar nascosta con tastiera. Campi: font ≥16px (ui lo garantisce).
- `useOnline()` → boolean reale (navigator + ping `/health`); lo stato coda/sync è in `useSync()` (`contexts/SyncContext`: `isFullyOnline, isSyncing, pendingCount, hasPending, triggerSync, lastSyncResult`). `OfflineBanner` (pillola sopra la tab bar) e il toast "salvato offline" li gestisce la shell/il feature (`toast('Salvato offline', {kind:'offline'})`).
- Pull-to-refresh: `<Page onRefresh>` di `ui` (già implementato da ds). In alternativa `usePullToRefresh(scrollRef, onRefresh)` → `{pull, refreshing, progress}` e `<PullToRefresh onRefresh>` (contenitore con scroll).
- Tema: `setTheme('auto'|'light'|'dark')`, `setAccent('blue'|…)`, `getTheme()`, `getAccent()` (localStorage `ui_theme`/`ui_accent`, aggiornano `<html data-theme data-accent>` e `theme-color`).

## 7. PWA / aggiornamenti / auth
- `registerType:'prompt'`: `usePwaUpdate()` → `{ needRefresh, checking, lastCheck, version, build, check(), apply(), present() }`. All'arrivo di un nuovo SW appare da solo l'**UpdateSheet** ("Aggiornamento disponibile", note da `app/releaseNotes.ts`, [Aggiorna ora] [Più tardi]); "Aggiorna ora" = flush coda offline (max 6s) → `SKIP_WAITING` → reload. Controllo update: apertura, ritorno in foreground, ogni 30 min. In Altro→Info: `check().then(ok => ok ? openUpdateSheet() : toast('App aggiornata'))`; versione: `APP_VERSION`, `APP_BUILD`.
- `SyncSheet` (`openSyncSheet()`): stato connessione, coda offline live (elenco, scarta singola/tutta, "Riprova ora"), stato banche (solo `GET /banking/status`), AI (esegui), Kraken/prezzi (aggiorna). Il feature settings può estenderla; non fa mai `POST /banking/*`.
- `InstallSheet` (`openInstallSheet()`, `isStandalone()`, `isIOS()`): proposto una sola volta su iOS Safari non installata.
- Auth: `AuthGate` mostra splash → `features/auth` (default export = schermata login a tutto schermo, usa `useAuth()`) → app. Un 401 qualsiasi emette `auth:unauthorized` → torna al login **senza reload**. `AuthContext` espone `loginWithPasskey`, `logout`, `isAuthenticated`; il feature auth può aggiungere `login(credentials)` all'AuthContext (modifica additiva). `toast` di sonner non esiste più: usare `@/native` toast.

## 8. Cose da sapere
- La shell NON disegna navbar né safe-area top: lo fanno `ui/NavBar` + `ui/Page` (`tabbar` prop per il padding in basso).
- z-index: schermate 0 · tab bar 20 · sheet 40 · menu/action sheet/accessory 50 · toast 60 · alert 70.
- Un sheet aperto da una schermata sopravvive al pop di quella schermata (gli sheet sono globali): chiudere esplicitamente.
- Niente `react-router`: tutto passa da `nav`/`registerRoute`. `Link`/`useNavigate` non esistono più.
