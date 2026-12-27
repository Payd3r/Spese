import { useRef, useState } from 'react';
import { useProfilePhoto, setProfilePhoto, clearProfilePhoto } from '@/lib/profilePhoto';
import { Section, TextField, SelectRow, Button, Avatar, Stack } from '@/ui';
import { toast, haptic, actionSheet } from '@/app';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { SubPage } from './shared';
import { errMsg } from './api';

const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'JPY', 'CAD', 'AUD', 'CNY', 'INR', 'SEK', 'NOK', 'DKK', 'PLN', 'TRY', 'MXN', 'BRL', 'ZAR', 'AED', 'SAR', 'RUB'];

export default function ProfilePage() {
  const { user, email, updateUser } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [currency, setCurrency] = useState(user?.defaultCurrency || 'EUR');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photo = useProfilePhoto();
  const fileRef = useRef<HTMLInputElement>(null);
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try { await setProfilePhoto(f); haptic('success'); toast.success('Foto aggiornata'); } catch { haptic('error'); toast.error('Immagine non valida'); }
  };
  const changePhoto = async () => {
    haptic('light');
    const id = await actionSheet({ title: 'Foto profilo', actions: [{ id: 'pick', label: 'Scegli foto' }, ...(photo ? [{ id: 'remove', label: 'Rimuovi foto', destructive: true }] : [])] });
    if (id === 'pick') fileRef.current?.click();
    else if (id === 'remove') { clearProfilePhoto(); toast('Foto rimossa'); }
  };
  const dirty = name.trim() !== (user?.name ?? '') || currency !== (user?.defaultCurrency || 'EUR');

  const pickCurrency = async () => {
    const id = await actionSheet({ title: 'Valuta predefinita', actions: CURRENCIES.map((c) => ({ id: c, label: c })) });
    if (id) setCurrency(id);
  };
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const { data } = await api.auth.updateProfile({ name: name.trim() || undefined, defaultCurrency: currency });
      updateUser({ name: data.name, defaultCurrency: data.defaultCurrency });
      haptic('success'); toast.success('Profilo aggiornato');
    } catch (e) { haptic('error'); setError(errMsg(e)); }
    setBusy(false);
  };

  return (
    <SubPage title="Profilo" hideBackOnDesktop>
      <Stack align="center" gap={8} style={{ padding: '8px 0 16px' }}>
        <button type="button" className="pressable" onClick={changePhoto} aria-label="Cambia foto profilo" style={{ borderRadius: '50%' }}><Avatar name={name || email} size={84} src={photo} /></button>
        <button type="button" className="nv-link-btn" onClick={changePhoto}>{photo ? 'Cambia foto' : 'Aggiungi foto'}</button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
      </Stack>
      <Section>
        <div className="st-field-row">
          <TextField label="Nome" value={name} onChange={(v) => setName(v)} autoComplete="name" enterKeyHint="done" placeholder="Il tuo nome" error={error ?? undefined} />
        </div>
        <SelectRow label="Valuta predefinita" value={currency} onPress={pickCurrency} />
        <div className="st-field-row"><span className="t-footnote t-label-2">Account</span><span className="t-body">{user?.email || email}</span></div>
      </Section>
      <div className="st-pad"><Button loading={busy} disabled={!dirty} onClick={save}>Salva</Button></div>
    </SubPage>
  );
}
