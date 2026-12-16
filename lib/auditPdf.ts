import autoTable from "jspdf-autotable";
import { jsPDF } from "jspdf";
import { auditOutput } from "./ai/schemas";
import { ALL_CRITERIA, criteriaFor } from "./auditGrid";
import { dateLabel } from "./kpi";
import { drawLogo } from "./pdfLogo";
import { accentFrom } from "./theme";

export type AuditPdfInput = {
  brandName: string;
  createdAt: string; // date de l'audit (ISO)
  data: unknown; // report_data de l'audit
  exportDate?: string; // YYYY-MM-DD
  watermark?: boolean; // palier Gratuit
  color?: string | null;
  footer?: string; // nom au pied de page (marque blanche : nom de l'agence, vide = rien)
  logo?: string | null;
};

const INK: [number, number, number] = [29, 29, 31];
const MUTED: [number, number, number] = [110, 110, 115];
const ROW_ALT: [number, number, number] = [245, 245, 247];
const MARGIN = 20;
const PRIORITY: Record<string, string> = { eleve: "Priorité élevée", modere: "Priorité modérée", faible: "Priorité faible" };

/** Date locale (comme à l'écran) d'un horodatage ISO, au format YYYY-MM-DD. */
export function localDay(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const clean = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "");

export function auditFileName(brandName: string, network: string | null | undefined, createdAt: string): string {
  return `Audit_${clean(brandName) || "Marque"}${network ? `_${clean(network)}` : ""}_${localDay(createdAt)}.pdf`;
}

/** PDF remis au client : score, résumé, points forts, points d'amélioration et, pour une grille, les notes par critère. */
export function buildAuditPdf({ brandName, createdAt, data, exportDate, watermark = false, color, footer = "Markodience", logo }: AuditPdfInput): jsPDF {
  const parsed = auditOutput.safeParse(data);
  if (!parsed.success) throw new Error("Rapport d'audit illisible");
  const r = parsed.data;
  const notes = (data as { source?: unknown; notes?: Record<string, unknown> }).source === "grille" ? (data as { notes?: Record<string, unknown> }).notes ?? null : null;
  const ACCENT = accentFrom(color).map(Math.round) as [number, number, number];
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const today = exportDate ?? new Date().toISOString().slice(0, 10);
  const width = pageW - 2 * MARGIN;

  const logoSize = drawLogo(doc, logo, MARGIN, MARGIN - 6);
  const oy = logoSize ? logoSize.h + 2 : 0;
  doc.setFont("helvetica", "bold").setFontSize(16).setTextColor(...INK);
  doc.text(brandName, MARGIN, MARGIN + 4 + oy);
  doc.setFont("helvetica", "bold").setFontSize(11);
  doc.text(`AUDIT${r.network ? ` ${r.network.toUpperCase()}` : ""}`, pageW - MARGIN, MARGIN + 2 + oy, { align: "right" });
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(...MUTED);
  doc.text(`Audit du ${dateLabel(localDay(createdAt))} · exporté le ${dateLabel(today)}`, pageW - MARGIN, MARGIN + 8 + oy, { align: "right" });
  doc.setDrawColor(...ACCENT).setLineWidth(0.6);
  doc.line(MARGIN, MARGIN + 12 + oy, pageW - MARGIN, MARGIN + 12 + oy);

  let y = MARGIN + 26 + oy;
  doc.setFont("helvetica", "bold").setFontSize(30).setTextColor(...ACCENT);
  doc.text(`${Math.round(r.score)} / 100`, MARGIN, y);
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...MUTED);
  doc.text(`Score global${r.network ? ` · ${r.network}` : ""}`, MARGIN, y + 6);
  y += 14;
  const summary = doc.setFont("helvetica", "normal").setFontSize(11).setTextColor(...INK).splitTextToSize(r.summary, width) as string[];
  doc.text(summary, MARGIN, y);
  y += summary.length * 5.5 + 6;

  const ensure = (h: number) => {
    if (y + h > pageH - 25) { doc.addPage(); y = MARGIN; }
  };
  const heading = (t: string) => {
    ensure(14);
    doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(...INK);
    doc.text(t, MARGIN, y);
    y += 7;
  };
  const item = (title: string, desc: string, tag?: string) => {
    const lines = doc.setFont("helvetica", "normal").setFontSize(10).splitTextToSize(desc, width - 4) as string[];
    ensure(8 + lines.length * 5 + (tag ? 5 : 0));
    if (tag) {
      doc.setFont("helvetica", "bold").setFontSize(8).setTextColor(...ACCENT);
      doc.text(tag, MARGIN + 2, y);
      y += 4.5;
    }
    doc.setFont("helvetica", "bold").setFontSize(10.5).setTextColor(...INK);
    doc.text(title, MARGIN + 2, y);
    doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...MUTED);
    doc.text(lines, MARGIN + 2, y + 5);
    y += 5 + lines.length * 5 + 4;
  };

  if (r.strengths.length) {
    heading("Points forts");
    for (const s of r.strengths) item(s.title, s.description);
    y += 2;
  }
  if (r.improvements.length) {
    heading("Points d'amélioration");
    for (const s of r.improvements) item(s.title, s.description, PRIORITY[s.priority]);
  }
  if (notes) {
    const order = [...criteriaFor(r.network), ...ALL_CRITERIA].filter((c, i, arr) => arr.findIndex((x) => x.id === c.id) === i);
    const rows = order.filter((c) => typeof notes[c.id] === "number").map((c) => [c.label, `${notes[c.id]} / 5`]);
    if (rows.length) {
      heading("Notes par critère");
      autoTable(doc, {
        startY: y,
        margin: { left: MARGIN, right: MARGIN, bottom: 25 },
        head: [["Critère", "Note"]],
        body: rows,
        styles: { font: "helvetica", fontSize: 10, textColor: INK, cellPadding: 3 },
        headStyles: { fillColor: ACCENT, textColor: 255, fontStyle: "bold" },
        alternateRowStyles: { fillColor: ROW_ALT },
        columnStyles: { 1: { halign: "right", fontStyle: "bold" } },
      });
    }
  }

  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setDrawColor(210, 210, 215).setLineWidth(0.2);
    doc.line(MARGIN, pageH - 18, pageW - MARGIN, pageH - 18);
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...MUTED);
    doc.text(brandName, MARGIN, pageH - 12);
    if (footer) doc.text(footer, pageW / 2, pageH - 12, { align: "center" });
    doc.text(`Page ${p} / ${total}`, pageW - MARGIN, pageH - 12, { align: "right" });
    if (watermark) {
      doc.setFontSize(8).setTextColor(160, 160, 165);
      doc.text("Généré avec Markodience - version gratuite", pageW / 2, pageH - 7, { align: "center" });
    }
  }
  return doc;
}
