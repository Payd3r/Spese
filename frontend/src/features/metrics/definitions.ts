/** Spiegazioni «Come si calcola» — una sola definizione per metrica, riusata in Oggi, Analisi e Patrimonio. */
export interface MetricDef { title: string; formula: string; notes: string[] }

const EXCL = 'Sono esclusi giroconti (Trasferimento), prestiti, rientri e le categorie escluse dai totali.';
const CUR = 'Tutti gli importi sono convertiti nella valuta base (EUR) al cambio di oggi.';

export const METRICS = {
  liquidity: {
    title: 'Liquidità',
    formula: 'Somma dei saldi dei conti di tipo «liquidità».',
    notes: ['Non include i conti investimento (Fineco Investimenti, Kraken) né i prestiti da riavere: quelli sono nel patrimonio netto.', CUR,
      'La variazione confronta il saldo di oggi con quello di fine giornata 30 giorni fa, ricostruito dai movimenti.'],
  },
  periodTotals: {
    title: 'Spese, entrate e netto',
    formula: 'Netto = entrate − spese, nell’intervallo di calendario indicato (es. «1–10 dic»).',
    notes: ['Giorno = oggi; settimana = da lunedì; mese = dal 1°; anno = dal 1° gennaio, sempre fino a oggi.', EXCL, CUR],
  },
  paceRing: {
    title: 'Ritmo di spesa',
    formula: 'Spesa del mese fino a oggi ÷ media delle spese dei 6 mesi precedenti fino allo stesso giorno.',
    notes: ['100% = esattamente in media; sopra 100% stai spendendo più del solito a questa data.', 'Si usano solo i mesi con almeno una spesa. Senza storico mostra «—».', EXCL],
  },
  forecast: {
    title: 'Previsione fine mese',
    formula: 'Liquidità di oggi − spese ricorrenti attive che scadono nei giorni restanti del mese.',
    notes: ['Non stima altre spese né entrate future: è un minimo prudenziale legato solo alle ricorrenti.', 'Le ricorrenti con scadenza oggi o già passata sono già nel saldo.'],
  },
  savingsRate: {
    title: 'Tasso di risparmio',
    formula: '(entrate − spese) ÷ entrate del periodo.',
    notes: ['Negativo = hai speso più di quanto è entrato. Senza entrate nel periodo non è definito e mostra «—».', 'Un mese in corso è parziale: lo stipendio può non essere ancora arrivato.', EXCL, CUR],
  },
  categories: {
    title: 'Categorie di spesa',
    formula: 'Somma delle spese per categoria nel periodo; la percentuale è sul totale delle spese.',
    notes: ['La freccia confronta con il periodo precedente di pari durata (es. mese su mese). «—» se prima non c’erano spese.', EXCL, CUR],
  },
  netWorth: {
    title: 'Patrimonio netto',
    formula: 'Liquidità + investimenti (Fineco) + crypto (Kraken) + prestiti da riavere.',
    notes: ['Ogni euro è contato una volta: i conti investimento non sono nella liquidità, i trasferimenti verso di essi sono giroconti.',
      'Il grafico usa uno snapshot al giorno; l’ultimo punto è il valore di adesso. La variazione include anche i nuovi risparmi, non solo i rendimenti.', CUR],
  },
  investments: {
    title: 'Investimenti',
    formula: 'Valore = ETF (quote × ultimo prezzo) + liquidità residua + capitale non ancora allocato (al costo).',
    notes: ['Versato = capitale base + trasferimenti successivi verso il conto investimenti.', 'Profitto/perdita = valore − versato; % sul versato.', 'Le quote «stimate» non sono confermate: tocca la posizione per inserire quelle esatte.'],
  },
  holding: {
    title: 'Posizione',
    formula: 'Valore = quote × ultimo prezzo. Costo medio = costo totale ÷ quote. P/L = valore − costo totale; % sul costo.',
    notes: ['I prezzi sono in euro (borsa di Milano e Xetra). Senza prezzo il valore è uguale al costo, quindi P/L = 0.'],
  },
  receivables: {
    title: 'Prestiti da riavere',
    formula: 'Capitale prestato − rientri ricevuti, sui soli prestiti attivi.',
    notes: ['Un prestito chiuso non conta: quanto non è rientrato diventa una spesa reale.', CUR],
  },
  accountBalance: {
    title: 'Saldo del conto',
    formula: 'Entrate − uscite di tutti i movimenti del conto, nella valuta del conto.',
    notes: ['Per i conti investimento è il capitale trasferito (versato netto), non il valore di mercato.'],
  },
} satisfies Record<string, MetricDef>;

export type MetricKey = keyof typeof METRICS;
