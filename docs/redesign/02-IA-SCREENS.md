# 02 — Information architecture, schermate, sheet, azioni

Dati disponibili (API già esistenti, vedi `frontend/src/lib/api.ts`): conti (kind liquidity|investment, valuta, saldo, riconciliazione) · categorie (income/expense, icona/colore, excludeFromTotals, usageCount) · movimenti (importo, valuta originale, titolo, nota, data, categoria, conto, tag AI, stato "da rivedere", sorgente banca/PayPal, `clientRequestId` offline) · giroconti · prestiti (51; attivi/chiusi, rimborsi, conversione da movimento) · stats dashboard (periodo day/week/month/year, trend, categorie) · analytics (savings-rate, fees, month-forecast, spending-pace, ricorrenti CRUD) · patrimonio (net worth, holdings, storico, Kraken, prezzi, settings) · AI (tag CRUD, bulk tag, review inbox confirm/correct, status/run/reprocess) · banking (status, sessions, aspsps, sync) · push · currencies/convert · passkey + (nuovo) credenziali.

## Tab bar (5 + "+")
**Oggi · Movimenti · Patrimonio · Analisi · Altro** — e "+" staccato (nuovo movimento).

## 1. OGGI (`features/today`) — stack root `/`
NavBar large "Oggi" + data; trailing: indicatore sync (apre SyncSheet).
Sezioni (ordine): **Hero liquidità** (saldo totale liquidità grande, delta mese, sparkline 30g; tap → Patrimonio) · **Questo mese** (spesa/entrate/netto con ring spending-pace vs media, previsione fine mese da `month-forecast`) · **Da rivedere** (card se `review/count`>0: "N movimenti da confermare" → Inbox AI sheet/pagina) · **In arrivo** (ricorrenti prossime scadenze) · **Conti** (scroll orizzontale snap di carte conto con saldo; tap → dettaglio conto) · **Ultimi movimenti** (5, tap→dettaglio, "Vedi tutti") · **Categorie del mese** (top 5 barre) · **Prestiti aperti** (totale da riavere, se >0).
Azioni: pull-to-refresh, long-press su un movimento = context menu, selettore periodo (Segmented Giorno/Sett/Mese/Anno) sul blocco "Questo mese".

## 2. MOVIMENTI (`features/moves`) — `/moves`
NavBar large "Movimenti" + SearchField collassabile nella navbar; trailing: filtri (badge n. attivi), seleziona.
Lista raggruppata per giorno (header sticky vetro con totale giorno), riga: icona categoria colorata, titolo, conto·categoria·tag, importo; badge "da rivedere"/"in attesa sync"/banca. **Scroll infinito** + skeleton. Chip rapide sopra la lista (Tutti · Spese · Entrate · Giroconti · Da rivedere · questo mese).
Swipe riga: trailing = Elimina (rosso, con undo toast) / Modifica; leading = Duplica / Tag. Long-press = ContextMenu (Modifica, Duplica, Copia importo, Copia titolo, Tag…, Elimina).
**Modalità selezione** (bulk): barra azioni in vetro in basso: Tag (BulkTagSheet), Categoria, Elimina, "Seleziona tutto".
**Sheet filtri** (`FiltersSheet`): periodo (preset + intervallo con DateField), tipo, conti (multi), categorie (multi con ricerca), importo min/max, tag, solo da rivedere/offline, ordinamento. Filtri persistiti e riassunti in chip rimovibili.
**Dettaglio movimento** (push `/moves/:id`): importo hero, categoria/conto/data/note/tag/sorgente (banca, PayPal, valuta originale+cambio), azioni: Modifica (sheet), Duplica, Cambia categoria, Tag, Copia (azioni esplicite), Elimina (action sheet). Se "da rivedere": Conferma / Correggi.
**Nuovo/Modifica movimento** (`TransactionSheet`, aperto dal "+" ovunque): Segmented Spesa/Entrata/Giro; `AmountField` grande autofocus (tastiera decimale), titolo con suggerimenti (merchant_rules/ultimi titoli), `SelectRow` Categoria (CategoryPickerSheet a griglia con ricerca e recenti), Conto (AccountPicker), Data (default oggi, DateField), Nota, Tag, valuta alternativa con conversione live; per Giro: da/a conto + importo origine/destinazione; CTA "Salva" sopra tastiera; "Salva e aggiungi altro"; offline → coda con toast "Salvato offline".
**Inbox AI** (`/moves/review`, anche sheet): card per movimento con categoria/tag suggeriti, [Conferma] [Correggi] swipe, "Conferma tutti".

