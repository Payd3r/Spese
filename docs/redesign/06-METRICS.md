# 06 — Metriche: definizioni, fonti, esclusioni

Regole uniche (backend `backend/src/services/metrics.js`, frontend `frontend/src/features/metrics/calc.ts`):

- **Esclusioni** (Oggi, Analisi, backend): giroconti `Trasferimento`, `Prestito`, `Restituzione prestito` e categorie `exclude_from_totals`. Un solo filtro SQL (`COUNTED_SQL`).
- **Valuta**: ogni importo è convertito nella valuta base dell'utente (oggi EUR) lato backend, con tasso a precisione piena. Il client non somma mai valute diverse; le righe singole mostrano la valuta del loro conto.
- **Periodi**: sempre di calendario fino a oggi (giorno; settimana da lunedì; mese dal 1°; anno dal 1° gennaio), con etichetta esplicita («1–10 dic»). L'ultimo giorno è incluso per intero.
- **Dati mancanti**: `—`, mai 0/NaN/Infinity (`formatMoney`/`formatPercent` rendono `—` per valori non finiti; variazioni con base ≤ 0 = `null`).
- Ogni metrica non ovvia ha un ⓘ → sheet «Come si calcola» (`features/metrics/definitions.ts`).

## Tabella

| Metrica | Definizione | Fonte | Esclusioni / note | Schermata |
|---|---|---|---|---|
| Liquidità | Σ saldi conti `kind=liquidity`, convertiti | `GET /wealth/overview` → `liquidity` | no conti investimento, no crediti | Oggi (hero), Patrimonio |
| Delta liquidità 30g | liquidità live − saldo a fine giornata di 30 gg fa | `GET /wealth/liquidity-history?days=30` (ricostruita dai movimenti) | giorni realmente coperti nell'etichetta | Oggi (hero) |
| Spese / Entrate / Netto | Σ per tipo nell'intervallo; netto = entrate − spese | `GET /analytics/summary?start&end` | esclusioni standard | Oggi, Analisi |
| Tasso di risparmio | (entrate − spese) ÷ entrate; `—` senza entrate | `summary.totals.savingsRate` (stessa `savingsRatio()` di `/analytics/savings-rate`) | mese in corso parziale | Analisi |
| Ritmo di spesa | spesa mese fino a oggi ÷ media dei 6 mesi precedenti fino allo stesso giorno (solo mesi con spesa) | `GET /analytics/spending-pace` | `—` senza storico; giorno clampato (31→28) | Oggi, Analisi |
| Previsione fine mese | liquidità oggi − ricorrenti attive con scadenza nei giorni restanti | `GET /analytics/month-forecast` | non stima altre spese/entrate | Oggi, Analisi |
| Categorie | Σ spese per categoria; quota sul totale spese; Δ vs periodo precedente (`—` se prima 0) | `summary.categories` (2 chiamate: corrente + precedente) | esclusioni standard | Oggi (segue il selettore), Analisi |
| Barre mensili / heatmap / top merchant / tag | aggregati dalle stesse righe del summary | `summary.monthly/daily/merchants/tags` | idem | Analisi |
| Trend categoria 12 mesi | totali mensili della categoria, convertiti | `summary?categoryId=` | movimenti principali in valuta del conto | Analisi › categoria |
| Commissioni | spese con tag «commissioni» o titolo/descrizione che matcha il pattern | `GET /analytics/fees` | esclusioni standard | Analisi |
| Ricorrenti al mese | Σ importo ÷ (1, 3, 12) per mensile/trimestrale/annuale (importi trattati in valuta base) | `GET /analytics/recurring` | solo attive | Analisi |
| Prestiti da riavere | capitale − rimborsi sui prestiti **attivi**, per prestito ≥ 0, convertito | `overview.receivables`; riga: `loanDue()` | prestiti chiusi non contano | Oggi, Patrimonio |
| Patrimonio netto | liquidità + investimenti Fineco + crypto Kraken + prestiti da riavere | `overview.netWorth` (`computeNetWorth`) | nessun doppio conteggio: i conti `investment` non sono in liquidità; i trasferimenti sono giroconti | Patrimonio |
| Variazione patrimonio | live − primo punto dell'intervallo (snapshot giornalieri + punto live); % su base > 0 | `GET /wealth/history` + overview | include nuovi risparmi, non solo rendimento; etichetta «in N giorni» se lo storico è più corto | Patrimonio |
| Investimenti: valore / versato / P&L | valore = ETF (quote × prezzo) + liquidità residua + non allocato (al costo); versato = capitale base + trasferimenti successivi; P&L = valore − versato; % sul versato | `overview.fineco` | | Patrimonio |
| Posizione | valore = quote × prezzo; costo medio = costo ÷ quote; P/L = valore − costo; % sul costo | `overview.holdings`, `holdingPnl()` | senza prezzo valore = costo | Patrimonio › posizione |
| Saldo conto | Σ entrate − uscite del conto (valuta del conto); per i conti investimento = capitale versato | `GET /accounts` | | Oggi (carte), Dettaglio conto |

