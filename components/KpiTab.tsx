"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { notifyProgress } from "@/lib/progressEvents";
import { EMPTY_KPI, dateLabel, deadlineFor, deadlineState, kpiData, monthLabel, recentMonths, type KpiData } from "@/lib/kpi";
import SaveIndicator, { type SaveState } from "./SaveIndicator";
import PageHeader from "./PageHeader";
import type { Indicator } from "@/lib/objectives";
import { REPORT_DELETED_EVENT, REPORT_OPEN_EVENT, REPORT_SAVED_EVENT, afterReportDeleted, deleteMonthReport, reportDeletedDetail, type ReportDeleted } from "@/lib/kpiMonthReport";
import ReportHistoryItem from "./ReportHistoryItem";

export type KpiReport = { id: string; month: string; data: unknown; submitted_at: string | null; deadline: string | null };

type Props = { brandId: string; brandName: string; brandColor?: string | null; logoUrl?: string | null; deadlineDay: number; initial: KpiReport[]; watermark: boolean; customIndicators?: Indicator[]; footer?: string };

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const toForm = (raw: unknown): KpiData => {
  const p = kpiData.safeParse(raw);
  return p.success ? p.data : EMPTY_KPI;
};
const num = (v: string) => (v === "" ? 0 : Math.max(0, Math.floor(Number(v)) || 0));

