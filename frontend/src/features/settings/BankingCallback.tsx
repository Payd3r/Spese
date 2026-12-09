import { useEffect, useRef, useState } from 'react';
import { Page, NavBar, Spinner, Icon, Button } from '@/ui';
import { nav, useRoute, haptic } from '@/app';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { errMsg } from './api';

/** Enable Banking redirect target (/banking/callback?code&state). Exchanges the code once, then goes to Banche. */
export default function BankingCallback() {
  const { query } = useRoute();
  const { isAuthenticated, isLoaded } = useAuth();
  const [state, setState] = useState<{ s: 'loading' | 'ok' | 'err'; msg: string }>({ s: 'loading', msg: 'Collegamento in corso…' });
  const done = useRef(false);

  useEffect(() => {
    if (!isLoaded || done.current) return;
    done.current = true;
    const back = (ms: number) => window.setTimeout(() => nav.replace('/more/banks'), ms);
    const error = query.get('error'), code = query.get('code'), st = query.get('state');
    if (error) { setState({ s: 'err', msg: query.get('error_description') || error }); return; }
    if (!code) { setState({ s: 'err', msg: 'Codice di autorizzazione mancante' }); return; }
    if (!isAuthenticated) { setState({ s: 'err', msg: 'Accedi per completare il collegamento' }); return; }
    api.banking.exchange({ code, state: st || undefined })
      .then(({ data }) => { haptic('success'); setState({ s: 'ok', msg: data?.message || 'Banca collegata con successo' }); back(1400); })
      .catch((e) => { haptic('error'); setState({ s: 'err', msg: errMsg(e, 'Errore nello scambio del codice') }); });
  }, [isLoaded, isAuthenticated, query]);

  return (
    <Page tabbar={false}>
      <NavBar title="Collegamento banca" large={false} />
      <div className="st-hero" style={{ paddingTop: 96 }} role="status" aria-live="polite">
        {state.s === 'loading' ? <Spinner size={32} /> : <div className="st-hero-ico"><Icon name={state.s === 'ok' ? 'CheckCircle2' : 'AlertTriangle'} size={32} /></div>}
        <h1 className="t-title2">{state.s === 'loading' ? 'Collegamento in corso…' : state.s === 'ok' ? 'Collegamento riuscito' : 'Collegamento non riuscito'}</h1>
        <p className="t-subhead t-label-2">{state.msg}</p>
        {state.s !== 'loading' && <Button variant="tinted" size="medium" onClick={() => nav.replace('/more/banks')}>Vai a Banche</Button>}
      </div>
    </Page>
  );
}
