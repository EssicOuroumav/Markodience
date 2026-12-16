"use client";

import { Trash2, UploadCloud, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { callGenerate } from "@/lib/api";
import { AI_OFF_TITLE, NoAiNotice, useAiAvailable } from "./AiAvailability";
import { ACCEPTED, AUDIT_NETWORKS, MAX_FILES, MAX_TOTAL_BYTES, formatMegabytes, storageName, validateFile, validateTotal, type AuditNetwork } from "@/lib/audit";
import { criteriaFor, noteHint, saveGridAudit } from "@/lib/auditGrid";
import { applyBaselines, baselineNotice, parseBaselines, type BaselineInputs } from "@/lib/auditBaselines";
import { BASE_METRICS } from "@/lib/kpiUnify";
import { actionTitle, addImprovementAction, afterDelete, deleteAudit } from "@/lib/auditActions";
import AuditScale from "./AuditScale";
import AuditReport from "./AuditReport";
import AuditTrend from "./AuditTrend";
import GenerateError from "./GenerateError";
import PageHeader from "./PageHeader";
import EmptyState from "./EmptyState";

export type AuditRow = { id: string; created_at: string; report_data: unknown };

type Picked = { file: File; preview: string | null };

const networkOf = (d: unknown) => (typeof (d as { network?: unknown })?.network === "string" ? (d as { network: string }).network : null);
const scoreOf = (d: unknown) => (typeof (d as { score?: unknown })?.score === "number" ? Math.round((d as { score: number }).score) : null);
const summaryOf = (d: unknown) => (typeof (d as { summary?: unknown })?.summary === "string" ? (d as { summary: string }).summary : "");
const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

type PdfProps = { brandName?: string; brandColor?: string | null; logoUrl?: string | null; watermark?: boolean; footer?: string };

export default function AuditTab({ brandId, initial, actionTitles = [], brandName = "", brandColor, logoUrl, watermark = false, footer }: { brandId: string; initial: AuditRow[]; actionTitles?: string[] } & PdfProps) {
  const supabase = createClient();
  const ai = useAiAvailable();
  const [audits, setAudits] = useState<AuditRow[]>(initial);
  const [network, setNetwork] = useState<AuditNetwork | null>(null);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [current, setCurrent] = useState<AuditRow | null>(null);
  const [grid, setGrid] = useState<Record<string, number>>({});
  const [gridError, setGridError] = useState<string | null>(null);
  const [gridSaving, setGridSaving] = useState(false);

  const [listError, setListError] = useState<string | null>(null);
  const [baseInputs, setBaseInputs] = useState<BaselineInputs>({});
  const [baseNotice, setBaseNotice] = useState<string | null>(null);
  const [added, setAdded] = useState<string[]>(actionTitles);
  const [actionError, setActionError] = useState<{ auditId: string; text: string } | null>(null);
  const [pending, setPending] = useState<string[]>([]);

  const [pdfError, setPdfError] = useState<{ auditId: string; text: string } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  async function exportPdf(a: AuditRow) {
    if (pdfBusy) return;
    setPdfError(null);
    setPdfBusy(true);
    try {
      const [{ buildAuditPdf, auditFileName }, { loadLogoForPdf }] = await Promise.all([import("@/lib/auditPdf"), import("@/lib/pdfLogo")]);
      const logo = await loadLogoForPdf(logoUrl);
      buildAuditPdf({ brandName, createdAt: a.created_at, data: a.report_data, watermark, color: brandColor, footer, logo }).save(auditFileName(brandName, networkOf(a.report_data), a.created_at));
    } catch {
      setPdfError({ auditId: a.id, text: "Le PDF n'a pas pu être préparé. Réessayez." });
    } finally {
      setPdfBusy(false);
    }
  }

  async function addAction(title: string) {
    if (!current || pending.includes(title)) return;
    const auditRow = current;
    setActionError(null);
    setPending((p) => [...p, title]);
    const net = networkOf(auditRow.report_data);
    const r = await addImprovementAction(supabase, brandId, net, title);
    setPending((p) => p.filter((t) => t !== title));
    if (!r.ok) return setActionError({ auditId: auditRow.id, text: r.error });
    setAdded((a) => [...a, actionTitle(net, title)]);
  }

  async function removeAudit(a: AuditRow) {
    if (!window.confirm("Supprimer cet audit ? Son score, son résultat et les fichiers envoyés seront effacés définitivement.")) return;
    setListError(null);
    const r = await deleteAudit(supabase, brandId, a.id);
    if (!r.ok) return setListError(r.error);
    if (r.warning) setListError(r.warning);
    const next = afterDelete(audits, current, a.id);
    setAudits(next.audits);
    setCurrent(next.current);
  }

  async function saveGrid() {
    setGridError(null);
    if (!network) return setGridError("Choisissez d'abord le réseau audité, en haut de la page.");
    const base = parseBaselines(baseInputs);
    if (!base.ok) return setGridError(base.error);
    setGridSaving(true);
    let r: Awaited<ReturnType<typeof saveGridAudit>>;
    try {
      r = await saveGridAudit(supabase, brandId, network, grid);
    } catch {
      r = { ok: false, error: "La connexion a été coupée : la grille n'est pas enregistrée, réessayez." };
    } finally {
      setGridSaving(false);
    }
    if (!r.ok) return setGridError(r.error);
    setBaseNotice(baselineNotice(await applyBaselines(supabase, brandId, base.values)));
    setBaseInputs({});
    setAudits((a) => [r.row, ...a]);
    setCurrent(r.row);
    setGrid({});
  }
  const auditId = useRef<string>(crypto.randomUUID());
  const uploaded = useRef<string[] | null>(null);
  const previews = useRef<string[]>([]);

  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), []);

  function addFiles(list: FileList | File[]) {
    setFileError(null);
    const next = [...picked];
    for (const file of Array.from(list)) {
      if (next.length >= MAX_FILES) {
        setFileError(`Maximum ${MAX_FILES} fichiers par audit.`);
        break;
      }
      const err = validateFile(file) ?? validateTotal([...next.map((p) => p.file.size), file.size]);
      if (err) {
        setFileError(`${file.name} : ${err}`);
        continue;
      }
      const preview = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
      if (preview) previews.current.push(preview);
      next.push({ file, preview });
    }
    uploaded.current = null; // la sélection a changé : il faudra renvoyer les fichiers
    auditId.current = crypto.randomUUID();
    setPicked(next);
  }

  function removeFile(i: number) {
    uploaded.current = null;
    auditId.current = crypto.randomUUID();
    setPicked((p) => p.filter((_, j) => j !== i));
  }

  async function run() {
    setError(null);
    setCurrent(null);
    if (picked.length === 0) return;
    if (!network) return setError("Choisissez d'abord le réseau à auditer.");
    const base = parseBaselines(baseInputs);
    if (!base.ok) return setError(base.error);
    setLoading(true);

    if (!uploaded.current) {
      const paths: string[] = [];
      for (let i = 0; i < picked.length; i++) {
        const f = picked[i].file;
        const path = `${brandId}/${auditId.current}/${storageName(i, f.name, f.type as keyof typeof ACCEPTED)}`;
        const { error: upErr } = await supabase.storage.from("audits").upload(path, f, { contentType: f.type, upsert: true });
        if (upErr) {
          setLoading(false);
          return setError(`L'envoi de « ${f.name} » a échoué. Vérifiez votre connexion et réessayez.`);
        }
        paths.push(path);
      }
      uploaded.current = paths;
    }

    const res = await callGenerate({ type: "audit", brand_profile_id: brandId, audit_id: auditId.current, files: uploaded.current, network });
    setLoading(false);
    if (!res.ok) return setError(res.error);

    const { report } = res.data as { id: string; report: unknown };
    const row: AuditRow = { id: auditId.current, created_at: new Date().toISOString(), report_data: report };
    setBaseNotice(baselineNotice(await applyBaselines(supabase, brandId, base.values)));
    setBaseInputs({});
    setAudits((a) => [row, ...a]);
    setCurrent(row);
    setPicked([]);
    setNetwork(null);
    uploaded.current = null;
    auditId.current = crypto.randomUUID();
  }

  return (
    <section>
      <PageHeader tab="audit" />

      <fieldset className="mt-2">
        <legend className="label">Quel réseau voulez-vous auditer ?</legend>
        <p className="caption mb-3">Un audit analyse un seul réseau : vous obtenez un score et des priorités propres à ce réseau. Lancez un audit par réseau.</p>
        <div role="radiogroup" aria-label="Réseau à auditer" className="flex flex-wrap gap-2.5">
          {AUDIT_NETWORKS.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={network === n} onClick={() => setNetwork(n)} className={`rounded-pill border px-4 py-2 text-[15px] font-medium transition ${network === n ? "border-accent bg-accent text-white shadow-glow" : "border-black/10 bg-white hover:border-accent/50"}`}>{n}</button>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-6">
        <legend className="label">Chiffres du mois dernier (facultatif)</legend>
        <p className="caption mb-3">Ils deviennent le point de départ de vos indicateurs dans Performance, s&apos;il n&apos;est pas encore rempli.</p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {BASE_METRICS.map((m) => (
            <label key={m.metric} className="text-[13px] text-ink-secondary">{m.name}
              <input className="input mt-1 !py-1.5" inputMode="decimal" placeholder="—" value={baseInputs[m.metric] ?? ""} onChange={(e) => setBaseInputs((b) => ({ ...b, [m.metric]: e.target.value }))} />
            </label>
          ))}
        </div>
      </fieldset>

      <label
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
        className={`group mt-6 flex cursor-pointer flex-col items-center justify-center rounded-[28px] border-2 border-dashed bg-white px-6 py-12 text-center shadow-card transition duration-300 ${dragging ? "scale-[1.01] border-accent bg-accent-soft/60" : "border-black/12 hover:border-accent/50 hover:bg-accent-soft/30"}`}
      >
        <input type="file" multiple accept="image/png,image/jpeg,application/pdf" className="sr-only" onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
        <span aria-hidden className="flex h-16 w-16 items-center justify-center rounded-3xl bg-accent-soft text-accent transition duration-300 group-hover:scale-105"><UploadCloud size={30} strokeWidth={1.6} /></span>
        <span className="mt-5 text-[19px] font-semibold tracking-heading">{network ? `Déposez vos captures ${network} ou PDF ici` : "Déposez vos captures ou PDF ici"}</span>
        <span className="mt-1 text-[15px] text-ink-secondary">ou <span className="font-medium text-accent">parcourez vos fichiers</span></span>
        <span className="caption mt-3">PNG, JPG ou PDF · 10 Mo max par fichier · {MAX_FILES} fichiers et {formatMegabytes(MAX_TOTAL_BYTES)} au total, au maximum</span>
      </label>
      {fileError && <p role="alert" className="mt-3 text-[15px] text-danger">{fileError}</p>}

      {picked.length > 0 && <p className="caption mt-4">{picked.length} fichier{picked.length > 1 ? "s" : ""} · {formatMegabytes(picked.reduce((s, p) => s + p.file.size, 0))} sur {formatMegabytes(MAX_TOTAL_BYTES)}</p>}
      {picked.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-3" aria-label="Fichiers à analyser">
          {picked.map((p, i) => (
            <li key={i} className="relative w-28">
              <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-btn border border-line bg-bg-secondary">
                {p.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.preview} alt={p.file.name} className="h-full w-full object-cover" />
                ) : (
                  <span className="text-[13px] font-semibold text-ink-secondary">PDF</span>
                )}
              </div>
              <p className="caption mt-1 truncate" title={p.file.name}>{p.file.name}</p>
              <button type="button" aria-label={`Retirer ${p.file.name}`} onClick={() => removeFile(i)} disabled={loading}
                className="absolute -right-2 -top-2 h-7 w-7 rounded-full border border-line bg-bg flex items-center justify-center shadow-sm hover:bg-bg-secondary"><X size={14} aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}

      {error && <GenerateError message={error} onRetry={run} />}

      <button type="button" className="btn-primary mt-6" disabled={picked.length === 0 || !network || loading || !ai} title={ai ? undefined : AI_OFF_TITLE} onClick={run}>
        {loading ? "Analyse en cours…" : network ? `Lancer l'audit ${network}` : "Lancer l'audit"}
      </button>
      {!ai && <div className="mt-3"><NoAiNotice what="L'analyse automatique des captures n'est pas disponible pour le moment." manual="Remplissez la grille à la main ci-dessous. " /></div>}
      {picked.length > 0 && !network && <p className="caption mt-2">Choisissez le réseau ci-dessus pour lancer l&apos;audit.</p>}

      <details className="mt-8" open={!ai}>
        <summary className="cursor-pointer text-[17px] font-semibold">Grille à la main (sans IA)</summary>
        <p className="mt-2 max-w-3xl text-[15px] text-ink-secondary">Notez chaque critère de 0 (absent) à 5 (excellent) pour le réseau choisi en haut, en vous aidant des repères sous chaque critère. Le score sur 100 et les priorités d&apos;amélioration sont calculés tout de suite.</p>
        <ul className="mt-4 divide-y hairline">
          {criteriaFor(network).map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5">
              <span className="min-w-[220px] flex-1"><span className="block text-[15px] font-medium">{c.label}</span><span className="caption">{c.hint}</span>
                <AuditScale scale={c.scale} />
              </span>
              <div role="radiogroup" aria-label={`Note pour ${c.label}`} className="flex gap-1">
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" role="radio" title={noteHint(c, n)} aria-checked={grid[c.id] === n} onClick={() => setGrid((g) => ({ ...g, [c.id]: n }))} className={`h-9 w-9 rounded-lg border text-[14px] font-semibold ${grid[c.id] === n ? "border-accent bg-accent text-white" : "border-black/10 bg-white"}`}>{n}</button>
                ))}
              </div>
            </li>
          ))}
        </ul>
        {gridError && <p role="alert" className="mt-3 text-[15px] text-danger">{gridError}</p>}
        <button type="button" className="btn-primary mt-4" disabled={gridSaving} onClick={saveGrid}>{gridSaving ? "Enregistrement…" : network ? `Enregistrer la grille ${network}` : "Enregistrer la grille"}</button>
      </details>

      {current && (
        <div className="mt-10">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="section-title">Résultat de l&apos;audit</h2>
            <button type="button" className="btn-secondary" disabled={pdfBusy} onClick={() => exportPdf(current)}>{pdfBusy ? "Préparation…" : "Exporter en PDF"}</button>
          </div>
          {pdfError?.auditId === current.id && <p role="alert" className="mb-4 text-[15px] text-danger">{pdfError.text}</p>}
          {actionError?.auditId === current.id && <p role="alert" className="mb-4 text-[15px] text-danger">{actionError.text}</p>}
          <AuditReport data={current.report_data} addedActions={added} pendingActions={pending} onAddAction={addAction} />
        </div>
      )}

      <AuditTrend rows={audits} />

      <div className="mt-14">
        {baseNotice && <p role="status" className="mb-4 text-[15px] text-ink-secondary">{baseNotice}</p>}
        <h2 className="section-title">Historique des audits</h2>
        {listError && <p role="alert" className="mt-3 text-[15px] text-danger">{listError}</p>}
        {audits.length === 0 ? (
          <div className="mt-4"><EmptyState illustration="audit" title="Aucun audit pour l’instant" text="Déposez vos captures ou PDF ci-dessus et lancez votre premier audit : le score apparaîtra ici." /></div>
        ) : (
          <ul className="mt-4 space-y-3">
            {audits.map((a) => (
              <li key={a.id} className="flex items-center gap-2">
                <button type="button" onClick={() => { setCurrent(a); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                  className="card flex min-w-0 flex-1 items-center gap-4 text-left" aria-label={`Voir l'audit du ${dateFr(a.created_at)}`}>
                  <span className="text-[28px] font-semibold tracking-heading">{scoreOf(a.report_data) ?? "–"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 text-[15px] font-medium">{dateFr(a.created_at)}{networkOf(a.report_data) && <span className="chip">{networkOf(a.report_data)}</span>}</span>
                    <span className="block truncate text-[14px] text-ink-secondary">{summaryOf(a.report_data)}</span>
                  </span>
                </button>
                <button type="button" aria-label={`Supprimer l'audit du ${dateFr(a.created_at)}`} onClick={() => removeAudit(a)} className="rounded-full p-2 text-ink-secondary hover:bg-black/5 hover:text-danger"><Trash2 size={17} /></button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
