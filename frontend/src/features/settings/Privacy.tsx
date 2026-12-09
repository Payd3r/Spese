import { SubPage } from './shared';

const UPDATED = '20 Settembre 2026';
interface Block { title: string; intro?: string; items?: Array<[string, string]>; plain?: string[]; note?: string }

const BLOCKS: Block[] = [
  { title: '1. Finalità e ambito personale',
    intro: "Tracking Spese è un'applicazione sviluppata e mantenuta per uso esclusivamente personale, privato e domestico da parte del titolare dell'infrastruttura, con l'unico fine di monitorare il proprio budget e aggregare le proprie spese personali. L'applicazione:",
    plain: ['Non è un servizio commerciale aperto al pubblico o a utenti terzi.', 'Non monetizza né vende in alcuna forma i dati degli utenti.', 'Non effettua profilazione commerciale, tracciamento pubblicitario o telemetria di alcun genere.'] },
  { title: '2. Integrazione Open Banking (Enable Banking)',
    intro: "Per aggiornare automaticamente le transazioni, l'applicazione integra i servizi di Enable Banking Oy (fornitore autorizzato di servizi di informazione sui conti - AISP ai sensi della direttiva europea PSD2).",
    items: [
      ['Accesso esclusivo in sola lettura (AISP)', "Vengono richiesti ed esercitati solo permessi di consultazione di saldi e movimenti dei conti del proprietario."],
      ['Nessun servizio dispositivo (assenza di PISP)', "L'applicazione non può disporre pagamenti, trasferimenti o altre operazioni bancarie dispositive."],
      ['Autenticazione bancaria diretta (SCA)', "Il collegamento è autorizzato tramite l'autenticazione forte della banca stessa. Nessuna credenziale bancaria (PIN, password o OTP) transita né viene memorizzata nell'applicazione."],
    ] },
  { title: '3. Misure e architettura di sicurezza',
    items: [
      ['Passkey / WebAuthn (FIDO2) e password', "L'accesso è protetto da chiavi crittografiche asimmetriche (Face ID) e, se impostata, da una password memorizzata esclusivamente come hash robusto: mai in chiaro."],
      ['Database PostgreSQL locale isolato', 'Il database risiede su un volume locale in una rete Docker privata. Nessuna porta del database è esposta su Internet.'],
      ['Protezione di certificati e chiavi API', 'I certificati privati e le chiavi per le API di Enable Banking sono memorizzati solo sul filesystem del server con permessi ristretti.'],
      ['Canale cifrato HTTPS e reverse proxy', 'Il traffico è protetto da TLS con certificati validi e header di sicurezza stringenti (HSTS, CSP, X-Frame-Options, no-sniff).'],
      ['Token di sessione firmati', 'Le sessioni sono convalidate da token firmati con chiave segreta ad alta entropia e scadenza temporale.'],
      ['Nessun servizio o script di terzi', "L'applicazione non carica script esterni, tracker, librerie da CDN o pixel pubblicitari."],
    ] },
  { title: '4. Dati oggetto del trattamento', intro: "I dati trattati e registrati nell'archivio locale si limitano a:",
    items: [
      ['Identificativi dei conti', 'Nome del conto, istituto, valuta e IBAN.'],
      ['Saldi contabili', 'Saldo disponibile e contabile rilevato alla sincronizzazione.'],
      ['Transazioni e movimenti', "Data contabile/valuta, importo, categoria, causale o descrizione fornita dalla banca."],
      ['Credenziali di accesso locale', 'Credenziali crittografiche WebAuthn e hash della password del proprietario.'],
    ] },
  { title: '5. Consenso, revoca e diritti GDPR', intro: 'In conformità al GDPR (Regolamento UE 2016/679) e alla direttiva PSD2:',
    items: [
      ['Revoca istantanea del consenso', "Il consenso alla consultazione dei dati bancari può essere revocato in ogni momento dall'app (Altro, Banche) o dal portale consensi della propria banca."],
      ['Controllo totale e cancellazione', "L'utente ha il controllo diretto sul database: ogni transazione, conto o dato può essere cancellato immediatamente."],
      ['Portabilità dei dati', 'I dati risiedono nel database locale e sono esportabili in formati aperti (JSON, CSV) da Altro, Info.'],
    ] },
  { title: '6. Titolare del trattamento',
    intro: "Il titolare del trattamento per questa istanza personale è l'amministratore dell'infrastruttura server locale. Per chiarimenti tecnici su privacy e sicurezza fare riferimento alle impostazioni interne dell'istanza.",
    note: 'Applicazione privata e self-hosted conforme agli standard Open Banking / PSD2.' },
];

export default function Privacy() {
  return (
    <SubPage title="Privacy" subtitle={`Aggiornata: ${UPDATED}`} backLabel="Info">
      <div className="st-prose selectable">
        <p className="t-subhead">Informativa sul trattamento dei dati personali, sicurezza e integrazione Open Banking per Tracking Spese.</p>
        {BLOCKS.map((b) => (
          <section key={b.title}>
            <h2 className="t-headline">{b.title}</h2>
            {b.intro && <p className="t-subhead">{b.intro}</p>}
            {b.plain && <ul className="t-subhead">{b.plain.map((x) => <li key={x}>{x}</li>)}</ul>}
            {b.items && <ul className="t-subhead">{b.items.map(([k, v]) => <li key={k}><strong style={{ color: 'var(--label)' }}>{k}</strong>: {v}</li>)}</ul>}
            {b.note && <p className="t-footnote">{b.note}</p>}
          </section>
        ))}
      </div>
    </SubPage>
  );
}