## Bug trovati e corretti (dati reali di produzione, 10 dic 2026)

| # | Problema | Prima | Dopo |
|---|---|---|---|
| 1 | Oggi: totali (`/stats/dashboard`) e categorie (transazioni client) con intervalli diversi; settimana = ultimi 7 giorni mobili; nella versione in produzione il «mese» era 28 giorni | mese: spese 966,55 € / entrate 1.428,95 € (28 gg) contro categorie del 1–10 dic | mese 1–10 dic: spese **341,85 €**, entrate **156,95 €**, netto −184,90 €; categorie dalla stessa chiamata (Ristorante 267,19 €, 78%) |
| 2 | Settimana mobile 7 gg | spese 65,04 € (3–10 dic) | settimana di calendario 7–10 dic: **29,14 €** |
| 3 | `categoryStats` di `/stats/dashboard` erano da sempre, non del periodo | «Altro» 16.110,71 € (all-time) | «Altro» dicembre 22,67 € |
| 4 | Importi non convertiti nei calcoli client (Analisi, Oggi categorie, trend categoria): somma di valute diverse | (oggi tutti i conti sono EUR: errore latente) | conversione lato backend per tutti i totali |
| 5 | Analisi: filtro `endDate <= 'YYYY-MM-DD'` escludeva i movimenti con orario dell'ultimo giorno (anche limite 5000 righe client) | es. 25,50 € di un fine mese 2026 persi | `< giorno successivo`, un solo endpoint |
| 6 | Ritmo di spesa: giorno 29–31 oltrepassava il mese (es. 31 in febbraio) | media di mesi sbagliata | `clampDay` |
| 7 | Ring ritmo di spesa: colore rosso/giallo/verde e semantica poco chiara | 157% rosso senza spiegazione | ring neutro (accent), «34% sopra la media · 134%»: 341,85 € vs media 255,87 € (6 mesi, stesso giorno) |
| 8 | Delta liquidità «ultimi 30 giorni» = ultimo − primo snapshot (esistono solo 5 snapshot, 5–9 dic) | etichetta 30 gg su 4 giorni di dati | serie ricostruita dai movimenti: delta reale a 30 gg, etichetta con giorni effettivi |
| 9 | Patrimonio: variazione «in 3M»/«ultimo agg.» su 5 snapshot, punto finale ≠ numero in alto | etichette fuorvianti | punto live nel grafico, «in N giorni», «rispetto a ieri» |
| 10 | Prestiti aperti: totale somma di valute diverse e senza conversione | totale locale | `overview.receivables` (1.172,50 € = 22,50 + 50,00 + 1.100,00), verificato su `loans`/`loan_repayments` |
| 11 | Tasso di risparmio: ring rosso/giallo/verde, delta in «%» tra percentuali | differenza in «%» ambigua (es. 5,0% tra due tassi) | colore solo per segno negativo, delta in punti (pt); `—` senza entrate |
| 12 | Conti investimento mostrati come «saldo» (capitale trasferito) accanto al valore di mercato | 15.902,23 € «saldo» vs 23.728,45 € valore | etichetta «capitale versato»; righe ETF / residuo / totale investimenti in Patrimonio |
| 13 | `formatMoney(NaN)` → «0,00 €», `formatPercent(null)` rompeva | zero silenzioso | `—` |

Verifiche incrociate sui dati reali: liquidità = 11.117,70 + 755,56 + 2.072,51 − 26,06 = **13.919,71 €** (= snapshot 9 dic); patrimonio netto = 13.919,71 + 23.728,45 + 696,86 + 1.172,50 = **39.517,52 €** (= snapshot); nessun doppio conteggio (conti `investment` fuori dalla liquidità).

## Test
- Backend: `cd backend && node --test test/metrics.test.js` (tasso, pace, calendario, summary multi-valuta, serie liquidità, prestiti).
- Frontend (funzioni pure): `node --test frontend/src/features/metrics/calc.test.ts frontend/src/features/insights/model.test.ts`.

## Note aperte
- Le ricorrenti non espongono la valuta del conto: il totale «al mese» assume valuta base.
- Netto del mese in corso e tasso di risparmio sono parziali finché non arrivano le entrate (spiegato nel ⓘ).
- Il tasso di cambio è quello di oggi (Frankfurter, cache 5 min) anche per movimenti passati.
