# 05 — QA report (fase 3, iPhone 15 Pro reale, PWA standalone via USB)

Build verificata: 2.0.6 (round 1), 2.0.10 (round 2). Strumenti: `.claude/scripts/iphone/qa.sh` + `qa-lib.js` (cookbook in `.claude/docs/iphone-debug.md`).
Legenda: ✅ ok con evidenza · ⚠️ ok con riserva · ❌ non verificato/aperto.

## Checklist

| # | Voce | Esito | Evidenza / note |
|---|------|-------|-----------------|
| 1 | 5 tab, push/pop, swipe-back, blocco back-swipe browser | ✅ | Tab mantengono stato, re-tap = root; swipe da x=4 segue il dito e fa pop oltre soglia, torna indietro se breve; `touchstart` x<=5 `defaultPrevented`; console pulita |
| 2 | Gesture bloccate (pinch, doppio-tap, selezione, callout, drag, rubber-band) | ✅ | `visualViewport.scale=1`, meta `user-scalable=no`, `gesturestart/contextmenu/dragstart/selectstart` prevented, `overscroll-behavior:none`, body fixed. Copia consentita solo su `[data-copyable]` (selectstart non prevenuto, verificato 2.0.6) e input di testo |
| 3 | Tastiera (apertura, autofocus, CTA sopra tastiera, cambio campo, chiusura, sheet con tastiera) | ✅ | Screenshot reali con tastiera: Nuovo movimento, conto, filtri (Min/Max decimali), ricerca, login. Fix alla radice in `native/keyboard.ts` (`scrollFocusedIntoView` ignora lo slide-in e usa la banda visibile sopra il footer sticky). Rimossa la nostra accessory bar (duplicava quella iOS). Chiusura: tap fuori, swipe-down, Annulla/Fine |
| 3b | Tastiera su sheet rimanenti (categoria/prestito, Riconcilia, Holding, password, push) | ⚠️ | Non ripetuti uno a uno: usano lo stesso `Sheet` + `keyboard.ts`; non verificati a mano sul telefono |
| 4 | CRUD `[QA]`: crea, dettaglio, modifica, duplica, elimina+undo, bulk tag, swipe, context menu, offline->coda->sync | ✅ | Tutti eseguiti su DB reale; tag bulk verificato in DB; offline: banner, pill "1 in coda", toast, sync al ritorno (id 1430). Righe `[QA]` eliminate a fine test (4 righe) |
| 5 | Altro: 13 sottopagine, altezze tap, input >=16px, safe-area, contrasto, tema chiaro/scuro/auto | ✅ | Nessun overflow orizzontale, 0 input <16px, console pulita, `theme-color` aggiornato. "Tap<44" residui = falsi positivi (segmented/stepper/switch con hit area `::after`; swatch e delete passkey estesi a 44) |
| 5b | Patrimonio / Analisi | ⚠️ | Audit layout ok. Analisi mostra "Impossibile caricare": vedi note metriche |
| 6 | UpdateSheet con due build consecutive | ✅ | 2.0.0->2.0.1 e successive fino a 2.0.6; "Più tardi" lascia il SW in waiting senza reload; Info -> "Cerca aggiornamenti" riapre lo sheet |
| 7 | SyncSheet / InstallSheet / notifiche | ⚠️ | SyncSheet ok (nessun sync premuto). Bug trovato e corretto: crash "useSync must be used within SyncProvider" (schermo nero). InstallSheet e permesso push non verificati (app già installata, non inviato nulla) |
| 8 | a11y-audit / design-qa codice UI | ⚠️ | Verifica a runtime (ruoli, label, target, contrasto in chiaro/scuro). Non eseguito il passaggio completo degli scanner sul codice |
| – | Codice vecchio rimosso (pages/, components/, shadcn/Radix/vaul) | ✅ | Assenti in `frontend/src` e `package.json` |

## Feedback utente (priorità alta)

