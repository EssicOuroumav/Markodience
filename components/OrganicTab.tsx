"use client";

import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import LeverStatus from "./LeverStatus";
import LeverBank from "./LeverBank";
import { addFromBank } from "@/lib/organicBank";
import { createClient } from "@/lib/supabase/client";
import { addLever, moveLever, removeLever, saveOrganic, updateLever, type Lever } from "@/lib/strategyEdit";
import PageHeader from "./PageHeader";
import { CHANNELS } from "@/lib/ai/schemas";
import { changeFrequency, doneCount, FREQ_LABEL, FREQUENCIES, isLate, isLeverDone, kpiOptions, todayIso, toggleLever, type Frequency } from "@/lib/organicLever";
import SaveIndicator, { type SaveState } from "./SaveIndicator";

/** Stratégie organique : des leviers sans budget publicitaire, modifiables à la main, chacun avec une action à cocher une fois faite. */
export default function OrganicTab({ brandId, levers: initial, initialDone, kpiNames = [] }: { brandId: string; levers: Lever[]; initialDone: number[]; kpiNames?: string[] | null }) {
  const choices = kpiOptions(kpiNames, initial.map((l) => l.kpi ?? ""));
  const [levers, setLevers] = useState<Lever[]>(initial);
  const [done, setDone] = useState<number[]>(initialDone);
  const [save, setSave] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);
  // Leviers dont l'indicateur visé est en saisie libre (« Autre ») : la liste reste sur « Autre » pendant la frappe.
  const [otherKpi, setOtherKpi] = useState<number[]>([]);
  // État courant (jamais périmé) et dernière version enregistrée ; les écritures passent l'une après l'autre.
  const current = useRef({ levers: initial, done: initialDone });
  const saved = useRef<Lever[]>(initial);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  function persist(nextLevers: Lever[], nextDone: number[]) {
    current.current = { levers: nextLevers, done: nextDone };
    setLevers(nextLevers);
    setDone(nextDone);
    setSave("saving");
    setError(null);
    queue.current = queue.current.then(async () => {
      const { levers: l, done: d } = current.current; // la dernière version, même si d'autres modifications sont arrivées entre-temps
      const r = await saveOrganic(createClient(), brandId, l, d);
      if (r.ok) saved.current = l;
      else setError(r.error);
      setSave(r.ok ? "saved" : "error");
    });
  }

  // Date du jour lue dans le navigateur (heure locale), puis relue chaque minute : rien ne dépend de l'heure du serveur.
  const [today, setToday] = useState("");
  useEffect(() => {
    const tick = () => setToday(todayIso());
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, []);
  const toggle = (i: number) => { const { levers: l, done: d } = current.current; const r = toggleLever(l, d, i, todayIso()); persist(r.levers, r.done); };
  const add = () => {
    const { levers: l, done: d } = current.current;
    const r = addLever(l, d, { title: "Nouveau levier", why: "", action: "À préciser" });
    if (r.refused) return setError(r.refused);
    persist(r.levers, r.done);
  };
  const [bank, setBank] = useState(false);
  const addBank = (titles: string[]) => {
    const { levers: l, done: d } = current.current;
    const r = addFromBank(l, d, titles);
    if (r.added > 0) persist(r.levers, r.done);
    if (r.refused) setError(r.refused);
    setBank(false);
  };
  const remove = (i: number) => { if (!window.confirm("Supprimer ce levier ?")) return; setOtherKpi([]); const { levers: l, done: d } = current.current; const r = removeLever(l, d, i); persist(r.levers, r.done); };
  const move = (i: number, dir: -1 | 1) => { setOtherKpi([]); const { levers: l, done: d } = current.current; const r = moveLever(l, d, i, dir); persist(r.levers, r.done); };
  const edit = (i: number, patch: Partial<Lever>) => {
    const { levers: l, done: d } = current.current;
    const field = Object.keys(patch)[0] as keyof Lever;
    const value = patch[field] ?? "";
    // Le titre et l'action ne peuvent pas rester vides : on rend l'ancienne valeur, sans rien écrire.
    if ((field === "title" || field === "action") && !value.trim()) {
      const back = updateLever(l, i, { [field]: saved.current[i]?.[field] ?? (field === "title" ? "Levier" : "À préciser") });
      current.current = { levers: back, done: d };
      return setLevers(back);
    }
    if (l[i] && l[i][field] === value && saved.current[i]?.[field] === value) return; // rien n'a changé
    persist(updateLever(l, i, patch), d);
  };
  const local = (i: number, patch: Partial<Lever>) => { const next = updateLever(current.current.levers, i, patch); current.current = { levers: next, done: current.current.done }; setLevers(next); };

  return (
    <section className="rise">
      <PageHeader tab="organic">
        <SaveIndicator state={save} />
        <button type="button" className="btn-secondary" onClick={() => setBank(true)}>Choisir des leviers courants</button>
        <button type="button" className="btn-secondary" onClick={add}><Plus size={16} />Ajouter un levier</button>
      </PageHeader>
      {bank && <LeverBank existing={levers.map((l) => l.title)} onAdd={addBank} onClose={() => setBank(false)} />}
      {error && <p role="alert" className="mb-4 text-[15px] text-danger">{error}</p>}
      {levers.length === 0 ? (
        <article className="card-flat">
          <h2 className="section-title">Aucun levier pour l&apos;instant</h2>
          <p className="mt-2 max-w-2xl text-[15px] text-ink-secondary">Un levier est une façon de gagner de la portée sans budget publicitaire (répondre aux commentaires, proposer une publication commune…). Ajoutez le premier à la main, ou importez un plan depuis la Ligne éditoriale.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className="btn-primary" onClick={() => setBank(true)}>Choisir des leviers courants</button>
            <button type="button" className="btn-secondary" onClick={add}><Plus size={16} />Ajouter un levier</button>
          </div>
        </article>
      ) : (
        <>
          <p className="mb-6 text-[15px] text-ink-secondary">{doneCount(levers, done, today)} action{doneCount(levers, done, today) > 1 ? "s" : ""} sur {levers.length} faite{doneCount(levers, done, today) > 1 ? "s" : ""}. Cochez une action quand elle est réalisée : une action répétée redevient à faire à chaque nouvelle période.</p>
          <ol className="grid gap-4 lg:grid-cols-2">
            {levers.map((l, i) => {
              const ok = isLeverDone(l, i, done, today);
              const late = isLate(l, i, done, today);
              return (
                <li key={i} className={`card-flat transition ${ok ? "opacity-70" : ""}`}>
                  <div className="flex items-start gap-3">
                    <span className="num flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-[14px] font-semibold text-accent">{String(i + 1).padStart(2, "0")}</span>
                    <div className="min-w-0 flex-1 space-y-2">
                      <input aria-label={`Titre du levier ${i + 1}`} className="input !py-1.5 text-[17px] font-semibold" maxLength={60} value={l.title} onChange={(e) => local(i, { title: e.target.value })} onBlur={(e) => edit(i, { title: e.target.value })} />
                      <textarea aria-label={`Pourquoi, levier ${i + 1}`} rows={2} className="input text-[15px]" maxLength={260} placeholder="Pourquoi ce levier ?" value={l.why} onChange={(e) => local(i, { why: e.target.value })} onBlur={(e) => edit(i, { why: e.target.value })} />
                      <textarea aria-label={`Action, levier ${i + 1}`} rows={2} className="input text-[15px] font-medium" maxLength={200} value={l.action} onChange={(e) => local(i, { action: e.target.value })} onBlur={(e) => edit(i, { action: e.target.value })} />
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="text-[13px] text-ink-secondary">Réseau
                          <select className="input mt-1 !py-1.5 text-[14px]" value={l.network ?? ""} onChange={(e) => edit(i, { network: e.target.value })}>
                            <option value="">Tous les réseaux</option>
                            {[...CHANNELS, ...(l.network && !(CHANNELS as readonly string[]).includes(l.network) ? [l.network] : [])].map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </label>
                        <label className="text-[13px] text-ink-secondary">Fréquence
                          <select className="input mt-1 !py-1.5 text-[14px]" value={l.frequency ?? "once"} onChange={(e) => { const { levers: cl, done: cd } = current.current; const r = changeFrequency(cl, cd, i, e.target.value as Frequency); persist(r.levers, r.done); }}>
                            {FREQUENCIES.map((f) => <option key={f} value={f}>{FREQ_LABEL[f]}</option>)}
                          </select>
                        </label>
                        {(l.frequency ?? "once") === "once" && (
                          <label className="text-[13px] text-ink-secondary">Échéance
                            <input type="date" className="input mt-1 !py-1.5 text-[14px]" value={l.due ?? ""} onChange={(e) => edit(i, { due: e.target.value })} />
                          </label>
                        )}
                        <label className="text-[13px] text-ink-secondary">Indicateur visé
                          <select className="input mt-1 !py-1.5 text-[14px]" value={otherKpi.includes(i) || (l.kpi && !choices.includes(l.kpi)) ? "__autre" : (l.kpi ?? "")} onChange={(e) => {
                            if (e.target.value === "__autre") return setOtherKpi((o) => [...o, i]);
                            setOtherKpi((o) => o.filter((x) => x !== i));
                            edit(i, { kpi: e.target.value });
                          }}>
                            <option value="">Aucun</option>
                            {choices.map((k) => <option key={k} value={k}>{k}</option>)}
                            <option value="__autre">Autre (à écrire)</option>
                          </select>
                          {(otherKpi.includes(i) || (l.kpi && !choices.includes(l.kpi))) && (
                            <input aria-label={`Indicateur visé, levier ${i + 1}`} className="input mt-1 !py-1.5 text-[14px]" maxLength={80} placeholder="Ex. : Contacts WhatsApp" value={l.kpi ?? ""} onFocus={() => setOtherKpi((o) => (o.includes(i) ? o : [...o, i]))} onChange={(e) => local(i, { kpi: e.target.value })} onBlur={(e) => edit(i, { kpi: e.target.value.trim() })} />
                          )}
                        </label>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <LeverStatus ok={ok} late={late} frequency={l.frequency ?? "once"} onToggle={() => toggle(i)} />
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
