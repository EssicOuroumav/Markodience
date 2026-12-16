"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { callGenerate } from "@/lib/api";
import { addDays } from "@/lib/posts";
import { periodRange, type EntryStatus, type PeriodMonths } from "@/lib/editorial";
import { createWeek } from "@/lib/manualEntry";
import { extendLine, extendLines, weeksForMonths } from "@/lib/lineExtend";
import { buildEditorialPdf } from "@/lib/planPdf";
import PdfExportButton from "./PdfExportButton";
import ExtendLineForm from "@/components/editorial/ExtendLineForm";
import GenerateError from "./GenerateError";
import SaveIndicator, { type SaveState } from "./SaveIndicator";
import PageHeader from "./PageHeader";
import ImportPlanPanel from "./ImportPlanPanel";
import { AI_OFF_TITLE, NoAiNotice, useAiAvailable } from "./AiAvailability";
import NetworkEditor from "./NetworkEditor";
import EmptyState from "./EmptyState";
import { NetworkInfo } from "./StrategyBlocks";
import LineView, { type LineRow, type RowPatch } from "./editorial/LineView";
import type { NetworkStage } from "@/lib/plan/schemas";

export type Entry = {
  id: string;
  editorial_line_id: string;
  week_number: number | null;
  position: number | null;
  theme: string | null;
  content_type: string | null;
  format: string | null;
  frequency: string | null;
  suggested_time: string | null;
  status: EntryStatus | null;
  validation_status: "non_requis" | "en_attente" | "valide" | null;
  validated_by: string | null;
  validated_at: string | null;
  validation_requested_by: string | null;
  validation_requested_at: string | null;
  phase?: "avant" | "pendant" | "apres" | "evergreen" | null;
  campaign?: string | null;
};
export type Line = { id: string; channel: string | null; period_start: string | null; period_end: string | null };

const ENTRY_COLUMNS =
  "id, editorial_line_id, week_number, position, theme, content_type, format, frequency, suggested_time, status, validation_status, validated_by, validated_at, validation_requested_by, validation_requested_at, phase, campaign";
const fileBrand = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "") || "Marque";
const CHANNEL_OPTIONS = ["Facebook", "Instagram", "TikTok", "YouTube", "Site web", "Autre"];

