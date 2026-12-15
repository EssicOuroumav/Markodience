"use client";

import { Check, ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { addLever, moveLever, removeLever, saveOrganic, updateLever, type Lever } from "@/lib/strategyEdit";
import PageHeader from "./PageHeader";
import SaveIndicator, { type SaveState } from "./SaveIndicator";

/** Stratégie organique : des leviers sans budget publicitaire, modifiables à la main, chacun avec une action à cocher une fois faite. */
export default function OrganicTab({ brandId, levers: initial, initialDone }: { brandId: string; levers: Lever[]; initialDone: number[] }) {
  const [levers, setLevers] = useState<Lever[]>(initial);
  const [done, setDone] = useState<number[]>(initialDone);
  const [save, setSave] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);

  async function persist(nextLevers: Lever[], nextDone: number[]) {
    setLevers(nextLevers);
    setDone(nextDone);
    setSave("saving");
    setError(null);
    const r = await saveOrganic(createClient(), brandId, nextLevers, nextDone);
    if (!r.ok) setError(r.error);
    setSave(r.ok ? "saved" : "error");
  }

  const toggle = (i: number) => persist(levers, done.includes(i) ? done.filter((x) => x !== i) : [...done, i].sort((a, b) => a - b));
  const add = () => { const r = addLever(levers, done, { title: "Nouveau levier", why: "", action: "À préciser" }); return persist(r.levers, r.done); };
  const remove = (i: number) => { if (!window.confirm("Supprimer ce levier ?")) return; const r = removeLever(levers, done, i); return persist(r.levers, r.done); };
  const move = (i: number, dir: -1 | 1) => { const r = moveLever(levers, done, i, dir); return persist(r.levers, r.done); };
  const edit = (i: number, patch: Partial<Lever>) => {
    // Le titre et l'action ne peuvent pas rester vides : on garde l'ancienne valeur.
    const clean: Partial<Lever> = { ...patch };
    if ("title" in clean && !clean.title?.trim()) delete clean.title;
    if ("action" in clean && !clean.action?.trim()) delete clean.action;
    return persist(updateLever(levers, i, clean), done);
  };
  const local = (i: number, patch: Partial<Lever>) => setLevers((ls) => updateLever(ls, i, patch));

  return (
    <section className="rise">
      <PageHeader tab="organic">
        <SaveIndicator state={save} />
        <button type="button" className="btn-secondary" onClick={add}><Plus size={16} />Ajouter un levier</button>
      </PageHeader>
      {error && <p role="alert" className="mb-4 text-[15px] text-danger">{error}</p>}
      {levers.length === 0 ? (
        <article className="card-flat">
          <h2 className="section-title">Aucun levier pour l&apos;instant</h2>
          <p className="mt-2 max-w-2xl text-[15px] text-ink-secondary">Un levier est une façon de gagner de la portée sans budget publicitaire (répondre aux commentaires, proposer une publication commune…). Ajoutez le premier à la main, ou importez un plan depuis la Ligne éditoriale.</p>
          <button type="button" className="btn-primary mt-4" onClick={add}><Plus size={16} />Ajouter un levier</button>
        </article>
      ) : (
        <>
          <p className="mb-6 text-[15px] text-ink-secondary">{done.length} action{done.length > 1 ? "s" : ""} sur {levers.length} faite{done.length > 1 ? "s" : ""}. Cochez une action quand elle est réalisée.</p>
          <ol className="grid gap-4 lg:grid-cols-2">
            {levers.map((l, i) => {
              const ok = done.includes(i);
              return (
                <li key={i} className={`card-flat transition ${ok ? "opacity-70" : ""}`}>
                  <div className="flex items-start gap-3">
                    <span className="num flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-[14px] font-semibold text-accent">{String(i + 1).padStart(2, "0")}</span>
                    <div className="min-w-0 flex-1 space-y-2">
                      <input aria-label={`Titre du levier ${i + 1}`} className="input !py-1.5 text-[17px] font-semibold" maxLength={60} value={l.title} onChange={(e) => local(i, { title: e.target.value })} onBlur={(e) => edit(i, { title: e.target.value })} />
                      <textarea aria-label={`Pourquoi, levier ${i + 1}`} rows={2} className="input text-[15px]" maxLength={260} placeholder="Pourquoi ce levier ?" value={l.why} onChange={(e) => local(i, { why: e.target.value })} onBlur={(e) => edit(i, { why: e.target.value })} />
                      <textarea aria-label={`Action, levier ${i + 1}`} rows={2} className="input text-[15px] font-medium" maxLength={200} value={l.action} onChange={(e) => local(i, { action: e.target.value })} onBlur={(e) => edit(i, { action: e.target.value })} />
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" aria-pressed={ok} onClick={() => toggle(i)} className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-[14px] font-medium transition ${ok ? "border-success/40 bg-success/10" : "border-black/15 bg-white hover:border-accent/40"}`}>
                          <span className={`flex h-4 w-4 items-center justify-center rounded border ${ok ? "border-success bg-success text-white" : "border-black/25 bg-white"}`}>{ok && <Check size={11} strokeWidth={3.5} />}</span>
                          Action faite
                        </button>
                        <button type="button" className="btn-ghost !px-2" aria-label={`Monter le levier ${i + 1}`} disabled={i === 0} onClick={() => move(i, -1)}><ChevronUp size={16} /></button>
                        <button type="button" className="btn-ghost !px-2" aria-label={`Descendre le levier ${i + 1}`} disabled={i === levers.length - 1} onClick={() => move(i, 1)}><ChevronDown size={16} /></button>
                        <button type="button" className="btn-ghost !px-2 text-danger" aria-label={`Supprimer le levier ${i + 1}`} onClick={() => remove(i)}><Trash2 size={16} /></button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
