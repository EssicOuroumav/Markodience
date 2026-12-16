"use client";

import { useState } from "react";
import { LEVER_BANK } from "@/lib/organicBank";
import { FREQ_LABEL } from "@/lib/organicLever";

/** Liste de leviers courants à cocher (sans IA) ; ceux déjà présents sont signalés. */
export default function LeverBank({ existing, onAdd, onClose }: { existing: string[]; onAdd: (titles: string[]) => void; onClose: () => void }) {
  const have = new Set(existing.map((t) => t.trim().toLowerCase()));
  const [picked, setPicked] = useState<string[]>([]);
  return (
    <article className="card-flat mb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">Leviers courants</h2>
        <button type="button" className="btn-ghost" onClick={onClose}>Fermer</button>
      </div>
      <p className="mt-1 text-[15px] text-ink-secondary">Cochez les leviers qui conviennent à la marque. Vous pourrez ensuite modifier le texte, le réseau, la fréquence et l&apos;indicateur.</p>
      <ul className="mt-4 grid gap-2 lg:grid-cols-2">
        {LEVER_BANK.map((l) => {
          const already = have.has(l.title.toLowerCase());
          return (
            <li key={l.title}>
              <label className={`flex gap-3 rounded-xl border p-3 ${already ? "border-black/5 opacity-60" : "border-black/10 hover:border-accent/40"}`}>
                <input type="checkbox" className="mt-1" disabled={already} checked={picked.includes(l.title)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, l.title] : p.filter((t) => t !== l.title)))} />
                <span>
                  <span className="block text-[15px] font-semibold">{l.title}</span>
                  <span className="block text-[14px] text-ink-secondary">{l.action}</span>
                  <span className="caption">{FREQ_LABEL[l.frequency]} · vise : {l.kpi}{already ? " · Déjà ajouté" : ""}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <button type="button" className="btn-primary mt-4" disabled={picked.length === 0} onClick={() => onAdd(picked)}>Ajouter {picked.length > 0 ? `${picked.length} levier${picked.length > 1 ? "s" : ""}` : "les leviers cochés"}</button>
    </article>
  );
}