export default function EditorialTab({
  brandId,
  initialLines,
  initialEntries,
  pillarCount = 0,
  brand = { name: "", sector: null, about: null, pillars: [] },
  profiles = {},
  initialRows = [],
  pillarRoles = {},
  exportOpts = { watermark: false, footer: "Markodience" },
}: {
  brandId: string;
  initialLines: Line[];
  initialEntries: Entry[];
  pillarCount?: number;
  brand?: { name: string; sector?: string | null; about?: string | null; pillars: string[] };
  profiles?: Record<string, NetworkStage>;
  initialRows?: LineRow[];
  pillarRoles?: Record<string, string>;
  exportOpts?: { color?: string | null; logo?: string | null; watermark: boolean; footer: string };
}) {
  const supabase = createClient();
  const [lines, setLines] = useState<Line[]>(initialLines);
  const [entries, setEntries] = useState<Entry[]>(initialEntries);
  const [extendMonths, setExtendMonths] = useState(4);
  const [extendScope, setExtendScope] = useState<"one" | "all">("one");
  const [extending, setExtending] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [rows, setRows] = useState<LineRow[]>(initialRows);
  const [activeId, setActiveId] = useState<string | null>(initialLines[0]?.id ?? null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [channelChoice, setChannelChoice] = useState("Facebook");
  const [customChannel, setCustomChannel] = useState("");
  const [months, setMonths] = useState<PeriodMonths>(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>("idle");
  const [weekDate, setWeekDate] = useState("");
  const [weekTheme, setWeekTheme] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const ai = useAiAvailable();
  const [importing, setImporting] = useState(false);
  const [profs, setProfs] = useState<Record<string, NetworkStage>>(profiles);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => menuRef.current && !menuRef.current.contains(e.target as Node) && setMenuOpen(false);
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const active = lines.find((l) => l.id === activeId) ?? null;
  const lineEntries = entries
    .filter((e) => e.editorial_line_id === activeId)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

  const rowsByEntry = new Map<string, LineRow[]>();
  for (const r of rows) if (r.editorial_entry_id) rowsByEntry.set(r.editorial_entry_id, [...(rowsByEntry.get(r.editorial_entry_id) ?? []), r]);

  async function addRow(entryId: string, weekStart: string) {
    if (!active) return;
    setError(null);
    const used = new Set((rowsByEntry.get(entryId) ?? []).map((r) => r.scheduled_date));
    const date = Array.from({ length: 7 }, (_, k) => addDays(weekStart, k)).find((d) => !used.has(d)) ?? weekStart;
    setSave("saving");
    const pillar = Object.keys(pillarRoles)[0] ?? null;
    const { data, error: err } = await supabase
      .from("posts")
      .insert({ brand_profile_id: brandId, channel: active.channel, scheduled_date: date, idea: "", hook: "", caption: "", pillar, format: null, status: "brouillon", editorial_entry_id: entryId })
      .select("id, editorial_entry_id, scheduled_date, idea, hook, pillar, format, caption, status")
      .single();
    if (err || !data) {
      setSave("error");
      return setError(err?.code === "42501" ? "Ajouter une publication demande un palier payant, ou la limite de publications est atteinte." : "La publication n'a pas pu être ajoutée.");
    }
    setRows((rs) => [...rs, data as LineRow]);
    setSave("saved");
  }

  async function deleteRow(id: string) {
    if (!window.confirm("Supprimer cette publication ?")) return;
    setSave("saving");
    const { error: err } = await supabase.from("posts").delete().eq("id", id);
    if (err) return setSave("error");
    setRows((rs) => rs.filter((r) => r.id !== id));
    setSave("saved");
  }

  async function patchRow(id: string, patch: RowPatch) {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setSave("saving");
    const { error: err } = await supabase.from("posts").update(patch).eq("id", id);
    setSave(err ? "error" : "saved");
  }

  async function reloadEntries() {
    const ids = lines.map((l) => l.id);
    if (ids.length === 0) return;
    const { data } = await supabase.from("editorial_entries").select(ENTRY_COLUMNS).in("editorial_line_id", ids);
    setEntries((data as Entry[]) ?? []);
  }

  async function addChannel() {
    setError(null);
    const name = channelChoice === "Autre" ? customChannel.trim() : channelChoice;
    if (!name) return setError("Indiquez le nom du canal.");
    if (lines.some((l) => l.channel?.toLowerCase() === name.toLowerCase())) return setError("Ce canal existe déjà pour cette marque.");
    const today = new Date().toISOString().slice(0, 10);
    const { data, error: err } = await supabase
      .from("editorial_lines")
      .insert({ brand_profile_id: brandId, channel: name, ...periodRange(today, months) })
      .select("id, channel, period_start, period_end")
      .single();
    if (err || !data) return setError("Le canal n'a pas pu être ajouté.");
    setLines((ls) => [...ls, data as Line]);
    setActiveId(data.id);
    setAdding(false);
    setCustomChannel("");
    setMenuOpen(false);
  }

  async function addWeek() {
    if (!active) return;
    setError(null);
    setNotice(null);
    setSave("saving");
    const r = await createWeek<Entry>(supabase, active, lineEntries.map((e) => e.week_number ?? 0), weekDate, weekTheme, ENTRY_COLUMNS);
    if (!r.ok) {
      setSave(r.error.includes("palier") ? "error" : "idle");
      return setError(r.error);
    }
    setEntries((es) => [...es, r.entry]);
    if (r.newPeriodEnd) setLines((ls) => ls.map((l) => (l.id === active.id ? { ...l, period_end: r.newPeriodEnd } : l)));
    setNotice(r.warning ?? r.note);
    setWeekDate("");
    setWeekTheme("");
    setSave("saved");
  }

  async function extend() {
    if (!active) return;
    const targets = extendScope === "all" ? lines : [active];
    const label = extendScope === "all" ? "Tous les réseaux" : active.channel;
    if (!window.confirm(`Prolonger « ${label} » de ${extendMonths} mois : ${weeksForMonths(extendMonths)} semaines vides ajoutées à la suite. Rien d'existant n'est effacé.`)) return;
    setError(null);
    setNotice(null);
    setExtending(true);
    setSave("saving");
    let r: Awaited<ReturnType<typeof extendLines>>;
    if (extendScope === "all") r = await extendLines(supabase, targets, entries, extendMonths, ENTRY_COLUMNS);
    else {
      const one = await extendLine(supabase, active, lineEntries, extendMonths, ENTRY_COLUMNS);
      r = one.ok
        ? { added: one.entries as Entry[], ends: one.periodEnd ? { [active.id]: one.periodEnd } : {}, done: [active.channel ?? ""], failed: [], warnings: one.warning ? [one.warning] : [] }
        : { added: [], ends: {}, done: [], failed: [`${active.channel} : ${one.error}`], warnings: [] };
    }
    setEntries((es) => [...es, ...(r.added as unknown as Entry[])]);
    setLines((ls) => ls.map((x) => (r.ends[x.id] ? { ...x, period_end: r.ends[x.id] } : x)));
    const { done, failed, warnings } = r;
    setExtending(false);
    setSave(failed.length ? "error" : "saved");
    if (done.length) setNotice([`Ligne prolongée de ${extendMonths} mois : ${done.join(", ")}. Les nouvelles semaines sont vides, à remplir.`, ...warnings].join(" "));
    if (failed.length) setError(`Non prolongé : ${failed.join(" ; ")}`);
  }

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

  async function generateLine() {
    if (!active) return;
    setBusy("line");
    setError(null);
    const res = await callGenerate({ type: "editorial_line", editorial_line_id: active.id });
    if (!res.ok) {
      setBusy(null);
      return setError(res.error);
    }
    await reloadEntries();
    setBusy(null);
  }

  async function regenerateWeek(id: string) {
    if (!window.confirm("Régénérer cette semaine remplacera son contenu (les autres semaines ne changent pas). Continuer ?")) return;
    setBusy(id);
    setError(null);
    const res = await callGenerate({ type: "editorial_week", entry_id: id });
    if (!res.ok) {
      setBusy(null);
      return setError(res.error);
    }
    await reloadEntries();
    setBusy(null);
  }

  async function patchEntry(id: string, patch: Partial<Entry>) {
    setEntries((es) => es.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    setSave("saving");
    const { error: err } = await supabase.from("editorial_entries").update(patch).eq("id", id);
    setSave(err ? "error" : "saved");
  }

  return (
    <section>
      <PageHeader tab="editorial">
          <SaveIndicator state={save} />
          <PdfExportButton busy={pdfBusy} emptyReason={entries.length ? null : "Ajoutez d'abord des semaines à la ligne."}
            onExport={() => void exportPdf(() => buildEditorialPdf({ brandName: brand.name, ...exportOpts, lines: lines.map((l) => ({ ...l, entries: entries.filter((e) => e.editorial_line_id === l.id) })) }), `Ligne_editoriale_${fileBrand(brand.name)}.pdf`)} />
          <button type="button" className="btn-secondary" onClick={() => setImporting((v) => !v)} aria-expanded={importing}>Importer un plan</button>
          <div ref={menuRef} className="relative">
            <button type="button" className="btn-secondary gap-2" aria-haspopup="listbox" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
              {active?.channel ?? "Choisir un canal"} <span aria-hidden className="text-ink-secondary">▾</span>
            </button>
            {menuOpen && (
              <div role="listbox" className="glass-float absolute right-0 z-20 mt-2 w-56 rounded-[18px] p-2 shadow-card-hover">
                {lines.map((l) => (
                  <button key={l.id} type="button" role="option" aria-selected={l.id === activeId} className={`block w-full rounded-btn px-3 py-2 text-left text-[15px] hover:bg-black/5 ${l.id === activeId ? "font-semibold" : ""}`}
                    onClick={() => { setActiveId(l.id); setMenuOpen(false); }}>
                    {l.channel}
                  </button>
                ))}
                <div className="my-1 border-t border-black/5" />
                <button type="button" className="block w-full rounded-btn px-3 py-2 text-left text-[15px] text-accent hover:bg-black/5" onClick={() => { setAdding(true); setMenuOpen(false); }}>
                  + Ajouter un canal
                </button>
              </div>
            )}
          </div>
        </PageHeader>

      {importing && <ImportPlanPanel brandId={brandId} brand={brand} existing={{ pillars: pillarCount, channels: lines.map((l) => l.channel ?? "")}} onClose={() => setImporting(false)} />}

      {lines.length > 0 && (
        <div role="tablist" aria-label="Canaux" className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {lines.map((l) => (
            <button key={l.id} role="tab" type="button" aria-selected={l.id === activeId} onClick={() => setActiveId(l.id)}
              className={`whitespace-nowrap rounded-pill px-5 py-2 text-[15px] font-medium transition ${l.id === activeId ? "bg-night text-white shadow-card" : "bg-white text-ink-secondary shadow-card hover:text-ink"}`}>
              {l.channel}
            </button>
          ))}
        </div>
      )}

      {active && profs[active.channel ?? ""] && <NetworkInfo profile={profs[active.channel ?? ""]} eyebrow={`Section ${String(lines.findIndex((l) => l.id === active.id) + 1).padStart(2, "0")} — Ligne éditoriale ${active.channel}`} />}
      {active && <NetworkEditor key={`${active.id}-${profs[active.channel ?? ""] ? "p" : "n"}`} brandId={brandId} channel={active.channel ?? ""} profile={profs[active.channel ?? ""] ?? null} onSaved={(p) => setProfs((ps) => ({ ...ps, [active.channel ?? ""]: p }))} />}

      {adding && (
        <div className="card mt-6 space-y-4">
          <h2 className="text-[20px]">Ajouter un canal</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="chan">Canal</label>
              <select id="chan" className="input" value={channelChoice} onChange={(e) => setChannelChoice(e.target.value)}>
                {CHANNEL_OPTIONS.map((c) => (<option key={c}>{c}</option>))}
              </select>
              {channelChoice === "Autre" && <input aria-label="Nom du canal" className="input mt-2" placeholder="Nom du canal" value={customChannel} onChange={(e) => setCustomChannel(e.target.value)} />}
            </div>
            <div>
              <label className="label" htmlFor="months">Période</label>
              <select id="months" className="input" value={months} onChange={(e) => setMonths(Number(e.target.value) as PeriodMonths)}>
                <option value={1}>1 mois (4 semaines)</option>
                <option value={3}>3 mois (12 semaines)</option>
              </select>
              <p className="caption mt-1">À partir d&apos;aujourd&apos;hui : du {periodRange(new Date().toISOString().slice(0, 10), months).period_start} au {periodRange(new Date().toISOString().slice(0, 10), months).period_end}</p>
            </div>
          </div>
          <div className="flex gap-3">
            <button type="button" className="btn-primary" onClick={addChannel}>Ajouter le canal</button>
            <button type="button" className="btn-secondary" onClick={() => { setAdding(false); setError(null); }}>Annuler</button>
          </div>
        </div>
      )}

      {lines.length === 0 && !adding && (
        <div className="mt-6">
          <EmptyState illustration="calendar" title="Ajoutez votre premier canal" text="Facebook, Instagram, TikTok… Chaque canal a sa propre ligne éditoriale, saisie à la main ou générée avec l'IA (option).">
            <button type="button" className="btn-primary" onClick={() => setAdding(true)}>+ Ajouter un canal</button>
          </EmptyState>
        </div>
      )}

      {notice && <p role="status" className="caption mt-3 text-warning">{notice}</p>}
      {error && <GenerateError message={error} onRetry={active && lineEntries.length === 0 ? generateLine : () => setError(null)} />}

      {active && !adding && (
        <form className="card-flat mt-6 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void addWeek(); }}>
          <div>
            <label className="label" htmlFor="week-date">Début de la semaine</label>
            <input id="week-date" type="date" className="input" value={weekDate} onChange={(e) => setWeekDate(e.target.value)} />
          </div>
          <div className="min-w-[200px] flex-1">
            <label className="label" htmlFor="week-theme">Thème <span className="font-normal text-ink-secondary">(facultatif)</span></label>
            <input id="week-theme" className="input" maxLength={160} value={weekTheme} onChange={(e) => setWeekTheme(e.target.value)} />
          </div>
          <button type="submit" className="btn-secondary">Ajouter une semaine</button>
        </form>
      )}

      {active && !adding && (
        <ExtendLineForm channel={active.channel ?? ""} networks={lines.length} hasWeeks={lineEntries.length > 0} busy={extending}
          months={extendMonths} scope={extendScope} onMonths={setExtendMonths} onScope={setExtendScope} onExtend={() => void extend()} />
      )}

      {active && lineEntries.length === 0 && !adding && (
        <div className="mt-6">
          <EmptyState illustration="calendar" title={`Aucune semaine planifiée pour ${active.channel}`} text={`Période du ${active.period_start} au ${active.period_end}. Ajoutez les semaines à la main ci-dessus, ou générez la ligne avec l'IA (option).`}>
            <button type="button" className="btn-primary" onClick={generateLine} disabled={busy === "line" || !ai} title={ai ? undefined : AI_OFF_TITLE}>
              {busy === "line" ? "Génération en cours…" : "Générer avec l'IA (option)"}
            </button>
            {!ai && <NoAiNotice what="La génération automatique n'est pas disponible pour le moment." manual="Ajoutez les semaines à la main avec « Ajouter une semaine ». " />}
          </EmptyState>
        </div>
      )}

      {active && lineEntries.length > 0 && (
        <LineView channel={active.channel ?? ""} periodStart={active.period_start ?? new Date().toISOString().slice(0, 10)} entries={lineEntries} rowsByEntry={rowsByEntry} pillarRoles={pillarRoles}
          onEntry={(id, p) => patchEntry(id, p)} onRow={patchRow} onAddRow={addRow} onDeleteRow={deleteRow} onRegenerate={regenerateWeek} aiOff={!ai} busyId={busy === "line" ? null : busy} />
      )}
    </section>
  );
}