- Colori: tile icone neutre grigie (`.ui-tile`), `--warning` = accent, "ultima riga" amount in `--label`. Restano colorati (file di proprietà dell'altro agente): anello rosso e tile arancione in Oggi, grafici Analisi/Patrimonio.
- Safe area: navbar parte a `safe-area-top`, altezza 44, large title subito sotto; tab bar pill 56 a 20px dal bordo, contenuto scorre sotto il vetro, ultimo elemento raggiungibile (Esci a 662 < 717).
- Sheet: scrim solo a detent large (`:has(.nv-sheet[data-detent=large])`), picker di scelta ora `medium`, sfondo visibile; drag su header/contenuto verificato con swipe sintetici. `inert` sul root resta (non blocca il drag).
- Tastiera: vedi riga 3.

## Bug corretti

- Crash `useSync` fuori provider -> `Root` con `SyncProvider` attorno a `SheetHost`; nuovo `ErrorBoundary` (+ `CrashScreen`) evita lo schermo nero.
- Etichette dei grafici delle tab nascoste che trasparivano (`visibility: visible` -> `inherit` in `ui/data.tsx`, `moves.css`).
- Context menu su liste alte sotto la status bar -> clamp nella safe area (`native/overlays.tsx`).
- Tab bar troppo stretta (gap/pill/label), pill "offline" nascosta davvero quando non attiva.
- Nome utente non aggiornato dopo salvataggio profilo -> `updateUser` in `AuthContext`.
- `settings/index.tsx` usa `manageRows`; "1 selezionato" singolare; checkbox/radio non contano come input per la policy copia e non prendono focus (haptics).
- Oggi "ultimi 28 giorni" -> mese di calendario (backend `statsController.js` + footer "Dal 1° del mese" in `features/today/index.tsx`).

## Aperti / note

1. **Viewport anomalo (ambiente)**: `innerHeight=793` vs `screen.height=852`, striscia nera di 59px in basso, non risolvibile da codice. Probabile stato anomalo della finestra PWA: chiudere e rilanciare l'app (o riaggiungere alla Home). Il layout è coerente dentro 793.
2. **Metriche (altro agente)**: Analisi 404 su `/api/analytics/summary` finché il backend con le nuove route non è deployato (frontend in anticipo). Mia modifica a `statsController.js` (mese di calendario) potrebbe confliggere con la loro; footer in `today/index.tsx` modificato da me.
3. SyncSheet mostra codici d'errore grezzi (AMBIGUOUS_LOCAL_MATCH, ECONNABORTED) in rosso: cosmetico.
4. La barra accessoria di iOS (^ v ✓) non è nascondibile dal web.
5. Segmented control 32px con hit area estesa (non 44 visivi).
6. L'icona passkey del login è un'impronta (Fingerprint); considerare `ScanFace`.
7. Non verificati: reduced-motion, Dynamic Type, InstallSheet, push permission.

---

# Round 2 (build 2.0.7 -> 2.0.10, iPhone reale)

## Viewport / safe area (chiuso)
Causa reale: con `black-translucent` la finestra PWA era 793 px (852 - 59 di status bar) ma iOS dichiarava safe-area-top 59: mismatch, striscia nera in basso. Dopo la rimozione di `status-bar-style` + `#status-fill` (fix del coordinatore) la misura è coerente: `safe-area-top 0`, `innerHeight 793` = area sotto la status bar, tab bar a 20 px dal bordo inferiore (DOM 717-773, schermo 776-832), nessuna striscia nera (screenshot Oggi/Movimenti/Altro). Con tastiera un solo evento `visualViewport.resize` (793 -> 423), nessun salto.

## Numeri verificati sul telefono (vs 06-METRICS.md)
Oggi: liquidità 13.919,71; mese 1-10 dic spese 341,85, entrate 156,95, netto -184,90; ritmo 134% (255,87 di media); prestiti da riavere 1.172,50. Patrimonio: netto 39.517,52 = liquidità 13.919,71 + investimenti 23.728,45 + crypto 696,86 + crediti 1.172,50. Analisi: categorie Ristorante 267,19 (78%), Trasporti 32,10, Altro 22,67, Alimentari 19,89 (somma 341,85). Info "Come si calcola" ok. Scheda posizione (XMME.MI) ok con tastiera.

## Difetti trovati e risolti
1. Importi a 4 cifre senza separatore migliaia (1172,50 / 2072,51) -> `useGrouping: 'always'` in `ui/lib/format.ts` e SyncSheet.
2. Donut categorie arancione acceso (e alone arancione nella navbar) -> scala sobria accent + grigi (max 6 toni) in `seriesColor`; legenda "Altre" grigia.
3. Delta percentuali assurdi (1295,7%) -> ">1.000%" in `Delta`.
4. "Liquidità stimata a fine mese" in verde -> colore neutro (verde/rosso solo per segno).
5. SyncSheet / Banche / Sync mostravano codici grezzi -> `friendlyError()` con messaggi italiani.
6. Icona passkey login/sheet: Fingerprint -> ScanFace.
7. PushPermissionSheet: bottoni affiancati sproporzionati -> impilati a tutta larghezza.
8. UpdateSheet rimasto su "Aggiornamento..." (workbox reload ingoiato da Safari standalone) -> fallback `controllerchange` + timeout 4 s in `applyUpdate`; verificato 2.0.9 -> 2.0.10.
9. tsc: già pulito (sw.ts / api.ts a posto).

## Verifiche round 2
- Tastiera (con geometria misurata: campo visibile, CTA sopra la tastiera, nessuno scroll della pagina): Nuovo movimento (importo/titolo/nota), categoria, prestito, rimborso, password (3 campi), holding (screenshot), riconcilia (autofocus; con tastiera non provato a mano), ricerca/filtri (round 1). Tastiera chiusa senza chiudere lo sheet: ok (blur lascia lo sheet).
- Gesture: swipe-back da x=4 ok, touchstart sul bordo prevented, scale 1, no zoom; drag-down chiude sheet (1 -> 0); pull-to-refresh genera la richiesta di rete; long-press menu (round 1).
- InstallSheet (detent auto), PushPermissionSheet (solo apertura, non confermato), nessuna notifica inviata.
- Dynamic Type "Molto grande" + riduci movimento: 13 sottopagine senza overflow né input <16px; tab bar e titoli reggono (screenshot Movimenti). Impostazioni ripristinate.
- a11y a runtime su 5 tab: nessun controllo senza nome accessibile (barre dei grafici sono aria-hidden); target <44 solo segmented/chip/switch con area di tocco estesa.
- Console: nessun errore/warn; nessun overflow orizzontale.

## Residui
- Elenco categorie in Analisi senza pallino-colore legato alle fette (il donut ora è tonale).
- Versione mostrata in Info "2.0 (build)" senza patch; Server 2.0.7 finché il backend non è ridistribuito.
- Un form di Riconcilia (manage) e uno (wealth) duplicati: unificare.
- Non verificato a mano: tastiera nel solo sheet Riconcilia (manage) e prompt di salvataggio password di iOS (non toccabile da remoto).

---

# Round 3 (build 2.0.11)

Fatto:
- Deploy 2.0.11 (NavBar con `trailing` sulla riga del titolo large), applicato sul telefono via UpdateSheet (bundle BqWf2NZm).
- Movimenti (3 tasti: sync, filtri, selezione): tasti 44x44 sulla stessa riga del titolo, centrati verticalmente (dy 0), titolo non troncato, bordo destro a 383/393. Screenshot reale ok. Oggi/Conti: un tasto 44x44, dy 0.
- DB di produzione ripristinato da `backups/pre_redesign_20261209_2150.sql.dump` (backend fermato durante il restore): verificato 1218 movimenti / 6 conti / 17 categorie / 1 utente. Password di test non più presente.

Non completato (chiusura anticipata richiesta dal coordinatore):
- Controllo allineamento tasti su tutte le sottopagine e con titoli lunghi: lo script automatico ha misurato sempre la stessa pagina (script di test, non l'app); da rifare a mano.
- Riduzione dei testi (sottotitoli, footer, descrizioni): non eseguita.
- Misura posizione/altezza all'apertura di ogni sheet (con/senza tastiera): non eseguita; in round 1-2 sheet auto/medium/large verificati a vista (InstallSheet, Push, UpdateSheet compatti con sfondo visibile).
- Audit skeleton/loader/errori con rete lenta: non eseguito.
- Durante i test due sheet sono rimasti aperti dopo uno script interrotto (inert sul root): risolto con reload, da tenere d'occhio come possibile fragilità se l'utente interrompe a metà.
