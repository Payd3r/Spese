import { GlassCard } from "@/components/GlassCard";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";

const eur = (n: number) => `${n < 0 ? "-" : ""}${formatCurrency(n)} €`;
const COLORS: Record<string, string> = { green: "bg-green-400", yellow: "bg-yellow-400", red: "bg-red-500", unknown: "bg-white/30" };

/** Semaforo compatto del ritmo di spesa (mobile: sempre visibile in home). */
export function SpendingPaceLight() {
  const [d, setD] = useState<any>(null);
  useEffect(() => { api.analytics.spendingPace().then((r) => setD(r.data)).catch(() => {}); }, []);
  if (!d) return null;
  const label = d.status === "green" ? "Ritmo nella media" : d.status === "yellow" ? "Stai spendendo un po' di più" : d.status === "red" ? "Ritmo sopra la media" : "Storico insufficiente";
  return (
    <div className="glass-card px-4 py-3 flex items-center gap-3">
      <span className={`w-3.5 h-3.5 rounded-full shrink-0 ${COLORS[d.status]} shadow-glow`} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold truncate">{label}</p>
        <p className="text-[11px] text-muted-foreground">
          Oggi (giorno {d.day}): {eur(d.current)} · media storica {eur(d.average)}
        </p>
      </div>
    </div>
  );
}

export function InboxBanner() {
  const [n, setN] = useState(0);
  useEffect(() => { api.ai.reviewCount().then((r) => setN(r.data.count)).catch(() => {}); }, []);
  if (!n) return null;
  return (
    <Link to="/inbox" className="glass-card px-4 py-3 flex items-center justify-between">
      <span className="text-sm font-semibold">Transazioni da revisionare</span>
      <span className="min-w-6 h-6 px-2 rounded-full bg-white text-black text-xs font-bold flex items-center justify-center">{n}</span>
    </Link>
  );
}

export function InsightsWidgets() {
  const [fc, setFc] = useState<any>(null);
  const [sr, setSr] = useState<any>(null);
  const [fees, setFees] = useState<any>(null);
  useEffect(() => {
    api.analytics.monthForecast().then((r) => setFc(r.data)).catch(() => {});
    api.analytics.savingsRate().then((r) => setSr(r.data)).catch(() => {});
    api.analytics.fees().then((r) => setFees(r.data)).catch(() => {});
  }, []);
  const pct = (v: number | null) => (v == null ? "n/d" : `${v.toFixed(1).replace(".", ",")}%`);
  return (
    <div className="space-y-4">
      {fc && (
        <GlassCard className="p-5">
          <p className="text-xs text-muted-foreground uppercase font-semibold tracking-wider">Liquidità reale a fine mese</p>
          <p className="text-2xl font-extrabold mt-1">{eur(fc.projected)}</p>
          <p className="text-[11px] text-muted-foreground mt-1">
            Liquidità attuale {eur(fc.liquidity)} − ricorrenti residue {eur(fc.remainingRecurring)}
          </p>
          {fc.upcoming.length > 0 && (
            <p className="text-[11px] text-muted-foreground mt-1 truncate">
              In arrivo: {fc.upcoming.slice(0, 4).map((u: any) => `${u.title} (${u.day})`).join(", ")}
            </p>
          )}
        </GlassCard>
      )}
      {sr && (
        <GlassCard className="p-5">
          <p className="text-xs text-muted-foreground uppercase font-semibold tracking-wider">Tasso di risparmio</p>
          <div className="grid grid-cols-2 gap-3 mt-2">
            <div><p className="text-[11px] text-muted-foreground">Questo mese</p><p className="text-xl font-extrabold">{pct(sr.monthRate.rate)}</p></div>
            <div><p className="text-[11px] text-muted-foreground">Anno {sr.year}</p><p className="text-xl font-extrabold">{pct(sr.yearRate.rate)}</p></div>
          </div>
        </GlassCard>
      )}
      {fees && (
        <GlassCard className="p-5">
          <p className="text-xs text-muted-foreground uppercase font-semibold tracking-wider">Commissioni e costi {fees.year}</p>
          <p className="text-xl font-extrabold mt-1">{eur(fees.total)}</p>
          {fees.items.slice(0, 3).map((i: any) => (
            <p key={i.id} className="text-[11px] text-muted-foreground truncate">{i.title} · {formatCurrency(i.amount)} €</p>
          ))}
        </GlassCard>
      )}
    </div>
  );
}
