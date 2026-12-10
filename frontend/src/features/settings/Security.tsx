import { useState } from 'react';
import { startRegistration, browserSupportsWebAuthn } from '@simplewebauthn/browser';
import { Section, Row, Button, TextField, Badge, Icon, InlineError, EmptyState } from '@/ui';
import { Sheet, presentSheet, useSheetControls, toast, haptic, confirmDestructive, confirm, useOnline } from '@/app';
import { createElement } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { SubPage, Tile, useLoad, LoadState } from './shared';
import { sx, errMsg, fmtDate, fmtDateTime, type Session, type Passkey } from './api';

function PasswordSheet({ hasPassword, username, onDone }: { hasPassword: boolean; username: string; onDone: () => void }) {
  const { dismiss } = useSheetControls();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [rep, setRep] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const valid = next.length >= 8 && next === rep && (!hasPassword || cur.length > 0);
  const save = async () => {
    setErr(null);
    if (next.length < 8) { setErr('La nuova password deve avere almeno 8 caratteri'); return; }
    if (next !== rep) { setErr('Le password non coincidono'); return; }
    setBusy(true);
    try {
      await sx.changePassword({ currentPassword: hasPassword ? cur : undefined, newPassword: next });
      haptic('success'); toast.success(hasPassword ? 'Password cambiata' : 'Password impostata'); dismiss(); onDone();
    } catch (e) { haptic('error'); setErr(errMsg(e)); setBusy(false); }
  };
  return (
    <Sheet detent="large" title={hasPassword ? 'Cambia password' : 'Imposta password'}
      leading={<button className="nv-textbtn" onClick={dismiss}>Annulla</button>}
      footer={<Button loading={busy} disabled={!valid} onClick={save}>{hasPassword ? 'Cambia password' : 'Imposta password'}</Button>}>
      <form className="st-sheet-pad" onSubmit={(e) => { e.preventDefault(); if (valid) void save(); }}>
        <input type="text" name="username" autoComplete="username" defaultValue={username} hidden readOnly />
        {hasPassword && <TextField label="Password attuale" type="password" value={cur} onChange={setCur} autoComplete="current-password" enterKeyHint="next" />}
        <TextField label="Nuova password" type="password" value={next} onChange={setNext} autoComplete="new-password" enterKeyHint="next" hint="Almeno 8 caratteri" />
        <TextField label="Ripeti nuova password" type="password" value={rep} onChange={setRep} autoComplete="new-password" enterKeyHint="done" />
        {err && <InlineError>{err}</InlineError>}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

export default function Security() {
  const online = useOnline();
  const { logout, email } = useAuth();
  const [busyPk, setBusyPk] = useState(false);
  const { data, error, loading, reload } = useLoad(async () => {
    const [st, pk, se] = await Promise.all([sx.authStatus(), sx.passkeys(), sx.sessions()]);
    return { hasPassword: st.data.hasPassword, passkeys: pk.data.passkeys, sessions: se.data.sessions };
  });

  const addPasskey = async () => {
    if (!browserSupportsWebAuthn()) { toast.error('Questo dispositivo non supporta le passkey'); return; }
    setBusyPk(true);
    try {
      const { data: options } = await api.auth.getRegisterOptions();
      const att = await startRegistration({ optionsJSON: options });
      await api.auth.verifyRegister(att);
      haptic('success'); toast.success('Passkey aggiunta'); await reload();
    } catch (e) {
      if ((e as Error)?.name !== 'NotAllowedError') { haptic('error'); toast.error(errMsg(e, 'Registrazione non riuscita')); }
    }
    setBusyPk(false);
  };
  const delPasskey = async (p: Passkey) => {
    const only = data?.passkeys.length === 1 && !data.hasPassword;
    if (!(await confirmDestructive({ title: `Eliminare "${p.name}"?`, message: only ? 'È l\'unico metodo di accesso: non potrai più entrare finché non imposti una password.' : undefined }))) return;
    try { await sx.deletePasskey(p.id); haptic('success'); toast.success('Passkey eliminata'); await reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  const revoke = async (s: Session) => {
    const ok = s.current
      ? await confirm({ title: 'Terminare questa sessione?', message: 'Verrai disconnesso da questo dispositivo.', confirmLabel: 'Esci', destructive: true })
      : await confirmDestructive({ title: 'Revocare la sessione?', label: 'Revoca' });
    if (!ok) return;
    try {
      const { data: r } = await sx.revokeSession(s.id);
      haptic('success');
      if (r.current) { await logout(); return; }
      toast.success('Sessione revocata'); await reload();
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <SubPage title="Sicurezza" onRefresh={reload}>
      <LoadState loading={loading} error={data ? null : error} onRetry={reload} />
      {data && (
        <>
          <Section title="Password" footer={data.hasPassword ? 'Usata per accedere con username e password.' : 'Imposta una password per accedere anche senza passkey.'}>
            <Row leading={<Tile icon="KeyRound" color="orange" />} title={data.hasPassword ? 'Cambia password' : 'Imposta password'} accessory="chevron" disabled={!online}
              subtitle={data.hasPassword ? 'Impostata' : 'Non impostata'}
              onClick={() => presentSheet(createElement(PasswordSheet, { hasPassword: data.hasPassword, username: email, onDone: () => { void reload(); } }))} />
          </Section>

          <Section title="Passkey" footer="Accedi con Face ID senza password.">
            {data.passkeys.length === 0 && <Row title="Nessuna passkey registrata" />}
            {data.passkeys.map((p) => (
              <Row key={p.id} leading={<Tile icon="Fingerprint" color="blue" />} title={p.name} subtitle={`Aggiunta il ${fmtDate(p.createdAt)}`}
                accessory={<button type="button" className="pressable" aria-label={`Elimina ${p.name}`} onClick={() => delPasskey(p)} style={{ color: 'var(--negative)', padding: 12, minWidth: 44, minHeight: 44 }}><Icon name="Trash2" size={20} /></button>} />
            ))}
            <Row leading={<Tile icon="Plus" color="green" />} title="Aggiungi passkey" accessory={busyPk ? undefined : 'chevron'} disabled={busyPk || !online} onClick={addPasskey} />
          </Section>

          <Section title="Sessioni attive" footer="Tocca una sessione per revocarla.">
            {data.sessions.length === 0 ? <Row title="Nessuna sessione" /> : data.sessions.map((s) => (
              <Row key={s.id} leading={<Tile icon="Smartphone" color="gray" />} title={s.current ? 'Questo dispositivo' : 'Altra sessione'}
                subtitle={<>Avviata {fmtDateTime(s.createdAt)}<br />Scade il {fmtDate(s.expiresAt)}</>}
                value={s.current ? <Badge tone="accent">Attuale</Badge> : undefined} accessory="chevron" onClick={() => revoke(s)} />
            ))}
          </Section>
        </>
      )}
      {!loading && !data && !error && <EmptyState title="Nessun dato" />}
    </SubPage>
  );
}
