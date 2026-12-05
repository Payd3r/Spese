import { GlassCard } from "@/components/GlassCard";
import { BottomSheet } from "@/components/BottomSheet";
import { ArrowLeft, Loader2, RefreshCw, Pencil } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEffect, useState, useCallback } from "react";
import { LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { format } from "date-fns";

interface Holding {
  id: number; isin: string; ticker: string; name: string; quantity: number; avgCost: number; costBasis: number;
  quantityConfirmed: boolean; lastPrice: number | null; lastPriceAt: string | null; value: number; pnl: number; pnlPct: number;
}
interface Overview {
  liquidity: number; receivables: number; netWorth: number; netInvested: number; marketValue: number; investmentPnl: number;
  fineco: { netInvested: number; value: number; pnl: number; cashResidual: number; unallocated: number };
  kraken: { netDeposits: number; value: number; pnl: number; source: string };
  interactiveBrokers?: { value: number };
  holdings: Holding[]; krakenConfigured: boolean;
}
interface HistoryPoint { date: string; netInvested: number; marketValue: number; netWorth: number }

const eur = (n: number) => `${n < 0 ? "-" : ""}${formatCurrency(n)} €`;
const tone = (n: number) => (n > 0 ? "text-green-400" : n < 0 ? "text-red-400" : "text-white");

export default function Wealth() {
  const [data, setData] = useState<Overview | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [editing, setEditing] = useState<Holding | null>(null);
  const [qty, setQty] = useState("");
  const [cost, setCost] = useState("");
  const [ticker, setTicker] = useState("");
  const [adjust, setAdjust] = useState("");

  const load = useCallback(async () => {
    try {
      const [o, h, s] = await Promise.all([api.wealth.overview(), api.wealth.history(730), api.wealth.getSettings()]);
      setData(o.data); setHistory(h.data); setAdjust(String(s.data.kraken_initial_capital_adjust ?? 0));
    } catch { toast.error("Impossibile caricare il patrimonio"); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const sync = async () => {
    setSyncing(true);
    try {
      const r = await api.wealth.sync();
      const errs = r.data.prices.errors.length;
      toast.success(errs ? `Sincronizzato, ${errs} prezzi non aggiornati` : "Patrimonio sincronizzato");
      await load();
    } catch { toast.error("Sincronizzazione fallita"); } finally { setSyncing(false); }
  };

  const openEdit = (h: Holding) => { setEditing(h); setQty(String(h.quantity)); setCost(String(h.costBasis)); setTicker(h.ticker); };
  const saveHolding = async () => {
    if (!editing) return;
    try {
      await api.wealth.updateHolding(editing.id, { quantity: Number(qty.replace(",", ".")), costBasis: Number(cost.replace(",", ".")), ticker });
      toast.success("Posizione aggiornata"); setEditing(null); await api.wealth.refreshPrices(); await load();
    } catch { toast.error("Valori non validi"); }
  };
  const saveAdjust = async () => {
    try { await api.wealth.updateSettings({ kraken_initial_capital_adjust: Number(adjust.replace(",", ".")) }); toast.success("Rettifica salvata"); load(); }
    catch { toast.error("Valore non valido"); }
  };

  if (!data) return <div className="p-8 flex justify-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  const unconfirmed = data.holdings.filter((h) => !h.quantityConfirmed).length;

  return (
    <div className="px-3 pt-4 pb-28 max-w-md mx-auto md:max-w-5xl md:px-8 md:py-8 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/" className="p-1.5 glass-card rounded-2xl md:hidden"><ArrowLeft className="w-5 h-5" /></Link>
          <h1 className="text-xl font-bold">Patrimonio</h1>
        </div>
        <Button onClick={sync} disabled={syncing} className="gap-2 h-10 font-semibold">
          {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} Sincronizza ora
        </Button>
      </div>

      <GlassCard className="p-5">
        <p className="text-xs text-muted-foreground uppercase font-semibold tracking-wider">Patrimonio netto</p>
        <p className="text-3xl font-extrabold mt-1">{eur(data.netWorth)}</p>
        <div className="grid grid-cols-3 gap-3 mt-4 text-sm">
          <div><p className="text-[11px] text-muted-foreground">Liquidità</p><p className="font-bold">{eur(data.liquidity)}</p></div>
          <div><p className="text-[11px] text-muted-foreground">Investimenti</p><p className="font-bold">{eur(data.marketValue)}</p></div>
          <div><p className="text-[11px] text-muted-foreground">Crediti</p><p className="font-bold">{eur(data.receivables)}</p></div>
        </div>
      </GlassCard>

      <GlassCard className="p-5">
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="text-sm font-bold">Versato vs valore di mercato</h2>
          <span className={`text-sm font-bold ${tone(data.investmentPnl)}`}>{data.investmentPnl > 0 ? "+" : ""}{eur(data.investmentPnl)}</span>
        </div>
        {history.length < 2 ? (
          <p className="text-xs text-muted-foreground py-6 text-center">Il grafico si popola con uno snapshot al giorno (23:55) e a ogni "Sincronizza ora".</p>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={history}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="date" tickFormatter={(d) => format(new Date(d), "dd/MM")} tick={{ fontSize: 10 }} stroke="rgba(255,255,255,0.3)" />
              <YAxis domain={["auto", "auto"]} tick={{ fontSize: 10 }} stroke="rgba(255,255,255,0.3)" width={48} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
              <Tooltip formatter={(v: number) => eur(v)} labelFormatter={(d) => format(new Date(d), "dd/MM/yyyy")} contentStyle={{ background: "#111", border: "1px solid #333", borderRadius: 12 }} />
              <Line type="monotone" dataKey="netInvested" name="Capitale versato" stroke="#94a3b8" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="marketValue" name="Valore di mercato" stroke="#4ade80" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        )}
        <div className="flex gap-4 mt-2 text-[11px] text-muted-foreground">
          <span><span className="inline-block w-2 h-2 rounded-full bg-slate-400 mr-1" />Capitale versato {eur(data.netInvested)}</span>
          <span><span className="inline-block w-2 h-2 rounded-full bg-green-400 mr-1" />Valore di mercato {eur(data.marketValue)}</span>
        </div>
      </GlassCard>

      <GlassCard className="p-5">
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="text-sm font-bold">Fineco Advice Plus</h2>
          <span className={`text-sm font-bold ${tone(data.fineco.pnl)}`}>{data.fineco.pnl > 0 ? "+" : ""}{eur(data.fineco.pnl)}</span>
        </div>
        {unconfirmed > 0 && (
          <p className="text-xs text-yellow-400 mb-3">{unconfirmed} posizioni hanno quote stimate: tocca la matita e inserisci le quote esatte.</p>
        )}
        <div className="space-y-2">
          {data.holdings.map((h) => (
            <div key={h.id} className="flex items-center gap-3 p-3 rounded-2xl bg-white/5 border border-white/10">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold truncate">{h.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {h.ticker} · {h.quantity} quote{!h.quantityConfirmed && " (stima)"} · {h.lastPrice ? `${formatCurrency(h.lastPrice)} €` : "prezzo n/d"}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-bold">{eur(h.value)}</p>
                <p className={`text-[11px] font-semibold ${tone(h.pnl)}`}>{h.pnl > 0 ? "+" : ""}{formatCurrency(h.pnl)} € ({h.pnlPct > 0 ? "+" : ""}{h.pnlPct.toFixed(2).replace(".", ",")}%)</p>
              </div>
              <button onClick={() => openEdit(h)} className="p-2 rounded-xl hover:bg-white/10"><Pencil className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 mt-4 text-xs text-muted-foreground">
          <span>Liquidità residua Advice Plus: <b className="text-white">{eur(data.fineco.cashResidual)}</b></span>
          <span>Versato non allocato: <b className="text-white">{eur(data.fineco.unallocated)}</b></span>
          <span>Capitale versato: <b className="text-white">{eur(data.fineco.netInvested)}</b></span>
          <span>Controvalore: <b className="text-white">{eur(data.fineco.value)}</b></span>
        </div>
      </GlassCard>

      {!!data.interactiveBrokers?.value && (
        <GlassCard className="p-5 flex items-baseline justify-between">
          <h2 className="text-sm font-bold">Interactive Brokers <span className="text-[11px] font-normal text-muted-foreground">(al costo)</span></h2>
          <span className="text-sm font-bold">{eur(data.interactiveBrokers.value)}</span>
        </GlassCard>
      )}

      <GlassCard className="p-5">
        <div className="flex items-baseline justify-between mb-3">
          <h2 className="text-sm font-bold">Kraken Futures</h2>
          <span className="text-[11px] text-muted-foreground">{data.krakenConfigured ? `fonte: ${data.kraken.source}` : "chiavi non configurate"}</span>
        </div>
        <div className="grid grid-cols-3 gap-3 text-sm">
          <div><p className="text-[11px] text-muted-foreground">Equity</p><p className="font-bold">{eur(data.kraken.value)}</p></div>
          <div><p className="text-[11px] text-muted-foreground">Versato netto</p><p className="font-bold">{eur(data.kraken.netDeposits)}</p></div>
          <div><p className="text-[11px] text-muted-foreground">P&L bot</p><p className={`font-bold ${tone(data.kraken.pnl)}`}>{data.kraken.pnl > 0 ? "+" : ""}{eur(data.kraken.pnl)}</p></div>
        </div>
        <p className="text-[11px] text-muted-foreground mt-3">
          Il versato deriva dai giroconti verso il conto «Kraken» (crealo in Conti se non esiste). Rettifica capitale iniziale:
        </p>
        <div className="flex gap-2 mt-2">
          <Input inputMode="decimal" value={adjust} onChange={(e) => setAdjust(e.target.value)} className="h-9" />
          <Button variant="secondary" onClick={saveAdjust} className="h-9">Salva</Button>
        </div>
      </GlassCard>

      <BottomSheet isOpen={!!editing} onClose={() => setEditing(null)} title={editing?.name}>
        <div className="space-y-3 p-4 pb-8">
          <label className="text-xs text-muted-foreground">Quote</label>
          <Input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
          <label className="text-xs text-muted-foreground">Costo base totale (€)</label>
          <Input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} />
          <label className="text-xs text-muted-foreground">Ticker (Yahoo, es. SWDA.MI o EUNL.DE)</label>
          <Input value={ticker} onChange={(e) => setTicker(e.target.value)} />
          <Button onClick={saveHolding} className="w-full h-11 font-semibold">Salva</Button>
        </div>
      </BottomSheet>
    </div>
  );
}
