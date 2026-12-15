---
name: cattura-screen
description: Quando l'utente scrive «cattura screen», «screen», «fammi uno screen» o chiede di vedere lo schermo dell'iPhone, esegue lo screenshot reale via USB e lo guarda. Costo minimo di token.
---

# cattura-screen

1. Esegui UNA sola volta `.claude/scripts/iphone/screen.sh` (riavvia usbmuxd e ritenta da solo; stampa soltanto il percorso del PNG).
2. `Read` del percorso stampato (immagine 1179×2556).
3. Rispondi breve (2-4 righe): cosa si vede, e se l'utente ha detto cosa guardare, solo quello.

Regole: nessun altro comando, nessuna esplorazione, mai `pkill`. Se lo script stampa ERRORE, riportalo in una riga e fermati (cavo USB 3.0, telefono sbloccato, «Autorizza»). Non toccare l'app in produzione: solo guardare.