## 3. PATRIMONIO (`features/wealth`) — `/wealth`
NavBar large "Patrimonio"; trailing: aggiorna (sync Kraken+prezzi).
**Hero net worth** (totale, delta 24h/30g, `LineChart` scrubbabile con range 1M/3M/6M/1A/Tutto) · **Composizione** (donut: liquidità / investimenti / crypto / altro + legenda) · **Holdings** (lista: simbolo, quantità, prezzo, valore, P/L%, sorgente Kraken/manuale; tap → HoldingSheet: modifica quantità/costo medio, nota) · **Conti** (liquidità per conto, tap → dettaglio conto con movimenti filtrati, Riconcilia saldo sheet) · **Prestiti da riavere** (link a Prestiti) · stato Kraken (ultimo sync, configurato) · impostazioni patrimonio (obiettivi/valuta base da `wealth/settings`).

## 4. ANALISI (`features/insights`) — `/insights`
NavBar large "Analisi"; Segmented periodo (Mese/Trim./Anno) + frecce mese.
**Entrate vs uscite** (bar chart per mese + netto) · **Tasso di risparmio** (`savings-rate`) · **Categorie** (donut + lista ordinata con % e delta vs periodo prec.; tap → Movimenti filtrati) · **Ritmo di spesa** (`spending-pace`: oggi vs media) · **Previsione fine mese** · **Commissioni** (`fees`: totale annuo, per mese, voci) · **Ricorrenti** (lista con totale mensile, link a gestione) · **Top merchant/tag** · heatmap giorni di spesa. Tutto con stati vuoti e skeleton.

## 5. ALTRO (`features/manage` + `features/settings`) — `/more`
Lista iOS Settings-like in sezioni:
- Profilo (avatar+nome+email, valuta default) → ProfilePage
- **Gestione**: Conti (`/more/accounts`: lista con saldo, kind, form sheet crea/modifica, riconcilia, elimina con conferma) · Categorie (`/more/categories`: spese/entrate segmented, riordino visivo, form con IconPicker + ColorPicker, escludi dai totali, elimina con migrazione utilizzi) · Prestiti (`/more/loans`: attivi/chiusi, dettaglio con rimborsi, nuovo prestito, aggiungi rimborso, chiudi, converti da movimento, elimina) · Ricorrenti (`/more/recurring` CRUD: nome, importo, giorno, categoria, conto) · Giroconti (storico) · Tag (CRUD, rinomina, elimina)
- **Sincronizzazione**: Centro sincronizzazioni (SyncSheet) · Banche (`/more/banks`: sessioni Enable Banking con stato/scadenza consenso, collega nuova banca = picker ASPSP→redirect, elimina sessione; sync manuale ON/OFF protetto) · Kraken & prezzi · AI (stato, esegui ora, riprocessa intervallo, modello) · Webhook (mostra URL/chiave copiabile con "Copia")
- **Notifiche**: stato permesso, attiva (sheet esplicativo→ permesso), disattiva, test
- **Sicurezza**: passkey (registra/elenco), **password** (imposta/cambia), sessioni, esci
- **Aspetto**: tema (Auto/Chiaro/Scuro), accent, dimensione testo, haptics ON/OFF, reduce motion
- **Info**: versione/build, Cerca aggiornamenti (UpdateSheet), installazione app (InstallSheet), Privacy, Licenze, Esporta dati (CSV/JSON da API), diagnostica (copiabile)
Esci → action sheet.

## Auth (`features/auth`)
Schermata di accesso full-screen: logo, **credenziali (username/email + password)** primario, "Accedi con passkey" secondario (Face ID icon), errore inline, tastiera con enterKeyHint=go, autofill password manager (`autocomplete=username/current-password`), stato bloccato dopo N errori (backend). Primo avvio/onboarding passkey: sheet "Attiva Face ID".

## Sheet/overlay globali (registro in `app/`)
TransactionSheet · CategoryPickerSheet · AccountPickerSheet · DatePickerSheet · FiltersSheet · BulkTagSheet · TagPickerSheet · AccountFormSheet · CategoryFormSheet · LoanFormSheet · RepaymentSheet · RecurringFormSheet · ReconcileSheet · HoldingSheet · BankConnectSheet · SyncSheet · UpdateSheet · InstallSheet · PushPermissionSheet · ActionSheet(conferme) · ContextMenu · Alert · Toast(+Undo).

## Rotte e ownership
`/` today · `/moves` `/moves/:id` `/moves/review` moves · `/wealth` `/wealth/holding/:id` `/wealth/account/:id` wealth · `/insights` insights · `/more/*` manage (accounts, categories, loans, recurring, transfers, tags) + settings (profile, banks, sync, ai, notifications, security, appearance, about, privacy) · `/auth` auth · `/banking/callback` settings (mantieni callback Enable Banking).
Ownership agenti fase 2: **today**(Oggi), **moves**(Movimenti+TransactionSheet+pickers+Inbox), **wealth**, **insights**, **manage**(conti/categorie/prestiti/ricorrenti/giroconti/tag + relativi form), **settings**(Altro root, profilo, banche, sync center, AI, notifiche, sicurezza, aspetto, info, update/install sheet UI con engine di B), **auth**.
