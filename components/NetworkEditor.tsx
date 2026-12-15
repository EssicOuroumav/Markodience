"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { updateNetworkProfile, type Rule } from "@/lib/strategyEdit";
import type { NetworkStage } from "@/lib/plan/schemas";

/** Fiche d'un réseau modifiable à la main : fréquence, format prioritaire, heure optimale et règles (sans IA). */
export default function NetworkEditor({ brandId, channel, profile, onSaved }: { brandId: string; channel: string; profile: NetworkStage | null; onSaved: (p: NetworkStage) => void }) {
  const [frequency, setFrequency] = useState(profile?.frequency ?? "");
  const [format, setFormat] = useState(profile?.format ?? "");
  const [hours, setHours] = useState(profile?.best_hours ?? "");
  const [rules, setRules] = useState<Rule[]>(profile?.rules ?? []);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function save() {
    setState("saving");
    setError(null);
    const clean = rules.filter((r) => r.label.trim() && r.text.trim());
    const dropped = rules.length - clean.length;
    const patch = { frequency: frequency.trim(), format: format.trim(), best_hours: hours.trim(), rules: clean };
    const r = await updateNetworkProfile(createClient(), brandId, channel, patch);
    if (!r.ok) {
      setError(r.error);
      return setState("error");
    }
    setRules(clean);
    setNotice(dropped > 0 ? `${dropped} règle${dropped > 1 ? "s" : ""} sans titre ou sans texte n'${dropped > 1 ? "ont" : "a"} pas été enregistrée${dropped > 1 ? "s" : ""}.` : null);
    setState("saved");
    onSaved({
      network: channel, headline: profile?.headline ?? channel, lead: profile?.lead ?? "", rules_title: profile?.rules_title ?? "Règles", method: profile?.method ?? "",
      ...patch,
    });
  }

  return (
    <details className="card-flat mt-4">
      <summary className="cursor-pointer text-[16px] font-semibold">Modifier la fiche de {channel}</summary>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <div><label className="label" htmlFor="net-freq">Fréquence</label><input id="net-freq" className="input" maxLength={160} value={frequency} onChange={(e) => setFrequency(e.target.value)} placeholder="3 publications par semaine" /></div>
        <div><label className="label" htmlFor="net-format">Format prioritaire</label><input id="net-format" className="input" maxLength={200} value={format} onChange={(e) => setFormat(e.target.value)} placeholder="Reel" /></div>
        <div><label className="label" htmlFor="net-hours">Heure optimale</label><input id="net-hours" className="input" maxLength={160} value={hours} onChange={(e) => setHours(e.target.value)} placeholder="12h30 et 18h30" /></div>
      </div>
      <div className="mt-4 space-y-2">
        <p className="label">Règles du réseau</p>
        {rules.map((r, i) => (
          <div key={i} className="grid gap-2 md:grid-cols-[200px_1fr_auto]">
            <input aria-label={`Titre de la règle ${i + 1}`} className="input" maxLength={80} value={r.label} onChange={(e) => setRules((rs) => rs.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} />
            <input aria-label={`Texte de la règle ${i + 1}`} className="input" maxLength={400} value={r.text} onChange={(e) => setRules((rs) => rs.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)))} />
            <button type="button" className="btn-ghost !px-2 text-danger" aria-label={`Supprimer la règle ${i + 1}`} onClick={() => setRules((rs) => rs.filter((_, k) => k !== i))}><Trash2 size={16} /></button>
          </div>
        ))}
        <button type="button" className="btn-ghost" onClick={() => setRules((rs) => [...rs, { label: "", text: "" }])}><Plus size={16} />Ajouter une règle</button>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button type="button" className="btn-primary" disabled={state === "saving"} onClick={save}>{state === "saving" ? "Enregistrement…" : "Enregistrer la fiche"}</button>
        {state === "saved" && <span role="status" className="caption">Enregistré</span>}
        {notice && <span role="status" className="caption text-warning">{notice}</span>}
        {error && <span role="alert" className="text-[14px] text-danger">{error}</span>}
      </div>
    </details>
  );
}
