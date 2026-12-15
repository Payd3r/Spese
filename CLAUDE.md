# tracking-spese — istruzioni per Claude Code

- Rispondi in italiano; codice e commit in inglese tecnico.
- **«cattura screen»** (o «screen», «fammi uno screen») → skill `cattura-screen`: esegui `.claude/scripts/iphone/screen.sh`, `Read` del PNG, risposta breve, nessun altro comando.
- Controllo/debug iPhone (iPhone 15 Pro, 393×852 @3x): skill `iphone-debug`, doc in `.claude/docs/iphone-debug.md`. App locale su `http://127.0.0.1:8093`.
## Skill: uso automatico (l'utente NON deve nominarle né dare comandi)
Stack: React + Vite SPA + Tailwind/Radix (PWA iPhone, tema scuro "liquid glass" monocromatico in `frontend/src/index.css`). Ad ogni richiesta, scegli e invoca da solo le skill giuste con `Skill`, PRIMA di scrivere codice; non chiedere conferma e non dire all'utente quali usi (al massimo una riga a fine lavoro).

| Se la richiesta riguarda… | Invoca (in quest'ordine) |
|---|---|
| nuova schermata/componente/restyling/form/sheet/lista/animazione | `ios-build-workflow` → `ios-design` (+ `react-best-practices` se scrivi React non banale) |
| PWA: installazione, manifest, icone, push, service worker, safe-area, tastiera, «in Safari va, installata no» | `ios-pwa` |
| transizioni tra pagine / animazioni di route | `react-view-transitions` |
| bug visivo/layout/scroll/tocchi, «sul telefono si vede…» | `iphone-debug` (usa `dbg.sh audit` e `console` PRIMA di uno screenshot) |
| «screen», «fammi vedere» | `cattura-screen` |
| lentezza, bundle grosso, re-render | `react-best-practices` + `senior-frontend` |
| prima di dichiarare finita una UI | `design-qa` + `a11y-audit`; revisione di codice UI: `web-design-guidelines` |
| tipografia/gerarchia da rifinire | `frontend-design` (ios-design ha la precedenza sul look) |

Regole d'oro: look sempre nativo iOS (`ios-design` vince su ogni altra skill); verifica sul telefono reale via USB quando collegato (`.claude/scripts/iphone/dbg.sh audit|console|eval`, poi al massimo UNO screenshot); token: `Grep` mirato + `Read` con offset, `Edit` piccole, output con `| tail`, nessun sub-agent per cose già coperte. Se il telefono non è collegato, dillo e usa l'emulazione WebKit senza scrivere «verificato su iPhone».
Risposte: brevi per default (cosa cambiato in ≤5 righe, niente preamboli). `caveman` solo se richiesto.
- Mai `pkill -9` su processi `idevice*`/pmd3; usa `timeout`.
