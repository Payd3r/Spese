import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useKeyboard, useOnline, haptic, focusNoScroll, scrollFocusedIntoView } from '@/native';
import { Button, Icon, InlineError, Banner, TextField } from '@/ui';
import { presentPasskeyOnboarding, passkeyPrompted } from './PasskeySheet';
import './auth.css';

function errorMessage(err: any): { msg: string; wait: number } {
  const st = err?.response?.status;
  if (st === 429) {
    const wait = Number(err.response?.data?.retryAfter) || 60;
    return { msg: 'Troppi tentativi.', wait };
  }
  if (st === 401) return { msg: 'Username o password non corretti.', wait: 0 };
  if (st === 400) return { msg: 'Inserisci username e password.', wait: 0 };
  if (!err?.response) return { msg: 'Impossibile raggiungere il server. Riprova.', wait: 0 };
  return { msg: 'Accesso non riuscito. Riprova tra poco.', wait: 0 };
}
const fmtWait = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`);

export default function Login() {
  const { loginWithPassword, loginWithPasskey, hasPasskey, hasPassword, sessionExpired, user } = useAuth();
  const online = useOnline();
  const kb = useKeyboard();
  const [username, setUsername] = useState(user?.email ?? '');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [wait, setWait] = useState(0);
  const pwEl = () => document.getElementById('auth-password') as HTMLInputElement | null;

  useEffect(() => {
    if (wait <= 0) return;
    const t = setInterval(() => setWait((w) => Math.max(0, w - 1)), 1000);
    return () => clearInterval(t);
  }, [wait > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const locked = wait > 0;
  const canSubmit = username.trim() && password && !busy && !locked;

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!canSubmit) return;
    setBusy(true); setError('');
    try {
      await loginWithPassword(username.trim(), password);
      haptic('success');
      if (hasPasskey === false && !passkeyPrompted()) setTimeout(presentPasskeyOnboarding, 500);
    } catch (err) {
      const { msg, wait: w } = errorMessage(err);
      setError(msg); setWait(w); setPassword('');
      haptic('error');
      setBusy(false);
      if (!w) setTimeout(() => { focusNoScroll(pwEl()); scrollFocusedIntoView(pwEl()); }, 50);
    }
  };

  const passkey = async () => {
    setError('');
    try { await loginWithPasskey(); } catch { /* toast already shown by context */ }
  };

  const nextOnEnter = (e: KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); focusNoScroll(pwEl()); scrollFocusedIntoView(pwEl()); }
  };

  const errText = locked ? `Troppi tentativi. Riprova tra ${fmtWait(wait)}.` : error;

  return (
    <div className={`auth-screen${kb.open ? ' is-kb' : ''}`}>
      <div className="auth-scroll" data-scroll-root>
        <div className="auth-body">
          <header className="auth-head">
            <img className="auth-logo" src="/icon-192.png" alt="" width={84} height={84} />
            <h1 className="t-large-title">Spese</h1>
            <p className="t-subhead t-label-2">{sessionExpired ? 'Sessione scaduta. Accedi di nuovo.' : 'Accedi per continuare'}</p>
          </header>

          {!online && <Banner tone="warning" title="Sei offline" message="Serve la connessione per accedere." icon="WifiOff" />}

          {hasPassword ? (
            <form className="auth-form" onSubmit={submit} noValidate>
              <div className="auth-group">
                <TextField
                  value={username} onChange={(v) => { setUsername(v); setError(''); }}
                  placeholder="Username" aria-label="Username" name="username" type="text"
                  autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                  inputMode="email" enterKeyHint="next" onKeyDown={nextOnEnter}
                  leading={<Icon name="User" size={18} />}
                />
                <TextField
                  value={password} onChange={(v) => { setPassword(v); setError(''); }}
                  placeholder="Password" aria-label="Password" name="password"
                  type={show ? 'text' : 'password'} autoComplete="current-password"
                  autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go"
                  leading={<Icon name="Lock" size={18} />}
                  trailing={
                    <button type="button" className="auth-eye" aria-label={show ? 'Nascondi password' : 'Mostra password'} aria-pressed={show}
                      onPointerDown={(e) => e.preventDefault()} onClick={() => setShow((s) => !s)}>
                      <Icon name={show ? 'EyeOff' : 'Eye'} size={20} />
                    </button>
                  }
                  id="auth-password"
                />
              </div>
              {errText && <InlineError>{errText}</InlineError>}
              <Button type="submit" fullWidth loading={busy} disabled={!canSubmit && !busy}>
                {locked ? `Riprova tra ${fmtWait(wait)}` : 'Accedi'}
              </Button>
            </form>
          ) : (
            <p className="t-footnote t-label-2 auth-note">
              L’accesso con password non è attivo su questo account. Usa Face ID o la passkey.
            </p>
          )}

          {hasPasskey && (
            <>
              {hasPassword && <div className="auth-or t-footnote t-label-2" aria-hidden><span>oppure</span></div>}
              <Button fullWidth variant={hasPassword ? 'tinted' : 'primary'} disabled={busy}
                leading={<Icon name="Fingerprint" size={20} />} onClick={passkey}>
                Accedi con Face ID
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
