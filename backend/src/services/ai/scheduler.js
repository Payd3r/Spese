import { Cron } from 'croner';
import { runEnrichment } from './enrichmentWorker.js';
import { saveNetWorthSnapshot } from '../investments/netWorthService.js';
import { refreshPrices } from '../investments/priceService.js';
import { getAllUserIds } from '../settings.js';

export function startWealthSchedulers() {
  // Worker AI: 12:30 e 19:30. Se la workstation è spenta esce senza errori.
  new Cron('30 12,19 * * *', { timezone: 'Europe/Rome', protect: true }, async () => {
    try { await runEnrichment({ reason: 'cron' }); } catch (e) { console.error('AI cron error:', e.message); }
  });
  // Prezzi ETF alle 18:30 (dopo la chiusura dei mercati europei) + snapshot patrimonio alle 23:55.
  new Cron('30 18 * * 1-5', { timezone: 'Europe/Rome', protect: true }, async () => {
    try { await refreshPrices(); } catch (e) { console.error('Price cron error:', e.message); }
  });
  new Cron('55 23 * * *', { timezone: 'Europe/Rome', protect: true }, async () => {
    try {
      await refreshPrices();
      for (const id of await getAllUserIds()) await saveNetWorthSnapshot(id);
    } catch (e) { console.error('Snapshot cron error:', e.message); }
  });
  console.log('⏰ Wealth schedulers attivi: AI 12:30/19:30, prezzi 18:30, snapshot 23:55 (Europe/Rome)');
}
