import { Cron } from 'croner';
import { syncBankingTransactions } from './syncService.js';

let job = null;
let running = false;
let retryTimer = null;
let retryAttempt = 0;
const RETRY_DELAY_MS = 20 * 60 * 1000;
const MAX_RETRIES = 3;

export async function runScheduledBankingSync(reason = 'cron') {
  if (running) {
    console.log(`⏳ Banking sync già in corso, skip (${reason})`);
    return { skipped: true, reason: 'already_running' };
  }

  running = true;
  console.log(`🏦 Banking sync avviato (${reason})`);
  try {
    const summary = await syncBankingTransactions({
      lookbackDays: 30,
      sendPush: true,
      createNew: true,
      // Recupera anche contabilizzazioni tardive e associa movimenti manuali.
      linkExisting: true,
    });
    console.log('🏦 Banking sync completato:', {
      sessions: summary.sessions,
      accounts: summary.accounts,
      fetched: summary.fetched,
      created: summary.created,
      linked: summary.linked,
      transientErrors: summary.transientErrors,
      expiredSessions: summary.expiredSessions?.length || 0,
      deduplicated: summary.deduplicated?.length || 0,
      crossAccountReview: summary.crossAccountReview?.length || 0,
      skipped: summary.skipped,
      errors: summary.errors?.length || 0,
    });
    // A bank that was slow or down (e.g. Fineco ASPSP_TIMEOUT) is retried soon,
    // instead of waiting for the next scheduled run.
    if (summary.transientErrors > 0 && retryAttempt < MAX_RETRIES && !retryTimer) {
      retryAttempt += 1;
      retryTimer = setTimeout(() => {
        retryTimer = null;
        runScheduledBankingSync(`retry ${retryAttempt}/${MAX_RETRIES}`).catch(() => {});
      }, RETRY_DELAY_MS);
      retryTimer.unref?.();
    } else if (!summary.transientErrors) {
      retryAttempt = 0;
    }
    return summary;
  } catch (error) {
    console.error('🏦 Banking sync fallito:', error);
    throw error;
  } finally {
    running = false;
  }
}

export function startBankingScheduler() {
  if (job) return job;

  // Due controlli al giorno, con finestra sovrapposta di 30 giorni.
  job = new Cron('0 12,20 * * *', {
    timezone: 'Europe/Rome',
    protect: true,
  }, async () => {
    try {
      await runScheduledBankingSync('cron');
    } catch (error) {
      console.error('Scheduled banking sync error:', error.message);
    }
  });

  console.log('⏰ Banking scheduler attivo: 12/20 Europe/Rome');
  return job;
}

export function stopBankingScheduler() {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (job) {
    job.stop();
    job = null;
  }
}