export default function KpiTab({ brandId, brandName, brandColor, logoUrl, deadlineDay: initialDay, initial, watermark, customIndicators = [], footer, lead, embedded = false, historyOnly = false }: Props & { lead?: React.ReactNode; embedded?: boolean; historyOnly?: boolean }) {
  const supabase = createClient();
  const months = recentMonths(new Date());
  const [reports, setReports] = useState<KpiReport[]>(initial);
  const [month, setMonth] = useState(months[0]);
  const [form, setForm] = useState<KpiData>(() => toForm(initial.find((r) => r.month === months[0])?.data));
  const [viewing, setViewing] = useState<KpiReport | null>(null);
  const [day, setDay] = useState(initialDay);
  const [save, setSave] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onSaved = (e: Event) => {
      const rep = (e as CustomEvent<KpiReport>).detail;
      if (rep?.month) setReports((rs) => [rep, ...rs.filter((r) => r.month !== rep.month)]);
    };
    const onDeleted = (e: Event) => {
      const d = (e as CustomEvent<ReportDeleted>).detail;
      if (d?.month) setReports((rs) => afterReportDeleted({ reports: rs }, d).reports);
    };
    window.addEventListener(REPORT_SAVED_EVENT, onSaved);
    window.addEventListener(REPORT_DELETED_EVENT, onDeleted);
    return () => {
      window.removeEventListener(REPORT_SAVED_EVENT, onSaved);
      window.removeEventListener(REPORT_DELETED_EVENT, onDeleted);
    };
  }, []);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => menuRef.current && !menuRef.current.contains(e.target as Node) && setMenu(false);
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const existing = reports.find((r) => r.month === month) ?? null;
  const readOnly = viewing !== null;
  const shown = viewing ? toForm(viewing.data) : form;
  const bannerMonth = viewing?.month ?? month;
  const bannerReport = viewing ?? existing;
  const deadline = bannerReport?.deadline ?? deadlineFor(bannerMonth, day);
  const state = deadlineState(todayIso(), deadline, bannerReport?.submitted_at ?? null);

  function pickMonth(m: string) {
    setViewing(null);
    setMonth(m);
    setForm(toForm(reports.find((r) => r.month === m)?.data));
    setMenu(false);
    setError(null);
    setSave("idle");
  }

  const set = <K extends keyof KpiData>(k: K, v: KpiData[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function submit() {
    setError(null);
    const parsed = kpiData.safeParse(form);
    if (!parsed.success) return setError("Vérifiez les valeurs : des nombres entiers positifs sont attendus.");
    setSave("saving");
    const submittedAt = existing?.submitted_at ?? new Date().toISOString();
    const row = {
      brand_profile_id: brandId,
      month,
      data: parsed.data,
      submitted_at: submittedAt,
      deadline: existing?.deadline ?? deadlineFor(month, day),
    };
    const { data, error: err } = await supabase
      .from("kpi_reports")
      .upsert(row, { onConflict: "brand_profile_id,month" })
      .select("id, month, data, submitted_at, deadline")
      .single();
    if (err || !data) {
      setSave("error");
      return setError("Le rapport n'a pas pu être enregistré. Réessayez.");
    }
    setReports((rs) => [data as KpiReport, ...rs.filter((r) => r.month !== month)]);
    setSave("saved");
    notifyProgress();
  }

  async function removeReport(month: string) {
    if (deleting) return;
    setError(null);
    setDeleting(month);
    const res = await deleteMonthReport(supabase, brandId, month, (t) => window.confirm(t));
    setDeleting(null);
    if (!res.ok) {
      if (res.error) setError(res.error);
      return;
    }
    if (viewing?.month === month) setViewing(null);
    window.dispatchEvent(new CustomEvent(REPORT_DELETED_EVENT, { detail: reportDeletedDetail(month, res) }));
    notifyProgress();
    if (res.warning) setError(res.warning);
  }

  async function saveDay(next: number) {
    const d = Math.min(28, Math.max(1, next || 5));
    setDay(d);
    const { error: err } = await supabase.from("brand_profiles").update({ kpi_deadline_day: d }).eq("id", brandId);
    setSave(err ? "error" : "saved");
  }

  async function exportPdf(m: string, raw: unknown) {
    setError(null);
    try {
      const [{ buildKpiPdf, kpiFileName }, { loadLogoForPdf }, { loadKpiReportContent }] = await Promise.all([import("@/lib/kpiPdf"), import("@/lib/pdfLogo"), import("@/lib/kpiReportContent")]);
      const [logo, content] = await Promise.all([loadLogoForPdf(logoUrl), loadKpiReportContent(supabase, brandId, m)]);
      buildKpiPdf({ brandName, month: m, data: toForm(raw), watermark, color: brandColor, customIndicators, footer, logo, content }).save(kpiFileName(brandName, m));
    } catch {
      setError("Le PDF n'a pas pu être préparé (indicateurs illisibles pour l'instant). Réessayez.");
    }
  }

  const field = (id: string, label: string, value: number, onChange: (n: number) => void) => (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <input id={id} type="number" min={0} step={1} inputMode="numeric" className="input" disabled={readOnly} value={value === 0 && !readOnly ? "" : value}
        placeholder="0" onChange={(e) => onChange(num(e.target.value))} />
    </div>
  );

  const history = (
      <div className={historyOnly ? "" : "mt-12"}>
        {!historyOnly && <h2 className="section-title">Historique des rapports</h2>}
        {reports.length === 0 ? (
          <p className="mt-3 text-ink-secondary">Aucun rapport soumis pour l&apos;instant.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {[...reports].sort((a, b) => b.month.localeCompare(a.month)).map((r) => (
              <ReportHistoryItem key={r.id} report={r} busy={deleting !== null} openHint={historyOnly ? undefined : "Afficher ce rapport en lecture seule"}
                onView={historyOnly
                  ? () => window.dispatchEvent(new CustomEvent(REPORT_OPEN_EVENT, { detail: { month: r.month } }))
                  : () => { setViewing(r); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                onPdf={() => exportPdf(r.month, r.data)} onDelete={() => void removeReport(r.month)} />
            ))}
          </ul>
        )}
      </div>
  );

  if (historyOnly) return <section>{error && <p role="alert" className="mb-3 text-[15px] text-danger">{error}</p>}{history}</section>;

  const controls = (
    <>
          <SaveIndicator state={save} />
          <div ref={menuRef} className="relative">
            <button type="button" className="btn-secondary gap-2" aria-haspopup="listbox" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
              {monthLabel(bannerMonth)} <span aria-hidden className="text-ink-secondary">▾</span>
            </button>
            {menu && (
              <div role="listbox" className="glass-float absolute right-0 z-20 mt-2 max-h-72 w-56 overflow-y-auto rounded-[18px] p-2 shadow-card-hover">
                {months.map((m) => (
                  <button key={m} type="button" role="option" aria-selected={m === bannerMonth} onClick={() => pickMonth(m)}
                    className={`flex w-full items-center justify-between rounded-btn px-3 py-2 text-left text-[15px] hover:bg-black/5 ${m === bannerMonth ? "font-semibold" : ""}`}>
                    {monthLabel(m)} {reports.some((r) => r.month === m) && <span aria-label="rapport envoyé" className="text-success">●</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
    </>
  );

  return (
    <section>
      {embedded ? <div className="flex flex-wrap items-center justify-end gap-3">{controls}</div> : <PageHeader tab="kpi">{controls}</PageHeader>}
      {lead}

      {state === "submitted" && bannerReport?.submitted_at && (
        <p role="status" className="mt-4 text-[15px] text-ink-secondary">Rapport de {monthLabel(bannerMonth)} envoyé le {dateLabel(bannerReport.submitted_at)}.</p>
      )}
      {state === "pending" && (
        <p role="status" className="mt-4 rounded-btn bg-warning/15 px-4 py-3 text-[15px]">Rapport à soumettre avant le {dateLabel(deadline)}.</p>
      )}
      {state === "late" && (
        <p role="alert" className="mt-4 rounded-btn bg-danger/15 px-4 py-3 text-[15px]">Rapport en retard depuis le {dateLabel(deadline)}.</p>
      )}

      {viewing && (
        <div className="mt-4 flex items-center gap-3">
          <span className="caption">Lecture seule : rapport archivé.</span>
          <button type="button" className="btn-secondary" onClick={() => pickMonth(months[0])}>Retour au mois en cours</button>
        </div>
      )}

      <div className="card-flat mt-6 space-y-6 !p-8">
      <h2 className="section-title">Indicateurs du mois</h2>
      <div className="grid gap-5 sm:grid-cols-2">
        {field("reach", "Portée totale", shown.reach, (n) => set("reach", n))}
        {field("engagement", "Engagement total (likes + commentaires + partages)", shown.engagement, (n) => set("engagement", n))}
        {field("followers", "Nouveaux abonnés sur la période", shown.new_followers, (n) => set("new_followers", n))}
        <div>
          <span className="label">Publications réalisées / planifiées</span>
          <div className="flex items-center gap-2">
            <input aria-label="Publications réalisées" type="number" min={0} step={1} className="input" disabled={readOnly} value={shown.posts_done === 0 && !readOnly ? "" : shown.posts_done} placeholder="0" onChange={(e) => set("posts_done", num(e.target.value))} />
            <span aria-hidden>/</span>
            <input aria-label="Publications planifiées" type="number" min={0} step={1} className="input" disabled={readOnly} value={shown.posts_planned === 0 && !readOnly ? "" : shown.posts_planned} placeholder="0" onChange={(e) => set("posts_planned", num(e.target.value))} />
          </div>
          <p className="caption mt-1">Ratio : {shown.posts_done} / {shown.posts_planned}</p>
        </div>
      </div>
      {customIndicators.length > 0 && (
        <div className="mt-6 border-t hairline pt-5">
          <h3 className="text-[15px] font-semibold">Vos indicateurs personnalisés</h3>
          <p className="caption mb-4 mt-1">Ils viennent des objectifs que vous avez définis dans l&apos;identité de marque.</p>
          <div className="grid gap-5 sm:grid-cols-2">
            {customIndicators.map((c) => field(`custom-${c.key}`, c.unit ? `${c.label} (${c.unit})` : c.label, shown.custom?.[c.key] ?? 0, (n) => set("custom", { ...(form.custom ?? {}), [c.key]: n })))}
          </div>
        </div>
      )}
      <div className="mt-5">
        <label className="label" htmlFor="best">Meilleur contenu du mois</label>
        <input id="best" className="input" disabled={readOnly} value={shown.best_content} maxLength={1000} onChange={(e) => set("best_content", e.target.value)} placeholder="Courte description" />
      </div>
      <div className="mt-5">
        <label className="label" htmlFor="notes">Observations / points à signaler (facultatif)</label>
        <textarea id="notes" rows={3} className="input" disabled={readOnly} value={shown.notes} maxLength={2000} onChange={(e) => set("notes", e.target.value)} />
      </div>

      </div>
      {error && <p role="alert" className="mt-4 text-[15px] text-danger">{error}</p>}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {!readOnly && <button type="button" className="btn-primary" onClick={submit} disabled={save === "saving"}>{existing ? "Mettre à jour le rapport" : "Soumettre le rapport"}</button>}
        {(viewing || existing) && (
          <button type="button" className="btn-secondary" onClick={() => exportPdf(bannerMonth, viewing?.data ?? existing?.data)}>Exporter en PDF</button>
        )}
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-2 text-[15px] text-ink-secondary">
        <label htmlFor="day">Échéance : le</label>
        <input id="day" type="number" min={1} max={28} className="input !w-20 !py-1.5" value={day} onChange={(e) => setDay(Number(e.target.value))} onBlur={() => saveDay(day)} />
        <span>du mois suivant la période couverte.</span>
      </div>

      {history}
    </section>
  );
}
