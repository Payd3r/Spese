# Redesign totale — Roadmap, piani, regole (fonte di verità per tutti gli agenti)

## GOAL (si chiude SOLO quando tutta la checklist in fondo è spuntata con evidenza)
Riscrivere da zero design system + PWA di tracking-spese: app iPhone **indistinguibile da un'app nativa iOS** (iOS 26 "Liquid Glass"), con
navigazione, sheet, tastiera, gesti, copia/selezione, zoom e back-swipe **interamente controllati dalla PWA** (niente comportamenti del browser).
Verificata sull'**iPhone reale via USB** (produzione `https://spese.andrea-mauri.duckdns.org`, build ridistribuita con docker). A fine lavoro il DB di produzione viene **ripristinato** dal backup.

## Stato di partenza
- Stack: React 18 + Vite + Tailwind + react-query + Dexie (offline) + vite-plugin-pwa(injectManifest `src/sw.ts`). Backend Express+Postgres (`backend/`), single-user (`andreamauri2013`), login solo passkey.
- UI vecchia (shadcn/Radix, BottomNav, pagine in `frontend/src/pages`, `components`) = **da buttare**. Si **riusa il data layer**: `src/lib/api.ts`, `db.ts`, `sync.ts`, `cacheManager.ts`, `contexts/AuthContext|SyncContext`, `types/api.ts` (puoi correggerli/estenderli, mai romperli).
- Backup DB pre-lavoro: `backups/pre_redesign_20261209_2150.sql.dump` (pg_dump -Fc, db `tracking_spese_prod`, user `tracking_user_prod`, container `tracking-spese-db`).

## Architettura target (cartelle e proprietà — ogni agente scrive SOLO nei suoi path)
```
frontend/src/
  ui/            design system: primitive visive (agente A)
  native/        gesti, tastiera, haptics, selezione, back-swipe, sheet engine, stack nav (agente B)
  app/           shell: App, router, TabBar, SheetHost, ToastHost, UpdateSheet, SyncSheet, registro schermate (agente B)
  features/<x>/  una cartella per area funzionale (agenti fase 2)
  lib/ contexts/ types/   data layer esistente (condiviso; modifiche additive)
  styles/        tokens.css, base.css (agente A)
docs/redesign/   questi documenti
```
Rimuovere alla fine: `pages/`, `components/` (vecchi), `components/ui/` shadcn, dipendenze Radix/vaul/shadcn non più usate.

## Fasi e agenti (orchestrazione)
| Fase | Agente | Output | Dipende da |
|---|---|---|---|
| 0 | orchestratore | backup, docs, IA, piano | – |
| 1A | **ds** | tokens + `ui/*` primitive + `styles/*` + `/dev/ui` catalogo | docs 01 |
| 1B | **native** | `native/*`, `app/*` shell, stack-nav, sheet engine, tastiera, gesti, SW prompt-update, manifest/index.html | docs 01,03 |
| 1C | **backend** | login con credenziali + cambio password + `/api/app/*` utili; test | – |
| 2 | **today**, **moves**, **wealth**, **insights**, **manage**, **settings**, **auth** | `features/*` (vedi 02) | 1A+1B(+1C) |
| 3 | **qa** + orchestratore | build, deploy docker, test su iPhone reale, fix, pulizia codice morto, ripristino DB | tutto |
Ogni agente fase 2 usa gli hook/API di `app/` e `ui/`; se manca una primitiva la chiede all'orchestratore (non la duplica).

## Regole comuni
- Italiano per UI, inglese tecnico per codice/commit. Nessun hex sparso: solo token CSS (`01-DESIGN-SYSTEM.md`). TypeScript strict-ish, nessun `any` gratuito.
- Niente emoji come icone; icone = `lucide-react` (stroke 1.75) o SF-like SVG in `ui/icons`.
- Ogni schermata: stato loading (skeleton), vuoto, errore, offline. Tutti i target ≥44px, input font ≥16px. Rispetta `prefers-reduced-motion`.
- **Produzione = DB reale**: i test creano dati marcati con titolo che inizia con `[QA]`; MAI chiamare `POST /banking/auth|sync|exchange` né simulare/forzare import bancari; niente push reali a terzi. Kraken/prezzi solo letture.
- Build check: `cd frontend && npx vite build 2>&1 | tail -5` e `npx tsc --noEmit -p . 2>&1 | tail`.
- Non fare `git commit` (lo fa l'orchestratore). Non toccare file fuori dal proprio path senza dirlo nel report finale.
- Report finale dell'agente: ≤15 righe: file creati, API esposte (firme), cosa resta, problemi.

## Checklist di chiusura GOAL (l'orchestratore spunta con evidenza: output comando / screenshot reale)
- [ ] Backup DB presente e verificato (`pg_restore --list`)
- [ ] Design system `ui/*` completo + catalogo `/dev/ui`
- [ ] Shell nativa: tab bar 5 tab + "+" staccato, stack nav con swipe-back interattivo, sheet detent medio/pieno
- [ ] Gesti bloccati: pinch-zoom, double-tap zoom, selezione/callout/link preview, drag immagini, rubber-band pagina, back-swipe del browser
- [ ] Copia solo dove consentito (`data-copyable`/azione "Copia") — verificato su telefono
- [ ] Tastiera: apertura/chiusura nei sheet (sheet sale, input visibile, chiusura su drag/scroll/Fine, nessun salto layout) — verificato su telefono con screenshot reale con tastiera
- [ ] Login credenziali (+ passkey mantenuta) — login con credenziali provato sul telefono
- [ ] Oggi · Movimenti(+dettaglio, filtri, bulk, swipe, context menu) · Patrimonio · Analisi · Altro (conti, categorie, prestiti, ricorrenti, tag, sync, banche, AI, notifiche, sicurezza, aspetto, info)
- [ ] Sheet: nuovo movimento (spesa/entrata/giro), pickers, filtri, form conto/categoria/prestito/rimborso/ricorrente, riconcilia, holding, centro sincronizzazioni, aggiornamento app, guida installazione, permessi notifiche, conferme (action sheet)
- [ ] Offline: creazione movimento offline → coda → sync al ritorno online (indicatore + sheet)
- [ ] Aggiornamento PWA: bottom sheet "Aggiornamento disponibile" (prompt, mai reload a sorpresa) — provato con 2 build consecutive
- [ ] Tema scuro/chiaro/auto, Dynamic Type base, reduced-motion
- [ ] a11y-audit + design-qa + `dbg.sh audit` puliti; console pulita
- [ ] Vecchia UI e dipendenze morte rimosse; build verde; deploy in produzione
- [ ] DB di produzione RIPRISTINATO dal backup (verifica conteggi: tx 1218, acc 6, cat 17, loans 51, holdings 6, tags 1)
- [ ] Commit(s) puliti
