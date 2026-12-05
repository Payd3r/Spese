import { useEffect, useState } from "react";
import { Tag as TagIcon, X } from "lucide-react";
import { api } from "@/lib/api";

interface TagItem { id: number; name: string }

/** Barra fissa per applicare/rimuovere tag a tutte le transazioni selezionate. */
export function BulkTagBar({ selectedIds, totalVisible, onSelectAll, onClear, onDone }: {
  selectedIds: number[]; totalVisible: number;
  onSelectAll: () => void; onClear: () => void; onDone: () => void;
}) {
  const [tags, setTags] = useState<TagItem[]>([]);
  const [chosen, setChosen] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    api.ai.tags().then((r: any) => setTags(r.data?.tags ?? r.data ?? [])).catch(() => setTags([]));
  }, []);

  const toggle = (id: number) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  const run = async (mode: "add" | "remove") => {
    if (!chosen.length || !selectedIds.length) return;
    setBusy(true); setMsg(null);
    try {
      await api.ai.bulkTags(selectedIds, mode === "add" ? chosen : [], mode === "remove" ? chosen : []);
      setMsg(mode === "add" ? "Tag applicati" : "Tag rimossi");
      onDone();
    } catch { setMsg("Errore"); } finally { setBusy(false); }
  };

  return (
    <div className="fixed left-0 right-0 bottom-20 md:bottom-4 z-40 px-3">
      <div className="glass-card max-w-xl mx-auto p-3 space-y-2 border border-white/15">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold">{selectedIds.length} selezionate</span>
          <div className="flex items-center gap-3">
            <button className="underline" onClick={onSelectAll}>Tutte le {totalVisible} visibili</button>
            <button onClick={onClear} aria-label="Esci dalla selezione"><X className="w-4 h-4" /></button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tags.length === 0 && <span className="text-xs text-muted-foreground">Nessun tag: creane uno da Impostazioni → Tag e AI</span>}
          {tags.map((t) => (
            <button key={t.id} onClick={() => toggle(t.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${chosen.includes(t.id) ? "bg-white text-black border-white" : "bg-white/5 border-white/10"}`}>
              <TagIcon className="w-3 h-3 inline mr-1" />{t.name}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button disabled={busy || !chosen.length || !selectedIds.length} onClick={() => run("add")}
            className="flex-1 py-2 rounded-xl bg-white text-black text-xs font-bold disabled:opacity-40">Applica</button>
          <button disabled={busy || !chosen.length || !selectedIds.length} onClick={() => run("remove")}
            className="flex-1 py-2 rounded-xl bg-white/10 border border-white/15 text-xs font-bold disabled:opacity-40">Rimuovi</button>
          {msg && <span className="text-xs text-muted-foreground">{msg}</span>}
        </div>
      </div>
    </div>
  );
}
