"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { notifyProgress } from "@/lib/progressEvents";
import { dateLabel, deadlineFor, deadlineState, monthLabel, recentMonths } from "@/lib/kpi";
import { REPORT_DELETED_EVENT, REPORT_OPEN_EVENT, REPORT_SAVED_EVENT, monthAfterDelete, monthOptions, plannedSaved, unsentInputs, afterReportDeleted, buildSubmission, sendMonthReport, type ReportDeleted } from "@/lib/kpiMonthReport";
import { formatValue } from "@/lib/performance";
import SaveIndicator, { type SaveState } from "./SaveIndicator";

type Def = { id: string; metric?: string | null; name: string; unit: string };
type Value = { id: string; definition_id: string; month: string; value: number };
type Report = { id: string; month: string; data: unknown; submitted_at: string | null; deadline: string | null };
type Props = { brandId: string; defs: Def[]; values: Value[]; reports: Report[]; deadlineDay: number; onSaved: (v: Value[]) => void; today?: string };

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const text = (data: unknown, k: string) => (data && typeof data === "object" && typeof (data as Record<string, unknown>)[k] === "string" ? String((data as Record<string, unknown>)[k]) : "");

export default function MonthReport({ brandId, defs, values, reports: initialReports, deadlineDay, onSaved, today = todayIso() }: Props) {
  const [reports, setReports] = useState(initialReports);
  const months = monthOptions(recentMonths(new Date()), reports);
  const boxRef = useRef<HTMLElement>(null);
  const [month, setMonth] = useState(months[0]);
  const report = reports.find((r) => r.month === month) ?? null;
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [postsPlanned, setPostsPlanned] = useState("");
  const [best, setBest] = useState(text(report?.data, "best_content"));
  const [notes, setNotes] = useState(text(report?.data, "notes"));
  const [day, setDay] = useState(deadlineDay);
  const [save, setSave] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);

  const monthValues = values.filter((v) => v.month === month);
  const deadline = report?.deadline ?? deadlineFor(month, day);
  const state = deadlineState(today, deadline, report?.submitted_at ?? null);

  // Rapport supprimé depuis « Rapports envoyés » : le mois redevient « à envoyer », vide.
  useEffect(() => {
    const onDeleted = (e: Event) => {
      const d = (e as CustomEvent<ReportDeleted>).detail;
      const gone = d?.month;
      if (!gone) return;
      setReports((rs) => afterReportDeleted({ reports: rs }, d).reports);
      if (gone === month) {
        // Mois ancien (hors des 12 derniers) : il disparaît de la liste, on revient au mois en cours.
        setMonth((cur) => monthAfterDelete(cur, gone, recentMonths(new Date())));
        setInputs({});
        setPostsPlanned("");
        setBest("");
        setNotes("");
        setSave("idle");
      }
    };
    window.addEventListener(REPORT_DELETED_EVENT, onDeleted);
    return () => window.removeEventListener(REPORT_DELETED_EVENT, onDeleted);
  }, [month]);

  function pickMonth(m: string) {
    const r = reports.find((x) => x.month === m);
    setMonth(m);
    setInputs({});
    setPostsPlanned("");
    setBest(text(r?.data, "best_content"));
    setNotes(text(r?.data, "notes"));
    setError(null);
    setSave("idle");
  }

  async function submit() {
    if (save === "saving") return;
    setError(null);
    const built = buildSubmission({ defs, inputs, existing: monthValues, postsPlanned, best, notes, previous: report?.data });
    if ("error" in built) return setError(built.error);
    setSave("saving");
    const res = await sendMonthReport(createClient(), { brandId, month, values: built.values, data: built.data, submittedAt: report?.submitted_at ?? new Date().toISOString(), deadline });
    if (res.values.length) onSaved(res.values);
    if (res.error || !res.report) { setSave("error"); return setError(res.error); }
    const rep = res.report;
    setReports((rs) => [rep as Report, ...rs.filter((r) => r.month !== month)]);
    setInputs({});
    setPostsPlanned(""); // la valeur envoyée s'affiche dans « Déjà enregistré »
    setSave("saved");
    notifyProgress();
    window.dispatchEvent(new CustomEvent(REPORT_SAVED_EVENT, { detail: rep }));
  }

  // Ouverture depuis « Rapports envoyés » : ce mois est sélectionné et le bloc se montre.
  useEffect(() => {
    const onOpen = (e: Event) => {
      const m = (e as CustomEvent<{ month: string }>).detail?.month;
      if (!m) return;
      if (unsentInputs(inputs, month, m) && !window.confirm("Des chiffres saisis n'ont pas été envoyés : ils seront perdus. Ouvrir quand même ce rapport ?")) return;
      pickMonth(m);
      boxRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    window.addEventListener(REPORT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(REPORT_OPEN_EVENT, onOpen);
  });

  async function saveDay(next: number) {
    const d = Math.min(28, Math.max(1, next || 5));
    setDay(d);
    const { error: err } = await createClient().from("brand_profiles").update({ kpi_deadline_day: d }).eq("id", brandId);
    setSave(err ? "error" : "saved");
  }

  return (
    <section ref={boxRef} className="card-flat mb-10 !p-8 scroll-mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="section-title">Rapport du mois</h2>
          <p className="mt-1 text-[15px] text-ink-secondary">Une seule saisie : les chiffres vont dans vos indicateurs et dans le rapport PDF du client.</p>
        </div>
        <div className="flex items-center gap-3">
          <SaveIndicator state={save} />
          <select aria-label="Mois du rapport" className="rounded-pill border border-black/10 bg-white px-3 py-2 text-[15px]" value={month} onChange={(e) => pickMonth(e.target.value)}>
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}{reports.some((r) => r.month === m && r.submitted_at) ? " (envoyé)" : ""}</option>)}
          </select>
        </div>
      </div>

      {state === "submitted" && report?.submitted_at && <p role="status" className="mt-4 text-[15px] text-ink-secondary">Rapport de {monthLabel(month)} envoyé le {dateLabel(report.submitted_at)}.</p>}
      {state === "pending" && <p role="status" className="mt-4 rounded-btn bg-warning/15 px-4 py-3 text-[15px]">Rapport à envoyer avant le {dateLabel(deadline)}.</p>}
      {state === "late" && <p role="alert" className="mt-4 rounded-btn bg-danger/15 px-4 py-3 text-[15px]">Rapport en retard depuis le {dateLabel(deadline)}.</p>}

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        {defs.map((d) => {
          const current = monthValues.find((v) => v.definition_id === d.id);
          return (
            <div key={d.id}>
              <label className="label" htmlFor={`mr-${d.id}`}>{d.unit ? `${d.name} (${d.unit})` : d.name}</label>
              <input id={`mr-${d.id}`} className="input" inputMode="decimal" value={inputs[d.id] ?? ""} placeholder={current ? formatValue(current.value, d.unit) : "0"} onChange={(e) => setInputs({ ...inputs, [d.id]: e.target.value })} />
              {current && <p className="caption mt-1">Déjà enregistré : {formatValue(current.value, d.unit)}. Laissez vide pour le garder.</p>}
            </div>
          );
        })}
        <div>
          <label className="label" htmlFor="mr-planned">Publications prévues</label>
          <input id="mr-planned" className="input" inputMode="numeric" value={postsPlanned} placeholder={String(plannedSaved(report?.data) ?? 0)} onChange={(e) => setPostsPlanned(e.target.value)} />
          {plannedSaved(report?.data) !== null && <p className="caption mt-1">Déjà enregistré : {plannedSaved(report?.data)}. Laissez vide pour le garder.</p>}
        </div>
      </div>
      <div className="mt-5">
        <label className="label" htmlFor="mr-best">Meilleur contenu du mois</label>
        <input id="mr-best" className="input" maxLength={1000} value={best} placeholder="Courte description" onChange={(e) => setBest(e.target.value)} />
      </div>
      <div className="mt-5">
        <label className="label" htmlFor="mr-notes">Observations / points à signaler (facultatif)</label>
        <textarea id="mr-notes" rows={3} className="input" maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      {error && <p role="alert" className="mt-4 text-[15px] text-danger">{error}</p>}
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button type="button" className="btn-primary" onClick={submit} disabled={save === "saving"}>{report?.submitted_at ? "Mettre à jour le rapport" : "Envoyer le rapport"}</button>
        <span className="flex flex-wrap items-center gap-2 text-[15px] text-ink-secondary">
          <label htmlFor="mr-day">Date limite : le</label>
          <input id="mr-day" type="number" min={1} max={28} className="input !w-20 !py-1.5" value={day} onChange={(e) => setDay(Number(e.target.value))} onBlur={() => saveDay(day)} />
          <span>du mois suivant.</span>
        </span>
      </div>
    </section>
  );
}
