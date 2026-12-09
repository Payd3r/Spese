import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSheetControls, presentSheet, toast, haptic } from '@/app';
import { TextField, Section, Row, Chip, IconTile, Field, Button } from '@/ui';
import type { Account } from '@/types/api';
import { api, isFullyOnline } from '@/lib/api';
import { FormSheet, IconPicker, ACCOUNT_ICONS, OfflineNotice } from './kit';
import { refreshAll, errMsg } from './data';
import { deleteAccount } from './accountOps';
import { ReconcileSheet } from './ReconcileSheet';

const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF'];

export function AccountFormSheet({ account }: { account?: Account }) {
  const qc = useQueryClient();
  const { dismiss } = useSheetControls();
  const edit = !!account;
  const [name, setName] = useState(account?.name ?? '');
  const [icon, setIcon] = useState(account?.icon?.startsWith('lucide:') ? account.icon : 'lucide:Wallet');
  const [currency, setCurrency] = useState(account?.currency ?? 'EUR');
  const [custom, setCustom] = useState('');
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const online = isFullyOnline();

  const dirty = name !== (account?.name ?? '') || icon !== (account?.icon ?? 'lucide:Wallet') || currency !== (account?.currency ?? 'EUR');
  const nameErr = !name.trim() ? 'Inserisci un nome' : name.trim().length > 40 ? 'Massimo 40 caratteri' : '';
  const curOk = /^[A-Z]{3}$/.test(currency);

  const save = async () => {
    setTried(true);
    if (nameErr || !curOk) { haptic('error'); return; }
    if (!online) { toast.error('Serve la connessione per salvare un conto'); return; }
    setSaving(true);
    try {
      const body = { name: name.trim(), icon, currency };
      if (edit) await api.accounts.update(account!.id, { name: body.name, icon: body.icon }); else await api.accounts.create(body);
      haptic('success'); toast.success(edit ? 'Conto aggiornato' : 'Conto creato');
      await refreshAll(qc); dismiss();
    } catch (e) { haptic('error'); toast.error(errMsg(e)); setSaving(false); }
  };

  return (
    <FormSheet title={edit ? 'Modifica conto' : 'Nuovo conto'} dirty={dirty} saving={saving} canSave={online && (!tried || (!nameErr && curOk))} onSave={save} saveLabel={edit ? 'Salva' : 'Crea conto'}>
      {!online && <OfflineNotice>Creare o modificare conti richiede la connessione.</OfflineNotice>}
      <div className="mg-preview"><IconTile icon={icon} color="blue" size={44} /><span className="t-headline">{name.trim() || 'Nome conto'}</span></div>
      <TextField label="Nome" value={name} onChange={setName} placeholder="Es. Conto principale" maxLength={40} enterKeyHint="done"
        error={tried ? nameErr : undefined} autoCapitalize="sentences" />
      <Field label="Icona"><IconPicker value={icon} onChange={setIcon} icons={ACCOUNT_ICONS} /></Field>
      {edit ? (
        <Section footer="La valuta di un conto esistente non si può cambiare.">
          <Row title="Valuta" value={currency} />
        </Section>
      ) : (
        <Field label="Valuta" error={tried && !curOk ? 'Codice a 3 lettere' : undefined}>
          <div className="mg-chips">
            {CURRENCIES.map((c) => <Chip key={c} selected={currency === c} onClick={() => { setCurrency(c); setCustom(''); }}>{c}</Chip>)}
            <TextField value={custom} onChange={(v) => { const u = v.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3); setCustom(u); if (u.length === 3) setCurrency(u); }}
              placeholder="Altra" maxLength={3} aria-label="Altra valuta" autoCapitalize="characters" style={{ width: 80 }} />
          </div>
        </Field>
      )}
      {edit && (
        <Section>
          <Row title="Riconcilia saldo" accessory="chevron" onClick={() => presentSheet(<ReconcileSheet account={account!} />)} />
        </Section>
      )}
      {edit && <Button className="mg-danger" variant="destructive" fullWidth size="medium" onClick={async () => { if (await deleteAccount(account!, qc)) dismiss(); }}>Elimina conto</Button>}
    </FormSheet>
  );
}
