import { GlassCard } from "@/components/GlassCard";
import { ArrowLeft, Check, CheckCheck, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";
import { format } from "date-fns";

interface Item {
  id: number; title: string; rawDescription: string | null; amount: number; type: "income" | "expense"; transactionDate: string;
  categoryId: number; categoryName: string; accountName: string; tags: { id: number; name: string }[];
}
interface Cat { id: number; name: string; type: string; exclude_from_totals?: boolean; excludeFromTotals?: boolean }
interface Tag { id: number; name: string }

export default function Inbox() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [cats, setCats] = useState<Cat[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => {
    const [r, c, t] = await Promise.all([api.ai.review(), api.categories.getAll(), api.ai.tags()]);
    setItems(r.data); setCats((c.data.categories ?? c.data) as Cat[]); setTags(t.data);
  }, []);
  useEffect(() => { load().catch(() => toast.error("Caricamento fallito")); }, [load]);

  const confirm = async (ids: number[]) => {
    await api.ai.confirm(ids);
    setItems((cur) => cur?.filter((i) => !ids.includes(i.id)) ?? null);
  };
  const correct = async (it: Item, data: { categoryId?: number; tagIds?: number[] }) => {
    setBusy(it.id);
    try {
      await api.ai.correct(it.id, data);
      setItems((cur) => cur?.filter((i) => i.id !== it.id) ?? null);
      toast.success("Corretto e confermato");
    } catch { toast.error("Correzione non valida"); } finally { setBusy(null); }
  };
  const toggleTag = (it: Item, tagId: number) => {
    const has = it.tags.some((t) => t.id === tagId);
    const ids = has ? it.tags.filter((t) => t.id !== tagId).map((t) => t.id) : [...it.tags.map((t) => t.id), tagId];
    setItems((cur) => cur?.map((i) => (i.id === it.id ? { ...i, tags: tags.filter((t) => ids.includes(t.id)) } : i)) ?? null);
  };

  return (
    <div className="px-3 pt-4 pb-28 max-w-md mx-auto md:max-w-3xl md:px-8 md:py-8 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/settings" className="p-1.5 glass-card rounded-2xl md:hidden"><ArrowLeft className="w-5 h-5" /></Link>
          <h1 className="text-xl font-bold">Da revisionare</h1>
        </div>
        {items && items.length > 1 && (
          <Button variant="secondary" className="gap-2 h-9" onClick={() => confirm(items.map((i) => i.id))}>
            <CheckCheck className="w-4 h-4" /> Conferma tutte
          </Button>
        )}
      </div>
      {!items ? <div className="py-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin" /></div>
        : items.length === 0 ? <GlassCard className="p-6 text-center text-sm text-muted-foreground">Nessuna transazione da revisionare 🎉</GlassCard>
        : items.map((it) => {
          const sameType = cats.filter((c) => c.type === it.type && !(c.exclude_from_totals ?? c.excludeFromTotals));
          return (
            <GlassCard key={it.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">{it.title}</p>
                  {it.rawDescription && it.rawDescription !== it.title && (
                    <p className="text-[11px] text-muted-foreground break-words">{it.rawDescription}</p>
                  )}
                  <p className="text-[11px] text-muted-foreground mt-0.5">{format(new Date(it.transactionDate), "dd/MM/yyyy")} · {it.accountName}</p>
                </div>
                <p className={`font-extrabold text-sm shrink-0 ${it.type === "income" ? "text-green-400" : "text-white"}`}>
                  {it.type === "income" ? "+" : "-"}{formatCurrency(it.amount)} €
                </p>
              </div>
              <select
                value={it.categoryId}
                onChange={(e) => correct(it, { categoryId: Number(e.target.value), tagIds: it.tags.map((t) => t.id) })}
                className="w-full h-9 rounded-xl bg-white/5 border border-white/10 text-sm px-2"
              >
                {sameType.map((c) => <option key={c.id} value={c.id} className="bg-black">{c.name}</option>)}
              </select>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => {
                  const on = it.tags.some((x) => x.id === t.id);
                  return (
                    <button key={t.id} onClick={() => toggleTag(it, t.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${on ? "bg-white text-black border-white" : "border-white/15 text-muted-foreground"}`}>
                      #{t.name}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <Button className="flex-1 h-9 gap-1.5" disabled={busy === it.id}
                  onClick={() => correct(it, { tagIds: it.tags.map((t) => t.id) })}>
                  <Check className="w-4 h-4" /> Conferma
                </Button>
              </div>
            </GlassCard>
          );
        })}
    </div>
  );
}
