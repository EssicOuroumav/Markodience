"use client";

import { ChevronDown, Lightbulb, Plus, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { callGenerate } from "@/lib/api";
import { AI_OFF_TITLE, NoAiNotice, useAiAvailable } from "./AiAvailability";
import { createClient } from "@/lib/supabase/client";
import { PRIORITIES, PRIORITY_LABEL, type Diagnostic, type Priority } from "@/lib/strategy/schemas";
import { notifyProgress } from "@/lib/progressEvents";
import EditableText from "./EditableText";
import EmptyState from "./EmptyState";
import GenerateError from "./GenerateError";
import { clampPct, createPillar } from "@/lib/manualEntry";
import PageHeader from "./PageHeader";
import PdfExportButton from "./PdfExportButton";
import { buildPillarsPdf } from "@/lib/planPdf";
import SaveIndicator, { type SaveState } from "./SaveIndicator";

export type Pillar = {
  id: string; name: string | null; description: string | null; examples: string[] | null; pct: number | null; role: string | null;
  objective: string | null; persona_ids: string[] | null; subthemes: string[] | null; cta: string | null; kpi: string | null; rationale: string | null; status: "hypothese" | "valide" | null;
};
const COLUMNS = "id, name, description, examples, pct, role, objective, persona_ids, subthemes, cta, kpi, rationale, status";
const fileBrand = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "") || "Marque";
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const SEGMENT = ["bg-accent", "bg-accent-light", "bg-success", "bg-warning", "bg-ink/70", "bg-black/25", "bg-accent/50"];

