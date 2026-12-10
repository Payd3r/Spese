# 05 — QA report (fase 3, iPhone 15 Pro reale, PWA standalone via USB)

Build verificata: 2.0.6. Strumenti: `.claude/scripts/iphone/qa.sh` + `qa-lib.js` (cookbook in `.claude/docs/iphone-debug.md`).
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
