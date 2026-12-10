# Controllo e screenshot iPhone da Linux

Portato dal progetto Vobis. Telefono: iPhone 15 Pro (393×852 CSS px, DPR 3). L'app gira in locale su `http://127.0.0.1:8093` (nginx del docker-compose).

## Screenshot reale (metodo rapido)
Scrivere **«cattura screen»** o `/cattura-screen <cosa guardare>` → `.claude/scripts/iphone/screen.sh` salva `output/iphone/screen.png` (schermo di sistema reale: barra di stato, blur, overlay) e lo si guarda con `Read`.
Requisiti: iPhone su **porta USB 3.0**, sbloccato, «Autorizza» toccato, **Modalità Sviluppo ON** (Impostazioni → Privacy e sicurezza). Lo script riavvia `usbmuxd` da solo (serve `sudo -n systemctl restart usbmuxd` nei sudoers) e ritenta.

## Emulazione senza telefono
`.claude/scripts/iphone/shot.sh [URL] [nome] [--full-page]` → WebKit Playwright con profilo iPhone 15 Pro, output `output/iphone/<nome>.png`. Browser: `npx -y playwright@1.65.2 install webkit`. Non copre safe-area reale, PWA standalone, push, passkey.

## DOM/JS/console dell'iPhone reale (CDP)
1. `.claude/scripts/iphone/ios-inspect.sh` (terminale dedicato) → `http://localhost:9222/json`.
2. `.claude/tools/pmd3/bin/python .claude/scripts/iphone/cdp-shot.py [out.png]` cattura la tab visibile (meno fedele di `screen.sh`).
Richiede Ispezione web ON (Impostazioni → App → Safari → Avanzate) e pagina aperta.

## Debug compatto (consigliato)
`dbg.sh audit | console [sec] [--reload] | eval '<js>' | tabs` (opz. `--url-contains STR`): avvia il server CDP in background (timeout 30 min, log in `output/iphone/.cdp.log`) e stampa output minimale. Richiede Ispezione web ON e pagina aperta.

## Setup su un'altra macchina
```bash
python3 -m venv .claude/tools/pmd3 && .claude/tools/pmd3/bin/pip install pymobiledevice3 websockets
sudo apt install libimobiledevice-utils usbmuxd
.claude/scripts/iphone/doctor.sh
```
`.claude/tools/`, `settings.local.json` e `output/` sono in `.gitignore`.

## Avvertenze
- Mai `pkill -9` su `idevice*`/pmd3: processi bloccati sull'USB appendono shell e chat. Usare `timeout`.
- Non usare `ios_webkit_debug_proxy`: fallisce con iOS 17+.
- Se `idevice_id -l` è vuoto: `sudo -n systemctl restart usbmuxd`, poi ricollega il cavo.
- Non dichiarare «verificato su iPhone» se hai usato solo l'emulazione WebKit.

## Cookbook flussi PWA (iPhone reale, via CDP)
Strumenti: `.claude/scripts/iphone/qa.sh '<js>'` inietta `qa-lib.js` (oggetto `window.Q`) nella tab `spese.andrea-mauri` e valuta `<js>` (async, usare `return`). `dbg.sh eval` ora usa `userGesture:true`. Non esiste un modo per generare tocchi *reali* (nessun HID via USB): si simulano a livello DOM.
- **Tap**: `await Q.tap(el)` = pointerdown+touchstart, pausa, pointerup+touchend, `click`. `Q.byText('Salva')` trova un bottone visibile per testo/aria-label (attenzione ai duplicati: «Salva» vs «Salva e nuovo», «Esci» in lista vs action sheet: filtrare per contenitore).
- **Swipe / swipe-back / drag sheet**: `await Q.swipe(x1,y1,x2,y2,{steps,dt,release:false})` emette touchstart/move/end e pointer*; funziona con i gestori JS dell'app (swipe-back dal bordo `x<24`, swipe riga, drag sheet, dismiss tastiera). Un swipe con `release` che finisce oltre soglia esegue l'azione (es. full-swipe = Elimina!). Long-press: `await Q.press(el, 700)` (touchstart, attesa, touchend, senza click) apre il context menu.
- **Tastiera**: l'unico modo per aprirla è `element.focus()` in un eval **sincrono** con `userGesture:true` (vale solo dentro il task dell'eval: niente `await` prima del focus). Es.: `dbg.sh eval 'document.querySelector(".nv-tab-add").click(),1'` apre lo sheet e la tastiera (l'autofocus avviene nello stesso task). Dopo `await` il gesto è perso → la tastiera non si apre. Scrivere: `Q.type(el, 'testo')` (focus + setter nativo + eventi input/change).
- **Screenshot con tastiera/barre**: `screen.sh` + `Read output/iphone/screen.png` (schermo di sistema). La tastiera iOS 26 mostra sempre la propria barra (^ v ✓) sopra: non è nascondibile da web.
- **Offline**: `Object.defineProperty(navigator,'onLine',{get:()=>false}); window.fetch=()=>Promise.reject(new TypeError('x')); XMLHttpRequest.prototype.send=function(){setTimeout(()=>this.dispatchEvent(new ProgressEvent('error')),10)}; dispatchEvent(new Event('offline'))`. Ripristino: `location.reload()` (la coda IndexedDB sopravvive e si sincronizza al ritorno online).
- **Aggiornamento PWA**: dopo il deploy `reg.update()` (`navigator.serviceWorker.getRegistration()`) mostra l'UpdateSheet; «Aggiorna ora» ricarica.
- **Verifiche gesti (sintetiche)**: `touchstart` cancelabile a `x<24` → `defaultPrevented`; `gesturestart`, `contextmenu`, `dragstart` → prevented; `visualViewport.scale===1`.
- **Limiti**: nessun pinch/doppio-tap reale (si verifica solo la prevenzione degli eventi e il viewport `user-scalable=no`); le sheet di sistema (autofill password/Face ID) non sono toccabili; `innerHeight` può risultare 59px sotto `screen.height` se l'app installata ha uno stato finestra anomalo (rilanciare la PWA dalla Home); non premere sync/banche/push in produzione.
- Gotcha: `dbg.sh` itera tutte le tab ispezionabili (Vobis, Nesso…): usare `--url-contains spese.andrea-mauri` (già in `qa.sh`).