export default function PillarsTab({ brandId, initial, objectives, personas, diagnostic: initialDiag, ideaCounts: initialCounts, brandName = "", exportOpts = { watermark: false, footer: "Markodience" } }: {
  brandName?: string;
  exportOpts?: { color?: string | null; logo?: string | null; watermark: boolean; footer: string };
  brandId: string; initial: Pillar[]; objectives: string[]; personas: { id: string; name: string }[]; diagnostic: Diagnostic | null; ideaCounts: Record<string, { total: number; kept: number }>;
}) {
  const supabase = createClient();
  const ai = useAiAvailable();
  const [pillars, setPillars] = useState<Pillar[]>(initial);
  const [diagnostic, setDiagnostic] = useState<Diagnostic | null>(initialDiag);
  const [counts, setCounts] = useState(initialCounts);
  const [priority, setPriority] = useState<Priority>(initialDiag?.input?.priority ?? "notoriete");
  const [problem, setProblem] = useState(initialDiag?.input?.problem ?? "");
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>("idle");
  const [pctNote, setPctNote] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  async function exportPdf(build: () => { save(name: string): void }, name: string) {
    setPdfBusy(true);
    setError(null);
    try {
      build().save(name);
    } catch {
      setError("Le PDF n'a pas pu être créé. Réessayez.");
    } finally {
      setPdfBusy(false);
    }
  }

  const total = pillars.reduce((n, p) => n + (p.pct ?? 0), 0);

  async function reload() {
    const [{ data }, { data: id }, { data: ideas }] = await Promise.all([
      supabase.from("content_pillars").select(COLUMNS).eq("brand_profile_id", brandId).order("pct", { ascending: false, nullsFirst: false }),
      supabase.from("brand_identity").select("diagnostic").eq("brand_profile_id", brandId).maybeSingle(),
      supabase.from("content_ideas").select("pillar_id, status").eq("brand_profile_id", brandId),
    ]);
    setPillars((data as Pillar[]) ?? []);
    setDiagnostic((id?.diagnostic as Diagnostic | null) ?? null);
    const c: Record<string, { total: number; kept: number }> = {};
    for (const i of ideas ?? []) if (i.pillar_id) { c[i.pillar_id] ??= { total: 0, kept: 0 }; c[i.pillar_id].total++; if (i.status === "retenue" || i.status === "produite") c[i.pillar_id].kept++; }
    setCounts(c);
  }

  async function build() {
    if (pillars.length > 0 && !window.confirm("Refaire l'analyse remplace vos piliers actuels (et détache leurs idées). Continuer ?")) return;
    setLoading("build");
    setError(null);
    const res = await callGenerate({ type: "pillars", brand_profile_id: brandId, brief: { priority, problem: problem.trim() } });
    if (!res.ok) { setLoading(null); return setError(res.error); }
    await reload();
    setLoading(null);
    notifyProgress();
  }

  async function genIdeas(p: Pillar) {
    setLoading(p.id);
    setError(null);
    const res = await callGenerate({ type: "ideas", brand_profile_id: brandId, pillar_id: p.id, count: 6 });
    if (!res.ok) { setLoading(null); return setError(res.error); }
    await reload();
    setLoading(null);
  }

  async function patch(id: string, p: Partial<Pillar>) {
    setPillars((ps) => ps.map((x) => (x.id === id ? { ...x, ...p } : x)));
    setSave("saving");
    const { error: err } = await supabase.from("content_pillars").update(p).eq("id", id);
    setSave(err ? "error" : "saved");
  }

  async function add() {
    setSave("saving");
    const r = await createPillar<Pillar>(supabase, brandId, "Nouveau pilier", 0, COLUMNS);
    if (!r.ok) {
      setError(r.error);
      return setSave("error");
    }
    setPillars((ps) => [...ps, r.pillar]);
    setSave("saved");
  }

  async function remove(id: string) {
    if (!window.confirm("Supprimer ce pilier ? Ses idées restent dans la banque, détachées.")) return;
    setSave("saving");
    const { error: err } = await supabase.from("content_pillars").delete().eq("id", id);
    if (err) return setSave("error");
    setPillars((ps) => ps.filter((p) => p.id !== id));
    setSave("saved");
  }

  const briefOpen = pillars.length === 0;
  const th = "px-3 py-2 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-secondary";
  return (
    <section className="rise space-y-6">
      <PageHeader tab="pillars">
        <SaveIndicator state={save} />
        <PdfExportButton busy={pdfBusy} emptyReason={pillars.length ? null : "Ajoutez d'abord un pilier."}
          onExport={() => void exportPdf(() => buildPillarsPdf({ brandName, ...exportOpts, pillars }), `Piliers_${fileBrand(brandName)}.pdf`)} />
      </PageHeader>

      {error && <GenerateError message={error} onRetry={() => setError(null)} />}
      {pctNote && <p role="status" className="caption text-warning">{pctNote}</p>}

      {pillars.length === 0 ? (
        <EmptyState illustration="pillars" title="Aucun pilier pour l'instant" text="Un pilier est un grand thème durable de vos publications. Ajoutez-les à la main, importez un plan, ou partez du brief ci-dessous.">
          <button type="button" className="btn-secondary" onClick={add}><Plus size={16} />Ajouter un pilier</button>
        </EmptyState>
      ) : (
        <>
          <article className="card-flat">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="section-title">Répartition du contenu</h2><span className={`num rounded-pill px-3 py-1 text-[13px] font-semibold ${total === 100 ? "bg-success/20" : "bg-warning/25"}`}>{total} %{total !== 100 && " — le total doit faire 100 %"}</span></div>
            <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-canvas" role="img" aria-label="Répartition des piliers">
              {pillars.map((p, i) => <span key={p.id} className={SEGMENT[i % SEGMENT.length]} style={{ width: `${Math.min(p.pct ?? 0, 100)}%` }} title={`${p.name} ${p.pct ?? 0} %`} />)}
            </div>
          </article>

          <article className="card-flat !p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-[14px]">
                <thead><tr className="border-b hairline"><th className={th}>Pilier</th><th className={th}>Part</th><th className={th}>Objectif</th><th className={th}>Indicateur</th><th className={th}>Statut</th><th className={th}><span className="sr-only">Actions</span></th></tr></thead>
                {pillars.map((p, i) => {
                  const linked = new Set(p.persona_ids ?? []);
                  return (
                    <tbody key={p.id} className="border-b hairline align-top last:border-b-0">
                      <tr>
                        <td className="px-3 py-2"><span className="flex items-center gap-2"><span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${SEGMENT[i % SEGMENT.length]}`} /><EditableText label={`Nom du pilier ${i + 1}`} className="font-semibold" value={p.name ?? ""} onSave={(v) => patch(p.id, { name: v })} /></span></td>
                        <td className="px-3 py-2"><label className="flex items-center gap-1"><input type="number" min={0} max={100} aria-label={`Part de ${p.name}`} className="input !w-[68px] !py-1 text-center" value={p.pct ?? 0} onChange={(e) => { setPctNote(null); setPillars((ps) => ps.map((x) => (x.id === p.id ? { ...x, pct: Number(e.target.value) } : x))); }} onBlur={(e) => { const c = clampPct(e.target.value); setPctNote(c.message ? `${p.name || "Ce pilier"} : ${c.message}` : null); patch(p.id, { pct: c.value }); }} /> %</label></td>
                        <td className="px-3 py-2">
                          <select aria-label={`Objectif de ${p.name}`} className="input !py-1 text-[14px]" value={p.objective ?? ""} onChange={(e) => patch(p.id, { objective: e.target.value || null })}>
                            <option value="">—</option>
                            {objectives.map((o) => <option key={o} value={o}>{o}</option>)}
                            {p.objective && !objectives.includes(p.objective) && <option value={p.objective}>{p.objective}</option>}
                          </select>
                        </td>
                        <td className="px-3 py-2"><EditableText label={`Indicateur de ${p.name}`} placeholder="Ex. : clics WhatsApp" value={p.kpi ?? ""} onSave={(v) => patch(p.id, { kpi: v })} /></td>
                        <td className="px-3 py-2"><button type="button" aria-pressed={p.status === "valide"} onClick={() => patch(p.id, { status: p.status === "valide" ? "hypothese" : "valide" })} className={`rounded-pill px-3 py-1 text-[12px] font-semibold ${p.status === "valide" ? "bg-success/20 text-ink" : "bg-black/[0.06] text-ink-secondary"}`}>{p.status === "valide" ? "Validé" : "Hypothèse"}</button></td>
                        <td className="px-3 py-2 text-right"><button type="button" className="btn-ghost !px-2 text-ink-secondary hover:text-danger" aria-label={`Supprimer ${p.name}`} onClick={() => remove(p.id)}><Trash2 size={15} /></button></td>
                      </tr>
                      <tr>
                        <td colSpan={6} className="px-3 pb-3">
                          <details>
                            <summary className="cursor-pointer text-[13px] font-medium text-accent">Détail du pilier</summary>
                            <div className="mt-2 grid gap-x-5 gap-y-2 sm:grid-cols-2">
                              <div className="sm:col-span-2"><p className="caption font-semibold uppercase">Pourquoi ce pilier</p><EditableText multiline label="Pourquoi ce pilier" className="text-[14px]" placeholder="Lien avec les informations de la marque." value={p.rationale ?? p.description ?? ""} onSave={(v) => patch(p.id, { rationale: v, description: v })} /></div>
                              <div><p className="caption font-semibold uppercase">Sous-thèmes</p><EditableText multiline label="Sous-thèmes (un par ligne)" className="text-[14px]" placeholder="Un sous-thème par ligne" value={(p.subthemes ?? []).join("\n")} onSave={(v) => patch(p.id, { subthemes: lines(v) })} /></div>
                              <div><p className="caption font-semibold uppercase">Formats</p><EditableText multiline label="Formats (un par ligne)" className="text-[14px]" placeholder="Un format par ligne" value={(p.examples ?? []).join("\n")} onSave={(v) => patch(p.id, { examples: lines(v) })} /></div>
                              <div><p className="caption font-semibold uppercase">Appel à l&apos;action</p><EditableText label="Appel à l'action" className="text-[14px]" placeholder="Ex. : Commandez sur WhatsApp" value={p.cta ?? ""} onSave={(v) => patch(p.id, { cta: v })} /></div>
                              <div>
                                <p className="caption font-semibold uppercase">Cibles servies</p>
                                <div className="mt-1 flex flex-wrap gap-1.5">
                                  {personas.length === 0 ? <span className="text-[13px] text-ink-secondary">Aucune cible décrite</span> : personas.map((c) => {
                                    const on = linked.has(c.id);
                                    return <button key={c.id} type="button" aria-pressed={on} onClick={() => patch(p.id, { persona_ids: on ? [...linked].filter((x) => x !== c.id) : [...linked, c.id] })} className={`rounded-pill border px-2.5 py-1 text-[12px] font-medium ${on ? "border-accent bg-accent text-white" : "border-black/10 bg-white text-ink-secondary"}`}>{c.name}</button>;
                                  })}
                                </div>
                              </div>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <Link href={`/dashboard/ideas?pillar=${p.id}`} className="btn-secondary !py-1.5 text-[14px]"><Lightbulb size={15} />{counts[p.id]?.total ? `${counts[p.id].total} idée${counts[p.id].total > 1 ? "s" : ""}` : "Banque d'idées"}</Link>
                              <button type="button" className="btn-secondary !py-1.5 text-[14px]" onClick={() => genIdeas(p)} disabled={loading !== null || !ai} title={ai ? undefined : AI_OFF_TITLE}><Sparkles size={15} />{loading === p.id ? "Génération…" : "Générer des idées"}</button>
                            </div>
                          </details>
                        </td>
                      </tr>
                    </tbody>
                  );
                })}
              </table>
            </div>
            <div className="border-t hairline px-3 py-3"><button type="button" className="btn-secondary" onClick={add}><Plus size={16} />Ajouter un pilier</button></div>
          </article>
        </>
      )}

      <details className="card-flat" open={briefOpen}>
        <summary className="flex cursor-pointer items-center justify-between gap-3 text-[17px] font-semibold">Brouillon avec l&apos;IA (option) <ChevronDown size={18} className="text-ink-secondary" /></summary>
        <p className="mt-2 max-w-3xl text-[15px] text-ink-secondary">Indiquez l&apos;objectif prioritaire et le problème actuel : l&apos;IA propose des piliers comme des hypothèses que vous validez ensuite.</p>
        <div className="mt-4 grid gap-4 lg:grid-cols-[320px_1fr]">
          <div><label className="label" htmlFor="priority">Objectif prioritaire</label>
            <select id="priority" className="input" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>{PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}</select></div>
          <div><label className="label" htmlFor="problem">Problème actuel de communication <span className="font-normal text-ink-secondary">(facultatif)</span></label>
            <textarea id="problem" rows={3} className="input" maxLength={800} placeholder="Ex. : beaucoup de vues mais peu de dons ; le public ne comprend pas ce que nous faisons." value={problem} onChange={(e) => setProblem(e.target.value)} /></div>
        </div>
        {!ai && <div className="mt-4"><NoAiNotice what="L'analyse automatique du brief n'est pas disponible pour le moment." manual="Ajoutez vos piliers à la main dans le tableau. " /></div>}
        <button type="button" className="btn-primary mt-4" onClick={build} disabled={loading !== null || !ai} title={ai ? undefined : AI_OFF_TITLE}><Sparkles size={16} />{loading === "build" ? "Analyse en cours…" : pillars.length ? "Refaire l'analyse et les piliers" : "Analyser mon brief et construire les piliers"}</button>
        {diagnostic && (
          <div className="mt-5 grid gap-4 border-t hairline pt-4 lg:grid-cols-3">
            <div><p className="caption font-semibold uppercase">Problème identifié</p><p className="mt-1 text-[15px]">{diagnostic.problem}</p></div>
            <div><p className="caption font-semibold uppercase">Objectif prioritaire</p><p className="mt-1 text-[15px]">{diagnostic.priority_objective}</p></div>
            <div><p className="caption font-semibold uppercase">Hypothèses à vérifier</p><ul className="mt-1 list-disc space-y-1 pl-5 text-[15px]">{diagnostic.hypotheses.map((h) => <li key={h}>{h}</li>)}</ul></div>
          </div>
        )}
      </details>
    </section>
  );
}
