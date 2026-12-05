import { GlassCard } from "@/components/GlassCard";
import { ArrowLeft, Loader2, Plus, Trash2, Play, Pencil } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { format } from "date-fns";

interface Tag { id: number; name: string; usage: number }
interface Rec { id: number; title: string; amount: number; frequency: string; dayOfMonth: number; startMonth: number; active: boolean }
interface AiStatus {
  llmUrl: string; model: string; reachable: boolean; lookbackDays: number; counts: Record<string, number>;
  run: { running: boolean; total: number; done: number; failed: number; finishedAt: string | null; lastResult: any };
}

export default function ManageAi() {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [tags, setTags] = useState<Tag[]>([]);
  const [recs, setRecs] = useState<Rec[]>([]);
  const [newTag, setNewTag] = useState("");
  const [from, setFrom] = useState(format(new Date(Date.now() - 90 * 86400000), "yyyy-MM-dd"));
  const [to, setTo] = useState(format(new Date(), "yyyy-MM-dd"));
  const [rec, setRec] = useState({ title: "", amount: "", frequency: "monthly", dayOfMonth: "1", startMonth: "1" });
  const [editRec, setEditRec] = useState<number | null>(null);
  const [lookback, setLookback] = useState("30");
  const [finecoBase, setFinecoBase] = useState("");

  const load = useCallback(async () => {
    const [s, t, r, w] = await Promise.all([api.ai.status(), api.ai.tags(), api.analytics.recurring(), api.wealth.getSettings()]);
    setStatus(s.data); setTags(t.data); setRecs(r.data);
    setLookback(String(w.data.ai_lookback_days ?? 30)); setFinecoBase(String(w.data.fineco_base_capital ?? ""));
  }, []);
  useEffect(() => { load().catch(() => toast.error("Caricamento fallito")); }, [load]);

  // Polling mentre il worker gira
  useEffect(() => {
    if (!status?.run.running) return;
    const t = setInterval(() => api.ai.status().then((s) => setStatus(s.data)), 3000);
    return () => clearInterval(t);
  }, [status?.run.running]);

  const run = async () => {
    try { await api.ai.run(); toast.success("Elaborazione AI avviata"); setTimeout(load, 800); }
    catch (e: any) { toast.error(e?.response?.data?.error || "Errore"); }
  };
  const reprocess = async () => {
    try { await api.ai.reprocess(from, to); toast.success("Riprocessamento avviato"); setTimeout(load, 800); }
    catch (e: any) { toast.error(e?.response?.data?.error || "Errore"); }
  };
  const addTag = async () => {
    if (!newTag.trim()) return;
    try { await api.ai.createTag(newTag); setNewTag(""); load(); } catch { toast.error("Tag già esistente"); }
  };
  const renameTag = async (t: Tag) => {
    const name = window.prompt("Nuovo nome tag", t.name);
    if (name && name !== t.name) { try { await api.ai.renameTag(t.id, name); load(); } catch { toast.error("Nome non valido o già in uso"); } }
  };
  const delTag = async (t: Tag) => {
    if (window.confirm(`Eliminare #${t.name}? Verrà rimosso da ${t.usage} transazioni.`)) { await api.ai.deleteTag(t.id); load(); }
  };
  const saveRec = async () => {
    try {
      await api.analytics.saveRecurring({ ...rec, amount: Number(rec.amount.replace(",", ".")), dayOfMonth: Number(rec.dayOfMonth), startMonth: Number(rec.startMonth) }, editRec ?? undefined);
      setRec({ title: "", amount: "", frequency: "monthly", dayOfMonth: "1", startMonth: "1" }); setEditRec(null); load();
    } catch { toast.error("Controlla titolo, importo e giorno"); }
  };
  const saveSettings = async () => {
    try { await api.wealth.updateSettings({ ai_lookback_days: Number(lookback), fineco_base_capital: Number(finecoBase.replace(",", ".")) }); toast.success("Salvato"); }
    catch { toast.error("Valori non validi"); }
  };

  if (!status) return <div className="p-8 flex justify-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  const r = status.run;
  return (
    <div className="px-3 pt-4 pb-28 max-w-md mx-auto md:max-w-3xl md:px-8 md:py-8 space-y-5">
      <div className="flex items-center gap-3">
        <Link to="/settings" className="p-1.5 glass-card rounded-2xl md:hidden"><ArrowLeft className="w-5 h-5" /></Link>
        <h1 className="text-xl font-bold">AI, tag e ricorrenti</h1>
      </div>

      <GlassCard className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold">Worker AI (12:30 e 19:30)</h2>
          <span className={`text-[11px] font-semibold ${status.reachable ? "text-green-400" : "text-red-400"}`}>
            {status.reachable ? "Workstation online" : "Workstation non raggiungibile"}
          </span>
        </div>
        <p className="text-[11px] text-muted-foreground">{status.model} · {status.llmUrl} · finestra automatica {status.lookbackDays} giorni</p>
        <div className="grid grid-cols-4 gap-2 text-center text-xs">
          {["pending", "completed", "failed", "skipped"].map((k) => (
            <div key={k} className="rounded-xl bg-white/5 p-2"><p className="font-bold text-base">{status.counts[k] ?? 0}</p><p className="text-muted-foreground">{k}</p></div>
          ))}
        </div>
        {r.running && <p className="text-xs text-yellow-400">In corso: {r.done + r.failed}/{r.total} (errori {r.failed})</p>}
        {!r.running && r.lastResult && <p className="text-[11px] text-muted-foreground">Ultimo giro: {JSON.stringify(r.lastResult)}</p>}
        <Button onClick={run} disabled={r.running} className="w-full gap-2 h-10"><Play className="w-4 h-4" /> Esegui AI ora</Button>

        <div className="pt-2 border-t border-white/10 space-y-2">
          <p className="text-xs font-semibold">Riprocessa storico con AI</p>
          <p className="text-[11px] text-muted-foreground">Solo movimenti bancari non ancora confermati da te. Tag e categoria vengono riassegnati.</p>
          <div className="flex gap-2">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9" />
          </div>
          <Button variant="secondary" onClick={reprocess} disabled={r.running} className="w-full h-9">Riprocessa intervallo</Button>
        </div>
      </GlassCard>

      <GlassCard className="p-5 space-y-3">
        <h2 className="text-sm font-bold">Tag</h2>
        <div className="flex flex-wrap gap-2">
          {tags.map((t) => (
            <span key={t.id} className="inline-flex items-center gap-1.5 pl-3 pr-1 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-semibold">
              #{t.name} <span className="text-muted-foreground font-normal">{t.usage}</span>
              <button onClick={() => renameTag(t)} className="p-1 hover:text-white text-muted-foreground"><Pencil className="w-3 h-3" /></button>
              <button onClick={() => delTag(t)} className="p-1 hover:text-red-400 text-muted-foreground"><Trash2 className="w-3 h-3" /></button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <Input placeholder="nuovo tag" value={newTag} onChange={(e) => setNewTag(e.target.value)} className="h-9" />
          <Button onClick={addTag} className="h-9"><Plus className="w-4 h-4" /></Button>
        </div>
      </GlassCard>

      <GlassCard className="p-5 space-y-3">
        <h2 className="text-sm font-bold">Spese ricorrenti</h2>
        {recs.map((x) => (
          <div key={x.id} className="flex items-center justify-between gap-2 text-sm p-2.5 rounded-xl bg-white/5">
            <div className="min-w-0">
              <p className="font-semibold truncate">{x.title}</p>
              <p className="text-[11px] text-muted-foreground">{x.amount.toFixed(2).replace(".", ",")} € · {x.frequency === "monthly" ? "mensile" : x.frequency === "quarterly" ? "trimestrale" : "annuale"} · giorno {x.dayOfMonth}</p>
            </div>
            <div className="flex shrink-0">
              <button className="p-2" onClick={() => { setEditRec(x.id); setRec({ title: x.title, amount: String(x.amount), frequency: x.frequency, dayOfMonth: String(x.dayOfMonth), startMonth: String(x.startMonth) }); }}><Pencil className="w-4 h-4" /></button>
              <button className="p-2 hover:text-red-400" onClick={async () => { await api.analytics.deleteRecurring(x.id); load(); }}><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
        ))}
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder="Titolo (es. Netflix)" value={rec.title} onChange={(e) => setRec({ ...rec, title: e.target.value })} className="h-9 col-span-2" />
          <Input placeholder="Importo €" inputMode="decimal" value={rec.amount} onChange={(e) => setRec({ ...rec, amount: e.target.value })} className="h-9" />
          <Input placeholder="Giorno addebito" inputMode="numeric" value={rec.dayOfMonth} onChange={(e) => setRec({ ...rec, dayOfMonth: e.target.value })} className="h-9" />
          <select value={rec.frequency} onChange={(e) => setRec({ ...rec, frequency: e.target.value })} className="h-9 rounded-md bg-white/5 border border-white/10 text-sm px-2">
            <option value="monthly" className="bg-black">Mensile</option><option value="quarterly" className="bg-black">Trimestrale</option><option value="yearly" className="bg-black">Annuale</option>
          </select>
          <Input placeholder="Mese di inizio (1-12)" inputMode="numeric" value={rec.startMonth} onChange={(e) => setRec({ ...rec, startMonth: e.target.value })} className="h-9" disabled={rec.frequency === "monthly"} />
        </div>
        <Button onClick={saveRec} className="w-full h-9">{editRec ? "Aggiorna" : "Aggiungi ricorrente"}</Button>
      </GlassCard>

      <GlassCard className="p-5 space-y-2">
        <h2 className="text-sm font-bold">Parametri</h2>
        <label className="text-xs text-muted-foreground">Finestra automatica AI (giorni)</label>
        <Input inputMode="numeric" value={lookback} onChange={(e) => setLookback(e.target.value)} className="h-9" />
        <label className="text-xs text-muted-foreground">Capitale iniziale Fineco (€)</label>
        <Input inputMode="decimal" value={finecoBase} onChange={(e) => setFinecoBase(e.target.value)} className="h-9" />
        <Button variant="secondary" onClick={saveSettings} className="w-full h-9">Salva parametri</Button>
      </GlassCard>
    </div>
  );
}
