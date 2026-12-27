import { Page, NavBar, Section, Row, Avatar, Icon, Badge } from '@/ui';
import { SyncIndicator, useNav, actionSheet, usePwaUpdate } from '@/app';
import { useAuth } from '@/contexts/AuthContext';
import { useSync } from '@/contexts/SyncContext';
import { Tile } from './shared';
import { useProfilePhoto } from '@/lib/profilePhoto';
import { manageRows } from '@/features/manage';

export default function More() {
  const nav = useNav();
  const { user, email, logout } = useAuth();
  const sync = useSync();
  const upd = usePwaUpdate();
  const name = user?.name || user?.email || email || 'Utente';
  const photo = useProfilePhoto();

  const onLogout = async () => {
    const id = await actionSheet({
      title: 'Uscire da Tracking Spese?',
      message: sync.hasPending ? 'Ci sono operazioni offline non ancora sincronizzate.' : undefined,
      actions: [{ id: 'out', label: 'Esci', destructive: true }],
    });
    if (id === 'out') await logout();
  };

  return (
    <Page className="st-more-page">
      <NavBar title="Altro" trailing={<SyncIndicator />} />

      <div className="st-bento">
        <Section className="st-span-2">
          <button type="button" role="listitem" className="ui-row is-action st-profile pressable" onClick={() => nav.push('/more/profile')}>
            <Avatar name={name} size={56} src={photo} />
            <span className="st-profile-main">
              <span className="t-title3 t-truncate" style={{ display: 'block' }}>{name}</span>
              <span className="t-footnote t-label-2 t-truncate" style={{ display: 'block' }}>{user?.email || email}</span>
              <span className="t-footnote t-label-2">Valuta {user?.defaultCurrency || 'EUR'}</span>
            </span>
            <Icon name="ChevronRight" size={18} strokeWidth={2.5} className="ui-row-chev" />
          </button>
        </Section>

        <Section title="Gestione">
          {manageRows.map((r) => (
            <Row key={r.id} leading={<Tile icon={r.icon} color={r.color} />} title={r.title} accessory="chevron" onClick={() => nav.push(r.route)} />
          ))}
        </Section>

        <div className="st-bento-col">
          <Section title="Sincronizzazione">
            <Row leading={<Tile icon="RefreshCw" color="blue" />} title="Centro sincronizzazioni" accessory="chevron"
              value={sync.hasPending ? <Badge tone="warning">{sync.pendingCount}</Badge> : undefined} onClick={() => nav.push('/more/sync')} />
            <Row leading={<Tile icon="Landmark" color="indigo" />} title="Banche" accessory="chevron" onClick={() => nav.push('/more/banks')} />
            <Row leading={<Tile icon="Sparkles" color="purple" />} title="Intelligenza artificiale" accessory="chevron" onClick={() => nav.push('/more/ai')} />
          </Section>

          <Section title="Preferenze e Info">
            <Row leading={<Tile icon="Bell" color="red" />} title="Notifiche" accessory="chevron" onClick={() => nav.push('/more/notifications')} />
            <Row leading={<Tile icon="Lock" color="gray" />} title="Sicurezza" accessory="chevron" onClick={() => nav.push('/more/security')} />
            <Row leading={<Tile icon="Palette" color="cyan" />} title="Aspetto" accessory="chevron" onClick={() => nav.push('/more/appearance')} />
            <Row leading={<Tile icon="Info" color="gray" />} title="Info" accessory="chevron"
              value={upd.needRefresh ? <Badge tone="accent">Aggiornamento</Badge> : `v${upd.version}`} onClick={() => nav.push('/more/about')} />
          </Section>
        </div>

        <Section className="st-span-2">
          <Row title="Esci" destructive onClick={onLogout} />
        </Section>
      </div>
    </Page>
  );
}
