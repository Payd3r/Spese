import axios from 'axios';

export const llmUrl = () => (process.env.LOCAL_LLM_URL || 'http://192.168.0.85:11434').replace(/\/$/, '');
export const llmModel = () => process.env.LOCAL_LLM_MODEL || 'qwen4:35b-a3b';

/** Healthcheck rapido: workstation spenta/irraggiungibile => false (nessun errore). */
export async function isLlmReachable() {
  try {
    const res = await axios.get(`${llmUrl()}/api/tags`, { timeout: 3000 });
    // Se il modello configurato non esiste sul server il worker resta fermo (nessuna transazione segnata 'failed').
    const names = (res.data?.models || []).map((m) => m.name);
    return res.status === 200 && names.includes(llmModel());
  } catch {
    return false;
  }
}

/** Chat con structured output JSON (schema). Ritorna l'oggetto JSON già parsato. */
export async function chatJson({ system, user, schema, timeoutMs = 180000 }) {
  const res = await axios.post(`${llmUrl()}/api/chat`, {
    model: llmModel(),
    stream: false,
    think: false,
    format: schema,
    options: { temperature: 0 },
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  }, { timeout: timeoutMs });
  const content = res.data?.message?.content;
  if (!content) throw new Error('Risposta LLM vuota');
  return JSON.parse(content);
}
