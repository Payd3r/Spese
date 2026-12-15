---
name: iphone-debug
description: Verifica e debug di tracking-spese su iPhone 15 Pro dall'host Linux — screenshot WebKit mobile, console/rete via Playwright (npx playwright), ispezione dell'iPhone reale via USB. Usare per bug di layout/safe-area/PWA/scroll/tocchi, regressioni mobile o quando serve «vedere» la UI.
---

# iphone-debug

Riferimento completo: `.claude/docs/iphone-debug.md`. Per scrivere la UI usa anche `ios-design`, `ios-pwa`, `ios-build-workflow`.

## Debug rapido sul telefono reale (USB, poche centinaia di token)
`.claude/scripts/iphone/dbg.sh` (avvia da solo il CDP; pagina/PWA aperta, telefono sbloccato):
- `dbg.sh audit` → JSON: standalone, safe-area, overflow-x, target <44px, input <16px, viewport.
- `dbg.sh console 5 --reload` → solo errori/warn/HTTP≥400, deduplicati («pulito» se nulla).
- `dbg.sh eval '<js>'` → risultato JSON.
- `dbg.sh tabs`; filtro tab: `dbg.sh --url-contains 8093 audit`.
Ordine: audit → console → (solo per il giudizio visivo) `screen.sh`.

Flusso operativo:

1. **Stato ambiente**: `.claude/scripts/iphone/doctor.sh` (non modifica nulla).
2. **Cattura rapida**: `.claude/scripts/iphone/shot.sh http://127.0.0.1:8093/<route> <nome>` poi `Read` del PNG (1179×2556). Per pagine lunghe `--full-page`.
3. **Controlli minimi**: nulla sotto la Dynamic Island/home indicator, nessuno scroll orizzontale, target ≥44px, input ≥16px, nessuna sovrapposizione fixed/sheet, nessun errore in console.
4. **Bug iOS-only** (safe-area reale, PWA standalone, barra di stato, push, passkey, tastiera, Low Power): l'emulazione non basta. Proponi la verifica sul telefono sul dominio HTTPS dell’app oppure il livello 3 USB di `iphone-debug.md`.
5. **Riporta onestamente**: scrivi «verificato in WebKit emulato iPhone 15 Pro» oppure «non verificato su iPhone reale»; mai «verificato su iPhone» senza telefono.

Con bug logici usa anche `systematic-debugging`; per performance `performance-optimization`.
