import { Trash2 } from "lucide-react";
import { dateLabel, monthLabel, wasOnTime } from "@/lib/kpi";

type Report = { id: string; month: string; data: unknown; submitted_at: string | null; deadline: string | null };

/** Une ligne de « Rapports envoyés » : mois, ponctualité, export PDF et suppression. */
export default function ReportHistoryItem({ report: r, busy, onPdf, onDelete, onView, openHint = "Ouvrir dans « Rapport du mois » pour voir ou corriger les chiffres" }: {
  report: Report; busy: boolean; onPdf: () => void; onDelete: () => void; onView?: () => void; openHint?: string;
}) {
  const onTime = r.submitted_at && r.deadline ? wasOnTime(r.submitted_at, r.deadline) : true;
  const label = monthLabel(r.month).toLowerCase();
  return (
    <li className="card flex flex-wrap items-center gap-3">
      <button type="button" className="min-w-0 flex-1 rounded-btn text-left hover:text-accent" onClick={onView} aria-label={`Ouvrir le rapport de ${label}`} title={openHint}>
        <span className="block text-[17px] font-medium">{monthLabel(r.month)}</span>
        <span className="caption">{r.submitted_at ? `Soumis le ${dateLabel(r.submitted_at)}` : "Non soumis"}</span>
      </button>
      <span className={`rounded-pill px-3 py-1 text-[13px] font-medium ${onTime ? "bg-success/20" : "bg-danger/20"}`}>{onTime ? "À temps" : "En retard"}</span>
      <button type="button" className="btn-secondary" aria-label={`Exporter ${monthLabel(r.month)} en PDF`} onClick={onPdf}>PDF</button>
      <button type="button" aria-label={`Supprimer le rapport de ${label}`} title={`Supprimer le rapport de ${label}`} disabled={busy} onClick={onDelete}
        className="rounded-full p-2 text-ink-secondary hover:bg-black/5 hover:text-danger disabled:opacity-40">
        <Trash2 size={18} aria-hidden />
      </button>
    </li>
  );
}
